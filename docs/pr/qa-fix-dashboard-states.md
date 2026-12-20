# fix(dashboard): honest states on the project list, overview and tariff (QA R1-15, R1-24, R1-35, R1-39)

**Problems.**
- **R1-15.** When the project list failed to load, the dashboard still said «Kõik on korras: kiireid probleeme pole».
- **R1-24.** The trial end date was nowhere. «Prooviaega on jäänud 1 päev» stayed until the last minute, and there was no warning before the end.
- **R1-35.** At 10 of 10 objects the create form was active. After sending it said «Lõpetage üks, et see tagasi võtta», a text about resuming.
- **R1-39** (part, todo QA-05-1/3/4/8/9):
  - an unknown object said «loading failed» instead of «not found»;
  - no no-network strip on the dashboard, the overview and the tariff page;
  - a photo without a stage got the browser bubble instead of the app text;
  - a 150-character stage name pushed the worker Today page sideways.

**Fix** (frontend only).
- Dashboard: on a load error only the error and «Proovi uuesti» are shown, with no attention summary.
- `useProject` tells «no row» (PGRST116 / 22P02) from a failed load:
  - «no row» → `ProjectLayout` shows «Sellist objekti ei leitud või teil pole sellele ligipääsu.»;
  - a failed load → the error and a retry button.
- `NetBar` on the dashboard, the overview and the tariff page.
- `src/lib/trial.ts` → `trialEnd(iso)` gives the date and the time in Europe/Tallinn:
  - the account summary says «Lõpeb dd.mm.yyyy kell HH:MM (Eesti aeg)»;
  - in the last 5 days (`PRICING.trialReminderDays`) the owner sees `TrialEndingBanner`: the end, the invoice text, «nothing is deleted», and contacts.
  - The day boundary itself (23:59 Tallinn on day 30) is server-side: Codex **C11**. Until then the page shows the server's `trial_ends_at` as it is.
- Owner decision 3: the tariff page says «Pärast prooviperioodi saadame arve: 29 € objekti kohta kuus, kuni 99 € + KM. Arve tasutakse pangaülekandega, rakenduses makset pole.»
- Create form at the limit: the note «Töös või pausil on juba 10 objekti. Uue objekti loomiseks lõpetage üks neist.» and «Loo objekt» off. A server `active_project_limit` maps to the same text.
- `PhotoUploadForm` has `noValidate`, so the app's own «Valige etapp.» shows. Today's last-report line wraps long words.

**Tests.**
- `tests/e2e/qa-2027-01/r2-dashboard-states.test.mjs`, 9 cases: main 0/9, this branch 9/9. Run: `QA_BASE=http://127.0.0.1:4318 node --test tests/e2e/qa-2027-01/r2-dashboard-states.test.mjs` against a fixture build.
- `src/lib/trial.test.ts`, 4 cases (winter and summer time, the last day and hours left, a missing or bad date gives no date).
- The round 1 todo tests QA-05-1, 3, 4, 8 and 9 now pass on this build.

**Screenshots** (ET, 390 px, fixture build):
- project list, load error — before: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/before-dashboard-error.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/after-dashboard-error.png
- unknown object — before: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/before-not-found.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/after-not-found.png
- 3 days of trial left — before: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/before-trial-ending.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/after-trial-ending.png
- 10 of 10 objects — before: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/before-create-limit.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/ac956a12bd3766aa878ebca051c3d156e86cd5f2/docs/qa/2027-01/r2/shots/dashboard-states/after-create-limit.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.49s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 25 passed (25); 185 passed (185) (13s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=223 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1188 (json=842, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (367s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (156s) |
| check-link-sheets | PASS | cases=4 failures=0 (17s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**Not in this branch** (R1-39 rest):
- the header at 150 % text size → \`claude/qa-fix-perf-a11y\`;
- the dangling «·»;
- the foreman role on the phone;
- foreman texts without a next step.

**Merge notes.** These files also change in other branches; keep both sides:
- `src/pages/Dashboard.tsx`: `claude/qa-fix-review-states` (write lock on «Loo objekt») and `claude/qa-fix-owner-first-10min` (waiting reports).
- `src/components/AccountBanners.tsx`: `claude/qa-fix-review-states` (`ContactToContinue`, `WriteLockNote`).
- `src/pages/ProjectDashboard.tsx`, `src/components/ProjectLayout.tsx`: `claude/qa-fix-review-states`.
- i18n files: every branch.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
