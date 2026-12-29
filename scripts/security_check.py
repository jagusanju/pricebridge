#!/usr/bin/env python3
"""
PriceBridge security check (OWASP-based). Run before every deploy:

    python3 scripts/security_check.py

Exits non-zero and lists every problem if anything fails. The GitHub workflows run it on
every push and before every automatic price update is published, so an unsafe change
never reaches the live site. See SECURITY.md for what each rule protects against.

Standard library only.
"""
import glob
import json
import os
import re
import subprocess
import sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()

# ---------- catalog data (also used by update_prices.py before it writes anything) ----------
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
URL_KEYS = {"url", "page", "image", "photos", "view3d"}
TEXT_KEYS = {"name", "brand", "tagline", "note", "text", "label", "suffix", "category"}


def safe_https_url(u):
    if not isinstance(u, str) or not u.startswith("https://"):
        return False
    if re.search(r"[\s\"'<>`\\]", u):
        return False
    return bool(urlparse(u).hostname)


def validate_catalog(catalog):
    """Return a list of problems with catalog.json data that ends up in HTML."""
    bad, ids = [], set()

    def walk(o, where, key=None):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, f"{where}.{k}", k)
        elif isinstance(o, list):
            for i, v in enumerate(o):
                walk(v, f"{where}[{i}]", key)
        elif isinstance(o, str):
            if key in URL_KEYS and not safe_https_url(o):
                bad.append(f"{where}: not a plain https:// URL: {o[:80]!r}")
            if key in TEXT_KEYS or key == "variants":
                if re.search(r"[<>\x00-\x08\x0b-\x1f\x7f]", o):
                    bad.append(f"{where}: contains < > or control characters: {o[:80]!r}")

    for i, p in enumerate(catalog.get("products", [])):
        pid = p.get("id")
        if not isinstance(pid, str) or not ID_RE.match(pid):
            bad.append(f"products[{i}].id {pid!r} must be lowercase letters, digits and dashes")
        elif pid in ids:
            bad.append(f"products[{i}].id {pid!r} is duplicated")
        ids.add(pid)
        walk(p, f"products[{i}]({pid})")
        if p.get("customs", "tv") not in ("tv", "laptop"):
            bad.append(f"products[{i}]({pid}).customs must be \"tv\" or \"laptop\"")
    return bad


# ---------- static site checks ----------
CSP_RE = re.compile(r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"', re.I)
SCRIPT_RE = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.I | re.S)
INLINE_HANDLER_RE = re.compile(r"""<[a-z][^>]*\son[a-z]+\s*=""", re.I)
BLANK_RE = re.compile(r"<a\b[^>]*target=\"_blank\"[^>]*>", re.I)
JS_SINKS = [
    (re.compile(r"\beval\s*\("), "eval()"),
    (re.compile(r"\bnew\s+Function\s*\("), "new Function()"),
    (re.compile(r"document\.write\s*\("), "document.write()"),
    (re.compile(r"\bset(Timeout|Interval)\s*\(\s*[\"'`]"), "setTimeout/setInterval with a string"),
    (re.compile(r"""\son[a-z]+=\\?["']"""), "inline event handler (onclick=, onerror=, …) in an HTML template"),
    (re.compile(r"""href=["']javascript:""", re.I), "javascript: link"),
    (re.compile(r"""["']http://(?!www\.w3\.org)"""), "plain http:// URL"),
]
SECRET_RES = [
    (re.compile(r"AKIA[0-9A-Z]{16}"), "AWS access key"),
    (re.compile(r"gh[pousr]_[A-Za-z0-9]{36,}"), "GitHub token"),
    (re.compile(r"github_pat_[A-Za-z0-9_]{40,}"), "GitHub token"),
    (re.compile(r"sk-(ant-|proj-)?[A-Za-z0-9_-]{20,}"), "API secret key"),
    (re.compile(r"xox[abpr]-[A-Za-z0-9-]{10,}"), "Slack token"),
    (re.compile(r"AIza[0-9A-Za-z_-]{35}"), "Google API key"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "private key"),
]


def rel(path):
    return os.path.relpath(path, ROOT)


def tracked_files():
    try:
        out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        return [os.path.join(ROOT, f) for f in out.splitlines()]
    except Exception:  # noqa: BLE001 - not a git checkout
        return [f for f in glob.glob(os.path.join(ROOT, "**", "*"), recursive=True) if os.path.isfile(f)]


def check_csp(csp, where, bad):
    d = {}
    for part in csp.split(";"):
        bits = part.split()
        if bits:
            d[bits[0].lower()] = bits[1:]
    if "default-src" not in d:
        bad.append(f"{where}: CSP has no default-src")
    scripts = d.get("script-src", d.get("default-src", []))
    for bad_src in ("'unsafe-inline'", "'unsafe-eval'", "*", "data:", "http:", "https:"):
        if bad_src in scripts:
            bad.append(f"{where}: CSP script-src allows {bad_src}")
    if d.get("object-src", d.get("default-src")) not in (["'none'"],):
        bad.append(f"{where}: CSP must set object-src 'none' (or default-src 'none')")
    if "base-uri" not in d:
        bad.append(f"{where}: CSP has no base-uri")


