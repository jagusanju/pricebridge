"""Integrity tests for the data the live site loads: prices.js, history.json, catalog.json,
data.js, the product pages and the sitemap. These run before every deploy, including each
automatic price update, so a bad scrape or a broken edit can't take the site down.

    python3 -m unittest discover -s tests -p 'test_*.py'
"""
import json
import math
import os
import re
import shutil
import statistics
import subprocess
import sys
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()
sys.path.insert(0, os.path.join(ROOT, "scripts"))

import update_prices as u  # noqa: E402
import build_site as b  # noqa: E402

MIN_PRODUCTS = 50


def load_js_global(filename, name):
    """Read `window.NAME = {...}` from a site script with Node (exactly how a browser would)."""
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node is not installed")
    code = f"global.window={{}};require({json.dumps(os.path.join(ROOT, filename))});process.stdout.write(JSON.stringify(window.{name}))"
    return json.loads(subprocess.run([node, "-e", code], capture_output=True, text=True, check=True).stdout)


class PricesData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.P = load_js_global("prices.js", "PRICES")
        cls.D = load_js_global("data.js", "PRICE_DATA")
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            cls.catalog = json.load(f)

    def test_has_products(self):
        self.assertGreaterEqual(len(self.P["products"]), MIN_PRODUCTS)

    def test_generated_at_is_a_real_time(self):
        # Freshness itself is watched by the daily health check; it must not block deploying a fix.
        t = datetime.fromisoformat(self.P["generatedAt"])
        self.assertLess(t, datetime.now(timezone.utc) + timedelta(hours=1))
        self.assertGreater(t, datetime(2025, 1, 1, tzinfo=timezone.utc))

    def test_exchange_rates_cover_every_currency(self):
        fx = self.P["fx"]
        for c in self.D["countries"]:
            self.assertIn(c["cur"], fx, f"no exchange rate for {c['cur']}")
            self.assertTrue(math.isfinite(fx[c["cur"]]) and fx[c["cur"]] > 0)
        self.assertGreater(fx["INR"], 40)
        self.assertLess(fx["INR"], 200)

    def test_every_price_is_a_positive_number_with_a_https_source(self):
        for p in self.P["products"]:
            self.assertTrue(p["variants"], f"{p['id']} has no variants")
            for v in p["variants"]:
                for cc, e in v["p"].items():
                    self.assertIn(cc, u.COUNTRIES, f"{p['id']}: unknown country {cc}")
                    self.assertTrue(isinstance(e["a"], (int, float)) and math.isfinite(e["a"]) and e["a"] > 0,
                                    f"{p['id']} {v['label']} [{cc}] bad price {e.get('a')!r}")
                    if e.get("s"):
                        self.assertTrue(e["s"].startswith("https://"), f"{p['id']} [{cc}] source not https")

    def test_india_price_present_unless_not_sold_in_india(self):
        for p in self.P["products"]:
            if p.get("notInIndia"):
                continue
            for v in p["variants"]:
                self.assertIn("in", v["p"], f"{p['id']} {v['label']} has no India price")
                self.assertGreaterEqual(len(v["p"]), 2, f"{p['id']} {v['label']} has nothing to compare with")

    def test_not_sold_in_india_products_compare_at_least_two_other_countries(self):
        """The 'Not sold in India' tab ranks countries against each other: no India store, and 2+ countries."""
        for p in self.catalog["products"]:
            if not p.get("notInIndia") or p.get("source"):   # Apple/Samsung sources pick their countries themselves
                continue
            for v in p["variants"]:
                stores = [cc for cc in v if cc != "label"]
                self.assertNotIn("in", stores, f"{p['id']} {v['label']}: has an India store but is marked not sold in India")
                self.assertGreaterEqual(len(stores), 2, f"{p['id']} {v['label']}: needs 2+ countries to compare")

    def test_prices_are_plausible_across_countries(self):
        """Catches parsing slips like a price 100x off (wrong decimal or thousands separator)."""
        fx = self.P["fx"]
        bad = []
        for p in self.P["products"]:
            for v in p["variants"]:
                usd = {cc: e["a"] / fx[u.CURRENCY[cc]] for cc, e in v["p"].items()}
                if len(usd) < 3:
                    continue
                mid = statistics.median(usd.values())
                for cc, x in usd.items():
                    if not mid / 4 <= x <= mid * 4:
                        bad.append(f"{p['id']} {v['label']} [{cc}] ≈ ${x:,.0f} vs typical ${mid:,.0f}")
        self.assertEqual(bad, [], "implausible prices:\n" + "\n".join(bad))

    def test_products_match_catalog(self):
        cat_ids = {p["id"] for p in self.catalog["products"]}
        ids = [p["id"] for p in self.P["products"]]
        self.assertEqual(len(ids), len(set(ids)), "duplicate product ids in prices.js")
        self.assertTrue(set(ids) <= cat_ids, f"in prices.js but not catalog.json: {set(ids) - cat_ids}")

    def test_hand_entered_products_have_a_photo(self):
        """Products priced only by hand get no photo from a store page, so catalog.json must give one."""
        for p in self.catalog["products"]:
            if p.get("basis") != "store" or p.get("image"):
                continue
            specs = [s for v in p["variants"] for k, s in v.items() if k != "label" and isinstance(s, dict)]
            if specs and all("manual" in s and not s.get("url") for s in specs):
                self.fail(f"{p['id']} is priced by hand only and has no image in catalog.json")

    def test_searched_comparisons_are_covered(self):
        """Search Console (Dec 2026) showed searches the catalog couldn't answer: "is dyson cheaper in dubai than
        india" (Dyson had no UAE price) and "mac mini m6 price in dubai" (the Macs didn't name their chips)."""
        by_id = {p["id"]: p for p in self.catalog["products"]}
        for pid in ("dyson-airwrap-co-anda2x", "dyson-supersonic-nural"):
            for v in by_id[pid]["variants"]:
                self.assertIn("ae", v, pid)
                self.assertIn("in", v, pid)
        for pid in ("mac-mini", "macbook-pro"):
            p = by_id[pid]
            chips = {re.search(r"M\d+(?: Pro| Max)?", v["label"]).group(0) for v in p["variants"]}
            for chip in chips:   # every chip on sale is in the name that becomes the page title
                self.assertIn(chip, p["name"], pid)

    def test_the_standard_ps5_is_covered(self):
        """Search Console (Dec 2026): "ps5 price in singapore in indian rupees" and "ps5 cheapest price in which country"
        landed on the PS5 Pro's page, because the standard console wasn't listed."""
        by_id = {p["id"]: p for p in self.catalog["products"]}
        for v in by_id["ps5"]["variants"]:                       # disc and digital, never one's price on the other
            kind = re.search(r"disc|digital", v["label"]).group(0)
            self.assertLessEqual({"in", "us", "uk", "sg", "th", "my", "jp"}, set(v), v["label"])
            self.assertEqual(v["sg"]["variant"], f"{kind} edition")
            for cc in ("us", "uk", "fr", "de", "it", "es"):
                self.assertEqual("digital" in (v[cc].get("url") or v[cc]["page"]), kind == "digital", cc)
            self.assertIn(kind, v["in"]["page"])
        self.assertEqual([v["label"].split()[1] for v in by_id["ps5"]["variants"]], ["(disc)", "(digital)"])

    def test_dyson_products_warn_about_120_volt_countries(self):
        """Dyson sells 120 V models in the US and Canada, so any price there needs a voltage note."""
        dysons = [p for p in self.catalog["products"] if p["brand"] == "Dyson"]
        self.assertIn("dyson-v8-cyclone", [p["id"] for p in dysons])
        for p in dysons:
            for cc in {"us", "ca"} & {k for v in p["variants"] for k in v}:
                notes = [c for c in p["compat"] if c["cc"] == cc and "120 V" in c["text"]]
                self.assertTrue(notes and notes[0]["level"] != "ok", f"{p['id']} [{cc}] has no 120 V note")

    def test_every_catalog_category_is_on_the_site(self):
        cats = {k for c in self.D["categories"] for k in c.get("cats", [])}
        for p in self.catalog["products"]:
            self.assertIn(p["category"], cats, f"{p['id']}: category {p['category']!r} has no chip in data.js")

    def test_categories_exist(self):
        cats = {k for c in self.D["categories"] for k in c.get("cats", [])}
        for p in self.P["products"]:
            self.assertIn(p["category"], cats, f"{p['id']} has unknown category {p['category']}")

    def test_bank_offers_and_price_drops_are_sane(self):
        for p in self.P["products"]:
            cb = p.get("cb")
            if cb:
                inr = p["variants"][0]["p"]["in"]["a"]
                self.assertTrue(0 < cb["a"] < inr / 2, f"{p['id']} cashback {cb['a']} looks wrong")
                self.assertTrue(cb["banks"] and all(isinstance(b, str) and "<" not in b for b in cb["banks"]), p["id"])
                self.assertTrue(cb["s"].startswith("https://"), p["id"])
            for v in p["variants"]:
                for cc, e in v["p"].items():
                    lo = e.get("lo")
                    if lo:
                        self.assertTrue(lo["was"] > e["a"] and 0 < lo["d"] <= 31, f"{p['id']} {v['label']} {cc}: {lo}")

    def test_gold_and_silver(self):
        g, s = self.P["gold"]["local"], self.P["silver"]["local"]
        self.assertGreater(g["in"]["k24"], g["in"]["k22"] > 0)
        self.assertGreater(s["in"]["g999"], 0)
        for c in self.D["countries"]:
            self.assertIn(c["code"], g, f"no gold rate for {c['code']}")
            self.assertIn(c["code"], s, f"no silver rate for {c['code']}")
        # 24K gold per gram in India, in dollars, should be near the world price
        usd_g = g["in"]["k24"] / self.P["fx"]["INR"]
        self.assertTrue(50 < usd_g < 1000, f"India gold rate looks wrong: ${usd_g:.0f}/g")


