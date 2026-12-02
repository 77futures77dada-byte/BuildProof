# PR: remaining persona-fixes-b backend items (015)

## Changes

- `pending_report_queue()` returns `worker_display_name` for link-authored reports to an authorized foreman/GC. It never returns worker-link tokens or token hashes.
- `client_project_view()` returns `overall_confirmed_percent` and `last_confirmed_at`. The percentage follows `docs/contracts/reports.md`: round the weighted mean of `project_stages.progress_percent` across all stages, including hidden stages. Only aggregate values cross the client boundary. Migration 015 adds `project_stages.weight integer not null default 1`; existing stages get equal weight until configured otherwise.
- `worker_link_stages()` returns the boolean `company_read_only` before photo capture.
- Link creation RPCs reject `company_read_only`, `project_paused`, and `project_completed`. Both API endpoints map the database codes to distinct response errors.
- `client_request_id` remains globally unique. Replays across replacement links for the same project return the original report with `duplicate_request=true`. Reuse on another project returns `client_request_id_conflict`, never another project's row. Advisory locking serializes report submissions that share an ID.
- No changes were made to F09/F10. See assessment below.

## F09/F10 assessment (not implemented)

- **F09, signed URLs survive link revocation for up to 300 seconds:** signed object URLs are bearer credentials and cannot be revoked when a DB link is revoked. Before broad customer-link rollout, reduce their TTL to 30–60 seconds; if immediate revocation is required, replace signed URLs with an authenticated image proxy that checks the link on every request. Existing URLs can remain usable until their expiry (at most five minutes).
- **F10, no per-token client-link rate limit:** before publishing client links broadly, add an atomic rate limit keyed by the stored token hash (and optionally IP), with a conservative read budget and HTTP 429 responses. Prefer a shared edge/KV counter or a database RPC counter so parallel API instances cannot bypass it. Avoid logging raw tokens.

## Manual owner sequence

1. Run `supabase/015_TEST_with_rollback.sql` against a disposable Supabase project. Confirm all 19 pgTAP assertions pass and that the script ends by rolling back both migration and fixtures. Do not use production for this test.
2. Merge this PR only after the disposable test passes.
3. Immediately after merge, run `supabase/015_APPLY.sql` in the target Supabase SQL Editor. Apply migration 015 after migrations 009–014.
4. If the SQL Editor reports an error, its transaction should leave 015 unapplied; verify the migration state before retrying.
5. If 015 was applied but must be reverted, pause app deployments, run `supabase/rollback/015_persona_backend_tail.sql`, then revert this PR's application/API code. The rollback removes `project_stages.weight`; any manually entered non-default weights would be lost.

## Validation

See `docs/design/test-log-codex.md`. No database connection was used and no migration was applied. A pgTAP binary/database is not available in this environment, so before PR creation the test SQL was checked against the prior 014 failure checklist: balanced SQL delimiters/array forms, service-role link RPC calls, authenticated account queue calls, no direct Storage deletes (so no `storage.allow_delete_query` toggle is needed), no test selection by `created_at` order, and no Storage reads under a foreman role.
