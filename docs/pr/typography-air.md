# claude/typography-air: line height, air, nothing cut

**Base:** `origin/main` e4deda8.
**Why:** the owner's remark «интерфейс выглядит тесно, текст не влазит».
Measured on prod: the landing h1 was 36.9 px / 1.08, subheadings 21 px / 1.2,
list items 17 px / 1.10. The landing header put logo, «Тема», ET/RU/EN, «Войти»
and the CTA on one line, and «Тема» was cut.

**Font sizes are not reduced.** The 17 px minimum stays.

## What was done

**a) Tokens** (`src/styles/tokens.css`, `landing.css`)

| | Before | After |
|---|---|---|
| body / field / text-sm / text-base | 1.4–1.45 | 1.5 |
| meta / text-xs | 1.35 | 1.45 |
| h1 / h2 / h3 (app) | 1.15 / 1.2 / 1.25 | 1.2 / 1.25 / 1.25 |
| landing h1 / h2 / h3 | 1.08 / 1.08 / 1.2 | 1.2 / 1.2 / 1.25 |
| landing `font:` shorthands without a line height (computed as `normal` ≈ 1.1–1.2) | — | 1.45 |
| capital labels (`.uppercase`) | 0 | +0.04em |
| paragraphs | full column | at most 65ch (plain text only: banners and boxes keep the column width) |

**b) Header**
- The theme choice is no longer in the header row.
  - App and review queue: a «Настройки» button opens a small panel with the
    theme. On phones it sits next to the language switch.
  - Sign-in screens: the theme is under the form.
  - Landing: the theme is in the footer.
- The header keeps language and «Войти» / the CTA.
- Landing nav: with the word mark it needs about 452 px (ET «Logi sisse»).
  Below 480 px it shows only the logo mark; the link keeps its label.
  ET/RU/EN never shrink: at 360–420 px «EN» used to be cut.
- 1024–1279 px: the tabs and «Проверить отчёты» / «Статус объекта» did not fit
  one row, and the tab «Ссылки» was cut. Now the tabs keep the whole row and
  the two buttons go under them. From 1280 px it is one row again.

**c) Air**: wider gaps and padding in:
- object cards;
- the stage list;
- the event feed;
- issues;
- the link list and the link form;
- the review queue;
- the unsent banner;
- the bottom action bar.

List items are now 8–16 px apart.

To keep the desktop overview fitting 1440×900 and 1366×768 (the owner's
earlier rule, checked by `check-overflow`), the 3D model's window-tied height
gives 40 px to the taller rows (`100dvh − 572px`). The one-line dense stage
rows keep a 1.3 line height.

**d) User-entered names wrap instead of being cut.** `truncate` and
`line-clamp` were replaced with `overflow-wrap:anywhere` in:
- the project name and address;
- stage names (stage rows, 3D legend rows, report sheets, «Сегодня»);
- issue titles and people in the overview cards;
- the owner's name.

The overview issue log drops the urgency column below 1280 px and marks an
urgent issue in the № cell, so a wrapped title has room. In the stamp, the
address moves under its label when the cell is narrow, so words are not
broken.

**e) `check-overflow`** keeps its widths: 360 / 390 / 768 / 1024 / 1440,
light and dark, 40 screens. Two new kinds of failure:
- `CUT`: text or a control pushed past an `overflow: hidden/clip` box, up to
  the nearest scroll container. Also ellipsis, `nowrap` + hidden, and line
  clamp. It catches the «EN» cut in the landing nav, which the old overflow
  check counted as contained.
- `LINE-HEIGHT`: running text under 20 px that takes two or more lines with a
  line height below 1.3. Headings are allowed 1.2–1.25.

The self-test plants one case of each kind. New screens: the dead worker
link, and the foreman's stages and issues.

**f) Landing screenshots**: all 12 `public/landing/voru-*.webp` were taken
again with `docs/screens/landing/capture.mjs`: 2 views × ET/EN/RU ×
light/dark.

## Before / after (fixtures, RU)

Screenshots were removed from main to keep the repository small; the links point to commit ed58927.

| Screen | Before | After |
|---|---|---|
| Landing 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/landing-360-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/landing-360-after.png?raw=true) |
| Landing 1024 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/landing-1024-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/landing-1024-after.png?raw=true) |
| Overview 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/overview-360-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/overview-360-after.png?raw=true) |
| Overview 1024 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/overview-1024-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/overview-1024-after.png?raw=true) |
| Worker «Сегодня» 360 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/worker-today-360-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/worker-today-360-after.png?raw=true) |
| Worker «Сегодня» 1024 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/worker-today-1024-before.png?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/typography-air/worker-today-1024-after.png?raw=true) |

The files are in `docs/pr/typography-air/`. Each image shows the top of the
page: 1400 px tall at 360 and 1100 px tall at 1024.

## Checks

`npm run lint`, `npm test` and the build passed. `node scripts/run-checks.mjs`
passed every step: lint, build, test, tokens, contrast, ru-latin, overflow
(clipped 0, tight 0, fit 6/6 at both sizes), lang-mix and link-sheets. The
runs are logged in `docs/design/test-log-claude.md`.

## Not done / left
- The landing word mark is hidden below 480 px; only the logo mark shows.
  The alternative was a second header row on phones, which takes about 56 px
  of a sticky header.
- At 1024–1279 px the project header is one row taller, because the buttons
  sit under the tabs.
- The dense overview cards (issues, feed, people) still scroll inside their
  fixed 152 px height. That keeps the 1440×900 fit.
- No colours or texts were changed. The «Настройки» button reuses the
  existing `nav.settings` key.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
