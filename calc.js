/*
 * PriceBridge — the sums shared by "Check a price" (check.html) and the customs checker (customs.html).
 * Same rules as the main page (app.js calcCountry); data.js holds the tax, refund and customs figures.
 */
window.PB_CALC = (() => {
  "use strict";
  const D = window.PRICE_DATA;
  const P = window.PRICES || {};
  const fxOk = (n) => typeof n === "number" && isFinite(n) && n > 0 && n < 1e7;

  // Exchange rates: last price update, else the built-in fallback (units per 1 USD)
  const fx = Object.assign({}, D.fallbackFx);
  for (const [k, v] of Object.entries(P.fx || {})) if (fxOk(v)) fx[k] = v;

  const COUNTRIES = D.countries.filter((c) => !c.goldOnly);
  const country = (cc) => COUNTRIES.find((c) => c.code === cc) || null;
  const regions = (c) => (c.taxIncluded ? [] : c.salesTax === "province" ? D.caProvinces : D.usStates);

  // A number typed by a person ("1,299.50"), or 0 when it isn't a sensible amount
  function amount(s, max = 1e9) {
    const n = Number(String(s ?? "").replace(/[,\s]/g, ""));
    return isFinite(n) && n > 0 && n <= max ? n : 0;
  }

  /* What `kind` of thing costs in customs duty when it's worth `inr` rupees and is all you bring back.
   * Baggage Rules 2026: TVs never get the allowance (Annexure I); one new laptop per adult is free (rule 5). */
  function duty(inr, kind) {
    if (kind === "laptop") return 0;
    const over = kind === "tv" ? inr : Math.max(0, inr - D.customs.allowanceInr);
    return (over * D.customs.dutyRate) / 100;
  }

  // The full sum for one price: {local, tax, gross, refund, refundBlocked, net, rate, inr, duty, total}
  function landed({ cc, local, region, refund = true, fee = 0, kind = "", bringHome = true }) {
    const c = country(cc);
    const place = regions(c).find((r) => r.code === region) || regions(c)[0] || null;
    const vatPart = c.taxIncluded ? (local * c.vat) / (100 + c.vat) : 0;
    const tax = c.taxIncluded ? vatPart : (local * place.rate) / 100;
    const gross = c.taxIncluded ? local : local + tax;
    const canClaim = !!(refund && c.refund);
    const enough = canClaim && gross >= c.refund.min;
    const back = enough ? Math.max(0, vatPart * c.refund.share - c.refund.fee) : 0;
    const rate = (fx.INR / fx[c.cur]) * (1 + fee / 100);
    const inr = (gross - back) * rate;
    const d = bringHome ? duty(inr, kind) : 0;
    return { c, place, local, tax, gross, refund: back, refundBlocked: canClaim && !enough, net: gross - back, rate, inr, duty: d, total: inr + d };
  }

  const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const inr = (n) => fmtINR.format(Math.round(n));
  const NO_DECIMALS = new Set(["JPY", "KRW", "VND"]);
  function money(c, n) {
    const whole = NO_DECIMALS.has(c.cur) || Math.abs(n - Math.round(n)) < 0.005;
    return (c.cur === "MYR" ? "RM " : c.sym) + n.toLocaleString("en-US", whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const where = (c) => (/^U[SK]$/.test(c.short) ? `the ${c.short}` : c.short);      // "in the US", "in Dubai"
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };

  // Dark mode button and footer year, as on the other pages
  function page() {
    const root = document.documentElement;
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    root.dataset.theme = store.get("theme", null) || sys;
    document.getElementById("themeToggle").addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      store.set("theme", next);
    });
    document.getElementById("year").textContent = new Date().getFullYear();
  }

  return { D, fx, COUNTRIES, country, regions, amount, duty, landed, inr, money, where, esc, store, page };
})();
