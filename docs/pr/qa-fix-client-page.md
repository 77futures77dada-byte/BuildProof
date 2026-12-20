# fix(client): contractor contact first, photos that do not expire, no client account (QA R1-20, R1-22, R1-6 UI)

**Problems.**
- **R1-20.** The client did not see who builds and how to reach them. The «Töövõtja» block was below the first screen on every phone, with a name only.
- **R1-22.** Photo links on the client page live 300 s. After that the frames were broken, with no hint to reload.
- **R1-6** (frontend part, owner decision 5). A signed-in account with role `client` saw the internal app: pending reports, issues, tasks, all photos.

**Fix** (frontend only).
- `ClientView`: a contractor block is the first thing under the header (`data-client-contact`):
  - the firm, the name, the phone as `tel:` and the e-mail as `mailto:`;
  - each field shows only when the API sends it. Today the API sends the name only, so the name is on top.
  - Support moved to the bottom.
  - `linkTransport.ts` has the new type `ContractorContact { name, company_name?, phone?, email? }`. Filling it is Codex **C8**.
- Photos:
  - the page fetches the view again quietly before 4 minutes pass: on a timer, on tab focus and on visibility;
  - a photo that fails to load (`onError`) asks for fresh links, at most once in 20 s;
  - the stages and the scroll position stay.
  - A longer link life and a stable export link are Codex **C10**.
- `ProtectedRoute`: `profile.role === 'client'` shows no project data, only:
  - «Tellija kontot enam ei kasutata. Objekti edenemist näete lingiga, mille töövõtja teile saadab.»;
  - the founder contacts when they are set;
  - «Logi välja».
  - Closing the role on the server is Codex **C1**.

**Tests.**
- `tests/e2e/qa-2027-01/r2-client-page.test.mjs`, 5 cases: main 0/5, this branch 5/5:
  - contact on the first screen, full contact;
  - contact on the first screen, name only (today's API);
  - an expired photo is replaced by a fresh one;
  - fresh links come before 5 minutes;
  - a client account sees no project data.
- Run: `QA_BASE=http://127.0.0.1:4318 node --test tests/e2e/qa-2027-01/r2-client-page.test.mjs` against a fixture build.

**Screenshots** (ET, 390 px, fixture build):
- client page, first screen — before: https://github.com/77futures77dada-byte/BuildProof/blob/fd8739409989f4738eda5d4b3f279924bef275b5/docs/qa/2027-01/r2/shots/client-page/before-client-first-screen.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/fd8739409989f4738eda5d4b3f279924bef275b5/docs/qa/2027-01/r2/shots/client-page/after-client-first-screen.png
- signed-in client account — before: https://github.com/77futures77dada-byte/BuildProof/blob/fd8739409989f4738eda5d4b3f279924bef275b5/docs/qa/2027-01/r2/shots/client-page/before-client-account.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/fd8739409989f4738eda5d4b3f279924bef275b5/docs/qa/2027-01/r2/shots/client-page/after-client-account.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.42s, VITE_SUPABASE_URL=fixture (19s) |
| test | PASS | 24 passed (24); 181 passed (181) (12s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=222 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1182 (json=836, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (368s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (153s) |
| check-link-sheets | PASS | cases=4 failures=0 (17s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

**Not in this branch.**
- Only verified percent for the client (owner decision 4) is server-side: Codex **C7**.
- The revoked client-link page still has no contact. It needs the contact in the error answer: Codex **C8**.

**Merge notes.**
- `src/lib/linkTransport.ts` also changes in `claude/qa-fix-worker-send` and `claude/qa-fix-review-states`, in other places of the file.
- i18n files: every branch.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
