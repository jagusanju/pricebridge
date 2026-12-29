"""Unit tests for scripts/update_prices.py: price parsing, formatting, store parsers,
the currency guard, generated pages and catalog validation. No network access.

    python3 -m unittest discover -s tests -p 'test_*.py'
"""
import html as htmlmod
import json
from datetime import datetime
import re
import os
import shutil
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()
sys.path.insert(0, os.path.join(ROOT, "scripts"))

import security_check as sec  # noqa: E402
import update_prices as u  # noqa: E402


class PriceParsing(unittest.TestCase):
    def test_plain_and_grouped_numbers(self):
        self.assertEqual(u.first_number("$1,099.00"), 1099.0)
        self.assertEqual(u.first_number("<span>₹1,67,999</span>"), 167999.0)
        self.assertIsNone(u.first_number("no price here"))

    def test_european_format(self):
        self.assertEqual(u.price_number("1.399,00 €", "fr"), 1399.0)
        self.assertEqual(u.price_number("1 299,00 €", "de"), 1299.0)
        self.assertEqual(u.price_number("999 €", "it"), 999.0)
        self.assertEqual(u.price_number("41.999.000₫", "vn"), 41999000.0)

    def test_json_numbers_are_never_european(self):
        # Apple's JSON says "3999.00" even on European stores
        self.assertEqual(u.price_number("3999.00", "fr"), 3999.0)

    @staticmethod
    def _json_escaped(html):
        """HTML as it sits inside Apple's page JSON: < > as \\u003c / \\u003e and quotes as \\"."""
        bs = chr(92)
        return html.replace("<", bs + "u003c").replace(">", bs + "u003e").replace('"', bs + '"')

    def test_json_escaped_markup_is_not_read_as_a_price(self):
        # Apple's India/Japan/Korea/HK/Thailand pages (Dec 2026): the price text is JSON-escaped HTML with a footnote.
        # Neither the "003" of the escaped "<" nor the footnote number may be taken for the price.
        e = self._json_escaped
        apple_in = e('From <span>₹149900.00<as-footnote data-id="bedfa19f" class="footnote">3</as-footnote></span>')
        self.assertIn("u003c", apple_in)
        self.assertEqual(u.price_number(apple_in, "in"), 149900.0)
        self.assertEqual(u.price_number(e("<span>¥164,800</span>"), "jp"), 164800.0)
        self.assertEqual(u.price_number(e("<span>1.399,00 €<sup>2</sup></span>"), "fr"), 1399.0)

    def test_apple_pricekey_reads_footnoted_prices(self):
        e = self._json_escaped
        page = ('{"13inch-silver-10-8":{"fullPrice-short":"' + e('From <span>₹149900.00<as-footnote data-id="x">3</as-footnote></span>') + '"},'
                '"15inch-silver-10-10":{"amount":"189900.00"}}')
        p = {"variants": [{"label": "13", "key": "^13inch-[a-z]+-10-8$"}, {"label": "15", "key": "^15inch-[a-z]+-10-10$"}]}
        with mock.patch.object(u, "fetch", return_value=page):
            out, _, _ = u.apple_pricekey({"path": "/shop/buy-mac/macbook-air"}, p, "in")
        self.assertEqual(out, {"13": {"a": 149900.0}, "15": {"a": 189900.0}})

    def test_non_european_country(self):
        self.assertEqual(u.price_number("S$1,849.00", "sg"), 1849.0)

    def test_eu_number(self):
        self.assertEqual(u.eu_number("1.299,99"), 1299.99)
        self.assertIsNone(u.eu_number("abc"))


class MoneyFormatting(unittest.TestCase):
    def test_indian_grouping(self):
        self.assertEqual(u.money("in", 167999), "₹1,67,999")
        self.assertEqual(u.money("in", 14900), "₹14,900")
        self.assertEqual(u.money("in", 999), "₹999")

    def test_decimals(self):
        self.assertEqual(u.money("us", 1299), "$1,299")
        self.assertEqual(u.money("us", 12.5), "$12.50")
        self.assertEqual(u.money("uk", 1199), "£1,199")

    def test_no_minor_units(self):
        self.assertEqual(u.money("jp", 27800), "¥27,800")
        self.assertEqual(u.money("kr", 199000), "₩199,000")
        self.assertEqual(u.money("vn", 3799000), "₫3,799,000")

    def test_every_country_has_a_currency_and_symbol(self):
        for cc in u.COUNTRIES:
            self.assertIn(cc, u.CURRENCY)
            self.assertIn(cc, u.COUNTRY_NAME)
            self.assertTrue(u.money(cc, 100))


def fake_fetch(pages):
    def _fetch(url):
        if url not in pages:
            raise RuntimeError(f"unexpected fetch {url}")
        return pages[url]
    return _fetch


