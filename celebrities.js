// Celebrity style (celebrities.html): watches, bags and shoes Indian celebrities were seen with,
// as reported by the linked publications. Prices are the publication's figures, not ours.
// `compare`: a product id on the main page with live India-vs-abroad prices for the same model.
// `similar`: a product id for a comparable, more affordable alternative.
(() => {
  "use strict";
  const ESQ = "Esquire India", OL = "Outlook Luxe", ELLE = "Elle India", FB = "Filmibeat";
  const S = {
    kohli: { pub: ESQ, date: "2026-09-30", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/virat-kohli-watch-collection-from-rolex-to-patek-phillipe-6-timepieces-indian-cricketer-owns" },
    gill: { pub: ESQ, date: "2026-07-08", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/shubman-gill-watch-collection" },
    hardik: { pub: ESQ, date: "2025-11-19", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/hardik-pandya-wore-million-dollar-watch-playing-india-vs-pakistan-match" },
    ranbir: { pub: OL, date: "2026-10-16", url: "https://luxe.outlookindia.com/watches-jewellery/watches/ranbir-kapoor-wears-an-inr-78-lakh-jacob-co-watch-at-ramayana-event-in-bengaluru" },
    srk: { pub: ESQ, date: "2026-09-15", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/inside-shah-rukh-khans-luxury-watch-collection-rolex-richard-mille-patek-philippe-and-more" },
    abhishek: { pub: ESQ, date: "2026-09-21", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/6-rolex-franck-muller-audemars-piguet-hublot-watches-abhishek-sharma-watch-collection-rolex-oyster-franck-muller-vanguard-yachting-hublot-big-bang-price" },
    alia: { pub: FB, date: "2026-07-01", url: "https://hindi.filmibeat.com/news/alia-bhatt-airport-look-decoding-price-of-luxury-gucci-bag-and-sneakers-2026-011-176753.html" },
    menbags: { pub: ESQ, date: "2026-10-03", url: "https://www.esquireindia.co.in/amp/story/style/kings-of-style/lamine-yamal-to-karan-johar-here-are-our-favourite-celeb-approved-mens-bags" },
    resale: { pub: ELLE, date: "2023-01-02", url: "https://elle.in/celebs-bag-collection-resale/" },
    sneakers: { pub: ELLE, date: "2022-02-24", url: "https://elle.in/bollywood-celebrities-sneakers/" },
    luxsneakers: { pub: OL, date: "2026-09-02", url: "https://luxe.outlookindia.com/fashion-beauty/accessories/five-luxury-sneakers-that-trade-hype-for-comfort" }
  };
  const LOOKS = [
    // ---- watches
    { who: "Virat Kohli", type: "watch", brand: "Cartier", item: "Santos de Cartier (large, steel)", price: "₹9,55,000", seen: "Part of his collection", src: S.kohli, compare: "cartier-santos-large" },
    { who: "Virat Kohli", type: "watch", brand: "Rolex", item: "Cosmograph Daytona", price: "₹16,40,000", seen: "Often seen on his wrist", src: S.kohli },
    { who: "Virat Kohli", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Perpetual Calendar (ref. 15407OR)", price: "CHF 68,600 (about ₹78.3 lakh)", seen: "Instagram selfie, 2022", src: S.kohli, similar: "tissot-prx-powermatic-80" },
    { who: "Shubman Gill", type: "watch", brand: "Rolex", item: "Day-Date 40", price: "Over ₹44 lakh", seen: "Cricketer of the Year award and holidays", src: S.gill },
    { who: "Shubman Gill", type: "watch", brand: "Rolex", item: "Cosmograph Daytona 'Tiffany dial' (ref. 126508)", price: "Not stated", seen: "A Nike campaign event", src: S.gill },
    { who: "Hardik Pandya", type: "watch", brand: "Richard Mille", item: "RM 67-02 Alexis Pinturault", price: "$380,000 (reported)", seen: "India vs Pakistan, ICC Champions Trophy, Dubai", src: S.hardik },
    { who: "Ranbir Kapoor", type: "watch", brand: "Jacob & Co.", item: "Epic X Ram Janmabhoomi, rose gold", price: "₹78 lakh", seen: "Ramayana event, Bengaluru", src: S.ranbir },
    { who: "Shah Rukh Khan", type: "watch", brand: "Rolex", item: "Daytona, white gold, obsidian dial (ref. 126599TSA)", price: "About ₹13 crore (reported)", seen: "Joy Awards, Riyadh, 2026", src: S.srk },
    { who: "Shah Rukh Khan", type: "watch", brand: "Patek Philippe", item: "Grand Complication", price: "About $2.5 million (reported)", seen: "Met Gala red carpet", src: S.srk },
    { who: "Abhishek Sharma", type: "watch", brand: "Rolex", item: "Oyster Perpetual", price: "About ₹6.5 lakh", seen: "Reported to be in his collection", src: S.abhishek },
    { who: "Abhishek Sharma", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Jumbo Extra-Thin", price: "About ₹84.84 lakh", seen: "Reported to be in his collection", src: S.abhishek, similar: "tissot-prx-quartz" },
    // ---- bags
    { who: "Alia Bhatt", type: "bag", brand: "Gucci", item: "Gucci handbag (model not named)", price: "About ₹2,40,000 (estimate)", seen: "Mumbai airport, July 2026", src: S.alia },
    { who: "Karan Aujla", type: "bag", brand: "Hermès", item: "HAC Birkin Multi Pocket bag", price: "Not stated", seen: "Instagram post", src: S.menbags },
    { who: "Karan Johar", type: "bag", brand: "Hermès", item: "HAC à Dos Multipockets backpack", price: "Not stated", seen: "Instagram, all-black look", src: S.menbags },
    { who: "Nita Ambani", type: "bag", brand: "Hermès", item: "Himalayan crocodile Birkin", price: "Launched at over $400,000", seen: "Reported to be in her collection", src: S.resale },
    // ---- shoes
    { who: "Alia Bhatt", type: "shoes", brand: "adidas x Gucci", item: "Sneakers (appear to be the adidas x Gucci collaboration)", price: "About ₹75,000 (estimate)", seen: "Mumbai airport, July 2026", src: S.alia },
    { who: "Janhvi Kapoor", type: "shoes", brand: "Balenciaga", item: "Triple S sneakers", price: "Roughly ₹95,000 in 2026", priceSrc: S.luxsneakers, seen: "Los Angeles", src: S.sneakers },
    { who: "Ranveer Singh", type: "shoes", brand: "adidas", item: "Dame 8", price: "Not stated", seen: "NBA All-Star game, 2022", src: S.sneakers },
    { who: "RajKummar Rao", type: "shoes", brand: "Nike", item: "Air Jordan 1 Retro High 'University Blue'", price: "Not stated", seen: "Badhaai Do promotions, 2022", src: S.sneakers },
    { who: "Diljit Dosanjh", type: "shoes", brand: "Bottega Veneta", item: "Puddle Bomber", price: "Not stated", seen: "His favourite pair (2022)", src: S.sneakers },
    { who: "Aditya Roy Kapur", type: "shoes", brand: "Dior", item: "B27 high-top sneakers", price: "Not stated", seen: "Street style (2022)", src: S.sneakers }
  ];

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u, fallback = "#") => { try { const x = new URL(u, location.href); return x.protocol === "https:" || x.origin === location.origin ? x.href : fallback; } catch { return fallback; } };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const products = Object.fromEntries(((window.PRICES || {}).products || []).map((p) => [p.id, p]));
  const fmtDate = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  const ICON = { watch: "⌚", bag: "👜", shoes: "👟" };
  const state = { type: "all", who: "all" };

  function cardHTML(l) {
    const cmp = l.compare && products[l.compare];
    const sim = l.similar && products[l.similar];
    return `<article class="card celeb" data-type="${esc(l.type)}">
      <div class="celeb__head"><span class="celeb__icon" aria-hidden="true">${ICON[l.type] || "✨"}</span>
        <div><div class="card__brand">${esc(l.who)}</div><h3 class="card__name">${esc(l.brand)} ${esc(l.item)}</h3></div></div>
      <div class="row"><span>Reported price</span><span><b>${esc(l.price)}</b></span></div>
      <div class="row row--muted"><span>Seen</span><span>${esc(l.seen)}</span></div>
      <div class="celeb__src">Source: <a href="${esc(safeUrl(l.src.url))}" target="_blank" rel="noopener">${esc(l.src.pub)}, ${esc(fmtDate(l.src.date))} ↗</a>${l.priceSrc ? ` · price: <a href="${esc(safeUrl(l.priceSrc.url))}" target="_blank" rel="noopener">${esc(l.priceSrc.pub)} ↗</a>` : ""}</div>
      ${cmp ? `<a class="btn btn--primary btn--block" href="./#p=${encodeURIComponent(cmp.id)}">Compare India vs abroad →</a>` : ""}
      ${sim ? `<a class="btn btn--block" href="./#p=${encodeURIComponent(sim.id)}">Similar look for less: ${esc(sim.name)} →</a>` : ""}
    </article>`;
  }

  function render() {
    const list = LOOKS.filter((l) => (state.type === "all" || l.type === state.type) && (state.who === "all" || l.who === state.who));
    $("#looks").innerHTML = list.map(cardHTML).join("");
    $("#lookCount").textContent = `${list.length} look${list.length === 1 ? "" : "s"}`;
    for (const b of document.querySelectorAll("#typeChips .chip")) b.setAttribute("aria-selected", String(b.dataset.type === state.type));
  }

  function init() {
    const counts = LOOKS.reduce((m, l) => ((m[l.type] = (m[l.type] || 0) + 1), m), {});
    $("#typeChips").innerHTML = [["all", "All", LOOKS.length], ["watch", "⌚ Watches", counts.watch], ["bag", "👜 Bags", counts.bag], ["shoes", "👟 Shoes", counts.shoes]]
      .map(([id, label, n]) => `<button class="chip" role="tab" data-type="${id}" aria-selected="false">${esc(label)}<span>${n || 0}</span></button>`).join("");
    const people = [...new Set(LOOKS.map((l) => l.who))].sort();
    $("#whoSelect").innerHTML = `<option value="all">Everyone</option>` + people.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    $("#typeChips").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { state.type = b.dataset.type; render(); } });
    $("#whoSelect").addEventListener("change", (e) => { state.who = e.target.value; render(); });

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
  window.PB_LOOKS = LOOKS;   // read by the tests
  init();
})();