class SiteConfig(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.D = load_js_global("data.js", "PRICE_DATA")

    def test_updater_and_site_agree_on_countries(self):
        site = {c["code"] for c in self.D["countries"] if not c.get("goldOnly")}
        self.assertEqual(site, set(u.COUNTRIES) - {"in"})
        for c in self.D["countries"]:
            if c["code"] in u.CURRENCY:
                self.assertEqual(c["cur"], u.CURRENCY[c["code"]], c["code"])

    def test_price_bot_does_not_refetch_on_a_rejected_push(self):
        """A full update takes ~20 min; re-running it after every rejected push used to hit the 45-min limit."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        self.assertEqual(wf.count("python3 scripts/update_prices.py"), 1)
        self.assertIn("git rebase origin/main", wf)
        loop = wf[wf.index("for attempt"):]
        self.assertNotIn("update_prices.py", loop)
        self.assertIn("security_check.py", loop)       # the combined result is checked again before pushing
        self.assertIn("unittest", loop)

    def test_price_bot_warns_instead_of_failing_when_main_has_newer_price_files(self):
        """A commit that refreshes the price files while the bot runs is expected: the bot keeps them and
        reports a warning, not a failed job. Running out of push retries is still a failure."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        loop = wf[wf.index("for attempt"):]
        conflict = loop[loop.index("git rebase --abort"):loop.index("\n            fi\n")]
        self.assertIn("::warning", conflict)
        self.assertIn("exit 0", conflict)
        self.assertNotIn("exit 1", conflict)
        self.assertTrue(loop[loop.index("done"):].strip().startswith("done\n          exit 1"))

    def test_price_bot_starts_from_the_newest_main(self):
        """A queued run (manual, retry, or waiting behind a scheduled one) must check out main as it is when the job
        starts. Checking out the commit from when it was queued made it rebuild on old price files, so its push hit
        conflicts and nothing was published (10 Dec 2026)."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        checkout = wf[wf.index("actions/checkout@"):wf.index("actions/setup-python@")]
        self.assertRegex(checkout, r"\n\s+with:\n(?:\s+#[^\n]*\n)*\s+ref: main\n")

    def test_price_bot_schedule_makes_up_for_dropped_runs(self):
        """GitHub dropped about half the "0 */6" runs (gaps up to 28 h, Nov-Dec 2026). The bot is now scheduled every
        2 hours, off the hour, and each scheduled run fetches prices only when those on main are 5+ hours old, so
        stores still see one visit about every 6 hours. Manual runs and retries always update."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        crons = re.findall(r'cron:\s*"([^"]+)"', wf)
        self.assertEqual(crons, ["37 */2 * * *"])
        self.assertNotEqual(crons[0].split()[0], "0")                            # busiest minute on GitHub
        gate = wf[wf.index("id: fresh"):wf.index("actions/setup-python@")]
        self.assertIn('"$GITHUB_EVENT_NAME" = "schedule"', gate)
        self.assertIn("python3 scripts/price_freshness.py", gate)
        self.assertIn('echo "due=true" >> "$GITHUB_OUTPUT"', gate)                # manual runs and retries
        steps = wf[wf.index("actions/setup-python@"):]
        self.assertEqual(steps.count("if: steps.fresh.outputs.due == 'true'"), 2)  # python setup + the update itself

    def test_price_freshness_gate(self):
        import price_freshness as f
        now = datetime(2026, 12, 11, 12, 0, tzinfo=timezone.utc)
        tmp = os.path.join(ROOT, "tests", "_fresh_tmp.js")
        try:
            for made, due in [("2026-12-11T09:00:00+00:00", False),    # 3 h old: a run 2 or 4 h after the last one
                              ("2026-12-11T07:00:00+00:00", True),     # 5 h
                              ("2026-12-10T12:00:00+00:00", True),     # a day: dropped runs
                              ("2026-12-11T13:00:00+00:00", True),     # from the future: don't trust it
                              ("2026-12-11T09:00:00", True)]:          # no time zone: can't tell
                with open(tmp, "w", encoding="utf-8") as fh:
                    fh.write('window.PRICES = {"generatedAt": "%s", "products": []};\n' % made)
                self.assertEqual(f.is_due(f.hours_since_update(tmp, now)), due, made)
            with open(tmp, "w", encoding="utf-8") as fh:
                fh.write("broken")
            self.assertTrue(f.is_due(f.hours_since_update(tmp, now)))            # unreadable prices never stop updates
            self.assertTrue(f.is_due(f.hours_since_update(tmp + ".missing", now)))
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)
        self.assertIsNotNone(f.hours_since_update())                             # the real prices.js parses

    def test_backup_keeps_prices_fresh_when_github_drops_scheduled_runs(self):
        """GitHub ran 5 of about 48 scheduled price runs from 11 to 15 Dec 2026 and prices went 17 hours old.
        keep-prices-fresh.yml doesn't rely on the schedule: each run sleeps until the prices are due, starts an
        update only if they still are and none is running, then starts the next run of itself. One chain only,
        never more often than every 2 hours, and it can only start workflows."""
        import price_freshness as f
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "keep-prices-fresh.yml"))
        self.assertIn("workflow_dispatch", wf)
        self.assertIn("python3 scripts/price_freshness.py --wait", wf)
        start = wf[wf.index('Start "Update prices"'):wf.index("Start the next check")]
        self.assertIn("git checkout FETCH_HEAD -- prices.js", start)             # re-check the newest prices after sleeping
        self.assertIn('"$active" = "0"', start)                                   # not while an update is running
        self.assertEqual(start.count("gh workflow run update-prices.yml --ref main"), 1)
        nxt = wf[wf.index("Start the next check"):]
        self.assertIn("if: always()", nxt)                                        # the chain survives a failed step
        self.assertIn("gh workflow run keep-prices-fresh.yml --ref main", nxt)
        self.assertRegex(wf, r"concurrency:\n\s+group: keep-prices-fresh\n\s+cancel-in-progress: false")
        perms = wf[wf.index("permissions:"):wf.index("\n\n", wf.index("permissions:"))]
        self.assertEqual(re.findall(r"^\s+(\w[\w-]*):", perms, re.M), ["actions", "contents"])
        self.assertIn("contents: read", perms)
        self.assertIn("persist-credentials: false", wf)
        self.assertNotIn("${{ steps.", wf[wf.index("run: sleep"):])               # outputs reach run: via env only
        minutes = int(re.search(r"timeout-minutes: (\d+)", wf).group(1))
        self.assertLess(f.MAX_WAIT_HOURS * 60, minutes)
        self.assertLessEqual(minutes, 360)                                        # GitHub's job limit
        H = 3600
        self.assertEqual(f.wait_seconds(None), f.MIN_WAIT_HOURS * H)            # unreadable or old: soon, but never in a loop
        self.assertEqual(f.wait_seconds(30), f.MIN_WAIT_HOURS * H)
        self.assertEqual(f.wait_seconds(0.5), int(4.75 * H))                      # just updated: wait until a bit past 5 h old
        # Waking exactly when due found the prices 1 s short of 5 h and skipped the update (16 Dec 2026):
        # after the wait, the prices must count as due even if the run started a few minutes early.
        for age in (0.1, 1, 2.1, 2.9, 3.5):
            self.assertTrue(f.is_due(age + f.wait_seconds(age) / H - 0.1), age)
        self.assertEqual(f.wait_seconds(4), f.MIN_WAIT_HOURS * H)
        self.assertEqual(f.wait_seconds(-1), f.MIN_WAIT_HOURS * H)                # from the future
        self.assertLessEqual(f.MAX_WAIT_HOURS, f.MIN_HOURS)
        self.assertGreaterEqual(f.MIN_WAIT_HOURS, 2)

    def test_bot_started_price_updates_are_deployed(self):
        """Runs started with the workflow token (the backup chain, the retry) send no workflow_run event, and the
        bot's push sends no push event, so "Test and deploy" never ran for them and the live site kept 9-hour-old
        prices while main had new ones (16 Dec 2026). The bot starts the deploy itself for those runs."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        dep = read_text(os.path.join(ROOT, ".github", "workflows", "deploy.yml"))
        self.assertIn("workflow_dispatch", dep)
        publish = wf[wf.index("id: publish"):wf.index("\n  deploy:")]
        self.assertIn('git push && { echo "pushed=true" >> "$GITHUB_OUTPUT"; exit 0; }', publish)
        self.assertIn("pushed: ${{ steps.publish.outputs.pushed }}", wf)
        job = wf[wf.index("\n  deploy:"):]
        self.assertIn("needs: update", job)
        self.assertIn("needs.update.outputs.pushed == 'true'", job)
        self.assertIn("github.triggering_actor == 'github-actions[bot]'", job)   # others already get workflow_run
        self.assertEqual(job.count("gh workflow run deploy.yml --ref main"), 1)
        self.assertEqual(wf.count("gh workflow run"), 1)
        perms = job[job.index("permissions:"):job.index("steps:")]
        self.assertEqual(re.findall(r"^\s+(\w[\w-]*):", perms, re.M), ["actions"])
        self.assertNotIn("checkout", job)                                        # runs no code from the repo
        top = wf[wf.index("\npermissions:"):wf.index("\nconcurrency")]
        self.assertIn("contents: read", top)                                     # write only in the update job

    def test_a_failed_scheduled_price_update_is_retried_once(self):
        """A scheduled run that fails is started once more; the retry is a manual run, so it is never retried
        itself (no loops), and the retry workflow can only start workflows."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "retry-prices.yml"))
        bot = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        self.assertIn("name: Update prices", bot)
        self.assertIn("workflow_dispatch", bot)                                  # the retry starts it this way
        self.assertIn('workflows: ["Update prices"]', wf)
        self.assertIn("workflow_run.conclusion == 'failure'", wf)
        self.assertIn("workflow_run.event == 'schedule'", wf)                    # only scheduled runs: no retry loop
        self.assertIn("gh workflow run update-prices.yml --ref main", wf)        # the latest code, not the failed commit
        self.assertEqual(wf.count("gh workflow run"), 1)
        perms = wf[wf.index("permissions:"):wf.index("\n\n", wf.index("permissions:"))]
        self.assertEqual(re.findall(r"^\s+(\w[\w-]*):", perms, re.M), ["actions"])
        self.assertIn("actions: write", perms)
        self.assertNotIn("checkout", wf)                                         # runs no code from the repo

    def test_product_pages_use_the_same_landed_cost_as_the_site(self):
        """update_prices.py works out "cheapest abroad" for /p/<id>/ pages with its own copy of the tax
        rules; it must match data.js and the site's defaults, or the two would name different countries."""
        for c in self.D["countries"]:
            if c.get("goldOnly"):
                continue
            included, vat, refund, sales = u.TAX_RULES[c["code"]]
            self.assertEqual(included, c["taxIncluded"], c["code"])
            self.assertEqual(vat, c.get("vat", 0), c["code"])
            want = (c["refund"]["share"], c["refund"]["fee"], c["refund"]["min"]) if c.get("refund") else None
            self.assertEqual(refund, want, c["code"])
            if not c["taxIncluded"]:
                self.assertEqual(sales, "province" if c.get("salesTax") == "province" else "state", c["code"])
        app = read_text(os.path.join(ROOT, "app.js"))
        state = re.search(r'stateCode: store\.get\("state", "(\w+)"\)', app).group(1)
        prov = re.search(r'provCode: store\.get\("prov", "(\w+)"\)', app).group(1)
        self.assertEqual(u.DEFAULT_SALES_TAX["state"], next(x["rate"] for x in self.D["usStates"] if x["code"] == state))
        self.assertEqual(u.DEFAULT_SALES_TAX["province"], next(x["rate"] for x in self.D["caProvinces"] if x["code"] == prov))
        self.assertEqual(u.DEFAULT_CARD_FEE, self.D["paymentMethods"][0]["fee"])   # a new visitor's default
        self.assertEqual(u.CUSTOMS_ALLOWANCE_INR, self.D["customs"]["allowanceInr"])  # product page FAQ = the site's rules
        self.assertEqual(u.CUSTOMS_DUTY, self.D["customs"]["dutyRate"])
        self.assertEqual(u.GOLD_JEWEL_FREE_G, self.D["gold"]["jewelFreeGrams"])     # gold page FAQ = the calculator's rules
        self.assertEqual(u.GOLD_ELIGIBLE_RATE, self.D["gold"]["eligibleRate"])
        self.assertEqual(u.GOLD_OTHER_RATE, self.D["gold"]["otherRate"])

    def test_one_gold_page_in_search(self):
        """gold.html (the calculator) and /p/gold/ competed for the same searches, both ranking poorly (Dec 2026).
        /p/gold/ is the one in search: gold.html points its canonical there and the sitemap lists only it."""
        gold = read_text(os.path.join(ROOT, "gold.html"))
        self.assertIn('<link rel="canonical" href="https://pricebridge.co.in/p/gold/" />', gold)
        updater = read_text(os.path.join(ROOT, "scripts", "update_prices.py"))
        urls = updater[updater.index("    urls = [SITE"):].split("\n", 1)[0]
        self.assertIn('"/p/gold/"', urls)
        self.assertNotIn("gold.html", urls)

    def test_landed_cost_example(self):
        fx = {"INR": 90.0, "AED": 3.6725, "USD": 1.0}
        # Dubai: AED 4,000 incl. 5% VAT, 87% of the VAT back minus AED 3.60, then a 4.13% card fee
        vat = 4000 * 5 / 105
        want = (4000 - (vat * 0.87 - 3.6)) / 3.6725 * 90 * 1.0413
        self.assertAlmostEqual(u.landed_inr("ae", 4000, fx), want, places=6)
        # US: $1,000 plus California sales tax, no refund
        self.assertAlmostEqual(u.landed_inr("us", 1000, fx), 1000 * 1.0885 * 90 * 1.0413, places=6)

    def test_payment_methods(self):
        pm = self.D["paymentMethods"]
        self.assertEqual(len({m["id"] for m in pm}), len(pm))
        self.assertEqual(pm[-1]["id"], "custom")
        for m in pm:
            self.assertTrue(m["label"] and m["hint"], m["id"])
            if m["id"] != "custom":
                self.assertTrue(0 <= m["fee"] <= 10, f"{m['id']} fee {m['fee']}")

    def test_every_hindi_phrase_has_matching_placeholders(self):
        """A Hindi phrase must use exactly the {placeholders} of its English key, or values would go missing."""
        import re
        src = read_text(os.path.join(ROOT, "i18n.js"))
        pairs = re.findall(r'^\s*"((?:[^"\\]|\\.)*)":\s*\n?\s*"((?:[^"\\]|\\.)*)"', src, re.M)
        pairs += re.findall(r'"((?:[^"\\]|\\.)*)":\s*"((?:[^"\\]|\\.)*)"', src)
        self.assertGreater(len(pairs), 150)
        for en, hi in pairs:
            self.assertEqual(sorted(re.findall(r"\{\w+\}", en)), sorted(re.findall(r"\{\w+\}", hi)), en)
            self.assertNotRegex(hi, r"[<>]", en)

    def test_app_phrases_are_translated(self):
        """Every phrase app.js and viewer.js pass to tr(), and every country/category/payment label, has a Hindi and a Telugu translation."""
        import re
        app = read_text(os.path.join(ROOT, "app.js")) + read_text(os.path.join(ROOT, "viewer.js"))
        keys = set(re.findall(r'tr\(\s*"((?:[^"\\]|\\.)*)"', app)) | {"Previous photo", "Next photo"}
        for m in re.finditer(r'tr\([^()]*?\?\s*"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"', app):
            keys |= {m.group(1), m.group(2)}
        keys |= {c[k] for c in self.D["countries"] for k in ("name", "short") if c.get(k)}
        keys |= {c["label"] for c in self.D["categories"]} | {m["label"] for m in self.D["paymentMethods"]}
        out = subprocess.run(["node", "-e", """
            global.window = {}; global.localStorage = { getItem: () => null, setItem() {} };
            global.navigator = { language: "en" }; global.document = { documentElement: {}, querySelectorAll: () => [] };
            require(process.argv[1]);
            const L = window.PB_I18N, keys = JSON.parse(process.argv[2]), missing = {};
            for (const lang of ["hi", "te"]) { L.set(lang); missing[lang] = keys.filter((k) => L.tr(k) === k && /[A-Za-z]/.test(k) && !/^(MRP|US|UK|NZ|Email)$/.test(k)); }
            console.log(JSON.stringify(missing));""", os.path.join(ROOT, "i18n.js"), json.dumps(sorted(keys))],
            capture_output=True, text=True, check=True).stdout
        self.assertEqual(json.loads(out), {"hi": [], "te": []})

    def test_country_fields(self):
        regions = {"me", "asia", "europe", "americas", "oceania"}
        for c in self.D["countries"]:
            for k in ("code", "name", "short", "flag", "cur", "sym", "region"):
                self.assertTrue(c.get(k), f"{c.get('code')} is missing {k}")
            self.assertIn(c["region"], regions)
            self.assertIn(c["cur"], self.D["fallbackFx"], f"no fallback rate for {c['cur']}")
            r = c.get("refund")
            if r:
                self.assertTrue(0 < r["share"] <= 1, f"{c['code']} refund share")