class StoreParsers(unittest.TestCase):
    def test_jsonld_offer_with_strikethrough_and_sku(self):
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "Product", "sku": "OTHER", "offers": {"price": "1", "priceCurrency": "USD"}},
            {"@type": "Product", "sku": "CAM-123-BLK", "image": ["//img.example.com/a.jpg"],
             "offers": {"price": "399.00", "priceCurrency": "usd", "availability": "https://schema.org/InStock",
                        "priceSpecification": [{"priceType": "https://schema.org/StrikethroughPrice", "price": "449.00"}]}}]}
        page = f'<html><script type="application/ld+json">{json.dumps(ld)}</script></html>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/p": page})):
            r = u.jsonld_offer({"url": "https://s.example.com/p", "sku": "CAM-123"})
        self.assertEqual(r["price"], 399.0)
        self.assertEqual(r["list"], 449.0)
        self.assertEqual(r["cur"], "USD")
        self.assertEqual(r["image"], "https://img.example.com/a.jpg")
        self.assertTrue(r["inStock"])

    def test_jsonld_offer_without_match_raises(self):
        page = '<script type="application/ld+json">{"@type":"WebSite"}</script>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/p": page})):
            with self.assertRaises(RuntimeError):
                u.jsonld_offer({"url": "https://s.example.com/p"})

    def test_jsonld_product_without_an_offer_is_reported_as_not_on_sale(self):
        """Samsung UAE drops "offers" from the Galaxy Watch9 44mm page while both colours are out of stock
        (17 Dec 2026). That's a stock gap, not a broken page, so say so; a page with no product stays a failure."""
        ld = [{"@type": "Product", "name": "Galaxy Watch9 (Bluetooth, 44 mm)", "sku": "SM-L350NZSAMEA"},
              {"@type": "Product", "review": [{"reviewBody": "ok"}]}]
        page = f'<script type="application/ld+json">{json.dumps(ld[0])}</script>' \
               f'<script type="application/ld+json">{json.dumps(ld[1])}</script>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/w": page})):
            with self.assertRaisesRegex(RuntimeError, "not on sale online right now"):
                u.jsonld_offer({"url": "https://s.example.com/w"})
        reviews_only = f'<script type="application/ld+json">{json.dumps(ld[1])}</script>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/r": reviews_only})):
            with self.assertRaisesRegex(RuntimeError, "no matching product data"):
                u.jsonld_offer({"url": "https://s.example.com/r"})
        with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/w": page})):
            with self.assertRaisesRegex(RuntimeError, "no matching product data"):     # another SKU's page
                u.jsonld_offer({"url": "https://s.example.com/w", "sku": "SM-L340"})

    def test_shopify_prefers_the_exact_variant_over_a_bundle(self):
        """Sony Singapore sells the PS5 and a dearer bundle with a game on one page."""
        page = {"product": {"image": {"src": "https://x/y.jpg"}, "variants": [
            {"title": "Bundle Disc Edition", "price": "939.00"}, {"title": "Disc Edition", "price": "849.00"},
            {"title": "Bundle Digital Edition", "price": "854.00"}, {"title": "Digital Edition", "price": "764.00"}]}}
        with mock.patch.object(u, "fetch", return_value=json.dumps(page)):
            for name, price in (("disc edition", 849), ("digital edition", 764)):
                self.assertEqual(u.shopify({"url": "https://shop.example.com/products/ps5", "variant": name})["price"], price)

    def test_shopify_variant(self):
        data = {"product": {"image": {"src": "https://cdn.example.com/x.jpg"}, "variants": [
            {"title": "Standard", "price": "299.00", "compare_at_price": None},
            {"title": "Creator Combo", "price": "399.00", "compare_at_price": "449.00", "available": False}]}}
        with mock.patch.object(u, "fetch", fake_fetch({"https://shop.example.com/products/cam.json": json.dumps(data)})):
            r = u.shopify({"url": "https://shop.example.com/products/cam", "variant": "creator"})
        self.assertEqual((r["price"], r["list"], r["inStock"]), (399.0, 449.0, False))

    def test_google_store_ignores_monthly_and_savings(self):
        page = ('<meta property="og:image" content="https://img.example.com/pixel.png"><div data-test="price-and-cta">'
                "From $799 $999 or $33.29/mo Save $200 Buy</div>")
        with mock.patch.object(u, "fetch", fake_fetch({"https://store.google.com/x": page})):
            r = u.google_store({"url": "https://store.google.com/x"})
        self.assertEqual((r["price"], r["list"]), (799.0, 999.0))

    def test_google_store_euro(self):
        page = '<div data-test="price-and-cta">1.099,00 € 1.299,00 € Kaufen</div>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://store.google.com/de": page})):
            r = u.google_store({"url": "https://store.google.com/de"})
        self.assertEqual((r["price"], r["list"]), (1099.0, 1299.0))

    def test_google_store_ignores_european_instalments(self):
        """Italy/Spain offer 3 monthly instalments; on a €99.99 Fitbit Air that's a third of the price."""
        for text in ("99,99 € oppure 33,33 € al mese con 3 rate mensili Acquista",
                     "99,99 € o 33,33 €/mes con 3 cuotas mensuales Comprar",
                     "1.099,00 € oder 45,79 € pro Monat Kaufen"):
            page = f'<div data-test="price-and-cta">{text}</div>'
            with mock.patch.object(u, "fetch", fake_fetch({"https://store.google.com/eu": page})):
                r = u.google_store({"url": "https://store.google.com/eu"})
            self.assertEqual((r["price"], r["list"]), (float(text.split(" ")[0].replace(".", "").replace(",", ".")), None), text)

    def test_regex_price(self):
        page = 'price: 59990 ... mrp: 64990 ... other: 10'
        with mock.patch.object(u, "fetch", fake_fetch({"https://x.example.com": page})):
            r = u.regex_price({"url": "https://x.example.com", "pattern": r"(?:price|mrp): (\d+)"})
        self.assertEqual((r["price"], r["list"]), (59990.0, 64990.0))

    def test_jsonld_stock_is_case_insensitive(self):
        """Samsung writes "inStock" (not the schema.org URL); it must not read as out of stock."""
        for avail, ok in (("inStock", True), ("https://schema.org/InStock", True), ("https://schema.org/OutOfStock", False)):
            ld = {"@type": "Product", "offers": {"price": "349", "priceCurrency": "GBP", "availability": avail}}
            page = f'<script type="application/ld+json">{json.dumps(ld)}</script>'
            with mock.patch.object(u, "fetch", fake_fetch({"https://s.example.com/w": page})):
                self.assertEqual(u.jsonld_offer({"url": "https://s.example.com/w"})["inStock"], ok, avail)

    def test_regex_price_checks_product_and_currency(self):
        """Longchamp sends some countries to its Taiwan shop, and unknown products to a listing page."""
        spec = {"url": "https://x.example.com/p", "pattern": r'itemprop="price" content="([\d.]+)"', "first": 1,
                "must": r'rel="canonical" href="[^"]*L1899', "curPattern": r'itemprop="priceCurrency" content="(\w+)"'}
        good = '<link rel="canonical" href="https://x.example.com/tote-L1899.html"><meta itemprop="priceCurrency" content="GBP">' \
               '<span itemprop="price" content="125.00"></span><span itemprop="price" content="999.00"></span>'
        with mock.patch.object(u, "fetch", fake_fetch({spec["url"]: good})):
            r = u.regex_price(spec)
        self.assertEqual((r["price"], r["cur"]), (125.0, "GBP"))
        listing = good.replace("tote-L1899", "handbags")
        with mock.patch.object(u, "fetch", fake_fetch({spec["url"]: listing})):
            with self.assertRaises(RuntimeError):
                u.regex_price(spec)

    def test_jsonld_reads_the_lowest_price_of_an_aggregate_offer(self):
        """Oura lists one product with a price range across finishes; the cheapest is the base ring."""
        ld = {"@type": "Product", "offers": {"@type": "AggregateOffer", "lowPrice": "349.00", "highPrice": "499.00",
                                              "priceCurrency": "USD", "availability": "https://schema.org/InStock"}}
        page = f'<script type="application/ld+json">{json.dumps(ld)}</script>'
        with mock.patch.object(u, "fetch", fake_fetch({"https://o.example.com/r": page})):
            r = u.jsonld_offer({"url": "https://o.example.com/r"})
        self.assertEqual((r["price"], r["cur"], r["inStock"]), (349.0, "USD", True))

    def test_regex_price_reads_thousands_separators(self):
        """Ultrahuman shows its current (sale) price as ₹<!-- -->44,999 or AED <!-- -->1,407.20."""
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            ring = next(p for p in json.load(f)["products"] if p["id"] == "ultrahuman-ring")
        spec = ring["variants"][1]["ae"]
        page = ('<link rel="canonical" href="https://www.ultrahuman.com/ae/ring-pro/buy/"/>'
                '<script type="application/ld+json">{"priceCurrency":"AED","price":"1759"}</script>'
                '<s class="strike-through">AED <!-- -->1,759</s><span class="current-price" data-testid="buy-headline-price">'
                'AED <!-- -->1,407.20</span><span class="_1ltYLW_sale">AED <!-- -->779.40</span>')
        with mock.patch.object(u, "fetch", fake_fetch({spec["url"]: page})):
            r = u.regex_price(spec)
        self.assertEqual((r["price"], r["cur"]), (1407.2, "AED"))
        # the US Ring AIR page redirects to the Ring PRO: its canonical link gives it away
        air = ring["variants"][0]["in"]
        with mock.patch.object(u, "fetch", fake_fetch({air["url"]: page})):
            with self.assertRaises(RuntimeError):
                u.regex_price(air)

    def test_steam_package(self):
        body = json.dumps({"946113": {"success": True, "data": {"price": {"final": 54900, "initial": 54900, "currency": "USD"}}}})
        url = "https://store.steampowered.com/api/packagedetails?packageids=946113&cc=us"
        with mock.patch.object(u, "fetch", fake_fetch({url: body})):
            r = u.steam_package({"package": 946113, "steamcc": "us"})
        self.assertEqual((r["price"], r["list"], r["cur"]), (549.0, None, "USD"))

    def test_samsung_us_reads_prices_by_sku_despite_carrier_offers(self):
        """Samsung US lists carrier (AT&T/Verizon) SKUs and other models on the S26 Ultra page, so counting unique
        price pairs broke ("expected 3 US variants, found 6", Dec 2026). Matching the usModel SKU must still work."""
        def item(sku, size, msrp, cur):
            return (f'{{"consumerUrl":"/us/smartphones/galaxy-s26-ultra/buy/galaxy-s26-ultra-{size}-sku-{sku}/",'
                    f'"msrpPrice":{msrp},"currentPrice":{cur}}}')
        page = "".join([
            item("sm-s948uzkaxaa", "256gb", 1399.99, 1149.99), item("sm-s948uzkaatt", "256gb", 1499.99, 1499.99),
            item("sm-s948uzkexaa", "512gb", 1599.99, 1299.99), item("sm-s948uzkevzw", "512gb", 1699.99, 1449.99),
            item("sm-s948uzkfxaa", "1tb", 1999.99, 1599.99), item("sm-s947uzkaxaa", "256gb", 999.99, 899.99)])
        url = "https://www.samsung.com/us/smartphones/galaxy-s26-ultra/buy/"
        prod = {"id": "galaxy-s26-ultra", "variants": ["256GB", "512GB", "1TB"]}
        src = {"type": "samsung", "slug": "galaxy-s26-ultra", "model": "SM-S948"}
        with mock.patch.object(u, "fetch", fake_fetch({url: page})):
            with self.assertRaises(RuntimeError):  # the old price-pair count can't tell carrier offers apart
                u.samsung(src, prod, "us")
            out = u.samsung(dict(src, usModel="SM-S948U"), prod, "us")[0]
        self.assertEqual(out, {"256GB": {"a": 1399.99, "sale": 1149.99}, "512GB": {"a": 1599.99, "sale": 1299.99},
                               "1TB": {"a": 1999.99, "sale": 1599.99}})
        cat = json.loads(read_text(os.path.join(ROOT, "catalog.json")))
        ultra = next(p for p in (cat["products"] if isinstance(cat, dict) else cat) if p["id"] == "galaxy-s26-ultra")
        self.assertEqual(ultra["source"].get("usModel"), "SM-S948U")

    def test_samsung_us_foldables_use_the_unlocked_price(self):
        """The Fold8 and Flip8 US pages started mixing carrier offers in ("expected 3 US variants, found 6",
        28 Dec 2026). A carrier SKU listed first at the same list price must not hide the unlocked price."""
        def item(slug, size, seller, sku, msrp, cur):
            return (f'{{"consumerUrl":"/us/smartphones/{slug}/buy/{slug}-{size}-{seller}-sku-{sku}",'
                    f'"msrpPrice":{msrp},"currentPrice":{cur}}}')
        cat = {p["id"]: p for p in json.loads(read_text(os.path.join(ROOT, "catalog.json")))["products"]}
        cases = {
            "galaxy-z-fold8": ([("256gb", "at-t", "sm-f971ulvaatt", 1899.99, 1899.99),
                                ("256gb", "unlocked", "sm-f971ulvaxaa", 1899.99, 1599.99),
                                ("512gb", "unlocked", "sm-f971ulvexaa", 2099.99, 2099.99),
                                ("512gb", "t-mobile", "sm-f971uzkexau", 2099.99, 1799.99),
                                ("1tb", "at-t", "sm-f971uzkfatt", 2499.99, 2499.99),
                                ("1tb", "unlocked", "sm-f971ulvfxaa", 2499.99, 2199.99)],
                               {"256GB": {"a": 1899.99, "sale": 1599.99}, "512GB": {"a": 2099.99},
                                "1TB": {"a": 2499.99, "sale": 2199.99}}),
            "galaxy-z-flip8": ([("256gb", "verizon", "sm-f776uliavzw", 1199.99, 1199.99),
                                ("256gb", "unlocked", "sm-f776uliaxaa", 1199.99, 999.99),
                                ("512gb", "verizon", "sm-f776ulievzw", 1399.99, 1399.99),
                                ("512gb", "unlocked", "sm-f776uliexaa", 1399.99, 1199.99)],
                               {"256GB": {"a": 1199.99, "sale": 999.99}, "512GB": {"a": 1399.99, "sale": 1199.99}}),
        }
        for pid, (items, want) in cases.items():
            with self.subTest(pid):
                url = f"https://www.samsung.com/us/smartphones/{pid}/buy/"
                page = "".join(item(pid, *i) for i in items)
                with mock.patch.object(u, "fetch", fake_fetch({url: page})):
                    self.assertEqual(u.samsung(cat[pid]["source"], cat[pid], "us")[0], want)

    def test_fetch_refuses_plain_http(self):
        with self.assertRaises(RuntimeError):
            u.fetch("http://insecure.example.com/")


