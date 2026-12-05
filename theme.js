/*
 * PriceBridge — themes
 * Loaded in <head> so the theme is set before the page paints.
 *  - "classic": the everyday look
 *  - seasonal themes switch on by themselves during their dates ("auto"), or can be picked any time
 * Visitors choose Auto / Classic / a seasonal theme from the palette button in the top bar.
 *
 * Adding a season: add an entry to SEASONS (fixed dates: from/to; moving festivals: peaks + before/after)
 * and a :root[data-season="<id>"] block in theme.css.
 */
(function () {
  "use strict";
  var SEASONS = [
    {
      id: "diwali", name: "Diwali", emoji: "🪔",
      // Lakshmi Puja date per year (lunar calendar); theme runs a week before until Bhai Dooj
      peaks: { 2026: [11, 8], 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26] }, before: 7, after: 3,
      fx: "sparkles", fxLabel: "Sparkles",
      greeting: "🪔 Happy Diwali from PriceBridge — may the festival of lights bring you joy, prosperity and great deals!"
    },
    {
      id: "christmas", name: "Christmas", emoji: "🎄",
      from: [12, 1], to: [1, 6],               // [month, day], inclusive; may wrap past New Year
      fx: "snow", fxLabel: "Snowfall",
      greeting: "🎄 Happy holidays from PriceBridge — safe travels and happy shopping!"
    }
  ];
  // Clickjacking protection: GitHub Pages can't send X-Frame-Options / frame-ancestors,
  // so refuse to run inside another site's frame.
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";   // stays hidden if the frame blocks the break-out
    try { window.top.location.replace(window.self.location.href); } catch (e) { /* sandboxed frame */ }
  }
  var root = document.documentElement;
  var get = function (k, d) { try { var v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  var set = function (k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

  function inSeason(s, d) {
    if (s.peaks) {
      var p = s.peaks[d.getFullYear()];
      if (!p) return false;
      // calendar-day arithmetic (not 24h steps), so daylight-saving changes can't shift the window
      var y = d.getFullYear(), today = new Date(y, d.getMonth(), d.getDate()),
          start = new Date(y, p[0] - 1, p[1] - s.before), end = new Date(y, p[0] - 1, p[1] + s.after);
      return today >= start && today <= end;
    }
    var md = (d.getMonth() + 1) * 100 + d.getDate(), a = s.from[0] * 100 + s.from[1], b = s.to[0] * 100 + s.to[1];
    return a <= b ? md >= a && md <= b : md >= a || md <= b;
  }
  function seasonal() {
    var now = new Date();
    for (var i = 0; i < SEASONS.length; i++) if (inSeason(SEASONS[i], now)) return SEASONS[i].id;
    return "classic";
  }
  function find(id) { for (var i = 0; i < SEASONS.length; i++) if (SEASONS[i].id === id) return SEASONS[i]; return null; }

  // dark/light before first paint (the page scripts keep managing the toggle)
  if (!root.dataset.theme) root.dataset.theme = get("theme", null) || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  var choice = get("season", "auto");                 // "auto" | "classic" | a season id
  if (choice !== "auto" && choice !== "classic" && !find(choice)) choice = "auto";
  function resolve() { return choice === "auto" ? seasonal() : choice; }
  root.dataset.season = resolve();

  // ---------- decorations ----------
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function fxOn() { return get("fx", get("snow", true)) && !reduceMotion; }   // "snow" = older setting name

  var HAT = '<svg viewBox="0 0 40 32"><path d="M4 26 C8 12 18 4 30 6 C34 7 37 12 36 17 L31 14 C24 12 16 18 14 26 Z" fill="#d6283b"/><rect x="2" y="23" width="22" height="7" rx="3.5" fill="#fff"/><circle cx="36" cy="18" r="4" fill="#fff"/></svg>';
  var DIYA = '<svg viewBox="0 0 40 36"><defs><radialGradient id="pbFlame" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff6c2"/><stop offset=".45" stop-color="#ffc233"/><stop offset="1" stop-color="#ff6a00"/></radialGradient></defs>' +
    '<path class="diya-flame" d="M20 2 C24 9 26 13 26 17 A6 6 0 0 1 14 17 C14 13 16 9 20 2 Z" fill="url(#pbFlame)"/>' +
    '<path d="M3 21 H37 C36 30 29 35 20 35 C11 35 4 30 3 21 Z" fill="#c2410c"/><path d="M3 21 H37 C35 24 28 26 20 26 C12 26 5 24 3 21 Z" fill="#f59e0b"/>' +
    '<circle cx="11" cy="29" r="1.6" fill="#fde68a"/><circle cx="20" cy="31" r="1.6" fill="#fde68a"/><circle cx="29" cy="29" r="1.6" fill="#fde68a"/></svg>';

  function particles(kind) {
    var layer = document.createElement("div");
    layer.id = "pb-fx"; layer.className = kind; layer.setAttribute("aria-hidden", "true");
    var n = window.innerWidth < 600 ? 12 : 24, html = "";
    for (var i = 0; i < n; i++) {
      var size = kind === "snow" ? 3 + Math.random() * 5 : 2 + Math.random() * 4, left = Math.random() * 100,
          dur = kind === "snow" ? 9 + Math.random() * 12 : 7 + Math.random() * 9, delay = -Math.random() * 20,
          drift = (Math.random() * 60 - 30).toFixed(0), op = (0.45 + Math.random() * 0.5).toFixed(2);
      html += '<i style="left:' + left.toFixed(2) + "%;width:" + size.toFixed(1) + "px;height:" + size.toFixed(1) + "px;animation-duration:" + dur.toFixed(1) +
        "s;animation-delay:" + delay.toFixed(1) + "s;--drift:" + drift + "px;--op:" + op + ";opacity:" + op + '"></i>';
    }
    layer.innerHTML = html;
    (document.querySelector(".topbar") || document.body).appendChild(layer);   // festive effects stay in the header
  }

  function decorate() {
    var s = find(root.dataset.season);
    ["pb-fx", "pb-garland", "pb-badge", "pb-greeting"].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
    if (!s) return;

    var bar = document.querySelector(".topbar");
    if (bar) {
      var garland = document.createElement("div");
      garland.id = "pb-garland"; garland.setAttribute("aria-hidden", "true");
      garland.className = s.id === "diwali" ? "toran" : "xmas-lights";
      if (s.id === "diwali") {   // marigold toran with hanging diya-lamps
        var html = "", n = Math.max(6, Math.round(window.innerWidth / 150));
        for (var i = 0; i < n; i++) html += '<span style="left:' + ((i + 0.5) * 100 / n).toFixed(2) + "%;animation-delay:" + (-i * 0.35).toFixed(2) + 's"></span>';
        garland.innerHTML = html;
      }
      bar.appendChild(garland);
    }
    var logo = document.querySelector(".brand__logo");
    if (logo) {
      var badge = document.createElement("span");
      badge.id = "pb-badge"; badge.setAttribute("aria-hidden", "true");
      badge.className = s.id === "diwali" ? "diya-badge" : "xmas-hat";
      badge.innerHTML = s.id === "diwali" ? DIYA : HAT;
      logo.appendChild(badge);
    }
    var footer = document.querySelector(".footer");
    if (footer) {
      var g = document.createElement("p");
      g.id = "pb-greeting"; g.className = "season-greeting";
      g.textContent = s.greeting;
      footer.insertBefore(g, footer.firstChild);
    }
    if (fxOn()) particles(s.fx);
  }

  // ---------- theme picker (palette button in the top bar) ----------
  var ICON = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.9 1.7-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>';

  function buildPicker() {
    var actions = document.querySelector(".topbar__actions");
    if (!actions || document.getElementById("themePicker")) return;
    var wrap = document.createElement("div");
    wrap.className = "theme-picker"; wrap.id = "themePicker";
    var opts = [{ id: "auto", label: "✨ Auto", hint: "Festive themes on their dates" }, { id: "classic", label: "🎨 Classic", hint: "The everyday look" }]
      .concat(SEASONS.map(function (s) { return { id: s.id, label: s.emoji + " " + s.name, hint: "Any time of year" }; }));
    wrap.innerHTML =
      '<button class="icon-btn" id="themePickerBtn" aria-haspopup="true" aria-expanded="false" aria-label="Choose a theme" title="Theme">' + ICON + "</button>" +
      '<div class="theme-menu" id="themeMenu" role="menu" hidden>' +
        '<div class="theme-menu__title">Theme</div>' +
        opts.map(function (o) {
          return '<button class="theme-menu__opt" role="menuitemradio" data-season="' + o.id + '"><span>' + o.label + "</span><small>" + o.hint + "</small></button>";
        }).join("") +
        '<label class="theme-menu__snow"><input type="checkbox" id="fxToggle"> <span id="fxLabel">Effects</span></label>' +
      "</div>";
    var dark = document.getElementById("themeToggle");
    actions.insertBefore(wrap, dark || null);

    var btn = wrap.querySelector("#themePickerBtn"), menu = wrap.querySelector("#themeMenu"), fxBox = wrap.querySelector("#fxToggle");
    function sync() {
      wrap.querySelectorAll(".theme-menu__opt").forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.season === choice)); });
      var s = find(root.dataset.season);
      fxBox.checked = get("fx", get("snow", true));
      fxBox.parentNode.hidden = !s || reduceMotion;
      if (s) wrap.querySelector("#fxLabel").textContent = s.fxLabel;
    }
    function open(v) { menu.hidden = !v; btn.setAttribute("aria-expanded", String(v)); if (v) sync(); }
    btn.addEventListener("click", function (e) { e.stopPropagation(); open(menu.hidden); });
    menu.addEventListener("click", function (e) {
      e.stopPropagation();
      var o = e.target.closest(".theme-menu__opt");
      if (!o) return;
      choice = o.dataset.season; set("season", choice);
      root.dataset.season = resolve();
      decorate(); sync();
    });
    fxBox.addEventListener("change", function () { set("fx", fxBox.checked); decorate(); });
    document.addEventListener("click", function () { open(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") open(false); });
  }

  function init() { buildPicker(); decorate(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
