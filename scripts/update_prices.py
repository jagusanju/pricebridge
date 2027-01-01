#!/usr/bin/env python3
"""
PriceBridge price updater
-------------------------
Reads catalog.json, fetches current prices + product images from official
stores in India, the US, the UAE, Singapore, the UK and Thailand, and writes:

  prices.js       product prices the website loads (window.PRICES)
  history.json    daily price history per product / variant / country
  p/<id>/         one static, search-engine friendly page per product
  sitemap.xml     list of all pages for search engines

    python3 scripts/update_prices.py

Uses only the Python standard library (3.8+). If a store can't be read, the
last known price is kept and marked as stale, so one failure never breaks the site.
"""
import hashlib
import html as htmlmod
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone

from page_guides import GUIDES, guide_link, guide_products, guide_url, write_guides
from page_lang import LANGS, hreflang, lang_links, lang_url, write_lang_pages
from security_check import validate_catalog

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOG = os.path.join(ROOT, "catalog.json")
OUTPUT = os.path.join(ROOT, "prices.js")
HISTORY = os.path.join(ROOT, "history.json")
SITE = "https://pricebridge.co.in"
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")
STORAGE_RE = re.compile(r"\b(\d+(?:GB|TB))\b")

COUNTRIES = ["in", "us", "ae", "sg", "uk", "th", "au", "nz", "ca", "jp", "fr", "de", "it", "es", "hk", "my", "vn", "kr", "sa"]
APPLE_PREFIX = {"in": "/in", "us": "", "ae": "/ae", "sg": "/sg", "uk": "/uk", "th": "/th-en", "au": "/au", "nz": "/nz", "ca": "/ca", "jp": "/jp",
                "fr": "/fr", "de": "/de", "it": "/it", "es": "/es",
                "hk": "/hk", "my": "/my", "vn": "/vn", "kr": "/kr", "sa": "/sa-en"}
CURRENCY = {"in": "INR", "us": "USD", "ae": "AED", "sg": "SGD", "uk": "GBP", "th": "THB", "au": "AUD", "nz": "NZD", "ca": "CAD", "jp": "JPY", "fr": "EUR", "de": "EUR", "it": "EUR", "es": "EUR",
            "hk": "HKD", "my": "MYR", "vn": "VND", "kr": "KRW", "sa": "SAR", "qa": "QAR", "om": "OMR"}
COUNTRY_NAME = {"in": "India", "us": "US", "ae": "Dubai (UAE)", "sg": "Singapore", "uk": "UK", "th": "Thailand",
                "au": "Australia", "nz": "New Zealand", "ca": "Canada", "jp": "Japan",
                "fr": "France", "de": "Germany", "it": "Italy", "es": "Spain",
                "hk": "Hong Kong", "my": "Malaysia", "vn": "Vietnam", "kr": "South Korea", "sa": "Saudi Arabia", "qa": "Qatar", "om": "Oman"}

_cache = {}


# Security headers for the generated static pages (GitHub Pages can't send HTTP headers,
# so they go in <meta> tags). No inline scripts: the share-link forwarder lives in /p/go.js.
PAGE_SECURITY = ('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; '
                 'style-src \'self\' \'unsafe-inline\' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; '
                 'img-src https: data:; base-uri \'none\'; form-action \'none\'; '
                 'upgrade-insecure-requests">\n<meta name="referrer" content="strict-origin-when-cross-origin">')


# The generated pages wear the same header, menu, fonts and styles as the rest of the site.
# styles.css / theme.css / theme.js versions follow index.html; bump PAGES_V when pages.css or page.js change.
PAGES_V = 7


def site_asset(name):
    """/name?v=N with the version index.html uses."""
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "index.html"), encoding="utf-8") as f:
        m = re.search(re.escape(name) + r"\?v=(\d+)", f.read())
    return f"/{name}?v={m.group(1)}" if m else f"/{name}"


SITE_HEAD = f"""<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&amp;family=Bricolage+Grotesque:opsz,wght@12..96,600..800&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="{site_asset('styles.css')}">
<link rel="stylesheet" href="{site_asset('theme.css')}">
<link rel="stylesheet" href="/pages.css?v={PAGES_V}">
<script src="{site_asset('theme.js')}"></script>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='9' fill='%236d5efc'/><path d='M9 20l5-5 4 4 6-7' stroke='white' stroke-width='3' fill='none' stroke-linecap='round' stroke-linejoin='round'/></svg>">"""
SITE_NAV = (("/", "📱 Electronics"), ("/gold.html", "🪙 Gold"), ("/silver.html", "🥈 Silver"),
            ("/celebrities.html", "⭐ Celebrity style"), ("/forex.html", "💳 Forex cards"), ("/trip/", "✈️ Trip guides"),
            ("/check.html", "🧮 Check a price"), ("/customs.html", "🛃 Customs"))


def site_top(section="", wide=False):
    """Everything from <body> to the start of the article. section: the menu entry this page belongs to."""
    nav = "".join(f'<a href="{href}"{" aria-current=" + chr(34) + "page" + chr(34) if href == section else ""}>{label}</a>' for href, label in SITE_NAV)
    return f"""<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="topbar"><div class="container topbar__inner">
<a class="brand" href="/" aria-label="PriceBridge home"><span class="brand__logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 16l5-5 4 4 7-8"/></svg></span><span class="brand__name">Price<b>Bridge</b></span></a>
<div class="topbar__actions"><button class="icon-btn" id="themeToggle" aria-label="Toggle dark mode"><svg class="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="i-moon" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button></div>
</div></header>
<main id="main" class="container gen{' gen--wide' if wide else ''}">
<div class="gen-nav"><nav class="section-tabs" aria-label="Sections">{nav}</nav></div>"""


# About, Contact, Privacy, How we make money: in the footer of every page.
ABOUT_LINKS = ('<a href="/about.html">About us</a> · <a href="/contact.html">Contact</a> · <a href="/privacy.html">Privacy</a> · '
               '<a href="/disclosure.html">How we make money</a>')
SITE_BOTTOM = f"""</main>
<footer class="footer"><div class="container">© <span id="year">2026</span> PriceBridge · Made for smart shoppers · <a href="/">Electronics</a> · <a href="/drops/">Price drops</a> · <a href="/cheapest/">Cheapest countries</a> · <a href="/gold.html">Gold rates</a> · <a href="/forex.html">Forex cards</a><br>{ABOUT_LINKS}</div></footer>
<script src="/page.js?v={PAGES_V}"></script>
</body></html>"""


def ld_json(obj):
    """JSON-LD that can't close its <script> tag early (a "</script>" in a name would otherwise inject HTML)."""
    return (json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c").replace(">", "\\u003e")
            .replace("&", "\\u0026"))


def now_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


MAX_BYTES = 15_000_000   # refuse absurdly large responses


def fetch(url):
    if not url.startswith("https://"):
        raise RuntimeError(f"refusing non-HTTPS URL {url}")
    if url in _cache:
        return _cache[url]
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9"})
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read(MAX_BYTES + 1)
                if len(body) > MAX_BYTES:
                    raise RuntimeError("response too large")
                body = body.decode("utf-8", "ignore")
            _cache[url] = body
            time.sleep(0.7)  # be polite to the stores
            return body
        except Exception as e:  # noqa: BLE001
            last = e
            if "404" in str(e):
                break
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"fetch failed for {url}: {last}")


def clean(s):
    """Apple uses non-breaking spaces/hyphens in product names."""
    return s.replace("\xa0", " ").replace("‑", "-").replace("‐", "-")


# JSON escapes such as \\u003c ("<") in price text copied out of a page's JSON. Decoded before tags are stripped, or
# the digits of "003c" read as a price (Apple's India/Japan/Korea pages, Dec 2026: "From \\u003cspan\\u003e₹149900.00...").
JSON_ESCAPE = re.compile(r"\\[u]([0-9a-fA-F]{4})")


def plain_text(s):
    """Price text without JSON escapes, tags or escaped quotes."""
    s = JSON_ESCAPE.sub(lambda m: chr(int(m.group(1), 16)), s)
    return re.sub(r"<[^>]*>|\\\"", " ", s)


def first_number(s):
    s = plain_text(s)
    m = re.search(r"(\d[\d,]*(?:\.\d+)?)", s)
    return float(m.group(1).replace(",", "")) if m else None


def eu_number(s):
    """European price text: "1.299,00" / "1 299,00" / "999" -> 1299.0 / 999.0."""
    s = re.sub(r"[\s\u00a0\u202f.]", "", s.strip())
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return None


EURO = {"fr", "de", "it", "es", "vn"}  # stores that write prices "1.299,00" (dot thousands, comma decimals)
SAMSUNG_SITE = {"hk": "hk_en", "sa": "sa_en"}  # samsung.com site codes that differ from the country code
SAMSUNG_SKIP = {"kr"}  # Samsung Korea (samsung.com/sec) is a different shop system the reader can't parse


def price_number(s, cc):
    """First price in a store's display text, read the local way ("1.399,00 €" in Europe, "1,399.00" elsewhere)."""
    if cc not in EURO or re.fullmatch(r"\d+(?:\.\d+)?", s.strip()):  # plain JSON numbers ("3999.00") are never European-style
        return first_number(s)
    s = plain_text(s)
    m = re.search(r"\d[\d.\s\u00a0\u202f]*(?:,\d+)?", s)
    return eu_number(m.group(0)) if m else None


def og_image(page, size=(800, 420)):
    m = re.search(r'og:image"\s+content="([^"]+)', page) or re.search(r'content="([^"]+)"\s+property="og:image', page)
    if not m:
        return None
    url = m.group(1).replace("&amp;", "&")
    if url.startswith("//"):
        url = "https:" + url
    url = re.sub(r"wid=\d+", f"wid={size[0]}", url)
    return re.sub(r"hei=\d+", f"hei={size[1]}", url)


def labels_of(p):
    return [v if isinstance(v, str) else v["label"] for v in p["variants"]]


# ================================================================ Apple
def apple_url(path, cc):
    return "https://www.apple.com" + APPLE_PREFIX[cc] + path


def apple_metrics(src, p, cc):
    url = apple_url(src["path"], cc)
    page = fetch(url)
    m = re.search(r'<script type="application/json" id="metrics">(.*?)</script>', page, re.S)
    if not m:
        raise RuntimeError("no product list on page")
    by_storage = {}
    for item in json.loads(m.group(1))["data"].get("products", []):
        name = clean(item.get("name", ""))
        if not all(r in name for r in src.get("require", [])) or any(x in name for x in src.get("exclude", [])):
            continue
        sm = STORAGE_RE.search(name)
        price = (item.get("price") or {}).get("fullPrice")
        if sm and price:
            by_storage.setdefault(sm.group(1), []).append(float(price))
    out = {lab: {"a": min(by_storage[lab])} for lab in labels_of(p) if lab in by_storage}
    return out, url, og_image(page)


def apple_pricekey(src, p, cc):
    url = apple_url(src["path"], cc)
    page = fetch(url)
    table = {}
    for m in re.finditer(r'"([\w\-]+)":\{"(?:amount|comparativeDisplayPrice|fullPrice-short)":(\d[\d.]*|"(?:[^"\\]|\\.)*")', page):
        n = price_number(m.group(2), cc)
        if n:
            table.setdefault(m.group(1), n)
    out = {}
    for v in p["variants"]:
        rx = re.compile(v["key"])
        hits = [pr for k, pr in table.items() if rx.search(k)]
        if hits:
            out[v["label"]] = {"a": min(hits)}
    return out, url, og_image(page)


def apple_product(src, p, cc):
    url = apple_url(src["path"], cc)
    page = fetch(url)
    out = {}
    if src.get("byPrice"):  # several sizes on one page (e.g. AirTag 1/4-pack): cheapest = first variant
        amounts = sorted({price_number(a, cc) for a in re.findall(r'"currentPrice":\{"amount":"([^"]+)"', page)} - {None})
        labels = labels_of(p)
        if len(amounts) == len(labels):
            out = {lab: {"a": a} for lab, a in zip(labels, amounts)}
        return out, url, og_image(page)
    m = re.search(r'"currentPrice":\{"amount":"([^"]+)"', page)
    if m and price_number(m.group(1), cc):
        out[labels_of(p)[0]] = {"a": price_number(m.group(1), cc)}
    return out, url, og_image(page)


# ================================================================ Samsung
SAMSUNG_IMG = re.compile(r'"image"\s*:\s*\[?\s*"((?:https:)?//images\.samsung\.com/[^"]+)"')


def _samsung_us_by_sku(page, us_model):
    """{storage label: (msrp, current)} for US SKUs starting with us_model, read from each item's consumerUrl.
    Unlocked phones (SKU ending XAA) win over carrier ones, whose offers differ; then the lowest list price."""
    out, best = {}, {}
    for m in re.finditer(r'"msrpPrice":([\d.]+),"currentPrice":([\d.]+)', page):
        urls = re.findall(r'"consumerUrl":"([^"]+)"', page[max(0, m.start() - 5000):m.start()])
        if not urls or f"sku-{us_model.lower()}" not in urls[-1]:
            continue
        sm = re.search(r'-(\d+)(gb|tb)-', urls[-1])
        lab = f"{sm.group(1)}{sm.group(2).upper()}" if sm else "_"
        pr = (float(m.group(1)), float(m.group(2)))
        rank = (not re.search(r"xaa/?$", urls[-1], re.I), pr[0])
        if lab not in out or rank < best[lab]:
            out[lab], best[lab] = pr, rank
    return out


def _samsung_missing(page, src):
    """Explain an empty Samsung page: product listed but not sold online, or a real parse failure."""
    if '"modelCode":"' + src["model"] in page:
        return "listed on Samsung's store but not on sale online right now"
    return "no prices found"


