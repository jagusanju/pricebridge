// Customs checker (customs.html): what one traveller can bring into India, and the duty on the rest.
// Rules: Baggage Rules 2026 (G.S.R. 90(E), in force 2 Feb 2026) and the customs FAQ on them; links are on the page.
(() => {
  "use strict";
  const { D, fx, amount, inr, esc, store, page } = window.PB_CALC;
  const $ = (s) => document.querySelector(s);
  const RATE = D.customs.dutyRate, TOURIST_ALLOWANCE = 25000;
  const LIMIT = { litres: 2, sticks: 100, notesUsd: 5000 };

  // unit: a quantity is asked for as well as the value; "none": nothing to type
  const TYPES = {
    phone: { icon: "📱", label: "Phone" }, laptop: { icon: "💻", label: "New laptop" }, tablet: { icon: "📲", label: "Tablet" },
    watch: { icon: "⌚", label: "Watch" }, camera: { icon: "📷", label: "Camera" }, perfume: { icon: "🧴", label: "Perfume or cosmetics" },
    clothes: { icon: "👜", label: "New clothes, shoes or bags" }, gifts: { icon: "🎁", label: "Gifts, toys or other new things" },
    tv: { icon: "📺", label: "TV" },
    alcohol: { icon: "🍾", label: "Alcohol", unit: "litres" }, cigarettes: { icon: "🚬", label: "Cigarettes", unit: "sticks" },
    jewellery: { icon: "💍", label: "Gold or silver jewellery", unit: "grams", novalue: true }, bullion: { icon: "🪙", label: "Gold or silver coins or bars", none: true },
    cash: { icon: "💵", label: "Foreign cash", unit: "US$ worth", novalue: true },
    drone: { icon: "🚁", label: "Drone", none: true }, vape: { icon: "💨", label: "Vape or e-cigarette", none: true },
    satphone: { icon: "🛰️", label: "Satellite phone", none: true }, gun: { icon: "🔫", label: "Gun or airgun", none: true }
  };
  const START = [{ t: "phone", v: "" }, { t: "clothes", v: "" }];
  let items = [];

  /* One person's bag. items: [{t, v: rupees, q: quantity}] → {lines: [{level, text}], duty, red, extra}
   * level: ok (free) | pay | declare | no. extra: something is also charged at a rate we don't work out. */
  function check(items, who) {
    const allowance = who.land ? 0 : who.type === "tourist" ? TOURIST_ALLOWANCE : D.customs.allowanceInr;
    const lines = items.map(() => null);
    const sum = (t, k) => items.reduce((s, x) => s + (x.t === t ? x[k] || 0 : 0), 0);
    let pool = 0, duty = 0, extra = false;
    const pooled = [];
    const addToPool = (i, v) => { pool += v; pooled.push(i); };

    // One new laptop for each adult, on top of the allowance; the dearest one, if there are several
    const laptops = items.map((x, i) => [x, i]).filter(([x]) => x.t === "laptop" && x.v).sort((a, b) => b[0].v - a[0].v);
    const freeLaptop = who.adult && !who.land && laptops.length ? laptops[0][1] : -1;
    const litres = sum("alcohol", "q"), sticks = sum("cigarettes", "q");

    items.forEach((x, i) => {
      const say = (level, text) => { lines[i] = { level, text }; };
      const share = (total, limit) => (total > limit ? limit / total : 1);
      switch (x.t) {
        case "drone": return say("no", "Banned. India doesn't allow drone imports (DGFT, February 2022), so customs usually detains or seizes them.");
        case "vape": return say("no", "Banned. India's 2019 e-cigarette law forbids importing them, even one for yourself.");
        case "satphone": return say("no", "Not allowed without permission from India's telecom department. Without it, the phone can be seized and you can be prosecuted.");
        case "gun": return say("no", "Never duty-free, and not allowed without a licence. Ask customs before you travel.");
        case "bullion": return say("declare", "Never duty-free: declare it. The <a href=\"gold.html\">gold</a> and <a href=\"silver.html\">silver</a> calculators work out the duty.");
        case "tv":
          if (!x.v) return;
          duty += (x.v * RATE) / 100;
          return say("pay", `TVs get no allowance, whatever the size: about ${inr((x.v * RATE) / 100)} duty.`);
        case "laptop":
          if (!x.v) return;
          if (i === freeLaptop) return say("ok", "Duty-free: each adult can bring one new laptop on top of the allowance.");
          return addToPool(i, x.v);
        case "alcohol":
          if (!x.q) return;
          if (x.v) addToPool(i, x.v * share(litres, LIMIT.litres));
          if (litres > LIMIT.litres) { extra = true; return say("pay", `Only ${LIMIT.litres} litres each. The rest is taxed at a separate, much higher rate, so ask customs.`); }
          return x.v ? undefined : say("ok", `Within the ${LIMIT.litres}-litre limit. Add the value, as it counts towards your allowance.`);
        case "cigarettes":
          if (!x.q) return;
          if (x.v) addToPool(i, x.v * share(sticks, LIMIT.sticks));
          if (sticks > LIMIT.sticks) { extra = true; return say("pay", `Only ${LIMIT.sticks} cigarettes each. The rest is taxed at a separate, higher rate, so ask customs.`); }
          return x.v ? undefined : say("ok", `Within the ${LIMIT.sticks}-cigarette limit. Add the value, as it counts towards your allowance.`);
        case "jewellery": {
          if (!x.q) return;
          const grams = who.woman ? 40 : 20, all = sum("jewellery", "q");
          if (who.type !== "resident" || who.stay !== "12") return say("declare", "The duty-free jewellery limit is only for people of Indian origin who lived abroad for over a year. Jewellery you normally wear is fine; declare anything new. The <a href=\"gold.html\">gold calculator</a> works out the duty.");
          if (all <= grams) return say("ok", `Duty-free: within your ${grams} g limit.`);
          return say("declare", `Your duty-free limit is ${grams} g. Declare the other ${+(all - grams).toFixed(1)} g; the <a href="gold.html">gold calculator</a> works out the duty.`);
        }
        case "cash":
          if (!x.q) return;
          return sum("cash", "q") > LIMIT.notesUsd ? say("declare", "No duty, but declare it: over US$5,000 in notes needs a currency declaration form.")
            : say("ok", "No need to declare US$5,000 or less in notes.");
        default:
          if (x.v) addToPool(i, x.v);
      }
    });
    const over = Math.max(0, pool - allowance), poolDuty = (over * RATE) / 100;
    duty += poolDuty;
    for (const i of pooled) if (!lines[i]) lines[i] = over ? { level: "pay", text: "Counts towards your allowance, which you've gone over." } : { level: "ok", text: "Fits in your allowance." };
    const red = duty > 0 || extra || lines.some((l) => l && l.level !== "ok");
    return { lines, duty, extra, red, pool, over, poolDuty, allowance, banned: lines.some((l) => l && l.level === "no") };
  }

  const ICON = { ok: "✅", pay: "💰", declare: "📝", no: "⛔" };
  const who = () => ({ type: $("#cuWho").value, adult: $("#cuAdult").checked, land: $("#cuLand").checked, stay: $("#cuStay").value, woman: $("#cuWoman").checked });
  const inrRate = () => fx.INR / fx[$("#cuCur").value];

  function itemHTML(x, i) {
    const t = TYPES[x.t], n = i + 1;
    return `<div class="cu-item" data-i="${i}">
      <select class="cu-type" aria-label="Item ${n}">${Object.entries(TYPES).map(([k, o]) => `<option value="${k}"${k === x.t ? " selected" : ""}>${o.icon} ${esc(o.label)}</option>`).join("")}</select>
      <button class="mini-btn cu-del" type="button" aria-label="Remove item ${n}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      ${t.none ? "" : `<div class="cu-nums">
        ${t.unit ? `<div class="input-affix"><input class="cu-q" inputmode="decimal" maxlength="10" aria-label="${esc(t.label)}: how much" placeholder="0" value="${esc(x.q || "")}" /><span>${esc(t.unit)}</span></div>` : ""}
        ${t.novalue ? "" : `<div class="input-affix"><input class="cu-v" inputmode="decimal" maxlength="14" aria-label="${esc(t.label)}: value" placeholder="Value" value="${esc(x.v || "")}" /><span class="cu-curtag">${esc($("#cuCur").value)}</span></div>`}
      </div>`}
      <p class="cu-line" aria-live="polite"></p>
    </div>`;
  }
  function drawItems() { $("#cuItems").innerHTML = items.map(itemHTML).join(""); }

  function render() {
    const w = who(), rate = inrRate();
    const r = check(items.map((x) => ({ t: x.t, v: TYPES[x.t].none || TYPES[x.t].novalue ? 0 : amount(x.v) * rate, q: TYPES[x.t].unit ? amount(x.q, 1e6) : 0 })), w);
    document.querySelectorAll("#cuItems .cu-item").forEach((el, i) => {
      const l = r.lines[i], p = el.querySelector(".cu-line");
      p.className = `cu-line${l ? ` cu-line--${l.level}` : ""}`;
      p.innerHTML = l ? `${ICON[l.level]} ${l.text}` : "";          // fixed sentences from this file, never typed text
    });
    $("#cuStayField").hidden = w.type !== "resident";
    const any = r.lines.some(Boolean);
    $("#cuResult").innerHTML = !any
      ? `<div class="empty"><div class="empty__icon">🧳</div><h3>Add what's in your bag</h3><p>Only new things count. Clothes, a phone or anything else you've been using yourself is free.</p></div>`
      : `<div class="big-verdict ${r.banned ? "verdict--ban" : r.red ? "verdict--in" : "verdict--us"}" id="cuVerdict">
          <strong>${r.banned ? "Don't bring the banned item" : r.duty ? `${inr(r.duty)} duty` : r.red ? "Declare it" : "Nothing to pay"}</strong>
          <span>${r.red ? "Use the Red Channel and declare it" : "Use the Green Channel"}${r.extra ? " · plus duty on alcohol or cigarettes over the limit" : ""}</span></div>
        <div class="breakdown">
          <div class="breakdown__title">Your allowance <small>one person</small></div>
          <div class="row"><span>New things that count towards it</span><span>${inr(r.pool)}</span></div>
          <div class="row"><span>${w.land ? "Duty-free allowance (none when you arrive by land)" : "Duty-free allowance"}</span><span>${inr(r.allowance)}</span></div>
          <div class="row"><span>Over the allowance</span><span>${inr(r.over)}</span></div>
          ${r.duty > r.poolDuty ? `<div class="row"><span>Duty on TVs (${RATE}% of the full price)</span><span>${inr(r.duty - r.poolDuty)}</span></div>` : ""}
          <div class="row"><span>Duty on the rest (${RATE}% of what's over)</span><span>${inr(r.poolDuty)}</span></div>
          <div class="row row--total"><span>Estimated duty</span><span>${inr(r.duty)}${r.extra ? " +" : ""}</span></div>
        </div>
        <div class="note"><span>👨‍👩‍👧</span><span>Travelling together? Check each person's bag separately. Two people can't join their allowances for one expensive item.</span></div>`;
    store.set("customsBag", { items, cur: $("#cuCur").value, who: w });
  }

  function restore() {
    const s = store.get("customsBag", null);
    const ok = s && Array.isArray(s.items) ? s.items.filter((x) => x && Object.prototype.hasOwnProperty.call(TYPES, x.t)).slice(0, 30) : [];
    items = (ok.length ? ok : START).map((x) => ({ t: x.t, v: amount(x.v) || "", q: amount(x.q) || "" }));
    if (!s) return;
    const w = s.who || {};
    if (["resident", "visa", "tourist"].includes(w.type)) $("#cuWho").value = w.type;
    if (["0", "6", "12"].includes(w.stay)) $("#cuStay").value = w.stay;
    $("#cuAdult").checked = w.adult !== false;
    $("#cuLand").checked = w.land === true;
    $("#cuWoman").checked = w.woman === true;
    if (CURS.includes(s.cur)) $("#cuCur").value = s.cur;
  }

  page();
  const CURS = ["INR", ...new Set(D.countries.map((c) => c.cur))];
  $("#cuCur").innerHTML = CURS.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  restore();
  drawItems();
  render();
  for (const id of ["#cuWho", "#cuAdult", "#cuLand", "#cuStay", "#cuWoman"]) $(id).addEventListener("change", render);
  $("#cuCur").addEventListener("change", () => { drawItems(); render(); });
  $("#cuItems").addEventListener("input", (e) => {
    const i = +e.target.closest(".cu-item").dataset.i;
    if (e.target.classList.contains("cu-v")) items[i].v = e.target.value;
    else if (e.target.classList.contains("cu-q")) items[i].q = e.target.value;
    else return;
    render();
  });
  $("#cuItems").addEventListener("change", (e) => {
    if (!e.target.classList.contains("cu-type")) return;
    const i = +e.target.closest(".cu-item").dataset.i;
    items[i] = { t: e.target.value, v: items[i].v, q: "" };
    drawItems(); render();
    document.querySelectorAll(".cu-type")[i].focus();
  });
  $("#cuItems").addEventListener("click", (e) => {
    const b = e.target.closest(".cu-del");
    if (!b) return;
    items.splice(+b.closest(".cu-item").dataset.i, 1);
    drawItems(); render();
    $("#cuAdd").focus();
  });
  $("#cuAdd").addEventListener("click", () => {
    if (items.length >= 30) return;
    items.push({ t: "gifts", v: "", q: "" });
    drawItems(); render();
    [...document.querySelectorAll(".cu-type")].pop().focus();
  });
  $("#cuClear").addEventListener("click", () => { items = START.map((x) => ({ ...x })); drawItems(); render(); });
  window.PB_CUSTOMS = { check };       // for the browser tests
})();
