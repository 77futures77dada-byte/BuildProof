# Billing and trial backend contract

No payment provider is connected. New firms receive `companies.trial_ends_at = trial_end_tallinn(now())` (23:59:59 Tallinn on calendar day 30, creation day = day 1) and `payment_status = 'trial'`. A trusted billing operator may set `payment_status = 'active'` later; authenticated clients cannot change it.

`payment_status = 'active'` gives write access. Only `payment_status='trial'` with a future expiry grants trial writes. `past_due`/`canceled` are immediately read-only. At expiry, rows and objects remain available to read and the company export route remains available to the owner. The database blocks new writes, reports, link creation, review decisions, and photo uploads; link revocation remains available. The export route uses its service-role RPCs to read only the authenticated owner's firm and creates temporary photo URLs; it does not depend on write access. Photo rows must point to Storage paths prefixed by their own project ID, and the export signs paths only from their containing project. Migration `009_company_export_and_storage_limits.sql` is included as a dependency because the fetched `origin/main` did not contain it. Its `/api/company-export?format=json|csv` endpoint and the storage usage endpoint stay available in read-only mode.

Pricing follows `src/config/pricing.ts`: €29 per active object per calendar month, prorated by its actual number of days, €99 monthly cap when at least four objects are concurrently active, VAT extra. Calendar dates use `Europe/Tallinn`. A date is billable for an object when an active period overlaps any part of that calendar day. Paused dates do not accrue. The current-month cap accrues by elapsed calendar days in that month. Up to 10 active or paused objects and 50 GiB of photo storage are allowed. Completed objects do not use an object slot. Workers and clients are not billed.

## RPCs

All inputs below are passed to `POST /rest/v1/rpc/<name>` with the caller's Supabase JWT, except `_billing_month_total`, which is an internal service-role test/helper function. No public RPC accepts a company ID or owner ID from the caller.

| RPC | Input | Output | Errors / access |
|---|---|---|---|
| `billing_account_status()` | none | `{status: trial\|active\|read_only, days_remaining, trial_ends_at, payment_status, object_limit: 10, storage_limit_bytes, storage_used_bytes}` | `forbidden`; `gc` in the current firm only |
| `billing_current_month()` | none | `{as_of_date, currency: EUR, vat: extra, raw_amount, amount, cap_applied, objects: [{project_id, name, status, active_days, raw_amount, amount}]}` | `forbidden`; `gc` in the current firm only |
| `billing_projects()` | none | `{active: [{project_id, name, status}], paused: [...]}` | `forbidden`; `gc` in the current firm only |
| `pause_project(p_project_id uuid)` | object ID | `true` when an active object was paused, otherwise `false` | `forbidden`, `project_not_found`, `company_read_only`; owner only |
| `resume_project(p_project_id uuid)` | object ID | `true` when a paused object was resumed, otherwise `false` | `forbidden`, `project_not_found`, `company_read_only`; owner only |

The daily amount is €29 × billable object-days ÷ 30. On each date with four or more simultaneously active objects, that date's firm total is capped at €99 ÷ 30. The month-to-date total is also capped at €99 × elapsed calendar days ÷ calendar days in that month. Object line amounts are allocated proportionally when a cap applies; the returned object-day count remains exact.

`active_project_limit`, `storage_limit_exceeded`, and `company_read_only` are database errors. Worker-link submission maps read-only mode to HTTP 403 and storage limit to HTTP 413. Direct Storage uploads receive the database rejection code.

## Migration order

1. `009_company_export_and_storage_limits.sql` — company export and storage-limit baseline, included from the already prepared `codex/export-storage` branch because it is absent from fetched `origin/main`.
2. `010_worker_upload_reservations.sql` — reserve the per-link hourly report slot before photos enter Storage; this closes the pre-upload quota gap found in security review.
3. `011_billing_trial.sql` — trial, billing periods, project/storage caps, read-only gate and billing RPCs.

Do not apply these migrations until the PR is approved. The fetched `origin/main` contains migrations 000–008; include and apply 009 before 010 and 011.

Rollback files in reverse migration order: `supabase/rollback/011_billing_trial.sql`, `supabase/rollback/010_worker_upload_reservations.sql`, then `supabase/rollback/009_company_export_and_storage_limits.sql`.

## QA R1 deployment

Payment is by monthly bank-transfer invoice; no automated charge. Migration 027 updates the calendar calculation and trial default without shortening existing/manual expiry dates. No automatic deletion follows expiry. Migration 030 provides a separate, explicit operator deletion workflow only. Use [the current 016?030 runbook](../qa/2027-01/backend-r1-runbook.md), not the historical migration instructions above, for QA R1.
