// Full-screen product photo viewer, opened from the photo in the full breakdown.
// The photo tilts in 3D as the mouse moves or a finger drags, zooms (button, double-click, wheel, pinch), and
// swipes to the shop's other angles where the catalog lists them (`photos`).
// Every address passed in has already been through safeUrl(); photos load plainly, without a CORS request.
(() => {
  "use strict";
  const L = window.PB_I18N || { tr: (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m)) };
  const tr = L.tr;
  const TILT = 16, MAX_ZOOM = 4, STEP_ZOOM = 2.5, SWIPE = 60;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  let dlg, stage, img, thumbs, count, zoomBtn, hint;
  let photos = [], at = 0, name = "";
  let zoom = 1, px = 0, py = 0;            // zoom level and how far the zoomed photo is dragged
  const fingers = new Map();               // pointers that are down
  let start = null, pinch = null, lastTap = 0;

  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const button = (cls, d) => `<button class="icon-btn ${cls}" type="button">${icon(d)}</button>`;

  function build() {
    dlg = document.getElementById("viewerDialog");
    dlg.innerHTML = `
      <div class="viewer__bar"><b class="viewer__name" id="viewerTitle"></b><span class="viewer__count" role="status"></span>
        ${button("viewer__zoom", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5M11 8v6M8 11h6")}${button("viewer__close", "M6 6l12 12M18 6L6 18")}</div>
      <div class="viewer__stage"><img class="viewer__img" alt="" draggable="false" referrerpolicy="no-referrer">
        ${button("viewer__prev", "M15 5l-7 7 7 7")}${button("viewer__next", "M9 5l7 7-7 7")}</div>
      <p class="viewer__hint"></p>
      <div class="viewer__thumbs"></div>`;
    const $ = (s) => dlg.querySelector(s);
    stage = $(".viewer__stage"); img = $(".viewer__img"); thumbs = $(".viewer__thumbs");
    count = $(".viewer__count"); zoomBtn = $(".viewer__zoom"); hint = $(".viewer__hint");
    $(".viewer__close").addEventListener("click", () => dlg.close());
    $(".viewer__prev").addEventListener("click", () => show(at - 1));
    $(".viewer__next").addEventListener("click", () => show(at + 1));
    zoomBtn.addEventListener("click", () => setZoom(zoom > 1 ? 1 : STEP_ZOOM));
    thumbs.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) show(+b.dataset.i); });
    img.addEventListener("error", () => drop(photos[at]));
    thumbs.addEventListener("error", (e) => { if (e.target instanceof HTMLImageElement) drop(e.target.getAttribute("src")); }, true);
    dlg.addEventListener("keydown", onKey);
    dlg.addEventListener("close", () => { fingers.clear(); start = pinch = null; img.removeAttribute("src"); });
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    stage.addEventListener("pointerleave", () => { if (!fingers.size) tilt(0, 0); });
    stage.addEventListener("wheel", (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  }

  // ---------- which photo ----------
  function show(i) {
    at = (i + photos.length) % photos.length;
    setZoom(1);
    img.src = photos[at];
    img.alt = photos.length > 1 ? `${name}, ${tr("photo {n} of {total}", { n: at + 1, total: photos.length })}` : name;
    count.textContent = photos.length > 1 ? `${at + 1} / ${photos.length}` : "";
    thumbs.querySelectorAll("[data-i]").forEach((b, k) => b.setAttribute("aria-current", String(k === at)));
  }
  function drawThumbs() {
    const many = photos.length > 1;
    dlg.classList.toggle("has-many", many);
    thumbs.replaceChildren(...(many ? photos : []).map((u, i) => {
      const b = document.createElement("button"), im = document.createElement("img");
      b.type = "button"; b.dataset.i = i;
      b.setAttribute("aria-label", tr("photo {n} of {total}", { n: i + 1, total: photos.length }));
      im.referrerPolicy = "no-referrer"; im.alt = ""; im.src = u;
      b.append(im);
      return b;
    }));
  }
  function drop(url) {                      // a photo that doesn't load is taken out; with none left, close
    const i = photos.indexOf(url);
    if (i < 0 || !dlg.open) return;
    photos.splice(i, 1);
    if (!photos.length) return dlg.close();
    drawThumbs();
    show(i < at ? at - 1 : Math.min(at, photos.length - 1));
  }

  // ---------- tilt and zoom ----------
  function tilt(x, y) {                     // x, y: -1..1 from the middle of the stage
    if (zoom > 1 || calm.matches) { x = 0; y = 0; }
    draw(x * TILT, -y * TILT);
  }
  function draw(ry = 0, rx = 0) {
    img.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${zoom.toFixed(3)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  }
  function setZoom(z) {
    zoom = clamp(z, 1, MAX_ZOOM);
    if (zoom < 1.05) zoom = 1;
    pan(px, py);
    dlg.classList.toggle("is-zoomed", zoom > 1);
    const label = zoom > 1 ? tr("Zoom out") : tr("Zoom in");
    zoomBtn.setAttribute("aria-label", label); zoomBtn.title = label;
    zoomBtn.setAttribute("aria-pressed", String(zoom > 1));
  }
  function pan(x, y) {                      // never drag the photo further than its own overhang
    const mx = (img.offsetWidth * (zoom - 1)) / 2, my = (img.offsetHeight * (zoom - 1)) / 2;
    px = clamp(x, -mx, mx); py = clamp(y, -my, my);
    draw();
  }
  const middle = (e) => {
    const r = stage.getBoundingClientRect();
    return [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1)];
  };
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; };

  function onDown(e) {
    if (e.target.closest("button") || e.button > 0) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, e);
    dlg.classList.add("is-dragging");
    if (fingers.size === 2) { pinch = { d: spread(), zoom }; start = null; }
    else if (fingers.size === 1) start = { x: e.clientX, y: e.clientY, px, py };
  }
  function onMove(e) {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
    if (pinch && fingers.size === 2) return setZoom((pinch.zoom * spread()) / pinch.d);
    if (zoom > 1) { if (start) pan(start.px + e.clientX - start.x, start.py + e.clientY - start.y); return; }
    if (e.pointerType === "mouse" || start) tilt(...middle(e));
  }
  function onUp(e) {
    if (!fingers.delete(e.pointerId)) return;
    if (!fingers.size) dlg.classList.remove("is-dragging");
    if (pinch) { if (!fingers.size) pinch = null; return; }
    const s = start; start = null;
    if (!s || e.type === "pointercancel") return tilt(0, 0);
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) < 8) {           // a tap: the second one within 350 ms zooms
      const twice = e.timeStamp - lastTap < 350;
      lastTap = twice ? 0 : e.timeStamp;
      if (twice) setZoom(zoom > 1 ? 1 : STEP_ZOOM);
    } else if (zoom === 1 && e.pointerType !== "mouse" && photos.length > 1 && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) {
      return show(at + (dx < 0 ? 1 : -1));
    }
    if (zoom === 1 && e.pointerType !== "mouse") tilt(0, 0);
  }
  function onKey(e) {
    if (e.key === "ArrowRight" && photos.length > 1) show(at + 1);
    else if (e.key === "ArrowLeft" && photos.length > 1) show(at - 1);
    else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.4);
    else if (e.key === "-") setZoom(zoom / 1.4);
    else return;
    e.preventDefault();
  }

  function open(list, title) {
    if (!dlg) build();
    photos = [...new Set(list)];
    if (!photos.length) return;
    name = title;
    dlg.querySelector(".viewer__name").textContent = title;
    for (const [s, t] of [[".viewer__close", "Close"], [".viewer__prev", "Previous photo"], [".viewer__next", "Next photo"]]) {
      const b = dlg.querySelector(s); b.setAttribute("aria-label", tr(t)); b.title = tr(t);
    }
    hint.textContent = calm.matches ? tr("Double-tap to zoom") : tr("Move or drag to tilt · double-tap to zoom");
    drawThumbs();
    dlg.showModal();
    show(0);
  }
  window.PB_VIEWER = { open };
})();
