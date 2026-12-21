# fix(perf, a11y): faster first screen, no jumps on /w, readable landing and app header (QA R1-37, R1-38, R1-39, R1-40 part)

**Problems.**
- **R1-37 (speed).**
  - The hero screenshot, the largest element of the landing, had `loading="lazy"`. It started late.
  - On `/w` the page jumped when the stages arrived (CLS 0.286): the subtitle line and the «Tee aruanne» button appeared above the stages.
  - `/w` fetched its stages only after the page code had loaded, one step after another.
  - On a desktop the three.js model loaded at once, together with the first screen.
- **R1-38 (landing).**
  - A signed-in owner saw «Logi sisse».
  - Keyboard focus was 1 px.
  - The demo stages faded in from 35 % opacity (contrast 2.1:1 at the start).
  - At 320 px «PILDISTATUD» ran into its value.
- **R1-39 (app).**
  - With a 150 % system font the app header took 45 % of a phone screen.
  - The project subtitle left a «·» hanging at a line end on a phone.
- **R1-40, part (02-8).** Secondary buttons on `/w` («+10», «Galeriist»…) had a 1 px edge of 1.46:1: in the sun they read as captions.

**Fix** (frontend only).
- Landing hero: the picture of the shown theme is `eager`, `fetchpriority="high"`, `decoding="sync"`. `main.tsx` adds a `<link rel="preload">` for it at start (`preloadHeroShot` in `shots.ts`). The other theme's picture stays lazy and never loads.
- `/w`:
  - `main.tsx` starts the WorkerLink chunk and the stages request at once (`linkPrefetch.ts`). It reads the token without changing storage (`peekLinkToken`). The page takes that early answer once (`fetchWorkerStages`); later loads ask again.
  - The header keeps a subtitle line while loading (`LinkPageShell reserveSubtitle`).
  - The «Tee aruanne» button is there, switched off, while the stages load.
- Dashboard on a desktop: the 3D model mounts on an idle moment after it scrolls into view (`LazyMount`); the state card does not wait for it.
- Landing:
  - focus outline 3 px, like in the app;
  - demo stages change colour (`--ink-2` → `--ink`) instead of opacity;
  - the demo labels sit in a two-column grid: no overlap at 320 px;
  - signed in on this browser (Supabase session in localStorage, `session.ts`): the header link is «Minu objektid» / «My sites» / «Мои объекты» to `/dashboard`.
- App header on a phone (`AppHeader`): one row with the logo and «Menüü»; prices, settings, language and «Logi välja» are in the menu. The full row is for `lg` and up.
- `ProjectLayout` subtitle: on a phone the address and the last report are on their own lines, without «·».
- `buttonClass`: `secondary` + `touch` uses `--line-strong` for the edge (≥ 3:1, checked by check-contrast). `PercentStepper` passes `touch` to «+10», «+25», «100%»: they had no `touch` before.
- New `scripts/check-bundle.mjs`, a step of `run-checks` after the build:
  - JS budget per route, KB brotli: landing 140, `/w` 145, `/c` 140, app 230. Today: 127, 132, 124, 208.
  - Any chunk ≤ 70 KB, the entry ≤ 105 KB, the 3D model chunk ≤ 150 KB.
  - Fails on source maps, `sourceMappingURL`, `.env` files, the 3D dev page, a `service_role` key or any JWT whose role is not `anon`.

**Speed** (local build with brotli and Vercel cache headers, Fast 4G 9.2/1.5 Mbps, 170 ms RTT, Pixel 7, median of 5, LCP in ms):

| page | main, CPU 4× | branch, CPU 4× | main, CPU 2× | branch, CPU 2× | main, CPU 1× | branch, CPU 1× |
|---|---|---|---|---|---|---|
| landing, phone | 2644 | 2280–2456 | 1828 | 1644 | 1544 | 1464 |
| landing, desktop | 2844 | 2424–2484 | 1928 | 1664 | 1580 | 1432 |
| `/w` | 3088 | 2444 | 1792 | 1656 | 1524 | 1452 |
| `/w` CLS | 0.286 | 0.017 | 0.286 | 0.017 | 0.286 | 0 |