def samsung(src, p, cc):
    url = f"https://www.samsung.com/{SAMSUNG_SITE.get(cc, cc)}/{src.get('section', 'smartphones')}/{src['slug']}/buy/"
    page = fetch(url)
    labels = labels_of(p)
    out = {}
    if src.get("single"):  # one-size products (earbuds): first price for the model code
        if cc == "us":
            hits = _samsung_us_by_sku(page, src["usModel"])
            hit = min(hits.values(), default=None, key=lambda x: x[0])
        else:
            m = re.search(r'"modelCode":"' + re.escape(src["model"]) + r'[A-Z0-9]*"[^{}]{0,400}?"price":"([\d.]+)"'
                          r'(?:[^{}]{0,80}?"promotionPrice":"([\d.]*)")?', page)
            hit = (float(m.group(1)), float(m.group(2) or 0) or float(m.group(1))) if m else None
        if not hit:
            raise RuntimeError(_samsung_missing(page, src))
        out[labels[0]] = {"a": hit[0]}
        if hit[1] < hit[0]:
            out[labels[0]]["sale"] = hit[1]
    elif cc == "us" and src.get("usModel"):  # US page lists several models: match by SKU in the product URL
        for lab, (msrp, cur) in _samsung_us_by_sku(page, src["usModel"]).items():
            if lab in labels:
                out[lab] = {"a": msrp}
                if cur < msrp:
                    out[lab]["sale"] = cur
        if not out:
            raise RuntimeError("no prices found")
    elif cc == "us":
        pairs = []
        for m in re.finditer(r'"msrpPrice":([\d.]+),"currentPrice":([\d.]+)', page):
            pr = (float(m.group(1)), float(m.group(2)))
            if pr not in pairs:
                pairs.append(pr)
        pairs.sort()
        if len(pairs) != len(labels):
            raise RuntimeError(f"expected {len(labels)} US variants, found {len(pairs)}")
        for lab, (msrp, cur) in zip(labels, pairs):
            out[lab] = {"a": msrp}
            if cur < msrp:
                out[lab]["sale"] = cur
    else:
        rx = re.compile(r'"(\d+ ?[GT]B)[^"]{0,25}","subLinkUseYn":"[YN]","modelCode":"(' + re.escape(src["model"]) +
                        r'[A-Z0-9]*)"[^{}]{0,400}?"price":"([\d.]+)"(?:[^{}]{0,80}?"promotionPrice":"([\d.]*)")?')
        for storage, _mc, price, promo in rx.findall(page):
            lab = storage.replace(" ", "")
            if lab in labels and lab not in out:
                out[lab] = {"a": float(price)}
                if promo and float(promo) < float(price):
                    out[lab]["sale"] = float(promo)
        if not out:
            raise RuntimeError(_samsung_missing(page, src))
    m = SAMSUNG_IMG.search(page)
    img = None
    if m:
        img = ("https:" + m.group(1)) if m.group(1).startswith("//") else m.group(1)
        img = img.split("?")[0] + "?$650_519_PNG$"
    return out, url, img


PARSERS = {"apple_metrics": apple_metrics, "apple_pricekey": apple_pricekey,
           "apple_product": apple_product, "samsung": samsung}


# ================================================================ Indian bank offers
APPLE_CB_MIN = 10001   # Apple India: instant cashback needs a transaction of ₹10,001 or more
APPLE_PART_RE = re.compile(r'"(?:spn|partNumber|btrOrFdPartNumber)"?[:=]"?(M[A-Z0-9]{4}HN/A)')


def apple_part(page, prices):
    """A part number for this product from its Apple India page, preferring one whose offer link has an India price we use."""
    for ca, spn in re.findall(r'affordabilityData/overlay\?ca=([\d.]+)[^"\\]*?spn=(M[A-Z0-9]{4}HN/A)', page):
        if float(ca) in prices:
            return spn
    m = APPLE_PART_RE.search(page) or re.search(r'spn=(M[A-Z0-9]{4}HN/A)', page)
    return m.group(1) if m else None


def apple_cashback(page, amount):
    """Apple India's instant bank cashback for this product: {"a": ₹, "banks": [...], "min": ₹} or None.

    Read from the same offer data apple.com/in shows under "Explore No Cost EMI and instant cashback".
    """
    part = apple_part(page, {amount})
    if not part or amount < APPLE_CB_MIN:
        return None
    data = json.loads(fetch("https://www.apple.com/in/shop/financing/affordabilityData/overlay"
                            f"?ca={amount:.2f}&ece=true&fae=true&spn={part}"))
    banks = {}
    for group in data["body"]["content"]["bankData"]["creditDebitBankList"]:
        for b in group.get("bankDetails", []):
            for o in b.get("installmentsOptions", []):
                m = re.search(r"₹\s*([\d,]+(?:\.\d+)?)", o.get("cashbackSavingsText") or "")
                if m:
                    n = float(m.group(1).replace(",", ""))
                    if 0 < n < amount / 2:   # sanity: a cashback is never half the price
                        banks[clean(b["name"])] = max(banks.get(clean(b["name"]), 0), n)
    if not banks:
        return None
    top = max(banks.values())
    return {"a": top, "banks": sorted(k for k, v in banks.items() if v == top), "min": APPLE_CB_MIN}


# ================================================================ price drops
DROP_WINDOW = 30      # days
DROP_MIN_DAYS = 7     # need at least a week of history before calling anything a "low"
DROP_MIN_PCT = 1      # ignore wobbles under 1%


def mark_drops(products, hist, today):
    """Flag prices that just fell to their lowest in the last 30 days: e["lo"] = {"d": days, "was": highest}."""
    start = datetime.fromisoformat(today).toordinal() - DROP_WINDOW
    for p in products:
        for v in p["variants"]:
            for cc, e in v["p"].items():
                e.pop("lo", None)
                if e.get("m") or e.get("stale"):
                    continue
                series = [x for x in hist.get(f"{p['id']}|{v['label']}|{cc}", [])
                          if datetime.fromisoformat(x[0]).toordinal() > start]
                if len(series) < DROP_MIN_DAYS:
                    continue
                vals = [x[1] for x in series]
                hi, lo = max(vals), min(vals)
                if e["a"] <= lo and hi >= e["a"] * (1 + DROP_MIN_PCT / 100):
                    first = datetime.fromisoformat(series[0][0]).toordinal()
                    e["lo"] = {"d": datetime.fromisoformat(today).toordinal() - first + 1, "was": hi}



# ---------------------------------------------------------------- "buy now or wait?"
# Two kinds of fact, both checkable: where today's India price sits in our own history (we only have
# what the bot has recorded, so every claim says "since <first day>"), and, for product lines that launch
# at the same time each year (catalog "next": {"brand", "line", "months"}), how far away that is.
# Nothing here predicts sales or prices.
WAIT_MIN_DAYS = 14        # history needed before saying anything about the price
WAIT_ABOVE_PCT = 3        # this far above the recent low counts as "it was cheaper recently"
WAIT_SOON_MONTHS = 2      # a launch this close: consider waiting
WAIT_LATER_MONTHS = 5     # this far off: no new model soon
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December"]


def months_until(today, months):
    """(months to the next launch month, "YYYY-MM" of it); 0 when this is a launch month."""
    y, m = int(today[:4]), int(today[5:7])
    if m in months:
        return 0, f"{y}-{m:02d}"
    later = sorted(x for x in months if x > m)
    nm, ny = (later[0], y) if later else (min(months), y + 1)
    return (ny - y) * 12 + nm - m, f"{ny}-{nm:02d}"


def wait_signal(p, v, hist, today):
    """{"lv": "wait" | "buy" | "hold", "f": [fact, ...]} for one variant's India price, or None."""
    facts = []
    e = v["p"].get("in")
    if e and not e.get("m") and not p.get("notInIndia"):
        series = hist.get(f"{p['id']}|{v['label']}|in", [])
        first = series[0][0] if series else today
        days = datetime.fromisoformat(today).toordinal() - datetime.fromisoformat(first).toordinal() + 1
        if len(series) >= WAIT_MIN_DAYS and days >= WAIT_MIN_DAYS:
            vals = [x[1] for x in series]
            lo, hi, now = min(vals), max(vals), e["a"]
            lod = next(x[0] for x in reversed(series) if x[1] == lo)
            if hi - lo < hi * 0.005:
                facts.append({"k": "flat", "since": first})
            elif now <= lo * 1.001:
                facts.append({"k": "low", "since": first, "was": hi})
            elif now >= lo * (1 + WAIT_ABOVE_PCT / 100):
                facts.append({"k": "above", "since": first, "by": round(now - lo), "on": lod})
            else:
                facts.append({"k": "range", "since": first, "lo": lo, "hi": hi})
    nx = p.get("next")
    if nx:
        n, when = months_until(today, nx["months"])
        k = "season" if n == 0 else "soon" if n <= WAIT_SOON_MONTHS else "later" if n >= WAIT_LATER_MONTHS else "next"
        facts.append({"k": k, "brand": nx["brand"], "line": nx["line"], "months": nx["months"], "n": n, "when": when})
    if not facts:
        return None
    ks = {f["k"] for f in facts}
    lv = "wait" if ks & {"season", "soon", "above"} else "buy" if ks & {"low", "later"} else "hold"
    return {"lv": lv, "f": facts}


def mark_wait(products, hist, today):
    for p in products:
        for v in p["variants"]:
            v.pop("w", None)
            w = wait_signal(p, v, hist, today)
            if w:
                v["w"] = w


def nice_date(iso):
    d = datetime.fromisoformat(iso[:10])
    return f"{d.day} {MONTHS[d.month - 1][:3]} {d.year}"


def month_list(months):
    names = [MONTHS[m - 1] for m in months]
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " or " + names[-1]


def wait_words(p, w):
    """(heading, sentences) in English for the product pages, from wait_signal()."""
    head = {"wait": "Consider waiting", "buy": "Fine to buy now", "hold": "Nothing to wait for on price"}[w["lv"]]
    out = []
    for f in w["f"]:
        k = f["k"]
        if k == "flat":
            out.append(f"The India price hasn't changed since {nice_date(f['since'])}, when we started tracking it.")
        elif k == "low":
            out.append(f"The India price is the lowest we've seen since {nice_date(f['since'])} (it was up to {money('in', f['was'])}).")
        elif k == "above":
            out.append(f"The India price is {money('in', f['by'])} more than when we started tracking it on {nice_date(f['since'])}, so it may come down again."
                       if f["on"] == f["since"] else
                       f"The India price is {money('in', f['by'])} more than on {nice_date(f['on'])}, the lowest since we started tracking it on "
                       f"{nice_date(f['since'])}, so it may come down again.")
        elif k == "range":
            out.append(f"Since {nice_date(f['since'])} the India price has been between {money('in', f['lo'])} and {money('in', f['hi'])}.")
        else:
            usual = f"{f['brand']} usually announces new {f['line']} in {month_list(f['months'])}"
            ym = (month_list([m for m in f["months"] if m >= int(f["when"][5:])]) if f["k"] != "later" else MONTHS[int(f["when"][5:]) - 1]) + " " + f["when"][:4]
            out.append({"season": f"{usual}. This is that time of year, so check whether a new model has just been announced.",
                        "soon": f"{usual}: the next ones are likely in {ym}, about {'a month' if f['n'] == 1 else str(f['n']) + ' months'} away. "
                                "A new model could be worth waiting for, or bring this one's price down.",
                        "next": f"{usual}; the next ones are likely in {ym}.",
                        "later": f"{usual}, so the next ones aren't expected before {ym}."}[k])
    return head, out

# ================================================================ store-price products (TVs, Sony)
def _walk(node):
    if isinstance(node, dict):
        yield node
        for v in node.values():
            yield from _walk(v)
    elif isinstance(node, list):
        for v in node:
            yield from _walk(v)


def jsonld_offer(spec):
    page = fetch(spec["url"])
    want = (spec.get("sku") or "").upper()
    listed = False  # the product is on the page, but with no offer at all: the store isn't selling it right now
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            data = json.loads(block.strip())
        except ValueError:
            continue
        for node in _walk(data):
            if "Product" not in str(node.get("@type")):
                continue
            offer = node.get("offers")
            if isinstance(offer, list):
                offer = offer[0] if offer else None
            ids = {str(node.get(k) or "").upper() for k in ("sku", "mpn")}
            if isinstance(offer, dict):
                ids.add(str(offer.get("sku") or "").upper())  # e.g. Insta360 puts the SKU on the offer
            if want and not any(i.startswith(want) for i in ids if i):
                continue
            if offer is None and any(ids - {""}):
                listed = True  # e.g. Samsung drops "offers" while every colour of a size is out of stock
            if isinstance(offer, dict) and not offer.get("price") and offer.get("lowPrice"):
                offer = dict(offer, price=offer["lowPrice"])  # AggregateOffer (e.g. Oura): the cheapest finish
            if not isinstance(offer, dict) or not offer.get("price") or float(offer["price"]) <= 0:
                continue
            price = float(offer["price"])
            mrp = None
            specs = offer.get("priceSpecification") or []
            for ps in specs if isinstance(specs, list) else [specs]:
                if "Strikethrough" in str(ps.get("priceType")) and float(ps.get("price") or 0) > price:
                    mrp = float(ps["price"])
            img = node.get("image")
            img = img[0] if isinstance(img, list) else (img.get("url") if isinstance(img, dict) else img)
            if img and img.startswith("//"):
                img = "https:" + img
            return {"price": price, "list": mrp, "image": img, "cur": (offer.get("priceCurrency") or "").upper() or None,
                    "inStock": "instock" in str(offer.get("availability", "InStock")).lower()}  # schema.org URL or Samsung's bare "inStock"
    if listed:
        raise RuntimeError("listed on the store but not on sale online right now")
    raise RuntimeError(f"no matching product data for {want or spec['url']}")


def shopify(spec):
    data = json.loads(fetch(spec["url"].rstrip("/") + ".json"))["product"]
    want = (spec.get("variant") or "").lower()  # optional: pick a variant by its title, e.g. "Standard Combo"
    matches = [v for v in data["variants"] if want in (v.get("title") or "").lower()]
    if not matches:
        raise RuntimeError(f"no variant matching {want!r}")
    # "Disc Edition", not "Bundle Disc Edition", whichever the shop lists first
    v = next((m for m in matches if (m.get("title") or "").lower() == want), matches[0])
    price = float(v["price"])
    cap = float(v["compare_at_price"]) if v.get("compare_at_price") else 0
    return {"price": price, "list": cap if cap > price else None,
            "image": (data.get("image") or {}).get("src"), "inStock": v.get("available", True) is not False}


