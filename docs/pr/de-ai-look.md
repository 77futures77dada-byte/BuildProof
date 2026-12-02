# claude/de-ai-look: «Чертёж» — the product stops looking AI-made

**Base:** `origin/main` 7127fe8 + Codex `codex/landing-v2` (8f17d35, PR #18) merged as is, so PR #18 lands without conflicts. Codex's landing texts and blocks are kept, including «Первый день» and «Вместо переписки». Only the visual layer is ours.
**Audit:** `docs/design/07-ai-tells.md`, with «До» (beb4efe) and «После» for each of the six signs: symmetric repeated cards, identical radii and shadows, a template font, no micro-details or own icons, fake photos, placeholder content.

## What was done
- **Tokens.** Radii are 2–4 px instead of 8–20 and pills. Shadows are gone. Elements are told apart by 1 px lines and hatching (`--hatch-*`).
- **Fonts.** Inter stays for text, max weight 500. IBM Plex Mono 400 (self-hosted, cyrillic + latin + latin-ext) sets every figure, date, percent and sheet number (`.num`, `<MonoNums>`).
- **Project header as a drawing title block.** Объект | Адрес | Дата | Ответственный | Лист N/M, in 1 px lines. On a phone it takes 2 rows.
- **Progress bar as a ruler.** Ticks every 10 % and 25 %. The 25 % review threshold crosses the bar and ends in a triangle, with a «25%» mono label. «Ждёт проверки» is hatched.
- **Statuses.** «Ждёт проверки» is hatched (a ring with hatching), «проверено» is solid; the shapes are kept.
- **Overview bottom row** in three different forms, 5/4/3: the issue log as a table, the feed as a protocol with mono time on the left, people as a compact list. Everything still fits on one screen at 1366×768 and 1440×900 (6/6).
- **Own icons.** One 1.5 px line style from the building trade: plumb line, level, helmet, tape, brick, plus service icons. `lucide-react` is removed.
- **3D model.**
  - Level marks: +0.00 / +3.00 / +6.00 / +8.80, taken from the model geometry.
  - An overall dimension line, and stage callouts on leaders with a 45° tick.
  - Mono figures; the model stays at the centre.
- **Landing.**
  - The main visual is real screenshots of the demo object «Выру, Юри 8» (overview on a desktop, «Сегодня» on a phone, light and dark) plus a self-drawing facade. Both carry the «ДЕМО-ОБЪЕКТ» stamp.
  - Six line drawings, 1.5 px, tokens only: foundation section, rafter system, framed wall with insulation, window detail, electrical panel, roof build-up. They are tied to the product's stages, and each sheet says «Типовой узел, размеры ориентировочные».
  - Removed: the pseudo-photos, the mock dashboard with invented people, and the invented founder line.
  - «Кто делает» reads `src/config/founder.ts`. It is `null`, so the block does not render.
  - The «Как это работает» animation is kept as is (owner's decision). Only its 62 colours moved to `--loop-*` tokens and every line is 1 px. It has no shadows.
- **Defects fixed.**
  - «Фундамент» was cut off in the stage list; the name now wraps.
  - The stage chips showed a native scrollbar. Now they have edge fades and arrows that are reachable with Tab and show «+N» hidden chips.
  - The «×» in the 3D stage card overlapped the stage name; it has its own column.

## Checks
`node scripts/run-checks.mjs --strict-a11y`: all PASS.
- lint 0, build, tests 139.
- check-tokens 0; only `index.html` (theme-color) is still allowlisted.
- check-contrast 118/0, check-ru-latin 0.
- check-overflow: 37 routes; overflow, touch < 48 px, text < 17 px, weight > 500, theme and sticky are all 0; fit 6/6. The landing now passes with 0 small targets and 0 small text.

## Critics
- r1 (three roles in one agent): 0 HIGH / 6 MED. Fixed 4; 1 is owner data (`founder.ts`); 1 merged into the chip arrows fix.
- r2: 0 HIGH / 0 MED for all three roles. LOW left for later: the «25%» label shows only on thick bars (thin bars show the triangle alone); the demo stamp text is 11 units in a 360-unit viewBox; about 35 `--loop-*` tokens are named by colour, not role.

## Rejected / decisions
- **Level marks.** The model has three levels and a roof, so the marks follow its geometry: +3.00 / +6.00 / +8.80. +2.80 is the roof rise.
- **«Как это работает» animation.** Not redrawn (owner). The drawn ellipse under the workers' feet is part of the picture, not a CSS shadow.
- **Drawing annotations.** SVG labels are 10–11 units, like labels on a real drawing; check-overflow does not count SVG text.

## Waiting for the owner
- **`src/config/founder.ts`:** name, contact and three sentences; the «Кто делает» block appears once it is filled.
- **Estonian texts:** drawing notes and chip arrow labels; ET currently shows English in the drawings.
- **Screenshots on the EN/ET landing** are Russian. Re-run `docs/screens/landing/capture.mjs` per language if needed.
- **Title block:** «Ответственный» shows only for the owner (no new queries), and «Дата» is today, not the date of the last report.
- **Mono figures** use weight 400 only, also in the worker zone (500 base).

Critic rounds run: 2 (one agent covering three roles). Token savers: the caveman skill (compressed replies) and narrow subagent briefs that read the diff only. No code-search plugin was available, so search used grep with ranged reads.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