class MedicalDevices(unittest.TestCase):
    """The medical devices' own price patterns, against small copies of each page."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog.json"), encoding="utf-8") as f:
            cls.items = {p["id"]: p for p in json.load(f)["products"] if p["category"] == "medical"}

    def read(self, pid, cc, page):
        spec = self.items[pid]["variants"][0][cc]
        with mock.patch.object(u, "fetch", fake_fetch({spec["url"]: page})):
            return u.STORE_PARSERS[spec["type"]](spec)["price"]

    def test_kardia_us_reads_the_6l_not_the_max(self):
        card = '<h3 class="t">KardiaMobile® {}</h3></a></div><p class="x"><span>{}</span></p><span>$30 off applied at checkout</span>'
        self.assertEqual(self.read("kardiamobile-6l", "us", card.format("6L Max", "$149.00") + card.format("6L", "$129.00")), 129)

    def test_omron_pages(self):
        india = (r'\"sku\":\"HEM-7600T-AP3\",\"price_range\":{\"maximum_price\":{\"discount\":{\"amount_off\":3052},'
                 r'\"final_price\":{\"currency\":\"INR\",\"value\":8189,').replace("\\\\", "\\")
        self.assertEqual(self.read("omron-evolv", "in", '"sku":"OTHER" ₹1,690' + india), 8189)
        self.assertEqual(self.read("omron-evolv", "us", '<span class="b">MSRP</span> $ 119.99</p>'), 119.99)
        self.assertEqual(self.read("omron-evolv", "sg", 'HEM-7600T $9 off<div class="where-to-buy"> <h2>$279.00</h2>'), 279)

    def test_libre_sensor_and_reader_prices(self):
        p = self.items["freestyle-libre-2-plus"]
        page = ('<span>$15 Trial</span><meta property="product:price:amount" content="{}"/>'
                '<meta property="product:price:currency" content="AUD"/><span>$204.00</span>')
        for variant, amount in zip(p["variants"], (102, 105)):
            spec = variant["au"]
            with mock.patch.object(u, "fetch", fake_fetch({spec["url"]: page.format(amount)})):
                got = u.STORE_PARSERS[spec["type"]](spec)
            self.assertEqual((got["price"], got["cur"]), (amount, "AUD"))
            self.assertIs(spec.get("noTax"), True)          # Abbott Australia: "prices for these items do not include GST"

    def test_libre_warns_that_sensors_and_readers_do_not_mix_between_countries(self):
        compat = self.items["freestyle-libre-2-plus"]["compat"]
        self.assertTrue(any(c["cc"] == "*" and c["level"] == "no" and "same country" in c["text"] for c in compat))
        self.assertTrue(any(c["cc"] == "au" and "live in Australia" in c["text"] for c in compat))

    def test_every_device_has_a_one_line_description_that_reaches_the_site(self):
        self.assertIn("tagline", u.PUBLISHED_FIELDS)
        for pid, p in self.items.items():
            self.assertTrue(10 <= len(p.get("tagline", "")) <= 50, pid)        # fits one line on a phone
        self.assertEqual(u.tagline_html({"tagline": "Heart & <b>"}), '\n<p class="tagline">Heart &amp; &lt;b&gt;</p>')
        self.assertEqual(u.tagline_html({}), "")

    def test_every_device_says_it_is_not_medical_advice_and_warns_about_import_papers(self):
        self.assertGreaterEqual(len(self.items), 5)
        for pid, p in self.items.items():
            self.assertIn("not medical advice", p["note"], pid)
            self.assertTrue(any("prescription" in c["text"] and c["cc"] == "*" for c in p["compat"]), pid)
        for pid in ("resmed-airmini", "resmed-airsense-11"):
            self.assertIs(self.items[pid]["variants"][0]["au"].get("noTax"), True, pid)


class ApplePriceKeys(unittest.TestCase):
    """Apple's Mac pages list one price per configuration key; each catalog variant picks its keys with a regex."""

    def product(self, pid):
        return next(p for p in json.load(open(os.path.join(ROOT, "catalog.json")))["products"] if p["id"] == pid)

    def run_page(self, pid, prices):
        p = self.product(pid)
        page = "{" + ",".join(f'"{k}":{{"amount":{v}}}' for k, v in prices.items()) + "}"
        url = u.apple_url(p["source"]["path"], "us")
        with mock.patch.object(u, "fetch", fake_fetch({url: page})):
            out, _, _ = u.apple_pricekey(p["source"], p, "us")
        return {k: v["a"] for k, v in out.items()}

    def test_macbook_neo_storage_variants(self):
        got = self.run_page("macbook-neo", {"indigo-6-5-256gb": 699, "silver-6-5-256gb": 699, "citrus-6-5-512gb": 799,
                                            "blush-6-5-512gb": 799, "currentPrice": 699})
        self.assertEqual(got, {"256GB": 699, "512GB": 799})

    def test_proled_macbook_pro_picks_the_base_config_not_nano_texture_or_max(self):
        got = self.run_page("macbook-pro-proled", {
            "14inch-silver-standard-m5pro-15-16": 2899, "14inch-silver-nano_texture-m5pro-15-16": 3049,
            "14inch-spaceblack-standard-m5max-18-32": 3899, "16inch-spaceblack-standard-m5pro-18-20": 3399,
            "16inch-silver-nano_texture-m5pro-18-20": 3549})
        self.assertEqual(got, {"14\" M5 Pro": 2899, "16\" M5 Pro": 3399})


class BuildStore(unittest.TestCase):
    STAMP = "2026-12-05T00:00:00+00:00"

    def build(self, product, results, old=None):
        def parser(spec):
            r = results[spec["url"]]
            if isinstance(r, Exception):
                raise r
            return r
        problems = []
        with mock.patch.dict(u.STORE_PARSERS, {"jsonld": parser}):
            variants, image = u.build_store(product, old or {}, self.STAMP, problems)
        return variants, image, problems

    def product(self, **specs):
        return {"id": "test-cam", "variants": [dict({"label": "Standard"}, **specs)]}

    def test_happy_path_with_gst_and_list_price(self):
        p = self.product(**{"in": {"url": "https://in.example.com", "addGst": 18}, "us": {"url": "https://us.example.com"}})
        v, img, problems = self.build(p, {
            "https://in.example.com": {"price": 1000.0, "list": 1200.0, "image": "https://img/x.jpg", "cur": "INR"},
            "https://us.example.com": {"price": 99.0, "cur": "USD", "inStock": False}})
        self.assertEqual(problems, [])
        prices = v[0]["p"]
        self.assertEqual(prices["in"]["a"], 1180.0)
        self.assertEqual(prices["in"]["l"], 1416.0)
        self.assertTrue(prices["us"]["oos"])
        self.assertEqual(img, "https://img/x.jpg")

    def test_item_sold_tax_free_gets_no_tax_and_no_refund(self):
        # Australia sells CPAP machines without GST, so taking a tourist GST refund off would show too low a price
        p = self.product(**{"in": {"url": "https://in.example.com"}, "au": {"url": "https://au.example.com", "noTax": True},
                            "nz": {"url": "https://nz.example.com"}})
        v, _, _ = self.build(p, {"https://in.example.com": {"price": 34999.0}, "https://au.example.com": {"price": 1100.0},
                                  "https://nz.example.com": {"price": 1745.0}})
        self.assertIs(v[0]["p"]["au"]["nt"], True)
        self.assertNotIn("nt", v[0]["p"]["nz"])
        fx = {"INR": 90.0, "AUD": 1.5, "NZD": 1.8}
        self.assertAlmostEqual(u.landed_inr("au", 1100, fx, True), 1100 / 1.5 * 90 * 1.0413, places=6)
        self.assertGreater(u.landed_inr("au", 1100, fx, True), u.landed_inr("au", 1100, fx))
        f = u.route_facts({"id": "test-cam", "variants": v}, "au", fx)
        self.assertAlmostEqual(f["x"], 1100 / 1.5 * 90 * 1.0413, places=6)
        self.assertIn("no tourist refund", u.tax_words("au", 1100, True))
        self.assertIn("minus the tourist GST refund", u.tax_words("au", 1100))

    def test_currency_guard_rejects_wrong_currency(self):
        p = self.product(**{"in": {"url": "https://in.example.com"}, "us": {"url": "https://us.example.com"},
                            "sa": {"url": "https://sa.example.com"}})
        v, _, problems = self.build(p, {"https://in.example.com": {"price": 1000.0, "cur": "INR"},
                                         "https://us.example.com": {"price": 99.0},
                                         "https://sa.example.com": {"price": 99.0, "cur": "USD"}})
        self.assertNotIn("sa", v[0]["p"])
        self.assertTrue(any("[sa]" in x and "USD" in x for x in problems))

    def test_failed_fetch_keeps_last_known_price_as_stale(self):
        p = self.product(**{"in": {"url": "https://in.example.com"}, "us": {"url": "https://us.example.com"}})
        old = {"Standard": {"p": {"us": {"a": 89.0, "c": "2026-12-01T00:00:00+00:00", "s": "https://us.example.com"}}}}
        v, _, problems = self.build(p, {"https://in.example.com": {"price": 1000.0},
                                         "https://us.example.com": RuntimeError("blocked")}, old)
        self.assertEqual(v[0]["p"]["us"]["a"], 89.0)
        self.assertTrue(v[0]["p"]["us"]["stale"])
        self.assertEqual(len(problems), 1)

    def test_hand_entered_fallback_beats_a_stale_price_when_the_store_fails(self):
        # Sony India's store (ShopAtSC) closed in Dec 2026: its products fall back to Sony's official MRP, entered by hand,
        # instead of a price frozen weeks ago - and go back to live prices on their own once the store answers again.
        spec = {"url": "https://in.example.com", "manual": 49990, "page": "https://sony.example.com/buy"}
        p = self.product(**{"in": spec, "us": {"url": "https://us.example.com"}})
        old = {"Standard": {"p": {"in": {"a": 39990.0, "c": "2026-11-30T00:00:00+00:00", "s": "https://in.example.com"}}}}
        v, _, problems = self.build(p, {"https://in.example.com": RuntimeError("HTTP Error 401"),
                                         "https://us.example.com": {"price": 449.99}}, old)
        self.assertEqual(v[0]["p"]["in"], {"a": 49990, "m": True, "s": "https://sony.example.com/buy"})
        self.assertEqual(len(problems), 1)                                   # the failure is still reported
        v, _, problems = self.build(p, {"https://in.example.com": {"price": 39990.0, "cur": "INR"},
                                         "https://us.example.com": {"price": 449.99}}, old)
        self.assertEqual(v[0]["p"]["in"]["a"], 39990.0)                      # the live price wins when the store answers
        self.assertNotIn("m", v[0]["p"]["in"])
        self.assertEqual(problems, [])

    def test_manual_price(self):
        p = self.product(**{"in": {"manual": 57900, "page": "https://in.example.com"}, "us": {"url": "https://us.example.com"}})
        v, _, _ = self.build(p, {"https://us.example.com": {"price": 749.99}})
        self.assertEqual(v[0]["p"]["in"], {"a": 57900, "m": True, "s": "https://in.example.com"})

    def test_variant_without_india_price_is_skipped(self):
        p = self.product(**{"us": {"url": "https://us.example.com"}})
        v, _, problems = self.build(p, {"https://us.example.com": {"price": 99.0}})
        self.assertEqual(v, [])
        self.assertTrue(any("variant skipped" in x for x in problems))

    def test_not_in_india_product_needs_no_india_price(self):
        p = dict(self.product(**{"us": {"url": "https://us.example.com"}}), notInIndia=True)
        v, _, _ = self.build(p, {"https://us.example.com": {"price": 549.0}})
        self.assertEqual(v[0]["p"]["us"]["a"], 549.0)