def google_store(spec):
    """Google Store: the price box at the top of the product page (sale price + list price, monthly EMI ignored)."""
    page = fetch(spec["url"])
    i = page.find('data-test="price-and-cta"')
    if i < 0:
        raise RuntimeError("no price box on page")
    text = htmlmod.unescape(re.sub(r"<[^>]+>", " ", page[i:i + 1500]))
    text = re.split(r" Buy| 購入する| Acheter| Kaufen| Acquista| Comprar", text)[0]  # only the price line ("From A$1,099 A$1,699 ... Buy"), not promos further down
    text = re.sub(r"(?:₹|\$|£|¥|￥)\s?[0-9][0-9,]*(?:\.[0-9]+)?\s*/\s*mo(?:nth)?", " ", text)  # drop monthly instalments
    text = re.sub(r"月額\s*(?:¥|￥)\s?[0-9][0-9,]*", " ", text)  # Japan: "月額 ￥5,371"
    text = re.sub(r"(?i)[0-9][0-9.,\s\u00a0\u202f]*€\s*(?:/\s*|al\s+|par\s+|pro\s+)(?:mese|mes|mois|monat)\b", " ", text)  # "33,33 € al mese", "33,33 €/mes"
    text = re.sub(r"(?i)(?:save|get|up to)\s+(?:₹|[A-Z]{0,2}\$|£|¥|￥)\s?[0-9][0-9,]*(?:\.[0-9]+)?", " ", text)  # "Save A$600"
    text = re.sub(r"(?i)(?:₹|[A-Z]{0,2}\$|£|¥|￥)\s?[0-9][0-9,]*(?:\.[0-9]+)?\s*(?:off|back|credit|trade)", " ", text)  # "A$600 off"
    nums = [first_number(m) for m in re.findall(r"(?:₹|\$|£|¥|￥)\s?([0-9][0-9,]*(?:\.[0-9]+)?)", text)]
    nums += [eu_number(m) for m in re.findall(r"([0-9][0-9.\s\u00a0\u202f]*(?:,[0-9]{1,2})?)\s?€", text)]  # Europe: "1.299,00 €"
    nums = [n for n in nums if n]
    if not nums:
        raise RuntimeError("no price found")
    top = max(nums)
    nums = [n for n in nums if n >= top * 0.3]  # drop monthly instalments
    img = re.search(r'<meta property="og:image" content="([^"]+)"', page)
    return {"price": min(nums), "list": top if top > min(nums) else None, "image": img.group(1) if img else None, "inStock": True}


def regex_price(spec):
    """Generic: every number captured by spec["pattern"]; lowest = price, highest = list price.
    Optional: "must" - a regex the page has to contain (e.g. the product code in its canonical link), so a store
    that redirects to a listing or another country's shop isn't read as this product; "curPattern" - captures the
    page's currency code, which the caller checks against the country's currency."""
    page = fetch(spec["url"])
    if spec.get("must") and not re.search(spec["must"], page):
        raise RuntimeError("page doesn't show this product (redirected?)")
    cur = None
    if spec.get("curPattern"):
        m = re.search(spec["curPattern"], page)
        if not m:
            raise RuntimeError("currency not found")
        cur = m.group(1).upper()
    # "first": only the first N matches; commas are thousands separators (₹44,999, ¥77,800)
    nums = [float(x.replace(",", "")) for x in re.findall(spec["pattern"], page)][:spec.get("first", 999)]
    if not nums:
        raise RuntimeError("pattern not found")
    return {"price": min(nums), "list": max(nums) if max(nums) > min(nums) else None, "image": None, "inStock": True, "cur": cur}


def steam_package(spec):
    """Steam store hardware (Steam Deck): official price API for one package in one country."""
    d = json.loads(fetch(f"https://store.steampowered.com/api/packagedetails?packageids={spec['package']}&cc={spec['steamcc']}"))[str(spec["package"])]
    price = (d.get("data") or {}).get("price") if d.get("success") else None
    if not price:
        raise RuntimeError("not sold on Steam in this country")
    final, initial = price["final"] / 100, price["initial"] / 100
    return {"price": final, "list": initial if initial > final else None, "image": None, "inStock": True, "cur": price.get("currency")}


STORE_PARSERS = {"jsonld": jsonld_offer, "shopify": shopify, "google": google_store, "regex": regex_price, "steam": steam_package}


# ================================================================ gold
OZ = 31.1034768        # grams per troy ounce
BAHT_WEIGHT = 15.244   # grams in one Thai baht-weight of gold


def gold_spot():
    """International gold price (USD per troy ounce) from gold-api.com (free, public)."""
    d = json.loads(fetch("https://api.gold-api.com/price/XAU"))
    return float(d["price"]), d.get("updatedAt")


def gold_india():
    """IBJA (India Bullion & Jewellers Association) per-gram rates, excluding GST."""
    url = "https://ibjarates.com/"
    page = fetch(url)
    k24 = re.search(r'id="GoldRatesCompare999"[^>]*>\s*([\d,.]+)', page)
    k22 = re.search(r'id="GoldRatesCompare916"[^>]*>\s*([\d,.]+)', page)
    if not k24:
        raise RuntimeError("IBJA 999 rate not found")
    out = {"k24": first_number(k24.group(1)), "cur": "INR", "src": url,
           "basis": "IBJA rate per gram, excluding 3% GST and making charges"}
    out["k22"] = first_number(k22.group(1)) if k22 else round(out["k24"] * 0.916, 2)
    return out


def gold_dubai():
    """Dubai City of Gold 'suggested retail' rates (AED per gram, before 5% VAT and making)."""
    url = "https://www.dubaicityofgold.com/"
    text = htmlmod.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<script.*?</script>|<style.*?</style>", "", fetch(url), flags=re.S)))
    text = re.sub(r"\s+", " ", text)
    k24 = re.search(r"24K Gold AED\s*([\d,.]+)", text)
    k22 = re.search(r"22K Gold AED\s*([\d,.]+)", text)
    if not (k24 and k22):  # newer layout: "24K ▼ 1.00 since yesterday 450.75 22K 417.25 21K ..."
        m = (re.search(r"24K\s*\S?\s*[\d.]+\s*since yesterday\s*([\d,.]+)\s*22K\s*([\d,.]+)", text)
             or re.search(r"AED\s*/\s*Gram\s*24K\s*([\d,.]+)\s*22K\s*([\d,.]+)", text))  # Dec 2026 rate card
        if m:
            return {"k24": first_number(m.group(1)), "k22": first_number(m.group(2)), "cur": "AED", "src": url,
                    "basis": "Dubai City of Gold suggested retail rate per gram, before 5% VAT and making charges"}
    if not (k24 and k22):
        raise RuntimeError("Dubai rates not found")
    return {"k24": first_number(k24.group(1)), "k22": first_number(k22.group(1)), "cur": "AED", "src": url,
            "basis": "Dubai City of Gold suggested retail rate per gram, before 5% VAT and making charges"}


def gold_thailand():
    """Gold Traders Association of Thailand: 96.5% gold bar selling price per baht-weight."""
    url = "https://www.goldtraders.or.th/"
    sells = re.findall(r'ขายออก</span>\s*<span[^>]*>\s*([\d,]+\.\d+)', fetch(url))
    if not sells:
        raise RuntimeError("Thai gold bar price not found")
    bar = first_number(sells[0])           # 96.5% bar, per baht-weight
    k24 = bar / BAHT_WEIGHT / 0.965
    return {"k24": round(k24, 2), "k22": round(k24 * 0.916, 2), "bar965": bar, "cur": "THB", "src": url,
            "basis": "Gold Traders Association 96.5% bar price, converted to 24K per gram"}


def build_gold(fx, prev, stamp, problems):
    old = (prev or {}).get("gold") or {}
    gold = {"t": stamp, "local": {}}
    try:
        spot, spot_t = gold_spot()
        gold.update(spotUsdOz=spot, spotT=spot_t or stamp, spotSrc="https://gold-api.com/")
    except Exception as e:  # noqa: BLE001
        problems.append(f"gold spot: {e}")
        if old.get("spotUsdOz"):
            gold.update(spotUsdOz=old["spotUsdOz"], spotT=old.get("spotT"), spotSrc=old.get("spotSrc"), spotStale=True)
    for cc, fn in (("in", gold_india), ("ae", gold_dubai), ("th", gold_thailand)):
        try:
            gold["local"][cc] = dict(fn(), c=stamp)
        except Exception as e:  # noqa: BLE001
            problems.append(f"gold {cc}: {e}")
            if old.get("local", {}).get(cc):
                gold["local"][cc] = dict(old["local"][cc], stale=True)
    # No single official retail rate in the US, UK or Singapore: use the international price
    if gold.get("spotUsdOz") and fx:
        for cc, cur in (("us", "USD"), ("uk", "GBP"), ("sg", "SGD"), ("au", "AUD"), ("nz", "NZD"), ("ca", "CAD"), ("jp", "JPY"),
                        ("fr", "EUR"), ("de", "EUR"), ("it", "EUR"), ("es", "EUR"),
                        ("hk", "HKD"), ("my", "MYR"), ("vn", "VND"), ("kr", "KRW"), ("sa", "SAR"), ("qa", "QAR"), ("om", "OMR")):
            k24 = gold["spotUsdOz"] / OZ * fx[cur]
            gold["local"][cc] = {"k24": round(k24, 2), "k22": round(k24 * 0.916, 2), "cur": cur, "spot": True,
                                 "basis": "International gold price (dealers add a premium)", "src": "https://gold-api.com/", "c": stamp}
    print("  ✓ Gold: spot $%s/oz; " % gold.get("spotUsdOz") + "  ".join(
        f"{cc.upper()} {v['k24']:g}" for cc, v in gold["local"].items()))
    return gold


# India customs on gold, same as data.js gold (tests/test_data.py keeps them in sync)
GOLD_JEWEL_FREE_G = {"woman": 40, "other": 20}
GOLD_ELIGIBLE_RATE = 15
GOLD_OTHER_RATE = 38.5


def gold_faq(gold, fx, india24, ae_inr24, stamp):
    """Plain-text questions and answers for /p/gold/ (also sent as FAQPage JSON-LD)."""
    india = gold["local"]["in"]
    ae = gold["local"].get("ae")
    faq = []
    if ae:
        d = india24 - ae_inr24
        faq.append(("Is gold cheaper in Dubai than in India today?",
                    f"{'Yes' if d > 0 else 'No'}. On {stamp[:10]}, 24K gold is AED {ae['k24']:,.2f} a gram in Dubai (about {money('in', ae_inr24)}, "
                    f"before 5% VAT on jewellery) and {money('in', india24)} in India including 3% GST: "
                    f"{money('in', abs(d))} a gram {'cheaper' if d > 0 else 'dearer'} in Dubai. Making charges and Indian customs duty "
                    "can take away the difference, so compare the final price."))
    faq.append(("What is today's IBJA gold rate?",
                f"The India Bullion and Jewellers Association (IBJA) rate is {money('in', india['k24'])} a gram for 24K (999) gold"
                + (f" and {money('in', india['k22'])} for 22K" if india.get("k22") else "")
                + f", before 3% GST and making charges. 10 grams of 24K: {money('in', india['k24'] * 10)}."))
    faq.append(("How much gold can I bring from Dubai to India duty-free?",
                f"Only jewellery, and only if you have lived abroad for more than a year: {GOLD_JEWEL_FREE_G['woman']} g for women and "
                f"{GOLD_JEWEL_FREE_G['other']} g for others (Baggage Rules 2026). Coins and bars have no duty-free allowance."))
    faq.append(("How much customs duty is charged on gold brought from abroad?",
                f"Passengers who have lived abroad for 6 months or more can bring up to 1 kg of gold in any form at a concessional "
                f"{GOLD_ELIGIBLE_RATE}% duty, paid in foreign currency. Anyone else pays the general baggage rate, about {GOLD_OTHER_RATE:g}%, "
                "on gold above the duty-free allowance. Rules change often: check with CBIC before you travel."))
    return faq


def write_gold_page(gold, fx, stamp):
    """Static, search-friendly gold page at /p/gold/: the one gold page in search (gold.html, the calculator,
    points its canonical here). Built for what people search: Dubai's rate today, the IBJA rate, 22K, 10 g."""
    if not (gold.get("local", {}).get("in") and fx):
        return
    e = htmlmod.escape
    inr = lambda cur: fx["INR"] / fx[cur]  # noqa: E731
    india = gold["local"]["in"]
    india24 = india["k24"] * 1.03
    rows = []
    for cc in ["in", "ae", "th", "sg", "us", "uk", "au", "nz", "ca", "jp", "fr", "de", "it", "es", "hk", "my", "vn", "kr", "sa", "qa", "om"]:
        g = gold["local"].get(cc)
        if not g:
            continue
        per_g_inr = g["k24"] * inr(g["cur"])
        diff = "" if cc == "in" else f"{(india24 - per_g_inr) / india24 * 100:.1f}% cheaper" if per_g_inr < india24 else f"{(per_g_inr - india24) / india24 * 100:.1f}% dearer"
        k22 = money(cc, g["k22"]) if g.get("k22") else "—"
        rows.append(f"<tr><td>{e(COUNTRY_NAME[cc])}</td><td>{e(money(cc, g['k24']))}</td><td>{e(k22)}</td>"
                    f"<td>{e(money('in', per_g_inr * 10))}</td><td>{e(diff)}</td></tr>")
    ae = gold["local"].get("ae")
    ae_inr = ae["k24"] * inr("AED") if ae else None
    day = stamp[:10]
    title = f"Gold rate today in Dubai vs India: 24K & 22K per gram, 10 g, IBJA rate ({day}) | PriceBridge"
    desc = (f"24K gold today: {money('in', india['k24'])}/g in India (IBJA, +3% GST)"
            + (f" vs AED {ae['k24']:,.2f}/g in Dubai (≈ {money('in', ae_inr)}/g)" if ae else "")
            + (f". 22K: {money('in', india['k22'])}/g in India" + (f", AED {ae['k22']:,.2f}/g in Dubai" if ae and ae.get("k22") else "") if india.get("k22") else "")
            + f". Rates in {len(rows)} countries and the customs duty for bringing gold to India.")
    sections = []
    if ae:
        d = india24 - ae_inr
        sections.append(("Dubai gold rate today",
                         f"Dubai City of Gold's suggested retail rate is AED {ae['k24']:,.2f} a gram for 24K"
                         + (f" and AED {ae['k22']:,.2f} for 22K" if ae.get("k22") else "")
                         + f", before 5% VAT and making charges. That's about {money('in', ae_inr)} a gram, or {money('in', ae_inr * 10)} for 10 grams of 24K, "
                         f"{money('in', abs(d))} a gram {'less' if d > 0 else 'more'} than India's rate with GST."))
    sections.append(("IBJA gold rate today (India)",
                     f"The IBJA rate is {money('in', india['k24'])} a gram for 24K"
                     + (f" and {money('in', india['k22'])} for 22K" if india.get("k22") else "")
                     + f", excluding 3% GST and making charges: {money('in', india['k24'] * 10)} for 10 grams of 24K, "
                     f"or {money('in', india24 * 10)} with GST."))
    sec_html = "".join(f"<h2>{e(h)}</h2>\n<p>{e(t)}</p>\n" for h, t in sections)
    faq = gold_faq(gold, fx, india24, ae_inr, stamp)
    faq_html = "".join(f"<h3>{e(q)}</h3>\n<p>{e(a)}</p>\n" for q, a in faq)
    faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}
    page = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{PAGE_SECURITY}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/p/gold/">
