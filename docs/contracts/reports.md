# Contract: stage reports (UI ↔ backend)

Status: backend schema and RPCs are implemented by migrations 006–007. `stage_reports.reporter_id` is nullable for link-only reports; `worker_link_id` identifies the worker credential. UI integration remains separate.

Source of the rules: `buildproof-decisions.md` §2, §5.

## 1. `stage_reports` — one row per report sent by a worker

| column | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `project_stage_id` | uuid → `project_stages.id` | |
| `worker_link_id` | uuid → `worker_links.id`, null | null when an owner/manager reports from their own account |
| `reported_by` | uuid → `profiles.id`, null | set when the reporter is signed in |
| `claimed_percent` | int 0–100 | what the worker marked |
| `confirmed_percent` | int 0–100, null | value that counts. Set at insert for `accepted`, set by the foreman for `confirmed` |
| `previous_confirmed_percent` | int 0–100 | confirmed value of the stage at the moment of the report (makes the jump auditable) |
| `status` | enum `accepted` \| `pending` \| `confirmed` \| `rejected` | see §3 |
| `taken_at` | timestamptz, null | EXIF `DateTimeOriginal`, read on the phone **before** compression. Null if the photo has no EXIF |
| `device_time` | timestamptz | phone clock when the report was created (it may be queued offline) |
| `uploaded_at` | timestamptz default now() | server time of arrival |
| `photo_path` | text | storage path in `project-photos` |
| `content_hash` | text, null | SHA-256 hex digest of uploaded image bytes; exact-byte duplicate signal, not a perceptual hash |
| `duplicate_of` | uuid → `stage_reports.id`, null | set when `content_hash` matches a report in the same project |
| `decrease_reason` | enum `rework` \| `count_error` \| `demolition`, null | required when `claimed_percent` < `previous_confirmed_percent` |
| `reviewed_by` | uuid → `profiles.id`, null | |
| `reviewed_at` | timestamptz, null | |
| `review_note` | text, null | reason when returned (`rejected`) |
| `client_request_id` | uuid unique | generated on the phone. Makes retries from the offline queue idempotent |

The deployed schema retains the original `old_percent` / `new_percent` / `reporter_id` columns and adds `claimed_percent`, `previous_confirmed_percent`, `worker_link_id`, EXIF/device/server timestamps, `content_hash`, `duplicate_of`, and `client_request_id`. New values are SHA-256 over image bytes. Legacy digests are retained during the rename; their algorithm is not guaranteed. There is no perceptual hash. A worker link has no `profiles` row; its reports are queried by its own `worker_link_id` only. See [worker-links.md](worker-links.md) for endpoints and limits.

## 2. Settings

- `projects.review_threshold` int, default **25** (percentage points).
- `worker_links`: `id`, `project_id`, `display_name`, `token` (secret, hashed at rest), `created_by`, `created_at`, `revoked_at` null, `last_seen_at`, `other_device_seen_at` null. When the backend can tell that the link was opened on a second device, it sets `other_device_seen_at`, and the owner UI shows «открыта на другом телефоне». One link per person.
- Client visibility: `project_stage_client_visibility(project_id, project_stage_id, visible bool default false)`. Everything is hidden by default.

## 3. Status rules (server-side, in one RPC)

`submit_stage_report(p_project_stage_id, p_claimed, p_comment, p_photo_paths)` is the authenticated account RPC. Worker-link submission is `submit_worker_link_report(..., p_content_hash, p_client_request_id, ...)` through the service-role API.

1. `jump = abs(claimed - last confirmed percent)`.
2. `jump > review_threshold` → `pending`. The stage's confirmed value does not change. Unconfirmed claims are always compared to the last confirmed value.
3. `jump ≤ threshold` → `accepted`, `confirmed_percent = claimed`, and the stage value moves. The UI labels it «принято» (from the crew, not reviewed).
4. `claimed < current stage value` → requires `decrease_reason`. Then `accepted`; the stage value moves down and a `stage_history` row is written with the reason.
5. The same `client_request_id` again returns the existing row (no duplicate).

`review_stage_report(p_report_id, p_decision 'confirm' | 'reject', p_note)` → `confirmed` or `rejected`. A stale pending report below the current stage value is confirmed without changing the stage; it keeps `confirmed_percent` at the current stage value and receives `review_note='confirmed_without_stage_rollback'`.

`owner_mark_stage_progress(p_stage_id, p_percent)` records owner-entered progress as a confirmed `stage_reports` row. `update_stage_progress` uses the same reporting/history path for GC and foremen. History is recorded only when the stage value changes; pending reports never write `stage_history`.

Completed projects reject report writes with `project_completed`. The owning GC completes through `complete_project(p_project_id)`; `resume_project(p_project_id)` explicitly reopens a paused or completed project. Direct authenticated status updates to `completed` are rejected.
`review_worker_day(p_worker_link_id, p_date)` confirms all `pending` and `accepted` reports of one worker for one day in one transaction (batch confirmation).

There is no automatic confirmation. **Escalation** (backend trigger or cron): a `pending` report older than 24 h notifies the foreman (`manager`); after another 24 h it notifies the owner (`gc`).

## 4. What the UI reads

- Stage readiness: `confirmed_percent` of the stage (accepted + confirmed). Second figure: the latest `claimed_percent` including pending.
- Project readiness = `round(Σ(project_stages.weight × progress_percent) / Σ(project_stages.weight))` across **all** stages, including hidden client stages. Migration 015 adds integer `project_stages.weight`, default `1` for existing and new rows; larger weights give a stage more influence. The client API returns only the resulting number, never hidden stage data. `last_confirmed_at` is the maximum confirmation timestamp (`coalesce(reviewed_at, created_at)`) across confirmed reports in the project; it is null if there are none.
- Labels: `accepted` → «Принято», `pending` → «Ждёт проверки ○», `confirmed` → «Проверено ✓». The ✓ appears only for `confirmed`.
- Report card: «снято {taken_at} · отправлено {uploaded_at}», plus «был офлайн» when `uploaded_at − device_time` > 15 min. If `taken_at` is null: «время съёмки неизвестно».
- Freshness of a stage or project, from the latest `uploaded_at`: today / 1–2 days / 3–6 / 7+. A planned pause (`project_stages.paused_until` or a pause reason) turns red off.
- Client page: only explicitly `visible` stages; only `confirmed` reports. `accepted` and `pending` reports are not returned. Photos require separate `photos_visible` consent. No internal comments are included. See [client-links.md](client-links.md).

## 5. Open questions for Codex

1. Perceptual duplicate detection is not implemented. Decide separately whether to add a perceptual hash; current `content_hash` is SHA-256 over image bytes only.
2. Can `other_device_seen_at` be detected without fingerprinting? (Proposal: a random device id in localStorage, sent with each report.)
3. Is the 24 h / 48 h escalation sent through push (PWA) + e-mail, and which e-mail provider? (The landing «Ваши данные» block needs the name.)
4. Should `accepted` small reports keep counting toward the main figure if the foreman later returns them (`rejected`)? Proposal: yes, until rejected; on reject the stage goes back to `previous_confirmed_percent`.
