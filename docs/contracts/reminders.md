# Backend contract: report review and stale-report reminders

This migration adds in-app reminder data only. It sends no email or push notification. Pending reports remain pending until an authorized person reviews them.

## RPCs

Call authenticated functions through `POST /rest/v1/rpc/<name>` with the user's Supabase JWT. No function accepts a company, owner, or foreman ID from the caller.

| RPC | Input | Output | Access and errors |
|---|---|---|---|
| `pending_report_queue()` | none | Rows: `report_id`, `project_id/name`, `stage_id/name`, `submitted_at`, `age_hours`, `escalation` (`none`, `foreman`, `owner`), `foreman_due_at`, `owner_due_at`, `worker_display_name` (link display name for link reports, null for account reports) | GC sees their firm; foreman sees projects assigned through `project_access`; other roles get `forbidden`. `foreman` begins at 24 h; `owner` begins at 48 h. The display name is not a token and no token hash is returned. |
| `stale_report_queue()` | none | Rows for non-completed projects and their stages: scope and names, latest accepted/confirmed `last_report_at`, `days_since_report`, `no_report_yet`, threshold, `is_stale`, freshness (`today`, `1_2_days`, `3_6_days`, `7_plus_days`), and pause fields | Same firm/project scope as pending queue; only GC and foreman. The latest accepted/confirmed report's `uploaded_at` is used. If none exists, age starts at project/stage creation and `no_report_yet=true`. |
| `reminder_badge_counts()` | none | `{role, pending_count, pending_24h_count, pending_48h_count, stale_project_count, stale_stage_count}` | Counts are scoped to the caller as above; only GC and foreman. |
| `set_stale_report_threshold(p_project_id uuid,p_days integer)` | object ID and 1–90 days | saved threshold integer | GC of that object only; `forbidden`, `threshold_out_of_range`, `project_not_found`, or billing `company_read_only`. Default is 7 days, stored in `projects.stale_report_threshold_days`. |
| `refresh_reminder_email_queue()` | none | number of new or reactivated rows | Service role only; `forbidden` otherwise. Seeds `reminder_email_outbox` rows with `status='waiting_mail'` for 24 h foreman and 48 h owner escalation. It never sends mail. |

## Freshness and planned pauses

The latest `accepted` or `confirmed` report is used for project and stage freshness; `pending` and `rejected` reports do not reset it. The default threshold is 7 days per object and can be set from 1 through 90 days by its GC. A stage is not stale while its project is paused, while `paused_until` is today or later, or while `pause_reason` is set. Clear `pause_reason` when planned work resumes. Completed projects are excluded. Objects with no report are returned with `no_report_yet=true` rather than hidden as fresh. Because the earlier schema did not store stage creation time, pre-existing stages use their project's creation timestamp as a conservative age baseline; stages created after this migration use their own `created_at`.

The mail outbox is private to service role. A future scheduler may call the refresh function and a future mail worker may consume waiting rows after SMTP is configured. No delivery claim is made by this contract.

## Claude Code UI tasks

- Add an in-app pending-review queue for GC and foreman with project/stage, report age, and visible 24 h / 48 h escalation labels.
- Display `reminder_badge_counts()` on owner and foreman navigation, and refresh after review.
- Add project settings for stale threshold (1–90 days, default 7) calling `set_stale_report_threshold`.
- Show project and stage freshness from `stale_report_queue()`, including «ещё не было отчёта» and planned-pause text; never communicate stale state with color alone.
- Add a stage pause editor for `paused_until` and `pause_reason` using existing project/stage write policies. No email controls or delivery claims until SMTP work is approved.

## Migration order

This PR depends on the billing branch. Apply `009_company_export_and_storage_limits.sql`, `010_worker_upload_reservations.sql`, `011_billing_trial.sql`, then `012_stale_reminders.sql`; do not apply migrations before approval. Rollback in reverse order, ending with `supabase/rollback/012_stale_reminders.sql` first.