class CelebrityLooks(unittest.TestCase):
    """celebrities.js: every look cites an https source and links only to real catalog products."""
    @classmethod
    def setUpClass(cls):
        cls.src = read_text(os.path.join(ROOT, "celebrities.js"))
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            cls.ids = {p["id"] for p in json.load(f)["products"]}

    def test_sources_are_https_and_dated(self):
        sources = re.findall(r'\{ pub: [^}]*?date: "([^"]+)", url: "([^"]+)" \}', self.src)
        self.assertGreaterEqual(len(sources), 5)
        for date, url in sources:
            self.assertTrue(url.startswith("https://"), url)
            self.assertRegex(date, r"^20\d\d-\d\d-\d\d$")

    def test_compare_and_similar_point_at_catalog_products(self):
        refs = re.findall(r'(?:compare|similar): "([^"]+)"', self.src)
        self.assertTrue(refs)
        for r in refs:
            self.assertIn(r, self.ids, f"celebrities.js links to unknown product {r}")

    def test_look_photos_are_https(self):
        imgs = re.findall(r'img: "([^"]+)"', self.src)
        self.assertGreaterEqual(len(imgs), 5)
        for u in imgs:
            self.assertTrue(u.startswith("https://"), u)
            self.assertNotRegex(u, r"[\s<>\"']")

    def test_every_look_has_a_source(self):
        looks = re.findall(r'^\s*\{ who: .*$', self.src, re.M)
        self.assertGreaterEqual(len(looks), 15)
        for line in looks:
            self.assertRegex(line, r"src: S\.\w+", line[:60])


