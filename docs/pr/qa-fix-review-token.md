# fix(review): token current at send time, retry once on 401 (QA R1-7)

**Problem (R1-7, Blocker).** `/review` read the access token once at mount. After the token's hour ran out, «Kinnita» / «Saada tagasi» failed with «Ei õnnestunud. Proovige uuesti.» and a retry failed again, because the same stale token was sent. The owner keeps the queue open during the demo, so this is the main action of the meeting.

**Fix.**
- `src/lib/authToken.ts`: `freshAccessToken()` (refreshes a token with less than a minute left), `withAccessToken(send)` (sends with the current token; on 401 refreshes the session and sends once more), `latestAccessToken()` (last token from `onAuthStateChange`, only for `keepalive` sends while the page closes).
- `Review.tsx`: confirm / return read the token per send; the ref is gone.
- `linksApi.post`, `fetchStorageUsage`, invites in `Settings` use the same helper.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-review-token.test.mjs`: (1) session refreshed T1→T2 while the queue is open, confirm sends `Bearer T2` (main sends T1); (2) RPC answers 401 for T1, the confirm is retried with T2 and the row leaves the queue (main: row marked failed).
- `src/lib/authToken.test.ts`: 6 unit cases (expiry margin, per-send token, 401 retry, no retry when signed out).

Run: fixture build served at `QA_BASE`, then `node --test tests/e2e/qa-2027-01/r2-review-token.test.mjs`.

**Screenshots** (390×844, ET, confirm answered 401 for the old token):
- before: https://github.com/77futures77dada-byte/BuildProof/blob/f322986aefd1f3e08d6ac701b6683f06c93b038e/docs/qa/2027-01/r2/shots/review-token/before.png
- after: https://github.com/77futures77dada-byte/BuildProof/blob/f322986aefd1f3e08d6ac701b6683f06c93b038e/docs/qa/2027-01/r2/shots/review-token/after.png

**Checks** (`node scripts/run-checks.mjs`):


| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.70s, VITE_SUPABASE_URL=fixture (26s) |
| test | PASS | 25 passed (25); 187 passed (187) (15s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=223 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1181 (json=835, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (371s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (153s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

**Merge.** This branch contains `claude/qa-fix-review-states`: `sendDecision()` reads the token per send (this branch) and keeps the refusal reason (review-states). Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
