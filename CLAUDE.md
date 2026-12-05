# PriceBridge — working rules

Static site on GitHub Pages (https://pricebridge.co.in). Prices are refreshed by
`scripts/update_prices.py` (GitHub Actions, every 6 hours). See README.md for how it works.

## Security rules: apply to every change and every new feature (OWASP)

Before committing **anything**, run `python3 scripts/security_check.py` and fix every failure.
It also runs in CI on every push, and the price bot won't publish if it fails. Details are in SECURITY.md.

When writing code:

1. **Never put untrusted text into HTML without `esc()`.** That covers catalog/prices data, the URL hash,
   localStorage and API responses. Prefer `textContent` for plain text.
2. **Every `href`/`src` built from data goes through `safeUrl()`**, so only https URLs are allowed.
3. **No inline scripts or inline event handlers** (`onclick=`, `onerror=` …), no `eval`,
   `new Function`, `document.write`, string `setTimeout`. Put JS in a `.js` file and use `addEventListener`.
4. **No third-party `<script>`s** (no analytics/CDN JS). If ever unavoidable: pin the version, add
   `integrity=` + `crossorigin`, and add the host to the CSP.
5. **New pages** must copy the CSP + referrer `<meta>` tags from `index.html` (generated pages use
   `PAGE_SECURITY` in the updater). A new external API needs its host added to `connect-src`.
   Keep the CSP strict: never add `'unsafe-inline'`/`'unsafe-eval'` to `script-src`.
6. **Validate data from outside**: numbers from APIs must be finite and in range (see `fxOk`); scraped prices
   must match the expected currency; the updater fetches only `https://` URLs.
7. **Links that open a new tab** use `target="_blank" rel="noopener"`.
8. **catalog.json**: IDs are lowercase-dash slugs; `url`/`page`/`image` are plain `https://` URLs; no HTML
   in names/notes. (`validate_catalog` enforces this.)
9. **GitHub Actions**: pin every action to a full commit SHA, keep `permissions:` minimal, never use
   `pull_request_target`, never put `${{ github.event.* }}` text inside `run:`.
10. **Secrets**: none are needed. Never commit keys, tokens, `.env` or `.claude/`.
11. **Bump the `?v=` number** on any changed .js/.css in the HTML so browsers load the fixed file.

## Git

- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never force-push.
- The price bot pushes often: `git pull --rebase` before pushing. On conflicts in generated files
  (`p/`, `prices.js`, `history.json`, `sitemap.xml`), take theirs and re-run the security check.