class JsonFiles(unittest.TestCase):
    def test_history_is_valid(self):
        with open(os.path.join(ROOT, "history.json"), encoding="utf-8") as f:
            h = json.load(f)
        self.assertTrue(h)
        for key, rows in list(h.items())[:200]:
            self.assertEqual(len(key.split("|")), 3, key)
            for d, val in rows:
                datetime.strptime(d, "%Y-%m-%d")
                self.assertTrue(val > 0)

    def test_catalog_is_valid(self):
        with open(os.path.join(ROOT, "catalog.json"), encoding="utf-8") as f:
            c = json.load(f)
        for p in c["products"]:
            for k in ("id", "name", "brand", "category", "variants"):
                self.assertIn(k, p, f"{p.get('id')} missing {k}")


class ProductPagesAndSitemap(unittest.TestCase):
    def test_every_product_has_a_page_in_the_sitemap(self):
        P = load_js_global("prices.js", "PRICES")
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        for p in P["products"]:
            page = os.path.join(ROOT, "p", p["id"], "index.html")
            self.assertTrue(os.path.isfile(page), f"missing {page}")
            self.assertIn(f"{u.SITE}/p/{p['id']}/", sitemap)
        for extra in ("gold", "silver"):
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "p", extra, "index.html")))

    def test_about_contact_privacy_and_money_pages_are_linked_everywhere(self):
        """Ad networks and shoppers both look for these; every page's footer must lead to them."""
        import glob
        pages = ("about.html", "contact.html", "privacy.html", "disclosure.html")
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        for page in pages:
            self.assertIn(page, b.PUBLIC_FILES)
            self.assertIn(f"{u.SITE}/{page}</loc>", sitemap)
        every = [f for f in glob.glob(os.path.join(ROOT, "*.html")) if not os.path.basename(f).startswith("google")]
        for d in b.PUBLIC_DIRS:
            every += glob.glob(os.path.join(ROOT, d, "**", "index.html"), recursive=True)
        self.assertGreater(len(every), 500)
        for f in every:
            html = read_text(f)
            if 'class="footer"' not in html and "http-equiv=\"refresh\"" in html:
                continue
            footer = html.split('class="footer"')[1]
            for page in pages:
                self.assertRegex(footer, rf'href="/?{re.escape(page)}"', f)

    def test_gold_and_silver_have_one_address_for_search_engines(self):
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        for m in ("gold", "silver"):
            for f in (f"{m}.html", f"p/{m}/index.html"):
                self.assertIn(f'<link rel="canonical" href="{u.SITE}/p/{m}/"', read_text(os.path.join(ROOT, f)), f)
            self.assertIn(f"{u.SITE}/p/{m}/</loc>", sitemap)
            self.assertNotIn(f"{u.SITE}/{m}.html</loc>", sitemap)

    def test_privacy_page_matches_what_the_site_does(self):
        """The privacy page names every service the pages may contact, and says there's no tracking or cookies: keep it true."""
        privacy = read_text(os.path.join(ROOT, "privacy.html"))
        csp = re.search(r'Content-Security-Policy" content="([^"]+)"', read_text(os.path.join(ROOT, "index.html"))).group(1)
        named = {"https://fonts.googleapis.com": "Google Fonts", "https://fonts.gstatic.com": "Google Fonts", "https://open.er-api.com": "open.er-api.com"}
        for host in set(re.findall(r"https://[\w.-]+", csp)):
            self.assertIn(host, named, "new outside service: describe it in privacy.html, then add it here")
            self.assertIn(named[host], privacy)
        for f in b.PUBLIC_FILES:
            if f.endswith(".js"):
                self.assertNotIn("document.cookie", read_text(os.path.join(ROOT, f)), f)

    def test_affiliate_links_are_disclosed_exactly_when_they_are_on(self):
        """affiliate.js and the pages people are told about it must change together, in both directions."""
        out = subprocess.run(["node", "-e", """
            global.window = {}; require(process.argv[1] + "/affiliate.js"); const A = window.PB_AFFILIATE;
            const live = A.link, wrap = (l, u) => { A.link = l; return A.wrap(u); };
            const fmt = "https://go.example.com/?id=1&url={url}", shop = "https://www.dyson.in/hair-care/hair-dryers?a=1&b=2";
            console.log(JSON.stringify({ live, stores: A.stores, real: A.wrap("https://www.dyson.in/v8-cyclone"), on: wrap(fmt, shop), off: wrap("", shop),
              unsafe: [wrap("http://go.example.com/?url={url}", shop), wrap("javascript:alert({url})", shop), wrap("https://go.example.com/", shop)],
              plain: ["https://ultrahuman.com.evil.com/in/x", "https://www.dyson.in.evil.com/x", "http://www.dyson.in/x", "https://www.dyson.co.uk/x", "https://www.apple.com/in/x", "https://shopatsc.com/x", "nonsense"].map((u) => wrap(fmt, u)) }));""", ROOT],
            capture_output=True, text=True, check=True).stdout
        got = json.loads(out)
        self.assertEqual(got["on"], "https://go.example.com/?id=1&url=https%3A%2F%2Fwww.dyson.in%2Fhair-care%2Fhair-dryers%3Fa%3D1%26b%3D2")
        self.assertEqual(got["off"], "")
        self.assertEqual(set(got["unsafe"] + got["plain"]), {""})
        prices = read_text(os.path.join(ROOT, "prices.js"))
        for s in got["stores"]:                                            # stores we really link to
            self.assertIn(f"https://{s['host']}{s['path']}", prices, s["name"])
        money, privacy, about = (read_text(os.path.join(ROOT, f)) for f in ("disclosure.html", "privacy.html", "about.html"))
        if got["live"]:
            self.assertRegex(got["live"], r"^https://[^{}]+\{url\}[^{}]*$")
            self.assertNotRegex(got["live"], r"(?i)api_?key|token|secret")   # the address is public
            self.assertNotIn("no affiliate links", money)
            self.assertIn("Cuelinks", money)
            self.assertIn("Cuelinks", privacy)
            self.assertIn("affiliate links", about)
            self.assertEqual(got["real"], "https://linksredirect.com/?cid=346724&source=linkkit&url=https%3A%2F%2Fwww.dyson.in%2Fv8-cyclone")
            named = re.search(r"<h2>Who pays us</h2>.*?<ul>(.*?)</ul>", money, re.S).group(1)
            self.assertEqual(re.findall(r"<li>(\w+)", named), [s["name"] for s in got["stores"]])   # exactly the stores that pay
            travel = re.search(r"trip guides</a> also.*?<ul>(.*?)</ul>", money, re.S).group(1)
            self.assertEqual(re.findall(r"<li>(\w+)", travel), list(u.TRAVEL_PARTNERS))
        else:
            self.assertIn("no affiliate links", money)

    def test_trip_guides_label_their_affiliate_links(self):
        """Every trip guide: two travel links to that country's pages, labelled, explained, and gone when links are off."""
        for cc in u.SEARCH_ORDER:
            page = read_text(os.path.join(ROOT, "trip", u.country_slug(cc), "index.html"))
            paid = re.findall(r"<a [^>]*linksredirect[^>]*>.*?</a>(.{0,60})", page)
            self.assertEqual(len(paid), len(u.TRAVEL_PARTNERS), cc)
            self.assertTrue(all("(affiliate link)" in after for after in paid), cc)
            self.assertEqual(page.count('rel="noopener sponsored nofollow"'), len(paid), cc)
            self.assertIn("we may earn a commission", page)
            self.assertIn(u.TRAVEL_PARTNERS["Airalo"][cc].split("/")[-1], page)          # an eSIM for this country
        for pages in u.TRAVEL_PARTNERS.values():
            self.assertTrue(all(re.fullmatch(r"https://www\.[a-z0-9./A-Z-]+", url) for url in pages.values()))
        with mock.patch.object(u, "affiliate_url", return_value=""):
            self.assertEqual(u.travel_box("ae"), "")

    def test_trip_guides_and_country_pages_are_published_and_in_the_sitemap(self):
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        self.assertIn(f"{u.SITE}/trip/</loc>", sitemap)
        for cc in u.SEARCH_ORDER:                                           # one guide per country compared
            slug = u.country_slug(cc)
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "trip", slug, "index.html")), slug)
            self.assertIn(f"{u.SITE}/trip/{slug}/</loc>", sitemap)
        routes = re.findall(re.escape(u.SITE) + r"/p/([a-z0-9-]+)/([a-z-]+)/</loc>", sitemap)
        self.assertGreater(len(routes), 100)
        for pid, slug in routes:                                            # every listed page exists
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "p", pid, slug, "index.html")), f"{pid}/{slug}")
        for nav in ("index.html", "gold.html", "silver.html", "celebrities.html", "forex.html"):
            self.assertIn('href="trip/"', read_text(os.path.join(ROOT, nav)), nav)

    def test_a_product_taken_off_the_list_leaves_nothing_behind(self):
        """Pages of a product we no longer compare would keep showing its last prices for ever (Samsung QN90F TV, Dec 2026)."""
        ids = {p["id"] for p in json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf-8"))["products"]} | {"gold", "silver"}
        for folder in ("p", "hi/p", "te/p"):
            pages = {d for d in os.listdir(os.path.join(ROOT, folder)) if os.path.isdir(os.path.join(ROOT, folder, d))}
            self.assertEqual(pages - ids, set(), folder)
        listed = set(re.findall(re.escape(u.SITE) + r"/(?:hi/|te/)?p/([a-z0-9-]+)/", read_text(os.path.join(ROOT, "sitemap.xml"))))
        self.assertEqual(listed - ids, set())

    def test_cheapest_country_guides_are_published_and_linked(self):
        """Search Console (Dec 2026): "ps5 cheapest price in which country" had no page that answered it."""
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        self.assertIn("cheapest", b.PUBLIC_DIRS)
        self.assertIn('href="cheapest/"', read_text(os.path.join(ROOT, "index.html")))
        self.assertIn(f"{u.SITE}/cheapest/</loc>", sitemap)
        ids = {p["id"] for p in json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf-8"))["products"]}
        hub = read_text(os.path.join(ROOT, "cheapest", "index.html"))
        for g in u.GUIDES:
            self.assertLessEqual(set(g["ids"]), ids, g["slug"])              # no typos, no retired products
            self.assertIn(f"{u.SITE}{u.guide_url(g)}</loc>", sitemap)
            self.assertIn(f'href="{u.guide_url(g)}"', hub)
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "cheapest", g["slug"], "index.html")), g["slug"])
            for pid in g["ids"]:
                self.assertIn(f'href="{u.guide_url(g)}"', read_text(os.path.join(ROOT, "p", pid, "index.html")), pid)

    def test_price_drop_feeds_are_published_and_followable(self):
        import xml.etree.ElementTree as ET
        sitemap = read_text(os.path.join(ROOT, "sitemap.xml"))
        self.assertIn(f"{u.SITE}/drops/</loc>", sitemap)
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "drops", "index.html")))
        ET.parse(os.path.join(ROOT, "drops.xml"))                            # well-formed
        for p in json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf-8"))["products"]:
            feed = os.path.join(ROOT, "p", p["id"], "feed.xml")
            self.assertTrue(os.path.isfile(feed), p["id"])                  # followable before any drop
            self.assertIn(f'href="/p/{p["id"]}/feed.xml"', read_text(os.path.join(ROOT, "p", p["id"], "index.html")), p["id"])
        self.assertIn('href="/drops.xml"', read_text(os.path.join(ROOT, "index.html")))
        for f in ("drops.xml",):
            self.assertIn(f, b.PUBLIC_FILES)
        self.assertIn("drops", b.PUBLIC_DIRS)

    def test_price_bot_commits_every_page_it_generates(self):
        """The bot regenerated the trip guides every run but never committed them (Dec 2026), so they froze."""
        wf = read_text(os.path.join(ROOT, ".github", "workflows", "update-prices.yml"))
        add = re.search(r"git add ([^\n]+)", wf).group(1).split()
        for path in ("prices.js", "history.json", "sitemap.xml", "lastmod.json", "drops.xml", "p/", "trip/", "cheapest/", "drops/", "hi/", "te/"):
            self.assertIn(path, add)

    def test_check_a_price_does_the_same_sums_as_the_rest_of_the_site(self):
        """calc.js (check.html, customs.html) against landed_inr and duty_inr, for every country."""
        out = subprocess.run(["node", "-e", """
            global.window = {};
            for (const f of ["data.js", "prices.js", "calc.js"]) require(process.argv[1] + "/" + f);
            const C = window.PB_CALC, r = {};
            for (const c of C.COUNTRIES) {
              const region = c.taxIncluded ? "" : c.salesTax === "province" ? "ON" : "CA";
              r[c.code] = [40, 5000, 4000000].map((local) => C.landed({ cc: c.code, local, region, fee: 4.13, bringHome: false }).inr);
            }
            console.log(JSON.stringify({ fx: C.fx, r, duty: ["", "tv", "laptop"].map((k) => [50000, 100000].map((n) => C.duty(n, k))) }));""", ROOT],
            capture_output=True, text=True, check=True).stdout
        got = json.loads(out)
        self.assertEqual(set(got["r"]), set(u.SEARCH_ORDER))
        for cc, values in got["r"].items():
            for local, value in zip((40, 5000, 4000000), values):
                self.assertAlmostEqual(value / u.landed_inr(cc, local, got["fx"]), 1, places=9, msg=f"{cc} {local}")
        self.assertEqual(got["duty"], [[u.duty_inr(n, k) for n in (50000, 100000)] for k in ("", "tv", "laptop")])

    def test_catalog_marks_tvs_and_laptops_for_customs(self):
        """Without the mark a new TV or laptop would get the wrong customs duty."""
        for p in json.loads(read_text(os.path.join(ROOT, "catalog.json")))["products"]:
            want = {"laptop": "laptop", "tv": "tv"}.get(p["category"])
            if p["id"] == "google-tv-streamer":                # a streaming box, not a television
                want = None
            self.assertEqual(p.get("customs"), want, p["id"])

    def test_language_pages_use_the_app_s_words(self):
        """Country, category and menu names on /hi/ and /te/ match i18n.js, and both languages have every sentence."""
        import page_lang
        out = subprocess.run(["node", "-e", """
            global.window = {}; global.localStorage = { getItem: () => null, setItem() {} };
            global.navigator = { language: "en" }; global.document = { documentElement: {}, querySelectorAll: () => [] };
            require(process.argv[1] + "/data.js"); require(process.argv[1] + "/i18n.js");
            const D = window.PRICE_DATA, L = window.PB_I18N, nav = JSON.parse(process.argv[2]), r = {};
            for (const lang of ["hi", "te"]) { L.set(lang); r[lang] = {
              country: Object.fromEntries(D.countries.filter((c) => !c.goldOnly).map((c) => [c.code, L.tr(c.short)])),
              group: Object.fromEntries(D.categories.map((c) => [c.id, L.tr(c.label)])), nav: nav.map((n) => L.tr(n)) }; }
            console.log(JSON.stringify(r));""", ROOT, json.dumps([label for _, label in u.SITE_NAV])],
            capture_output=True, text=True, check=True).stdout
        self.assertEqual(set(page_lang.T["hi"]), set(page_lang.T["te"]))
        for lang, app in json.loads(out).items():
            t = page_lang.T[lang]
            self.assertEqual(t["country"], app["country"])
            self.assertEqual(t["nav"], app["nav"])
            for group, name in t["group"].items():
                self.assertEqual(name, app["group"][group])
            for key, words in t.items():
                if isinstance(words, str):
                    self.assertEqual(set(re.findall(r"\{\w+\}", words)), set(re.findall(r"\{\w+\}", page_lang.T["hi"][key])), f"{lang} {key}")

    def test_html_pages_load_their_scripts(self):
        for page, script in (("index.html", "app.js"), ("gold.html", "gold.js"), ("silver.html", "silver.js")):
            html = read_text(os.path.join(ROOT, page))
            for src in ("data.js", "prices.js", script, "theme.js"):
                self.assertRegex(html, rf'<script src="{re.escape(src)}(\?v=\d+)?"></script>', f"{page} doesn't load {src}")
            for m in re.findall(r'(?:src|href)="([a-z]+\.(?:js|css))(?:\?v=\d+)?"', html):
                self.assertTrue(os.path.isfile(os.path.join(ROOT, m)), f"{page} references missing {m}")


if __name__ == "__main__":
    unittest.main()
