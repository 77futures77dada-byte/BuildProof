# fix(worker-link): honest send state, upload progress and clear errors (QA R1-10…14, R1-36, R1-40)

**Problems.**
- **R1-10.** After the queue delivered a report, «Salvestatud telefoni, saatmata» stayed on screen. The worker sent the same report twice.
- **R1-11.** A report with 3+ photos on a slow line never went out: the answer timeout was 20 s whatever the size, and there was no progress.
- **R1-12.** Photos picked in the sheet but not sent were lost on a reload or when a cheap Android unloaded the tab for the camera.
- **R1-13.** On a 360 px phone the sheet error was hidden under the sticky «Saada» button.
- **R1-14.** Error texts named the wrong reason: a 5xx said «Võrku pole»; a full photo storage gave a generic error and re-uploaded all photos every 15 s.
- **R1-36.** Without `crypto.randomUUID` (iOS < 15.4, plain http) the draft id was not a UUID and the server refused every report.
- **R1-40 (part).** A file that is not a picture gave a broken thumbnail and an error only after «Saada».

**Fix** (frontend only).
- `src/lib/linkTransport.ts`: answer timeout `20 s + bytes / 20 kB/s`, at most 5 min; upload progress through `XMLHttpRequest` (`useUploadProgress`) shown in % on the sheet and in the list; 429 → rate limit, 5xx → `server`, `storage_limit_exceeded` / `company_storage_limit_exceeded` → `storage_full`, `invalid_upload_size` → photo error.
- `src/lib/drafts.ts`: rate limit and full storage hold the draft (retry in 10 min, no re-upload every 15 s); v4 id fallback via `getRandomValues`.
- `LinkReportSheet`: picked photos are saved at once as an `editing` draft; the error is in the sticky footer above «Saada» (`data-sheet-error`); a file the browser cannot decode is refused with `workerLink.notImage`.
- `WorkerLink`: a «not sent» notice turns into the later success or clears when the draft is gone; a half-done report after a reload shows «Jätka aruannet» / «Kustuta» (`data-link-half-done`).
- New texts ET / EN / RU: `linkPage.error.server`, `linkPage.error.storageFull`, `workerLink.sendingPercent`, `workerLink.halfDone*`, `workerLink.notImage`; `linkPage.error.rateLimit` now says when we retry.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-worker-send.test.mjs`, 8 cases, one per finding (R1-11 with a 30 s server answer and a large photo). main: 0/8, this branch: 8/8. Run: `QA_BASE=http://127.0.0.1:4318 node --test tests/e2e/qa-2027-01/r2-worker-send.test.mjs` against a fixture build.
- `src/lib/workerSend.test.ts`: 8 unit cases in `npm test` (UUID without crypto, timeout by size, error classes, hold of rate limit / full storage).
- `src/lib/linkTransport.test.ts`: a 500 is now `server`, not `network`.
- The unstable «network failure… Send again» case: its fixture used a 1×1 PNG with a bad CRC; Chrome cannot decode it, so the new decode check refused it. The QA tests now use a valid PNG (docs branch `claude/qa-docs-r1`).

**Screenshots** (360 px, fixture build):
- error above «Saada» — before: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/before-error-360.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/after-error-360.png
- server 500 — before: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/before-server-500.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/after-server-500.png
- after a reload — before: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/before-reload.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/16c2c00c6554ab0f45ecf4da9f708958a1fe8b61/docs/qa/2027-01/r2/shots/worker-send/after-reload.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.94s, VITE_SUPABASE_URL=fixture (24s) |
| test | PASS | 25 passed (25); 189 passed (189) (16s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=223 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1190 (json=844, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (391s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (156s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

**Waits for Codex** (`docs/qa/2027-01/codex-tasks.md`): stable error codes from `publicError` for a revoked / expired link and for a refused decrease (`decrease_reason`), C9.

**Not in this PR** (R1-40 rest): silence after the camera is denied; 1.46:1 border of secondary buttons.

**Merge.** This branch contains `claude/qa-fix-review-states` and `claude/qa-fix-et-copy`, merged in and resolved once. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
