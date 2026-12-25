# Database CI repair — migrations 000–030

Branch `codex/ci-db-tests` is rebased onto `origin/main` at `48f4d1f`.
Application migrations and runtime code are unchanged. The only difference from
main in `ci.yml` is the `check-db-test-coverage.py` step. CI runs on main pushes
and PRs, using main's Node 24 and Supabase CLI 3.7.0 settings.

## Fixtures and assertions

- Companies start with a live trial. Read-only, paused and completed states are
  applied after dependent fixture writes.
- Photo submission fixtures include matching `storage.objects` rows. Negative
  missing-object tests deliberately omit the object; no real photos are uploaded.
- Expired links have creation times before expiry; upload reservations exist when
  testing later checks. Service-only RPCs and authenticated reviewer RPCs run with
  their correct roles. Assertions observe writes in a subsequent statement.
- Historical client profiles are created as postgres with only
  `profiles_reject_client_role` temporarily disabled. It is re-enabled immediately
  after that fixture statement, before any application-role assertion. The final
  RLS assertion also proves a new client insert still raises `invalid_role`.
- `rls.sql` assertion 25 still requires 42501 for client issue creation. Migration
  016 now denies legacy clients through `has_project_access`; the test was not
  skipped or changed to accept the write. Legacy clients also lose project reads.
- Registration assertions follow 023: users without a manually provisioned company
  cannot create one, including retries and partial profiles. A same-domain stranger
  has no company assignment; manually provisioned members retain scoped access.
- Client aggregates/timestamps include only visible confirmed reports after 017;
  worker-token failures use the lifecycle codes from 025. December pause billing
  is 87.39 under 027's 31-day denominator, using Tallinn midnight boundaries.
- No assertions are marked TODO or skipped. The older eight suites retain 192
  checks adapted to the new contracts, plus one explicit client-trigger check.

## Migration suites

All fifteen `supabase/tests/qa_016.sql` through `qa_030.sql` arrived with main and
are retained: 103 assertions. Together with the legacy suites, CI discovers
23 files and 296 assertions. The coverage gate requires a standalone fixed-plan,
BEGIN/ROLLBACK pgTAP file for every present migration >=016 and rejects numbered
suites without their matching migration. Migration 031 is not on this main;
`qa_031.sql` must arrive together with it from `codex/stage-deadlines`.

## Validation and execution

SQL syntax, INSERT fixture arity, plan/assertion counts, exact workflow delta,
UTF-8 decoding and `git diff --check` are checked offline. The coverage gate was
also exercised with missing, valid, malformed and premature test files.

Real Supabase startup, migration reset and pgTAP run in the disposable GitHub
Actions database job. Production Supabase, Auth and Storage were not accessed.
Local Windows startup remains blocked by absent Docker/Podman and WSL; no local
runtime success is claimed. Final CI results are recorded in the appended test log.

The earlier 000–015 run exposed a real client-write permission bug (011 replaced
001's role-restricted issue INSERT policy). That failure remained hard until 016
landed on main; this branch does not rewrite migrations to conceal it.