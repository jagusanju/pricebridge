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
import html as htmlmod
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone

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
                 'style-src \'unsafe-inline\'; img-src https: data:; base-uri \'none\'; form-action \'none\'; '
                 'upgrade-insecure-requests">\n<meta name="referrer" content="strict-origin-when-cross-origin">')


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
    """{storage label: (msrp, current)} for US SKUs starting with us_model, read from each item's consumerUrl."""
    out = {}
    for m in re.finditer(r'"msrpPrice":([\d.]+),"currentPrice":([\d.]+)', page):
        urls = re.findall(r'"consumerUrl":"([^"]+)"', page[max(0, m.start() - 5000):m.start()])
        if not urls or f"sku-{us_model.lower()}" not in urls[-1]:
            continue
        sm = re.search(r'-(\d+)(gb|tb)-', urls[-1])
        lab = f"{sm.group(1)}{sm.group(2).upper()}" if sm else "_"
        pr = (float(m.group(1)), float(m.group(2)))
        if lab not in out or pr[0] < out[lab][0]:
            out[lab] = pr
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
    v = matches[0]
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
<style>body{{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f6f7fb;color:#0f1222}}
main{{max-width:760px;margin:0 auto;padding:28px 16px}}a.btn{{display:inline-block;background:#6d5efc;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600}}
table{{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;margin:18px 0;font-size:14px}}td,th{{padding:10px 12px;border-bottom:1px solid #e3e6ef;text-align:left}}small{{color:#8a90a6}}
h2{{font-size:21px;margin:30px 0 8px}}h3{{font-size:16px;margin:20px 0 4px}}h2+p,h3+p{{margin-top:0;line-height:1.5}}
@media (prefers-color-scheme:dark){{body{{background:#0b0d12;color:#f2f4fa}}table{{background:#14171f}}td,th{{border-color:#252a37}}}}</style>
</head><body><main>
<p><a href="/">← PriceBridge</a></p>
<h1>Gold rate today: Dubai vs India and {len(rows) - 2} more countries</h1>
<p>{e(desc)}</p>
<table><tr><th>Country</th><th>24K per gram</th><th>22K per gram</th><th>24K, 10 g in rupees</th><th>vs India (incl. GST)</th></tr>{''.join(rows)}</table>
<p><a class="btn" href="/gold.html">Calculate jewellery &amp; customs duty →</a></p>
{sec_html}
<h2>Questions about buying gold abroad</h2>
{faq_html}
<p><small>Updated {stamp[:16].replace('T', ' ')} UTC. India: IBJA rate excl. 3% GST. Dubai: Dubai City of Gold suggested retail rate excl. VAT. Thailand: Gold Traders Association bar price. US, UK, Singapore, Australia, New Zealand, Canada, Japan, France, Germany, Italy, Spain, Hong Kong, Malaysia, Vietnam, South Korea, Saudi Arabia, Qatar, Oman: international gold price. Rates per gram, before making charges.</small></p>
</main></body></html>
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
<style>body{{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f6f7fb;color:#0f1222}}
main{{max-width:760px;margin:0 auto;padding:28px 16px}}a.btn{{display:inline-block;background:#6d5efc;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600}}
table{{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;margin:18px 0}}td,th{{padding:12px 14px;border-bottom:1px solid #e3e6ef;text-align:left}}small{{color:#8a90a6}}
@media (prefers-color-scheme:dark){{body{{background:#0b0d12;color:#f2f4fa}}table{{background:#14171f}}td,th{{border-color:#252a37}}}}</style>
</head><body><main>
<p><a href="/">← PriceBridge</a></p>
<h1>Silver rate today: India vs abroad</h1>
<p>{e(desc)}</p>
<table><tr><th>Country</th><th>999 silver per kg</th><th>≈ in rupees</th><th>vs India (incl. GST)</th></tr>{''.join(rows)}</table>
<p><a class="btn" href="/silver.html">Calculate VAT &amp; customs duty →</a></p>
<p><small>Updated {stamp[:16].replace('T', ' ')} UTC. India: IBJA 999 silver rate excl. 3% GST. Other countries: international silver price before VAT and dealer premium. Silver bars and coins get no duty-free allowance when brought into India; use the calculator for duty.</small></p>
</main></body></html>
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
    (HomeView's is its power adapter)."""
    if p.get("basis") != "store" and p.get("image"):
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


def landed_inr(cc, local, fx):
    """Rupees to buy at `local` price in country cc: local tax, tourist refund and card fee, like app.js calcCountry."""
    included, vat, refund, sales = TAX_RULES[cc]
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


def tax_words(cc, local):
    """How the rupee figure was reached, e.g. "with 5% VAT included, minus the tourist VAT refund"."""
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


def compare_words(x, ref):
    """"₹4,243 (4.2%) less" / "₹1,200 (1.3%) more" than ref."""
    d = ref - x
    pct = abs(d) / ref * 100
    return f"{money('in', abs(d))} ({pct:.1f}%) {'less' if d > 0 else 'more'}"


def product_faq(p, v, rows, best, in_price):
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
        a_ae, x_ae = by_cc["ae"]
        cheaper = x_ae < in_price
        faq.append((f"Is the {name} cheaper in Dubai than in India?",
                    f"{'Yes' if cheaper else 'No'}. The {name} ({label}) costs {money('ae', a_ae)} in Dubai: about {money('in', x_ae)} "
                    f"{tax_words('ae', a_ae)} and a {DEFAULT_CARD_FEE}% card fee, which is {compare_words(x_ae, in_price)} than "
                    f"{money('in', in_price)} in India."))
    if by_cc:
        top = sorted(by_cc.items(), key=lambda kv: kv[1][1])[:3]
        parts = [f"{prose_name(cc)} (about {money('in', x)})" for cc, (_, x) in top]
        listed = ", ".join(parts[:-1]) + " and " + parts[-1] if len(parts) > 1 else parts[0]
        a = f"Counting local tax, tourist refunds and a card fee, the cheapest {'are' if len(parts) > 1 else 'is'} {listed}."
        if in_price and not p.get("notInIndia"):
            a += f" In India it costs {money('in', in_price)}."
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


def write_pages(products, fx, stamp):
    e = htmlmod.escape
    urls = [SITE + "/", SITE + "/p/gold/", SITE + "/silver.html", SITE + "/p/silver/", SITE + "/forex.html", SITE + "/celebrities.html"]
    for p in products:
        v = p["variants"][0]
        rows, best = [], None
        for cc in COUNTRIES:
            if cc not in v["p"]:
                continue
            a = v["p"][cc]["a"]
            approx = (a if cc == "in" else landed_inr(cc, a, fx)) if fx else None
            rows.append((cc, a, approx))
            if cc != "in" and approx and (best is None or approx < best[2]):
                best = (cc, a, approx)
        in_price = v["p"].get("in", {}).get("a")
        by_cc = {cc: (a, x) for cc, a, x in rows if cc != "in" and x}
        lead = [cc for cc in SEARCH_ORDER if cc in by_cc][:3]
        names = [search_name(cc) for cc in lead]
        where = ", ".join(names[:-1]) + " & " + names[-1] if len(names) > 1 else (names[0] if names else "abroad")
        quick = ", ".join(f"{search_name(cc)} {money(cc, by_cc[cc][0])} ≈ {money('in', by_cc[cc][1])}" for cc in lead)
        cheapest = f"Cheapest abroad: {prose_name(best[0])} ≈ {money('in', best[2])}." if best else ""
        if p.get("notInIndia"):
            title = f"{p['name']} price in {where} in Indian rupees (not sold in India) | PriceBridge"
            desc = (f"{p['name']} isn't sold officially in India. " + (f"{quick} (with tax, tourist refund and card fee). " if quick else "")
                    + cheapest + " With Indian customs duty explained.")
        elif best:
            title = f"{p['name']} price in {where} in Indian rupees vs India | PriceBridge"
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
                    f"{tax_words(cc, a)[0].upper() + tax_words(cc, a)[1:]} and a {DEFAULT_CARD_FEE}% card fee, you pay about {money('in', x)}")
            line += f", {compare_words(x, ref)} than in India." if ref else "."
            if best and cc == best[0]:
                line += (" That's the lowest price abroad." if ref and x > ref
                         else " That's the cheapest of all the countries compared.")
            sections.append(f"<h3>{e(p['name'])} price in {e(search_name(cc))} in Indian rupees</h3>\n<p>{e(line)}</p>")
        faq = product_faq(p, v, rows, best, in_price)
        faq_html = "".join(f"<h3>{e(q)}</h3>\n<p>{e(a)}</p>\n" for q, a in faq)
        faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}
        table = "".join(
            f"<tr><td>{e(COUNTRY_NAME[cc])}{' ★' if best and cc == best[0] else ''}</td><td>{e(money(cc, a))}</td><td>{e(money('in', x)) if x and cc != 'in' else '—'}</td></tr>"
            for cc, a, x in rows)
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
<script src="/p/go.js"></script>
<meta property="og:type" content="product"><meta property="og:site_name" content="PriceBridge">
<meta property="og:title" content="{e(p['name'])} — India vs abroad price">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/p/{p['id']}/">
<meta property="og:image" content="{e(p.get('image') or SITE + '/og-image.png')}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld_json(ld)}</script>
{f'<script type="application/ld+json">{ld_json(faq_ld)}</script>' if faq else ''}
<style>body{{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f6f7fb;color:#0f1222}}
main{{max-width:760px;margin:0 auto;padding:28px 16px}}a.btn{{display:inline-block;background:#6d5efc;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600}}
table{{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;margin:18px 0}}td,th{{padding:12px 14px;border-bottom:1px solid #e3e6ef;text-align:left}}
img{{max-width:100%;border-radius:16px;background:#f5f5f7}}small{{color:#8a90a6}}
h2{{font-size:21px;margin:30px 0 8px}}h3{{font-size:16px;margin:20px 0 4px}}h3+p{{margin-top:0;line-height:1.5}}
@media (prefers-color-scheme:dark){{body{{background:#0b0d12;color:#f2f4fa}}table{{background:#14171f}}td,th{{border-color:#252a37}}}}</style>
</head><body><main>
<p><a href="/">← PriceBridge</a></p>
<h1>{e(p['name'])} price: India vs abroad, in Indian rupees</h1>
{f'<img src="{e(p["image"])}" alt="{e(p["name"])}" width="800" height="420">' if p.get('image') else ''}
<p>{e(desc)}</p>
<table><tr><th>Country</th><th>Store price ({e(v['label'])})</th><th>You pay, in rupees</th></tr>{table}</table>
<p><a class="btn" href="/#p={e(p['id'])}">See full breakdown with taxes &amp; customs →</a></p>
{f'<h2>{e(p["name"])} price in each country, in Indian rupees</h2>' + chr(10).join(sections) if sections else ''}
{f'<h2>Questions about buying the {e(p["name"])} abroad</h2>' + chr(10) + faq_html if faq else ''}
<p><small>Prices from official stores, checked {stamp[:16].replace('T', ' ')} UTC. "You pay" is worked out the same way as the full comparison with its default settings: local tax (US sales tax for California, Canadian tax for Ontario), the tourist tax refund where there is one, and a {DEFAULT_CARD_FEE}% card fee at the mid-market rate; Indian customs duty not included. ★ = cheapest.</small></p>
</main></body></html>
"""
        d = os.path.join(ROOT, "p", p["id"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(page)
        urls.append(f"{SITE}/p/{p['id']}/")
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in urls:
            f.write(f"  <url><loc>{u}</loc><lastmod>{stamp[:10]}</lastmod><changefreq>daily</changefreq></url>\n")
        f.write("</urlset>\n")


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
        base = {k: p[k] for k in ("id", "name", "brand", "category", "gst", "note", "compat", "offers", "importBan", "notInIndia", "inRef") if k in p}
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
    out = {"generatedAt": stamp, "fx": fx, "gold": gold, "silver": silver, "products": products, "problems": problems}
    with open(OUTPUT, "w", encoding="utf-8") as f:
        f.write("/* Generated by scripts/update_prices.py - do not edit by hand. Edit catalog.json instead. */\n")
        f.write("window.PRICES = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    if fx:
        write_pages(products, fx, stamp)
        write_gold_page(gold, fx, stamp)
        write_silver_page(silver, fx, stamp)
    print(f"\nWrote {len(products)} products (* = entered by hand, ~ = last known price)")
    if problems:
        print("Problems:\n  - " + "\n  - ".join(problems))
    return 0 if products else 1


if __name__ == "__main__":
    sys.exit(main())
