#!/usr/bin/env python3
"""
Copy the public website into _site/ (what GitHub Pages serves), leaving out internal files
(scripts, tests, catalog.json, docs). Fails if a page references a file that isn't published.

    python3 scripts/build_site.py [output_dir]

Add any new public file to PUBLIC_FILES / PUBLIC_DIRS below.
"""
import glob
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_FILES = [
    "index.html", "gold.html", "silver.html", "forex.html", "celebrities.html", "check.html", "customs.html",
    "about.html", "contact.html", "privacy.html", "disclosure.html",
    "app.js", "data.js", "prices.js", "gold.js", "silver.js", "theme.js", "i18n.js", "forex.js", "calc.js", "check.js", "customs.js", "celebrities.js", "frame.js", "sharecard.js", "viewer.js", "affiliate.js",
    "styles.css", "theme.css", "pages.css", "page.js",
    "history.json", "og-image.png", "robots.txt", "sitemap.xml", "drops.xml", "CNAME",
]
PUBLIC_GLOBS = ["google*.html"]          # Search Console verification
PUBLIC_DIRS = ["p", "trip", "cheapest", "drops", "hi", "te", ".well-known"]


def build(out):
    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(out)
    files = PUBLIC_FILES + [os.path.basename(f) for g in PUBLIC_GLOBS for f in glob.glob(os.path.join(ROOT, g))]
    for f in files:
        shutil.copy2(os.path.join(ROOT, f), os.path.join(out, f))
    for d in PUBLIC_DIRS:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d))
    return check(out)


def check(out):
    """Every local file a published page links to must be published too."""
    missing = set()
    for page in glob.glob(os.path.join(out, "**", "*.html"), recursive=True):
        with open(page, encoding="utf-8") as f:
            html = f.read()
        for ref in re.findall(r'(?:src|href)="([^"#?:]+)(?:\?[^"]*)?"', html):
            if ref.startswith("//") or ref in ("/",) or ref.endswith("/"):
                continue
            path = os.path.join(out, ref.lstrip("/")) if ref.startswith("/") else os.path.join(os.path.dirname(page), ref)
            if not os.path.exists(path):
                missing.add(f"{os.path.relpath(page, out)} -> {ref}")
    return sorted(missing)


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "_site"))
    problems = build(out)
    if problems:
        print("✗ Published pages reference files that aren't published:\n  " + "\n  ".join(problems))
        sys.exit(1)
    n = sum(len(fs) for _, _, fs in os.walk(out))
    print(f"✓ Built {out} ({n} files)")
