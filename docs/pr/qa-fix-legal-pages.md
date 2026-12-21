# feat(legal): Tingimused, Privaatsus, Andmetöötluse leping, Kontakt — ET/EN drafts (QA R1-2)

**Problem (R1-2, Blocker).** No terms, no privacy notice, no DPA, no contact page. `/privacy` returned the app shell. The footer link texts existed in the copy but were never shown. A firm's lawyer or accountant had nothing to read.

**Fix.**
- Four public pages, Estonian and English (RU interface shows English with a note): `/tingimused` (`/terms`), `/privaatsus` (`/privacy`), `/andmetootlus` (`/dpa`), `/kontakt` (`/contact`). Texts: `src/features/legal/legalDocs.ts`.
- Drafts written from what the product actually stores (schema, browser storage, EXIF handling) and who processes it: Supabase (database, sign-in, photo storage), Vercel (hosting). Estonian law and the GDPR: controller/processor roles, data categories, legal bases (Art. 6), sub-processors and transfers (SCC / DPF), retention (contract + `deleteAfterDays`, links ≤ 90 days, invoices 7 years), no cookies, rights, Andmekaitse Inspektsioon. DPA follows Art. 28 (instructions, confidentiality, security measures, 48 h breach notice, sub-processor notice 30 days, deletion). Terms carry the owner's decisions: trial to 23:59 Tallinn time on day 30, €29 per site per month up to €99 + VAT, monthly invoice by bank transfer, read-only after the trial, no data deleted.
- Every page shows «Eelnõu, ülevaatamisel juristi juures / Draft, under legal review» while `LEGAL_REVIEWED = false` (`src/config/legal.ts`).
- `src/config/legal.ts`: new `address`, `deleteAfterDays`. A missing value is shown as «lisamata / to be added», never as its `[placeholder]`.
- `scripts/check-placeholders.mjs` (prebuild): a production build now also fails on an empty value and on `FOUNDER = null`. `ALLOW_PLACEHOLDERS=1` stays only for previews; switch it off on Vercel once both files are filled.
- Links: landing footer («Dokumendid»: Tingimused, Privaatsus, Andmetöötluse leping, Kontakt) and the login page (Tingimused, Privaatsus, Kontakt). The legal paths live in a tiny module; the texts are a separate lazy chunk.

**Tests (fail on main, pass here).**
- `tests/e2e/qa-2027-01/r2-legal-pages.test.mjs`, 11 cases: each of the 8 addresses renders its page with the review mark, the key facts (price, 23.59, bank transfer, Supabase, Vercel, AKI, Art. 28, 48 h), no `[placeholder]`, no Cyrillic, `lang` on the article; footer links; login links; `check-placeholders` stops a production build on address, deletion period and founder. main 0/11 (the script case run with main's script), branch 11/11.
- `src/features/legal/legalDocs.test.ts`: 5 unit cases (value references, ET/EN parity, sub-processors, no placeholders).

**Screenshots** (390×844, ET):
- `/privaatsus` before (app 404): https://github.com/77futures77dada-byte/BuildProof/blob/baf8f74bb287d6c93cf8e839bfe6746afb180d16/docs/qa/2027-01/r2/shots/legal-pages/before-privaatsus.png
- `/privaatsus` after: https://github.com/77futures77dada-byte/BuildProof/blob/baf8f74bb287d6c93cf8e839bfe6746afb180d16/docs/qa/2027-01/r2/shots/legal-pages/after-privaatsus.png
- footer before: https://github.com/77futures77dada-byte/BuildProof/blob/baf8f74bb287d6c93cf8e839bfe6746afb180d16/docs/qa/2027-01/r2/shots/legal-pages/before-footer.png
- footer after: https://github.com/77futures77dada-byte/BuildProof/blob/baf8f74bb287d6c93cf8e839bfe6746afb180d16/docs/qa/2027-01/r2/shots/legal-pages/after-footer.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (3s) |
| build | PASS | built in 1.54s, VITE_SUPABASE_URL=fixture (22s) |
| test | PASS | 25 passed (25); 186 passed (186) (14s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=225 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1186 (json=840, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (373s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (154s) |
| check-link-sheets | PASS | cases=4 failures=0 (16s) |
| check-worker-relink | PASS | cases=5 failures=0 (9s) |

**Waits for the owner.**
- `src/config/legal.ts`: company name, registry code, KMKR, address, phone, e-mail, founder name, hosting (Supabase region), e-mail provider, analytics («ei»), DPA date, deletion period in days. `src/config/founder.ts`.
- The lawyer reads the four texts (list of points to check: liability cap, 48 h breach notice, retention periods, jurisdiction, transfers). Then `LEGAL_REVIEWED = true`.

**Merge.** This branch contains `claude/qa-fix-meta-locale` (imports and routes in `src/App.tsx`), merged in and resolved once; the legal pages also got their own tab title there (`src/lib/pageTitle.ts`). Every `claude/qa-fix-*` branch merges into main without conflicts in any order (checked: all 55 pairs with `git merge-tree`, and all branches merged forwards and backwards give the same tree; run-checks and all round 2 e2e pass on it). Merging the hubs first (`meta-locale`, `review-states`, `et-copy`) keeps the other PRs' diffs to their own theme.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
