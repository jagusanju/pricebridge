// "Check a price" (check.html): any price abroad, worked out in rupees and compared with India.
(() => {
  "use strict";
  const { D, COUNTRIES, country, regions, amount, landed, inr, money, where, esc, store, page } = window.PB_CALC;
  const $ = (s) => document.querySelector(s);
  const KINDS = ["", "laptop", "tv", "drone", "gold"];
  const PAY = D.paymentMethods.filter((m) => m.fee !== null);
  const el = { cc: $("#ckCountry"), region: $("#ckRegion"), price: $("#ckPrice"), india: $("#ckIndia"), pay: $("#ckPay"), kind: $("#ckKind"), refund: $("#ckRefund"), home: $("#ckHome") };

  function fillRegions(code) {
    const c = country(el.cc.value), list = regions(c);
    $("#ckRegionField").hidden = !list.length;
    $("#ckRegionLabel").textContent = c.salesTax === "province" ? "Province (sales tax)" : "State (sales tax)";
    el.region.innerHTML = list.map((r) => `<option value="${esc(r.code)}">${esc(r.name)} — ${r.rate}%</option>`).join("");
    if (list.length) el.region.value = list.some((r) => r.code === code) ? code : c.salesTax === "province" ? "ON" : "CA";
    $("#ckCur").textContent = c.cur;
    $("#ckRefundField").hidden = !c.refund;
    $("#ckPriceHint").textContent = c.taxIncluded
      ? (c.vat ? `The shelf price in ${where(c)} already includes ${c.vat}% ${c.taxName}.` : `The shelf price is what you pay in ${where(c)}.`)
      : "The price before tax, as shown in the shop or online. We add the sales tax.";
  }

  const row = (k, v, cls = "") => `<div class="row ${cls}"><span>${k}</span><span>${v}</span></div>`;

  function verdict(r, india) {
    if (!india) return `<div class="big-verdict verdict--even" id="ckVerdict"><strong>${inr(r.total)}</strong><span>total cost in rupees. Add the India price to compare.</span></div>`;
    const d = india - r.total, pct = Math.abs((d / india) * 100);
    if (pct < 1) return `<div class="big-verdict verdict--even" id="ckVerdict"><strong>About the same</strong><span>Buy it in India: the warranty and returns are easier.</span></div>`;
    return `<div class="big-verdict ${d > 0 ? "verdict--us" : "verdict--in"}" id="ckVerdict"><strong>${inr(Math.abs(d))}</strong><span>${d > 0 ? `saved by buying in ${esc(where(r.c))}` : "cheaper in India"} (${pct.toFixed(1)}%)</span></div>`;
  }

  function render() {
    const cc = el.cc.value, local = amount(el.price.value), india = amount(el.india.value), kind = el.kind.value;
    const out = $("#ckResult"), share = $("#ckShare");
    store.set("check", { cc, region: el.region.value, pay: el.pay.value });
    share.hidden = true;
    if (kind === "drone") {
      out.innerHTML = `<div class="big-verdict verdict--ban" id="ckVerdict"><strong>Don't buy it abroad</strong><span>India bans importing drones (DGFT, February 2022). Customs usually detains or seizes them.</span></div>`;
      return;
    }
    if (kind === "gold") {
      out.innerHTML = `<div class="note" id="ckVerdict"><span>🪙</span><span>Gold and silver have their own customs rules and weight limits. Use the <a href="gold.html">gold calculator</a> or the <a href="silver.html">silver calculator</a> instead.</span></div>`;
      return;
    }
    if (!local) {
      out.innerHTML = `<div class="empty" id="ckVerdict"><div class="empty__icon">🧮</div><h3>Type the price you saw</h3><p>We'll add the tax, card fee and customs duty, take off the tourist refund, and show it in rupees.</p></div>`;
      return;
    }
    const pay = PAY.find((m) => m.id === el.pay.value) || PAY[0];
    const r = landed({ cc, local, region: el.region.value, refund: el.refund.checked, fee: pay.fee, kind, bringHome: el.home.checked });
    const c = r.c, allow = inr(D.customs.allowanceInr), rate = D.customs.dutyRate;
    const dutyLabel = kind === "tv" ? `Customs duty (${rate}% of the full price: TVs get no allowance)`
      : kind === "laptop" ? "Customs duty (one new laptop per adult is duty-free)" : `Customs duty (${rate}% above ${allow})`;
    out.innerHTML = `${verdict(r, india)}
      <div class="breakdown">
        <div class="breakdown__title">${c.flag} Buying in ${esc(c.name)}</div>
        ${row("Price you saw", esc(money(c, r.local)))}
        ${c.taxIncluded ? (c.vat ? row(`…of which ${esc(c.taxName)} (${c.vat}%)`, esc(money(c, r.tax)), "row--muted") : "")
          : row(`Sales tax, ${esc(r.place.name)} (${r.place.rate}%)`, `+ ${esc(money(c, r.tax))}`)}
        ${r.refund ? row(`Tourist ${esc(c.taxName)} refund`, `<span class="is-good">− ${esc(money(c, r.refund))}</span>`) : ""}
        ${r.refundBlocked ? row("Below the minimum spend for a tourist refund", "", "row--muted") : ""}
        ${row(`In rupees, with ${pay.fee ? `a ${pay.fee}% fee` : "no fee"} (${esc(pay.label.toLowerCase())})`, inr(r.inr))}
        ${el.home.checked ? row(dutyLabel, `+ ${inr(r.duty)}`) : ""}
        ${row("Total cost", inr(r.total), "row--total")}
        ${india ? row("Price in India", inr(india)) : ""}
      </div>
      ${c.refund && el.refund.checked ? `<div class="note note--refund"><span>🧾</span><span>${esc(c.refundNote)} People who live in ${esc(where(c))} usually can't claim it.</span></div>` : ""}
      ${el.home.checked && !kind && r.duty ? `<div class="note"><span>🧳</span><span>The ${allow} allowance is shared by everything new you bring back. <a href="customs.html">Check your whole bag</a>.</span></div>` : ""}`;
    share.hidden = false;
    const q = new URLSearchParams({ cc, p: String(local) });
    if (india) q.set("in", String(india));
    if (!$("#ckRegionField").hidden) q.set("r", el.region.value);
    if (kind) q.set("k", kind);
    const url = `${location.origin}/check.html#${q}`;
    const text = `${money(c, local)} in ${where(c)} costs about ${inr(r.total)} in all` + (india ? `, against ${inr(india)} in India.` : ".");
    $("#ckWhatsApp").href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
    $("#ckCopy").dataset.copy = `${text} ${url}`;
  }

  // A shared link fills the form in: #cc=us&p=249&in=32000&r=CA&k=laptop (every value is checked first)
  function fromLink() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (!country(q.get("cc"))) return false;
    el.cc.value = q.get("cc");
    fillRegions(q.get("r"));
    el.price.value = amount(q.get("p")) || "";
    el.india.value = amount(q.get("in")) || "";
    el.kind.value = KINDS.includes(q.get("k")) ? q.get("k") : "";
    return true;
  }

  page();
  el.cc.innerHTML = COUNTRIES.map((c) => `<option value="${c.code}">${c.flag} ${esc(c.name)}</option>`).join("");
  el.pay.innerHTML = PAY.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}${m.fee ? ` (+${m.fee}%)` : ""}</option>`).join("");
  const saved = store.get("check", null) || {};
  if (country(saved.cc)) el.cc.value = saved.cc;
  if (PAY.some((m) => m.id === saved.pay)) el.pay.value = saved.pay;
  fillRegions(saved.region);
  fromLink();
  el.cc.addEventListener("change", () => { fillRegions(); render(); });
  for (const x of [el.region, el.pay, el.kind, el.refund, el.home]) x.addEventListener("change", render);
  for (const x of [el.price, el.india]) x.addEventListener("input", render);
  window.addEventListener("hashchange", () => { if (fromLink()) render(); });
  $("#ckCopy").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "✓ Copied"; }
    catch { b.textContent = "Couldn't copy"; }
    setTimeout(() => { b.textContent = "Copy link"; }, 2500);
  });
  render();
})();
