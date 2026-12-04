# claude/fira-sans: Fira Sans on the whole product, 18 px body, two-column «Обзор»

**Base:** `origin/main` 8ed2249.
**Why:** owner decision 2026-12-03 — variant E («Fira Sans 18 — инженерный, технический») from the
canvas «BuildProof: варианты шрифта и компоновки Обзора».

## What was done

**1. Font, local only** (no Google Fonts in production)
- `public/fonts/fira-sans/`: 8 woff2 from `@fontsource/fira-sans@5.3.0` — weights 400 and 500, subsets
  latin, latin-ext, cyrillic, cyrillic-ext, no italic — plus `OFL.txt` (copyright line from the font's own
  name table: The Mozilla Foundation and Telefonica S.A.).
- `src/styles/tokens.css`: `@font-face` for Fira Sans with the fontsource `unicode-range`s;
  `--font-sans: "Fira Sans", "Fira Sans Fallback", system-ui, sans-serif`.
- Metric fallback «Fira Sans Fallback» = local Arial (or Liberation Sans / Arimo, same metrics; Roboto on
  Android): `size-adjust: 101.33%` = width of every ET / RU / EN locale string in Fira Sans ÷ in Arial at
  18 px (1.0207 / 1.0050 / 1.0143, mean), `ascent-override: 92.27%`, `descent-override: 26.15%`
  (Fira Sans 935 / 265 per 1000 ÷ size-adjust), `line-gap-override: 0%`.
- `index.html`: preload `fira-sans-latin-400` and `fira-sans-cyrillic-400`; the other subsets load by
  `unicode-range`, without preload.
- `public/fonts/inter/` deleted; the comment in `MonoNums.tsx` now says Fira Sans.
- `scripts/check-tokens.mjs`, rule `font`: font families still live only in `tokens.css`. The rule now also
  catches a `font:` shorthand (CSS, style object, canvas `ctx.font =`) that does not end in `var(--…)`, the
  SVG attribute `'font-family'` / `fontFamily=`, and a family name written as a string (`"Fira Sans"`,
  `"Inter"`, `Arial`, …). Probe: 10 planted violations found; the `var(--…)` forms pass.
- IBM Plex Mono for figures and dates is unchanged.

**2. Sizes** (`tokens.css`; weight never above 500, hierarchy by size and colour)

| token | before | after |
|---|---|---|
| body (`body`, `text-body`) | 17 / 1.5 | **18** / 1.5 |
| field (`text-field`, worker zone `[data-zone="field"]` and its inputs) | 18 | **19** |
| h3 | 20 | **21** |
| h2 | 24 | **26** |
| h1 | 28 | **30** |
| figure | 40 | **44** |
| xs / sm / base (lifted stock steps) | 17 | **18** |
| btn / meta | 20 / 16 | 20 / 16 (unchanged) |

Width check: the same three lines in Chrome, weight 400, `white-space: nowrap`.

| line | Inter 17 | Fira Sans 18 | difference |
|---|---|---|---|
| ET «Loo link ja saada see töötajale mis tahes sõnumirakenduses. E-posti pole vaja.» | 627.3 px | 639.4 px | **+1.9 %** |
| RU «Создайте ссылку и отправьте её рабочему в любом мессенджере. Почта не нужна.» | 704.5 px | 697.0 px | **−1.1 %** |
| EN «Create a link and send it to the worker in any messenger. No e-mail needed.» | 608.6 px | 617.3 px | **+1.4 %** |

All three are well under the 6 % limit, so body / xs / sm / base are 18. Fira Sans 500 (headings, worker
zone) is within 0.1 % of 400 in width.

**3. «Обзор» on a desktop** (`src/pages/ProjectDashboard.tsx`, `StageRow` `dense`, `src/index.css`, `house3d.css`)
- Two columns 3 : 2 from 1024 px instead of three. Left: state card, 3D model, open issues,
  «Что происходило». Right: stages, people. Photos under both. The page is at most 1120 px wide, so the
  two columns also hold past 1500 px.
- 32 px between blocks and between the columns; 24 px inside the cards (28 px from 1280 px); card titles `text-h3`.
- Nothing scrolls inside. The issue log and the feed show the first 5 rows and «Näita kõiki (N)» /
  «Показать все (N)» / «Show all (N)», which opens the rest in place (`aria-expanded`; «Näita vähem» /
  «Свернуть» / «Show less» closes it). People: first 5, the rest on «Люди». On a desktop the 3D stage chips
  wrap onto lines instead of a side-scrolling strip.
- Stage rows have room (8 px more above and below). Names are whole words: `breakHint` (soft hyphens) and
  `hyphens-auto` are gone, so «Sanitaartehnika» stays one word on one line.