- The 2.0 s target holds at CPU 2× and 1×. At CPU 4× it does not: after the picture arrives (about 1.3 s), the landing waits for React to run.
- The next step is to load only the language in use (about 21 KB brotli less in the entry). It changes `src/i18n/index.ts`, which `claude/qa-fix-meta-locale` also changes. Do it after that branch is merged.
- On production, a cold API start adds about 0.9 s to `/w` (R1-37). That is the API region: Codex.

**Tests.**
- `tests/e2e/qa-2027-01/r2-perf-a11y.test.mjs`, 13 cases: main 0/12 (the bundle case needs a build folder), this branch 13/13.
  - hero picture eager and first in line;
  - `/w` header height constant; `/w` layout shift < 0.1; `/w` asks for the stages while the page code loads, once;
  - `/w` sheet: secondary button edges ≥ 3:1;
  - desktop 3D waits for idle;
  - landing focus ≥ 2 px; demo stages at opacity 1; no overlap at 320 px; «Minu objektid» when signed in, fits at 360 px;
  - app header ≤ 200 px of 800 at 150 % font, menu holds «Hind» and «Logi välja»;
  - no hanging «·» at 375 px, still there at 1440 px;
  - `check-bundle` passes on the build and fails on a source map, a `service_role` key, a chunk over budget.
- Unit: `src/lib/linkPrefetch.test.ts` (5), `src/features/landing/session.test.ts` (2), `src/components/ui/buttonClass.test.ts` (2). On main they fail: the modules do not exist, or the edge is `border-line`.
- Run: `QA_BASE=http://127.0.0.1:4318 QA_DIST=dist node --test tests/e2e/qa-2027-01/r2-perf-a11y.test.mjs` against a fixture build.

**Screenshots** (ET, fixture build):
- `/w` while the stages load, 390 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-w-loading-390.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-w-loading-390.png
- `/w` loaded, 390 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-w-loaded-390.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-w-loaded-390.png
- `/w` report sheet, button edges, 390 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-w-sheet-390.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-w-sheet-390.png
- app header at 150 % font, 360 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-header-font150-360.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-header-font150-360.png
- project subtitle, 375 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-subtitle-375.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-subtitle-375.png
- landing signed in, 360 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-landing-signed-in-360.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-landing-signed-in-360.png
- landing demo labels, 320 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-kv-320.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-kv-320.png
- landing keyboard focus, 1280 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/before-focus-landing-1280.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/476262b2daadf9591252760953fd96bb1de64a46/docs/qa/2027-01/r2/shots/perf-a11y/after-focus-landing-1280.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.46s, VITE_SUPABASE_URL=fixture (18s) |
| test | PASS | 27 passed (27); 190 passed (190) (12s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=224 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1182 (json=835, landing=347) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (366s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (154s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |
| check-bundle | PASS | routes=4 chunks=26 js_total_kb_br=363 house_model_kb_br=109 files=64 failures=0 (5s) |

**Not in this branch.**
- PWA manifest: `start_url` decides what a home-screen icon opens. For a worker it must stay their `/w` link. Owner decision: install for owners only, or not at all.
- Lazy locales: after `claude/qa-fix-meta-locale` (see Speed).
- Landing addressee and length (12-5, 12-7) and «60%»/«60 %» (10-9): copy, in `claude/qa-fix-et-copy` and `claude/qa-fix-landing-truth`.
- Foreman role on the phone and next-step texts for the foreman (R1-39, 04-5, 04-7): not done here, still open.

**Merge.**
- Merges without conflicts with each of the 11 other `claude/qa-fix-*` branches (`git merge-tree`).
- Files also changed in other branches, in other places of the file:
  - `WorkerLink.tsx`, `linkTransport.ts`, `ProjectDashboard.tsx`, `ProjectLayout.tsx`: worker-send, review-states, dashboard-states, owner-first-10min (client-page: `linkTransport.ts` only);
  - `linkSession.ts`: worker-send;
  - `main.tsx`: meta-locale, landing-truth;
  - `Hero.tsx`, `LandingPage.tsx`, `landing.css`, landing copy: landing-truth (copy also et-copy, worker-send).

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
