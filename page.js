/* Generated pages (/p/, /trip/, /drops/): dark-mode button, "Copy" button for alert addresses, footer year. */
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

  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    var label = btn.textContent;
    function say(t) { btn.textContent = t; setTimeout(function () { btn.textContent = label; }, 2500); }
    btn.addEventListener("click", function () {
      if (!navigator.clipboard) return say("Press and hold the address to copy");
      navigator.clipboard.writeText(btn.dataset.copy).then(function () { say("✓ Copied"); }, function () { say("Press and hold the address to copy"); });
    });
  });
})();
