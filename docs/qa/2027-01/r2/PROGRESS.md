# Раунд 2 · прогресс (для продолжения после обрыва)

Рабочие каталоги:
- docs: `scratchpad/qa` на ветке `claude/qa-docs-r1` (отчёты r1, e2e, этот файл); сервер origin/main с фикстурами :4317.
- fixes: `scratchpad/r2` (node_modules — junction на qa), ветки `claude/qa-fix-*` от origin/main 72fc486; сборка `sh scratchpad/dbg/build.sh` → `scratchpad/dist-r2`, сервер :4318 (`node scratchpad/dbg/serve.mjs 4318` читает диск — после сборки не перезапускать).
- Worktree: r2 и r3 (оба от qa/node_modules); сборка `sh dbg/build.sh r2|r3` → dist-r2 (:4318); security-тест сам поднимает сервер по `QA_DIST`.
- Начало каждой ветки: `git checkout -q -b claude/qa-fix-<тема> origin/main` (один раз правки легли на чужую ветку — проверять `git branch --show-current` до первой правки).
- Тест «до»: QA_BASE=http://127.0.0.1:4317, «после»: QA_BASE=http://127.0.0.1:4318.
- Регрессия каждой ветки: `tests/e2e/qa-2027-01/r2-<тема>.test.mjs` (самодостаточный, без _setup.mjs) + unit в src.
- Скриншоты: `docs/qa/2027-01/r2/shots/<тема>/` в самой ветке, ссылки в PR по SHA. PR body: `docs/pr/qa-fix-<тема>.md`.
- test-log-claude.md в ветках НЕ меняем (иначе 13 конфликтов): таблица run-checks идёт в PR body, разделы собираются в `scratchpad/dbg/log-<тема>.md` и в конце дописываются в test-log одним коммитом в `claude/qa-docs-r1`.

## Решения владельца (2026-12-20, раунд 2)
1. Регистрация закрыта; все «Alusta» → экран «Taotle ligipääsu» с формой (имя, фирма, телефон, e-mail, число объектов) + контакты founder.ts; заявка не теряется (без бэкенда: mailto/tel + копирование + черновик; Codex — таблица заявок).
2. После триала read-only: действия отключены заранее с причиной и «Jätkamiseks võtke ühendust»; рабочему — экран «объект временно не принимает отчёты».
3. Оплата: месячный arve, перевод. Текст «Pärast prooviperioodi saadame arve: 29 € objekti kohta kuus, kuni 99 € + KM». Триал до 23:59 Europe/Tallinn 30-го дня, показать дату и время.
4. Заказчику только проверенный (взвешенный) %; фронт не использует иное. Сервер — Codex (R1-21).
5. Роль client-аккаунта убрать из фронта; сервер — Codex C1.
6. Прораб не управляет ссылками; приглашение прораба по e-mail.
7. С лендинга убрать всё, чего нет (push, письма, прогноз, отказ одной кнопкой, экспорт); таблица docs/qa/2027-01/r2-landing-claims.md.