<meta property="og:title" content="Gold rate today — Dubai vs India"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE}/og-image.png"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld_json(faq_ld)}</script>
{SITE_HEAD}
</head>{site_top("/gold.html")}
<p class="crumbs"><a href="/">← All products</a></p>
<h1>Gold rate today: Dubai vs India and {len(rows) - 2} more countries</h1>
<p>{e(desc)}</p>
<div class="scroll"><table><tr><th>Country</th><th>24K per gram</th><th>22K per gram</th><th>24K, 10 g in rupees</th><th>vs India (incl. GST)</th></tr>{fold_rows(rows)}</table></div>
{more_button(len(rows) - TABLE_SHOWN)}
<p><a class="btn btn--primary" href="/gold.html">Calculate jewellery &amp; customs duty →</a></p>
{sec_html}
<h2>Questions about buying gold abroad</h2>
{faq_html}
<p><small>Updated {stamp[:16].replace('T', ' ')} UTC. India: IBJA rate excl. 3% GST. Dubai: Dubai City of Gold suggested retail rate excl. VAT. Thailand: Gold Traders Association bar price. US, UK, Singapore, Australia, New Zealand, Canada, Japan, France, Germany, Italy, Spain, Hong Kong, Malaysia, Vietnam, South Korea, Saudi Arabia, Qatar, Oman: international gold price. Rates per gram, before making charges.</small></p>
{SITE_BOTTOM}
"""
    d = os.path.join(ROOT, "p", "gold")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)


# ================================================================ silver
def silver_spot():
    d = json.loads(fetch("https://api.gold-api.com/price/XAG"))
    return float(d["price"]), d.get("updatedAt")


def silver_india():
    """IBJA 999 silver rate (INR per kg, excluding 3% GST) - latest point of the rate chart on ibjarates.com."""
    url = "https://ibjarates.com/"
    page = fetch(url)
    m = re.search(r'id="HdnSilver"[^>]*value="([^"]*)"', page) or re.search(r'value="([^"]*)"[^>]*id="HdnSilver"', page)
    if not m:
        raise RuntimeError("IBJA silver data not found")
    d = json.loads(htmlmod.unescape(m.group(1)))
    per_kg = float(d["silverRate"][-1])
    return {"g999": round(per_kg / 1000, 2), "perKg": per_kg, "date": d["labels"][-1], "cur": "INR", "src": url,
            "basis": "IBJA 999 silver rate, excluding 3% GST"}


def build_silver(fx, prev, stamp, problems):
    old = (prev or {}).get("silver") or {}
    sv = {"t": stamp, "local": {}}
    try:
        spot, spot_t = silver_spot()
        sv.update(spotUsdOz=spot, spotT=spot_t or stamp, spotSrc="https://gold-api.com/")
    except Exception as e:  # noqa: BLE001
        problems.append(f"silver spot: {e}")
        if old.get("spotUsdOz"):
            sv.update(spotUsdOz=old["spotUsdOz"], spotT=old.get("spotT"), spotSrc=old.get("spotSrc"), spotStale=True)
    try:
        sv["local"]["in"] = dict(silver_india(), c=stamp)
    except Exception as e:  # noqa: BLE001
        problems.append(f"silver in: {e}")
        if old.get("local", {}).get("in"):
            sv["local"]["in"] = dict(old["local"]["in"], stale=True)
    if sv.get("spotUsdOz") and fx:  # no official retail silver rate abroad: international price (dealers add a premium)
        for cc in ("us", "ae", "sg", "uk", "th", "au", "nz", "ca", "jp", "fr", "de", "it", "es", "hk", "my", "vn", "kr", "sa", "qa", "om"):
            cur = CURRENCY[cc]
            sv["local"][cc] = {"g999": round(sv["spotUsdOz"] / OZ * fx[cur], 4), "cur": cur, "spot": True, "c": stamp,
                               "basis": "International silver price (dealers add a premium)", "src": "https://gold-api.com/"}
    print("  ✓ Silver: spot $%s/oz; " % sv.get("spotUsdOz") + "  ".join(
        f"{cc.upper()} {v['g999']:g}/g" for cc, v in sv["local"].items()))
    return sv


def write_silver_page(sv, fx, stamp):
    """Static, search-friendly summary page at /p/silver/ (the calculator is /silver.html)."""
    if not (sv.get("local", {}).get("in") and fx):
        return
    e = htmlmod.escape
    inr = lambda cur: fx["INR"] / fx[cur]  # noqa: E731
    india = sv["local"]["in"]
    india_kg = india["g999"] * 1000 * 1.03
    rows = []
    for cc in ["in", "ae", "sg", "us", "uk", "th", "au", "nz", "ca", "jp", "fr", "de", "it", "es", "hk", "my", "vn", "kr", "sa", "qa", "om"]:
        g = sv["local"].get(cc)
        if not g:
            continue
        kg_inr = g["g999"] * 1000 * inr(g["cur"])
        diff = "" if cc == "in" else f"{(india_kg - kg_inr) / india_kg * 100:.1f}% cheaper" if kg_inr < india_kg else f"{(kg_inr - india_kg) / india_kg * 100:.1f}% dearer"
        rows.append(f"<tr><td>{e(COUNTRY_NAME[cc])}</td><td>{e(money(cc, g['g999'] * 1000))}</td><td>{e(money('in', kg_inr))}</td><td>{e(diff)}</td></tr>")
    title = f"Silver rate today: India vs Dubai, Singapore, US, UK & Thailand ({stamp[:10]}) | PriceBridge"
    desc = (f"999 silver: {money('in', india['g999'] * 1000)}/kg in India (+3% GST)"
            + (f" vs about ${sv['spotUsdOz'] / OZ * 1000:,.0f}/kg internationally" if sv.get("spotUsdOz") else "")
            + ". Compare silver rates, VAT and Indian customs duty for bringing silver home.")
    page = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{PAGE_SECURITY}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/p/silver/">
<meta property="og:title" content="Silver rate today — India vs abroad"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE}/og-image.png"><meta name="twitter:card" content="summary_large_image">
{SITE_HEAD}
</head>{site_top("/silver.html")}
<p class="crumbs"><a href="/">← All products</a></p>
<h1>Silver rate today: India vs abroad</h1>
<p>{e(desc)}</p>
<div class="scroll"><table><tr><th>Country</th><th>999 silver per kg</th><th>≈ in rupees</th><th>vs India (incl. GST)</th></tr>{fold_rows(rows)}</table></div>
{more_button(len(rows) - TABLE_SHOWN)}
<p><a class="btn btn--primary" href="/silver.html">Calculate VAT &amp; customs duty →</a></p>
<p><small>Updated {stamp[:16].replace('T', ' ')} UTC. India: IBJA 999 silver rate excl. 3% GST. Other countries: international silver price before VAT and dealer premium. Silver bars and coins get no duty-free allowance when brought into India; use the calculator for duty.</small></p>
{SITE_BOTTOM}
"""
    d = os.path.join(ROOT, "p", "silver")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)


# ================================================================ build
def load_previous():
    try:
        txt = open(OUTPUT, encoding="utf-8").read()
        return json.loads(txt[txt.index("{"): txt.rindex("}") + 1])
    except Exception:  # noqa: BLE001
        return {"products": []}


def fetch_fx():
    try:
        rates = json.loads(fetch("https://open.er-api.com/v6/latest/USD"))["rates"]
        return {c: rates[c] for c in CURRENCY.values()}
    except Exception:  # noqa: BLE001
        return None


def build_scraped(p, old_vars, stamp, problems):
    src = p["source"]
    parser = PARSERS[src["type"]]
    got, image, sources = {}, None, {}
    for cc in COUNTRIES:
        if cc not in p.get("countries", COUNTRIES) or (src["type"] == "samsung" and cc in SAMSUNG_SKIP):
            continue
        try:
            out, url, img = parser(src, p, cc)
            got[cc] = out
            sources[cc] = url
            image = image or (img if cc in ("us", "in") else None) or image
            if not image and img:
                image = img
        except Exception as e:  # noqa: BLE001
            problems.append(f"{p['id']} [{cc}]: {e}")
    variants = []
    for v in p["variants"]:
        label = v if isinstance(v, str) else v["label"]
        shown = label + p.get("suffix", "")
        prev = old_vars.get(shown, {}).get("p", {})
        prices = {}
        for cc in COUNTRIES:
            hit = got.get(cc, {}).get(label)
            if hit:
                prices[cc] = dict(hit, c=stamp, s=sources[cc])
            elif prev.get(cc, {}).get("c"):
                prices[cc] = dict(prev[cc], stale=True)  # keep last known price
        if p.get("notInIndia"):  # not sold in India: compare the other countries with each other
            if prices:
                variants.append({"label": shown, "p": prices})
            continue
        if "in" not in prices:
            problems.append(f"{p['id']} {label}: not on sale in India right now - size skipped")
            continue
        if len(prices) < 2:
            continue
        variants.append({"label": shown, "p": prices})
    return variants, image


def build_store(p, old_vars, stamp, problems):
    variants, image = [], None
    for var in p["variants"]:
        prev = old_vars.get(var["label"], {}).get("p", {})
        prices = {}
        for cc in COUNTRIES:
            spec = var.get(cc)
            if not spec:
                continue
            if spec.get("url"):
                try:
                    r = STORE_PARSERS[spec.get("type", "jsonld")](spec)
                    if r.get("cur") and r["cur"] != CURRENCY[cc]:  # e.g. a regional store that charges in USD
                        raise RuntimeError(f"store prices in {r['cur']}, not {CURRENCY[cc]} - skipped")
                    k = 1 + spec.get("addGst", 0) / 100  # store shows prices before GST (e.g. HobiTech)
                    e = {"a": round(r["price"] * k, 2), "c": stamp, "s": spec["url"]}
                    if spec.get("noTax"):   # sold tax-free there (e.g. CPAP machines in Australia): no GST to add or refund
                        e["nt"] = True
                    if r.get("list"):
                        e["l"] = round(r["list"] * k, 2)
                    if not r.get("inStock", True):
                        e["oos"] = True
                    prices[cc] = e
                    image = image or r.get("image")
                    continue
                except Exception as ex:  # noqa: BLE001
                    problems.append(f"{p['id']} {var['label']} [{cc}]: {ex}")
                    if prev.get(cc, {}).get("c") and spec.get("manual") is None:  # a hand-entered fallback beats an old price
                        prices[cc] = dict(prev[cc], stale=True)
                        continue
            if spec.get("manual") is not None:
                prices[cc] = {"a": spec["manual"], "m": True, "s": spec.get("page")}
        if p.get("notInIndia") and prices:
            variants.append({"label": var["label"], "p": prices})
        elif "in" in prices and len(prices) >= 2:
            variants.append({"label": var["label"], "p": prices})
        else:
            problems.append(f"{p['id']} {var['label']}: not enough prices - variant skipped")
    return variants, image


def pick_image(p, scraped, previous):
    """Photo for a product. Store products use the shop's photo and fall back to the catalog one. For
    Apple/Samsung pages a catalog `image` wins, because their share image is sometimes an accessory
    (HomeView's is its power adapter). `pinImage` does the same for a store product whose shop shares
    something else (Motorola's share image is a white "signature 27" logo, invisible on the site)."""
    if p.get("image") and (p.get("pinImage") or p.get("basis") != "store"):
        return p["image"]
    return scraped or previous or p.get("image")


def update_history(products, stamp, gold=None, silver=None):
    try:
        hist = json.load(open(HISTORY, encoding="utf-8"))
    except Exception:  # noqa: BLE001
        hist = {}
    day = stamp[:10]
    for p in products:
        for v in p["variants"]:
            for cc, e in v["p"].items():
                if e.get("m") or e.get("stale"):
                    continue
                key = f"{p['id']}|{v['label']}|{cc}"
                series = hist.setdefault(key, [])
                if series and series[-1][0] == day:
                    series[-1][1] = e["a"]
                else:
                    series.append([day, e["a"]])
                del series[:-400]
    for cc, g in ((gold or {}).get("local") or {}).items():
        if g.get("stale"):
            continue
        series = hist.setdefault(f"gold|24K|{cc}", [])
        if series and series[-1][0] == day:
            series[-1][1] = g["k24"]
        else:
            series.append([day, g["k24"]])
        del series[:-400]
    for cc, g in ((silver or {}).get("local") or {}).items():
        if g.get("stale"):
            continue
        series = hist.setdefault(f"silver|kg|{cc}", [])
        val = round(g["g999"] * 1000, 2)
        if series and series[-1][0] == day:
            series[-1][1] = val
        else:
            series.append([day, val])
        del series[:-400]
    with open(HISTORY, "w", encoding="utf-8") as f:
        json.dump(hist, f, separators=(",", ":"))
    return hist


# ---------------------------------------------------------------- landed cost (same rules as the site)
# Mirrors data.js (countries, the default US state / Canadian province, the default way of paying) so the
# product pages name the same cheapest country as the homepage. tests/test_data.py keeps the two in sync.
# cc: (price includes tax, VAT %, tourist refund (share of VAT, fee, minimum spend) or None, sales tax added)
TAX_RULES = {
    "us": (False, 0, None, "state"), "ae": (True, 5, (0.87, 3.6, 250), None), "sg": (True, 9, (0.95, 0, 100), None),
    "uk": (True, 20, None, None), "th": (True, 7, (0.76, 0, 2000), None), "au": (True, 10, (1, 0, 300), None),
    "nz": (True, 15, None, None), "ca": (False, 0, None, "province"), "jp": (True, 10, (1, 0, 5500), None),
    "fr": (True, 20, (0.72, 0, 100.01), None), "de": (True, 19, (0.75, 0, 50.01), None), "it": (True, 22, (0.75, 0, 70.01), None),
    "es": (True, 21, (0.75, 0, 0), None), "hk": (True, 0, None, None), "my": (True, 0, None, None),
    "vn": (True, 10, (0.85, 0, 2000000), None), "kr": (True, 10, (0.75, 0, 15000), None), "sa": (True, 15, (0.8, 0, 500), None),
}
DEFAULT_SALES_TAX = {"state": 8.85, "province": 13}   # California, Ontario: the site's defaults
DEFAULT_CARD_FEE = 4.13                               # credit/debit card: 3.5% markup + 18% GST, the site's default


