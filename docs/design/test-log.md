# Test log — app redesign

Appended by `node scripts/run-checks.mjs --step "<name>"` after every step (see design-brief §0).
Checks: lint, build (fixture Supabase, `ALLOW_PLACEHOLDERS=1`), test, check-tokens (`--report` until
implementation starts), check-ru-latin, check-overflow (DOM: 360/390/768/1440 × light/dark; a11y counts
are warnings unless `--strict-a11y`).

## 2026-11-25T21:59:55Z — Этап 0 baseline

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.15s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 8 passed (8); 38 passed (38) (9s) |
| check-tokens (report) | REPORT | total=763 hex=290 colorfn=17 font=21 palette=435 files=58 scanned=118 allowlisted=0 (1s) |
| check-ru-latin | FAIL | offending=4 strings=562 (json=283, landing=279) (0s) |
| check-overflow | PASS | routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=203 a11y_small_text=588 (a11y = warnings; --strict-a11y to fail) (124s) |

<details><summary>check-ru-latin: first lines of the failure</summary>

```
src/i18n/locales/ru.json language.et: [Eesti] «Eesti»
src/i18n/locales/ru.json language.en: [English] «English»
src/i18n/locales/ru.json image.canvasUnavailable: [canvas] «Не удалось обработать изображение (canvas недоступен).»
src/features/landing/copy/ru.ts:197: [Push] «Push-уведомление (если страница добавлена на главный экран) и письмо, сразу бригадиру и вам. SMS и Telegram добавим позже, сейчас их не обещаем.»
check-ru-latin: offending=4 strings=562 (json=283, landing=279)
```
</details>

## 2026-11-25T22:04:12Z — Этап 0: харнесс + исправление RU-строк

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.19s, VITE_SUPABASE_URL=fixture (15s) |
| test | PASS | 8 passed (8); 38 passed (38) (9s) |
| check-tokens (report) | REPORT | total=763 hex=290 colorfn=17 font=21 palette=435 files=58 scanned=118 allowlisted=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=562 (json=283, landing=279) (0s) |
| check-overflow | PASS | routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=203 a11y_small_text=588 (a11y = warnings; --strict-a11y to fail) (124s) |

## 2026-11-26T20:05:10Z — UI foundation: fonts (Onest in, Plex out)

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.03s, VITE_SUPABASE_URL=fixture (12s) |
| test | PASS | 8 passed (8); 38 passed (38) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=139 allowlisted=41 temporary=36 (0s) |
| check-ru-latin | PASS | offending=0 strings=562 (json=283, landing=279) (0s) |
| check-overflow | FAIL | routes=31 loads=248 overflow_failures=80 render_failures=0 page_errors=0 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail) (123s) |

<details><summary>check-overflow: first lines of the failure</summary>

```
OVERFLOW project overview /project/p1 @360: scrollWidth 394 > 360; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project overview /project/p1 @390: scrollWidth 394 > 390; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project overview (new) /project/p4 @360: scrollWidth 394 > 360; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project overview (new) /project/p4 @390: scrollWidth 394 > 390; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project today (gc → overview) /project/p1/today @360: scrollWidth 394 > 360; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project today (gc → overview) /project/p1/today @390: scrollWidth 394 > 390; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project stages /project/p1/stages @360: scrollWidth 394 > 360; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project stages /project/p1/stages @390: scrollWidth 394 > 390; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project photos /project/p1/photos @360: scrollWidth 394 > 360; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
OVERFLOW project photos /project/p1/photos @390: scrollWidth 394 > 390; header.bp-nav > div.mx-auto.flex.max-w-5xl > div.flex.items-center.gap-2 (w 246, right 394)
```
</details>

## 2026-11-26T20:11:19Z — UI foundation: tokens, theme root, strict check-tokens

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.04s, VITE_SUPABASE_URL=fixture (13s) |
| test | PASS | 8 passed (8); 38 passed (38) (8s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=129 allowlisted=41 temporary=36 (0s) |
| check-ru-latin | PASS | offending=0 strings=562 (json=283, landing=279) (0s) |
| check-overflow | PASS | routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail) (116s) |

## 2026-11-26T20:14:20Z — UI foundation: shared components

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.08s, VITE_SUPABASE_URL=fixture (13s) |
| test | PASS | 9 passed (9); 40 passed (40) (8s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=139 allowlisted=41 temporary=36 (0s) |
| check-ru-latin | PASS | offending=0 strings=562 (json=283, landing=279) (0s) |
| check-overflow | PASS | routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail) (118s) |

## 2026-11-26T20:16:55Z — UI foundation: 05-ui.md

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.01s, VITE_SUPABASE_URL=fixture (14s) |
| test | PASS | 9 passed (9); 40 passed (40) (8s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=139 allowlisted=41 temporary=36 (0s) |
| check-ru-latin | PASS | offending=0 strings=562 (json=283, landing=279) (0s) |
| check-overflow | PASS | routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail) (119s) |

