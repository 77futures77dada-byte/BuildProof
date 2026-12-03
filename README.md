# BuildProof

SaaS for construction-site transparency: per-stage progress, site photos, tasks and issues for each project.

## Stack and local setup

The web client is Vite + React + TypeScript; Supabase provides Postgres, Auth and Storage; Vercel serves the SPA and `api/invite.ts` serverless route.

```bash
npm ci
cp .env.example .env
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` for the browser client. Never put the service role key in a `VITE_` variable or commit it.

## Database setup

Install the Supabase CLI and Docker, then run:

```bash
supabase start
supabase db reset
supabase test db
```

Migrations are the source of truth in `supabase/migrations/`. `000_baseline.sql` reconstructs the application schema; later numbered migrations harden policies and add RPCs. The `project-photos` bucket is private, limited to 10 MB per object, and accepts JPEG, PNG and WebP. Local credentials and API URLs are printed by `supabase start`.

For production, link the CLI to the Supabase project and apply committed migrations with `supabase db push`. Create the first auth user in Supabase Auth, then add its profile through the SQL editor with the intended `company_id`, `full_name`, and `role='gc'`. Create a company row first if needed. Do not grant a user the `gc` role through the public client.

## Roles and table access

| Role | Projects | Progress reports | Tasks and issues | Membership |
| --- | --- | --- | --- | --- |
| `gc` | All projects in own company | Submit; manages project | Create and manage | Invite users and grant same-company project access |
| `foreman` | Projects in own company/access list | Submit | Manage tasks and issues | Read project members |
| `worker` | Projects in own company/access list | Submit; increases require a photo, decreases require a comment | Update status on assigned tasks; create issues | Read project members |
| `client` | Explicitly granted projects | Read only | Read only | Read project members |

All authenticated users can read stage templates. Profiles can update only their own `full_name` and `locale`. Stage progress and history can only be written through RPCs. Public tables have RLS enabled; service-role operations are server-side only.

## RPC and API contracts

| Name | Purpose |
| --- | --- |
| `create_project_with_stages(p_company_id, p_name, p_address, p_deadline, p_budget)` | Creates a company project and its initial stages atomically; gc in that company only. |
| `update_stage_progress(p_project_stage_id, p_new_percent)` | Legacy manager-only progress update; writes history atomically. |
| `submit_stage_report(p_project_stage_id, p_new_percent, p_comment, p_photo_paths)` | Atomic report, progress, history and photo metadata write; returns the report UUID. Retries with the same payload within ten minutes return the existing report. |
| `project_activity(p_project_id, p_limit, p_before)` | Paginated, RLS-aware activity feed. Limit is capped at 100. |
| `pilot_metrics(p_project_id)` | Company gc metrics: reports, active reporters, median interval, photo share and last report. |
| `POST /api/invite` | Invites a foreman, worker or client. Requires `Authorization: Bearer <access_token>`. Body: `email`, `full_name`, `role`, optional `project_ids`, optional `locale`. |

The API returns 401 without a valid token, 403 for a non-gc or a project outside the gc company, 409 for an unavailable email, and 429 after 20 invitation attempts per company in an hour.

## Vercel environment variables

Add these in **Project Settings → Environment Variables**, separately for Production and Preview:

| Variable | Use |
| --- | --- |
| `VITE_SUPABASE_URL` | Browser Supabase URL |
| `VITE_SUPABASE_ANON_KEY` | Browser publishable/anon key |
| `SUPABASE_URL` | Serverless Supabase URL |
| `SUPABASE_ANON_KEY` | Serverless token validation client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only invite operations; never prefix with `VITE_` |
| `SITE_URL` | Exact deployed origin used for invite redirects (production domain for Production, preview URL/domain for Preview) |

Redeploy after changing environment values. Keep Preview secrets scoped to trusted preview deployments.

## Language-specific demo accounts

Run exactly one SQL seed in the Supabase SQL Editor to prepare a language-matched company and three sample projects:

- Russian: `demo-ru@demo.buildproof.test` — `supabase/seed/demo_ru.sql`
- Estonian: `demo-et@demo.buildproof.test` — `supabase/seed/demo_et.sql`
- English: `demo-en@demo.buildproof.test` — `supabase/seed/demo_en.sql`

The SQL file creates the Auth owner and generates a new password and two link tokens at runtime. Save them from the SQL Editor result grid through the team's secret channel. They are never stored in Git or printed with `RAISE NOTICE`. Rerunning a seed resets that account password, rotates its link tokens, and recreates only its three reserved demo projects. See [the demo seed guide](docs/demo-accounts.md) for reset and screenshot instructions.

## Backup and restore

Enable Supabase Point-in-Time Recovery (PITR) when the project plan supports it. Otherwise schedule a daily encrypted `pg_dump` to protected off-site storage, retain multiple restore points, and periodically rehearse restoring a dump into a separate database. Never commit dumps or credentials.

## CI

Pull requests run `npm ci`, lint, production build, and TypeScript checks. A database job starts Supabase in Docker, resets a clean database from migrations, and runs `supabase/tests/rls.sql`.