- State card: «44 %» at figure size (44), «valmis» at h2 (26); on a desktop the buttons keep their own width in a row.
- The issue log always shows the urgency column (the card is wide enough now).
- 3D canvas on a desktop: `clamp(320px, 30vw, 420px)` (before: tied to the window height to fit one screen).
- A new object with no stages and nobody to add gets one column, not an empty right one.
- Phone layout unchanged (order, 3 items + «Все …»).
- Spec: `docs/design/05-ui.md` §2 (font, scale) and §7 (overview) rewritten.

**4. Everything that depends on the font**
- The 12 landing screenshots `public/landing/voru-*.webp` were taken again (`docs/screens/landing/capture.mjs`).
- `public/og-image.png` redrawn. It had no source; the new generator `docs/og/capture.mjs` renders the card
  from the `tokens.css` colours and fonts on the served app: Fira Sans words, IBM Plex Mono «64%», navy and
  the brand yellow. 140 KB → 63 KB.
- 3D labels (`house3d.css`) and SiteLoop (`.t-sans { font-family: inherit }`) use `var(--font-*)` and measure
  their text live (`getComputedTextLength`): no change needed. The site-loop poster has no lettering.
- Search: no «Inter» left in `src/`, `public/`, `index.html` or `scripts/`, except the name in the
  check-tokens ban list. It stays only in dated design audits and earlier PR descriptions under `docs/`
  (history, not rewritten).

**5. Checks** — `node scripts/run-checks.mjs` on the final commit (log: `docs/design/test-log-claude.md`)

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.31s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 24 passed (24); 174 passed (174) (12s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=219 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1158 (json=813, landing=345) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (368s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (139s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

`check-overflow` now runs every route at 360 / 390 / 768 / 1024 / 1280 / 1366 / 1440 / 1600. The old
«overview-fit» (everything on one 1366×768 screen) is replaced by «overview-layout» at 1024×768, 1280×800,
1366×768, 1440×900 and 1600×900: two columns 3 : 2 with the right blocks in each, ≥ 32 px gaps, 24–28 px
card padding, no box that scrolls inside, ≤ 5 rows in the issue log and the feed, and «Näita kõiki (8)»
opening exactly 8 feed rows. On the `origin/main` build it reports 35 failures (three inner scroll boxes,
the side-scrolling chip strip, no columns); on this branch 0.

**6. Font bundle**

| | Inter (before) | Fira Sans (after) |
|---|---|---|
| files on disk | 3 variable woff2, 152 072 B (148.5 KB) | 8 static woff2, 198 504 B (193.9 KB) |
| preloaded | latin + cyrillic, 67 004 B (65.4 KB) | latin 400 + cyrillic 400, 34 660 B (33.8 KB) |
| EN page, ET page without š / ž (latin 400 + 500) | 48 256 B (47.1 KB) | 47 928 B (46.8 KB) |
| RU page (+ cyrillic) | 67 004 B (65.4 KB) | 69 536 B (67.9 KB) |
| ET page with š / ž on screen (+ latin-ext) | 133 324 B (130.2 KB) | 141 324 B (138.0 KB) |

## Screenshots, before / after

Made by `docs/pr/fira-sans/capture.mjs` (full page; the overview on the demo object «Võru, Jüri 8» with data
in the page language, the worker page on the link fixtures). 360 runs as touch, 1280 as mouse.

Screenshots were removed from main to keep the repository small; the links point to commit ed58927.

| | Before (Inter 17, three columns) | After (Fira Sans 18, two columns) |
|---|---|---|
| Overview · ET · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-et-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-et-360.webp?raw=true) |
| Overview · EN · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-en-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-en-360.webp?raw=true) |
| Overview · RU · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-ru-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-ru-360.webp?raw=true) |
| Overview · ET · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-et-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-et-1280.webp?raw=true) |
| Overview · EN · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-en-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-en-1280.webp?raw=true) |
| Overview · RU · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-overview-ru-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-overview-ru-1280.webp?raw=true) |
| Worker link page (/w) · ET · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-et-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-et-360.webp?raw=true) |
| Worker link page (/w) · EN · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-en-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-en-360.webp?raw=true) |
| Worker link page (/w) · RU · 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-ru-360.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-ru-360.webp?raw=true) |
| Worker link page (/w) · ET · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-et-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-et-1280.webp?raw=true) |
| Worker link page (/w) · EN · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-en-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-en-1280.webp?raw=true) |
| Worker link page (/w) · RU · 1280 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/before-worker-ru-1280.webp?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/fira-sans/after-worker-ru-1280.webp?raw=true) |

## Not done / to know
- The landing keeps its own sizes from `landing.css` (body 17 px, its own h1 / h2 clamps); only its font
  changed. Moving the landing to 18 px is a separate step if wanted.
- The landing's desktop overview screenshot (1440×900) now shows the state card, the 3D model and the
  stages; issues and the feed are below its frame, because the overview no longer squeezes onto one screen.
- Ghost link-buttons («Kõik inimesed», «Näita kõiki», «Kõik fotod») start 20 px in from the card text, as
  everywhere in the app: `buttonClass` size `px-5` wins over the extra `px-1`. Not changed here.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
