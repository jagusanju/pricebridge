/* Affiliate links: plain links only, no script from the affiliate network (see CLAUDE.md, security rules).
   Only the address of a store link changes. Prices, sums, rankings, shared messages and prices.js never use this file.

   TO SWITCH ON: paste the account's link format into "link", with {url} where the store address goes, for example
   "https://<their address>/?<account id>&url={url}". This address is public, so it must never contain an API key.
   In the same commit, update disclosure.html and privacy.html (tests/test_data.py fails otherwise). Empty = off. */
(function () {
  "use strict";
  var A = {
    network: "Cuelinks",
    link: "",
    // Stores in our India prices that have a programme there (checked 28 December 2026)
    stores: [
      { name: "Apple", host: "www.apple.com", path: "/in/" },
      { name: "Samsung", host: "www.samsung.com", path: "/in/" },
      { name: "Croma", host: "www.croma.com", path: "/" },
      { name: "Dyson", host: "www.dyson.in", path: "/" },
      { name: "Ultrahuman", host: "www.ultrahuman.com", path: "/in/" }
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
