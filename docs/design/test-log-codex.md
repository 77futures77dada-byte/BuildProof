# Test log: backend hardening 014

Branch: `codex/hardening-014`, based on `origin/main` at `2b02d01`.
Database policy: no database connection and no migration application. The pgTAP suite and SQL Editor bundles are committed for the owner to run against a disposable Supabase database.

## Checks

- `npm ci --ignore-scripts --no-audit --no-fund`: passed; 117 packages installed in the isolated worktree.
- `npm run lint`: passed, including token scan (`total=0`, `font=0`, `small=0`, `heavy=0`).
- `ALLOW_PLACEHOLDERS=1 npm run build`: passed. Vite emitted the existing advisory that the HouseModel chunk exceeds 500 kB.
- `npm test`: passed, 20 files / 139 tests.
- `npm run test:api`: passed, 3 tests.
- `node --test`: not clean on this repo under Node 24.19.0. It discovered 40 tests; 21 passed and 19 existing `src/**/*.test.ts` files failed because Node's direct runner cannot resolve extensionless TypeScript imports and Vitest-only imports. The API tests passed in this run.
- `node --experimental-strip-types --test api/tests/*.test.ts`: passed, 21 API tests, 0 failures.
- pgTAP `supabase/tests/hardening_014.sql`: not run locally; it requires a Supabase/PostgreSQL test database. `plan(40)` matches 40 pgTAP assertions.

## SQL review and manual steps

- `014_TEST_with_rollback.sql` wraps migration + fixture tests + 014 rollback in one transaction and ends with `ROLLBACK`.
- Apply order: `014_backend_hardening.sql` after migrations 009–013, using `supabase/014_APPLY.sql`.
- To roll back after deployment, run `supabase/rollback/014_backend_hardening.sql` after checking application compatibility.
- No migrations were applied by this change.

## codex/hardening-015 — 2026-12-02

- `npm test`: PASS — 21 files, 156 tests.
- `npm run test:api`: PASS — 3 tests.
- `node --experimental-strip-types --test api/tests/*.test.ts`: PASS — 31 tests. Initial run exposed a stale expected status (`400` vs the new `409 project_paused`); corrected the test and reran successfully.
- `npm run lint`: PASS — includes `check-tokens` (`total=0`, `small=0`, `weight=0`).
- `ALLOW_PLACEHOLDERS=1 npm run build`: PASS. Vite emitted its existing chunk-size advisory (>500 kB).
- pgTAP: NOT RUN. No local `psql`, `pg_prove`, or Supabase CLI is available, and no database was accessed as instructed. Static pre-PR audit against the 014 failure checklist: balanced `$$` delimiters; link creation/replay RPC tests run under `service_role`; reviewer queue test runs under `authenticated`; no direct delete/query against `storage.objects` (so no `storage.allow_delete_query` setting is needed); no test picks a latest row by `created_at` ordering; no Storage access is attempted as foreman; pgTAP plan and assertion count both equal 19. `015_TEST_with_rollback.sql` ends with `rollback;`; `015_APPLY.sql` ends with `commit;`.


## codex/qa-r1-backend ? 2026-12-21 (C1?C15)

- Base: freshly fetched origin/main `72fc486`; isolated worktree. Task source copied from `claude/qa-docs-r1` because it was not present on main.
- `npm run test:api`: PASS, 60 tests. Includes access-request IP/email quotas, closed client invitations, Estonian invite metadata, public client filtering/contact/TTL, worker lifecycle/errors/read-only, CSV, DST expiry, and retryable manual company deletion with mock Storage/Auth.
- `npm run typecheck:api`: PASS (new strict server-only TypeScript config).
- `npm test`: PASS, 24 files / 182 tests. Replaced the obsolete authenticated-client route assertion with a legacy-client profile rejection assertion.
- `ALLOW_PLACEHOLDERS=1 npm run build`: PASS (includes app/node TypeScript build). Existing >500 kB HouseModel chunk advisory remains.
- Plain `npm run build`: BLOCKED by the ten existing placeholders in `src/config/legal.ts`; no legal/company/contact values invented.
- `npm run lint`: PASS; only three existing unused-variable warnings in marketing/promo-4. Token checks: all zero.
- `node scripts/check-demo-seeds.mjs`: PASS (29 localized strings in each language; preserved-password/pending-report invariants checked).
- `node scripts/check-api-imports.mjs`: PASS, 14 entrypoints, zero offending imports.
- SQL: 15 new migrations (016?030), 15 pgTAP files with 103 planned assertions, and 30 separate Editor bundles. All parsed offline using pglast 8.9; PL/pgSQL syntax checked with enum names replaced by text in the parser input only (no catalog is available). Bundle source inclusion, plan/assertion counts and COMMIT/ROLLBACK endings checked. **No SQL executed, no DB/Storage/Auth writes, no pgTAP runtime claim.** Historical SQL suites were not executed either; version-specific old expectations (for example 015's all-stage client percentage) are not evidence for the new contract.
- An early API regression caught substring matching that collapsed `company_storage_limit_exceeded` into `storage_limit_exceeded`; fixed exact code boundaries and reran successfully. An intermediate build caught the retired `client` TypeScript test; updated to the negative legacy-profile case and rebuilt successfully.
- Demo: 2 pending reports, 3 bundled real stock photos and explicit upload/verify script; existing passwords and active tokens preserved. Seed/uploader were not run.
- Manual deletion is opt-in and audited; default script invocation is read-only. No background deletion on trial expiry. SQL guard cleanup test uses an isolated temporary table, never direct Storage DELETE.
- Remaining manual/integration work, SQL Editor order, mail/region/metadata-size limitations and direct authenticated Storage validation risk: `docs/qa/2027-01/backend-r1-runbook.md`.

## Codex database CI repair — 2026-12-25

- Base after rebase: `origin/main` `8cd51e6`. Main's Node 24, placeholder handling, `npm test` and Supabase CLI 3.7.0 retained. CI now runs only for main pushes and PRs; the sole workflow addition is `check-db-test-coverage.py`.
- Actual Supabase start/reset/test in [GitHub Actions](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51792939981/job/160118291523) on `ca5d2d0`: 8 files / 192 assertions / 191 PASS / one FAIL. SQL contents are unchanged by rebase. No remaining SQL errors, incomplete plans or fixture failures.
- Remaining FAIL: `rls.sql` assertion 25, `client cannot create issues`; expected 42501, got no exception. Migration 011 `issues_insert` dropped the role restriction from 001. No skip/TODO or weakened expectation; no application migration changed. Backend correction required in 016+ before merge.
- Local CLI 3.8.0 `start`: blocked by `DockerLifecycleInspectError`; Docker/Podman absent and WSL not installed. Local reset/tests were not reached. No hosted DB access.
- Offline PostgreSQL parsing, INSERT column/value counts, all plans and diff checks pass. Coverage gate tested against missing, valid, malformed and premature migration/test pairs. Existing branches contain `qa_016`–`qa_031`: 16 files, 180 planned assertions, to merge with their migrations.
- Detailed changes and limitations: [ci-db-tests.md](../qa/2027-01/ci-db-tests.md). Green CI remains a merge prerequisite.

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
