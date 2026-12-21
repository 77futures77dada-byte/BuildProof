# fix(meta): Estonian link preview and lang; own previews for /en, /ru, /w, /c; tab titles (QA R1-8, R1-28, R1-39)

**Problem.**
- R1-8 (Blocker): `<html lang="ru">`, `og:locale ru_RU`, Russian title, description and card image. Every link — landing, worker `/w`, client `/c` — showed a Russian preview in an Estonian firm's WhatsApp.
- R1-28: a browser that prefers none of ET/EN/RU (de, fi) got the Russian UI.
- R1-39 (part): the tab title was always «BuildProof».

**Fix.**
- `index.html`: `lang="et"`, Estonian description, `og:*` and `twitter:*`, `og:locale et_EE`, hreflang alternates; the block sits between `<!-- meta:start -->` and `<!-- meta:end -->`.
- `scripts/lib/meta-pages.mjs`: one entry per page (`et`, `en`, `ru`, `w`, `c`) with lang, locale, title, description, image, robots. A Vite plugin in `vite.config.ts` writes `dist/meta/{en,ru,w,c}.html` (the built index.html with that page's block). `vercel.json` rewrites `/en`, `/ru`, `/w`, `/c` to them; the catch-all stays last. `/w` and `/c` are `noindex,nofollow` in the HTML itself.
- Cards: `public/og-image.png` (ET), `og-image-en.png`, `og-image-ru.png`, drawn by `docs/og/capture.mjs` from the product tokens and fonts.
- `/en` and `/ru` are routes to the landing; `pathLocale()` in `src/i18n` opens them in that language; the landing language switcher moves between `/`, `/en`, `/ru`.
- `FALLBACK_LOCALE = 'et'`.
- `<PageTitle>`: «Etapid · BuildProof», «Sisselogimine · BuildProof» and so on, in the UI language (`pageTitle.*` in the locale files).

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-meta-locale.test.mjs`, 10 cases: raw HTML of `/` is ET with no Cyrillic; each rewrite target has its own lang, `og:locale`, title, image, url and robots; catch-all is last; `index.html` equals `metaBlock(META_PAGES.et)` and every card exists; a `de-DE` browser gets ET; `/en` is English even with ET stored and the switcher keeps the address in step; tab titles. main 1/10 (the static vercel.json order check), branch 10/10.
- `src/lib/pageTitle.test.ts`: route → title key, title format, every key in all three languages.

Run: fixture build served at `QA_BASE` as static files (vite preview), then `node --test tests/e2e/qa-2027-01/r2-meta-locale.test.mjs`. vercel rewrites do not run locally: the test reads `vercel.json` and fetches its destinations.

**Screenshots.**
- card before (RU): https://github.com/77futures77dada-byte/BuildProof/blob/6af92127c238742caad5cd8de8d757126ab120a0/docs/qa/2027-01/r2/shots/meta-locale/before-og-card.png
- card after (ET): https://github.com/77futures77dada-byte/BuildProof/blob/6af92127c238742caad5cd8de8d757126ab120a0/docs/qa/2027-01/r2/shots/meta-locale/after-og-card.png
- landing in a German browser, before (RU): https://github.com/77futures77dada-byte/BuildProof/blob/6af92127c238742caad5cd8de8d757126ab120a0/docs/qa/2027-01/r2/shots/meta-locale/before-landing-de-browser.png
- landing in a German browser, after (ET): https://github.com/77futures77dada-byte/BuildProof/blob/6af92127c238742caad5cd8de8d757126ab120a0/docs/qa/2027-01/r2/shots/meta-locale/after-landing-de-browser.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.35s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 25 passed (25); 197 passed (197) (13s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=224 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1198 (json=852, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (370s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (154s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**Waits for the owner.** The site address in `scripts/lib/meta-pages.mjs` (`SITE`) and `index.html` is the Vercel one until the own domain exists; change both together (the test checks they match). ET preview text and card wording to be approved.

**Waits for Codex.** R1-28 server side: an invite without `locale` writes `ru` into the profile (`api/invite.ts`, C11).

**Merge.** `claude/qa-fix-landing-truth`, `claude/qa-fix-legal-pages` and `claude/qa-fix-security-headers` contain this branch: the shared lines in `src/App.tsx` and `vercel.json` were resolved there once. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
