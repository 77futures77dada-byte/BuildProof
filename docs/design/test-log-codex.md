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
