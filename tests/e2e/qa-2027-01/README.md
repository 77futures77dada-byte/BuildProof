# QA 2027-01 E2E (agent 05)

Regression scenarios on `playwright-core` + `node:test` (no `@playwright/test`). They drive a **fixture build** of the app
(built with `VITE_SUPABASE_URL=https://fixture.supabase.co`); Supabase and `/api/*` are answered from `scripts/lib/fixtures*.mjs`
plus per-test `context.route(...)` overrides. Nothing touches production.

## Run

```
# fixture build must already be served (default http://127.0.0.1:4317)
node tests/e2e/qa-2027-01/run.mjs                    # all files, at most 2 at a time (QA_CONCURRENCY=1 for a busy machine)
node --test "tests/e2e/qa-2027-01/*.test.mjs"        # all files, one per CPU core (Node 24 does not accept a bare directory)
node --test tests/e2e/qa-2027-01/worker-link.test.mjs   # one area
QA_BASE=http://127.0.0.1:4400 CHROME_PATH=... node --test --test-concurrency=3 "tests/e2e/qa-2027-01/*.test.mjs"
```

CI: job `e2e` in `.github/workflows/ci.yml` builds the fixture app, serves it on :4317 and runs `run.mjs` with `QA_CONCURRENCY=2`
(one run per ref; a newer push cancels the older run). A failing test fails CI; `todo` tests do not.

Chrome/Edge is found by `findChrome()` (or `CHROME_PATH`). A full run is ~6-10 min; use `--test-reporter=spec` for readable output.

## Files

| file | area |
|---|---|
| `_setup.mjs` | Chrome launch, `open()/withPage()` (device `desktop` 1440x900 / `pixel7`, locale et/en/ru, fixture role), `delaySupabase`, `failRoute`, `patchRest`, overflow helpers, `tr()` (reads `src/i18n/locales`) |
| `landing.test.mjs` | `/` render, CTA, language, demo tabs, signed-in visitor |
| `auth.test.mjs` | `/login` errors (400/429/abort/500), guards, onboarding, profile failure |
| `dashboard.test.mjs` | `/dashboard`, create project, empty/loading/error, long names, role lists, `/tariff`, role guards |
| `project.test.mjs` | overview, tabs, stages mark sheet, photos (60), tasks, issues, people, role differences |
| `review.test.mjs` | `/review` queue: confirm/undo/send back/500/empty/loading/long names |
| `links-owner.test.mjs` | `/project/:id/links`: create, token once, validation, revoke, visibility, preview, offline, 500 |
| `worker-link.test.mjs` | `/w`: stages, report flow, photos limit, percent rules, 429/500/outage queue, 55 reports, long names |
| `offline-resend.test.mjs` | `/w` without a network, on a real HTTP server with `setOffline`: goes out by itself / by button, reload, double tap, lost answer (increase and decrease), two reports on one stage |
| `client-view.test.mjs` | `/c`: summary, empty/invalid/500/retry, 7 stages, 60 photos, lightbox, language |
| `states.test.mjs` | NotFound, odd URLs, 20-route sweep (console errors, overflow, raw i18n keys), titles, noindex, theme, sheet history |

## Conventions

* `{ todo: 'QA-05-k ...' }` marks a test that **reproduces a product bug found in the audit**: it fails today but the run stays green.
  When the bug is fixed the test starts passing - remove `todo`. `node --test` prints these as `# TODO`; the failing assertion is shown as a warning.
* Fixture artifacts (not product bugs): writes answer `[]`, RPC answer `null`; `installFixtures` re-seeds `buildproof.locale` on every load
  (so "language survives reload" cannot be tested here); owner-link mock dates are pinned to 2026-11-27 (all seeded links read "expired");
  `context.setOffline` does not affect mocked routes (outages are simulated by aborting routes); project/stage/people names come from the (Russian) fixture even in ET/EN.
* Tests create their own state; they do not depend on each other.
