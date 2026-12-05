// Forex card guide (forex.html): cost calculator for forex card vs cards vs cash.
(() => {
  "use strict";
  const D = window.PRICE_DATA;
  const P = window.PRICES || {};
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fxOk = (n) => typeof n === "number" && isFinite(n) && n > 0 && n < 1e7;
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const inr = (n) => fmtINR.format(Math.round(n));

  // Exchange rates: last price update, else the built-in fallback (units per 1 USD)
  const fx = Object.assign({}, D.fallbackFx);
  for (const [k, v] of Object.entries(P.fx || {})) if (fxOk(v)) fx[k] = v;

  // GST on currency conversion when you buy foreign currency (forex card load or cash)
  function conversionGst(rupees) {
    let value;
    if (rupees <= 100000) value = Math.max(250, rupees * 0.01);
    else if (rupees <= 1000000) value = 1000 + (rupees - 100000) * 0.005;
    else value = Math.min(60000, 5500 + (rupees - 1000000) * 0.001);
    return value * 0.18;   // = 0.18% (min ₹45) up to ₹1 lakh, ₹180 + 0.09%, ₹990 + 0.018%
  }

  const BUYS_CURRENCY = new Set(["forexcard", "cash"]);   // you buy the currency up front, so conversion GST applies
  const currencies = [...new Set(D.countries.map((c) => c.cur))];
  const names = Object.fromEntries(D.countries.map((c) => [c.cur, c.cur === "EUR" ? "Europe" : c.short]));

  function render() {
    const cur = $("#fxCur").value;
    const amount = Math.max(0, parseFloat($("#fxAmount").value) || 0);
    const rate = fx.INR / fx[cur];
    const base = amount * rate;
    const rows = D.paymentMethods.filter((m) => m.fee !== null).map((m) => {
      const markup = (base * m.fee) / 100;
      const gst = BUYS_CURRENCY.has(m.id) && base > 0 ? conversionGst(base + markup) : 0;
      return { m, total: base + markup + gst, extra: markup + gst };
    }).sort((a, b) => a.total - b.total);
    $("#fxRateNote").textContent = `Mid-market rate: 1 ${cur} = ₹${rate.toFixed(cur === "JPY" || cur === "KRW" || cur === "VND" ? 4 : 2)} (${names[cur] || cur}).`;
    $("#fxTable").innerHTML = `
      <thead><tr><th>How you pay</th><th>Extra cost</th><th>Total in ₹</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td>${i === 0 ? "⭐ " : ""}${esc(r.m.label)}<br><small>${esc(r.m.hint)}</small></td>
        <td>${r.extra ? `+ ${inr(r.extra)}` : "—"}</td>
        <td class="${i === 0 ? "is-good" : ""}">${inr(r.total)}</td></tr>`).join("")}</tbody>`;
    store.set("fxcalc", { cur, amount });
  }

  function init() {
    const sel = $("#fxCur");
    sel.innerHTML = currencies.map((c) => `<option value="${esc(c)}">${esc(c)} — ${esc(names[c] || c)}</option>`).join("");
    const saved = store.get("fxcalc", null);
    sel.value = saved && currencies.includes(saved.cur) ? saved.cur : "AED";
    if (saved && saved.amount >= 0) $("#fxAmount").value = saved.amount;
    sel.addEventListener("change", render);
    $("#fxAmount").addEventListener("input", render);

    const savedTheme = store.get("theme", null);
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = savedTheme || sys;
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("theme", next);
    });
    $("#year").textContent = new Date().getFullYear();
    render();
  }
  init();
})();