class ProductImage(unittest.TestCase):
    def test_catalog_image_beats_a_scraped_apple_share_image(self):
        p = {"id": "apple-homeview", "image": "https://img.example.com/device.png"}
        self.assertEqual(u.pick_image(p, "https://img.example.com/adapter.jpg", None), "https://img.example.com/device.png")

    def test_scraped_image_used_when_catalog_has_none(self):
        self.assertEqual(u.pick_image({"id": "x"}, "https://img/a.jpg", "https://img/old.jpg"), "https://img/a.jpg")
        self.assertEqual(u.pick_image({"id": "x"}, None, "https://img/old.jpg"), "https://img/old.jpg")

    def test_store_products_keep_the_shop_photo_first(self):
        p = {"id": "s", "basis": "store", "image": "https://img/catalog.jpg"}
        self.assertEqual(u.pick_image(p, "https://img/shop.jpg", None), "https://img/shop.jpg")
        self.assertEqual(u.pick_image(p, None, None), "https://img/catalog.jpg")

    def test_pinned_photo_beats_the_shops_share_image(self):
        # Motorola's product pages share a white logo, not the phone
        p = {"id": "x", "basis": "store", "image": "https://img/phone.png", "pinImage": True}
        self.assertEqual(u.pick_image(p, "https://img/logo.png", "https://img/logo.png"), "https://img/phone.png")
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            moto = next(q for q in json.load(f)["products"] if q["id"] == "motorola-signature-27")
        self.assertIn("render", u.pick_image(moto, "https://p4-ofp.static.pub/logo.png", None))


class ExtraPhotos(unittest.TestCase):
    def test_catalog_photos_must_be_https(self):
        cat = {"products": [{"id": "x", "photos": ["https://img.example.com/a.png", "javascript:alert(1)"]}]}
        self.assertEqual(len(sec.validate_catalog(cat)), 1)

    def test_photos_are_lists_without_repeats(self):
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            withs = [p for p in json.load(f)["products"] if "photos" in p]
        self.assertGreater(len(withs), 5)
        for p in withs:
            self.assertIsInstance(p["photos"], list, p["id"])
            self.assertEqual(len(set(p["photos"] + [p.get("image")])), len(p["photos"]) + 1, p["id"])


class View3D(unittest.TestCase):
    """Links to the brands' own 3D viewers; their model files are never loaded on this site."""
    SITES = {"Apple": "https://www.apple.com/in/", "Samsung": "https://www.samsung.com/in/", "Google": "https://store.google.com/us/product/"}

    def test_links_go_to_the_brands_own_page_and_not_to_a_model_file(self):
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            withs = [p for p in json.load(f)["products"] if "view3d" in p]
        self.assertGreater(len(withs), 5)
        for p in withs:
            self.assertTrue(p["view3d"].startswith(self.SITES[p["brand"]]), p["id"])
            self.assertIn("#", p["view3d"], f"{p['id']}: link straight to the viewer")
            self.assertNotRegex(p["view3d"], r"\.(glb|gltf|usdz)", p["id"])

    def test_link_must_be_https(self):
        cat = {"products": [{"id": "x", "view3d": "javascript:alert(1)"}]}
        self.assertEqual(len(sec.validate_catalog(cat)), 1)


class BankOffers(unittest.TestCase):
    """Apple India instant cashback, read from the offer data behind "Explore No Cost EMI and instant cashback"."""
    PAGE = ('<a href="/in/shop/financing/affordabilityData/overlay?ca=79900.00&amp;ece=true&amp;fae=true&amp;spn=MAAA4HN/A">x</a>'
            '<a href="/in/shop/financing/affordabilityData/overlay?ca=99900.00&amp;ece=true&amp;fae=true&amp;spn=MBBB4HN/A">y</a>')

    @staticmethod
    def overlay(banks):
        return json.dumps({"body": {"content": {"bankData": {"creditDebitBankList": [{"bankDetails": [
            {"name": name, "installmentsOptions": [{"cashbackSavingsText": f"Cashback savings: ₹{amt:.2f}"}, {"cashbackSavingsText": None}]}
            for name, amt in banks]}]}}}})

    def url(self, ca, spn):
        return f"https://www.apple.com/in/shop/financing/affordabilityData/overlay?ca={ca:.2f}&ece=true&fae=true&spn={spn}"

    def test_reads_the_top_cashback_and_its_banks(self):
        pages = {self.url(99900, "MBBB4HN/A"): self.overlay([("Axis Bank", 5000), ("American Express", 5000), ("Other Bank", 2000)])}
        with mock.patch.object(u, "fetch", fake_fetch(pages)):
            cb = u.apple_cashback(self.PAGE, 99900.0)
        self.assertEqual(cb, {"a": 5000.0, "banks": ["American Express", "Axis Bank"], "min": 10001})

    def test_uses_the_part_whose_price_matches(self):
        self.assertEqual(u.apple_part(self.PAGE, {79900.0}), "MAAA4HN/A")
        self.assertEqual(u.apple_part(self.PAGE, {99900.0}), "MBBB4HN/A")

    def test_no_offer_and_cheap_items(self):
        with mock.patch.object(u, "fetch", fake_fetch({self.url(99900, "MBBB4HN/A"): self.overlay([])})):
            self.assertIsNone(u.apple_cashback(self.PAGE, 99900.0))
        self.assertIsNone(u.apple_cashback(self.PAGE, 9000.0))       # under the ₹10,001 minimum: no request at all

    def test_absurd_cashback_is_ignored(self):
        pages = {self.url(99900, "MBBB4HN/A"): self.overlay([("Axis Bank", 60000)])}
        with mock.patch.object(u, "fetch", fake_fetch(pages)):
            self.assertIsNone(u.apple_cashback(self.PAGE, 99900.0))


class PriceDrops(unittest.TestCase):
    def products(self, a, m=False):
        e = {"a": a, "c": "2026-12-05T00:00:00+00:00"}
        if m:
            e["m"] = True
        return [{"id": "x", "variants": [{"label": "256GB", "p": {"in": e}}]}]

    def hist(self, values, last="2026-12-05"):
        end = __import__("datetime").date.fromisoformat(last)
        days = [(end - __import__("datetime").timedelta(days=len(values) - 1 - i)).isoformat() for i in range(len(values))]
        return {"x|256GB|in": [[d, v] for d, v in zip(days, values)]}

    def test_flags_a_new_30_day_low(self):
        ps = self.products(95000)
        u.mark_drops(ps, self.hist([100000] * 10 + [95000]), "2026-12-05")
        self.assertEqual(ps[0]["variants"][0]["p"]["in"]["lo"], {"d": 11, "was": 100000})

    def test_no_flag_without_a_real_drop(self):
        for values in ([100000] * 11, [100000] * 10 + [99500], [95000] * 5 + [100000] * 5 + [97000]):
            ps = self.products(values[-1])
            u.mark_drops(ps, self.hist(values), "2026-12-05")
            self.assertNotIn("lo", ps[0]["variants"][0]["p"]["in"], values)

    def test_needs_a_week_of_history_and_skips_manual_prices(self):
        ps = self.products(95000)
        u.mark_drops(ps, self.hist([100000] * 4 + [95000]), "2026-12-05")
        self.assertNotIn("lo", ps[0]["variants"][0]["p"]["in"])
        ps = self.products(95000, m=True)
        u.mark_drops(ps, self.hist([100000] * 10 + [95000]), "2026-12-05")
        self.assertNotIn("lo", ps[0]["variants"][0]["p"]["in"])

    def test_old_history_is_outside_the_window(self):
        ps = self.products(95000)
        h = self.hist([120000] * 5 + [95000] * 40)   # the drop was over 30 days ago
        u.mark_drops(ps, h, "2026-12-05")
        self.assertNotIn("lo", ps[0]["variants"][0]["p"]["in"])


