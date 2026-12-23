(() => {
  "use strict";

  const D = window.PRICE_DATA;
  const P = window.PRICES || {};
  const S = P.silver || { local: {} };
  const R = D.silver;
  const CMAP = Object.fromEntries(D.countries.map((c) => [c.code, c]));
  const ORDER = ["ae", "sg", "us", "th", "uk", "au", "nz", "ca", "jp", "fr", "de", "it", "es", "hk", "my", "vn", "kr", "sa", "qa", "om"];
  const NAME = { in: "India", us: "US", ae: "Dubai (UAE)", sg: "Singapore", uk: "UK", th: "Thailand", au: "Australia", nz: "New Zealand", ca: "Canada", jp: "Japan", fr: "France", de: "Germany", it: "Italy", es: "Spain", hk: "Hong Kong", my: "Malaysia", vn: "Vietnam", kr: "South Korea", sa: "Saudi Arabia", qa: "Qatar", om: "Oman" };
  const FLAG = { in: "🇮🇳", us: "🇺🇸", ae: "🇦🇪", sg: "🇸🇬", uk: "🇬🇧", th: "🇹🇭", au: "🇦🇺", nz: "🇳🇿", ca: "🇨🇦", jp: "🇯🇵", fr: "🇫🇷", de: "🇩🇪", it: "🇮🇹", es: "🇪🇸", hk: "🇭🇰", my: "🇲🇾", vn: "🇻🇳", kr: "🇰🇷", sa: "🇸🇦", qa: "🇶🇦", om: "🇴🇲" };
  const $ = (s) => document.querySelector(s);

  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* ignore */ } }
  };

  const state = {
    fx: Object.assign({}, D.fallbackFx, P.fx || {}),
    type: store.get("s:type", "bar"),
    grams: store.get("s:grams", 1000),
    making: store.get("s:making", R.defaultMaking),
    months: store.get("g:months", 24),
    refund: store.get("refund", true),
    forexFee: store.get("forex", 0),
    stateCode: store.get("state", "CA"),
    provCode: store.get("prov", "ON")
  };

  // ---------- formatting ----------
  const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const inr = (n) => fmtINR.format(Math.round(n));
  const SYM = { USD: "$", AED: "AED ", SGD: "S$", GBP: "£", THB: "฿", AUD: "A$", NZD: "NZ$", CAD: "CA$", JPY: "¥", EUR: "€", HKD: "HK$", MYR: "RM ", VND: "₫", KRW: "₩", SAR: "SAR ", QAR: "QAR ", OMR: "OMR ", INR: "₹" };
  const f2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const f0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const money = (cur, n) => (cur === "INR" ? inr(n) : SYM[cur] + (cur === "JPY" || cur === "KRW" || cur === "VND" ? f0 : f2).format(n));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fxOk = (n) => typeof n === "number" && isFinite(n) && n > 0 && n < 1e7;   // third-party rates: numbers only
  const safeUrl = (u, fallback = "#") => { try { const x = new URL(u, location.href); return x.protocol === "https:" ? x.href : fallback; } catch { return fallback; } };
  const wt = (g) => (g >= 1000 ? `${+(g / 1000).toFixed(3)} kg` : `${g} g`);
  function ago(iso) {
    if (!iso) return "unknown";
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} d ago`;
  }
  const rawRate = (cur) => (cur === "INR" ? 1 : state.fx.INR / state.fx[cur]);
  const inrPer = (cur) => (cur === "INR" ? 1 : rawRate(cur) * (1 + state.forexFee / 100));
  const usTax = () => (D.usStates.find((s) => s.code === state.stateCode) || { rate: 0 }).rate;
  const caTax = () => (D.caProvinces.find((s) => s.code === state.provCode) || { rate: 13 }).rate;
  const purity = (type) => (type === "jewel" ? R.jewelPurity : 1);

  // ---------- calculation ----------
  // Customs: bars/coins have no allowance; jewellery uses the general ₹75,000 allowance (value-based).
  function customs(type, valueInr, grams) {
    const eligible = state.months >= R.eligibleMinMonths;
    const rate = eligible ? R.eligibleRate : R.otherRate;
    const free = type === "jewel" ? Math.min(valueInr, D.customs.allowanceInr) : 0;
    const dutiableInr = Math.max(0, valueInr - free);
    return { eligible, rate, free, dutiableInr, duty: (dutiableInr * rate) / 100, overLimit: eligible && grams > R.eligibleMaxGrams };
  }

  function india(grams, type) {
    const g = S.local.in;
    if (!g) return null;
    const rate = g.g999 * purity(type);
    const val = rate * grams;
    const making = type === "jewel" ? (val * state.making) / 100 : 0;
    const gst = (val * R.gst) / 100 + (making * R.gstMaking) / 100;
    return { rate, val, making, gst, total: val + making + gst };
  }

  function abroad(cc, grams, type) {
    const g = S.local[cc];
    if (!g) return null;
    const c = CMAP[cc];
    const T = R.tax[cc];
    const rate = g.g999 * purity(type);
    const val = rate * grams;
    const premium = type === "bar" ? (val * R.barPremium) / 100 : 0;
    const making = type === "jewel" ? (val * state.making) / 100 : 0;
    const base = val + premium + making;
    const pct = type === "bar" ? T.bar : T.jewel === "state" ? usTax() : T.jewel === "province" ? caTax() : T.jewel;
    const tax = (base * pct) / 100;
    const taxLabel = tax ? `${cc === "us" ? "Sales tax" : cc === "ca" ? "GST/HST" : c.taxName} ${pct}%` : type === "bar" ? "No tax on investment silver" : "No tax";
    const gross = base + tax;
    let refund = 0;
    if (state.refund && c.refund && tax > 0 && gross >= c.refund.min) refund = Math.max(0, tax * c.refund.share - c.refund.fee);
    const netLocal = gross - refund;
    const netInr = netLocal * inrPer(g.cur);
    const cu = customs(type, netInr, grams);
    return { cc, c, g, rate, val, premium, making, tax, taxLabel, refund, netLocal, netInr, cu, duty: cu.duty, landed: netInr + cu.duty };
  }

  // ---------- rendering ----------
  function renderHero() {
    const ind = S.local.in;
    if (!ind) { $("#goldHero").innerHTML = ""; return; }
    const inKg = ind.g999 * 1000 * (1 + R.gst / 100);
    const intlKg = S.spotUsdOz ? (S.spotUsdOz / 31.1034768) * 1000 * rawRate("USD") : null;
    const diff = intlKg ? inKg - intlKg : 0;
    $("#goldHero").innerHTML = `
      <div class="ghero"><div class="ghero__flag">🇮🇳 India · 999 silver</div><div class="ghero__val">${inr(inKg)}<small>/kg</small></div><div class="ghero__sub">incl. 3% GST</div></div>
      ${intlKg ? `<div class="ghero"><div class="ghero__flag">🌍 International price</div><div class="ghero__val">${inr(intlKg)}<small>/kg</small></div><div class="ghero__sub">before VAT &amp; dealer premium</div></div>
      <div class="ghero ghero--diff ${diff > 0 ? "is-cheaper" : ""}"><div class="ghero__flag">Abroad vs India</div><div class="ghero__val">${diff > 0 ? "−" : "+"}${inr(Math.abs(diff))}<small>/kg</small></div><div class="ghero__sub">${(Math.abs(diff) / inKg * 100).toFixed(1)}% ${diff > 0 ? "cheaper abroad" : "dearer abroad"} before tax &amp; customs</div></div>` : ""}`;
    $("#spotText").innerHTML = S.spotUsdOz ? `Silver <strong>$${S.spotUsdOz.toFixed(2)}</strong>/oz` : "Silver —";
    $("#spotDot").classList.toggle("is-live", !!S.spotUsdOz && !S.spotStale);
    $("#goldFresh").innerHTML = S.t ? `<span class="rate-pill__dot ${Date.now() - new Date(S.t) < 2 * 86400e3 ? "is-live" : ""}"></span> Silver rates checked ${ago(S.t)} · updated every 6 hours${ind.date ? ` · IBJA rate of ${esc(ind.date)}` : ""}` : "";
  }

  function renderRates() {
    const ind = S.local.in;
    const inKg = ind ? ind.g999 * 1000 * (1 + R.gst / 100) : null;
    // Countries with their own local market price get a row each; the rest share one "Rest of world" row.
    const spot = ORDER.filter((cc) => S.local[cc] && S.local[cc].spot);
    const rows = ["in", ...ORDER].filter((cc) => S.local[cc] && !S.local[cc].spot).map((cc) => {
      const g = S.local[cc];
      const kg = g.g999 * 1000;
      const kgInr = kg * rawRate(g.cur);
      const vs = cc === "in" || !inKg ? "" : kgInr < inKg ? `<span class="is-good">${((inKg - kgInr) / inKg * 100).toFixed(1)}% cheaper</span>` : `<span class="is-bad">${((kgInr - inKg) / inKg * 100).toFixed(1)}% dearer</span>`;
      return `<tr${cc === "in" ? ' class="strong"' : ""}>
        <td>${FLAG[cc]} ${NAME[cc]}${g.spot ? ' <small class="muted">(intl. price)</small>' : ""}${g.stale ? ' <small class="muted">(last known)</small>' : ""}</td>
        <td>${money(g.cur, kg)}${cc === "in" ? "" : `<br><small class="muted">${inr(kgInr)}</small>`}</td>
        <td>${money(g.cur, g.g999 * 10)}${cc === "in" ? "" : `<br><small class="muted">${inr(g.g999 * 10 * rawRate(g.cur))}</small>`}</td>
        <td>${cc === "in" ? "Base (+3% GST = " + inr(inKg) + "/kg)" : vs}</td></tr>`;
    }).join("") + (spot.length ? (() => {
      const g = S.local[spot[0]], kgInr = g.g999 * 1000 * rawRate(g.cur);
      const vs = !inKg ? "" : kgInr < inKg ? `<span class="is-good">${((inKg - kgInr) / inKg * 100).toFixed(1)}% cheaper</span>` : `<span class="is-bad">${((kgInr - inKg) / inKg * 100).toFixed(1)}% dearer</span>`;
      return `<tr class="row-world"><td>🌍 Rest of world <small class="muted">(international price)</small><div class="world-flags">${spot.map((cc) => `<span title="${NAME[cc]}">${FLAG[cc]}</span>`).join(" ")}</div></td>
        <td>${inr(kgInr)}</td><td>${inr(g.g999 * 10 * rawRate(g.cur))}</td><td>${vs}</td></tr>`;
    })() : "");
    $("#ratesTable").innerHTML = `<thead><tr><th>Country</th><th>Per kg</th><th>Per 10 g</th><th>vs India</th></tr></thead><tbody>${rows}</tbody>`;
    $("#ratesNote").innerHTML = `Rupee amounts at today's mid-market exchange rate, before local VAT, dealer premium and making charges. ${S.spotUsdOz ? `International silver price: $${S.spotUsdOz.toFixed(2)}/oz.` : ""} Sources: ${S.local.in ? `<a href="${esc(safeUrl(S.local.in.src))}" target="_blank" rel="noopener">IBJA (India)</a>, ` : ""}<a href="https://gold-api.com/" target="_blank" rel="noopener">international price</a>.`;
  }

  function renderCustomsBox(type, grams, sample) {
    const cu = sample.cu;
    const lines = [];
    if (type === "bar") lines.push(`🥈 Silver bars and coins get <b>no duty-free allowance</b> — all ${wt(grams)} is dutiable.`);
    else lines.push(`💍 Silver jewellery uses the general <b>${inr(D.customs.allowanceInr)}</b> duty-free allowance — assuming you bring nothing else that uses it.`);
    if (cu.dutiableInr > 0) lines.push(cu.eligible
      ? `🧾 Dutiable value is charged the concessional <b>~${cu.rate}%</b> (abroad 6+ months), payable in <b>foreign currency</b> at the airport.`
      : `⚠️ Dutiable value is charged the baggage rate of <b>~${cu.rate}%</b> (abroad under 6 months).`);
    else lines.push(`🎉 Nothing to pay at customs for this amount.`);
    if (cu.overLimit) lines.push(`⛔ The concessional route allows at most <b>10 kg</b> of silver per passenger.`);
    if (cu.dutiableInr > 0) lines.push(`📣 Declare it at the <b>red channel</b>. Undeclared silver can be confiscated with a penalty.`);
    $("#customsBox").innerHTML = `<div class="customs-box__title">🛃 India customs for ${wt(grams)}</div>${lines.map((l) => `<div class="customs-box__line">${l}</div>`).join("")}`;
  }

  function renderResults() {
    const grams = Math.max(0, +state.grams || 0);
    const type = state.type;
    $("#makingField").hidden = type !== "jewel";
    if (!grams || !S.local.in) { $("#results").innerHTML = `<div class="spark__empty">Enter a weight to compare.</div>`; $("#customsBox").innerHTML = ""; return; }
    const ind = india(grams, type);
    const rows = ORDER.map((cc) => abroad(cc, grams, type)).filter(Boolean).sort((a, b) => a.landed - b.landed);
    if (!rows.length) { $("#results").innerHTML = ""; return; }
    renderCustomsBox(type, grams, rows[0]);
    const best = rows[0];
    const label = type === "bar" ? "Silver 999" : "Sterling silver 925";
    const item = (r) => {
      const save = ind.total - r.landed;
      return `<details class="gres${r === best && save > 0 ? " is-best" : ""}">
        <summary>
          <span class="gres__c">${FLAG[r.cc]} ${NAME[r.cc]}${r === best && save > 0 ? ' <span class="crown crown--inline">Best</span>' : ""}</span>
          <span class="gres__v">${inr(r.landed)}</span>
          <span class="gres__d ${save > 0 ? "is-good" : "is-bad"}">${save > 0 ? "Save " : "+"}${inr(Math.abs(save))}</span>
        </summary>
        <div class="row"><span>${label} · ${wt(grams)} × ${money(r.g.cur, r.rate)}/g</span><span>${money(r.g.cur, r.val)}</span></div>
        ${r.premium ? `<div class="row"><span>Dealer premium (~${R.barPremium}%)</span><span>+ ${money(r.g.cur, r.premium)}</span></div>` : ""}
        ${r.making ? `<div class="row"><span>Making charges (${state.making}%)</span><span>+ ${money(r.g.cur, r.making)}</span></div>` : ""}
        <div class="row"><span>${esc(r.taxLabel)}</span><span>${r.tax ? "+ " + money(r.g.cur, r.tax) : "—"}</span></div>
        ${r.refund ? `<div class="row"><span>Tourist VAT refund</span><span class="is-good">− ${money(r.g.cur, r.refund)}</span></div>` : ""}
        <div class="row"><span>You pay</span><span>${money(r.g.cur, r.netLocal)} = ${inr(r.netInr)}</span></div>
        <div class="row"><span>India customs duty${r.cu.dutiableInr ? ` (~${r.cu.rate}% on ${inr(r.cu.dutiableInr)})` : ""}</span><span>${r.duty ? "+ " + inr(r.duty) : "₹0"}</span></div>
        <div class="row row--total"><span>Landed cost</span><span>${inr(r.landed)}</span></div>
        <div class="row row--muted"><span>${esc(R.tax[r.cc].note)}</span><span></span></div>
      </details>`;
    };
    $("#results").innerHTML = `
      <div class="gres gres--india">
        <div class="gres__head"><span class="gres__c">🇮🇳 Buy in India</span><span class="gres__v">${inr(ind.total)}</span></div>
        <div class="row"><span>${label} · ${wt(grams)} × ${inr(ind.rate)}/g</span><span>${inr(ind.val)}</span></div>
        ${ind.making ? `<div class="row"><span>Making charges (${state.making}%)</span><span>+ ${inr(ind.making)}</span></div>` : ""}
        <div class="row"><span>GST (3% on silver${ind.making ? ", 5% on making" : ""})</span><span>+ ${inr(ind.gst)}</span></div>
      </div>
      <div class="gres__label">Buy abroad &amp; bring it home <small>tap a country for details</small></div>
      ${rows.slice(0, 4).map(item).join("")}
      ${rows.length > 4 ? `<details class="gres-more"><summary>Show ${rows.length - 4} more countries</summary>${rows.slice(4).map(item).join("")}</details>` : ""}
      ${ind.total - best.landed <= 0 ? `<div class="note"><span>💡</span><span>With VAT and customs duty, buying in India works out cheaper for this amount.${best.cu.eligible ? "" : " Short trips pay the high baggage rate on silver."}</span></div>` : ""}`;
  }

  async function renderHistory() {
    let h = {};
    try { h = await (await fetch("history.json", { cache: "no-cache" })).json(); } catch { /* offline */ }
    const rows = ["in", "us"].map((cc) => [cc, h[`silver|kg|${cc}`]]).filter(([, s]) => s);
    const box = $("#silverHistory");
    if (!rows.length || rows.every(([, s]) => s.length < 2)) {
      box.innerHTML = `<div class="spark__empty">Not enough history yet — a rate is recorded every day, so this chart fills in over the coming weeks.</div>`;
      return;
    }
    box.innerHTML = rows.map(([cc, s]) => {
      const cur = S.local[cc] ? S.local[cc].cur : "INR";
      if (s.length < 2) return `<div class="spark__row"><div class="spark__label">${FLAG[cc]} ${NAME[cc]}</div><div class="spark__empty">Collecting data…</div></div>`;
      const W = 320, H = 70, pad = 4, vals = s.map((x) => x[1]);
      const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
      const pts = s.map((x, i) => `${(pad + (i * (W - 2 * pad)) / (s.length - 1)).toFixed(1)},${(H - pad - ((x[1] - min) * (H - 2 * pad)) / span).toFixed(1)}`).join(" ");
      const ch = s[s.length - 1][1] - s[0][1];
      return `<div class="spark__row"><div class="spark__label">${FLAG[cc]} ${cc === "us" ? "International price" : NAME[cc]} · per kg</div>
        <svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
        <div class="spark__meta"><span>${s[0][0]}</span><span>Low ${money(cur, min)} · High ${money(cur, max)}</span><span class="${ch < 0 ? "is-good" : ch > 0 ? "is-bad" : ""}">${ch === 0 ? "No change" : (ch < 0 ? "↓ " : "↑ ") + money(cur, Math.abs(ch))}</span></div></div>`;
    }).join("");
  }

  function renderAll() { renderHero(); renderRates(); renderResults(); }

  // ---------- inputs ----------
  function seg(id, key, prefix, cast = (x) => x) {
    const el = $(id);
    const sync = () => el.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(cast(b.dataset.v) === state[key])));
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      state[key] = cast(b.dataset.v);
      store.set(prefix + key, state[key]);
      sync();
      renderResults();
    });
    sync();
  }

  function bind() {
    seg("#typeSeg", "type", "s:");
    seg("#staySeg", "months", "g:", Number);

    const g = $("#grams");
    g.value = state.grams;
    g.addEventListener("input", () => { state.grams = parseFloat(g.value) || 0; store.set("s:grams", state.grams); renderResults(); });
    $("#quickGrams").innerHTML = [100, 250, 500, 1000, 5000, 10000].map((n) => `<button type="button" data-g="${n}">${wt(n)}</button>`).join("");
    $("#quickGrams").addEventListener("click", (e) => {
      const b = e.target.closest("[data-g]");
      if (!b) return;
      state.grams = +b.dataset.g; g.value = state.grams; store.set("s:grams", state.grams); renderResults();
    });

    const m = $("#making");
    m.value = state.making;
    m.addEventListener("input", () => { state.making = Math.max(0, parseFloat(m.value) || 0); store.set("s:making", state.making); renderResults(); });

    const rt = $("#refundToggle");
    rt.checked = state.refund;
    rt.addEventListener("change", () => { state.refund = rt.checked; store.set("refund", rt.checked); renderResults(); });

    const fi = $("#forexInput");
    fi.value = state.forexFee;
    fi.addEventListener("input", () => { state.forexFee = Math.max(0, parseFloat(fi.value) || 0); store.set("forex", state.forexFee); renderResults(); });

    const sel = $("#stateSelect");
    sel.innerHTML = D.usStates.map((s) => `<option value="${s.code}">${esc(s.name)} — ${s.rate}%</option>`).join("");
    sel.value = state.stateCode;
    sel.addEventListener("change", () => { state.stateCode = sel.value; store.set("state", sel.value); renderResults(); });
    const ps = $("#provSelect");
    ps.innerHTML = D.caProvinces.map((s) => `<option value="${s.code}">${esc(s.name)} — ${s.rate}%</option>`).join("");
    ps.value = state.provCode;
    ps.addEventListener("change", () => { state.provCode = ps.value; store.set("prov", ps.value); renderResults(); });

    const saved = store.get("theme", null);
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = saved || sys;
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("theme", next);
    });
    $("#year").textContent = new Date().getFullYear();
  }

  async function fetchRates() {
    const cached = store.get("fx", null);
    if (cached && cached.r && Date.now() - cached.t < 6 * 3600e3) { Object.assign(state.fx, Object.fromEntries(Object.entries(cached.r).filter(([, n]) => fxOk(n)))); renderAll(); }
    try {
      const json = await (await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" })).json();
      if (json && json.rates && json.rates.INR) {
        const r = {};
        for (const k of Object.keys(D.fallbackFx)) if (fxOk(json.rates[k])) r[k] = json.rates[k];
        store.set("fx", { r, t: Date.now() });
        Object.assign(state.fx, r);
        renderAll();
      }
    } catch { /* keep build-time rates */ }
  }

  bind();
  renderAll();
  renderHistory();
  fetchRates();
})();
