# Demo accounts by language

Each demo login owns its own company and content. Use the account whose locale matches the screen or product walkthrough; switching the UI language does not translate saved project data.

| Show | Login | Seed |
|---|---|---|
| Russian walkthrough | `demo-ru@demo.buildproof.test` | `supabase/seed/demo_ru.sql` |
| Estonian walkthrough | `demo-et@demo.buildproof.test` | `supabase/seed/demo_et.sql` |
| English walkthrough | `demo-en@demo.buildproof.test` | `supabase/seed/demo_en.sql` |

These are reserved test-domain addresses, not real people or mailboxes. The seeds create and confirm the owner Auth user. The Auth row carries `instance_id = 00000000-0000-0000-0000-000000000000` and empty token strings: without `instance_id` Supabase Auth cannot find the user at sign-in and answers «Wrong email or password» (seen on production). Each run generates a fresh password and fresh worker/client link tokens; copy them from the SQL Editor result grid into the team's secret manager. Do not copy the result grid into tickets, logs, screenshots, or Git. Rerunning the seed resets the password and invalidates the previously generated links.

## Run and reset

1. Select the matching single SQL file and paste the complete file into the project's Supabase SQL Editor.
2. Run it after migrations 000–015. The seed checks its own structure and language before commit. If any check fails, the transaction aborts.
3. Use the login from the table and the one-time password from the result grid.
4. To refresh a demo dataset, rerun its same seed. It replaces only rows under that seed's reserved company/project IDs. The other language companies and ordinary companies are untouched.

To remove one demo completely, substitute only that language's UUIDs from the matching seed and run this order. The project deletion is scoped by both reserved project IDs and the owning company ID:

```sql
begin;
delete from public.projects
where company_id = 'a1500000-0000-4000-8000-000000000001'
  and id = any(array[
    'a1520000-0000-4000-8000-000000000001'::uuid,
    'a1520000-0000-4000-8000-000000000002'::uuid,
    'a1520000-0000-4000-8000-000000000003'::uuid
  ]);
delete from auth.users
where id = 'a1510000-0000-4000-8000-000000000001'
  and lower(email) = 'demo-ru@demo.buildproof.test';
delete from public.companies where id = 'a1500000-0000-4000-8000-000000000001';
commit;
```

For `et`, use company `a1500000-0000-4000-8000-000000000002`, owner `a1510000-0000-4000-8000-000000000002`, project suffixes `011`–`013`, and `demo-et@demo.buildproof.test`. For `en`, use company `a1500000-0000-4000-8000-000000000003`, owner `a1510000-0000-4000-8000-000000000003`, project suffixes `021`–`023`, and `demo-en@demo.buildproof.test`.

The six report photos are metadata placeholders under each project's `demo-placeholder/` path. The SQL seed cannot upload object bytes; use the local screenshot fixture when a rendered placeholder image is needed. They are not construction evidence.

## Capture screenshots

Build and preview the local fixture app as described at the top of `docs/screens/capture.mjs`, then run:

```powershell
node docs/screens/capture-demo-languages.mjs http://localhost:4330
```

The runner captures RU, ET, and EN using fixture sessions named for the matching seeded owner account. Worker screens use a locale-matched worker-link fixture because the demo has no additional worker login. The landing screenshots (`docs/screens/landing/capture.mjs`: project list and overview on a desktop, project header on a phone) sign in as the matching owner. The scripts do not contact Supabase or use stored passwords. Individual runs are also available:

```powershell
$env:DEMO_LANG = 'et'
node docs/screens/capture.mjs http://localhost:4330
```

Screenshot filenames receive the language prefix (`ru-`, `et-`, `en-`), so one locale does not overwrite another.