def check_html(path, bad):
    s = read_text(path)
    where = rel(path)
    if os.path.basename(path).startswith("google") and len(s) < 200:
        return   # Search Console verification file
    m = CSP_RE.search(s)
    if not m:
        bad.append(f"{where}: missing Content-Security-Policy <meta>")
    else:
        check_csp(m.group(1), where, bad)
        first_script = s.lower().find("<script")
        if first_script != -1 and first_script < m.start():
            bad.append(f"{where}: CSP <meta> must come before the first <script>")
    if 'name="referrer"' not in s:
        bad.append(f"{where}: missing referrer policy <meta>")
    for attrs, body in SCRIPT_RE.findall(s):
        if "src=" in attrs:
            src = re.search(r'src="([^"]+)"', attrs).group(1)
            if re.match(r"(https?:)?//", src):
                bad.append(f"{where}: third-party script {src} (host it yourself or add integrity=)")
        elif "application/ld+json" in attrs:
            if "<" in body:
                bad.append(f"{where}: JSON-LD contains a raw '<' (escape it as \\u003c)")
            try:
                json.loads(body)
            except ValueError:
                bad.append(f"{where}: JSON-LD is not valid JSON")
        elif body.strip():
            bad.append(f"{where}: inline <script> (move it to a .js file; CSP blocks it)")
    if INLINE_HANDLER_RE.search(s):
        bad.append(f"{where}: inline event handler attribute (onclick=, onerror=, …)")
    for a in BLANK_RE.findall(s):
        if "noopener" not in a:
            bad.append(f"{where}: target=_blank link without rel=noopener: {a[:80]}")
    if re.search(r"""(src|href)=["']http://""", s):
        bad.append(f"{where}: loads or links a plain http:// URL")


def check_js(path, bad):
    s = read_text(path)
    for i, line in enumerate(s.splitlines(), 1):
        for rx, what in JS_SINKS:
            if rx.search(line):
                bad.append(f"{rel(path)}:{i}: {what}")
        if 'target="_blank"' in line and "noopener" not in line:
            bad.append(f"{rel(path)}:{i}: target=_blank without rel=noopener")


def check_workflows(bad):
    for path in glob.glob(os.path.join(ROOT, ".github", "workflows", "*.y*ml")):
        s = read_text(path)
        where = rel(path)
        if not re.search(r"^permissions:", s, re.M):
            bad.append(f"{where}: no top-level permissions: block (least privilege)")
        if "pull_request_target" in s:
            bad.append(f"{where}: uses pull_request_target (runs untrusted code with secrets)")
        for m in re.finditer(r"uses:\s*([^\s#]+)", s):
            ref = m.group(1)
            if ref.startswith("./"):
                continue
            if not re.search(r"@[0-9a-f]{40}$", ref):
                bad.append(f"{where}: action {ref} is not pinned to a full commit SHA")
        if re.search(r"\$\{\{\s*github\.event\.(issue|pull_request|comment|head_commit)\.", s):
            bad.append(f"{where}: untrusted github.event text inside a run: script (script injection)")


def check_secrets(files, bad):
    for path in files:
        if path.endswith((".png", ".jpg", ".jpeg", ".webp", ".ico", ".gif")) or not os.path.isfile(path):
            continue
        try:
            s = read_text(path)
        except OSError:
            continue
        for rx, what in SECRET_RES:
            if rx.search(s):
                bad.append(f"{rel(path)}: looks like it contains a {what}")
        if os.path.basename(path) in (".env", "credentials.json", "settings.local.json"):
            bad.append(f"{rel(path)}: secrets file is committed")


def run():
    bad = []
    with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
        bad += validate_catalog(json.load(f))
    html = sorted(f for f in glob.glob(os.path.join(ROOT, "*.html")) if not os.path.basename(f).startswith("google"))   # every public page
    html += sorted(glob.glob(os.path.join(ROOT, "p", "*", "index.html")))
    html += sorted(glob.glob(os.path.join(ROOT, "p", "*", "*", "index.html")))     # one-country pages
    html += sorted(glob.glob(os.path.join(ROOT, "trip", "**", "index.html"), recursive=True))   # trip guides
    html += sorted(glob.glob(os.path.join(ROOT, "cheapest", "**", "index.html"), recursive=True))   # cheapest-country guides
    html += sorted(glob.glob(os.path.join(ROOT, "drops", "index.html")))                        # price drops
    for lang in ("hi", "te"):                                                                   # Hindi and Telugu pages
        html += sorted(glob.glob(os.path.join(ROOT, lang, "**", "index.html"), recursive=True))
    for path in html:
        check_html(path, bad)
    for path in glob.glob(os.path.join(ROOT, "*.js")) + glob.glob(os.path.join(ROOT, "p", "*.js")):
        if os.path.basename(path) != "prices.js":   # generated data, checked via catalog + escaping
            check_js(path, bad)
    check_workflows(bad)
    files = tracked_files()
    check_secrets(files, bad)
    if not os.path.isfile(os.path.join(ROOT, ".well-known", "security.txt")):
        bad.append(".well-known/security.txt is missing")
    return bad, len(html)


if __name__ == "__main__":
    problems, pages = run()
    if problems:
        print(f"✗ Security check failed ({len(problems)} problem{'s' if len(problems) != 1 else ''}):")
        for p in problems:
            print("  - " + p)
        sys.exit(1)
    print(f"✓ Security check passed ({pages} pages, scripts, workflows, catalog and secrets scanned)")
