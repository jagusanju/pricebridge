(() => {
  "use strict";

  const D = window.PRICE_DATA;
  const P = window.PRICES || { products: [], generatedAt: null };
  const ALL = P.products;
  const PRODUCTS = ALL.filter((p) => !p.notInIndia);   // compared against India
  const ABROAD = ALL.filter((p) => p.notInIndia);      // not sold in India: countries compared with each other
  const COUNTRIES = D.countries.filter((c) => !c.goldOnly);  // Qatar/Oman: gold & silver pages only
  const CMAP = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
  const INDIA = { code: "in", name: "India", short: "India", flag: "🇮🇳", cur: "INR", sym: "₹" };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // Translation (i18n.js): the English phrase is the key (with {name} placeholders) and the fallback.
  // Values passed in must already be escaped; the Hindi phrases are fixed text from i18n.js.
  const L = window.PB_I18N || { tr: (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m)), lang: () => "en", set() {}, apply() {} };
  const tr = L.tr;

  // Country, tax, category and payment names are shown in the visitor's language: keep the English
  // originals and swap the displayed text when the language changes.
  function applyLangData() {
    const swap = (o, keys) => {
      o._en = o._en || Object.fromEntries(keys.filter((k) => typeof o[k] === "string").map((k) => [k, o[k]]));
      for (const k of Object.keys(o._en)) o[k] = tr(o._en[k]);
    };
    for (const c of D.countries) swap(c, ["name", "short", "taxName", "taxText"]);
    swap(INDIA, ["name", "short"]);
    for (const c of D.categories) swap(c, ["label"]);
    for (const m of D.paymentMethods) swap(m, ["label", "hint"]);
  }
  applyLangData();

  // ---------- Safe storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* private mode etc. */ } }
  };

  // ---------- State ----------
  const state = {
    fx: Object.assign({}, D.fallbackFx, P.fx || {}),
    fxLive: false,
    country: store.get("country", "best"),
    stateCode: store.get("state", "CA"),
    provCode: store.get("prov", "ON"),
    pay: null,
    forexFee: 0,
    bank: store.get("bank", false),
    customs: store.get("customs", false),
    refund: store.get("refund", true),
    category: "all",
    shown: 15,                              // cards drawn; "Show more" adds PAGE more
    query: "",
    sort: store.get("sort", "savings"),
    variant: {},
    compare: [],
    basket: store.get("basket", []),        // [{id, label, cc}]
    travellers: store.get("travellers", 1),
    watch: store.get("watch", {}),          // {"id|label": {inr, best, t}}
    history: null
  };
  if (state.country !== "best" && !CMAP[state.country]) state.country = "best";
  // How you pay abroad: a preset (card, forex card, cash…) or your own % (older visits saved only the %)
  const PAY = D.paymentMethods;
  const payInfo = (id) => PAY.find((m) => m.id === id) || PAY[0];
  {
    const savedFee = store.get("forex", null);
    state.pay = PAY.some((m) => m.id === store.get("pay", null)) ? store.get("pay", null) : savedFee === null ? PAY[0].id : "custom";
    const fee = state.pay === "custom" ? Number(savedFee) : payInfo(state.pay).fee;
    state.forexFee = isFinite(fee) && fee >= 0 && fee <= 20 ? fee : 0;
  }

  const PAGE = 15;
  const catInfo = (id) => D.categories.find((c) => c.id === id) || D.categories[0];

  // ---------- Formatting ----------
  const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const inr = (n) => fmtINR.format(Math.round(n));
  const SYM = { USD: "$", AED: "AED ", SGD: "S$", GBP: "£", THB: "฿", AUD: "A$", NZD: "NZ$", CAD: "CA$", JPY: "¥", EUR: "€", HKD: "HK$", MYR: "RM ", VND: "₫", KRW: "₩", SAR: "SAR ", QAR: "QAR ", OMR: "OMR " };
  const fmt0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const fmt2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function money(cur, n) {
    if (cur === "INR") return inr(n);
    if (cur === "JPY" || cur === "KRW" || cur === "VND") n = Math.round(n);
    const whole = Math.abs(n - Math.round(n)) < 0.005;
    return (SYM[cur] || cur + " ") + (whole ? fmt0 : fmt2).format(n);
  }
  const pct = (n) => `${Math.abs(n).toFixed(1)}%`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Only plain https:// links/images reach the page (blocks javascript:, data: and other schemes in scraped data).
  const safeUrl = (u, fallback = "#") => { try { const x = new URL(u, location.href); return x.protocol === "https:" || x.origin === location.origin ? x.href : fallback; } catch { return fallback; } };
  // Exchange rates come from a third-party API: accept only sane positive numbers.
  const fxOk = (n) => typeof n === "number" && isFinite(n) && n > 0 && n < 1e7;
  const cinfo = (cc) => (cc === "in" ? INDIA : CMAP[cc]);

  function ago(iso) {
    if (!iso) return tr("unknown");
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 3600) return tr("{n} min ago", { n: Math.max(1, Math.round(s / 60)) });
    if (s < 86400) return tr("{n} h ago", { n: Math.round(s / 3600) });
    return tr("{n} d ago", { n: Math.round(s / 86400) });
  }
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

  // ---------- Icons ----------
  const ICONS = {
    phone: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
    tablet: '<svg viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
    laptop: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="11" rx="2"/><path d="M2 19h20"/></svg>',
    tv: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    wearable: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 6l1-4h4l1 4M9 18l1 4h4l1-4"/></svg>',
    ring: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="14" rx="8" ry="6.5"/><ellipse cx="12" cy="14" rx="5" ry="3.8"/><path d="M10 7.6l.6-1.6h2.8l.6 1.6"/></svg>',
    perfume: '<svg viewBox="0 0 24 24"><rect x="5" y="9" width="14" height="12" rx="3"/><path d="M9 9V6h6v3M10 6V3h4v3"/></svg>',
    watch: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><path d="M12 9v3l2 1.5M9 6.5L10 2h4l1 4.5M9 17.5l1 4.5h4l1-4.5"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h2.5l1.5-2h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',
    desktop: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="13" rx="2"/><path d="M9 21h6M12 16v5"/></svg>',
    accessory: '<svg viewBox="0 0 24 24"><path d="M4 20l3-1L19 7a2.1 2.1 0 0 0-3-3L4 16z"/><path d="M14 6l3 3"/></svg>',
    gaming: '<svg viewBox="0 0 24 24"><path d="M6 8h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L15 13H9l-1.6 1.8A3 3 0 0 1 2 13v-1a4 4 0 0 1 4-4z"/><path d="M7 10.5v3M5.5 12h3M16 11h.01M18 13h.01"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/></svg>',
    drone: '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/><path d="M7 7l2 2M17 7l-2 2M7 17l2-2M17 17l-2-2"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M5 9h14l-1.2 11H6.2z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/></svg>',
    eyewear: '<svg viewBox="0 0 24 24"><circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 13.5c1.2-.8 2.8-.8 4 0M3 14l1-6h2M21 14l-1-6h-2"/></svg>',
    medical: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>',
    travel: '<svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4h6v3M4 12h16"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/></svg>'
  };
  const I = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3.2 5 6.5 5c2 0 3.3 1.1 4 2.3h3C14.2 6.1 15.5 5 17.5 5c3.3 0 5.2 3.4 3.7 6.4C19 15.6 12 20 12 20z"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.5 11h-11z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v12M7 8l5-5 5 5"/></svg>'
  };

  // ---------- Core calculation ----------
  const usTaxRate = () => (D.usStates.find((x) => x.code === state.stateCode) || { rate: 0 }).rate;
  const caTaxRate = () => (D.caProvinces.find((x) => x.code === state.provCode) || { rate: 13 }).rate;
  const salesRate = (c) => (c.salesTax === "province" ? caTaxRate() : usTaxRate());
  const salesPlace = (c) => (c.salesTax === "province" ? D.caProvinces.find((s) => s.code === state.provCode) : D.usStates.find((s) => s.code === state.stateCode)) || {};
  function inrPer(cur) {
    if (cur === "INR") return 1;
    return (state.fx.INR / state.fx[cur]) * (1 + state.forexFee / 100);
  }

  /* Indian customs duty on one product worth `amount` rupees, if it's all you bring back (Baggage Rules 2026).
   * Catalog "customs": "tv" never gets the allowance (Annexure I); "laptop" is free, one new one per adult (rule 5). */
  function dutyOn(p, amount) {
    if (p.customs === "laptop") return 0;
    return ((p.customs === "tv" ? amount : Math.max(0, amount - D.customs.allowanceInr)) * D.customs.dutyRate) / 100;
  }
  const dutyLabel = (p) => p.customs === "tv" ? tr("Customs duty ({n}% of the full price: TVs get no allowance)", { n: D.customs.dutyRate })
    : p.customs === "laptop" ? tr("Customs duty (one new laptop per adult is duty-free)")
    : tr("Customs duty ({n}% above {allow})", { n: D.customs.dutyRate, allow: inr(D.customs.allowanceInr) });

  function calcCountry(p, v, cc) {
    const e = v.p[cc];
    if (!e || cc === "in") return null;
    const c = CMAP[cc];
    const local = e.a;
    let tax, gross, vatPart = 0;
    // e.nt: sold tax-free there (e.g. CPAP machines in Australia), so there is no tax to add or refund
    if (e.nt) { tax = 0; gross = local; }
    else if (!c.taxIncluded) { tax = (local * salesRate(c)) / 100; gross = local + tax; }
    else { vatPart = (local * c.vat) / (100 + c.vat); tax = vatPart; gross = local; }
    let refund = 0, refundBlocked = false;
    if (state.refund && c.refund && !e.nt) {
      if (gross >= c.refund.min) refund = Math.max(0, vatPart * c.refund.share - c.refund.fee);
      else refundBlocked = true;
    }
    const netLocal = gross - refund;
    const rate = inrPer(c.cur);
    const netInr = netLocal * rate;
    const duty = state.customs ? dutyOn(p, netInr) : 0;
    return { cc, c, e, local, tax, gross, vatPart, refund, refundBlocked, netLocal, rate, netInr, duty, landed: netInr + duty,
      preTaxInr: (c.taxIncluded ? local - vatPart : local) * rate };
  }

  function variantIndex(p) { return Math.min(state.variant[p.id] ?? 0, p.variants.length - 1); }

  // Instant cashback with Indian bank cards on the official store (read by the price bot), when switched on
  const cashbackOk = (p, list) => !!(p.cb && fxOk(p.cb.a) && p.cb.a < list / 2 && list >= (p.cb.min || 0));
  const bankCut = (p, list) => (state.bank && cashbackOk(p, list) ? p.cb.a : 0);

  function calc(p, vi = variantIndex(p), cc = state.country) {
    const v = p.variants[vi];
    const inList = v.p.in.a;
    const cb = bankCut(p, inList);
    const inrPrice = inList - cb;
    const inBase = inList / (1 + p.gst / 100);
    const all = COUNTRIES.map((c) => calcCountry(p, v, c.code)).filter(Boolean).sort((a, b) => a.landed - b.landed);
    const best = all[0] || null;
    const t = cc === "best" ? best : all.find((x) => x.cc === cc) || null;
    const diff = t ? inrPrice - t.landed : null;
    return { p, v, vi, inr: inrPrice, inList, cb, inBase, gstAmt: inList - inBase, all, best, t, diff, diffPct: t ? (diff / inrPrice) * 100 : null };
  }

  // ---------- Freshness badges ----------
  const OLD = 3 * 86400e3;
  function badgeHTML(entries) {
    const es = entries.filter(Boolean);
    const live = es.filter((e) => e.c && !e.m);
    if (!live.length) return `<span class="badge badge--manual" title="${tr("Entered by hand — not checked automatically")}">${tr("Manual price")}</span>`;
    const t = live.map((e) => e.c).sort()[0];
    if (live.some((e) => e.stale) || Date.now() - new Date(t) > OLD)
      return `<span class="badge badge--stale" title="${tr("Last successful check")}">${tr("Checked {when}", { when: ago(t) })}</span>`;
    if (live.length < es.length) return `<span class="badge badge--partial" title="${tr("One price is entered by hand")}">${tr("Partly live · {when}", { when: ago(t) })}</span>`;
    return `<span class="badge badge--live" title="${tr("Read from the official stores")}">${tr("Live · {when}", { when: ago(t) })}</span>`;
  }

  // ---------- Price drops (flagged by the price bot from history.json) ----------
  function dropHTML(e, cur) {
    const lo = e && e.lo;
    if (!lo || typeof lo.was !== "number" || !isFinite(lo.was) || !(lo.d > 0 && lo.d < 1000) || !(lo.was > e.a)) return "";
    return `<div class="price__drop" title="${tr("Was {was} in the last {n} days", { was: esc(money(cur, lo.was)), n: Math.round(lo.d) })}">🔻 ${tr("Lowest in {n} days", { n: Math.round(lo.d) })}</div>`;
  }
  const hasDrop = (p) => p.variants.some((v) => Object.values(v.p).some((e) => e && e.lo));
  function offerHintHTML(r) {
    if (r.cb || !cashbackOk(r.p, r.inList)) return "";
    return `<div class="price__offer" title="${tr("Instant cashback with {banks} cards on the official store", { banks: esc(r.p.cb.banks.join(", ")) })}">💳 ${tr("{amt} off with bank cards", { amt: inr(r.p.cb.a) })}</div>`;
  }

  // ---------- Compatibility ----------
  function compatFor(p, cc) {
    return (p.compat || []).filter((x) => x.cc === "*" || x.cc === cc || (Array.isArray(x.cc) && x.cc.includes(cc)));
  }

  // ---------- Media ----------
  // Photos from hosts that allow it are measured and framed (frame.js keeps the list of hosts that don't).
  const measurable = (u) => typeof window.PB_MEASURABLE === "function" && window.PB_MEASURABLE(u);
  // action: what a click on the photo does. The card's "Full breakdown" button does the same for keyboards and screen readers.
  function mediaHTML(p, cls = "media", action = "", inside = "") {
    return `<div class="${cls}"${action ? ` data-action="${action}"` : ""}>
      ${p.image ? `<img src="${esc(safeUrl(p.image, ""))}" alt="${esc(p.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${measurable(p.image) ? 'crossorigin="anonymous" data-frame' : ""} data-hide-broken>` : ""}
      <div class="media__fallback">${ICONS[p.category] || ICONS.phone}</div>${inside}
    </div>`;
  }
  // The breakdown's photo is a button that opens it full screen (viewer.js)
  const photosOf = (p) => [p.image, ...(Array.isArray(p.photos) ? p.photos : [])].map((u) => (typeof u === "string" ? safeUrl(u, "") : "")).filter(Boolean);
  function zoomBtn(p) {
    const n = photosOf(p).length;
    if (!n || !p.image) return "";
    return `<button class="media__zoom" type="button" data-act="photos" aria-label="${tr("See the photo full screen")}"><span aria-hidden="true">⤢${n > 1 ? ` ${tr("{n} photos", { n })}` : ""}</span></button>`;
  }

  // The brand's own 3D viewer, on the brand's site: their terms don't let us show their 3D models here
  // One line under the title saying what the product is (catalog "tagline"), for names that don't.
  const taglineHTML = (p) => p.tagline ? `<p class="card__tagline">${esc(p.tagline)}</p>` : "";

  function view3dLink(p) {
    const url = typeof p.view3d === "string" ? safeUrl(p.view3d, "") : "";
    return url ? `<a class="view3d" href="${esc(url)}" target="_blank" rel="noopener"><span aria-hidden="true">🧊</span> ${tr("View in 3D on {brand}'s site", { brand: esc(p.brand) })} <span aria-hidden="true">↗</span></a>` : "";
  }

  // ---------- Watchlist ----------
  const wkey = (p, v) => `${p.id}|${v.label}`;
  function watchDrop(r) {
    const w = state.watch[wkey(r.p, r.v)];
    if (!w) return null;
    const drops = [];
    if (r.inList < w.inr - 1) drops.push(`${tr("India")} ↓ ${inr(w.inr - r.inList)}`);
    if (r.best && w.best && r.best.landed < w.best * 0.99) drops.push(`${tr("Abroad")} ↓ ${inr(w.best - r.best.landed)}`);
    return drops.length ? drops.join(" · ") : null;
  }
  function toggleWatch(p, vi) {
    const r = calc(p, vi);
    const k = wkey(p, r.v);
    if (state.watch[k]) { delete state.watch[k]; toast(tr("Removed from your watchlist")); }
    else { state.watch[k] = { inr: r.inList, best: r.best ? r.best.landed : null, t: Date.now() }; toast(tr("Watching — we'll flag any price drop when you come back")); }
    store.set("watch", state.watch);
  }

  // " after refund" / " incl. tax" / " + tax" after a price abroad
  const suffix = (x) => ` ${x.refund ? tr("after refund") : x.e.nt ? tr("tax-free") : x.c.taxIncluded ? tr("incl. tax") : tr("+ tax")}`;

  // ---------- Verdict ----------
  const BAN_TEXT = () => tr("India bans importing drones (DGFT, Feb 2022) — customs usually detains or seizes a drone bought abroad. Prices abroad are shown for reference only.");
  function verdictHTML(r) {
    if (r.p.importBan) return `<div class="verdict verdict--ban"><span>⛔ ${tr("Can't bring into India — import banned")}</span></div>`;
    if (!r.t) return `<div class="verdict verdict--even"><span>${state.country === "best" ? tr("No foreign price to compare") : tr("No {where} price to compare", { where: esc(CMAP[state.country].short) })}</span></div>`;
    const where = esc(r.t.c.short);
    if (Math.abs(r.diffPct) < 1) return `<div class="verdict verdict--even"><span>${tr("About the same as in {where}", { where })}</span></div>`;
    if (r.diff > 0) return `<div class="verdict verdict--us"><span>${tr("Save {amt} buying in {where}", { amt: inr(r.diff), where })}</span><span class="verdict__pct">${pct(r.diffPct)}</span></div>`;
    return `<div class="verdict verdict--in"><span>${tr("India is {amt} cheaper", { amt: inr(-r.diff) })}</span><span class="verdict__pct">${pct(-r.diffPct)}</span></div>`;
  }

  // ---------- Grid ----------
  function visibleProducts() {
    const q = state.query.trim().toLowerCase();
    const list = PRODUCTS.filter((p) => {
      if (state.category === "watching") { if (!p.variants.some((v) => state.watch[wkey(p, v)])) return false; }
      else if (state.category === "drops") { if (!hasDrop(p)) return false; }
      else if (state.category !== "all" && !(catInfo(state.category).cats || []).includes(p.category)) return false;
      return !q || `${p.brand} ${p.name} ${p.category} ${p.variants.map((v) => v.label).join(" ")}`.toLowerCase().includes(q);
    }).map((p) => calc(p));
    const sav = (r) => (r.t && !r.p.importBan ? r.diff : -Infinity);
    const sorters = {
      savings: (a, b) => sav(b) - sav(a),
      savingsPct: (a, b) => (b.t ? b.diffPct : -1e9) - (a.t ? a.diffPct : -1e9),
      priceAsc: (a, b) => a.inr - b.inr,
      priceDesc: (a, b) => b.inr - a.inr,
      name: (a, b) => a.p.name.localeCompare(b.p.name)
    };
    return list.sort(sorters[state.sort] || sorters.savings);
  }

  // Product card: photo, name, sizes, India price, the best landed price abroad, the saving and one
  // button. Watch, compare, trip basket, warnings and sources live in the full breakdown.
  function cardHTML(r, i) {
    const { p, v, t } = r;
    const vi = r.vi;
    const drop = watchDrop(r);
    const abroadWins = t && !p.importBan && r.diff > 0 && Math.abs(r.diffPct) >= 1;
    const indiaWins = t && r.diff < 0 && Math.abs(r.diffPct) >= 1;
    return `
    <article class="card${drop ? " card--drop" : ""}" style="animation-delay:${Math.min(i, 12) * 30}ms" data-id="${esc(p.id)}">
      ${mediaHTML(p, "media", "photo")}
      ${drop ? `<div class="drop-flag">🔔 ${tr("Price drop since you saved it:")} ${esc(drop)}</div>` : ""}
      <div class="card__head">
        <div class="card__title">
          <div class="card__brand">${esc(p.brand)}</div>
          <h3 class="card__name">${esc(p.name)}</h3>
          ${taglineHTML(p)}
        </div>
      </div>
      ${p.variants.length > 1 ? `<div class="variants" role="group" aria-label="${tr("Variant")}">
        ${p.variants.map((x, j) => `<button class="variant" data-action="variant" data-v="${j}" aria-pressed="${j === vi}">${esc(x.label)}</button>`).join("")}
      </div>` : ""}
      <div class="prices">
        <div class="price ${indiaWins ? "is-winner" : ""}">
          <div class="price__flag">🇮🇳 ${tr("India")}</div>
          <div class="price__val">${inr(r.inr)}</div>
          ${r.cb ? `<div class="price__sub">${tr("after {amt} bank cashback", { amt: inr(r.cb) })}</div>` : ""}
          ${dropHTML(v.p.in, "INR")}
        </div>
        <div class="price ${abroadWins ? "is-winner" : ""}">
          ${t ? `<div class="price__flag">${t.c.flag} ${esc(t.c.short)}</div>
          <div class="price__val">${inr(t.landed)}</div>
          ${dropHTML(t.e, t.c.cur)}`
          : `<div class="price__flag">${state.country === "best" ? `🌍 ${tr("Abroad")}` : `${CMAP[state.country].flag} ${esc(CMAP[state.country].short)}`}</div><div class="price__val price__val--na">—</div><div class="price__sub">${tr("Not compared here")}</div>`}
        </div>
      </div>
      ${verdictHTML(r)}
      <button class="btn btn--block card__more" data-action="detail">${I.chart} ${tr("Full breakdown")}</button>
    </article>`;
  }

  // ---------- Long country lists: the first few, then "Show more" ----------
  // Extra rows carry data-extra and start hidden; the button sits inside the same [data-fold] box.
  const ABROAD_SHOWN = 4;            // countries listed before "Show more"
  const extra = (on, open) => (on ? ` data-extra${open ? "" : " hidden"}` : "");
  function foldBtn(n, open = false) {
    if (n < 1) return "";
    return `<button class="rank-more" type="button" data-foldbtn="${n}" aria-expanded="${open}">${open ? tr("Show less") : tr("Show {n} more countries", { n })}</button>`;
  }
  let rankOpen = false;              // the breakdown's ranking stays open while you tap through countries
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-foldbtn]");
    if (!b) return;
    const open = b.getAttribute("aria-expanded") !== "true";
    b.closest("[data-fold]").querySelectorAll("[data-extra]").forEach((x) => { x.hidden = !open; });
    b.setAttribute("aria-expanded", String(open));
    b.textContent = open ? tr("Show less") : tr("Show {n} more countries", { n: +b.dataset.foldbtn });
    if (b.closest("#detailDialog")) rankOpen = open;
  });

  // ---------- Not sold in India ----------
  const openRanks = new Set();       // cards whose full country list is open
  function abroadCardHTML(p, i) {
    const vi = variantIndex(p);
    const v = p.variants[vi];
    const all = COUNTRIES.map((c) => calcCountry(p, v, c.code)).filter(Boolean).sort((a, b) => a.landed - b.landed);
    const best = all[0];
    const warns = compatFor(p, best ? best.cc : "us").filter((x) => x.level !== "ok").length;
    const ref = p.inRef && best ? p.inRef.a - best.landed : null;
    return `
    <article class="card card--abroad" style="animation-delay:${Math.min(i, 12) * 30}ms" data-id="${esc(p.id)}">
      ${mediaHTML(p)}
      <div class="card__head">
        <div class="card__title">
          <div class="card__brand">${esc(p.brand)}</div>
          <h3 class="card__name">${esc(p.name)}</h3>
          ${taglineHTML(p)}
          ${badgeHTML(all.map((x) => x.e))}
        </div>
      </div>
      ${p.variants.length > 1 ? `<div class="variants" role="group" aria-label="${tr("Variant")}">
        ${p.variants.map((x, j) => `<button class="variant" data-action="variant" data-v="${j}" aria-pressed="${j === vi}">${esc(x.label)}</button>`).join("")}
      </div>` : `<div class="variants"><span class="variant" aria-pressed="true">${esc(v.label)}</span></div>`}
      ${best ? `<div class="verdict verdict--us"><span>${tr("Cheapest in {where}: {amt}", { where: `${best.c.flag} ${esc(best.c.short)}`, amt: inr(best.landed) })}</span></div>` : ""}
      <div class="rank-list">
        ${all.map((x, j) => {
          const d = x.landed - best.landed;
          return `<a class="rank" href="${esc(safeUrl(x.e.s))}" target="_blank" rel="noopener"${j >= ABROAD_SHOWN && !openRanks.has(p.id) ? " hidden" : ""}>
            <span class="rank__n">${j + 1}</span>
            <span class="rank__c">${x.c.flag} ${esc(x.c.short)}${x.e.m ? ` <small>${tr("(manual)")}</small>` : ""}</span>
            <span class="rank__local">${esc(money(x.c.cur, x.netLocal))}${suffix(x)}</span>
            <span class="rank__inr">${inr(x.landed)}</span>
            <span class="rank__d ${j ? "is-bad" : "is-good"}">${j ? "+" + inr(d) : tr("Cheapest")}</span>
          </a>`;
        }).join("")}
      </div>
      ${all.length > ABROAD_SHOWN ? `<button class="rank-more" type="button" data-action="ranks" aria-expanded="${openRanks.has(p.id)}">${openRanks.has(p.id) ? tr("Show less") : tr("Show {n} more countries", { n: all.length - ABROAD_SHOWN })}</button>` : ""}
      ${p.inRef ? `<div class="hint">🇮🇳 ${tr("Grey import in India: about {amt}", { amt: inr(p.inRef.a) })}${ref > 0 ? ` — ${tr("{amt} more than {where}", { amt: inr(ref), where: esc(best.c.short) })}` : ""}. ${esc(p.inRef.text || "")}</div>` : ""}
      ${state.customs && best && best.duty ? `<div class="hint">🧳 ${p.customs === "tv" ? tr("Includes about {amt} Indian customs duty. TVs get no duty-free allowance.", { amt: inr(best.duty) }) : tr("Includes about {amt} Indian customs duty above the {allow} allowance.", { amt: inr(best.duty), allow: inr(D.customs.allowanceInr) })}</div>` : ""}
      ${p.note ? `<div class="hint">💡 ${esc(p.note)}</div>` : ""}
      ${warns ? `<div class="hint hint--warn">⚠️ ${(compatFor(p, best.cc).filter((x) => x.level !== "ok").map((x) => esc(x.text))).join(" ")}</div>` : ""}
    </article>`;
  }

  function renderGrid() {
    if (state.category === "notinindia") {
      const q = state.query.trim().toLowerCase();
      const list = ABROAD.filter((p) => !q || `${p.brand} ${p.name} ${p.category}`.toLowerCase().includes(q));
      $("#grid").innerHTML = `<div class="abroad-intro"><b>🌐 ${tr("Not sold officially in India.")}</b> ${state.customs ? tr("These are compared country against country — ranked by total cost in rupees, with local tax, tourist VAT refunds, your forex fee and Indian customs duty. Tap a country to open its store.") : tr("These are compared country against country — ranked by total cost in rupees, with local tax, tourist VAT refunds and your forex fee. Tap a country to open its store.")}</div>`
        + list.map(abroadCardHTML).join("");
      $("#empty").hidden = !!list.length;
      $("#moreBtn").hidden = true;
      return;
    }
    const items = visibleProducts();
    $("#grid").innerHTML = items.slice(0, state.shown).map(cardHTML).join("");
    const left = items.length - state.shown;
    $("#moreBtn").hidden = left <= 0;
    $("#moreBtn").textContent = left > 0 ? tr("Show more ({n} left)", { n: left }) : "";
    const empty = !items.length;
    $("#empty").hidden = !empty;
    if (empty && state.category === "watching") {
      $("#emptyTitle").textContent = tr("Nothing on your watchlist yet");
      $("#emptyText").textContent = tr("Tap ♥ on any product to watch its price — we'll flag drops when you come back.");
    } else if (empty && state.category === "drops") {
      $("#emptyTitle").textContent = tr("No price drops right now");
      $("#emptyText").textContent = tr("Products show up here when a store price falls to its lowest in the last 30 days.");
    } else {
      $("#emptyTitle").textContent = tr("No products found");
      $("#emptyText").textContent = tr("Try a different search or category.");
    }
  }

  // Re-draw one card where it stands (no re-sort, no entrance animation), so the
  // product you tapped stays under your finger while its prices update.
  function updateCard(id) {
    const el = $(`#grid .card[data-id="${CSS.escape(id)}"]`);
    if (!el) return renderGrid();
    const abroad = el.classList.contains("card--abroad");
    const p = (abroad ? ABROAD : PRODUCTS).find((x) => x.id === id);
    if (!p) return renderGrid();
    const tpl = document.createElement("template");
    tpl.innerHTML = (abroad ? abroadCardHTML(p, 0) : cardHTML(calc(p), 0)).trim();
    const card = tpl.content.firstElementChild;
    card.style.animation = "none";
    el.replaceWith(card);
  }

  function renderStats() {
    const rs = PRODUCTS.filter((p) => !p.importBan).map((p) => calc(p, 0)).filter((r) => r.t);
    const cheaper = rs.filter((r) => r.diff > 0).length;
    const avg = rs.length ? rs.reduce((s, r) => s + r.diffPct, 0) / rs.length : 0;
    const where = state.country === "best" ? tr("abroad") : tr("in {where}", { where: esc(CMAP[state.country].short) });
    $("#stats").innerHTML = `· ${tr("{n} cheaper {where}", { n: `<b>${cheaper}/${rs.length}</b>`, where })} · ${tr("Avg. saving {where}", { where })} <b>${avg.toFixed(1)}%</b>`;
  }

  function renderChips() {
    const counts = PRODUCTS.reduce((m, p) => ((m[p.category] = (m[p.category] || 0) + 1), m), {});
    counts.notinindia = ABROAD.length;
    counts.watching = PRODUCTS.filter((p) => p.variants.some((v) => state.watch[wkey(p, v)])).length;
    counts.drops = PRODUCTS.filter(hasDrop).length;
    const n = (c) => (c.id === "all" ? PRODUCTS.length : c.cats ? c.cats.reduce((t, k) => t + (counts[k] || 0), 0) : counts[c.id] || 0);
    $("#chips").innerHTML = D.categories.filter((c) => !c.more).map((c) => `
      <button class="chip${c.icon ? " chip--icon" : ""}" role="tab" data-cat="${c.id}" aria-selected="${state.category === c.id}">
        ${c.icon ? `<i class="chip__icon" aria-hidden="true">${esc(c.icon)}</i>` : ""}${esc(c.label)}<span>${n(c)}</span>
      </button>`).join("");
    const more = D.categories.filter((c) => c.more);
    const inMore = more.some((c) => c.id === state.category);
    $("#moreSelect").innerHTML = `<option value="">${tr("More…")}</option>` +
      more.map((c) => `<option value="${esc(c.id)}">${esc(c.label)} (${n(c)})</option>`).join("");
    $("#moreSelect").value = inMore ? state.category : "";
    $("#moreSelect").classList.toggle("is-on", inMore);
  }

  // Countries are grouped by region: region tabs on top, that region's countries below (they wrap — no sideways scroll)
  const REGIONS = [
    { id: "me", label: "Middle East" }, { id: "asia", label: "Asia" }, { id: "europe", label: "Europe" },
    { id: "americas", label: "Americas" }, { id: "oceania", label: "Oceania" }
  ].filter((r) => COUNTRIES.some((c) => c.region === r.id));
  let uiRegion = state.country === "best" ? null : CMAP[state.country].region;
  function renderCountryChips() {
    const sel = state.country === "best" ? null : CMAP[state.country];
    $("#regionTabs").innerHTML = `
      <button class="rtab rtab--best" role="tab" data-region="best" aria-selected="${!sel}"><span aria-hidden="true">🌍</span> ${tr("Cheapest")}</button>` +
      REGIONS.map((r) => {
        const n = COUNTRIES.filter((c) => c.region === r.id).length;
        const pick = sel && sel.region === r.id ? `<span class="rtab__pick" aria-hidden="true">${sel.flag}</span>` : `<span class="rtab__n">${n}</span>`;
        return `<button class="rtab" role="tab" data-region="${r.id}" aria-selected="${uiRegion === r.id}" aria-expanded="${uiRegion === r.id}">${esc(tr(r.label))}${pick}</button>`;
      }).join("");
    const list = uiRegion ? COUNTRIES.filter((c) => c.region === uiRegion) : [];
    $("#countryChips").hidden = !list.length;
    $("#countryChips").innerHTML = list.map((c) => `
      <button class="cchip" role="tab" data-cc="${c.code}" aria-selected="${state.country === c.code}">
        <span class="cchip__flag">${c.flag}</span>${esc(c.short)}
      </button>`).join("");
    $("#stateControl").classList.toggle("is-dim", !(state.country === "us" || state.country === "best"));
    $("#provControl").classList.toggle("is-dim", !(state.country === "ca" || state.country === "best"));
  }

  function renderRate() {
    const cur = state.country === "best" ? "USD" : CMAP[state.country].cur;
    const r = state.fx.INR / state.fx[cur];
    const unit = cur === "VND" ? 10000 : cur === "KRW" ? 1000 : 1;  // "₫10,000 = ₹35.12" reads better than "₫1 = ₹0.0035"
    $("#rateText").innerHTML = `${esc(money(cur, unit))} = <strong>₹${(r * unit).toFixed(cur === "THB" || cur === "JPY" ? 3 : 2)}</strong>`;
    $("#rateDot").classList.toggle("is-live", state.fxLive);
    $("#ratePill").title = state.fxLive ? tr("Live mid-market rate") : tr("Rate from the last price update");
  }

  function renderRules() {
    $("#rulesTable").innerHTML = `
      <thead><tr><th>${tr("Country")}</th><th>${tr("Tax in shop price")}</th><th>${tr("Tourist refund")}</th><th>${tr("Notes")}</th></tr></thead>
      <tbody>
        <tr><td>🇮🇳 ${tr("India")}</td><td>${tr("18% GST included")}</td><td>—</td><td>${tr("MRP always includes GST")}</td></tr>
        ${COUNTRIES.map((c, i) => `<tr${extra(i >= ABROAD_SHOWN)}><td>${c.flag} ${esc(c.name)}</td>
          <td>${c.taxIncluded ? (c.taxText ? esc(c.taxText) : tr("{n}% {tax} included", { n: c.vat, tax: esc(c.taxName) })) : c.salesTax === "province" ? tr("GST/HST added at checkout (5–15% by province)") : tr("Sales tax added at checkout (0–10% by state)")}</td>
          <td>${c.refund ? `✅ ${tr("~{n}% of price", { n: Math.round((c.vat / (100 + c.vat)) * c.refund.share * 100 * 10) / 10 })}` : `❌ ${tr("None")}`}</td>
          <td>${esc(c.refundNote)}</td></tr>`).join("")}
      </tbody>`;
    $("#rulesMore").innerHTML = foldBtn(COUNTRIES.length - ABROAD_SHOWN);
  }

  // One line at the top of the settings panel that sums up what the prices assume
  function renderSettingsSummary() {
    const where = state.country === "best" ? `🌍 ${tr("cheapest country")}` : `${CMAP[state.country].flag} ${esc(CMAP[state.country].short)}`;
    const bits = [
      tr("Comparing with {where}", { where }),
      `${esc(payInfo(state.pay).label)} ${state.forexFee}%`,
      state.refund ? tr("tourist refunds on") : tr("tourist refunds off"),
      state.customs ? tr("customs duty on") : tr("customs duty off"),
    ];
    if (state.bank) bits.push(tr("bank offers on"));
    $("#settingsSum").innerHTML = bits.join(" · ");
  }

  function renderAll() {
    renderSettingsSummary();
    renderRate();
    renderCountryChips();
    renderStats();
    renderGrid();
    renderTray();
    renderBasketCount();
  }

  // ---------- Price history chart ----------
  async function loadHistory() {
    if (state.history) return state.history;
    try { state.history = await (await fetch("history.json", { cache: "no-cache" })).json(); }
    catch { state.history = {}; }
    return state.history;
  }
  function sparkSVG(series, cur) {
    if (!series || series.length < 2) return `<div class="spark__empty">${tr("Not enough history yet — we record a price every day, so this chart fills in over time.")}</div>`;
    const W = 320, H = 70, pad = 4;
    const vals = series.map((x) => x[1]);
    const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
    const pts = series.map((x, i) => `${(pad + (i * (W - 2 * pad)) / (series.length - 1)).toFixed(1)},${(H - pad - ((x[1] - min) * (H - 2 * pad)) / span).toFixed(1)}`).join(" ");
    const last = series[series.length - 1], first = series[0];
    const change = last[1] - first[1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${tr("Price history")}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="spark__meta"><span>${esc(first[0])}</span><span>${tr("Low {lo} · High {hi}", { lo: esc(money(cur, min)), hi: esc(money(cur, max)) })}</span><span class="${change < 0 ? "is-good" : change > 0 ? "is-bad" : ""}">${change === 0 ? tr("No change") : (change < 0 ? "↓ " : "↑ ") + esc(money(cur, Math.abs(change)))}</span></div>`;
  }
  async function fillHistory(p, v, cc) {
    const h = await loadHistory();
    const el = $("#historyBox");
    if (!el || el.dataset.key !== `${p.id}|${v.label}|${cc}`) return;
    const rows = [["in", `🇮🇳 ${tr("India")}`], [cc, `${CMAP[cc].flag} ${CMAP[cc].short}`]];
    el.innerHTML = rows.map(([c, name]) => `<div class="spark__row"><div class="spark__label">${esc(name)}</div>${sparkSVG(h[`${p.id}|${v.label}|${c}`], cinfo(c).cur)}</div>`).join("");
  }

  /** Link to a store page, labelled when it's an affiliate link (affiliate.js; none are while its "link" is empty). */
  const affiliateUrl = (url) => { const a = window.PB_AFFILIATE ? window.PB_AFFILIATE.wrap(url) : ""; return a ? safeUrl(a, "") : ""; };
  function storeLink(url, text) {
    const paid = affiliateUrl(url);
    return paid
      ? `<a href="${esc(safeUrl(paid))}" target="_blank" rel="noopener sponsored nofollow">${esc(text)} ↗</a> <small data-affiliate>${tr("(affiliate link)")}</small>`
      : `<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener">${esc(text)} ↗</a>`;
  }

  const paidNote = () => `<div class="row row--muted"><span>${tr("If you buy after using an affiliate link, we may earn a commission. It doesn't change the prices or which country we call cheapest.")} <a href="disclosure.html">${tr("How we make money")}</a></span><span></span></div>`;
  // The same button for every India store, paid link or not. Left out when the last check couldn't read the store (it may be closed).
  const hasStoreBtn = (e) => !!e && !e.stale && !!safeUrl(e.s, "") && !!host(e.s);
  function storeButton(e) {
    if (!hasStoreBtn(e)) return "";
    const paid = affiliateUrl(e.s);
    return `<div class="row"><span>${tr("Check stock")}${paid ? ` <small data-affiliate>${tr("(affiliate link)")}</small>` : ""}</span>
        <a class="btn" data-store href="${esc(safeUrl(paid || e.s))}" target="_blank" rel="noopener${paid ? " sponsored nofollow" : ""}">${tr("See it on {site}", { site: esc(host(e.s)) })} ↗</a></div>${paid ? paidNote() : ""}`;
  }

  // ---------- Detail sheet ----------
  let detail = null; // {id, cc}
  function srcRow(label, e) {
    if (!e || !e.s) return "";
    const h = host(e.s) + (/\/(in|ae|sg|uk|th(-en)?)(\/|$)/.exec(new URL(e.s).pathname)?.[0]?.replace(/\/$/, "") || "");
    const when = e.m ? ` · ${tr("entered by hand")}` : e.c ? ` · ${ago(e.c)}${e.stale ? ` ${tr("(last known)")}` : ""}` : "";
    return `<div class="row"><span>${esc(label)}</span><span>${storeLink(e.s, h)}${esc(when)}</span></div>`;
  }

  function detailHTML(p, cc) {
    const r = calc(p, variantIndex(p), cc);
    const t = r.t;
    const vi = r.vi;
    const tone = !t || Math.abs(r.diffPct) < 1 ? "verdict--even" : r.diff > 0 ? "verdict--us" : "verdict--in";
    const watched = !!state.watch[wkey(p, r.v)];
    const rank = [{ cc: "in", landed: r.inr, local: r.inr, cur: "INR" }, ...r.all.map((x) => ({ cc: x.cc, landed: x.landed, local: x.local, cur: x.c.cur, manual: x.e.m }))]
      .sort((a, b) => a.landed - b.landed);
    // the 4 cheapest countries, plus India and the country being compared wherever they rank
    const shown = new Set(["in", t && t.cc, ...rank.filter((x) => x.cc !== "in").slice(0, ABROAD_SHOWN).map((x) => x.cc)]);
    const compat = t ? compatFor(p, t.cc) : [];
    return `
      <div class="grabber"></div>
      ${mediaHTML(p, "media media--sheet", "", zoomBtn(p))}
      ${view3dLink(p)}
      <div class="sheet__head">
        <div>
          <div class="card__brand">${esc(p.brand)}</div>
          <h2 id="detailTitle">${esc(p.name)}</h2>
          ${taglineHTML(p)}
        </div>
        <div class="sheet__actions">
          <button class="icon-btn" data-act="share" aria-label="${tr("Share this comparison")}" title="${tr("Share")}">${I.share}</button>
          <button class="icon-btn${watched ? " is-on" : ""}" data-act="watch" aria-label="${tr("Watch price")}" title="${tr("Watch price")}">${I.heart}</button>
          <button class="icon-btn${state.compare.includes(p.id) ? " is-on" : ""}" data-act="compare" aria-pressed="${state.compare.includes(p.id)}" aria-label="${state.compare.includes(p.id) ? tr("Remove from comparison") : tr("Add to comparison")}" title="${tr("Compare")}">${state.compare.includes(p.id) ? I.check : I.plus}</button>
          <button class="icon-btn" data-close aria-label="${tr("Close")}">${I.close}</button>
        </div>
      </div>
      <div class="sharebar" id="shareBar" hidden></div>

      ${p.variants.length > 1 ? `<div class="variants" style="margin-bottom:14px">
        ${p.variants.map((x, j) => `<button class="variant" data-act="variant" data-v="${j}" aria-pressed="${j === vi}">${esc(x.label)}</button>`).join("")}
      </div>` : ""}

      <div class="breakdown breakdown--rank" data-fold>
        <div class="breakdown__title">🌍 ${tr("Where is it cheapest?")} <small>${tr("landed cost in ₹ · tap a country")}</small></div>
        ${rank.map((x, i) => {
          const ci = cinfo(x.cc);
          const sel = t && x.cc === t.cc;
          const d = x.cc === "in" ? "" : r.inr - x.landed;
          return `<button class="rank${sel ? " is-sel" : ""}${x.cc === "in" ? " is-india" : ""}" data-act="cc" data-cc="${x.cc}" ${x.cc === "in" ? "disabled" : ""}${extra(!shown.has(x.cc), rankOpen)}>
            <span class="rank__n">${i + 1}</span>
            <span class="rank__c">${ci.flag} ${esc(ci.short)}${x.manual ? ` <small>${tr("(manual)")}</small>` : ""}</span>
            <span class="rank__local">${esc(money(x.cur, x.local))}</span>
            <span class="rank__inr">${inr(x.landed)}</span>
            <span class="rank__d ${d > 0 ? "is-good" : d < 0 ? "is-bad" : ""}">${x.cc === "in" ? tr("India") : (d > 0 ? "−" : "+") + inr(Math.abs(d))}</span>
          </button>`;
        }).join("")}
        ${foldBtn(rank.filter((x) => !shown.has(x.cc)).length, rankOpen)}
      </div>

      ${waitHTML(r.v)}
      <p class="alertlink"><a href="p/${encodeURIComponent(p.id)}/#alerts">🔔 ${tr("Get an alert when the price drops")}</a></p>
      ${p.importBan ? `<div class="note note--ban"><span>⛔</span><span><b>${tr("Can't bring it home:")}</b> ${esc(BAN_TEXT())}</span></div>` : ""}
      ${t ? `
      <div class="big-verdict ${tone}">
        <strong>${Math.abs(r.diffPct) < 1 ? tr("≈ Same") : inr(Math.abs(r.diff))}</strong>
        <span>${Math.abs(r.diffPct) < 1 ? tr("No meaningful difference") : r.diff > 0 ? tr("cheaper in {where} ({pct})", { where: esc(t.c.name), pct: pct(r.diffPct) }) : tr("cheaper in India ({pct})", { pct: pct(-r.diffPct) })}</span>
      </div>

      <div class="breakdown">
        <div class="breakdown__title">${t.c.flag} ${tr("Buying in {where}", { where: esc(t.c.name) })} <small>${t.c.taxIncluded ? "" : esc(salesPlace(t.c).name || "")}</small></div>
        <div class="row"><span>${p.basis === "store" ? tr("Store price") : tr("List price")}${t.e.nt ? ` (${tr("tax-free")})` : t.c.taxIncluded ? (t.c.taxText ? ` (${esc(t.c.taxText)})` : ` (${tr("incl. {n}% {tax}", { n: t.c.vat, tax: esc(t.c.taxName) })})`) : ` (${tr("pre-tax")})`}</span><span>${esc(money(t.c.cur, t.local))}</span></div>
        ${t.e.nt ? "" : t.c.taxIncluded
          ? !t.c.vat ? "" : `<div class="row row--muted"><span>${tr("…of which {tax}", { tax: esc(t.c.taxName) })}</span><span>${esc(money(t.c.cur, t.vatPart))}</span></div>`
          : `<div class="row"><span>${t.c.salesTax === "province" ? "GST/HST" : tr("Sales tax")} (${salesRate(t.c)}%)</span><span>+ ${esc(money(t.c.cur, t.tax))}</span></div>`}
        ${t.refund ? `<div class="row"><span>${tr("Tourist {tax} refund", { tax: esc(t.c.taxName) })}</span><span class="is-good">− ${esc(money(t.c.cur, t.refund))}</span></div>` : ""}
        ${t.refundBlocked ? `<div class="row row--muted"><span>${tr("Below the minimum spend for a tourist refund")}</span><span></span></div>` : ""}
        <div class="row"><span>${tr("You pay")}</span><span>${esc(money(t.c.cur, t.netLocal))}</span></div>
        <div class="row row--muted"><span>${tr("Rate")} ${esc(money(t.c.cur, 1))} = ₹${(state.fx.INR / state.fx[t.c.cur]).toFixed(2)}${state.forexFee ? ` + ${state.forexFee}% (${esc(payInfo(state.pay).label.toLowerCase())})` : ""}</span><span>× ${t.rate.toFixed(2)}</span></div>
        <div class="row"><span>${tr("In rupees")}</span><span>${inr(t.netInr)}</span></div>
        ${state.customs ? `<div class="row"><span>${dutyLabel(p)}</span><span>+ ${inr(t.duty)}</span></div>` : ""}
        <div class="row row--total"><span>${state.customs ? tr("Landed cost in India") : tr("Total cost")}</span><span>${inr(t.landed)}</span></div>
      </div>` : `<div class="note"><span>ℹ️</span><span>${tr("No foreign price to compare for this variant.")}</span></div>`}

      <div class="breakdown">
        <div class="breakdown__title">🇮🇳 ${tr("Buying in India")} <small>${p.basis === "store" ? tr("store price incl. GST") : tr("MRP incl. GST")}</small></div>
        <div class="row"><span>${tr("Base price (excl. GST)")}</span><span>${inr(r.inBase)}</span></div>
        <div class="row"><span>GST (${p.gst}%)</span><span>+ ${inr(r.gstAmt)}</span></div>
        <div class="row ${r.cb ? "" : "row--total"}"><span>${p.basis === "store" ? tr("Store price") : tr("MRP")}</span><span>${inr(r.inList)}</span></div>
        ${cashbackOk(p, r.inList) ? `<div class="row"><span>💳 ${tr("Instant cashback with {banks} cards", { banks: esc(p.cb.banks.join(", ")) })}${r.cb ? "" : ` <small>${tr("(switch on “Count Indian bank offers” to use it)")}</small>`}</span><span class="is-good">− ${inr(p.cb.a)}</span></div>` : ""}
        ${r.cb ? `<div class="row row--total"><span>${tr("With bank offer")}</span><span>${inr(r.inr)}</span></div>` : ""}
        ${r.v.p.in.sale ? `<div class="row"><span>💳 ${tr("On sale right now (official store)")}</span><span class="is-good">${inr(r.v.p.in.sale)}</span></div>` : ""}
        ${r.v.p.in.l ? `<div class="row row--muted"><span>${tr("MRP")}</span><span>${inr(r.v.p.in.l)}</span></div>` : ""}
        ${storeButton(r.v.p.in)}
      </div>

      ${compat.length ? `<div class="breakdown">
        <div class="breakdown__title">🔌 ${tr("Will it work in India?")} <small>${tr("{where} model", { where: `${t.c.flag} ${esc(t.c.short)}` })}</small></div>
        ${compat.map((x) => `<div class="compat compat--${x.level}"><span>${x.level === "ok" ? "✅" : x.level === "no" ? "⛔" : "⚠️"}</span><span>${esc(x.text)}</span></div>`).join("")}
      </div>` : ""}

      ${t ? `<div class="breakdown">
        <div class="breakdown__title">📈 ${tr("Price history")} <small>${tr("official store price")}</small></div>
        <div class="spark-box" id="historyBox" data-key="${esc(`${p.id}|${r.v.label}|${t.cc}`)}"><div class="spark__empty">${tr("Loading…")}</div></div>
      </div>` : ""}

      ${(p.offers && p.offers.length) ? `<div class="breakdown">
        <div class="breakdown__title">🏷️ ${tr("Offers in India")}</div>
        ${p.offers.map((o) => `<div class="row"><span>${esc(o.text)}</span><span>${o.url ? storeLink(o.url, host(o.url)) : ""}</span></div>`).join("")}
      </div>` : ""}

      <div class="breakdown">
        <div class="breakdown__title">🔗 ${tr("Price sources")} ${badgeHTML([r.v.p.in, t && t.e])}</div>
        ${!hasStoreBtn(r.v.p.in) && affiliateUrl(r.v.p.in.s) ? paidNote() : ""}
        ${srcRow(tr("India price"), r.v.p.in)}
        ${t ? srcRow(tr("{where} price", { where: t.c.short }), t.e) : ""}
        ${p.basis === "store" ? `<div class="row row--muted"><span>${tr("Compared on the current selling price at each official store")}</span><span></span></div>` : ""}
        ${t && t.e.l ? `<div class="row row--muted"><span>${tr("{where} list price", { where: esc(t.c.short) })}</span><span>${esc(money(t.c.cur, t.e.l))}</span></div>` : ""}
        ${t && t.e.sale ? `<div class="row row--muted"><span>${tr("{where} sale price right now", { where: esc(t.c.short) })}</span><span>${esc(money(t.c.cur, t.e.sale))}</span></div>` : ""}
        ${t && t.e.oos ? `<div class="row row--muted"><span>⚠️ ${tr("Currently out of stock in {where}", { where: esc(t.c.short) })}</span><span></span></div>` : ""}
        ${(t && t.e.m) || r.v.p.in.m ? `<div class="row row--muted"><span>${tr("Prices marked “entered by hand” aren't checked automatically — confirm with the store before buying.")}</span><span></span></div>` : ""}
      </div>

      ${cashbackOk(p, r.inList) ? `<div class="note"><span>💳</span><span><b>${tr("Bank offer:")}</b> ${tr("{amt} instant cashback on the official store with {banks} cards (orders of {min}+; limits per card apply). Read {when} from {link} — offers change often, so check before you buy.", { amt: inr(p.cb.a), banks: esc(p.cb.banks.join(", ")), min: inr(p.cb.min || 0), when: ago(p.cb.c), link: storeLink(p.cb.s, host(p.cb.s)) })}</span></div>` : ""}
      ${t ? `<div class="note note--refund"><span>🧾</span><span>${t.e.nt ? tr("This item is sold without tax here, so there's no tourist refund to claim.") : esc(t.c.refundNote)}</span></div>` : ""}
      ${t ? `<div class="note"><span>💱</span><span><b>${tr("Paying abroad:")}</b> ${esc(tr(D.payTips))}</span></div>` : ""}
      ${p.note ? `<div class="note"><span>💡</span><span><b>${tr("Good to know:")}</b> ${esc(p.note)}</span></div>` : ""}
      ${t && !p.importBan && !state.customs && dutyOn(p, t.netInr) ? `<div class="note"><span>🧳</span><span><b>${tr("Carrying it home?")}</b> ${p.customs === "tv" ? tr("TVs get no duty-free allowance — with customs duty it would cost about {amt}.", { amt: inr(t.netInr + dutyOn(p, t.netInr)) }) : tr("This is above the {allow} duty-free allowance — with customs duty it would cost about {amt}.", { allow: inr(D.customs.allowanceInr), amt: inr(t.netInr + dutyOn(p, t.netInr)) })}</span></div>` : ""}

      ${t && !p.importBan ? `<div class="sheet__cta"><button class="btn btn--primary btn--block" data-act="basket">${I.bag} ${tr("Add to trip basket")} (${t.c.flag} ${esc(t.c.short)})</button></div>` : ""}
    `;
  }

  function openDetail(id, cc) {
    const p = PRODUCTS.find((x) => x.id === id);
    if (!p) return;
    const r = calc(p);
    const target = cc || (state.country === "best" ? r.best && r.best.cc : state.country);
    detail = { id, cc: target || "best" };
    $("#detailBody").innerHTML = detailHTML(p, detail.cc);
    const dlg = $("#detailDialog");
    if (!dlg.open) dlg.showModal();
    const v = p.variants[variantIndex(p)];
    if (detail.cc && CMAP[detail.cc]) fillHistory(p, v, detail.cc);
    setHash(p, v, detail.cc);
  }

  // ---------- Share links ----------
  function shareURL(p, v, cc) {
    const u = new URL(location.href);
    u.hash = `p=${encodeURIComponent(p.id)}&v=${encodeURIComponent(v.label)}${cc && cc !== "best" ? `&c=${cc}` : ""}`;
    return u.toString();
  }
  function setHash(p, v, cc) {
    try { history.replaceState(null, "", shareURL(p, v, cc)); } catch { /* ignore */ }
  }
  function clearHash() {
    try { history.replaceState(null, "", location.pathname + location.search); } catch { /* ignore */ }
  }
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    const id = h.get("p");
    if (!id) return;
    const p = PRODUCTS.find((x) => x.id === id);
    if (!p) return;
    const vi = p.variants.findIndex((v) => v.label === h.get("v"));
    if (vi >= 0) state.variant[id] = vi;
    const cc = h.get("c");
    openDetail(id, CMAP[cc] ? cc : undefined);
  }
  // Shared links point at the product's own page (/p/<id>/), so WhatsApp & co. show its photo and price;
  // that page forwards visitors to this exact view (variant + country) via the #v=…&c=… part.
  function sharePageURL(p, v, cc) {
    return `${location.origin}/p/${encodeURIComponent(p.id)}/#v=${encodeURIComponent(v.label)}${cc && cc !== "best" ? `&c=${cc}` : ""}`;
  }
  function shareInfo(p) {
    const r = calc(p, variantIndex(p), detail.cc);
    const url = sharePageURL(p, r.v, detail.cc);
    const text = r.t
      ? `${p.name} ${r.v.label}: ${inr(r.inr)} in India vs ${inr(r.t.landed)} in ${r.t.c.short} — ${r.diff > 0 ? `save ${inr(r.diff)}` : `India is ${inr(-r.diff)} cheaper`}.`
      : `${p.name} price in India vs abroad`;
    return { url, text, title: `${p.name} — PriceBridge` };
  }
  // ---------- Buy now or wait? (facts worked out by the price bot: v.w = {lv, f: [...]}) ----------
  const LOCALE = { en: "en-IN", hi: "hi-IN", te: "te-IN" };
  function locale() { return LOCALE[L.lang()] || "en-IN"; }
  function day(iso) {
    const d = new Date(String(iso).slice(0, 10) + "T00:00:00Z");
    return isNaN(d) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function monthName(m) {
    return new Date(Date.UTC(2026, m - 1, 1)).toLocaleDateString(locale(), { month: "long", timeZone: "UTC" });
  }
  function monthsText(ms) {
    const names = ms.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12).map(monthName);
    return names.length > 1 ? tr("{a} or {b}", { a: names.slice(0, -1).join(", "), b: names[names.length - 1] }) : names[0] || "";
  }
  function waitFact(f) {
    const num = (n) => typeof n === "number" && isFinite(n) && n >= 0 && n < 1e8;
    const date = esc(day(f.since));
    switch (f.k) {
      case "flat": return tr("The India price hasn't changed since {date}, when we started tracking it.", { date });
      case "low": return num(f.was) ? tr("The India price is the lowest we've seen since {date} (it was up to {was}).", { date, was: inr(f.was) }) : "";
      case "above":
        if (!num(f.by)) return "";
        return f.on === f.since
          ? tr("The India price is {by} more than when we started tracking it on {date}, so it may come down again.", { by: inr(f.by), date })
          : tr("The India price is {by} more than on {on}, the lowest since we started tracking it on {date}, so it may come down again.", { by: inr(f.by), on: esc(day(f.on)), date });
      case "range": return num(f.lo) && num(f.hi) ? tr("Since {date} the India price has been between {lo} and {hi}.", { date, lo: inr(f.lo), hi: inr(f.hi) }) : "";
      default: {
        if (!Array.isArray(f.months) || !/^\d{4}-\d{2}$/.test(String(f.when))) return "";
        const vars = { brand: esc(f.brand), line: esc(f.line), months: esc(monthsText(f.months)) };
        const wm = Number(f.when.slice(5)), wy = f.when.slice(0, 4);
        const when = esc(`${f.k === "later" ? monthName(wm) : monthsText(f.months.filter((m) => m >= wm))} ${wy}`);
        if (f.k === "season") return tr("{brand} usually announces new {line} in {months}. This is that time of year, so check whether a new model has just been announced.", vars);
        if (f.k === "soon") return tr(f.n === 1
          ? "{brand} usually announces new {line} in {months}: the next ones are likely in {when}, about a month away. A new model could be worth waiting for, or bring this one's price down."
          : "{brand} usually announces new {line} in {months}: the next ones are likely in {when}, about {n} months away. A new model could be worth waiting for, or bring this one's price down.", { ...vars, when, n: Number(f.n) || 2 });
        if (f.k === "next") return tr("{brand} usually announces new {line} in {months}; the next ones are likely in {when}.", { ...vars, when });
        if (f.k === "later") return tr("{brand} usually announces new {line} in {months}, so the next ones aren't expected before {when}.", { ...vars, when });
        return "";
      }
    }
  }
  function waitHTML(v) {
    const w = v && v.w;
    if (!w || !Array.isArray(w.f)) return "";
    const head = { wait: tr("Consider waiting"), buy: tr("Fine to buy now"), hold: tr("Nothing to wait for on price") }[w.lv];
    const facts = w.f.map(waitFact).filter(Boolean);
    if (!head || !facts.length) return "";
    return `<div class="waitbox waitbox--${w.lv}" id="waitBox">
        <div class="waitbox__title">⏳ ${tr("Buy now or wait?")} <b>${head}</b></div>
        <ul>${facts.map((t) => `<li>${t}</li>`).join("")}</ul>
      </div>`;
  }

  // ---------- Share card (a picture of the comparison; drawn by sharecard.js) ----------
  function cardData(p) {
    if (p.notInIndia || !window.PB_SHARECARD) return null;
    const r = calc(p, variantIndex(p), detail ? detail.cc : "best");
    if (!r.t || !isFinite(r.inr) || !isFinite(r.t.landed)) return null;
    const where = r.t.c.short;
    const parts = ["local tax"];
    if (state.refund) parts.push("the tourist refund");
    parts.push(`a ${state.forexFee}% card fee`);
    if (state.customs) parts.push("Indian customs duty");
    const listed = parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
    const gen = P.generatedAt ? new Date(P.generatedAt) : null;
    return {
      brand: p.brand, name: p.name, label: r.v.label, india: inr(r.inr), where, abroad: inr(r.t.landed),
      abroadLocal: money(r.t.c.cur, r.t.local), save: r.diff,
      verdict: r.diff > 0 ? `Save ${inr(r.diff)} by buying in ${where}` : `${inr(-r.diff)} cheaper in India`,
      note: `${where} price in rupees counts ${listed}${state.customs ? "" : "; Indian customs duty not included"}.`,
      checked: gen && !isNaN(gen) ? `Prices of ${gen.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : "",
    };
  }
  async function shareCardFile(p) {
    const d = cardData(p);
    if (!d) return null;
    const img = $("#detailBody .media--sheet img");
    const blob = await window.PB_SHARECARD.make(d, img);
    return new File([blob], `${p.id}-pricebridge.png`, { type: "image/png" });
  }
  async function saveCard(p) {
    try {
      const f = await shareCardFile(p);
      if (!f) return toast(tr("No picture for this one — share the link instead"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      toast(tr("Picture saved — share it on WhatsApp or Instagram"));
    } catch { toast(tr("Couldn't make the picture — share the link instead")); }
  }
  async function copyShare(p) {
    const { url, text } = shareInfo(p);
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast(tr("Link copied — paste it in WhatsApp or anywhere")); }
    catch { prompt(tr("Copy this link:"), url); }
  }
  async function share(p) {
    const info = shareInfo(p);
    // Phones & tablets: the system share sheet (WhatsApp, Telegram, Messages…)
    // Phones send a picture of the comparison with the link as its caption, when the share sheet takes files.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      let data = info;
      try {
        const f = await shareCardFile(p);
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) data = { files: [f], text: `${info.text} ${info.url}`, title: info.title };
      } catch { /* no picture: share the link */ }
      try { await navigator.share(data); return; }
      catch (e) { if (!(e && e.name === "NotAllowedError")) return; }   // cancelled; or too slow for the tap, so offer the buttons
    }
    // Computers: a row of share targets under the title
    const bar = $("#shareBar");
    if (!bar) return copyShare(p);
    if (!bar.hidden) { bar.hidden = true; return; }
    const msg = encodeURIComponent(`${info.text} ${info.url}`);
    bar.innerHTML = `
      <a class="sharebar__btn sharebar__btn--wa" href="https://wa.me/?text=${msg}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="sharebar__btn" href="https://t.me/share/url?url=${encodeURIComponent(info.url)}&text=${encodeURIComponent(info.text)}" target="_blank" rel="noopener">Telegram</a>
      <a class="sharebar__btn" href="https://x.com/intent/post?text=${msg}" target="_blank" rel="noopener">X</a>
      <a class="sharebar__btn" href="mailto:?subject=${encodeURIComponent(info.title)}&body=${msg}">${tr("Email")}</a>
      <button class="sharebar__btn" type="button" data-act="copylink">${tr("Copy link")}</button>
      ${cardData(p) ? `<button class="sharebar__btn" type="button" data-act="savecard">🖼️ ${tr("Save picture")}</button>` : ""}
      ${navigator.share ? `<button class="sharebar__btn" type="button" data-act="nativeshare">${tr("More…")}</button>` : ""}`;
    bar.hidden = false;
  }

  // ---------- Compare ----------
  function toggleCompare(id) {
    const i = state.compare.indexOf(id);
    if (i >= 0) state.compare.splice(i, 1);
    else {
      if (state.compare.length >= 4) return toast(tr("You can compare up to 4 products"));
      state.compare.push(id);
    }
    renderGrid();
    renderTray();
  }
  function renderTray() {
    $("#tray").hidden = !state.compare.length;
    $("#trayCount").textContent = `(${state.compare.length})`;
    $("#trayItems").innerHTML = state.compare.map((id) => {
      const p = PRODUCTS.find((x) => x.id === id);
      return `<span class="tray__item">${esc(p.name)}<button data-remove="${id}" aria-label="${tr("Remove")} ${esc(p.name)}">×</button></span>`;
    }).join("");
  }
  function openCompare() {
    if (state.compare.length < 2) return toast(tr("Add at least 2 products to compare"));
    const rows = state.compare.map((id) => calc(PRODUCTS.find((x) => x.id === id)));
    const cell = (r, cc) => {
      const x = r.all.find((a) => a.cc === cc);
      if (!x) return `<td class="is-na">—</td>`;
      const isBest = r.best && r.best.cc === cc;
      return `<td class="${isBest ? "is-good" : ""}">${inr(x.landed)}${isBest ? " ★" : ""}</td>`;
    };
    // countries that are cheapest for one of the products come first, so a ★ is never hidden
    const wins = (c) => rows.some((r) => r.best && r.best.cc === c.code);
    const list = COUNTRIES.filter((c) => rows.some((r) => r.all.some((a) => a.cc === c.code))).sort((a, b) => wins(b) - wins(a));
    const first = Math.max(ABROAD_SHOWN, list.filter(wins).length);
    $("#compareBody").innerHTML = `
      <div class="grabber"></div>
      <div class="sheet__head">
        <div><h2 id="compareTitle">${tr("Side-by-side comparison")}</h2>
        <div class="price__sub">${tr("Landed cost in ₹")}${state.refund ? ` · ${tr("with tourist refunds")}` : ""}${state.customs ? ` · ${tr("incl. customs")}` : ""} · ★ ${tr("cheapest")}</div></div>
        <div class="sheet__actions"><button class="icon-btn" data-close aria-label="${tr("Close")}">${I.close}</button></div>
      </div>
      <div data-fold><div class="table-wrap">
        <table class="cmp">
          <thead><tr><th></th>${rows.map((r) => `<th>${esc(r.p.name)}<br><small style="font-weight:500;color:var(--text-3)">${esc(r.v.label)}</small></th>`).join("")}</tr></thead>
          <tbody>
            <tr class="strong"><td>🇮🇳 ${tr("India")}</td>${rows.map((r) => `<td>${inr(r.inr)}</td>`).join("")}</tr>
            ${list.map((c, i) => `<tr${extra(i >= first)}><td>${c.flag} ${esc(c.short)}</td>${rows.map((r) => cell(r, c.code)).join("")}</tr>`).join("")}
            <tr class="strong"><td>${tr("Best saving")}</td>${rows.map((r) => r.best ? `<td class="${r.inr - r.best.landed > 0 ? "is-good" : "is-bad"}">${r.inr - r.best.landed > 0 ? "" : "−"}${inr(Math.abs(r.inr - r.best.landed))}<br><small>${r.best.c.flag} ${esc(r.best.c.short)}</small></td>` : "<td>—</td>").join("")}</tr>
          </tbody>
        </table>
      </div>${foldBtn(list.length - first)}</div>`;
    $("#compareDialog").showModal();
  }

  // ---------- Trip basket ----------
  function addToBasket(p, vi, cc) {
    const r = calc(p, vi, cc);
    if (!r.t) return toast(tr("No foreign price to add"));
    if (p.importBan) return toast(tr("Drones can't be brought into India — not added"));
    state.basket.push({ id: p.id, label: r.v.label, cc: r.t.cc });
    store.set("basket", state.basket);
    renderBasketCount();
    toast(tr("Added {name} ({where}) to your trip basket", { name: p.name, where: `${r.t.c.flag} ${r.t.c.short}` }));
  }
  function renderBasketCount() {
    const n = state.basket.length;
    const el = $("#basketCount");
    el.hidden = !n;
    el.textContent = n;
  }
  function basketLines() {
    return state.basket.map((b, i) => {
      const p = PRODUCTS.find((x) => x.id === b.id);
      if (!p) return null;
      const vi = Math.max(0, p.variants.findIndex((v) => v.label === b.label));
      const v = p.variants[vi];
      const saveCustoms = state.customs;
      state.customs = false; // basket applies customs to the whole trip, not per item
      const x = calcCountry(p, v, b.cc);
      state.customs = saveCustoms;
      return x ? { i, b, p, v, x, inrPrice: v.p.in.a - bankCut(p, v.p.in.a) } : null;
    }).filter(Boolean);
  }
  function basketHTML() {
    const lines = basketLines();
    const abroad = lines.reduce((s, l) => s + l.x.netInr, 0);
    const india = lines.reduce((s, l) => s + l.inrPrice, 0);
    const allowance = D.customs.allowanceInr * state.travellers;
    // One new laptop per adult is duty-free (the dearest ones here); TVs get no allowance at all
    const laptops = lines.filter((l) => l.p.customs === "laptop").map((l) => l.x.netInr).sort((a, b) => b - a);
    const freeLaptops = laptops.slice(0, state.travellers).reduce((s, n) => s + n, 0);
    const tvs = lines.filter((l) => l.p.customs === "tv").reduce((s, l) => s + l.x.netInr, 0);
    const pool = abroad - freeLaptops - tvs;                      // what the allowance is used on
    const dutiable = Math.max(0, pool - allowance) + tvs;
    const duty = (dutiable * D.customs.dutyRate) / 100;
    const total = abroad + duty;
    const save = india - total;
    return `
      <div class="grabber"></div>
      <div class="sheet__head">
        <div><h2 id="basketTitle">🧳 ${tr("Trip basket")}</h2><div class="price__sub">${tr("Everything you plan to bring home — duty is worked out on the total")}</div></div>
        <div class="sheet__actions"><button class="icon-btn" data-close aria-label="${tr("Close")}">${I.close}</button></div>
      </div>
      ${!lines.length ? `<div class="empty"><div class="empty__icon">🛍️</div><h3>${tr("Your basket is empty")}</h3><p>${tr("Use the bag button on any product to add it with the country you'd buy it in.")}</p></div>` : `
      <div class="basket">
        ${lines.map((l) => `
          <div class="bline">
            <div class="bline__main">
              <div class="bline__name">${esc(l.p.name)} <small>${esc(l.v.label)}</small></div>
              <select class="bline__cc" data-bi="${l.i}" aria-label="${tr("Country for")} ${esc(l.p.name)}">
                ${COUNTRIES.filter((c) => l.v.p[c.code]).map((c) => `<option value="${c.code}" ${c.code === l.b.cc ? "selected" : ""}>${c.flag} ${esc(c.short)} — ${esc(money(c.cur, l.v.p[c.code].a))}</option>`).join("")}
              </select>
            </div>
            <div class="bline__price"><b>${inr(l.x.netInr)}</b><small>${tr("India")} ${inr(l.inrPrice)}</small></div>
            <button class="mini-btn" data-bremove="${l.i}" aria-label="${tr("Remove")}">${I.close}</button>
          </div>`).join("")}
      </div>
      <div class="breakdown">
        <div class="row"><span>${tr("Adults travelling (each gets {allow} duty-free)", { allow: inr(D.customs.allowanceInr) })}</span>
          <span class="stepper"><button data-trav="-1" aria-label="${tr("Fewer travellers")}">−</button><b>${state.travellers}</b><button data-trav="1" aria-label="${tr("More travellers")}">+</button></span></div>
        <div class="row"><span>${state.refund ? tr("Bought abroad (after tax & refunds)") : tr("Bought abroad (after tax)")}</span><span>${inr(abroad)}</span></div>
        ${freeLaptops ? `<div class="row row--muted"><span>${tr("New laptops, duty-free (one per adult)")}</span><span>− ${inr(freeLaptops)}</span></div>` : ""}
        <div class="row row--muted"><span>${tr("Duty-free allowance")}${tvs ? ` (${tr("not for TVs")})` : ""}</span><span>− ${inr(Math.min(pool, allowance))}</span></div>
        <div class="row"><span>${tr("Customs duty ({n}% on {amt})", { n: D.customs.dutyRate, amt: inr(dutiable) })}</span><span>+ ${inr(duty)}</span></div>
        <div class="row row--total"><span>${tr("Total landed cost")}</span><span>${inr(total)}</span></div>
        <div class="row"><span>${state.bank ? tr("Same items bought in India (with bank offers)") : tr("Same items bought in India")}</span><span>${inr(india)}</span></div>
      </div>
      <div class="big-verdict ${save > 0 ? "verdict--us" : "verdict--in"}">
        <strong>${inr(Math.abs(save))}</strong>
        <span>${save > 0 ? tr("saved by buying abroad") : tr("cheaper to buy everything in India")}</span>
      </div>
      <div class="note"><span>ℹ️</span><span>${tr("Each adult's allowance only covers goods in their own baggage, and one person's allowance can't be pooled. Declare items above the allowance at the red channel. Laptops and phones in use are usually treated as personal effects — rules are simplified here.")}</span></div>
      ${askHTML(lines)}
      <div class="sheet__cta"><button class="btn btn--ghost btn--block" data-bclear>${tr("Empty basket")}</button></div>`}
    `;
  }

  // ---------- Ask someone abroad: the basket as a message to send ----------
  // They live there, so no tourist refund. "Worth paying up to" is the shelf price at which it stops being cheaper than India.
  let askCc = null, askOpen = false;
  function askLine(l, n) {
    const { c, local, gross, rate } = l.x, perLocal = (gross / local) * rate;         // rupees for each 1 on the price tag, tax and card fee in
    const limit = Math.floor(l.inrPrice / perLocal);
    const out = [`${n}. ${l.p.brand && !l.p.name.toLowerCase().includes(l.p.brand.toLowerCase()) ? `${l.p.brand} ` : ""}${l.p.name}${l.v.label === "Standard" ? "" : `, ${l.v.label}`}`,
      `   ${tr("Price there: {amt}", { amt: money(c.cur, local) })}${c.taxIncluded || l.x.e.nt ? "" : ` ${tr("+ sales tax")}`}`];
    out.push(`   ${limit > local ? tr("Worth it up to: {amt}", { amt: money(c.cur, limit) }) : tr("Just to know: it's cheaper in India right now")}`);
    if (compatFor(l.p, c.code).some((x) => x.level === "no")) out.push(`   ⚠️ ${tr("Please ask me before buying: this one may not work in India")}`);
    const url = safeUrl(l.x.e.s, "");
    if (url) out.push(`   ${url}`);
    return out.join("\n");
  }
  function askMessage(lines) {
    const picked = lines.filter((l) => l.b.cc === askCc);
    return [tr("Hi! Could you buy this for me in {where} and bring it to India?", { where: L.lang() === "en" && /^U[SK]$/.test(CMAP[askCc].short) ? `the ${CMAP[askCc].short}` : CMAP[askCc].short }), "",
      ...picked.map((l, i) => askLine(l, i + 1)), "",
      tr("Please keep the bill. I'll pay you back."), tr("Prices compared on {link}", { link: "https://pricebridge.co.in" })].join("\n");
  }
  function askHTML(lines) {
    const ccs = [...new Set(lines.map((l) => l.b.cc))];
    if (!ccs.includes(askCc)) askCc = ccs[0];
    const msg = askMessage(lines);
    return `<details class="ask" id="askBox"${askOpen ? " open" : ""}>
        <summary>💬 ${tr("Ask someone abroad to buy it")}</summary>
        ${ccs.length > 1 ? `<div class="ask__cc"><label for="askCc">${tr("They live in")}</label><select id="askCc">${ccs.map((cc) => `<option value="${cc}" ${cc === askCc ? "selected" : ""}>${CMAP[cc].flag} ${esc(CMAP[cc].short)}</option>`).join("")}</select></div>` : ""}
        <label class="ask__label" for="askText">${tr("Your message (you can change it)")}</label>
        <textarea id="askText" rows="10" maxlength="4000" spellcheck="false">${esc(msg)}</textarea>
        <div class="ask__btns"><a class="btn btn--primary" id="askSend" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${tr("Send on WhatsApp")}</a>
          <button class="btn btn--ghost" type="button" data-askcopy>${tr("Copy message")}</button></div>
        <small>${tr("Limits count local tax and your card fee, but not a tourist refund (people who live there can't claim it) or Indian customs duty.")}</small>
      </details>`;
  }
  function openBasket() {
    $("#basketBody").innerHTML = basketHTML();
    const d = $("#basketDialog");
    if (!d.open) d.showModal();
  }

  // ---------- Toast ----------
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("is-show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("is-show"), 2800);
  }

  // ---------- Live exchange rates ----------
  async function fetchRates() {
    const cached = store.get("fx", null);
    if (cached && cached.r && Date.now() - cached.t < 6 * 3600e3) applyRates(Object.fromEntries(Object.entries(cached.r).filter(([, n]) => fxOk(n))));
    try {
      const json = await (await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" })).json();
      if (json && json.rates && json.rates.INR) {
        const r = {};
        for (const k of Object.keys(D.fallbackFx)) if (fxOk(json.rates[k])) r[k] = json.rates[k];
        store.set("fx", { r, t: Date.now() });
        applyRates(r);
      }
    } catch { renderRate(); }
  }
  function applyRates(r) {
    Object.assign(state.fx, r);
    state.fxLive = true;
    renderAll();
  }

  // ---------- Theme ----------
  function initTheme() {
    const saved = store.get("theme", null);
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = saved || sys;
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("theme", next);
    });
  }

  // ---------- Watch alerts on return ----------
  function checkWatchDrops() {
    const drops = [];
    for (const p of PRODUCTS) for (let vi = 0; vi < p.variants.length; vi++) {
      if (!state.watch[wkey(p, p.variants[vi])]) continue;
      const d = watchDrop(calc(p, vi));
      if (d) drops.push(`${p.name}: ${d}`);
    }
    if (drops.length) setTimeout(() => toast(`🔔 ${tr(drops.length > 1 ? "Price drop on {n} watched items" : "Price drop on {n} watched item", { n: drops.length })} — ${drops[0]}`), 900);
  }

  // ---------- Payment method picker ----------
  function syncPay() {
    const pm = $("#payMethod");
    pm.innerHTML = PAY.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}${m.fee === null ? "" : ` — ${m.fee}%`}</option>`).join("");
    pm.value = state.pay;
    $("#forexInput").value = state.forexFee;
    $("#payHint").textContent = payInfo(state.pay).hint;
  }

  // ---------- Language (English / हिन्दी) ----------
  function renderLang() {
    $("#langSelect").value = L.lang();
  }
  function switchLang(to) {
    L.set(to);
    L.apply(document);
    applyLangData();
    renderLang();
    syncPay();
    renderChips();
    renderRules();
    renderAll();
    renderFreshness();
    if (detail && $("#detailDialog").open) openDetail(detail.id, detail.cc);
    if ($("#basketDialog").open) openBasket();
    if ($("#compareDialog").open) openCompare();
  }

  // ---------- Events ----------
  function bind() {
    const sel = $("#stateSelect");
    sel.innerHTML = D.usStates.map((s) => `<option value="${s.code}">${esc(s.name)} — ${s.rate}%</option>`).join("");
    sel.value = state.stateCode;
    sel.addEventListener("change", () => { state.stateCode = sel.value; store.set("state", sel.value); renderAll(); });
    const ps = $("#provSelect");
    ps.innerHTML = D.caProvinces.map((s) => `<option value="${s.code}">${esc(s.name)} — ${s.rate}%</option>`).join("");
    ps.value = state.provCode;
    ps.addEventListener("change", () => { state.provCode = ps.value; store.set("prov", ps.value); renderAll(); });

    const pm = $("#payMethod");
    const fi = $("#forexInput");
    syncPay();
    pm.addEventListener("change", () => {
      state.pay = pm.value;
      if (payInfo(state.pay).fee !== null) state.forexFee = payInfo(state.pay).fee;
      store.set("pay", state.pay); store.set("forex", state.forexFee);
      syncPay(); renderAll();
    });
    fi.addEventListener("input", () => {
      state.forexFee = Math.min(20, Math.max(0, parseFloat(fi.value) || 0));
      state.pay = "custom";
      pm.value = "custom"; $("#payHint").textContent = payInfo("custom").hint;
      store.set("pay", state.pay); store.set("forex", state.forexFee);
      renderAll();
    });

    renderLang();
    $("#langSelect").addEventListener("change", (e) => switchLang(e.target.value));

    const bt = $("#bankToggle");
    bt.checked = state.bank;
    bt.addEventListener("change", () => { state.bank = bt.checked; store.set("bank", bt.checked); renderAll(); });

    const ct = $("#customsToggle");
    ct.checked = state.customs;
    ct.addEventListener("change", () => { state.customs = ct.checked; store.set("customs", ct.checked); renderAll(); });

    const rt = $("#refundToggle");
    rt.checked = state.refund;
    rt.addEventListener("change", () => { state.refund = rt.checked; store.set("refund", rt.checked); renderAll(); });

    // After a filter changes, bring the start of the product list back into view, just under the
    // sticky filter bar — but only if the reader had scrolled past it (otherwise leave the page alone).
    const showGridTop = () => {
      const barBottom = $("#filterbar").getBoundingClientRect().bottom;
      const top = $("#grid").getBoundingClientRect().top - barBottom - 12;
      if (top >= 0) return;
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: Math.max(0, scrollY + top), behavior: smooth ? "smooth" : "auto" });
    };
    const so = $("#sortSelect");
    so.value = state.sort;
    so.addEventListener("change", () => { state.sort = so.value; store.set("sort", so.value); state.shown = PAGE; renderGrid(); showGridTop(); });

    const si = $("#search");
    let st;
    si.addEventListener("input", () => { clearTimeout(st); st = setTimeout(() => { state.query = si.value; state.shown = PAGE; renderGrid(); showGridTop(); }, 120); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); si.focus(); }
    });

    $("#countryChips").addEventListener("click", (e) => {
      const b = e.target.closest(".cchip");
      if (!b) return;
      state.country = b.dataset.cc;
      store.set("country", state.country);
      state.shown = PAGE;
      renderAll();
    });
    $("#regionTabs").addEventListener("click", (e) => {
      const b = e.target.closest(".rtab");
      if (!b) return;
      if (b.dataset.region === "best") {
        uiRegion = null;
        state.country = "best";
        store.set("country", state.country);
        state.shown = PAGE;
        return renderAll();
      }
      uiRegion = uiRegion === b.dataset.region && state.country === "best" ? null : b.dataset.region;  // tap again to close
      renderCountryChips();
    });

    $("#chips").addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      state.category = b.dataset.cat;
      state.shown = PAGE;
      renderChips();
      renderGrid();
      showGridTop();
    });
    $("#moreSelect").addEventListener("change", (e) => {
      state.category = e.target.value || "all";
      state.shown = PAGE;
      renderChips();
      renderGrid();
      showGridTop();
    });
    $("#moreBtn").addEventListener("click", () => {
      const before = state.shown;
      state.shown += PAGE;
      renderGrid();
      const next = $$("#grid .card")[before];            // keep reading where the new cards start
      if (next) next.querySelector("button, [tabindex]")?.focus({ preventScroll: true });
    });

    // Settings: folded away behind one button; the summary line opens it too
    const panel = $("#settingsPanel"), sbtn = $("#settingsBtn");
    const toggleSettings = (open = panel.hidden) => {
      panel.hidden = !open;
      sbtn.setAttribute("aria-expanded", String(open));
      sbtn.classList.toggle("is-on", open);
      if (open) panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    sbtn.addEventListener("click", () => toggleSettings());

    $("#grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.closest(".card").dataset.id;
      const p = ALL.find((x) => x.id === id);
      const act = btn.dataset.action;
      if (act === "variant") { state.variant[id] = +btn.dataset.v; updateCard(id); }
      else if (act === "ranks") { openRanks.has(id) ? openRanks.delete(id) : openRanks.add(id); updateCard(id); $(`#grid .card[data-id="${CSS.escape(id)}"] .rank-more`)?.focus(); }
      else if (act === "compare") toggleCompare(id);
      else if (act === "detail" || act === "photo") openDetail(id);
      else if (act === "basket") addToBasket(p, variantIndex(p), state.country);
      else if (act === "watch") { toggleWatch(p, variantIndex(p)); renderChips(); state.category === "watching" ? renderGrid() : updateCard(id); }
    });

    // Detail sheet
    const dd = $("#detailDialog");
    dd.addEventListener("click", (e) => {
      if (e.target === dd || e.target.closest("[data-close]")) { clearHash(); return dd.close(); }   // clear the link now, not on the later "close" event
      const b = e.target.closest("[data-act]");
      if (!b || !detail) return;
      const p = PRODUCTS.find((x) => x.id === detail.id);
      const act = b.dataset.act;
      if (act === "variant") { state.variant[p.id] = +b.dataset.v; openDetail(p.id, detail.cc); updateCard(p.id); }
      else if (act === "cc") openDetail(p.id, b.dataset.cc);
      else if (act === "photos") window.PB_VIEWER.open(photosOf(p), p.name);
      else if (act === "share") share(p);
      else if (act === "copylink") copyShare(p);
      else if (act === "savecard") saveCard(p);
      else if (act === "nativeshare") navigator.share(shareInfo(p)).catch(() => {});
      else if (act === "watch") { toggleWatch(p, variantIndex(p)); openDetail(p.id, detail.cc); renderChips(); state.category === "watching" ? renderGrid() : updateCard(p.id); }
      else if (act === "basket") addToBasket(p, variantIndex(p), detail.cc);
      else if (act === "compare") { toggleCompare(p.id); openDetail(p.id, detail.cc); }
    });
    dd.addEventListener("close", () => {
      if (dd.open) return;   // the event arrives late: another product is already open, so keep it
      detail = null; rankOpen = false; clearHash();
    });

    // Compare
    const cd = $("#compareDialog");
    cd.addEventListener("click", (e) => { if (e.target === cd || e.target.closest("[data-close]")) cd.close(); });
    $("#trayCompare").addEventListener("click", openCompare);
    $("#trayClear").addEventListener("click", () => { state.compare = []; renderGrid(); renderTray(); });
    $("#trayItems").addEventListener("click", (e) => { const b = e.target.closest("[data-remove]"); if (b) toggleCompare(b.dataset.remove); });

    // Basket
    $("#basketBtn").addEventListener("click", openBasket);
    const bd = $("#basketDialog");
    bd.addEventListener("click", (e) => {
      if (e.target === bd || e.target.closest("[data-close]")) return bd.close();
      const copy = e.target.closest("[data-askcopy]");
      if (copy) {                                                // said on the button: a toast would sit behind this sheet
        const text = $("#askText"), select = () => { text.focus(); text.select(); };
        if (!navigator.clipboard) return select();
        navigator.clipboard.writeText(text.value).then(() => {
          copy.textContent = `✓ ${tr("Message copied")}`;
          setTimeout(() => { copy.textContent = tr("Copy message"); }, 2500);
        }, select);
        return;
      }
      const rm = e.target.closest("[data-bremove]");
      const trav = e.target.closest("[data-trav]");
      if (rm) state.basket.splice(+rm.dataset.bremove, 1);
      else if (trav) state.travellers = Math.min(9, Math.max(1, state.travellers + +trav.dataset.trav));
      else if (e.target.closest("[data-bclear]")) state.basket = [];
      else return;
      store.set("basket", state.basket); store.set("travellers", state.travellers);
      renderBasketCount(); openBasket();
    });
    bd.addEventListener("input", (e) => {
      if (e.target.id === "askText") $("#askSend").href = `https://wa.me/?text=${encodeURIComponent(e.target.value)}`;
    });
    bd.addEventListener("toggle", (e) => { if (e.target.id === "askBox") askOpen = e.target.open; }, true);
    bd.addEventListener("change", (e) => {
      if (e.target.id === "askCc") { askCc = e.target.value; return openBasket(); }
      const s = e.target.closest(".bline__cc");
      if (!s) return;
      state.basket[+s.dataset.bi].cc = s.value;
      store.set("basket", state.basket);
      openBasket();
    });

    window.addEventListener("hashchange", readHash);
    // Product photos are centred, and broken ones hidden, by frame.js

    $("#year").textContent = new Date().getFullYear();
    renderFreshness();
  }
  function renderFreshness() {
    const gen = P.generatedAt ? new Date(P.generatedAt) : null;
    $("#updated").textContent = gen ? gen.toLocaleString(L.lang() === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
    $("#freshness").innerHTML = gen
      ? `<span class="rate-pill__dot ${Date.now() - gen < 2 * 86400e3 ? "is-live" : ""}"></span> ${tr("Prices checked {when} from official stores in {n} countries", { when: ago(P.generatedAt), n: COUNTRIES.length + 1 })}`
      : tr("Price data not loaded — run scripts/update_prices.py");
  }

  // ---------- Init ----------
  initTheme();
  bind();
  renderChips();
  renderRules();
  renderAll();
  readHash();
  checkWatchDrops();
  fetchRates();
})();
