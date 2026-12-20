# fix(owner): the first 10 minutes — waiting reports, links not lost, ready share text (QA R1-16, R1-17, R1-18, R1-34)

**Problems.**
- **R1-16.** Reports waiting for review were not on the project list. The queue entry was inside «Menüü», with no count.
- **R1-17.** The new link is shown once. «Valmis», «Sulge» and Back closed the sheet without a word, and the link was lost.
- **R1-18.** A client link could be made while no stage was open to the client. The client then saw an empty page, and the sheet did not say so.
- **R1-34.** «Jaga» sent only the URL, with no words. There was no WhatsApp or SMS.

**Fix** (frontend only).
- `usePendingReviews` (one request: `project_id` of `pending` reports the person can see) → `AttentionSummary` shows «N aruannet ootab kontrolli» first. With one object it opens `/review?project=…`. «Kõik on korras» is not shown while reports wait.
- `CreatedLinkSheet`:
  - Before the link is copied, shared or sent, every way out (Valmis, Sulge, Esc, backdrop, Back) shows «Linki pole veel kopeeritud ega saadetud…». Only «Sulge ikkagi» closes.
  - A link made in this tab can be shown again («Näita linki uuesti»). It is kept in memory only and never written to storage.
  - «Jaga» sends `{ title, text, url }` with a ready text that has the name. WhatsApp (`wa.me/?text=`) and SMS (`sms:?&body=`) buttons carry the same text.
- `Sheet`: `onClose` may return `false` to stay open. The sheet then keeps its Back entry.
- Client link: when the owner preview shows 0 open stages, the create sheet and the ready sheet both warn that the client would see an empty page. The ready sheet adds «Vali, mida tellija näeb», which scrolls to the stage settings.
- `scripts/check-link-sheets.mjs` copies the link before it closes the sheet, because closing without a copy is now refused on purpose.

**Tests.**
- `tests/e2e/qa-2027-01/r2-owner-first-10min.test.mjs`, 5 cases. main: 1/5, this branch: 5/5. The case that passes on main is the control case «after Copy the sheet closes at once». Run: `QA_BASE=http://127.0.0.1:4318 node --test tests/e2e/qa-2027-01/r2-owner-first-10min.test.mjs` against a fixture build.

**Screenshots** (ET, 390 px, fixture build):
- project list — before: https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/before-dashboard.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/after-dashboard.png
- «Valmis» before copying — before (sheet gone, link lost): https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/before-link-done.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/after-link-done.png
- client link, no open stage — before: https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/before-client-empty.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/8979f107046b41a0f0f6370beb7074f174d0f26f/docs/qa/2027-01/r2/shots/owner-first-10min/after-client-empty.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.34s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 24 passed (24); 181 passed (181) (12s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=223 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1194 (json=848, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (386s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (156s) |
| check-link-sheets | PASS | cases=4 failures=0 (18s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**Merge.** This branch contains `claude/qa-fix-review-states`: «Näita linki uuesti» next to «Tühista», which is off while the account is read-only. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