def landed_inr(cc, local, fx, no_tax=False):
    """Rupees to buy at `local` price in country cc: local tax, tourist refund and card fee, like app.js calcCountry.
    no_tax: the item is sold tax-free there ("nt" on the price), so there is nothing to add or refund."""
    included, vat, refund, sales = (True, 0, None, None) if no_tax else TAX_RULES[cc]
    if included:
        vat_part, gross = local * vat / (100 + vat), local
    else:
        vat_part, gross = 0, local * (1 + DEFAULT_SALES_TAX[sales] / 100)
    back = max(0, vat_part * refund[0] - refund[1]) if refund and gross >= refund[2] else 0
    return (gross - back) / fx[CURRENCY[cc]] * fx["INR"] * (1 + DEFAULT_CARD_FEE / 100)


# ---------------------------------------------------------------- SEO pages
def money(cc, a):
    sym = {"INR": "₹", "USD": "$", "AED": "AED ", "SGD": "S$", "GBP": "£", "THB": "฿", "AUD": "A$", "NZD": "NZ$", "CAD": "CA$", "JPY": "¥", "EUR": "€", "HKD": "HK$", "MYR": "RM", "VND": "₫", "KRW": "₩", "SAR": "SAR ", "QAR": "QAR ", "OMR": "OMR "}[CURRENCY[cc]]
    if cc == "in":
        s = f"{a:,.0f}"
        # Indian digit grouping
        n = str(int(round(a)))
        s = n[-3:]
        n = n[:-3]
        while n:
            s = n[-2:] + "," + s
            n = n[:-2]
        return "₹" + s
    if cc in ("jp", "kr", "vn"):  # no minor units in practice
        return f"{sym}{a:,.0f}"
    return f"{sym}{a:,.2f}".replace(".00", "")


# Countries Indians search for most ("iphone 17 price in dubai in indian rupees"): Search Console, Dec 2026.
# They lead the title, description and per-country sections of the product pages.
SEARCH_ORDER = ["ae", "us", "th", "sg", "uk", "jp", "my", "hk", "au", "ca", "nz", "vn", "kr", "sa", "fr", "de", "it", "es"]
SEARCH_NAME = {"ae": "Dubai", "us": "USA", "uk": "UK"}          # the names people type; others as COUNTRY_NAME
PROSE_NAME = {"us": "the USA", "uk": "the UK", "ae": "Dubai"}
TAX_NAME = {"sg": "GST", "au": "GST", "nz": "GST", "jp": "consumption tax", "kr": "VAT", "ca": "HST"}
# India customs for personal baggage, same as data.js customs (tests/test_data.py keeps them in sync)
CUSTOMS_ALLOWANCE_INR = 75000
CUSTOMS_DUTY = 38.5


def search_name(cc):
    return SEARCH_NAME.get(cc, COUNTRY_NAME[cc])


def prose_name(cc):
    return PROSE_NAME.get(cc, COUNTRY_NAME[cc])


def tax_words(cc, local, no_tax=False):
    """How the rupee figure was reached, e.g. "with 5% VAT included, minus the tourist VAT refund"."""
    if no_tax:
        return "with no tax on this item (so no tourist refund either)"
    included, vat, refund, sales = TAX_RULES[cc]
    if not included:
        where = "California sales tax" if sales == "state" else "Ontario HST"
        return f"plus {DEFAULT_SALES_TAX[sales]:g}% {where}"
    if not vat:
        return "with no sales tax to add"
    name = TAX_NAME.get(cc, "VAT")
    words = f"with {vat}% {name} included"
    if refund and local >= refund[2]:
        words += f", minus the tourist {name} refund"
    return words


def upper_first(s):
    return s[:1].upper() + s[1:]


def compare_words(x, ref):
    """"₹4,243 (4.2%) less" / "₹1,200 (1.3%) more" than ref."""
    d = ref - x
    pct = abs(d) / ref * 100
    return f"{money('in', abs(d))} ({pct:.1f}%) {'less' if d > 0 else 'more'}"


def product_faq(p, v, rows, best, in_price, fx):
    """Plain-text questions and answers for a product page (also sent as FAQPage JSON-LD)."""
    name, label = p["name"], v["label"]
    by_cc = {cc: (a, x) for cc, a, x in rows if cc != "in" and x}
    faq = []
    if p.get("notInIndia"):
        a = f"Not officially: {p['brand']} doesn't sell the {name} in India."
        if best:
            a += f" The cheapest place to buy it is {prose_name(best[0])}, at {money(best[0], best[1])} (about {money('in', best[2])})."
        faq.append((f"Is the {name} sold in India?", a))
    elif "ae" in by_cc and in_price:
        # The same verdict as the product's own Dubai page: customs duty decides it, not the price tag
        f = route_facts(p, "ae", fx)
        a = (f"{route_verdict(p, f)[1]} The {name} ({label}) costs {money('ae', f['a'])} in Dubai: about {money('in', f['x'])} "
             f"{tax_words('ae', f['a'], f['nt'])} and a {DEFAULT_CARD_FEE}% card fee")
        a += f", then about {money('in', f['duty'])} customs duty" if f["duty"] else ""
        faq.append((f"Is the {name} cheaper in Dubai than in India?", a + f". In India it costs {money('in', in_price)}."))
    if by_cc:
        top = sorted(by_cc.items(), key=lambda kv: kv[1][1])[:3]
        parts = [f"{prose_name(cc)} (about {money('in', x)})" for cc, (_, x) in top]
        listed = ", ".join(parts[:-1]) + " and " + parts[-1] if len(parts) > 1 else parts[0]
        a = f"Counting local tax, tourist refunds and a card fee, the cheapest {'are' if len(parts) > 1 else 'is'} {listed}."
        if in_price and not p.get("notInIndia"):
            a += f" In India it costs {money('in', in_price)}."
            f = route_facts(p, top[0][0], fx)
            if f["duty"]:
                a += (f" Customs duty takes the {name} from {prose_name(f['cc'])} to about {money('in', f['total'])}, "
                      f"{compare_words(f['total'], in_price)} than in India.")
        faq.append((f"Which country is the cheapest to buy the {name}?", a))
    if p.get("importBan"):
        faq.append((f"Can I bring the {name} from abroad to India?",
                    "No. India bans importing drones, so customs usually detains or seizes one found in your baggage."))
    elif best:
        over = best[2] - CUSTOMS_ALLOWANCE_INR
        a = (f"Each adult can bring goods worth up to {money('in', CUSTOMS_ALLOWANCE_INR)} into India duty-free in their own baggage "
             f"(Baggage Rules 2026). Above that, customs charges about {CUSTOMS_DUTY:g}% on the amount over the allowance. ")
        if over > 0:
            a += (f"Bought in {prose_name(best[0])} for about {money('in', best[2])}, the {name} is {money('in', over)} over it, "
                  f"so the duty would be about {money('in', over * CUSTOMS_DUTY / 100)}.")
        else:
            a += f"Bought in {prose_name(best[0])} for about {money('in', best[2])}, the {name} is within the allowance, so no duty is due."
        if p.get("customs"):
            a = LAPTOP_DUTY if p["customs"] == "laptop" else tv_duty_words(best[2])
        faq.append((f"How much customs duty do I pay to bring the {name} from abroad?", a))
    notes = [] if p.get("importBan") else (p.get("compat") or [])   # drones: the ban answer above says it all
    if notes:
        general = [n["text"] for n in notes if n.get("cc") == "*"]
        local = []
        for cc in ("ae", "us"):
            for n in notes:
                ccs = n.get("cc") if isinstance(n.get("cc"), list) else [n.get("cc")]
                if cc in ccs:
                    local.append(f"Bought in {prose_name(cc)}: {n['text']}")
        a = " ".join(general + local)
        if a:
            faq.append((f"Will the {name} work in India if I buy it abroad?", a))
    return faq


# Catalog fields copied as they are into prices.js, for the app and the generated pages.
PUBLISHED_FIELDS = ("id", "name", "brand", "category", "gst", "tagline", "customs", "note", "compat", "offers", "importBan",
                    "notInIndia", "inRef", "next", "photos", "view3d")


def tagline_html(p):
    """The one-line description under a page's title, or nothing."""
    return f'\n<p class="tagline">{htmlmod.escape(p["tagline"])}</p>' if p.get("tagline") else ""


# Hand-written pages in the sitemap. gold.html and silver.html are left out: their canonical address is /p/gold/ and /p/silver/.
STATIC_PAGES = ("forex.html", "celebrities.html", "check.html", "customs.html", "about.html", "contact.html", "privacy.html", "disclosure.html")
PAGES_REV = 2       # raise by one when the wording of the generated pages changes, so the sitemap says they changed


def page_signatures(products):
    """{sitemap address: fingerprint of what the page is about}, for write_sitemap. Store prices and product facts count;
    exchange rates don't, or every page would look new every day. Gold and silver have none: their rates are daily."""
    def sig(*parts):
        return hashlib.sha256(json.dumps([PAGES_REV, *parts], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]

    def prices(p, ccs=None):
        return [[v["label"], {cc: [x["a"], bool(x.get("nt"))] for cc, x in v["p"].items() if ccs is None or cc in ccs}] for v in p["variants"]]

    def text(name):
        try:
            with open(os.path.join(ROOT, name), encoding="utf-8") as f:
                return re.sub(r"\?v=\d+", "", f.read())
        except FileNotFoundError:       # unit tests write pages to an empty folder
            return ""

    facts = {p["id"]: [p.get(k) for k in PUBLISHED_FIELDS] for p in products}
    everything = sig([[facts[p["id"]], prices(p)] for p in products])
    out = {f"{SITE}/": sig(everything, text("index.html")), f"{SITE}/drops/": everything, f"{SITE}/trip/": everything}
    out.update({f"{SITE}/{page}": sig(text(page)) for page in STATIC_PAGES})
    for lang in LANGS:
        out[SITE + lang_url(lang)] = everything
    for cc in SEARCH_ORDER:
        out[f"{SITE}/trip/{country_slug(cc)}/"] = sig([[facts[p["id"]], prices(p, ("in", cc))] for p in products if any(cc in v["p"] for v in p["variants"])], travel_box(cc))
    out[f"{SITE}/cheapest/"] = everything
    for g in GUIDES:
        out[SITE + guide_url(g)] = sig([[facts[p["id"]], prices(p)] for p in guide_products(g, products)])
    for p in products:
        whole = sig(facts[p["id"]], prices(p))
        for url in [f"{SITE}/p/{p['id']}/"] + [SITE + lang_url(lang, p["id"]) for lang in LANGS]:
            out[url] = whole
        for cc in ROUTE_COUNTRIES:
            out[SITE + route_url(p["id"], cc)] = sig(facts[p["id"]], prices(p, ("in", cc)))
    return out


def write_sitemap(urls, signatures, today):
    """sitemap.xml with honest lastmod dates: a page's date moves only when its fingerprint does (kept in lastmod.json).
    If every page claimed to change every day, search engines would learn to ignore the dates."""
    path = os.path.join(ROOT, "lastmod.json")
    try:
        with open(path, encoding="utf-8") as f:
            before = json.load(f)
    except (OSError, ValueError):
        before = {}
    state = {}
    for url in urls:
        s, old = signatures.get(url), before.get(url)
        state[url] = old if s and old and old[0] == s else [s, today]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=0)
        f.write("\n")
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for url, (_, day) in state.items():
            f.write(f"  <url><loc>{url}</loc><lastmod>{day}</lastmod></url>\n")
        f.write("</urlset>\n")


def before_you_buy(p, ccs):
    """Links in the text to the customs, forex and price checkers and the trip guides."""
    trips = [f'<a href="/trip/{country_slug(cc)}/">{htmlmod.escape(prose_name(cc))}</a>' for cc in ccs]
    trips = " or ".join([", ".join(trips[:-1]), trips[-1]] if len(trips) > 1 else trips)
    trips = f" Going to {trips}? See what else is worth buying there." if trips else ""
    if p.get("importBan"):
        return f'<p>See <a href="/customs.html">what else you can\'t bring to India</a>.{trips}</p>'
    return (f'<p>Before you buy abroad: <a href="/customs.html">check the customs duty on everything in your bag</a>, '
            f'<a href="/forex.html">compare forex cards</a> to pay less in card fees, or <a href="/check.html">work out a price you saw in a shop</a>.{trips}</p>')


