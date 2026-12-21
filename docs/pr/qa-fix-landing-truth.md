# fix(landing): promise only what exists; start buttons open «Taotle ligipääsu» (QA R1-1, R1-4, R1-5, R1-32)

**Problem.**
- R1-1 (Blocker): «Alusta — 30 päeva tasuta» scrolled to a signup form that is closed on prod. A visitor from the meeting ended on a dead end with no way to reach the owner.
- R1-4 (Blocker): the landing promised push and e-mail notices about urgent problems and a reminder 5 days before the trial ends. None of them is sent.
- R1-5: the foreman was said to send and revoke worker links. Only the owner can (owner decision 6, 2026-12-20).
- R1-32: forecast, one-click cancel, export, duplicate-photo marks, «Pildistatud» time and a «percent is not an invoice» note on the client page were promised but have no screen.

**Fix.**
- New page `/access` («Ligipääsu taotlus / Request access»): name, firm, phone, e-mail, number of objects. The request is kept in the browser (survives reload), shown as a ready text, and can be sent by e-mail or SMS to the contacts from `legal.ts` / `founder.ts` or copied. After submit the page scrolls up and focuses the heading.
- Hero CTA, header CTA, the closed signup block and the login page all lead to `/access`.
- Landing copy ET / EN / RU: claims removed or rewritten to match the product; price block says «Pärast prooviperioodi saadame arve … pangaülekandega» and read-only after day 30; FAQ answers rewritten (workers, photos, urgent problem, cancel).
- Demo object: «Pildistatud» row removed.
- `docs/qa/2027-01/r2-landing-claims.md`: every remaining claim → the screen where it lives; removed claims with the reason.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-landing-truth.test.mjs`, 7 cases: no banned claims in ET / EN / RU; hero CTA opens `/access` on phone and desktop; the request is filled, kept after reload and shown as text; login links to «Taotle ligipääsu». main 0/7, branch 7/7.
- `src/features/landing/accessRequest.test.ts`: 5 unit cases (required fields, e-mail check, request text, mailto, storage).

Run: fixture build served at `QA_BASE`, then `node --test tests/e2e/qa-2027-01/r2-landing-truth.test.mjs`.

**Screenshots** (390×844, ET):
- before, tap «Alusta»: https://github.com/77futures77dada-byte/BuildProof/blob/2d8be48ec500dee3454533162f373f9ca350c661/docs/qa/2027-01/r2/shots/landing-truth/before-alusta-tap.png
- after, tap «Alusta»: https://github.com/77futures77dada-byte/BuildProof/blob/2d8be48ec500dee3454533162f373f9ca350c661/docs/qa/2027-01/r2/shots/landing-truth/after-alusta-tap.png
- after, request ready: https://github.com/77futures77dada-byte/BuildProof/blob/2d8be48ec500dee3454533162f373f9ca350c661/docs/qa/2027-01/r2/shots/landing-truth/after-request-ready.png
- FAQ before: https://github.com/77futures77dada-byte/BuildProof/blob/2d8be48ec500dee3454533162f373f9ca350c661/docs/qa/2027-01/r2/shots/landing-truth/before-faq.png
- FAQ after: https://github.com/77futures77dada-byte/BuildProof/blob/2d8be48ec500dee3454533162f373f9ca350c661/docs/qa/2027-01/r2/shots/landing-truth/after-faq.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.43s, VITE_SUPABASE_URL=fixture (20s) |
| test | PASS | 25 passed (25); 186 passed (186) (14s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=224 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1210 (json=837, landing=373) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (383s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (155s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

**Waits for the owner.** Phone and e-mail in `src/config/legal.ts` / `founder.ts`. Until they are filled, `/access` offers only «copy the request text».

**Waits for Codex.** C14 in `docs/qa/2027-01/codex-tasks.md`: `access_requests` table and `POST /api/access-request`. Until then the request lives in the visitor's browser until they send it.

**Merge.** This branch contains `claude/qa-fix-meta-locale` (routes in `src/App.tsx`) and `claude/qa-fix-et-copy` (sign-up texts in `en.json`), merged in and resolved once. Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