## 2026-11-26T20:21:25Z — Тексты: 04-copy → locales

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.05s, VITE_SUPABASE_URL=fixture (13s) |
| test | PASS | 9 passed (9); 40 passed (40) (8s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=139 allowlisted=41 temporary=36 (0s) |
| check-ru-latin | PASS | offending=0 strings=801 (json=522, landing=279) (0s) |
| check-overflow | FAIL | routes=31 loads=248 overflow_failures=0 render_failures=2 page_errors=1 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail) (6983s) |

<details><summary>check-overflow: first lines of the failure</summary>

```
RENDER project settings /project/p1/settings @1440 dark: root text 0 chars, final path /project/p1/settings
ERROR project settings /project/p1/settings: pageerror: Failed to fetch dynamically imported module: http://127.0.0.1:4390/assets/App-DzPbowl1.js
RENDER not-found signed in /no-such-page @1440 dark: page.goto: net::ERR_NETWORK_IO_SUSPENDED at http://127.0.0.1:4390/no-such-page
check-overflow: routes=31 loads=248 overflow_failures=0 render_failures=2 page_errors=1 a11y_small_targets=191 a11y_small_text=101 (a11y = warnings; --strict-a11y to fail)
```
</details>

## 2026-11-27 — повтор check-overflow после шага «Тексты»

Предыдущий FAIL (render_failures=2, page_errors=1, ERR_NETWORK_IO_SUSPENDED, 6983 s) — машина уходила в сон. Повтор: PASS — routes=31 loads=248 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=191 a11y_small_text=101.