def write_pages(products, fx, stamp, hist=None):
    e = htmlmod.escape
    urls = [SITE + "/", SITE + "/p/gold/", SITE + "/p/silver/"] + [f"{SITE}/{page}" for page in STATIC_PAGES]
    for p in products:
        v = p["variants"][0]
        rows, best = [], None
        for cc in COUNTRIES:
            if cc not in v["p"]:
                continue
            a = v["p"][cc]["a"]
            approx = (a if cc == "in" else landed_inr(cc, a, fx, v["p"][cc].get("nt"))) if fx else None
            rows.append((cc, a, approx))
            if cc != "in" and approx and (best is None or approx < best[2]):
                best = (cc, a, approx)
        in_price = v["p"].get("in", {}).get("a")
        by_cc = {cc: (a, x) for cc, a, x in rows if cc != "in" and x}
        lead = [cc for cc in SEARCH_ORDER if cc in by_cc][:3]
        quick = ", ".join(f"{search_name(cc)} {money(cc, by_cc[cc][0])} ≈ {money('in', by_cc[cc][1])}" for cc in lead)
        cheapest = ""
        if best:
            f = route_facts(p, best[0], fx)
            cheapest = (f"Cheapest abroad: {prose_name(best[0])} ≈ {money('in', best[2])}"
                        + (f", or {money('in', f['total'])} with customs duty." if f["duty"] else "."))
        if p.get("notInIndia"):
            # "ps5 pro cheapest in which country": name the cheapest first
            order = ([best[0]] + [cc for cc in lead if cc != best[0]])[:2] if best else []
            title = (f"{p['name']} price in Indian rupees: cheapest in " + ", ".join(f"{search_name(cc)} {money('in', by_cc[cc][1])}" for cc in order)
                     if order else f"{p['name']} price abroad in Indian rupees")
            desc = (f"{p['name']} isn't sold officially in India. " + (f"{quick} (with tax, tourist refund and card fee). " if quick else "")
                    + cheapest + " With Indian customs duty explained.")
        elif best:
            # The figures themselves: people saw these pages at positions 7-10 and rarely clicked (Search Console, Dec 2026)
            title = (f"{p['name']} price in Indian rupees: " + ", ".join(f"{search_name(cc)} {money('in', by_cc[cc][1])}" for cc in lead[:2])
                     + f", India {money('in', in_price)}")
            desc = (f"{p['name']} {v['label']}: {money('in', in_price)} in India. "
                    + (f"{quick} (with tax, tourist refund and card fee). " if quick else "") + cheapest)
        else:
            title = f"{p['name']} price in India and abroad | PriceBridge"
            desc = f"{p['name']} price in India and abroad, with all taxes and customs duty."
        if p.get("importBan"):
            desc = (f"{p['name']} {v['label']}: {money('in', in_price)} in India. "
                    "Can you bring one from abroad? No - India bans importing drones, so customs usually detains or seizes them. "
                    + (f"Prices abroad for reference: {quick}." if quick else ""))
        # One short section per country, most-searched first: "iPhone 17 price in Dubai in Indian rupees"
        ref = in_price if in_price and not p.get("notInIndia") else None
        sections = []
        for cc in [c for c in SEARCH_ORDER if c in by_cc]:
            a, x = by_cc[cc]
            line = (f"In {prose_name(cc)} the {p['name']} ({v['label']}) costs {money(cc, a)}. "
                    f"{upper_first(tax_words(cc, a, v['p'][cc].get('nt')))} and a {DEFAULT_CARD_FEE}% card fee, you pay about {money('in', x)}")
            line += f", {compare_words(x, ref)} than in India." if ref else "."
            f = route_facts(p, cc, fx)
            if ref and x < ref and f["duty"]:
                line += (f" Customs duty of about {money('in', f['duty'])} then makes it {money('in', abs(f['save']))} "
                         f"{'less' if f['save'] > 0 else 'more'} than in India.")
            if best and cc == best[0]:
                line += (" That's the lowest price abroad." if ref and x > ref
                         else " That's the cheapest of all the countries compared.")
            sections.append(f"<h3>{e(p['name'])} price in {e(search_name(cc))} in Indian rupees</h3>\n<p>{e(line)}</p>")
        faq = product_faq(p, v, rows, best, in_price, fx)
        faq_html = "".join(f"<h3>{e(q)}</h3>\n<p>{e(a)}</p>\n" for q, a in faq)
        wait_html = ""
        if v.get("w"):                    # its own section; also in the FAQ markup (same words as on the page)
            head, said = wait_words(p, v["w"])
            q = f"Should I buy the {p['name']} now or wait?"
            faq.append((q, f"{head}. " + " ".join(said)))
            wait_html = f"<h2>{e(q)}</h2>\n<p><strong>{e(head)}.</strong> {e(' '.join(said))}</p>"
        faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}
        # India first, then the cheapest countries; the rest wait behind a button (page.js), so the page stays short
        ranked = [r for r in rows if r[0] == "in"] + sorted((r for r in rows if r[0] != "in"), key=lambda r: r[2] or 0)
        extra = max(0, len(ranked) - TABLE_SHOWN)
        table = "".join(
            f"<tr{' hidden' if extra and i >= TABLE_SHOWN else ''}><td>{e(COUNTRY_NAME[cc])}{' ★' if best and cc == best[0] else ''}</td><td>{e(money(cc, a))}</td><td>{e(money('in', x)) if x and cc != 'in' else '—'}</td></tr>"
            for i, (cc, a, x) in enumerate(ranked))
        ld = {"@context": "https://schema.org", "@type": "Product", "name": p["name"], "brand": {"@type": "Brand", "name": p["brand"]},
              "image": p.get("image"), "description": desc,
              "offers": {"@type": "AggregateOffer", "priceCurrency": "INR", "lowPrice": round(min(x for _, _, x in rows if x) if fx else in_price),
                         "highPrice": round(max(x for _, _, x in rows if x) if fx else in_price), "offerCount": len(rows)}}
        page = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{PAGE_SECURITY}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/p/{p['id']}/">
{hreflang(SITE, p['id'])}
<link rel="alternate" type="application/atom+xml" title="{e(p['name'])} price drops" href="/p/{e(p['id'])}/feed.xml">
<script src="/p/go.js"></script>
<meta property="og:type" content="product"><meta property="og:site_name" content="PriceBridge">
<meta property="og:title" content="{e(p['name'])} — India vs abroad price">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/p/{p['id']}/">
<meta property="og:image" content="{e(p.get('image') or SITE + '/og-image.png')}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld_json(ld)}</script>
{f'<script type="application/ld+json">{ld_json(faq_ld)}</script>' if faq else ''}
{SITE_HEAD}
</head>{site_top()}
<p class="crumbs"><a href="/">← All products</a> · {lang_links('en', p['id'])}</p>
<h1>{e(p['name'])} price: India vs abroad, in Indian rupees</h1>{tagline_html(p)}
{f'<img src="{e(p["image"])}" alt="{e(p["name"])}" width="800" height="420">' if p.get('image') else ''}
<p>{e(desc)}</p>
<table><tr><th>Country</th><th>Store price ({e(v['label'])})</th><th>In rupees, before customs duty</th></tr>{table}</table>
{more_button(extra)}
<p><a class="btn btn--primary" href="/#p={e(p['id'])}">See full breakdown with taxes &amp; customs →</a></p>
{'<p>Compare with one country:</p>' + folded([f'<a href="/p/{e(p["id"])}/{country_slug(c)}/">{e(search_name(c))}</a>' for c in ROUTE_COUNTRIES if c in by_cc], sep=' ', wrap='<p class="pills">{}</p>') if any(c in by_cc for c in ROUTE_COUNTRIES) else ''}
{alert_box(f'/p/{p["id"]}/feed.xml', f'Hear when the {p["name"]} gets at least {FEED_DROP_PCT}% cheaper in India or abroad. Free, no sign-up.', '<a href="/drops/">See all recent price drops →</a>')}
{f'<h2>{e(p["name"])} price in each country, in Indian rupees</h2>' + folded(sections) if sections else ''}
{wait_html}
{f'<h2>Questions about buying the {e(p["name"])} abroad</h2>' + chr(10) + faq_html if faq_html else ''}
{before_you_buy(p, lead)}
{guide_link(p['id'])}
<p><small>Prices from official stores, checked {stamp[:16].replace('T', ' ')} UTC. "You pay" is worked out the same way as the full comparison with its default settings: local tax (US sales tax for California, Canadian tax for Ontario), the tourist tax refund where there is one, and a {DEFAULT_CARD_FEE}% card fee at the mid-market rate; Indian customs duty not included. ★ = cheapest.</small></p>
{SITE_BOTTOM}
"""
        d = os.path.join(ROOT, "p", p["id"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(page)
        urls.append(f"{SITE}/p/{p['id']}/")
    urls += write_route_pages(products, fx, stamp)
    urls += write_trip_pages(products, fx, stamp)
    urls += write_drop_feeds(products, hist or {}, fx, stamp)
    if fx:
        urls += write_lang_pages(sys.modules[__name__], products, fx, stamp)      # Hindi and Telugu
        urls += write_guides(sys.modules[__name__], products, fx, stamp)          # cheapest-country guides
    write_sitemap(urls, page_signatures(products), stamp[:10])


# ---------------------------------------------------------------- route and trip pages
# People search "<product> Dubai vs India" and "what to buy in Dubai cheaper than India" before a trip.
# Route pages answer the first for each product in the most-searched countries (/p/<id>/<country>/);
# trip guides answer the second, one per country (/trip/<country>/), from the same prices and rules.
ROUTE_COUNTRIES = SEARCH_ORDER[:8]          # Dubai, USA, Thailand, Singapore, UK, Japan, Malaysia, Hong Kong
COUNTRY_SLUG = {"ae": "dubai", "us": "usa", "uk": "uk", "hk": "hong-kong", "nz": "new-zealand", "kr": "south-korea",
                "sa": "saudi-arabia"}


def country_slug(cc):
    return COUNTRY_SLUG.get(cc, COUNTRY_NAME[cc].lower().replace(" ", "-"))


def duty_inr(x, kind=None):
    """Indian customs duty on one item worth x rupees brought back in personal baggage (nothing else bought).
    kind (catalog "customs"): "tv" never gets the allowance (Baggage Rules 2026, Annexure I); "laptop" is free (rule 5)."""
    if kind == "laptop":
        return 0
    return (x if kind == "tv" else max(0, x - CUSTOMS_ALLOWANCE_INR)) * CUSTOMS_DUTY / 100


LAPTOP_DUTY = "Nothing on one new laptop: every passenger aged 18 or over can bring one duty-free, on top of the usual allowance (Baggage Rules 2026)."


def tv_duty_words(x):
    return (f"TVs get no duty-free allowance (Baggage Rules 2026), so customs charges about {CUSTOMS_DUTY:g}% of the full price: "
            f"about {money('in', duty_inr(x, 'tv'))} on {money('in', x)}.")


def route_facts(p, cc, fx):
    """What buying the product's first variant in cc costs, all in, against India. None if there's no price there."""
    v = p["variants"][0]
    if cc not in v["p"]:
        return None
    a = v["p"][cc]["a"]
    no_tax = bool(v["p"][cc].get("nt"))
    x = landed_inr(cc, a, fx, no_tax)
    duty = 0 if p.get("importBan") else duty_inr(x, p.get("customs"))
    in_price = None if p.get("notInIndia") else v["p"].get("in", {}).get("a")
    total = x + duty
    return {"cc": cc, "a": a, "nt": no_tax, "x": x, "duty": duty, "total": total, "in": in_price, "label": v["label"],
            "save": (in_price - total) if in_price else None, "shop_cheaper": bool(in_price and x < in_price)}


def route_url(pid, cc):
    return f"/p/{pid}/{country_slug(cc)}/"


def route_verdict(p, f):
    """(css class, one-sentence answer) for "is it cheaper in <country> than in India?"."""
    where, name = prose_name(f["cc"]), p["name"]
    if p.get("importBan"):
        return "no", (f"Don't buy it abroad: India bans importing drones, so customs usually detains or seizes any {name} "
                      f"found in your baggage, even though it costs about {money('in', f['x'])} in {where}.")
    if f["in"] is None:
        return "", (f"{p['brand']} doesn't sell the {name} in India. In {where} it costs about {money('in', f['x'])}, "
                    f"or about {money('in', f['total'])} with Indian customs duty.")
    if f["save"] > 0:
        return "yes", (f"Yes. Buying the {name} in {where} saves about {money('in', f['save'])} "
                       f"({f['save'] / f['in'] * 100:.0f}%) compared with India, even after customs duty.")
    if f["shop_cheaper"]:
        return "no", (f"Only on the price tag. The {name} is {money('in', f['in'] - f['x'])} cheaper in {where}, but customs duty of "
                      f"about {money('in', f['duty'])} makes it {money('in', -f['save'])} more than buying it in India.")
    return "no", f"No. The {name} costs about {money('in', -f['save'])} more in {where} than in India, before any customs duty."


def gen_page(title, desc, canonical, body, lds=(), section="", wide=False):
    e = htmlmod.escape
    ld_tags = "".join(f'<script type="application/ld+json">{ld_json(x)}</script>\n' for x in lds)
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{PAGE_SECURITY}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}{canonical}">
<meta property="og:type" content="website"><meta property="og:site_name" content="PriceBridge">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{canonical}">
<meta property="og:image" content="{SITE}/og-image.png">
{ld_tags}{SITE_HEAD}
</head>{site_top(section, wide)}
{body}
{SITE_BOTTOM}
"""


def faq_ld(faq):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}


def write_file(rel_dir, html):
    d = os.path.join(ROOT, rel_dir)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)


def checked(stamp):
    return f"checked {stamp[:16].replace('T', ' ')} UTC"