## Ветки
| # | ветка | статус | PR |
|---|---|---|---|
| 0 | claude/qa-docs-r1 | pushed (d80eec4, 3d8d6fd: e2e стабилен, run.mjs; полный прогон 175/166/0/9 todo) | /pull/new/claude/qa-docs-r1 |
| 1 | claude/qa-fix-review-token | pushed (R1-7; e2e 2/2 fail→pass; checks PASS) | /pull/new/claude/qa-fix-review-token |
| 2 | claude/qa-fix-landing-truth | pushed (R1-1, R1-4, R1-5, R1-32; e2e 0/7→7/7, unit 5; checks PASS) | /pull/new/claude/qa-fix-landing-truth |
| 3 | claude/qa-fix-meta-locale | pushed (R1-8, R1-28 фронт, R1-39 title; e2e main 1/10 → 10/10; checks PASS) | /pull/new/claude/qa-fix-meta-locale |
| 4 | claude/qa-fix-legal-pages | pushed (R1-2 фронт; e2e 0/11 → 11/11, unit 5; checks PASS) | /pull/new/claude/qa-fix-legal-pages |
| 5 | claude/qa-fix-security-headers | pushed (R1-27; e2e main 8/12 → 12/12, unit 4; checks PASS) | /pull/new/claude/qa-fix-security-headers |
| 6 | claude/qa-fix-worker-send | запушена (16c2c00 fix, f56a667 PR doc). R1-10, 11, 12, 13, 14, 36, 40 (часть). e2e main 0/8 → 8/8, unit 8, checks PASS (test 189) | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-worker-send |
| 7 | claude/qa-fix-review-states | запушена (551253b fix, b9f411d PR doc). R1-9, R1-3 UI, решение 2. e2e main 0/8 → 8/8, unit 7, checks PASS (test 188). Codex C15 | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-review-states |
| 8 | claude/qa-fix-owner-first-10min | запушена (8979f10 fix, cc32d5e PR doc). R1-16, 17, 18, 34. e2e main 1/5 → 5/5, checks PASS (test 181) | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-owner-first-10min |
| 9 | claude/qa-fix-dashboard-states | запушена: ac956a1 fix, aa6201c PR doc. R1-15, R1-24 (UI), R1-35, часть R1-39 (QA-05-1/3/4/8/9), решение 3 (текст счёта). e2e main 0/9 → 9/9, unit trial 4, checks PASS (test 185). Ждёт Codex C11 | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-dashboard-states |
| 10 | claude/qa-fix-client-page | запушена: fd87394 fix, 4b3194a PR doc. R1-20, R1-22 (UI), решение 5 (R1-6 UI). e2e main 0/5 → 5/5, checks PASS (test 181). Ждёт Codex C1, C7, C8, C10 | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-client-page |
| 11 | claude/qa-fix-et-copy | запушена: 9979fcf fix, ac2ad05 et-review Q8, 95324ac PR doc. R1-29, R1-42. copyRules.test.ts main 0/6 → 6/6, checks PASS. Ждёт владельца: вычитка носителем (docs/qa/2027-01/r2/et-review.md) | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-et-copy |
| 12 | claude/qa-fix-perf-a11y | запушена: 476262b fix, 55c3bb6 PR doc. R1-37, R1-38 (кроме PWA, 12-5, 12-7, 10-9), R1-39 (шапка 150 %, «·»), R1-40 часть (02-8 рамки). e2e main 0/12 → 13/13, unit 9, checks PASS (test 190, check-bundle). LCP Fast 4G: CPU 2× ≤ 1,66 с (цель есть), CPU 4× 2,3–2,5 с (main 2,6–3,1); /w CLS 0,286 → 0,017. Ждёт владельца: PWA-манифест | https://github.com/77futures77dada-byte/BuildProof/pull/new/claude/qa-fix-perf-a11y |
| 13 | claude/qa-fix-export-ui | не начата: ждёт Codex C10 (API экспорта); без него кнопке нечего вызывать | |

## Слияние без конфликтов (2026-12-21)
Попарно 9 пар веток конфликтовали (App.tsx, vercel.json, Review.tsx, WorkerLink.tsx, LinkSection.tsx, Dashboard.tsx, AccountBanners.tsx, i18n). Решено «хабами»: ветка-хаб влита merge-коммитом (без force-push) в зависящие ветки, конфликт решён один раз.
- хаб `meta-locale` → влит в `landing-truth`, `legal-pages` (+ заголовки вкладок юр.страниц), `security-headers` (vercel.json: rewrites + headers).
- хаб `review-states` → влит в `review-token` (sendDecision: токен на каждую отправку + причина отказа), `worker-send`, `owner-first-10min`, `dashboard-states`.
- хаб `et-copy` → влит в `landing-truth`, `worker-send`. Плюс правки строк по правилам copyRules в `landing-truth`, `worker-send`, `owner-first-10min`.
- Проверка: `git merge-tree` всех 55 пар — 0 конфликтов; полное слияние всех веток в прямом и обратном порядке — без конфликтов, одинаковое дерево. На каждом слиянии: tsc, unit, e2e обеих тем зелёные. Полный run-checks на интеграции всех веток: PASS (test 33 файла / 245, check-overflow 640 загрузок, 0 ошибок); все r2-e2e на ней: 77/77. После этого в PR-доках раздел «Merge.» переписан, merge-tree по origin: 0 конфликтов.
- perf-a11y (2026-12-21): merge-tree с каждой из 11 веток по origin — 0 конфликтов, хаб не нужен. Интеграция всех 12: tsc, unit 36/254, все r2-e2e 90/90, check-bundle PASS.
- Удобнее сливать хабы первыми (meta-locale, review-states, et-copy): тогда PR остальных показывают только свою тему.

## Заметки
- Серый PNG 1×1 в `fixtures-links-public.mjs` и в старых e2e битый (CRC): браузер его не декодирует. После worker-send (R1-40) шторка отказывает таким файлам сразу. В docs-ветке тесты переведены на валидный PNG (`worker-link.test.mjs`, `project.test.mjs`).
