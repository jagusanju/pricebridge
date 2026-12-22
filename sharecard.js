/* Share cards: a 1080×1080 picture of one comparison ("iPhone 17 Pro: ₹1,34,900 in India vs ₹1,05,000 in
 * Dubai") for WhatsApp, Instagram and the like. Drawn on a canvas in the browser: no server, no third-party
 * code. Text is drawn with fillText (never parsed as HTML). The product photo is drawn only when its host
 * allows CORS; any other photo would "taint" the canvas so it couldn't be saved, so the card is then drawn
 * without it.
 *
 *   PB_SHARECARD.make(data, img) -> Promise<Blob>   (PNG)
 *   data: { brand, name, label, india, where, abroad, abroadLocal, save, verdict, note, checked }
 */
(function () {
  "use strict";
  const W = 1080, H = 1080;
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  const C = { accent: "#6d5efc", accent2: "#9b5cf6", ink: "#0f1222", muted: "#6b7189", line: "#e3e6ef",
              good: "#14a44d", goodBg: "#e8f7ee", bad: "#d93a3f", badBg: "#fdecec", panel: "#ffffff", soft: "#f4f5fa" };

  function font(ctx, size, weight) { ctx.font = `${weight || 400} ${size}px ${FONT}`; }

  // Largest size (down to min) at which text fits in max pixels.
  function fit(ctx, text, max, size, weight, min) {
    let s = size;
    for (; s > (min || 22); s -= 2) {
      font(ctx, s, weight);
      if (ctx.measureText(text).width <= max) break;
    }
    font(ctx, s, weight);
    return s;
  }

  // Text cut with "…" so it never runs past max pixels (after fit() has reached its smallest size).
  function clip(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let t = String(text);
    while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  }

  function rounded(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function usable(img) {
    return !!(img && img.complete && img.naturalWidth > 0 && img.crossOrigin === "anonymous");
  }

  function draw(d, img) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.textBaseline = "alphabetic";

    // background and white panel
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, C.accent);
    g.addColorStop(1, C.accent2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.panel;
    rounded(ctx, 50, 50, W - 100, H - 100, 44);
    ctx.fill();

    const L = 110, R = W - 110, inner = R - L;

    // header: logo and date
    font(ctx, 40, 800);
    ctx.fillStyle = C.ink;
    ctx.textAlign = "left";
    ctx.fillText("Price", L, 132);
    const pw = ctx.measureText("Price").width;
    ctx.fillStyle = C.accent;
    ctx.fillText("Bridge", L + pw, 132);
    if (d.checked) {
      font(ctx, 26, 500);
      ctx.fillStyle = C.muted;
      ctx.textAlign = "right";
      ctx.fillText(d.checked, R, 130);
    }

    // product name and size
    ctx.textAlign = "left";
    ctx.fillStyle = C.muted;
    font(ctx, 28, 600);
    ctx.fillText(clip(ctx, String(d.brand || "").toUpperCase(), inner), L, 196);
    ctx.fillStyle = C.ink;
    fit(ctx, d.name, inner, 62, 800, 36);
    ctx.fillText(clip(ctx, d.name, inner), L, 258);
    if (d.label) {
      font(ctx, 32, 500);
      ctx.fillStyle = C.muted;
      ctx.fillText(clip(ctx, d.label, inner), L, 300);
    }

    // photo (only a CORS-clean one), contained in its box
    let y = 326;
    if (usable(img)) {
      const bw = inner, bh = 180;
      const s = Math.min(bw / img.naturalWidth, bh / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.drawImage(img, L + (bw - w) / 2, y + (bh - h) / 2, w, h);
      y += bh + 20;
    } else {
      y += 30;
    }

    // the two prices
    const rowH = 108, indiaWins = !(d.save > 0);
    function row(label, sub, amount, win) {
      ctx.fillStyle = win ? C.goodBg : C.soft;
      rounded(ctx, L - 20, y, inner + 40, rowH, 24);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = C.ink;
      font(ctx, 38, 700);
      ctx.fillText(label, L + 10, y + (sub ? 50 : 67));
      if (sub) {
        font(ctx, 26, 500);
        ctx.fillStyle = C.muted;
        ctx.fillText(clip(ctx, sub, inner * 0.5), L + 10, y + 86);
      }
      ctx.textAlign = "right";
      ctx.fillStyle = win ? C.good : C.ink;
      fit(ctx, amount, inner * 0.55, 58, 800, 36);
      ctx.fillText(amount, R - 10, y + 74);
      y += rowH + 14;
    }
    row("India", "", d.india, indiaWins);
    row(d.where, d.abroadLocal ? `${d.abroadLocal} in the shop` : "", d.abroad, !indiaWins);

    // verdict
    y += 4;
    ctx.textAlign = "center";
    ctx.fillStyle = indiaWins ? C.bad : C.good;
    fit(ctx, d.verdict, inner, 50, 800, 30);
    ctx.fillText(d.verdict, W / 2, y + 44);
    y += 86;

    // what the figures include, and where to check
    if (d.note) {
      font(ctx, 24, 500);
      ctx.fillStyle = C.muted;
      const words = String(d.note).split(" ");
      let line = "";
      const lines = [];
      for (const w of words) {
        const t = line ? line + " " + w : w;
        if (ctx.measureText(t).width > inner && line) { lines.push(line); line = w; } else line = t;
      }
      if (line) lines.push(line);
      lines.slice(0, 2).forEach((t, i) => ctx.fillText(t, W / 2, y + i * 31));
    }
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(L, H - 136);
    ctx.lineTo(R, H - 136);
    ctx.stroke();
    font(ctx, 32, 800);
    ctx.fillStyle = C.accent;
    const site = "pricebridge.co.in", tail = "  ·  India vs 18 countries";
    const sw = ctx.measureText(site).width;
    font(ctx, 26, 500);
    const tw = ctx.measureText(tail).width;
    ctx.textAlign = "left";
    font(ctx, 32, 800);
    ctx.fillText(site, (W - sw - tw) / 2, H - 84);
    font(ctx, 26, 500);
    ctx.fillStyle = C.muted;
    ctx.fillText(tail, (W - sw - tw) / 2 + sw, H - 84);
    return canvas;
  }

  function toBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png");
    });
  }

  async function make(d, img) {
    try {
      return await toBlob(draw(d, img));
    } catch (e) {                       // a photo that tainted the canvas after all: draw the card without it
      if (!img) throw e;
      return toBlob(draw(d, null));
    }
  }

  window.PB_SHARECARD = { make, W, H };
})();
