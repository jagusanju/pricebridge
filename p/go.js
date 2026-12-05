/* Shared links (/p/<id>/#v=…&c=…) forward to that exact view in the app. Kept out of the page
 * itself so the Content-Security-Policy can forbid inline scripts. */
(function () {
  var m = /^\/p\/([a-z0-9-]+)\/?/.exec(location.pathname);
  if (m && /(^#|&)v=/.test(location.hash)) location.replace("/#p=" + m[1] + "&" + location.hash.slice(1));
})();
