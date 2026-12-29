// Product photo framing, shared by the main page and the celebrity page.
// Store photos come with their own margins and backgrounds (a product sitting low in a wide grey
// banner, say). Each photo marked data-frame is measured once on a small canvas, then scaled and
// centred, and its frame gets the photo's own background colour so no box edges show.
// Photos marked data-hide-broken are removed if they fail to load (the frame's icon shows instead).
(() => {
  "use strict";
  // Image hosts known not to allow measuring (no CORS): their photos are loaded plainly, so the browser
  // doesn't log a refused CORS request before the fallback below. Shared by app.js and celebrities.js.
  const NO_CORS_HOSTS = ["dlcdnwebimgs.asus.com", "www.cartier.com", "www.longchamp.com", "www.tissotwatches.com", "jetayugadgets.com", "lookaside.fbsbx.com", "india.ray-ban.com", "images.cdn.us-central1.gcp.commercetools.com", "p1-ofp.static.pub", "p4-ofp.static.pub", "img.alange-soehne.com", "www-breitling.eu.saleor.cloud", "www.omronbrandshop.com", "gm-prd-resource.gentlemonster.com"];
  window.PB_MEASURABLE = (u) => { try { return !NO_CORS_HOSTS.includes(new URL(u).hostname); } catch { return false; } };
  const FRAMES = new Map();   // src -> {x0, y0, x1, y1 (product, 0..1), bg, clip} | null
  function measureFrame(img) {
    const key = img.currentSrc || img.src;
    if (FRAMES.has(key)) return FRAMES.get(key);
    let f = null;
    try {
      const w = Math.max(16, Math.min(160, img.naturalWidth));
      const h = Math.max(16, Math.round((img.naturalHeight * w) / img.naturalWidth));
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const cx = cv.getContext("2d", { willReadFrequently: true });
      cx.drawImage(img, 0, 0, w, h);
      const d = cx.getImageData(0, 0, w, h).data;   // throws if the host doesn't allow it (no CORS)
      const px = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
      const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 30 && Math.abs(a[3] - b[3]) < 40;
      const common = (cs) => cs.map((c) => [c, cs.filter((o) => near(c, o)).length]).sort((p, q) => q[1] - p[1])[0];
      // the product's bounding box inside a rectangle, ignoring pixels of the background colour
      const bbox = (bg, X0, Y0, X1, Y1) => {
        const clear = bg[3] < 20;
        const fg = (x, y) => { const c = px(x, y); return clear ? c[3] > 40 : c[3] > 40 && Math.max(Math.abs(c[0] - bg[0]), Math.abs(c[1] - bg[1]), Math.abs(c[2] - bg[2])) > 22; };
        const rows = new Array(h).fill(0), cols = new Array(w).fill(0);
        for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (fg(x, y)) { rows[y]++; cols[x]++; }
        const lo = (a) => a.findIndex((n) => n >= 2), hi = (a) => a.length - 1 - [...a].reverse().findIndex((n) => n >= 2);
        const y0 = lo(rows), x0 = lo(cols);
        return y0 < 0 || x0 < 0 ? null : [x0, y0, hi(cols) + 1, hi(rows) + 1];
      };
      let bg = common([px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)])[0];
      let box = bbox(bg, 0, 0, w, h), clip = null;
      if (box) {
        // A plain backdrop inside the canvas (e.g. a grey studio panel on a white page): if the box's
        // own edges are all one colour, trim the canvas off and find the product inside the backdrop.
        const [X0, Y0, X1, Y1] = box, edge = [];
        const ex0 = Math.min(X0 + 1, X1 - 1), ey0 = Math.min(Y0 + 1, Y1 - 1), ex1 = Math.max(X1 - 2, ex0), ey1 = Math.max(Y1 - 2, ey0);   // 1px in: edges are often anti-aliased
        for (let x = ex0; x <= ex1; x += 2) edge.push(px(x, ey0), px(x, ey1));
        for (let y = ey0; y <= ey1; y += 2) edge.push(px(ex0, y), px(ex1, y));
        const [c2, n] = common(edge);
        if (n >= edge.length * 0.9 && !near(c2, bg) && (X1 - X0) * (Y1 - Y0) > w * h * 0.2) {
          const inner = bbox(c2, ex0 + 1, ey0 + 1, ex1, ey1);
          if (inner) { clip = { t: ey0 / h, r: 1 - (ex1 + 1) / w, b: 1 - (ey1 + 1) / h, l: ex0 / w }; bg = c2; box = inner; }
        }
        f = { x0: box[0] / w, y0: box[1] / h, x1: box[2] / w, y1: box[3] / h, bg: bg[3] < 20 ? null : `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`, clip };
        if (f.x1 - f.x0 < 0.05 || f.y1 - f.y0 < 0.05) f = null;   // nothing sensible found
      }
    } catch { f = null; }
    FRAMES.set(key, f);
    return f;
  }
  function frameImage(img) {
    const box = img.parentElement;
    if (!box || !img.naturalWidth) return;
    const f = measureFrame(img);
    if (!f) return;
    const R = box.clientHeight / box.clientWidth || 9 / 16;      // frame height in frame widths
    const A = img.naturalHeight / img.naturalWidth;               // photo height in photo widths
    const bw = f.x1 - f.x0, bh = (f.y1 - f.y0) * A;               // product size in photo widths
    const W = Math.min(0.82 / bw, (0.8 * R) / bh, 3);            // photo width in frame widths
    const left = 0.5 - (f.x0 + bw / 2) * W;
    const top = (R / 2 - (f.y0 * A + bh / 2) * W) / R;
    img.classList.add("is-framed");
    img.style.width = `${(W * 100).toFixed(2)}%`;
    img.style.left = `${(left * 100).toFixed(2)}%`;
    img.style.top = `${(top * 100).toFixed(2)}%`;
    if (f.clip) img.style.clipPath = `inset(${(f.clip.t * 100).toFixed(1)}% ${(f.clip.r * 100).toFixed(1)}% ${(f.clip.b * 100).toFixed(1)}% ${(f.clip.l * 100).toFixed(1)}%)`;
    if (f.bg) box.style.background = f.bg;
  }


  // Product photos: centre them when they load; if one fails, retry once without CORS (the host may
  // not allow measuring), then hide it (replaces inline onload=/onerror=, which the CSP forbids)
  document.addEventListener("load", (e) => { if (e.target instanceof HTMLImageElement && e.target.hasAttribute("data-frame")) frameImage(e.target); }, true);
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute("data-hide-broken")) return;
    if (img.hasAttribute("crossorigin")) { img.removeAttribute("crossorigin"); img.removeAttribute("data-frame"); img.src = img.src; return; }
    img.remove();
  }, true);
})();
