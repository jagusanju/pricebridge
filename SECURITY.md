# Security

PriceBridge is a static site (GitHub Pages) with no logins, no server code and no user data
leaving the browser. Its security work follows the **OWASP Top 10** and the **OWASP
Secure Headers / XSS / CSP cheat sheets**, adapted for a static site.

## Reporting a problem

Please report vulnerabilities privately via
[GitHub security advisories](https://github.com/jagusanju/pricebridge/security/advisories/new)
(also listed in [`/.well-known/security.txt`](.well-known/security.txt)). Don't open a public issue.

## What protects the site

| OWASP risk | Protection |
|---|---|
| **A03 Injection / XSS** | All text inserted into HTML goes through `esc()`; every link and image URL goes through `safeUrl()` (https only, so no `javascript:`); no `eval`, `new Function`, `document.write` or inline event handlers; JSON-LD escapes `<`, `>` and `&`; generated pages are HTML-escaped. |
| **A05 Misconfiguration** | Strict **Content-Security-Policy** on every page (scripts only from this site, no inline scripts, `object-src 'none'`, `base-uri` locked, HTTPS upgrade); `strict-origin-when-cross-origin` referrer policy; clickjacking guard in `theme.js` (GitHub Pages can't send `X-Frame-Options`); HTTPS enforced by GitHub Pages; only listed public files are published (`scripts/build_site.py`), so scripts, tests and catalog data stay private. |
| **A08 Data integrity** | `catalog.json` is validated before any page is built (safe IDs, https-only URLs, no HTML in text); the price updater fetches only https URLs, caps response size and rejects wrong-currency prices; third-party exchange rates are accepted only as sane positive numbers. |
| **A06 Vulnerable components / supply chain** | No third-party JavaScript at all; GitHub Actions pinned to full commit SHAs and kept current by Dependabot; least-privilege workflow permissions; no `pull_request_target`. |
| **A02 Secrets** | No secrets are needed or stored; every push is scanned for keys/tokens; `.claude/` is gitignored. |
| **A09 Monitoring** | The security check and the full test suite gate every deploy (`deploy.yml`); the security check also runs weekly. |

## The automatic check

```bash
python3 scripts/security_check.py
```

It fails (and blocks the price bot from publishing) if any page is missing its CSP or referrer
policy, has an inline script or event handler, loads a third-party script, links over `http://`,
has unsafe JSON-LD; if any JavaScript uses a dangerous sink; if `catalog.json` has unsafe IDs,
URLs or text; if a workflow isn't pinned or lacks a `permissions:` block; or if a secret appears
in the repository.

## Known limits

- GitHub Pages can't send HTTP response headers, so the CSP is a `<meta>` tag. `frame-ancestors`,
  `X-Frame-Options`, `X-Content-Type-Options` and `Permissions-Policy` need real headers. Putting
  the site behind Cloudflare (free plan) would allow adding them.
- `style-src` allows inline styles (the UI uses `style=` attributes). Scripts are still fully locked down.
- Google Fonts CSS is generated per browser, so it can't use Subresource Integrity. It's a stylesheet, not a script.