class DropAlerts(unittest.TestCase):
    """Price-drop feeds: /drops.xml, /drops/ and /p/<id>/feed.xml, followed in a feed reader with no sign-up."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.fx = {"INR": 90.0, "USD": 1.0, "AED": 3.6725, **{c: 1.0 for c in set(u.CURRENCY.values()) - {"INR", "USD", "AED"}}}

    def phone(self, ae=3399, us=899):
        return {"id": "test-phone", "name": "Test <Phone>", "brand": "Acme",
                "variants": [{"label": "256GB", "p": {"in": {"a": 99900}, "ae": {"a": ae}, "us": {"a": us}}}]}

    def hist(self):
        return {"test-phone|256GB|ae": [["2026-12-01", 3799], ["2026-12-10", 3799], ["2026-12-20", 3399]],
                "test-phone|256GB|us": [["2026-12-01", 899], ["2026-12-20", 889]],          # 1%: a wobble, not a drop
                "test-phone|256GB|in": [["2026-11-01", 109900], ["2026-11-10", 99900]]}    # too long ago

    def test_finds_real_drops_only(self):
        drops = u.find_drops([self.phone()], self.hist(), "2026-12-23")
        self.assertEqual([(d["cc"], d["day"], d["was"], d["now"]) for d in drops], [("ae", "2026-12-20", 3799, 3399)])
        self.assertAlmostEqual(drops[0]["pct"], 10.53, places=1)

    def test_drop_that_was_undone_or_a_misread_is_left_out(self):
        self.assertEqual(u.find_drops([self.phone(ae=3799)], self.hist(), "2026-12-23"), [])     # back up again
        h = {"test-phone|256GB|ae": [["2026-12-19", 3799], ["2026-12-20", 1500]]}                  # more than half off
        self.assertEqual(u.find_drops([self.phone(ae=1500)], h, "2026-12-23"), [])
        p = self.phone()
        p["variants"][0]["p"]["ae"]["m"] = True                                                    # entered by hand
        self.assertEqual(u.find_drops([p], self.hist(), "2026-12-23"), [])

    def test_feeds_and_page_are_written_safely(self):
        with mock.patch.object(u, "ROOT", self.tmp):
            urls = u.write_drop_feeds([self.phone()], self.hist(), self.fx, "2026-12-23T10:00:00+00:00")
        self.assertEqual(urls, ["https://pricebridge.co.in/drops/"])
        import xml.etree.ElementTree as ET
        ns = {"a": "http://www.w3.org/2005/Atom"}
        site = ET.parse(os.path.join(self.tmp, "drops.xml")).getroot()             # well-formed XML
        entries = site.findall("a:entry", ns)
        self.assertEqual(len(entries), 1)
        title = entries[0].find("a:title", ns).text
        self.assertEqual(title, "Test <Phone>: 11% cheaper in Dubai (AED 3,399, was AED 3,799)")
        self.assertEqual(entries[0].find("a:link", ns).get("href"), "https://pricebridge.co.in/p/test-phone/dubai/")
        self.assertIn("₹99,900 in India, before customs duty", entries[0].find("a:summary", ns).text)
        one = ET.parse(os.path.join(self.tmp, "p", "test-phone", "feed.xml")).getroot()
        self.assertEqual(len(one.findall("a:entry", ns)), 1)
        page = os.path.join(self.tmp, "drops", "index.html")
        html = read_text(page)
        self.assertNotIn("<Phone>", html)
        self.assertIn('href="/drops.xml"', html)
        bad = []
        sec.check_html(page, bad)
        self.assertEqual(bad, [], bad)

    def test_every_product_gets_a_feed_even_with_no_drops(self):
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_drop_feeds([self.phone(ae=3799)], {}, self.fx, "2026-12-23T10:00:00+00:00")
        xml = read_text(os.path.join(self.tmp, "p", "test-phone", "feed.xml"))
        self.assertIn("<feed xmlns=\"http://www.w3.org/2005/Atom\">", xml)
        self.assertNotIn("<entry>", xml)
        self.assertIn("No price drops in the last 30 days", read_text(os.path.join(self.tmp, "drops", "index.html")))

    def test_generated_pages_wear_the_site_design(self):
        """The alert and price-drop pages had their own bare style: no header, menu, fonts or cards (Dec 2026)."""
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages([self.phone()], self.fx, "2026-12-23T10:00:00+00:00", self.hist())
        index = read_text(os.path.join(u.ROOT, "index.html"))
        for path in ("p/test-phone", "p/test-phone/dubai", "trip", "trip/dubai", "drops"):
            html = read_text(os.path.join(self.tmp, path, "index.html"))
            for part in ('<header class="topbar">', 'class="section-tabs"', 'id="themeToggle"', '<footer class="footer">',
                         'href="/pages.css?v=', 'src="/page.js?v='):
                self.assertIn(part, html, path)
            for asset in ("styles.css", "theme.css", "theme.js"):                # same version as the home page
                self.assertIn("/" + re.search(re.escape(asset) + r"\?v=\d+", index).group(0), html, path)
            self.assertNotIn("<style>", html, path)
        drops = read_text(os.path.join(self.tmp, "drops", "index.html"))
        self.assertIn("🌍 Cheaper abroad", drops)
        self.assertNotIn("Cheaper in India", drops)                              # no empty sections
        self.assertIn("🇦🇪 Dubai", drops)

    def test_long_country_lists_are_folded(self):
        p = self.phone()
        prices = {"us": 899, "ae": 3399, "sg": 800, "uk": 700, "au": 600, "ca": 500, "nz": 400, "jp": 300}
        p["variants"][0]["p"] = {"in": {"a": 99900}, **{cc: {"a": a} for cc, a in prices.items()}}
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages([p], self.fx, "2026-12-23T10:00:00+00:00", {})
        html = read_text(os.path.join(self.tmp, "p", "test-phone", "index.html"))
        rows = re.findall(r"<tr( hidden)?><td>([^<]+)</td>", html)
        self.assertEqual([bool(h) for h, _ in rows], [False] * 5 + [True] * 4)
        self.assertEqual(rows[0][1], "India")
        self.assertIn("★", rows[1][1])                                           # the cheapest is never hidden
        self.assertIn(">Show 4 more countries</button>", html)
        paragraphs = html[html.index("price in each country"):]
        self.assertEqual(paragraphs[:paragraphs.index('<details class="more">')].count("<h3>"), 4)
        self.assertEqual(u.folded(["a", "b", "c", "d"]), "a\nb\nc\nd")          # nothing to fold
        self.assertIn("<span>Show 1 more country</span>", u.folded(["a", "b", "c", "d", "e"]))
        trips = read_text(os.path.join(self.tmp, "trip", "index.html"))
        self.assertEqual(trips[:trips.index('<details class="more">')].count("<li>"), 4)

    def test_product_page_links_its_feed(self):
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages([self.phone()], self.fx, "2026-12-23T10:00:00+00:00", self.hist())
        html = read_text(os.path.join(self.tmp, "p", "test-phone", "index.html"))
        self.assertIn('<link rel="alternate" type="application/atom+xml"', html)
        self.assertIn('<h2 id="alerts">Get an alert when the price drops</h2>', html)
        self.assertIn('href="/p/test-phone/feed.xml"', html)
        self.assertIn("https://pricebridge.co.in/drops/", read_text(os.path.join(self.tmp, "sitemap.xml")))


class BuyOrWait(unittest.TestCase):
    """"Should I buy now or wait?": facts from our own price history and yearly launch months, nothing guessed."""
    def series(self, values, start="2026-11-26"):
        d0 = datetime.fromisoformat(start).toordinal()
        return [[datetime.fromordinal(d0 + i).date().isoformat(), x] for i, x in enumerate(values)]

    def prod(self, now, **kw):
        return dict({"id": "t", "name": "T", "brand": "B", "variants": [{"label": "S", "p": {"in": {"a": now}}}]}, **kw)

    def signal(self, values, now=None, today="2026-12-22", **kw):
        p = self.prod(values[-1] if now is None else now, **kw)
        return u.wait_signal(p, p["variants"][0], {"t|S|in": self.series(values)}, today)

    def test_months_until_wraps_the_year(self):
        self.assertEqual(u.months_until("2026-12-22", [9]), (9, "2027-09"))
        self.assertEqual(u.months_until("2026-12-22", [1, 2]), (1, "2027-01"))
        self.assertEqual(u.months_until("2026-07-05", [7, 8]), (0, "2026-07"))
        self.assertEqual(u.months_until("2026-06-30", [7, 8]), (1, "2026-07"))

    def test_price_facts(self):
        self.assertEqual(self.signal([1000] * 20)["f"], [{"k": "flat", "since": "2026-11-26"}])
        self.assertEqual(self.signal([1000] * 20)["lv"], "hold")
        low = self.signal([1100] * 10 + [1000] * 10)
        self.assertEqual((low["lv"], low["f"][0]["k"], low["f"][0]["was"]), ("buy", "low", 1100))
        above = self.signal([1000] * 5 + [1100] * 15)
        self.assertEqual((above["lv"], above["f"][0]["k"], above["f"][0]["by"], above["f"][0]["on"]), ("wait", "above", 100, "2026-11-30"))
        mid = self.signal([1000] * 5 + [1100] * 5 + [1010] * 10)                 # 1% above the low: not a signal
        self.assertEqual((mid["lv"], mid["f"][0]["k"]), ("hold", "range"))

    def test_says_nothing_without_enough_history_or_for_hand_entered_prices(self):
        self.assertIsNone(self.signal([1000] * 10))                               # under two weeks recorded
        p = self.prod(1000)
        p["variants"][0]["p"]["in"]["m"] = True
        self.assertIsNone(u.wait_signal(p, p["variants"][0], {"t|S|in": self.series([1000] * 30)}, "2026-12-22"))
        self.assertIsNone(self.signal([1000] * 30, notInIndia=True))

    def test_launch_month_facts(self):
        nx = {"brand": "Samsung", "line": "Galaxy S phones", "months": [1, 2]}
        w = self.signal([1000] * 20, next=nx)                                     # December: a month to go
        self.assertEqual(w["lv"], "wait")
        self.assertEqual({k: w["f"][1][k] for k in ("k", "n", "when")}, {"k": "soon", "n": 1, "when": "2027-01"})
        head, said = u.wait_words(self.prod(1000), w)
        self.assertEqual(head, "Consider waiting")
        self.assertIn("Samsung usually announces new Galaxy S phones in January or February: the next ones are likely in "
                      "January or February 2027, about a month away.", said[1])
        later = self.signal([1000] * 20, next=dict(nx, months=[9]))
        self.assertEqual((later["lv"], later["f"][1]["k"]), ("buy", "later"))
        self.assertIn("aren't expected before September 2027", u.wait_words(self.prod(1000), later)[1][1])
        season = self.signal([1000] * 20, today="2027-09-10", next=dict(nx, months=[9]))
        self.assertEqual((season["lv"], season["f"][1]["k"]), ("wait", "season"))
        self.assertEqual(self.signal([1000] * 3, next=nx)["f"][0]["k"], "soon")   # launch facts need no history

    def test_launch_months_in_the_catalog_are_sane(self):
        catalog = json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf-8"))
        with_next = [p for p in catalog["products"] if "next" in p]
        self.assertGreaterEqual(len(with_next), 15)
        for p in with_next:
            nx = p["next"]
            self.assertEqual(set(nx), {"brand", "line", "months"}, p["id"])
            self.assertTrue(nx["months"] and all(isinstance(m, int) and 1 <= m <= 12 for m in nx["months"]), p["id"])
        ids = {p["id"] for p in catalog["products"]}
        for old, new in (("pixel-10", "pixel-11"), ("pixel-10-pro", "pixel-11-pro")):   # already replaced: no "fine to buy"
            if new in ids:
                self.assertNotIn("next", next(p for p in catalog["products"] if p["id"] == old))


class GeneratedPages(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)

    def test_product_page_is_safe_and_valid(self):
        nasty = 'Evil </script><script>alert(1)</script> "Cam" & Co'
        products = [{"id": "evil-cam", "name": nasty, "brand": "Brand<b>", "image": "https://img.example.com/a.jpg",
                     "variants": [{"label": "Standard", "p": {"in": {"a": 10000}, "us": {"a": 99}}}]}]
        fx = {"INR": 90.0, "USD": 1.0, **{c: 1.0 for c in set(u.CURRENCY.values()) - {"INR", "USD"}}}
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages(products, fx, "2026-12-05T00:00:00+00:00")
        path = os.path.join(self.tmp, "p", "evil-cam", "index.html")
        html = read_text(path)
        self.assertNotIn("<script>alert", html)
        self.assertIn('<script src="/p/go.js"></script>', html)
        self.assertIn("Content-Security-Policy", html)
        self.assertIn("₹10,000", html)
        bad = []
        sec.check_html(path, bad)
        self.assertEqual(bad, [], bad)

    def fx(self):
        return {"INR": 90.0, "USD": 1.0, "AED": 3.6725, "THB": 33.0, "SGD": 1.3, "GBP": 0.75,
                **{c: 1.0 for c in set(u.CURRENCY.values()) - {"INR", "USD", "AED", "THB", "SGD", "GBP"}}}

    def page(self, product):
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages([product], self.fx(), "2026-12-05T00:00:00+00:00")
        path = os.path.join(self.tmp, "p", product["id"], "index.html")
        return path, read_text(path)

    def test_duty_on_tvs_and_laptops(self):
        """Baggage Rules 2026: TVs never get the allowance (Annexure I); one new laptop per adult is free (rule 5)."""
        self.assertAlmostEqual(u.duty_inr(100000), 9625)
        self.assertEqual(u.duty_inr(75000), 0)
        self.assertAlmostEqual(u.duty_inr(50000, "tv"), 19250)
        self.assertEqual(u.duty_inr(300000, "laptop"), 0)
        base = {"brand": "Acme", "variants": [{"label": "Std", "p": {"in": {"a": 200000}, "ae": {"a": 3000}}}]}
        for kind, words in (("tv", "TVs get no duty-free allowance"), ("laptop", "Nothing on one new laptop")):
            _, html = self.page({**base, "id": f"test-{kind}", "name": "Test Thing", "customs": kind})
            self.assertIn(words, html)
            route = read_text(os.path.join(self.tmp, "p", f"test-{kind}", "dubai", "index.html"))
            self.assertIn(words, route)
            self.assertNotIn("above the ₹75,000 allowance)", route)

    def test_catalog_customs_mark_is_checked(self):
        item = {"id": "a", "name": "A", "customs": "tv"}
        self.assertEqual(sec.validate_catalog({"products": [item]}), [])
        self.assertEqual(len(sec.validate_catalog({"products": [{**item, "customs": "telly"}]})), 1)

    def test_hindi_and_telugu_pages(self):
        phone = {"id": "test-phone", "name": 'Test <b>"Phone"', "brand": "Acme", "category": "phone",
                 "variants": [{"label": "256GB", "p": {"in": {"a": 100000}, "us": {"a": 999}, "ae": {"a": 2500}, "th": {"a": 34900},
                                                       "uk": {"a": 899}, "jp": {"a": 160000}}}]}
        drone = {"id": "test-drone", "name": "Test Drone", "brand": "Acme", "category": "drone", "importBan": True,
                 "variants": [{"label": "Std", "p": {"in": {"a": 50000}, "us": {"a": 299}}}]}
        abroad = {"id": "test-abroad", "name": "Test Abroad", "brand": "Acme", "category": "something-new", "notInIndia": True,
                  "variants": [{"label": "Std", "p": {"us": {"a": 299}, "au": {"a": 400, "nt": True}}}]}
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages([phone, drone, abroad], self.fx(), "2026-12-05T00:00:00+00:00")
        sitemap = read_text(os.path.join(self.tmp, "sitemap.xml"))
        dubai = u.route_facts(phone, "ae", self.fx())
        for lang, where in (("hi", "दुबई"), ("te", "దుబాయ్")):
            for path in (lang, f"{lang}/p/test-phone", f"{lang}/p/test-drone", f"{lang}/p/test-abroad"):
                file = os.path.join(self.tmp, path, "index.html")
                html, bad = read_text(file), []
                sec.check_html(file, bad)
                self.assertEqual(bad, [], path)
                self.assertIn(f'<html lang="{lang}">', html)
                self.assertIn(f"{u.SITE}/{path}/</loc>", sitemap)
                self.assertNotRegex(html, r"\{[a-z_]+\}", f"{path}: a value is missing from a sentence")
                self.assertNotIn("Electronics</a>", html)                        # the menu is translated
                self.assertIn(f'href="/?lang={lang}', html)                      # opens the app in the same language
            html = read_text(os.path.join(self.tmp, lang, "p", "test-phone", "index.html"))
            self.assertIn("Test &lt;b&gt;", html)
            self.assertNotIn("<b>&quot;Phone", html)
            self.assertIn(where, re.search(r"<title>(.*?)</title>", html).group(1))
            self.assertIn(u.money("in", dubai["x"]), html)                       # the same sums as the English page
            self.assertIn('class="verdict yes"', html)
            for other in ("en", "hi", "te", "x-default"):
                self.assertIn(f'hreflang="{other}" href="{u.SITE}/', html)
            self.assertIn('class="verdict no"', read_text(os.path.join(self.tmp, lang, "p", "test-drone", "index.html")))
            listing = read_text(os.path.join(self.tmp, lang, "index.html"))
            for pid in ("test-phone", "test-drone", "test-abroad"):              # even a category the list doesn't know
                self.assertIn(f'href="/{lang}/p/{pid}/"', listing)
        english = read_text(os.path.join(self.tmp, "p", "test-phone", "index.html"))
        self.assertIn(f'hreflang="hi" href="{u.SITE}/hi/p/test-phone/"', english)
        self.assertIn('href="/te/p/test-phone/"', english)

    def test_product_page_answers_price_in_dubai_in_rupees(self):
        """Search Console (Dec 2026): most searches are "<product> price in dubai in indian rupees", and pages
        at positions 7-10 got no clicks because the title, description and text never said it."""
        phone = {"id": "test-phone", "name": "Test Phone", "brand": "Acme",
                 "compat": [{"cc": "*", "level": "ok", "text": "Warranty is honoured in India."},
                            {"cc": ["ae"], "level": "ok", "text": "Same SIM setup as the Indian model."}],
                 "variants": [{"label": "256GB", "p": {"in": {"a": 100000}, "us": {"a": 999}, "ae": {"a": 3799},
                                                       "th": {"a": 34900}, "uk": {"a": 899}}}]}
        path, html = self.page(phone)
        title = re.search(r"<title>(.*?)</title>", html).group(1)
        x = {cc: u.money("in", u.route_facts(phone, cc, self.fx())["x"]) for cc in ("ae", "us")}
        self.assertEqual(title, f"Test Phone price in Indian rupees: Dubai {x['ae']}, USA {x['us']}, India ₹1,00,000")
        desc = re.search(r'name="description" content="([^"]*)"', html).group(1)
        self.assertTrue(desc.startswith("Test Phone 256GB: ₹1,00,000 in India. Dubai AED 3,799 ≈ ₹"), desc)
        for country in ("Dubai", "USA", "Thailand", "UK"):
            self.assertIn(f"<h3>Test Phone price in {country} in Indian rupees</h3>", html)
        self.assertLess(html.index("price in Dubai in Indian"), html.index("price in UK in Indian"))  # most searched first
        self.assertIn("Is the Test Phone cheaper in Dubai than in India?", html)
        self.assertIn("Bought in Dubai: Same SIM setup as the Indian model.", html)
        lds = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)]
        faq = next(x for x in lds if x["@type"] == "FAQPage")
        self.assertGreaterEqual(len(faq["mainEntity"]), 4)
        for q in faq["mainEntity"]:   # what the markup says must be on the page too
            self.assertIn(q["name"], html)
        bad = []
        sec.check_html(path, bad)
        self.assertEqual(bad, [], bad)

    def test_product_page_and_country_page_give_the_same_answer(self):
        """Dec 2026: eight product pages said "Yes, cheaper in Dubai" while their own Dubai page said customs duty made it dearer."""
        def item(pid, india, uae, **more):
            return {"id": pid, "name": pid.title(), "brand": "B", **more, "variants": [{"label": "Std", "p": {"in": {"a": india}, "ae": {"a": uae}}}]}
        items = [item("duty-flips-it", 99900, 3799), item("still-cheaper", 149900, 4699), item("under-allowance", 27900, 949),
                 item("dearer", 40000, 2699), item("laptop", 99900, 3799, customs="laptop"), item("telly", 99900, 3799, customs="tv"),
                 item("drone", 99900, 1000, importBan=True)]
        read = self.routes(items)
        yes = set()
        for p in items:
            f = u.route_facts(p, "ae", self.fx())
            verdict = htmlmod.escape(u.route_verdict(p, f)[1])
            page = read(f"p/{p['id']}/index.html")
            answer = page.split(f"<h3>Is the {p['name']} cheaper in Dubai than in India?</h3>")[1].split("</p>")[0]
            self.assertIn(verdict, answer, p["id"])
            self.assertIn(verdict, read(f"p/{p['id']}/dubai/index.html"), p["id"])
            if "<p>Yes" in answer:
                yes.add(p["id"])
            if f["duty"] and f["x"] < f["in"]:                                  # the per-country line says what duty does to it
                self.assertIn(f"Customs duty of about {u.money('in', f['duty'])} then makes it {u.money('in', abs(f['save']))} "
                              f"{'less' if f['save'] > 0 else 'more'} than in India.", page, p["id"])
        self.assertEqual(yes, {"still-cheaper", "under-allowance", "laptop"})

    def test_title_of_a_product_not_sold_in_india_names_the_cheapest_country(self):
        p = {"id": "test-console", "name": "Test Console", "brand": "B", "notInIndia": True,
             "variants": [{"label": "Std", "p": {"us": {"a": 899}, "uk": {"a": 300}}}]}
        _, html = self.page(p)
        x = {cc: u.money("in", u.route_facts(p, cc, self.fx())["x"]) for cc in ("us", "uk")}
        self.assertIn(f"<title>Test Console price in Indian rupees: cheapest in UK {x['uk']}, USA {x['us']}</title>", html)
        with mock.patch.object(u, "ROOT", self.tmp):
            self.assertIn(f"<title>Test Console price in USA in Indian rupees: {x['us']} (not sold in India)</title>",
                          read_text(os.path.join(self.tmp, "p", "test-console", "usa", "index.html")))

    def test_country_dearer_than_india_is_not_called_the_cheapest(self):
        """Dyson Airwrap (Dec 2026): Dubai was the cheapest abroad but ₹10,089 more than India, and the page said
        "That's the cheapest of all the countries compared"."""
        p = {"id": "test-styler", "name": "Test Styler", "brand": "B",
             "variants": [{"label": "Std", "p": {"in": {"a": 40000}, "ae": {"a": 2699}, "us": {"a": 749.99}}}]}
        _, html = self.page(p)
        self.assertNotIn("cheapest of all the countries compared", html)
        self.assertIn("That&#x27;s the lowest price abroad.", html)
        desc = re.search(r'name="description" content="([^"]*)"', html).group(1)
        self.assertIn("Cheapest abroad: Dubai", desc)

    def test_faq_text_is_escaped(self):
        nasty = 'Evil </script><img src=x> Cam'   # (escaped text is safe, but the scanner flags any "onerror=")
        p = {"id": "evil-faq", "name": nasty, "brand": "B", "compat": [{"cc": "*", "text": "<b>bold</b>"}],
             "variants": [{"label": "Std", "p": {"in": {"a": 10000}, "ae": {"a": 400}}}]}
        path, html = self.page(p)
        self.assertNotIn("<img src=x", html)
        self.assertNotIn("<b>bold</b>", html)
        bad = []
        sec.check_html(path, bad)
        self.assertEqual(bad, [], bad)

    def test_drone_pages_say_import_is_banned(self):
        p = {"id": "test-drone", "name": "Test Drone", "brand": "B", "importBan": True,
             "compat": [{"cc": "*", "text": "Drone note."}],
             "variants": [{"label": "Std", "p": {"in": {"a": 90000}, "th": {"a": 20000}}}]}
        _, html = self.page(p)
        self.assertIn("Can I bring the Test Drone from abroad to India?", html)
        self.assertNotIn("customs duty do I pay", html)
        self.assertNotIn("Will the Test Drone work in India", html)

    def routes(self, products):
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_pages(products, self.fx(), "2026-12-05T00:00:00+00:00")
        return lambda rel: read_text(os.path.join(self.tmp, rel))

    def test_route_page_answers_dubai_vs_india_with_customs_duty(self):
        """Searches like "iphone 17 dubai vs india": one page per product and country, with the whole sum.
        AED 3,799 is cheaper than ₹99,900 on the tag, but over the ₹75,000 allowance the duty makes it dearer."""
        phone = {"id": "test-phone", "name": "Test Phone", "brand": "Acme",
                 "compat": [{"cc": ["ae"], "text": "Same SIM setup as the Indian model."}, {"cc": ["us"], "text": "US only note."}],
                 "variants": [{"label": "256GB", "p": {"in": {"a": 99900}, "ae": {"a": 3799}, "jp": {"a": 600}}}]}
        cheap = {"id": "test-buds", "name": "Test Buds", "brand": "Acme",
                 "variants": [{"label": "Std", "p": {"in": {"a": 27900}, "ae": {"a": 949}}}]}
        read = self.routes([phone, cheap])
        html = read("p/test-phone/dubai/index.html")
        f = u.route_facts(phone, "ae", self.fx())
        self.assertIn(f"<title>Test Phone price in Dubai in Indian rupees: {u.money('in', f['x'])} vs ₹99,900 in India</title>", html)
        self.assertGreater(f["in"], f["x"])                                          # cheaper in the shop...
        self.assertAlmostEqual(f["duty"], (f["x"] - 75000) * 0.385)
        self.assertLess(f["save"], 0)                                                # ...but not after duty
        self.assertIn("Only on the price tag.", html)
        self.assertIn('class="verdict no"', html)
        self.assertIn("Same SIM setup as the Indian model.", html)
        self.assertNotIn("US only note.", html)
        self.assertIn('href="/trip/dubai/"', html)
        self.assertIn("/p/test-phone/japan/", html)                                  # cheaper in Japan, linked
        buds = read("p/test-buds/dubai/index.html")
        self.assertIn("Yes. Buying the Test Buds in Dubai saves about", buds)        # under the allowance: no duty
        self.assertIn('class="verdict yes"', buds)
        self.assertIn("so no duty is due", buds)
        self.assertIn('href="/p/test-phone/dubai/"', read("p/test-phone/index.html"))   # product page links to it
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "p", "test-phone", "france")))  # only the most-searched countries
        for rel in ("p/test-phone/dubai/index.html", "p/test-buds/dubai/index.html"):
            bad = []
            sec.check_html(os.path.join(self.tmp, rel), bad)
            self.assertEqual(bad, [], bad)

    def test_trip_guide_lists_what_is_worth_buying(self):
        """"What to buy in Dubai cheaper than India": savings after duty, biggest first; dearer items left out."""
        def item(pid, inr, aed, **kw):
            return dict({"id": pid, "name": pid.replace("-", " ").title(), "brand": "B",
                         "variants": [{"label": "Std", "p": {"in": {"a": inr}, "ae": {"a": aed}}}]}, **kw)
        products = [item("small-save", 14900, 549), item("big-save", 109900, 3199), item("dearer", 20000, 1500),
                    item("duty-eats", 99900, 3799), item("drone-x", 90000, 1000, importBan=True),
                    item("only-abroad", 0, 500, notInIndia=True)]
        read = self.routes(products)
        html = read("trip/dubai/index.html")
        self.assertIn("<h1>Going to Dubai? What's cheaper than in India</h1>", html)
        worth = html[html.index("Worth buying in Dubai"):html.index("Cheaper on the price tag")]
        self.assertLess(worth.index("Big Save"), worth.index("Small Save"))           # biggest saving first
        for name in ("Dearer", "Duty Eats", "Drone X", "Only Abroad"):
            self.assertNotIn(name, worth)
        self.assertIn('href="/p/duty-eats/dubai/">Duty Eats</a>', html)               # in the "not after duty" list
        self.assertIn("Not sold in India", html)
        self.assertIn("don&#x27;t buy one abroad", html)
        self.assertIn("claim back about 87%", html)                                   # Dubai's VAT refund rule
        self.assertIn('href="/forex.html"', html)
        self.assertIn('href="/trip/usa/"', html)
        index = read("trip/index.html")
        self.assertIn('href="/trip/dubai/">Dubai</a>: 2 products cheaper', index)
        sitemap = read("sitemap.xml")
        for url in ("/trip/", "/trip/dubai/", "/trip/vietnam/", "/p/big-save/dubai/"):
            self.assertIn(f"{u.SITE}{url}</loc>", sitemap)
        for rel in ("trip/index.html", "trip/dubai/index.html", "trip/usa/index.html"):
            bad = []
            sec.check_html(os.path.join(self.tmp, rel), bad)
            self.assertEqual(bad, [], bad)

    def test_cheapest_country_guide_answers_for_every_model_after_duty(self):
        def item(pid, name, prices, **kw):
            return dict({"id": pid, "name": name, "brand": "B", "compat": [{"cc": "*", "text": "Works everywhere."}],
                         "variants": [{"label": lb, "p": {cc: {"a": a} for cc, a in p.items()}} for lb, p in prices]}, **kw)
        products = [
            item("iphone-17", "iPhone 17", [("256GB", {"in": 99900, "jp": 600, "ae": 3799}), ("512GB", {"in": 124900, "ae": 3000})]),
            item("iphone-17e", "iPhone 17e", [("256GB", {"in": 79900, "ae": 1500})]),
            item("galaxy-z-fold8", "Fold", [("256GB", {"in": 204999, "ae": 6000})]),
            item("dyson-v8-cyclone", "Dyson V8", [("Std", {"in": 20000, "ae": 1500})]),
            item("ps5-pro", "PS5 Pro", [("2TB", {"ae": 3000})], notInIndia=True)]
        read = self.routes(products)
        fx = self.fx()
        html = read("cheapest/iphone/index.html")
        best = u.route_facts(products[0], "jp", fx)
        self.assertIn(f"<title>iPhone cheapest in which country? iPhone 17: Japan {u.money('in', best['total'])} vs ₹99,900 in India</title>", html)
        verdict = re.search(r'<p class="verdict yes">(.*?)</p>', html).group(1)
        self.assertIn("Japan (1 of 2 models) and Dubai (1 of 2 models)", verdict)
        self.assertIn(f"The iPhone 17 256GB costs about {u.money('in', best['total'])} in Japan", verdict)     # not an unclear "there"
        self.assertIn('<tr hidden><td><a href="/p/iphone-17/">iPhone 17</a><br><small>512GB</small>', html)        # other sizes behind the button
        self.assertIn("Show 1 more size<", html)
        dubai = u.route_facts(products[0], "ae", fx)
        self.assertGreater(dubai["duty"], 0)
        self.assertIn(f"<td class=\"n\">{u.money('in', dubai['total'])}</td><td class=\"n\">AED 3,799</td><td class=\"n\">{u.money('in', dubai['duty'])}</td>", html)
        self.assertIn(htmlmod.escape(u.route_verdict(products[0], dubai)[1]), html)                             # same answer as the Dubai page
        self.assertNotIn(">iPhone</a>", html)                                                                   # doesn't list itself

        dyson = read("cheapest/dyson/index.html")                                                               # dearer abroad: it says so
        self.assertIn('<p class="verdict no">India.', dyson)
        self.assertIn("<title>Is Dyson cheaper abroad than in India?", dyson)
        self.assertNotIn("Is it worth flying", dyson)
        pro = read("cheapest/ps5/index.html")                                                                   # nothing in India to compare with
        self.assertIn("Not sold in India", pro)
        self.assertNotIn("less than in India", pro)
        self.assertIn('<p class="verdict ">Dubai is the cheapest country to buy a PS5.</p>', pro)

        self.assertIn('href="/cheapest/iphone/"', read("p/iphone-17e/index.html"))
        self.assertIn("India. The Dyson V8 costs about", read("cheapest/index.html"))
        sitemap = read("sitemap.xml")
        for rel in ("cheapest", "cheapest/iphone", "cheapest/dyson", "cheapest/ps5", "cheapest/samsung-galaxy-z-fold"):
            self.assertIn(f"{u.SITE}/{rel}/</loc>", sitemap)
            bad = []
            sec.check_html(os.path.join(self.tmp, rel, "index.html"), bad)
            self.assertEqual(bad, [], bad)

    def test_guides_follow_the_products(self):
        phone = {"id": "iphone-17", "name": 'iPhone <img src=x> "17"', "brand": "B", "compat": [{"cc": "*", "text": "<b>bold</b>"}],
                 "variants": [{"label": "<i>Std</i>", "p": {"in": {"a": 99900}, "ae": {"a": 400}}}]}
        read = self.routes([phone])
        html = read("cheapest/iphone/index.html")
        for raw in ("<img src=x", "<b>bold</b>", "<i>Std</i>"):
            self.assertNotIn(raw, html)
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "cheapest", "dyson")))      # no Dyson, no Dyson guide
        self.routes([dict(phone, id="other-phone")])
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "cheapest", "iphone", "index.html")))

    def test_route_and_trip_pages_escape_names(self):
        nasty = 'Evil </script><img src=x> "Cam" & Co'
        p = {"id": "evil-cam", "name": nasty, "brand": "B<b>", "compat": [{"cc": "*", "text": "<b>bold</b>"}],
             "variants": [{"label": "<i>Std</i>", "p": {"in": {"a": 100000}, "ae": {"a": 400}}}]}
        read = self.routes([p])
        for rel in ("p/evil-cam/dubai/index.html", "trip/dubai/index.html"):
            html = read(rel)
            self.assertNotIn("<img src=x", html, rel)
            self.assertNotIn("<b>bold</b>", html, rel)
            self.assertNotIn("<i>Std</i>", html, rel)
            bad = []
            sec.check_html(os.path.join(self.tmp, rel), bad)
            self.assertEqual(bad, [], bad)

    def test_route_page_goes_when_the_price_does(self):
        p = {"id": "test-phone", "name": "Test Phone", "brand": "B",
             "variants": [{"label": "Std", "p": {"in": {"a": 50000}, "ae": {"a": 1500}, "us": {"a": 500}}}]}
        self.routes([p])
        self.assertTrue(os.path.isfile(os.path.join(self.tmp, "p", "test-phone", "usa", "index.html")))
        del p["variants"][0]["p"]["us"]
        read = self.routes([p])
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "p", "test-phone", "usa")))
        self.assertNotIn("/p/test-phone/usa/", read("sitemap.xml"))
        self.assertTrue(os.path.isfile(os.path.join(self.tmp, "p", "test-phone", "dubai", "index.html")))

    def test_product_page_answers_buy_now_or_wait(self):
        p = {"id": "test-phone", "name": "Test Phone", "brand": "Acme",
             "variants": [{"label": "256GB", "p": {"in": {"a": 99900}, "ae": {"a": 3799}},
                           "w": {"lv": "wait", "f": [{"k": "flat", "since": "2026-11-26"},
                                                     {"k": "soon", "brand": "Acme", "line": "Test phones", "months": [1, 2], "n": 1, "when": "2027-01"}]}}]}
        path, html = self.page(p)
        self.assertIn("<h2>Should I buy the Test Phone now or wait?</h2>", html)
        self.assertIn("<strong>Consider waiting.</strong> The India price hasn&#x27;t changed since 26 Nov 2026", html)
        lds = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)]
        faq = next(x for x in lds if x["@type"] == "FAQPage")
        q = next(x for x in faq["mainEntity"] if x["name"] == "Should I buy the Test Phone now or wait?")
        self.assertTrue(q["acceptedAnswer"]["text"].startswith("Consider waiting. The India price hasn't changed"))
        self.assertEqual(html.count("Should I buy the Test Phone now or wait?</h"), 1)      # its own section, not repeated
        bad = []
        sec.check_html(path, bad)
        self.assertEqual(bad, [], bad)

    def test_gold_page_answers_dubai_and_ibja_searches(self):
        """Search Console (Dec 2026): gold searches are "dubai gold rate today", "IBJA gold rate", 22K and 10 g."""
        gold = {"local": {"in": {"k24": 12724.0, "k22": 11655.0, "cur": "INR"}, "ae": {"k24": 449.75, "k22": 416.25, "cur": "AED"},
                          "us": {"k24": 140.0, "cur": "USD"}}}
        with mock.patch.object(u, "ROOT", self.tmp):
            u.write_gold_page(gold, self.fx(), "2026-12-14T05:00:00+00:00")
        path = os.path.join(self.tmp, "p", "gold", "index.html")
        html = read_text(path)
        title = re.search(r"<title>(.*?)</title>", html).group(1)
        self.assertTrue(title.startswith("Gold rate today in Dubai vs India: 24K &amp; 22K per gram, 10 g, IBJA rate"), title)
        self.assertIn("<h2>Dubai gold rate today</h2>", html)
        self.assertIn("<h2>IBJA gold rate today (India)</h2>", html)
        self.assertIn("AED 416.25", html)                                   # 22K
        self.assertIn("₹1,27,240", html)                                    # 10 g of 24K at the IBJA rate
        self.assertIn("Rates in 3 countries", html)
        ld = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)]
        self.assertEqual(ld[0]["@type"], "FAQPage")
        for q in ld[0]["mainEntity"]:
            self.assertIn(q["name"], html)
        bad = []
        sec.check_html(path, bad)
        self.assertEqual(bad, [], bad)

    def test_ld_json_cannot_close_its_script_tag(self):
        out = u.ld_json({"name": "</script><b>&"})
        self.assertNotIn("<", out)
        self.assertNotIn(">", out)
        self.assertEqual(json.loads(out)["name"], "</script><b>&")


class CatalogValidation(unittest.TestCase):
    def good(self):
        return {"products": [{"id": "good-1", "name": "Good", "brand": "B", "image": "https://img.example.com/a.png",
                              "variants": [{"label": "256GB", "in": {"url": "https://example.com/p"}}]}]}

    def test_good_catalog_passes(self):
        self.assertEqual(sec.validate_catalog(self.good()), [])

    def test_real_catalog_passes(self):
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            self.assertEqual(sec.validate_catalog(json.load(f)), [])

    def test_bad_values_fail(self):
        for path, value in [(("id",), "../etc"), (("id",), "Has Caps"), (("image",), "javascript:alert(1)"),
                            (("image",), "http://insecure.example.com/a.png"), (("name",), "<img src=x onerror=alert(1)>")]:
            c = self.good()
            c["products"][0][path[0]] = value
            self.assertTrue(sec.validate_catalog(c), f"{path}={value!r} should fail")

    def test_duplicate_ids_fail(self):
        c = self.good()
        c["products"].append(dict(c["products"][0]))
        self.assertTrue(any("duplicated" in x for x in sec.validate_catalog(c)))


class SitemapDates(unittest.TestCase):
    """lastmod moves only when a page really changes; one date for every page, every day, teaches Google to ignore it."""
    fx = {"INR": 90.0, "USD": 1.0, "AED": 3.67}

    def product(self, usa=799):
        return {"id": "phone-x", "name": "Phone X", "brand": "Acme", "category": "phone", "gst": 18,
                "variants": [{"label": "128GB", "p": {"in": {"a": 80000}, "us": {"a": usa}, "ae": {"a": 2999}}}]}

    def write(self, products, day, fx=None):
        u.write_pages(products, fx or self.fx, f"{day}T10:00:00+00:00", {})
        with open(os.path.join(self.tmp, "sitemap.xml"), encoding="utf-8") as f:
            return dict(re.findall(r"<loc>https://pricebridge\.co\.in(/[^<]*)</loc><lastmod>([^<]*)</lastmod>", f.read()))

    def test_dates_move_only_with_real_changes(self):
        with tempfile.TemporaryDirectory() as self.tmp, mock.patch.object(u, "ROOT", self.tmp):
            first = self.write([self.product()], "2026-12-01")
            self.assertEqual(set(first.values()), {"2026-12-01"})
            # only the exchange rate moved: nothing but the daily gold and silver pages counts as changed
            second = self.write([self.product()], "2026-12-02", {**self.fx, "INR": 91.0})
            self.assertEqual({k for k, d in second.items() if d == "2026-12-02"}, {"/p/gold/", "/p/silver/"})
            # a new US price: the product (every language), its US page and the US guide, but not its Dubai page
            third = self.write([self.product(usa=749)], "2026-12-03")
            for path in ("/", "/p/phone-x/", "/hi/p/phone-x/", "/te/p/phone-x/", "/p/phone-x/usa/", "/trip/usa/"):
                self.assertEqual(third[path], "2026-12-03", path)
            for path in ("/p/phone-x/dubai/", "/trip/dubai/", "/forex.html", "/privacy.html"):
                self.assertEqual(third[path], "2026-12-01", path)
            # an edited page
            with open(os.path.join(self.tmp, "privacy.html"), "w", encoding="utf-8") as f:
                f.write("new wording")
            self.assertEqual(self.write([self.product(usa=749)], "2026-12-04")["/privacy.html"], "2026-12-04")

    def test_product_pages_link_to_the_checkers_and_trip_guides(self):
        with tempfile.TemporaryDirectory() as self.tmp, mock.patch.object(u, "ROOT", self.tmp):
            self.write([self.product()], "2026-12-01")
            for path, trip in (("p/phone-x", ["/trip/dubai/"]), ("p/phone-x/usa", [])):
                with open(os.path.join(self.tmp, path, "index.html"), encoding="utf-8") as f:
                    text = f.read().split("Before you buy abroad:")[1]
                for href in ("/customs.html", "/forex.html", "/check.html", *trip):
                    self.assertIn(f'href="{href}"', text.split("</p>")[0], path)


if __name__ == "__main__":
    unittest.main()
