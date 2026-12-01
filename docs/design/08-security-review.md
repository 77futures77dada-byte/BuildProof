# Backend security review

**Scope:** `origin/main` at `54697b1`, the company-export dependency from `codex/export-storage` (migration 009), and billing-trial changes. Read-only review of API handlers, their service-role RPC calls, worker/client link, report-review, visibility, export, and billing SQL. No production database or migrations were applied.

## Findings and remediation

| Severity | Finding | Evidence / action |
|---|---|---|
| HIGH | None found. | Existing project and link operations bind project, owner and creator to the authenticated user's firm. Client view returns only opted-in stages, the latest `confirmed` report, and separately consented photos. Internal report comments are not returned. |
| MED | Worker report API uploaded up to five photos before its SQL RPC enforced the 10-reports-per-hour limit. A link holder could repeatedly cause bounded Storage writes/deletes after the request was guaranteed to fail. | Fixed with migration 010. The service-only reservation RPC locks the link, counts completed reports plus active reservations, and reserves an idempotency key before upload. The report RPC requires and completes that reservation; the API cancels it after upload/submission failure and returns a completed duplicate without re-uploading. Route tests assert reservation precedes Storage and rate-limit denial does not touch Storage. pgTAP covers concurrent-slot cap, cancellation, completion and duplicate behavior. |
| HIGH | A user with access to one project could insert a `photos` row for it with a `storage_path` under another firm's project. Export would sign that foreign path with the service role, and the legacy Storage read policy also trusted the row's project ID. | Fixed in 011 by rejecting `photos.project_id`/path-prefix mismatches, removing the path-based Storage read-policy fallback, and making export sign only paths scoped to each containing project; untrusted path values are nulled in export output. Added pgTAP and API regression coverage. |
| MED | The first 011 rewrite of photo insert policies omitted the existing `gc`/`foreman`/`worker` role allowlist. A `client` with project access could create photo rows or upload objects. | Fixed by restoring the role allowlist in both table and Storage insert policies; pgTAP now assigns a client access to a project and asserts both insert paths fail. |
| HIGH/MED | None remain in the final source review. | `/api/company-export` obtains the caller through `owner()`, derives `companyId` and actor from that authenticated GC, and calls service-only RPCs that independently require the actor's profile to be GC in that firm. Export reads remain available after trial expiry; storage writes do not. Existing pgTAP tests reject foreign firms and non-GC callers. |

## Attack checks

- **Spoofed `owner_id` / `created_by`:** public link-management API resolves the caller from the bearer token; create RPCs re-check the GC profile belongs to the project company. Client visibility preview verifies the owner profile and company. Billing RPCs accept no owner/company ID and derive the firm from `auth.uid()`.
- **Foreign `project_id` / stage:** link creation and revocation constrain IDs to the caller's company; worker submission locks a valid token and requires the stage to belong to that link's project. Client visibility writes require the stage to belong to the selected project. Billing pause/resume returns `project_not_found` for foreign IDs.
- **Rate and storage limit bypass:** the 10/hour quota is reserved transactionally before photo upload; storage paths remain project/link-scoped and the existing per-request file/count limits remain. Billing adds a serialized Storage trigger enforcing 50 GiB and a database object-count guard enforcing 10 active/paused objects.
- **Cross-firm reads and export:** export caller cannot submit a firm ID; service RPCs re-check `(company_id, actor_id, role='gc')`. Photo metadata must use the containing project's UUID as the Storage path prefix, and only paths matching the enclosing exported project are signed. Billing list/status/amount RPCs derive one company from the session and do not accept a tenant selector.
- **Unconfirmed client data:** the client view's explicit-visibility and `status='confirmed'` filters remain unchanged; `accepted`, `pending`, and hidden stages are excluded, photos remain separately opt-in, and comments are omitted.
- **Day-31 writes:** RLS policies and row triggers cover direct writes; security-definer report submission still reaches guarded rows. Worker-link reservation checks read-only state before upload; Storage insertion also checks firm state.

## Test evidence and limits

Regression coverage is in `api/tests/company-export.test.ts`, `api/tests/worker-link-submit.test.ts`, `supabase/tests/company_export_storage.sql`, `supabase/tests/worker_upload_reservations.sql`, `supabase/tests/billing_trial.sql`, and existing `supabase/tests/worker_client_links.sql` / `supabase/tests/rls.sql`. pgTAP assertions are committed but must run against the Supabase test database before deployment. This review is source-level and does not claim a live database or Storage integration penetration test.
