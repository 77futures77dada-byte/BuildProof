# fix(account): changes off before a tap in read-only and paused objects (QA R1-9, R1-3 UI)

**Problems.**
- **R1-9.** «Kinnita» / «Saada tagasi» stayed active when the trial was over, when the object was paused, and when a colleague had already decided. The answer was a generic «Ei õnnestunud. Proovige uuesti.», and the row stayed «failed».
- **R1-3 (UI).** After the trial the banner said «Jätkamiseks võtke meiega ühendust» with no contact. New objects, links, tasks, photos and marks failed only after the tap.
- **Owner decision 2.** «Kinnita», «Saada tagasi», link creation and other changes are off in advance, with the reason and «Jätkamiseks võtke ühendust» with contacts. The worker link shows that the object temporarily takes no reports.

**Fix** (frontend only).
- `src/lib/writeLock.ts`: `writeLockOf(canWrite, projectStatus)` → `read_only` / `paused` / `completed` / none (unknown firm state is never a lock). `reviewFailureOf()` reads the RPC answer: `company_read_only`, `project_paused`, `project_completed`, `report_not_reviewable`, expired session, network.
- `src/hooks/useWriteLock.ts`: `useWriteLock()`, and `useProjectWriteLock()` for project tabs (object state from `ProjectLayout` through `<Outlet context>`, no extra request).
- `/review`: rows of a paused / completed object and every row in read-only have both buttons off, with a one-line reason (`data-write-lock`). Server answers: read-only → the read-only banner and all rows locked; paused → that object's rows locked; a colleague decided first → «Kolleeg on selle aruande juba üle vaadanud.», then the row leaves. «Saada tagasi» in the sheet: the same, the sheet closes. Network / expired session have their own words.
- `ReadOnlyBanner`: every role gets «Jätkamiseks võtke ühendust» (mailto with a subject, else tel:, else `/kontakt`) and the contact lines from `src/config/legal.ts`. A production build fails while legal.ts is empty, so the `/kontakt` fallback is reached only in fixture builds.
- Off in advance, with the reason: «Loo objekt» (dashboard), tasks, issues, photos, stage marks, worker / client links (create and revoke), people and invite, the overview's main action and stage actions.
- Worker link `/w`: «Objekt ei võta ajutiselt aruandeid vastu. Aruanne jääb telefoni ja läheb teele, kui töö jätkub.» from `company_can_write: false` in the link check (Codex C15), or from a `company_read_only` answer. With the C15 field the page also stops uploading and checks again every 10 min.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-review-states.test.mjs`, 8 cases. main: 0/8, this branch: 8/8. Run: `QA_BASE=http://127.0.0.1:4318 node --test tests/e2e/qa-2027-01/r2-review-states.test.mjs` against a fixture build.
- `src/lib/writeLock.test.ts`: 7 unit cases in `npm test`.

**Screenshots** (ET, fixture build):
- trial over on /review — before: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/before-review-readonly.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/after-review-readonly.png
- a colleague reviewed first — before: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/before-review-colleague.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/after-review-colleague.png
- worker link, trial over — before: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/before-worker-readonly.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/551253bc5e9fdb7b5083950bf80e00f70b457559/docs/qa/2027-01/r2/shots/review-states/after-worker-readonly.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=4 errors=0 (3s) |
| build | PASS | built in 1.42s, VITE_SUPABASE_URL=fixture (20s) |
| test | PASS | 25 passed (25); 188 passed (188) (14s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=224 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1190 (json=844, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (392s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (158s) |
| check-link-sheets | PASS | cases=4 failures=0 (17s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**Waits for Codex** (`docs/qa/2027-01/codex-tasks.md`, C15): `company_can_write` in `worker_link_stages`; decision whether review and link revoke are allowed in read-only (now the triggers refuse both, so the UI keeps them off).

**Merge.** `claude/qa-fix-review-token`, `claude/qa-fix-worker-send`, `claude/qa-fix-owner-first-10min` and `claude/qa-fix-dashboard-states` contain this branch: the shared lines (`Review.tsx`, `WorkerLink.tsx`, `LinkSection.tsx`, `Dashboard.tsx`, `AccountBanners.tsx`, i18n) were resolved there once. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