## 2026-11-27T08:46:50Z — слияние 4 групп, без legacy-bridge

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.22s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 12 passed (12); 75 passed (75) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=167 allowlisted=5 temporary=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=813 (json=534, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=8 a11y_small_text=95 (a11y = warnings; --strict-a11y to fail) (123s) |

## 2026-11-27T08:57:21Z — 4 группы слиты; legacy-bridge удалён; проверка «Отправить» 360×553

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.19s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 12 passed (12); 75 passed (75) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=167 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=813 (json=534, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (131s) |

## 2026-11-27T09:11:10Z — правки критиков r1

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.17s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=168 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=820 (json=541, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (132s) |

## 2026-11-27T09:18:41Z — правки критиков r2

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.23s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=827 (json=548, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (132s) |

## 2026-11-27T09:23:57Z — LOW после r3

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.12s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (133s) |

## 2026-11-27T13:21:27Z — r4 (инлайн): блок черновика, отступ шапки листа

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.25s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (140s) |

## 2026-11-27T13:41:57Z — ui-weight-fix: на ступень легче

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.16s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (134s) |

## 2026-11-27T13:56:17Z — navy-theme: токены, переключатель, 3D на токенах

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.16s, VITE_SUPABASE_URL=fixture (18s) |
| test | PASS | 14 passed (14); 84 passed (84) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=171 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=74 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=823 (json=544, landing=279) (0s) |
| check-overflow | FAIL | routes=32 loads=256 overflow_failures=24 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (131s) |

<details><summary>check-overflow: first lines of the failure</summary>

```
OVERFLOW login /login @360: scrollWidth 477 > 360; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW login /login @390: scrollWidth 477 > 390; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW protected-signed-out /dashboard @360: scrollWidth 477 > 360; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW protected-signed-out /dashboard @390: scrollWidth 477 > 390; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW not-found /no-such-page @360: scrollWidth 477 > 360; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW not-found /no-such-page @390: scrollWidth 477 > 390; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW onboarding (no company) /dashboard @360: scrollWidth 477 > 360; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW onboarding (no company) /dashboard @390: scrollWidth 477 > 390; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW not-found signed in /no-such-page @360: scrollWidth 477 > 360; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
OVERFLOW not-found signed in /no-such-page @390: scrollWidth 477 > 390; div.flex.min-h-svh.flex-col > header.flex.items-center.justify-between > div.inline-flex.shrink-0.gap-2 (w 168, right 477)
```
</details>

## 2026-11-27T14:06:34Z — navy-theme: шапка входа с переносом

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (4s) |
| build | PASS | built in 1.76s, VITE_SUPABASE_URL=fixture (26s) |
| test | PASS | 14 passed (14); 84 passed (84) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=171 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=74 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=823 (json=544, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (138s) |

## 2026-11-27T14:15:21Z — navy r1: правки критиков

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=1 errors=0 (3s) |
| build | PASS | built in 2.08s, VITE_SUPABASE_URL=fixture (23s) |
| test | PASS | 14 passed (14); 105 passed (105) (13s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=171 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (1s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (160s) |

## 2026-11-27T14:24:31Z — navy r2: шапка не закреплена на телефоне, проверка sticky-top

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.13s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 14 passed (14); 105 passed (105) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=171 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (169s) |

## 2026-11-27T14:29:20Z — navy r3: порядок фокуса в шапке

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.24s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 14 passed (14); 105 passed (105) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=171 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (171s) |

## 2026-11-27T13:58:55Z — C K15 and company email

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.39s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 13 passed (13); 80 passed (80) (13s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (a11y = warnings; --strict-a11y to fail) (151s) |

## 2026-11-27T14:03:56Z — C final before commit

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.89s, VITE_SUPABASE_URL=fixture (26s) |
| test | PASS | 13 passed (13); 80 passed (80) (14s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (1s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (a11y = warnings; --strict-a11y to fail) (151s) |

## 2026-11-27T14:14:37Z — C public-domain gate final

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.19s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 13 passed (13); 80 passed (80) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (a11y = warnings; --strict-a11y to fail) (140s) |

## 2026-11-27T14:41:50Z — C 006 backfill and sequential confirmation

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (4s) |
| build | PASS | built in 2.37s, VITE_SUPABASE_URL=fixture (24s) |
| test | PASS | 13 passed (13); 80 passed (80) (17s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=169 allowlisted=5 temporary=0 (1s) |
| check-ru-latin | PASS | offending=0 strings=819 (json=540, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 send_checks=8 send_failures=0 landing_small_targets=8 landing_small_text=95 (a11y = warnings; --strict-a11y to fail) (183s) |

## 2026-11-27T14:40:06Z — overview-b: панель 33% · 3D · этапы

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.20s, VITE_SUPABASE_URL=fixture (20s) |
| test | PASS | 14 passed (14); 105 passed (105) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (0s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=256 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (222s) |

## 2026-11-27T14:49:07Z — overview-b r1: чипы-легенда, точки цвета в списке, ширина 1024

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.34s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 14 passed (14); 105 passed (105) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (199s) |

## 2026-11-27T14:53:41Z — overview-b: 4/4/4 до 1279 px

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.43s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 14 passed (14); 105 passed (105) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (198s) |

## 2026-11-27T14:59:34Z — overview-b r2: точки с navy-обводкой, только десктоп

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.20s, VITE_SUPABASE_URL=fixture (15s) |
| test | PASS | 14 passed (14); 105 passed (105) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=114 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=824 (json=545, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (194s) |

## 2026-11-27T15:31:07Z — overview-b плотность: Inter, ≤500, 1px, fit

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.49s, VITE_SUPABASE_URL=fixture (20s) |
| test | PASS | 14 passed (14); 105 passed (105) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=850 (json=571, landing=279) (0s) |
| check-overflow | FAIL | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=2 fit_blocks=1440x900:3/6,1366x768:3/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (213s) |

<details><summary>check-overflow: first lines of the failure</summary>

```
FIT overview @1440x900: issues / people / feed bottom 1166 / 900
FIT overview @1366x768: issues / people / feed bottom 1034 / 768
check-overflow: routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=2 fit_blocks=1440x900:3/6,1366x768:3/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95
```
</details>

## 2026-11-27T15:38:07Z — overview-b плотность: всё на экране 1440x900 / 1366x768

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.10s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 14 passed (14); 105 passed (105) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=850 (json=571, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (187s) |

## 2026-11-27T18:16:38Z — dense r1: счётчики, значки состояния

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 3.66s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 14 passed (14); 105 passed (105) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=850 (json=571, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (205s) |

## 2026-11-27T18:21:34Z — dense r2: регион прокрутки, title

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.14s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 14 passed (14); 105 passed (105) (9s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=172 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=850 (json=571, landing=279) (0s) |
| check-overflow | PASS | routes=32 loads=320 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (204s) |

## 2026-11-27 — worker/client links backend
Изменения проверены в чистой ветке `codex/worker-client-links` от `origin/main` (`64fd2b1`, включает миграцию 006). Ни одна миграция не применялась.
| check | result | details |
| `npm run lint` | PASS | без ошибок |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build завершён; только предупреждения Vite о размере чанка и смешанном dynamic/static import |
| `npm test` | PASS | 14 файлов, 105 тестов |
| API tests | PASS | 5 тестов: bearer auth, роль, чужой проект, энтропия токена, хэш |
| `git diff --check` | PASS | whitespace проверка чистая |
| pgTAP | NOT RUN | 17 утверждений добавлены в `supabase/tests/worker_client_links.sql`; `psql`, Docker и Supabase CLI недоступны в окружении |
Обзор безопасности выполнен для трёх ролей (взломщик с чужой ссылкой, владелец фирмы, бригадир на объекте), по два прохода на каждый пункт. HIGH: 0, MED: 0 в обоих проходах.
| пункт | проход 1 | проход 2 |
| права подтверждения отчётов | HIGH 0 / MED 0 — роль, самоподтверждение и фирменная область проверены в RPC | HIGH 0 / MED 0 — пакетное подтверждение ограничено accepted и порогом проекта; self-review запрещён |
| ссылки рабочих | HIGH 0 / MED 0 — проверены хэш токена, срок, отзыв, лимиты и ограничение project_id | HIGH 0 / MED 0 — повтор запроса идемпотентен, фото и последние отчёты привязаны к конкретной ссылке |
| ссылки заказчиков | HIGH 0 / MED 0 — фильтр status=confirmed и видимость этапа проверены; фото требуют отдельного согласия | HIGH 0 / MED 0 — preview использует ту же RPC-фильтрацию; данные комментариев и соседних фирм не возвращаются |
Ограничение проверки: из-за отсутствия pgTAP runtime выводы по SQL основаны на чтении миграций и тестового сценария, а не на выполнении в PostgreSQL.

## 2026-11-27T18:45:28Z — links-ui: владелец + страницы по ссылке

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.33s, VITE_SUPABASE_URL=fixture (16s) |
| test | PASS | 18 passed (18); 133 passed (133) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=189 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=975 (json=696, landing=279) (0s) |
| check-overflow | FAIL | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=2 fit_blocks=1440x900:3/6,1366x768:3/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (228s) |

<details><summary>check-overflow: first lines of the failure</summary>

```
FIT overview @1440x900: issues / people / feed bottom 908 / 900
FIT overview @1366x768: issues / people / feed bottom 776 / 768
check-overflow: routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=2 fit_blocks=1440x900:3/6,1366x768:3/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95
```
</details>

## 2026-11-27T18:50:12Z — links-ui: интеграция, 3D −10 px

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.28s, VITE_SUPABASE_URL=fixture (18s) |
| test | PASS | 18 passed (18); 133 passed (133) (10s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=189 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=975 (json=696, landing=279) (0s) |
| check-overflow | PASS | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (234s) |

## 2026-11-27T19:01:37Z — links r1: правки А+Б, токен до отрисовки

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.27s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 19 passed (19); 137 passed (137) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=191 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=116 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=981 (json=702, landing=279) (0s) |
| check-overflow | PASS | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=95 (223s) |

## 2026-11-27 - landing-v2

| check | result | key numbers |
|---|---|---|
| lint | PASS | oxlint clean; token scan total=0 |
| build | PASS | `ALLOW_PLACEHOLDERS=1`, fixture Supabase; 2,077 modules; one existing large-chunk advisory |
| test | PASS | 19 files; 137 passed |
| check-tokens | PASS | total=0; hex=0; colorfn=0; font=0; small=0; weight=0; heavy=0 |
| check-contrast | PASS | pairs=116; failures=0; drift=0 |
| check-ru-latin | PASS | offending=0; strings=993 |
| check-overflow (full) | PASS | routes=37; loads=370; overflow/render/page errors=0; small targets/text=0; heavy text=0; fit failures=0; themes=0; send failures=0; sticky failures=0; landing small targets/text=0 |
| check-overflow (landing after final copy/build) | PASS | loads=10; overflow/render/page errors=0; landing small targets/text=0; heavy text=0 |
| landing bundle placeholder scan | PASS | 0 hits for founder, phone, company, provider, or requisites placeholders |
| landing stroke/weight scan | PASS | 0 borders/outlines wider than 1px; 0 weights above 500 |

### Independent critic passes

Three separate role reads were performed in each pass: owner of a construction firm (Mart), foreman using gloves, and skeptical investor.

| pass | owner | foreman | investor | disposition |
|---|---|---|---|---|
| 1 | no HIGH/MED | no HIGH/MED | MED: the dashboard mock's timestamp and stale-report count could look like live customer data | Replaced the fake clock with a visible "Screen example" label and clarified the accessible description as illustrative; example metrics remain labeled as a mock. |
| 2 | no HIGH/MED | no HIGH/MED | no HIGH/MED | No further changes. |
| 3 | no HIGH/MED | no HIGH/MED | no HIGH/MED | No further changes; second consecutive clean pass. |

## 2026-11-27 — worker link pgcrypto and decrease threshold correction

| check | result | details |
|---|---|---|
| `npm run lint` | PASS | oxlint and token scan passed |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build completed; Vite emitted only chunk-size and mixed-import warnings |
| `npm test` | PASS | 14 files, 105 tests |
| API tests | PASS | 5 tests |
| `git diff --check` | PASS | no whitespace errors |
| `supabase/tests/worker_client_links.sql` | NOT RUN | pgTAP test updated to 19 assertions; psql, Docker, and Supabase CLI are unavailable. No migrations were applied. |

Added pgTAP coverage for worker-token authorization under `search_path=public,extensions` and a 30-point decrease with threshold 25 remaining `pending` while accepted progress remains unchanged.

## 2026-11-27 — link page metadata for Claude Code UI

| check | result | details |
|---|---|---|
| `npm run lint` | PASS | oxlint and token scan passed |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build completed |
| `npm test` | PASS | 19 files, 137 tests |
| API tests | PASS | 9 tests, including report counts, project title, visibility defaults, and nullable contact fields |
| `git diff --check` | PASS | no whitespace errors |

No schema migration was needed; the additions use current project, link, report, visibility, profile, and Auth data via the existing service-role API boundary.
## 2026-12-01 — billing trial and upload/export security

| check | result | details |
|---|---|---|
| `npm run lint` | PASS | oxlint and token scan passed; tokens report total=0 |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build completed; only existing large-chunk advisory |
| `npm test` | PASS | 19 files, 137 tests |
| `npm run test:api` | PASS | 3 API tests |
| billing API regressions | PASS | 5 tests: export project-path filtering, CSV escaping, reservation-before-upload, pre-storage rate denial, idempotent retry |
| `git diff --check` | PASS | no whitespace errors |
| pgTAP | NOT RUN | 009: 7 planned assertions; 010: 11; 011: 23. Supabase CLI, psql, Docker unavailable. No migrations applied. |

Security review `docs/design/08-security-review.md`: found and fixed cross-firm photo-path signing (011 path trigger, Storage SELECT policy, export path filter) and missing photo-insert role allowlists (restored `gc`/`foreman`/`worker`). Tests cover foreign path mismatch and client role photo-row/Storage denial. Two consecutive post-fix critic rounds (attacker, firm owner, foreman): HIGH=0, MED=0. One LOW operational edge remains: an upload reservation can occupy the same request ID until its 10-minute lease expires if trial expiry prevents cancellation between reservation and retry.

Migrations are not applied. Apply 009 company export/storage, 010 upload reservations, then 011 trial/billing; roll back in reverse order.
## 2026-12-01 — in-app stale reminders

| check | result | details |
|---|---|---|
| `npm run lint` | PASS | oxlint and token scan passed; tokens report total=0 |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build completed; only existing large-chunk advisory |
| `npm test` | PASS | 19 files, 137 tests |
| `npm run test:api` | PASS | 3 API tests |
| API regression tests | PASS | 5 export/upload tests |
| `git diff --check` | PASS | no whitespace errors |
| `supabase/tests/stale_reminders.sql` | NOT RUN | 23 pgTAP assertions added; Supabase CLI, psql, Docker unavailable. No migrations applied. |

Critics found MED on the initial stage-age backfill. Existing stages now use the parent project's creation time; a new pgTAP assertion covers an old stage with no accepted report. Two consecutive post-fix rounds (attacker, owner, foreman): HIGH=0, MED=0. Email is not sent; the private outbox records `waiting_mail` only.

Migration order: 009 company export/storage, 010 upload reservations, 011 billing trial, 012 stale reminders. Do not apply before approval; roll back in reverse order.

## 2026-12-02 — billing migration 011 fix

| check | result | details |
|---|---|---|
| `npm run lint` | PASS | oxlint and token scan passed; tokens report total=0 |
| `ALLOW_PLACEHOLDERS=1 npm run build` | PASS | production build completed; existing chunk-size advisory only |
| `npm test` | PASS | 19 files, 137 tests |
| `npm run test:api` | PASS | 3 API tests |
| API regression tests | PASS | 5 export/upload tests |
| SQL source check | PASS | `billing_guard_project_write` in 011 matches the supplied 013 function exactly; storage-limit `IF` is fully parenthesized |
| `git diff --check` | PASS | no whitespace errors |
| pgTAP | NOT RUN | Supabase CLI, psql, Docker unavailable; no database migrations run by this agent |

No new migration was applied. The owner reports 010–013 were applied manually.
## 2026-12-02 — migration 013 added unchanged

| check | result | details |
|---|---|---|
| attachment copy | PASS | file SHA-256 matches `C:\Users\eesti\Downloads\013_hardening_for_009_012.sql` (`A363194EF5AD3593DCFEAB3088E9833B93B7F60C57B9EC1222FAF99CEF2F1BBA`) |
| 011 function comparison | PASS | `billing_guard_project_write` matches the function in 013 exactly |
| 011 storage IF check | PASS | outer condition and nested `CASE` expressions are parenthesized |
| migration execution | NOT RUN | user reports 010–013 already applied manually; no database changes were executed |

## 2026-12-01T19:44:38Z — de-ai-look: Чертёж (П+Л)

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.16s, VITE_SUPABASE_URL=fixture (18s) |
| test | PASS | 20 passed (20); 139 passed (139) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=209 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | FAIL | offending=3 strings=1019 (json=714, landing=305) (0s) |
| check-overflow | PASS | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=8 landing_small_text=133 (239s) |

<details><summary>check-ru-latin: first lines of the failure</summary>

```
src/features/landing/copy/ru.ts:131 foundation: [XPS] «Утеплитель XPS 100»
src/features/landing/copy/ru.ts:131 foundation: [XPS] «Плита пола 120 по XPS 100»
src/features/landing/copy/ru.ts:135 electric: [N, PE] «Шины N и PE»
check-ru-latin: offending=3 strings=1019 (json=714, landing=305)
```
</details>

## 2026-12-01T19:55:57Z — de-ai-look после rebase на main + landing-v2

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (3s) |
| build | PASS | built in 1.14s, VITE_SUPABASE_URL=fixture (18s) |
| test | PASS | 20 passed (20); 139 passed (139) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=210 allowlisted=3 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1035 (json=714, landing=321) (0s) |
| check-overflow | PASS | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (245s) |

## 2026-12-01T20:06:23Z — de-ai-look r1 + SiteLoop на токенах

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=0 errors=0 (2s) |
| build | PASS | built in 1.25s, VITE_SUPABASE_URL=fixture (17s) |
| test | PASS | 20 passed (20); 139 passed (139) (11s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=210 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1036 (json=714, landing=322) (0s) |
| check-overflow | PASS | routes=37 loads=370 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 fit_failures=0 fit_blocks=1440x900:6/6,1366x768:6/6 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (227s) |

## 2026-12-03 — Claude: PR claude/review-project-header-mobile

Full table: `docs/design/test-log-claude.md`, section «PR review-project-header-mobile». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 172/172 (2 tests of removed 3D level-mark helpers deleted with them) · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0, overview-layout failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Project header at 390 × 844 (local script, 30 loads): main 393 px, 18 open tabs out of view → this branch 159 px worst, 0 out of view.

## 2026-12-03 — Claude: PR claude/review-attention-summary

Full table: `docs/design/test-log-claude.md`, section «PR review-attention-summary». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 182/182 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Yellow-button audit (local script, 14 screens × 390 / 1440): main 2 screens with 2 yellow buttons (links) → this branch 0.

## 2026-12-03 — Claude: PR claude/review-quick-fixes

Full table: `docs/design/test-log-claude.md`, section «PR review-quick-fixes». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 174/174 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.

## Demo accounts per language — 2026-12-03

- `npm test`: passed, 24 files / 174 tests.
- `npm run test:api`: passed, 3 tests.
- `npm run lint`: passed; `check-tokens` reported zero findings.
- `ALLOW_PLACEHOLDERS=1 npm run build`: passed (existing large HouseModel chunk advisory only).
- `npm run check:demo-seeds`: passed RU/ET/EN static alphabet and seed-structure checks, 29 localized strings per locale.
- `node scripts/check-lang-mix.mjs`: passed, 19 routes × 3 locales = 57 loads, zero findings.
- `node --check` on the updated demo seed/screenshot/language-check scripts and `git diff --check`: passed.
- SQL seeds were not applied: no local PostgreSQL/Supabase tools or database connection were used. Seed transactions contain runtime checks for alphabet, forbidden test words, ownership, structure and photo placeholders; clean and already-filled database execution remains to be confirmed in the project's SQL Editor. Photo entries are metadata placeholders, not uploaded image objects.

## 2026-12-04 — Claude: PR claude/review-cleanup

Full table: `docs/design/test-log-claude.md`, section «review-cleanup». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 180/180 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Also: `npm run typecheck` PASS · `api/tests/*.test.ts` 31/31 · `npm run check:api-imports` offending=0 · `npm run check:demo-seeds` PASS (ru/et/en, 29 strings each).
This log was restored here: merge 642dac3 had replaced it with a copy of `api/lib/backend.ts`; the journal is the union of both merge parents plus the sections appended after it.

## 2026-12-04 — Claude: PR claude/demo-seeds-and-landing

Full table: `docs/design/test-log-claude.md`, section «demo-seeds-and-landing r1». `node scripts/run-checks.mjs`, all PASS:
lint 0 warnings / 0 errors · build (fixture) · test 181/181 · check-tokens total=0 · check-contrast pairs=118 failures=0 · check-ru-latin offending=0 · check-overflow routes=40 failures=0 · check-lang-mix findings=0 · check-link-sheets failures=0 · check-worker-relink failures=0.
Also: `npm run check:demo-seeds` PASS (instance_id, empty tokens, NULL-token repair, delete order stage_history → photos → stage_reports) · `npm run typecheck` PASS · `api/tests/*.test.ts` 31/31 · `check:api-imports` offending=0.
Run r0 failed check-lang-mix once: the ET list alt said «all» (Estonian «below»), which the English-word filter matches; reworded to «allpool».
Landing images: 18 WebP, 794 134 B in all (was 12 files, 628 458 B); every file is smaller than the smallest old file of its kind (desktop < 69 000 B, phone < 28 000 B).
SQL seeds were not run against a database.


## Codex QA R1 backend ? 2026-12-21

C1?C15 backend branch: 016?030 migration/APPLY/rollback-test bundles. Full verification and limits appended to [test-log-codex.md](test-log-codex.md#codexqa-r1-backend--2026-12-21-c1c15). [SQL Editor order and outstanding manual work](../qa/2027-01/backend-r1-runbook.md). No database, Storage or Auth changes were applied.

## Codex database CI repair — 2026-12-25

- Rebased `codex/ci-db-tests` onto `origin/main` at `8cd51e6`. CI matches main except the database-test coverage step; the temporary branch push trigger is removed.
- All 192 existing pgTAP assertions retained. Supabase CI on SQL revision `ca5d2d0`: 191 PASS, one genuine permission failure (`rls.sql`, assertion 25). No remaining syntax errors, fixture failures or incomplete plans. [Database job](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51792939981/job/160118291523).
- The remaining failure is `client` inserting an issue: migration 011 dropped the role restriction from 001. The assertion remains a hard failure; no migrations 000–015 changed. A backend correction belongs in 016+ before merge.
- Local CLI startup was attempted and blocked by absent Docker/Podman/WSL. No hosted database accessed; no local-green claim.
- Offline SQL parsing, fixture arity, plan counts and coverage-gate checks passed. Prepared branches contain all 16 standalone files for 016–031 (180 planned assertions).
- [Full report](../qa/2027-01/ci-db-tests.md). No merge while database CI is red.

## Codex — database CI после миграций 016–030 — 2026-12-25

- Ветка `codex/ci-db-tests` перебазирована на `origin/main` `48f4d1f`; проверен коммит `2c82ede`.
- [CI ветки](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51795923592): оба job — PASS. `database`: Supabase start/reset/test, 23 файла, 296 проверок, `Result: PASS`. `web`: PASS.
- Все `qa_016.sql`–`qa_030.sql` включены в CI: 103 проверки. Старые восемь наборов содержат 193 проверки, включая дополнительную проверку запрета нового client-профиля.
- `rls.sql` №25 «client cannot create issues» проходит с прежним ожиданием 42501 после миграции 016. Исторические client-профили создаются только в фикстурах с временно отключённым `profiles_reject_client_role`; перед проверками триггер включён обратно. Новая регистрация client по-прежнему даёт `invalid_role`.
- Фикстуры триала используют `trial_end_tallinn(now())`; ожидания учитывают действующие правила регистрации, публичных ссылок, подтверждённого процента и месячного счёта. Миграции приложения не изменены; пропусков и TODO нет.
- В `ci.yml` единственное отличие от main — шаг `check-db-test-coverage.py`; push запускает CI только на main, ветки проверяются через PR.
- Локальный запуск Windows заблокирован отсутствием Docker/Podman и WSL. Успешный запуск подтверждён в изолированном Supabase GitHub Actions; production не затрагивался.
- Новые изменения проверены как UTF-8. Итоговый раздел добавлен в конец журнала; предыдущие записи сохранены как история. Слияние выполняется с `--no-ff` после зелёного CI; [PR №44](https://github.com/77futures77dada-byte/BuildProof/pull/44).


## Codex stage deadlines ? 2026-12-21 (031)

- Base: codex/qa-r1-backend `5914e7a`; isolated `codex/stage-deadlines` worktree. No main/Claude branch changes.
- Added nullable stage due_date, gc/assigned-foreman setter, overdue fields in pending/stale queues, attention RPC and distinct stage/project badge counts. No frontend or HTTP handler changes.
- pgTAP: 77 assertions prepared, **NOT EXECUTED**. Covers Tallinn midnight/DST, due today/future/null, completed/paused stages/projects, fresh reports, deduplication, cross-company/assignment RLS, roles, direct-write rejection, expired-trial read/write and unchanged progress/history.
- Offline pglast 8.9: SQL and PL/pgSQL syntax parsed (enum declarations substituted only in parser input); transaction boundaries, embedded fixture SQL and exact captured plan checked. Does not validate PostgreSQL catalog resolution or claim pgTAP pass.
- `node scripts/build-stage-deadlines-bundles.mjs --check`: PASS; only 031 bundles generated. Editor TEST re-applies migration with fixtures, captures plan/finish/results, requires 77/77, and raises an intentional PASSED/FAILED exception so nothing commits. APPLY has one transaction.
- DB, Supabase, Vercel, Storage and Auth connections: none. Seeds, photo uploaders and deletion scripts: not run. Existing app/API tests not rerun for this SQL-only change.
- SQL Editor order and frontend handoff: [stage-deadlines-runbook.md](../qa/2027-01/stage-deadlines-runbook.md). Runtime verification and application await the owner.
- An intermediate offline parse caught JavaScript replacement-string handling of SQL dollar delimiters in the repeat-apply body. Changed to a replacement callback; regenerated and parsed both the outer bundle and embedded SQL/PLpgSQL successfully.

## Codex — раунд 4, сервер — 2026-12-25

- Ветка `codex/r4-backend` от свежего `origin/main` `defa88d`; 031 перенесена из `codex/stage-deadlines`. Новые миграции: 032 — приватность `/c`, 033 — роли автора issues, 034 — пересид демо, 035 — проверяемая загрузка фото. На каждую есть pgTAP и отдельные TEST/APPLY. Миграции 000–030 не изменены.
- [CI на `fada99e`](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51810558102): **web PASS, database PASS**. Реальный Supabase start/reset/test: **28 файлов, 407/407**. `web`: build, typecheck, lint, 264 теста приложения и 80 API-тестов проходят. Локально API/app tests и обе проверки типов также прошли; lint содержит существующие предупреждения в старых QA/marketing-файлах.
- SQL Editor: TEST 031–035 выполнены, видимый результат ПРОШЛО, откат проверен по функциям, политикам и числу строк. Подставленные неверный план и runtime error дают УПАЛО и также откатываются. APPLY 031–035 успешно выполнены дважды на одноразовом стенде.
- `/c` больше не отдаёт review_code/review_note; SQL и API покрыты тестами. Битый JSON, в том числе исключение ленивого парсера платформы, возвращает 400; настоящий превышенный размер — 413.
- Политика issues проверена для gc/foreman/worker, чужой фирмы, подделки автора, legacy client и read-only. Явный запрет client сохраняется даже при разрешающих вспомогательных функциях в тесте.
- Найден и воспроизведён реальный обход MIME: [CI до 035](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51809970586) принял HTML-байты как image/jpeg по прямому Storage API. После 035 такой upload отклоняется. Новый API с настоящей Auth-сессией принимает JPEG, отказывает чужому пользователю/паузе/подмене MIME; unit-тесты покрывают также PNG под JPEG, ложную JPEG-сигнатуру, метаданные и повторный путь. Три транспорта загрузки переведены на проверяемый API.
- `decrease_reason`: на настоящем RPC этап меняется 80→70 сразу, 70→30 после проверки владельцем; история сохраняет причину. Исправление SQL для уменьшения не потребовалось.
- Удаление компании: выполнен настоящий CLI 030 с dry-run, paused объектом, файлами Storage, Auth, повторным запуском и соседней фирмой. Очистка полная, чужая фирма сохранена; дополнительная миграция удаления не потребовалась.
- Полные RU/ET/EN сиды выполнены по два раза: сохранены существующий пароль, открытые этапы/процент, отчёты, фото и реальные байты; старые активные и отозванные ссылки удалены; новые ссылки — 30 дней; триал — 23:59 Europe/Tallinn на 30-й день. Результаты с паролями и токенами не выводились в CI.
- Auth стенда: включён email-провайдер при сохранённом общем запрете signup. Проверены успешный вход вручную созданного аккаунта и `signup_disabled` для публичной регистрации. Hosted Auth не изменялся.
- SQL/документация и новые сообщения проверены как UTF-8. Исправлена повреждённая кодировка документа и результата TEST 031. Локальный Windows Supabase не запускался из-за отсутствия Docker/WSL; все runtime-результаты относятся к изолированному CI.
- Рабочая БД, Vercel, Auth и Storage не затрагивались. [Порядок SQL Editor и обязательное развёртывание API перед 035](../qa/2027-01/r4-backend-runbook.md). [PR №45](https://github.com/77futures77dada-byte/BuildProof/pull/45) подготовлен для проверки, без слияния в main.

## Codex — PR 45: существующие демо и дрейф схемы — 2026-12-25

- Исправлены все вставки profiles в SQL-тестах и TEST-бандлах: full_name указан явно (76 вставок), включая отрицательные проверки client. Интеграционные фикстуры также задают имя. Ограничение NOT NULL в рабочие миграции не добавлялось.
- Фикстуры 020 и 034 допускают существующую демо-компанию и её Auth-пользователя. Существующий пароль не переписывается; при занятом demo-email используется отдельный email фикстуры. Изменения payment/status/ссылок для изоляции теста находятся внутри откатываемой транзакции. Проверка 034 учитывает все опубликованные этапы, а не только новый этап фикстуры.
- Источник qa_020 синхронизирован с исправленной фикстурой SQL Editor. Пересобраны затронутые TEST и общий 016–030 TEST; APPLY и SQL миграций не изменены. Генератор общих бандлов явно читает и пишет UTF-8 на Windows.
- CI сначала проверяет чистую схему, затем устанавливает profiles.full_name NOT NULL, выполняет три полных демо-сида, открывает этапы и переводит демо EN в read-only с paused объектами. После этого повторяются все pgTAP и TEST-бандлы, затем интеграционные сценарии.
- [CI после rebase, коммит 46cf9eb](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51812155222): **web PASS, database PASS**. На каждой схеме **28 файлов, 407/407 pgTAP**. TEST 031–035: 77/77, 7/7, 8/8, 13/13, 6/6; неверный план и runtime error по-прежнему честно дают FAILED и откат. APPLY повторены на одноразовом стенде, E2E удаления/уменьшения/Storage/демо прошёл.
- Откат проверяет определения функций, политики и контрольные суммы существующих строк компаний, профилей, этапов, отчётов, истории, фото, ссылок, Auth и Storage. Содержимое паролей/токенов не печатается.
- Ветка перебазирована на origin/main e775ec3; конфликтов на этой базе не было. Новых файлов в api/ в этом исправлении нет: остаются 12 верхнеуровневых обработчиков. Изменения main сохранены.
- Рабочая БД, hosted Auth/Storage и Vercel не затрагивались. [PR №45](https://github.com/77futures77dada-byte/BuildProof/pull/45) не слит. Новые записи и SQL — UTF-8; предыдущая история test-log сохранена.