def write_route_pages(products, fx, stamp):
    """/p/<id>/<country>/: "<product> price in Dubai vs India" with the full sum, customs duty included."""
    e = htmlmod.escape
    urls = []
    for p in products:
        facts = {cc: f for cc in COUNTRIES if cc != "in" for f in [route_facts(p, cc, fx)] if f}
        made = set()
        for cc in ROUTE_COUNTRIES:
            f = facts.get(cc)
            if not f:
                continue
            name, where, label = p["name"], search_name(cc), f["label"]
            cls, verdict = route_verdict(p, f)
            title = (f"{name} price in {where} in Indian rupees: {money('in', f['x'])}"
                     + (f" vs {money('in', f['in'])} in India" if f["in"] else " (not sold in India)"))
            desc = (f"{name} {label}: {money(cc, f['a'])} in {where} ≈ {money('in', f['x'])}"
                    + (f" vs {money('in', f['in'])} in India. " if f["in"] else ". ") + verdict)
            rows = [(f"Store price in {where}", money(cc, f["a"])),
                    (f"In rupees, {tax_words(cc, f['a'], f['nt'])} and a {DEFAULT_CARD_FEE}% card fee", money("in", f["x"]))]
            if not p.get("importBan"):
                rows.append(({"tv": f"Indian customs duty ({CUSTOMS_DUTY:g}% of the full price: TVs get no allowance)",
                              "laptop": "Indian customs duty (one new laptop per adult is duty-free)"}.get(
                                  p.get("customs"), f"Indian customs duty ({CUSTOMS_DUTY:g}% above the {money('in', CUSTOMS_ALLOWANCE_INR)} allowance)"),
                             money("in", f["duty"])))
            table = "".join(f"<tr><td>{e(k)}</td><td class=\"n\">{e(val)}</td></tr>" for k, val in rows)
            table += f"<tr class=\"total\"><td>Total if bought in {e(where)}</td><td class=\"n\">{e(money('in', f['total']))}</td></tr>"
            if f["in"]:
                table += f"<tr><td>Price in India</td><td class=\"n\">{e(money('in', f['in']))}</td></tr>"
            # Cheaper elsewhere?
            better = sorted((g for g in facts.values() if g["total"] < f["total"] and g["cc"] != cc), key=lambda g: g["total"])[:3]
            others = ""
            if better and not p.get("importBan"):
                items = "".join(
                    f"<li><a href=\"{route_url(p['id'], g['cc']) if g['cc'] in ROUTE_COUNTRIES else '/p/' + p['id'] + '/'}\">"
                    f"{e(COUNTRY_NAME[g['cc']])}</a>: about {e(money('in', g['total']))} with customs duty</li>" for g in better)
                others = f"<h2>Cheaper in another country?</h2>\n<ul>{items}</ul>"
            notes = []
            for n in ([] if p.get("importBan") else p.get("compat") or []):
                ccs = n.get("cc") if isinstance(n.get("cc"), list) else [n.get("cc")]
                if "*" in ccs or cc in ccs:
                    notes.append(n["text"])
            notes_html = (f"<h2>Will the {e(name)} from {e(where)} work in India?</h2>\n<ul>"
                          + "".join(f"<li>{e(t)}</li>" for t in notes) + "</ul>") if notes else ""
            faq = [(f"Is the {name} cheaper in {where} than in India?", verdict)]
            if not p.get("importBan"):
                if p.get("customs"):
                    faq.append((f"How much customs duty do I pay on the {name} from {where}?",
                                LAPTOP_DUTY if p["customs"] == "laptop" else tv_duty_words(f["x"])))
                else:
                    faq.append((f"How much customs duty do I pay on the {name} from {where}?",
                                f"Each adult can bring goods worth up to {money('in', CUSTOMS_ALLOWANCE_INR)} into India duty-free. "
                                + (f"At about {money('in', f['x'])}, the {name} is {money('in', f['x'] - CUSTOMS_ALLOWANCE_INR)} over it, "
                                   f"so the duty is about {money('in', f['duty'])} if it's the only thing you bring back."
                                   if f["duty"] else f"At about {money('in', f['x'])}, the {name} is within it, so no duty is due "
                                   "if it's the only thing you bring back.")))
            body = f"""<p class="crumbs"><a href="/">← All products</a> · <a href="/p/{e(p['id'])}/">{e(name)}: all countries</a> · <a href="/trip/{country_slug(cc)}/">Trip guide: {e(where)}</a></p>
<h1>{e(name)} price in {e(where)} vs India, in rupees</h1>{tagline_html(p)}
{f'<img src="{e(p["image"])}" alt="{e(name)}" width="800" height="420">' if p.get('image') else ''}
<p class="verdict {cls}">{e(verdict)}</p>
<table><tr><th>{e(name)} ({e(label)})</th><th class="n">Amount</th></tr>{table}</table>
{others}
{notes_html}
<h2>Questions</h2>
{''.join(f'<h3>{e(q)}</h3>{chr(10)}<p>{e(a)}</p>{chr(10)}' for q, a in faq)}
{before_you_buy(p, [])}
<p><a class="btn btn--primary" href="/#p={e(p['id'])}&amp;c={cc}">Change the card, state or tax settings →</a></p>
<p><small>Prices from official stores, {checked(stamp)}. Worked out like the full comparison with its default settings: local tax, the tourist tax refund where there is one, a {DEFAULT_CARD_FEE}% card fee at the mid-market rate, and India's baggage rules ({money('in', CUSTOMS_ALLOWANCE_INR)} duty-free per adult, about {CUSTOMS_DUTY:g}% duty above it), assuming this is the only thing you bring back.</small></p>"""
            slug = country_slug(cc)
            write_file(os.path.join("p", p["id"], slug), gen_page(title, desc, f"/p/{p['id']}/{slug}/", body, [faq_ld(faq)]))
            made.add(slug)
            urls.append(f"{SITE}/p/{p['id']}/{slug}/")
        # a price that disappeared (or a country dropped from the list) takes its old page with it
        d = os.path.join(ROOT, "p", p["id"])
        for slug in {country_slug(c) for c in COUNTRIES if c != "in"} - made:
            old = os.path.join(d, slug, "index.html")
            if os.path.isfile(old):
                os.remove(old)
                os.rmdir(os.path.dirname(old))
    return urls


def trip_tax_words(cc):
    included, vat, refund, sales = TAX_RULES[cc]
    if not included:
        return ("Shelf prices don't include sales tax; it's added at the till and varies by state. The figures here use California's "
                f"{DEFAULT_SALES_TAX['state']:g}%." if sales == "state" else
                f"Shelf prices don't include sales tax; it's added at the till. The figures here use Ontario's {DEFAULT_SALES_TAX['province']:g}% HST.")
    if not vat:
        return "There's no sales tax or VAT to add, so the shelf price is what you pay."
    name = TAX_NAME.get(cc, "VAT")
    if not refund:
        return f"Prices include {vat}% {name}, and tourists can't claim it back."
    share, fee, minimum = refund
    s = f"Prices include {vat}% {name}. As a tourist you can claim back about {share * 100:.0f}% of it"
    s += f" (less a fee of {money(cc, fee)})" if fee else ""
    s += f" on purchases of at least {money(cc, minimum)}" if minimum >= 1 else " on your purchases"
    return s + "; the figures here already take the refund off."


# Travel services linked from the trip guides, each with its page per country (or "" for any other country).
# Both programmes run at the affiliate network in affiliate.js and allow text links (checked 1 January 2027).
# Change these together with disclosure.html (tests/test_data.py compares them).
TRAVEL_PARTNERS = {
    "Airalo": {"ae": "https://www.airalo.com/united-arab-emirates-esim", "us": "https://www.airalo.com/united-states-esim",
               "uk": "https://www.airalo.com/united-kingdom-esim", "th": "https://www.airalo.com/thailand-esim",
               "sg": "https://www.airalo.com/singapore-esim", "jp": "https://www.airalo.com/japan-esim",
               "my": "https://www.airalo.com/malaysia-esim", "hk": "https://www.airalo.com/hong-kong-esim",
               "au": "https://www.airalo.com/australia-esim", "ca": "https://www.airalo.com/canada-esim",
               "nz": "https://www.airalo.com/new-zealand-esim", "vn": "https://www.airalo.com/vietnam-esim",
               "kr": "https://www.airalo.com/south-korea-esim", "sa": "https://www.airalo.com/saudi-arabia-esim",
               "fr": "https://www.airalo.com/france-esim", "de": "https://www.airalo.com/germany-esim",
               "it": "https://www.airalo.com/italy-esim", "es": "https://www.airalo.com/spain-esim"},
    "Klook": {"ae": "https://www.klook.com/en-IN/destination/c78-dubai/", "us": "https://www.klook.com/en-IN/destination/co1028-united-states/",
              "th": "https://www.klook.com/en-IN/destination/co1004-thailand/", "sg": "https://www.klook.com/en-IN/destination/co1015-singapore/",
              "uk": "https://www.klook.com/en-IN/destination/co1032-united-kingdom/", "jp": "https://www.klook.com/en-IN/destination/co1012-japan/",
              "my": "https://www.klook.com/en-IN/destination/co1019-malaysia/", "hk": "https://www.klook.com/en-IN/destination/c2-hong-kong/",
              "vn": "https://www.klook.com/en-IN/destination/co1013-vietnam/", "kr": "https://www.klook.com/en-IN/destination/co1010-south-korea/",
              "fr": "https://www.klook.com/en-IN/destination/co1033-france/", "it": "https://www.klook.com/en-IN/destination/co1027-italy/",
              "": "https://www.klook.com/en-IN/"},
}


def affiliate_url(url):
    """The affiliate address for url, in the format affiliate.js uses; "" while that is switched off."""
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "affiliate.js"), encoding="utf-8") as f:
        m = re.search(r'^ +link: "(https://[^"{}]+\{url\}[^"{}]*)",$', f.read(), re.M)
    return m.group(1).replace("{url}", urllib.parse.quote(url, safe="")) if m else ""


def travel_box(cc):
    """"Book before you fly" on a trip guide: labelled affiliate links. Nothing while affiliate links are off."""
    e, where = htmlmod.escape, prose_name(cc)
    place = "the UAE" if cc == "ae" else where           # an eSIM covers the country, not the city

    def link(partner, text):
        pages = TRAVEL_PARTNERS[partner]
        return (f'<a href="{e(affiliate_url(pages.get(cc) or pages[""]))}" target="_blank" rel="noopener sponsored nofollow">{e(text)} ↗</a> '
                "<small data-affiliate>(affiliate link)</small>")

    if not affiliate_url("https://www.airalo.com/"):
        return ""
    return f"""<section class="travelbox">
<h2>Book before you fly</h2>
<ul>
<li><strong>Mobile data:</strong> you can buy a travel eSIM and set it up at home. Check that your phone takes eSIMs, and compare the price with your Indian operator's roaming pack. {link("Airalo", f"Airalo eSIMs for {place}")}</li>
<li><strong>Tickets and tours:</strong> popular attractions can sell out, so book early, and compare with the price on the attraction's own site. {link("Klook", f"Things to do in {where} on Klook" if cc in TRAVEL_PARTNERS["Klook"] else "Search Klook")}</li>
</ul>
<p><small>If you book after using an affiliate link, we may earn a commission. It doesn't change the prices or advice on this page. <a href="/disclosure.html">How we make money</a></small></p>
</section>"""


def write_trip_pages(products, fx, stamp):
    """/trip/<country>/: what's worth buying there, after customs duty, plus the rules that decide it."""
    e = htmlmod.escape
    urls, summary = [], []
    for cc in SEARCH_ORDER:
        where = search_name(cc)
        rows = [(p, f) for p in products for f in [route_facts(p, cc, fx)] if f]
        worth = sorted(((p, f) for p, f in rows if f["save"] and f["save"] > 0 and not p.get("importBan")),
                       key=lambda pf: -pf[1]["save"])
        duty_eats = [(p, f) for p, f in rows if f["shop_cheaper"] and f["save"] <= 0 and not p.get("importBan")]
        not_in_india = [(p, f) for p, f in rows if p.get("notInIndia")]
        compared = sum(1 for _, f in rows if f["in"])

        def link(p):
            return route_url(p["id"], cc) if cc in ROUTE_COUNTRIES else f"/p/{p['id']}/"

        worth_html = ("<div class=\"scroll\"><table><tr><th>Product</th><th class=\"n\">In " + e(where) + "</th><th class=\"n\">You pay, with duty</th>"
                      "<th class=\"n\">India</th><th class=\"n\">You save</th></tr>" + "".join(
                          f"<tr><td><a href=\"{link(p)}\">{e(p['name'])}</a> <small>{e(f['label'])}</small></td>"
                          f"<td class=\"n\">{e(money(cc, f['a']))}</td><td class=\"n\">{e(money('in', f['total']))}</td>"
                          f"<td class=\"n\">{e(money('in', f['in']))}</td><td class=\"n\">{e(money('in', f['save']))}</td></tr>"
                          for p, f in worth) + "</table></div>") if worth else \
            f"<p>None of the {compared} products we compare is cheaper in {e(prose_name(cc))} than in India once tax, card fees and customs duty are counted.</p>"
        duty_html = (f"<h2>Cheaper on the price tag, but not after customs duty</h2>\n<ul>" + "".join(
            f"<li><a href=\"{link(p)}\">{e(p['name'])}</a>: {e(money('in', f['in'] - f['x']))} less in the shop, "
            f"then about {e(money('in', f['duty']))} duty</li>" for p, f in sorted(duty_eats, key=lambda pf: pf[1]["save"], reverse=True)) + "</ul>") if duty_eats else ""
        nii_html = (f"<h2>Not sold in India</h2>\n<ul>" + "".join(
            f"<li><a href=\"{link(p)}\">{e(p['name'])}</a>: {e(money(cc, f['a']))}, about {e(money('in', f['x']))}</li>"
            for p, f in not_in_india) + "</ul>") if not_in_india else ""
        drones = any(p.get("importBan") for p, _ in rows)
        top = [f"{p['name']} (save about {money('in', f['save'])})" for p, f in worth[:5]]
        answer = (f"Of the {compared} products compared, {len(worth)} cost less in {prose_name(cc)} than in India after local tax, "
                  f"a {DEFAULT_CARD_FEE}% card fee and customs duty" + (": the biggest savings are on " + ", ".join(top) + "." if top else "."))
        faq = [(f"What is cheaper in {where} than in India?", answer),
               (f"How much can I bring back from {where} without paying customs duty?",
                f"Each adult can bring goods worth up to {money('in', CUSTOMS_ALLOWANCE_INR)} into India duty-free in their baggage "
                f"(Baggage Rules 2026). Above that, customs charges about {CUSTOMS_DUTY:g}% on the amount over the allowance. One new laptop per adult is free on top of that; TVs get no allowance.")]
        title = f"What to buy in {where}: cheaper than India? Prices in rupees | PriceBridge"
        desc = answer + f" With {where}'s tax refund rules and India's customs allowance."
        others = folded([f"<a href=\"/trip/{country_slug(c)}/\">{e(search_name(c))}</a>" for c in SEARCH_ORDER if c != cc], sep=" ", wrap='<p class="pills">{}</p>')
        body = f"""<p class="crumbs"><a href="/">← All products</a> · <a href="/trip/">All trip guides</a></p>
<h1>Going to {e(where)}? What's cheaper than in India</h1>
<p class="verdict {'yes' if worth else 'no'}">{e(answer)}</p>
<h2>Worth buying in {e(where)}</h2>
{worth_html}
<p><small>"You pay" counts local tax, the tourist refund, a {DEFAULT_CARD_FEE}% card fee and customs duty as if the item were the only thing you bring back. Buying several things? The {e(money('in', CUSTOMS_ALLOWANCE_INR))} allowance is shared, so add {CUSTOMS_DUTY:g}% of everything over it.</small></p>
{duty_html}
{nii_html}
<h2>Before you go</h2>
<ul>
<li><strong>Tax:</strong> {e(trip_tax_words(cc))}</li>
<li><strong>Customs back home:</strong> {e(faq[1][1])} <a href="/customs.html">Check what's in your bag</a>.</li>
<li><strong>Paying:</strong> an Indian credit or debit card adds about {DEFAULT_CARD_FEE}% (markup plus GST), which the figures include. A forex card is usually cheaper: <a href="/forex.html">compare forex cards</a>. Always pay in {e(CURRENCY[cc])}, not rupees, at the card machine.</li>
{'<li><strong>Drones:</strong> India bans importing them, so don&#x27;t buy one abroad.</li>' if drones else ''}
</ul>
{travel_box(cc)}
<h2>Questions</h2>
{''.join(f'<h3>{e(q)}</h3>{chr(10)}<p>{e(a)}</p>{chr(10)}' for q, a in faq)}
<h2>Other trip guides</h2>
{others}
<p><small>Prices from official stores, {checked(stamp)}. Tourist refund and customs rules are simplified; check official guidance before you travel.</small></p>"""
        slug = country_slug(cc)
        write_file(os.path.join("trip", slug), gen_page(title, desc, f"/trip/{slug}/", body, [faq_ld(faq)], "/trip/"))
        urls.append(f"{SITE}/trip/{slug}/")
        summary.append((cc, len(worth), worth[0] if worth else None))
    items = folded([
        f"<li><a href=\"/trip/{country_slug(cc)}/\">{e(search_name(cc))}</a>: "
        + (f"{n} product{'s' if n != 1 else ''} cheaper than in India, the most on the {e(best[0]['name'])} (about {e(money('in', best[1]['save']))})"
           if n else "nothing cheaper than in India after customs duty") + "</li>"
        for cc, n, best in summary], wrap="<ul>{}</ul>")
    body = f"""<p class="crumbs"><a href="/">← All products</a></p>
<h1>Shopping abroad: what's cheaper than in India, country by country</h1>
<p>Pick where you're going to see which phones, laptops, cameras and gadgets cost less there than in India once local tax, the tourist refund, card fees and Indian customs duty are counted.</p>
{items}
<p><small>Prices from official stores, {checked(stamp)}.</small></p>"""
    write_file("trip", gen_page("Shopping abroad: what's cheaper than in India? Trip guides | PriceBridge",
                                "Which phones, laptops and gadgets cost less in Dubai, the USA, Thailand, Singapore and 14 more countries "
                                "than in India, after tax refunds, card fees and customs duty.", "/trip/", body, section="/trip/"))
    return [f"{SITE}/trip/"] + urls


