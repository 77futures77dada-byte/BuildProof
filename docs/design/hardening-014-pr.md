# PR: backend hardening 014

## Scope

Closes backend findings from the persona audits through a single follow-up migration. No migration is applied by this change and no database connection is used.

- Review RPCs keep foremen within assigned projects while GC review remains firm-wide; self-review is rejected. Confirming a stale pending report does not lower either stage progress or the confirmed baseline.
- Project completion goes through the owning GC's `complete_project`; `resume_project` can reopen a completed project. Direct authenticated completion and report writes on completed projects are blocked with `project_completed`.
- Storage deletion requires GC role plus current project access and rejects report-linked photos. Direct `submit_stage_report` accepts at most five existing storage objects under the target project's path.
- Large jumps use the last confirmed percentage; pending reports do not create stage history. Owner progress creates a confirmed report; accepted changes and owner progress share history behavior.
- Worker link responses include project status, link expiry, and report review notes. Client views filter foreign legacy photo paths before returning them; the API signs only validated paths and exposes only the contractor's name.
- Link-count checks are serialized per project. Storage reporting uses 50 GiB and counts paused, non-completed projects.
- `phash` is renamed to `content_hash`. New writes use SHA-256 over image bytes. There is no perceptual hash; that is a separate task. Existing digest values are retained because their format cannot be verified.
- Worker API requests reject bodies over 4.5 MiB. An uncertain RPC outcome keeps uploaded photos and the reservation, allowing retry with the same `client_request_id`; definite SQL errors still clean up.

## Migration order

1. `supabase/migrations/014_backend_hardening.sql` after migrations 009–013.

## What the owner must do manually

1. Review the migration and rollback SQL.
2. In Supabase SQL Editor, run `supabase/014_APPLY.sql` once, after 009–013 are present. The file wraps 014 in `BEGIN` / `COMMIT`.
3. For disposable validation only, run `supabase/014_TEST_with_rollback.sql`; it runs pgTAP fixtures and reverses the migration inside a transaction, then rolls all test data back.
4. If 014 must be reverted after deployment, run `supabase/rollback/014_backend_hardening.sql` in SQL Editor during a maintenance window, after checking application compatibility.
5. Do not execute 014 against a production database until the pgTAP bundle has been run against a disposable database.

## Findings and rejected changes

- Implemented all backend/API items A1–A5, B6–B10, and C11–C13, D14–D16 from the request.
- No requested item was intentionally rejected. Perceptual hashing remains explicitly out of scope because only an exact-byte SHA-256 hash exists.
- `src/` is unchanged.

## Validation

See `docs/design/test-log-codex.md`. pgTAP is packaged but not run here because no database connection is permitted.
