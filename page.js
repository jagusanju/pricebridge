/* Generated pages (/p/, /trip/, /drops/): dark-mode button, "Copy" button for alert addresses, "Show more countries", footer year. */
(function () {
  "use strict";
  var toggle = document.getElementById("themeToggle"), root = document.documentElement;
  if (toggle) toggle.addEventListener("click", function () {
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("pb:theme", JSON.stringify(next)); } catch (e) { /* private mode */ }
  });
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // "Show N more countries" under a price table
  document.querySelectorAll("[data-more]").forEach(function (btn) {
    var rows = btn.previousElementSibling.querySelectorAll("tr[hidden]"), label = btn.textContent;
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") !== "true";
      rows.forEach(function (r) { r.hidden = !open; });
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? btn.dataset.less || "Show less" : label;
    });
  });

  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    var label = btn.textContent;
    function say(t) { btn.textContent = t; setTimeout(function () { btn.textContent = label; }, 2500); }
    btn.addEventListener("click", function () {
      if (!navigator.clipboard) return say("Press and hold the address to copy");
      navigator.clipboard.writeText(btn.dataset.copy).then(function () { say("✓ Copied"); }, function () { say("Press and hold the address to copy"); });
    });
  });
})();