# ---------------------------------------------------------------- price-drop alerts (feeds)
# No accounts and no data about visitors: anyone can follow /drops.xml (every drop) or /p/<id>/feed.xml
# (one product) in a feed reader and hear about a drop without opening the site. A drop is a fall of at
# least FEED_DROP_PCT between two days the bot recorded, still in effect today. Big falls (more than half)
# are left out as likely misreads; the price bot's own checks catch those.
FEED_DROP_PCT = 3
FEED_DAYS = 30
FEED_MAX = 60


def find_drops(products, hist, today):
    """Price drops in the last FEED_DAYS that still hold, newest first, at most one per product/size/country."""
    start = datetime.fromisoformat(today).toordinal() - FEED_DAYS
    out = []
    for p in products:
        for v in p["variants"]:
            for cc, e in v["p"].items():
                if e.get("m") or e.get("stale"):
                    continue
                series = hist.get(f"{p['id']}|{v['label']}|{cc}", [])
                for (d0, was), (d1, now) in reversed(list(zip(series, series[1:]))):
                    if datetime.fromisoformat(d1).toordinal() <= start:
                        break
                    if was * 0.5 <= now <= was * (1 - FEED_DROP_PCT / 100):
                        if e["a"] <= now * 1.005:          # still this low (or lower) today
                            out.append({"p": p, "v": v, "cc": cc, "day": d1, "was": was, "now": now,
                                        "pct": (was - now) / was * 100})
                        break
    out.sort(key=lambda d: (d["day"], d["pct"]), reverse=True)
    return out


def drop_link(d):
    first = d["v"] is d["p"]["variants"][0]
    return route_url(d["p"]["id"], d["cc"]) if first and d["cc"] in ROUTE_COUNTRIES else f"/p/{d['p']['id']}/"


def drop_words(d, fx):
    """(title, one-line summary) for a drop, in plain English."""
    p, cc = d["p"], d["cc"]
    name = f"{p['name']} ({d['v']['label']})" if len(p["variants"]) > 1 else p["name"]
    where = "India" if cc == "in" else prose_name(cc)
    title = f"{name}: {d['pct']:.0f}% cheaper in {where} ({money(cc, d['now'])}, was {money(cc, d['was'])})"
    if cc == "in":
        said = f"Now {money('in', d['now'])} at the official store in India, down from {money('in', d['was'])} on {nice_date(d['day'])}."
    else:
        no_tax = d["v"]["p"][cc].get("nt")
        x = landed_inr(cc, d["now"], fx, no_tax)
        in_price = None if p.get("notInIndia") else d["v"]["p"].get("in", {}).get("a")
        said = (f"Now {money(cc, d['now'])} at the official store in {where}, down from {money(cc, d['was'])} on {nice_date(d['day'])}. "
                f"That's about {money('in', x)} with {'' if no_tax else 'local tax, the tourist refund and '}a {DEFAULT_CARD_FEE}% card fee"
                + (f"; {money('in', in_price)} in India, before customs duty." if in_price else ", before customs duty."))
    return title, said


def atom_feed(path, title, subtitle, page, drops, fx, stamp):
    e = htmlmod.escape
    entries = []
    for d in drops[:FEED_MAX]:
        t, said = drop_words(d, fx)
        tag = f"tag:pricebridge.co.in,2026:drop/{d['p']['id']}/{text_slug(d['v']['label'])}/{d['cc']}/{d['day']}"
        entries.append(f"""  <entry>
    <id>{e(tag)}</id>
    <title>{e(t)}</title>
    <link href="{SITE}{drop_link(d)}"/>
    <updated>{d['day']}T00:00:00Z</updated>
    <summary>{e(said)}</summary>
  </entry>
""")
    updated = (drops[0]["day"] + "T00:00:00Z") if drops else stamp[:19].replace(" ", "T") + "Z"
    xml = f"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>{SITE}{path}</id>
  <title>{e(title)}</title>
  <subtitle>{e(subtitle)}</subtitle>
  <link rel="self" href="{SITE}{path}"/>
  <link href="{SITE}{page}"/>
  <updated>{updated}</updated>
  <author><name>PriceBridge</name></author>
{"".join(entries)}</feed>
"""
    with open(os.path.join(ROOT, path.lstrip("/")), "w", encoding="utf-8") as f:
        f.write(xml)


def text_slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "x"


COUNTRIES_SHOWN = 4                    # in every country list, before "Show more" (app.js: ABROAD_SHOWN)
TABLE_SHOWN = COUNTRIES_SHOWN + 1      # price tables also have India's row


def show_more(n, one, many):
    return f"Show {n} more {one if n == 1 else many}"


def folded(items, shown=COUNTRIES_SHOWN, words=("country", "countries"), sep="\n", wrap="{}"):
    """The first few items, with the rest behind a "Show more" that works without JavaScript. wrap: e.g. "<ul>{}</ul>"."""
    first, rest = items[:shown], items[shown:]
    html = wrap.replace("{}", sep.join(first))
    if rest:
        html += (f'\n<details class="more"><summary class="btn"><span>{show_more(len(rest), *words)}</span><span>Show less</span></summary>\n'
                 + wrap.replace("{}", sep.join(rest)) + "\n</details>")
    return html


def more_button(n):
    """Goes right after a table whose extra rows are hidden; page.js opens them."""
    return f'<button class="btn more" type="button" data-more aria-expanded="false">{show_more(n, "country", "countries")}</button>' if n > 0 else ""


def fold_rows(rows):
    """Table rows with everything after India and the first few countries hidden."""
    return "".join(r if i < TABLE_SHOWN else r.replace("<tr", "<tr hidden", 1) for i, r in enumerate(rows))


def alert_box(feed, intro, more):
    """The "get an alert" steps. intro is plain text; more is our own HTML."""
    e = htmlmod.escape
    url = e(SITE + feed)
    return f"""<section class="alertbox">
<h2 id="alerts">Get an alert when the price drops</h2>
<p>{e(intro)}</p>
<ol>
<li>Copy this address:
<div class="feedline"><a href="{e(feed)}">{url}</a><button class="btn" type="button" data-copy="{url}" aria-live="polite">Copy address</button></div></li>
<li>Paste it into any feed reader app (also called an RSS reader), such as Feedly or Inoreader.</li>
<li>New price drops then show up in that app by themselves.</li>
</ol>
<p class="alertbox__more">{more}</p>
</section>"""


def flag(cc):
    return "".join(chr(0x1F1E6 + ord(c) - 97) for c in ("gb" if cc == "uk" else cc))


def drop_cards(drops, fx):
    """One card per product, newest drop first, with a row for each size and country."""
    e = htmlmod.escape
    groups = {}
    for d in drops:
        groups.setdefault(d["p"]["id"], []).append(d)
    cards = []
    for ds in groups.values():
        p = ds[0]["p"]
        rows = []
        for d in ds:
            cc = d["cc"]
            size = f" · {d['v']['label']}" if len(p["variants"]) > 1 else ""
            in_price = None if p.get("notInIndia") else d["v"]["p"].get("in", {}).get("a")
            inr = "" if cc == "in" else (f"≈ {money('in', landed_inr(cc, d['now'], fx, d['v']['p'][cc].get('nt')))} with tax and card fee"
                                         + (f" · {money('in', in_price)} in India" if in_price else ""))
            rows.append(f"""<a class="droprow" href="{e(drop_link(d))}"><span class="droprow__where">{flag(cc)} {e(search_name(cc) if cc != 'in' else 'India')}{e(size)}</span><span class="droprow__pct">▼ {d['pct']:.0f}%</span>
<span class="droprow__price"><b>{e(money(cc, d['now']))}</b> <s>{e(money(cc, d['was']))}</s></span><span class="droprow__day">{e(nice_date(d['day']))}</span>{f'<span class="droprow__inr">{e(inr)}</span>' if inr else ''}</a>""")
        img = (f'<div class="media"><img src="{e(p["image"])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>'
               if p.get("image") else "")
        cards.append(f"""<article class="dropcard">{img}
<div><div class="card__brand">{e(p['brand'])}</div><h3><a href="/p/{e(p['id'])}/">{e(p['name'])}</a></h3></div>
{folded(rows, words=("drop", "drops"))}</article>""")
    return f'<div class="grid">{chr(10).join(cards)}</div>'


def write_drop_feeds(products, hist, fx, stamp):
    """/drops.xml, /drops/ and /p/<id>/feed.xml (written for every product, so it can be followed before a drop)."""
    e = htmlmod.escape
    drops = find_drops(products, hist, stamp[:10])
    atom_feed("/drops.xml", "PriceBridge: price drops", "Official-store price drops in India and 18 countries, checked every few hours.",
              "/drops/", drops, fx, stamp)
    for p in products:
        os.makedirs(os.path.join(ROOT, "p", p["id"]), exist_ok=True)
        atom_feed(f"/p/{p['id']}/feed.xml", f"{p['name']} price drops | PriceBridge",
                  f"Official-store price drops for the {p['name']} in India and abroad.", f"/p/{p['id']}/",
                  [d for d in drops if d["p"] is p], fx, stamp)
    shown = drops[:FEED_MAX]
    lists = "".join(f"<h2>{head}</h2>\n{drop_cards(ds, fx)}\n" for head, ds in (
        ("🇮🇳 Cheaper in India", [d for d in shown if d["cc"] == "in"]),
        ("🌍 Cheaper abroad", [d for d in shown if d["cc"] != "in"])) if ds)
    box = alert_box("/drops.xml", "Follow every drop on this page. Free, no sign-up, and nothing about you is stored.",
                    'Only want one product? Open its page for an address of its own, or tap ♥ on it in the '
                    '<a href="/">comparison</a> and we\'ll flag any drop on your next visit.')
    body = f"""<p class="crumbs"><a href="/">← All products</a></p>
<h1>Price drops</h1>
<p>Official-store prices that fell by {FEED_DROP_PCT}% or more in the last {FEED_DAYS} days and are still that low, newest first.</p>
{box}
{lists or f'<p>No price drops in the last {FEED_DAYS} days.</p>'}
<p><small>Prices {checked(stamp)}. Rupee prices abroad count local tax, the tourist refund and a {DEFAULT_CARD_FEE}% card fee, before Indian customs duty. A price that goes back up leaves this list.</small></p>"""
    html = gen_page("Price drops on phones, laptops and gadgets, India and abroad | PriceBridge",
                    "Official-store price drops in India, Dubai, the USA and 16 more countries, with free alerts by feed. No sign-up.",
                    "/drops/", body, wide=True)
    html = html.replace("</title>", '</title>\n<link rel="alternate" type="application/atom+xml" title="PriceBridge price drops" href="/drops.xml">', 1)
    write_file("drops", html)
    return [f"{SITE}/drops/"]


def main():
    catalog = json.load(open(CATALOG, encoding="utf-8"))
    bad = validate_catalog(catalog)
    if bad:   # never publish pages built from unsafe catalog data
        sys.exit("catalog.json failed the security check:\n  " + "\n  ".join(bad))
    prev = {p["id"]: p for p in load_previous().get("products", [])}
    stamp = now_iso()
    products, problems = [], []

    for p in catalog["products"]:
        old_vars = {v["label"]: v for v in prev.get(p["id"], {}).get("variants", []) if "p" in v}
        if p.get("basis") == "store":
            variants, image = build_store(p, old_vars, stamp, problems)
        else:
            variants, image = build_scraped(p, old_vars, stamp, problems)
        if not variants:
            problems.append(f"{p['id']}: no comparable variants - product skipped")
            continue
        base = {k: p[k] for k in PUBLISHED_FIELDS if k in p}
        base.update(basis=p.get("basis", "list"), image=pick_image(p, image, prev.get(p["id"], {}).get("image")),
                    variants=variants)
        if p.get("source", {}).get("type", "").startswith("apple") and "in" in variants[0]["p"]:
            url = apple_url(p["source"]["path"], "in")
            try:   # instant bank cashback on apple.com/in (optional: no offer is not a problem)
                cb = apple_cashback(fetch(url), variants[0]["p"]["in"]["a"])
                if cb:
                    base["cb"] = dict(cb, s=url, c=stamp)
            except Exception as ex:  # noqa: BLE001
                problems.append(f"{p['id']} [in]: bank offer not read ({ex})")
        products.append(base)
        v0 = variants[0]
        print(f"  ✓ {p['name']} ({v0['label']}): " + "  ".join(
            f"{cc.upper()} {e['a']:g}{'*' if e.get('m') else ''}{'~' if e.get('stale') else ''}" for cc, e in v0["p"].items()))

    fx = fetch_fx()
    gold = build_gold(fx, load_previous(), stamp, problems)
    silver = build_silver(fx, load_previous(), stamp, problems)
    hist = update_history(products, stamp, gold, silver)
    mark_drops(products, hist, stamp[:10])
    mark_wait(products, hist, stamp[:10])
    out = {"generatedAt": stamp, "fx": fx, "gold": gold, "silver": silver, "products": products, "problems": problems}
    with open(OUTPUT, "w", encoding="utf-8") as f:
        f.write("/* Generated by scripts/update_prices.py - do not edit by hand. Edit catalog.json instead. */\n")
        f.write("window.PRICES = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    if fx:
        write_pages(products, fx, stamp, hist)
        write_gold_page(gold, fx, stamp)
        write_silver_page(silver, fx, stamp)
    print(f"\nWrote {len(products)} products (* = entered by hand, ~ = last known price)")
    if problems:
        print("Problems:\n  - " + "\n  - ".join(problems))
    return 0 if products else 1


if __name__ == "__main__":
    sys.exit(main())
