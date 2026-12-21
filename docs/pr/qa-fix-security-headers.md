# fix(security): security headers in vercel.json (QA R1-27)

**Problem (R1-27).** Prod sent only HSTS. No CSP, no `frame-ancestors` / `X-Frame-Options` (the app could be framed for clickjacking), no `nosniff`, no `Permissions-Policy`. On `/w` and `/c` the token-bearing pages set `no-referrer` only with a meta tag added after JS runs.

**Fix.** `vercel.json` → `headers`:
- every path: `Content-Security-Policy` (`default-src 'self'`; scripts only from the site plus the two inline scripts of `index.html` by sha256; images, API and storage from `https://*.supabase.co`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`), `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()`, `Cross-Origin-Opener-Policy: same-origin`;
- `/w` and `/c`: `Referrer-Policy: no-referrer` from the server; other paths `strict-origin-when-cross-origin`.
- No `unsafe-eval`, no `unsafe-inline` for scripts. `style-src` keeps `'unsafe-inline'` (React style attributes).
- The Supabase host of prod is `<ref>.supabase.co` (checked in the prod bundle without signing in, 3 requests).
- Upload limits already exist on the server: bucket `file_size_limit` 10 MB and `image/jpeg|png|webp` only (migrations 000, 001); the app downsizes photos to 1600 px before upload.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-security-headers.test.mjs`, 12 cases. It serves a built `dist/` itself with the headers of `vercel.json` (Vercel does not run locally) and opens landing, login, dashboard, overview with the 3D model, photos, worker link and client link in Chrome: zero CSP violations. Also: header values per path, `no-referrer` on `/w` and `/c`, inline-script hashes, a page from another origin cannot frame the app, no source maps or server secrets in the build. With main's `vercel.json` (`QA_VERCEL_JSON`): 4 fail (headers, referrer, hashes, framing), 8 pass (pages without CSP have nothing to violate; bundle scan).
- Detector checked: with one script hash removed the worker link page reports the violation.
- `src/lib/securityHeaders.test.ts`: 4 unit cases in `npm test`; editing an inline script of `index.html` without a new hash fails here, not on prod.

Run: `QA_DIST=dist node --test tests/e2e/qa-2027-01/r2-security-headers.test.mjs` after a fixture build.

**Screenshots** (a page from another origin frames `/login`):
- before: https://github.com/77futures77dada-byte/BuildProof/blob/78644793780dd58648f2df2723a228d70c7e7688/docs/qa/2027-01/r2/shots/security-headers/before-foreign-frame.png
- after: https://github.com/77futures77dada-byte/BuildProof/blob/78644793780dd58648f2df2723a228d70c7e7688/docs/qa/2027-01/r2/shots/security-headers/after-foreign-frame.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.86s, VITE_SUPABASE_URL=fixture (20s) |
| test | PASS | 25 passed (25); 185 passed (185) (12s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=222 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1181 (json=835, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (372s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (155s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**After merge.** One `curl -I https://build-proof-three.vercel.app/w` to see the headers on prod; Vercel preview deployments add the `vercel.live` toolbar script, which this CSP blocks on previews only.

**Merge.** This branch contains `claude/qa-fix-meta-locale`: `vercel.json` has its rewrites and these headers together; the inline-script hashes still match. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
