/* Affiliate links: plain links only, no script from the affiliate network (see CLAUDE.md, security rules).
   The trip guides' travel links (TRAVEL_PARTNERS in scripts/update_prices.py) use the same "link".
   Only the address of a store link changes. Prices, sums, rankings, shared messages and prices.js never use this file.

   On since 31 December 2026. TO SWITCH OFF: set "link" to "". In the same commit, update disclosure.html, privacy.html and
   about.html (tests/test_data.py fails otherwise). The address is public, so it must never contain an API key. */
(function () {
  "use strict";
  var A = {
    network: "Cuelinks",
    link: "https://linksredirect.com/?cid=346724&source=linkkit&url={url}",
    // Only stores whose programme is running there and allows text links (checked 1 January 2027).
    // Apple, Samsung and Croma were paused: add them back only when their campaign is active again.
    stores: [
      { name: "Dyson", host: "www.dyson.in", path: "/" },
      { name: "Ultrahuman", host: "www.ultrahuman.com", path: "/" }   // every country
    ]
  };

  /** The affiliate address for a store page, or "" when it should stay a normal link. */
  A.wrap = function (url) {
    if (!/^https:\/\/[^{}]+\{url\}[^{}]*$/.test(A.link)) return "";
    var u;
    try { u = new URL(url); } catch (e) { return ""; }
    if (u.protocol !== "https:") return "";
    var ok = A.stores.some(function (s) { return u.hostname === s.host && u.pathname.indexOf(s.path) === 0; });
    return ok ? A.link.split("{url}").join(encodeURIComponent(u.href)) : "";
  };
  window.PB_AFFILIATE = A;
})();
