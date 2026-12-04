/*
 * PriceBridge — themes
 * Loaded in <head> so the theme is set before the page paints.
 *  - "classic": the everyday look
 *  - seasonal themes switch on by themselves during their dates ("auto"), or can be picked any time
 * Visitors choose Auto / Classic / a seasonal theme from the palette button in the top bar.
 */
(function () {
  "use strict";
  var SEASONS = [
    // from / to are [month, day], inclusive; ranges may wrap past New Year
    { id: "christmas", name: "Christmas", emoji: "🎄", from: [12, 1], to: [1, 6], greeting: "🎄 Happy holidays from PriceBridge — safe travels and happy shopping!" }
  ];
  var root = document.documentElement;
  var get = function (k, d) { try { var v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  var set = function (k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

  function inSeason(s, d) {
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
  function snowOn() { return get("snow", true) && !reduceMotion; }

  function decorate() {
    var s = root.dataset.season;
    // remove old decorations
    ["pb-snow", "pb-lights", "pb-hat", "pb-greeting"].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
    if (s !== "christmas") return;

    var bar = document.querySelector(".topbar");
    if (bar) {
      var lights = document.createElement("div");
      lights.id = "pb-lights"; lights.className = "xmas-lights"; lights.setAttribute("aria-hidden", "true");
      bar.appendChild(lights);
    }
    var logo = document.querySelector(".brand__logo");
    if (logo) {
      var hat = document.createElement("span");
      hat.id = "pb-hat"; hat.className = "xmas-hat"; hat.setAttribute("aria-hidden", "true");
      hat.innerHTML = '<svg viewBox="0 0 40 32"><path d="M4 26 C8 12 18 4 30 6 C34 7 37 12 36 17 L31 14 C24 12 16 18 14 26 Z" fill="#d6283b"/><rect x="2" y="23" width="22" height="7" rx="3.5" fill="#fff"/><circle cx="36" cy="18" r="4" fill="#fff"/></svg>';
      logo.appendChild(hat);
    }
    var footer = document.querySelector(".footer");
    if (footer) {
      var g = document.createElement("p");
      g.id = "pb-greeting"; g.className = "season-greeting";
      g.textContent = find("christmas").greeting;
      footer.insertBefore(g, footer.firstChild);
    }
    if (snowOn()) {
      var snow = document.createElement("div");
      snow.id = "pb-snow"; snow.className = "snow"; snow.setAttribute("aria-hidden", "true");
      var n = window.innerWidth < 600 ? 22 : 42, html = "";
      for (var i = 0; i < n; i++) {
        var size = 3 + Math.random() * 5, left = Math.random() * 100, dur = 9 + Math.random() * 12, delay = -Math.random() * 20,
            drift = (Math.random() * 60 - 30).toFixed(0), op = (0.45 + Math.random() * 0.5).toFixed(2);
        html += '<i style="left:' + left.toFixed(2) + "%;width:" + size.toFixed(1) + "px;height:" + size.toFixed(1) + "px;animation-duration:" + dur.toFixed(1) +
          "s;animation-delay:" + delay.toFixed(1) + "s;--drift:" + drift + "px;opacity:" + op + '"></i>';
      }
      snow.innerHTML = html;
      document.body.appendChild(snow);
    }
  }

  // ---------- theme picker (palette button in the top bar) ----------
  var ICON = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.9 1.7-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>';

  function buildPicker() {
    var actions = document.querySelector(".topbar__actions");
    if (!actions || document.getElementById("themePicker")) return;
    var wrap = document.createElement("div");
    wrap.className = "theme-picker"; wrap.id = "themePicker";
    var opts = [{ id: "auto", label: "✨ Auto", hint: "Seasonal themes on their dates" }, { id: "classic", label: "🎨 Classic", hint: "The everyday look" }]
      .concat(SEASONS.map(function (s) { return { id: s.id, label: s.emoji + " " + s.name, hint: "Any time of year" }; }));
    wrap.innerHTML =
      '<button class="icon-btn" id="themePickerBtn" aria-haspopup="true" aria-expanded="false" aria-label="Choose a theme" title="Theme">' + ICON + "</button>" +
      '<div class="theme-menu" id="themeMenu" role="menu" hidden>' +
        '<div class="theme-menu__title">Theme</div>' +
        opts.map(function (o) {
          return '<button class="theme-menu__opt" role="menuitemradio" data-season="' + o.id + '"><span>' + o.label + "</span><small>" + o.hint + "</small></button>";
        }).join("") +
        '<label class="theme-menu__snow"><input type="checkbox" id="snowToggle"> Snowfall</label>' +
      "</div>";
    var dark = document.getElementById("themeToggle");
    actions.insertBefore(wrap, dark || null);

    var btn = wrap.querySelector("#themePickerBtn"), menu = wrap.querySelector("#themeMenu"), snowBox = wrap.querySelector("#snowToggle");
    function sync() {
      wrap.querySelectorAll(".theme-menu__opt").forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.season === choice)); });
      snowBox.checked = get("snow", true);
      snowBox.parentNode.hidden = root.dataset.season !== "christmas" || reduceMotion;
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
    snowBox.addEventListener("change", function () { set("snow", snowBox.checked); decorate(); });
    document.addEventListener("click", function () { open(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") open(false); });
  }

  function init() { buildPicker(); decorate(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
