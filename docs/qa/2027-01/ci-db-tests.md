# Database CI repair — 2026-12-25

Branch `codex/ci-db-tests`, rebased onto freshly fetched `origin/main` at `8cd51e6`.
That main contains migrations **000–015 only**. No application migration, RLS policy,
RPC implementation, hosted database or deployment was changed by this branch.

## Test repairs

All 192 existing pgTAP assertions remain. No assertion was skipped, marked TODO,
or changed to accept unauthorized writes.

- Fixture companies have an explicit live trial. Expiry, pause and completion are
  set after their dependent fixture rows have been inserted.
- Successful photo submissions and tests of later validation steps have matching
  `storage.objects` rows. These are isolated SQL metadata fixtures, not uploads.
  Missing-object negative tests still deliberately omit the object.
- Expired worker/client links have creation times before their expiry. Worker
  submissions that require a reservation now reserve first.
- `hardening_014.sql` has balanced SQL expressions/array brackets, service-only
  calls use `service_role`, review queues use authenticated reviewers, and privileged
  fixture setup uses postgres. RLS-denied Storage deletes are inspected separately
  as postgres so SELECT visibility cannot masquerade as deletion.
- Storage SQL DELETE tests set the Storage API transport guard's local test flag;
  application RLS remains active. The intentional corrupt legacy photo fixture
  briefly disables only its path trigger as postgres and re-enables it before checks.
- Assertions observe writes in a subsequent statement, not from the originating
  statement's snapshot. Owner-report selection no longer depends on random UUID
  order at equal transaction timestamps. JWT identities use `request.jwt.claims`
  consistently instead of leaving a stale legacy `request.jwt.claim.sub` behind.
- Billing intervals use Tallinn midnight, so a one-day fixture really spans one
  billing day. Duplicate project IDs, the export company name, own-company list
  expectations and the 50 GiB quota boundary/error code were corrected.

## Confirmed product bug — intentionally still fails

`supabase/tests/rls.sql`, assertion **25**, `client cannot create issues`:
an authenticated profile with role `client` and granted project access can insert
an issue with `created_by=auth.uid()`. Expected SQLSTATE **42501**; actual result:
**no exception**. The first repaired CI run reproduced this on the real local
Supabase stack in GitHub Actions.

Cause: `supabase/migrations/011_billing_trial.sql:232` replaces `issues_insert`
with a policy checking only author, project access and company write status.
It drops the `current_user_role() in ('gc','foreman','worker')` restriction introduced
by `001_security_and_profile_locale.sql:68`. The current `has_project_access`
still permits granted client accounts.

The test remains a hard failure. A separate backend change must restore the role
restriction while retaining billing and tenant checks, or the pending migration
016 must retire client access as designed. This tests-only branch does neither;
it must not manufacture a green result by accepting the write.

The `/30` denominator in migration 011 is another known product limitation for
calendar-month billing. The December pause test retains its existing **90.30**
expectation under the current 000–015 contract; only its incorrect UTC fixture
boundary changed. Calendar denominators are handled by the prepared migration 027,
which is not on main yet. This branch does not claim that limitation is fixed.

## Migrations 016–031 and CI discovery

`supabase test db` already discovers SQL files under `supabase/tests/`.
The prepared branches contain `qa_016.sql` through `qa_030.sql`
(`codex/qa-r1-backend`) and `qa_031.sql` (`codex/stage-deadlines`). Merge each file
with its matching migration; do not copy future tests onto the 000–015 schema.

The new `scripts/check-db-test-coverage.py` runs in the database job before startup.
For every present migration numbered 016 or later, it requires a matching
`supabase/tests/qa_NNN.sql` with a fixed plan, `finish()` and BEGIN/ROLLBACK. It also
rejects numbered tests whose migration has not arrived yet. SQL Editor bundles
outside `supabase/tests/` are not CI suites and are not rewritten here.

When 016–031 merge, older suites must also follow intentionally changed contracts
(retired client accounts, closed onboarding, visible confirmed aggregates, new
link errors, calendar billing). The gate checks file presence/format; the actual
Supabase test run checks behavior. It never silently skips an older suite.

## Execution and limitations

- Local CLI **3.8.0** was downloaded to a temporary tools directory. `supabase start`
  exits 1 with `DockerLifecycleInspectError`: Docker and Podman are absent; Windows
  reports WSL is not installed. Therefore the local `start && db reset && test db`
  chain cannot reach reset/tests. No local-green claim is made.
- The first remote run on `565e529` executed 176 assertions; it exposed the product
  bug and two remaining role/fixture problems, subsequently corrected.
- Offline PostgreSQL parsing, INSERT column/value counts, all eight plans (192
  assertions), and `git diff --check` pass. The coverage gate was also checked on
  temporary valid, missing, malformed and premature migration/test pairs.
- The temporary repair-branch push trigger was removed after rebase. CI now runs
  only for main pushes and PRs. The workflow retains main's Node 24, placeholder
  handling, `npm test` and pinned Supabase CLI 3.7.0; this branch adds only the
  database-test coverage step. No main/Claude branch was changed.
- Before rebase, automatic approval review rejected draft PR creation with
  `blocked by policy`; no PR was created by that attempt.
- The previous `web` placeholder failure is fixed by main's `claude/ci-fix` merge.
  Legal/company values were not invented in this branch.

Before rebase, the final SQL revision was executed in
[database job 160118291523](https://github.com/77futures77dada-byte/BuildProof/actions/runs/51792939981/job/160118291523):
all **192** assertions ran, **191 passed**, and only `rls.sql` assertion 25 failed.
There were no remaining SQL errors, incomplete plans or fixture failures. The
rebase changes CI configuration, not the SQL test contents. This is not a green
result and does not authorize merging while the genuine policy bug remains.
