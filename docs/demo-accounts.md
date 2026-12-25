# Demo accounts by language

Each demo login owns its own company and content. Use the account whose locale matches the screen or product walkthrough; switching the UI language does not translate saved project data.

| Show | Login | Seed |
|---|---|---|
| Russian walkthrough | `demo-ru@demo.buildproof.test` | `supabase/seed/demo_ru.sql` |
| Estonian walkthrough | `demo-et@demo.buildproof.test` | `supabase/seed/demo_et.sql` |
| English walkthrough | `demo-en@demo.buildproof.test` | `supabase/seed/demo_en.sql` |

These are reserved test-domain addresses, not real people or mailboxes. The seeds create and confirm the owner Auth user. The Auth row carries `instance_id = 00000000-0000-0000-0000-000000000000` and empty token strings: without `instance_id` Supabase Auth cannot find the user at sign-in and answers «Wrong email or password» (seen on production). A new account receives a generated password once. **Reruns preserve existing passwords and active link tokens.** The result grid returns NULL for credentials that were preserved; keep using the previously saved credentials. A missing/expired/revoked link gets a new replacement without deleting old links. Never copy credentials into tickets, logs, screenshots or Git.

## Run and reset

1. Select the matching single SQL file and paste the complete file into the project's Supabase SQL Editor.
2. Run it after migrations 000–015. The seed checks its own structure and language before commit. If any check fails, the transaction aborts.
3. Use the login from the table and the one-time password from the result grid (or the previously saved password on a rerun).
4. To refresh a demo dataset, rerun its same seed. It replaces only rows under that seed's reserved company/project IDs. The other language companies and ordinary companies are untouched.

Each seed creates six confirmed reports plus two pending worker-link reports (50 ? 95). The queue is nonempty for the meeting. The pending-report helper is idempotent and only accepts the three reserved demo companies. Full seed reruns intentionally reset demo content only; production firms are never reset.

SQL creates the photo rows but cannot upload image bytes. After the seed, run the uploader **manually**, with server credentials in the environment:

```powershell
node scripts/upload-demo-photos.mjs et --upload
```

Use `ru` / `en` for the other demos. It uploads and downloads/verifies JPEG bytes for all eight report photos, never touches Auth, and refuses paths outside the reserved demo projects. Three real construction stock photos are bundled under `supabase/seed/photos`; [sources and license](../supabase/seed/photos/README.md). These are illustrative photos, not evidence from the fictional demo sites. No upload has been executed in this backend change.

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
