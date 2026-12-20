# fix(copy): one way to address the reader in Estonian, terms and quotes (QA R1-29, R1-42)

**Problems.**
- **R1-29.** The Estonian UI mixed «Teie» and «sina», sometimes in one sentence (`links.client.hint`: «…mille allpool avad… looge uus»). The worker link `/w` and the client link `/c` were all «sina».
- **R1-42.** Terms and typos:
  - «juht» / «manager» next to the roles omanik / brigadir;
  - «Kontrollitud» and «Kinnitatud» for one state on the client page;
  - Russian «…» quotes in ET and EN;
  - typos: «vaadaku», «kutse kood», «oli levita», «Saada uue %-ga»;
  - EN mixed «e-mail» / «email» and «firm» / «company».

**Fix** (texts only, no logic).
- ET: every sentence that speaks to the reader uses «Teie»:
  - *vajutage, proovige, avage, küsige, teie töövõtja*;
  - on owner screens, `/w` and `/c`, about 50 strings.
  - Short button labels keep the usual imperative (*Saada*, *Kinnita*).
- Quotes: „…“ in ET, “…” in EN.
- Roles: the dead-link page says «Omanik» / «site owner». The landing price list says «omanikku ja brigadiri» / «owners and foremen».
- The client page says «Kontrollitud» / «Verified» next to the verified percent. A sent-back report is «Tagasi saadetud» / «Sent back» in the worker's list too.
- All of `docs/qa/2027-01/r1/10-lang/edits.md` groups A–E, except the landing lines listed below.
- New `docs/qa/2027-01/r2/et-review.md`, for the native proofreader the owner hires:
  - the rules;
  - what to read first;
  - 8 open questions;
  - the format to send changes back;
  - every changed string, before and after.

**Tests.**
- `src/i18n/copyRules.test.ts`, 6 cases: main 0/6, this branch 6/6. It keeps these rules for `et.json` / `en.json`, so a «sina» form or a «» quote that comes back fails the build:
  - «Teie», not «sina»;
  - no «» quotes;
  - no «juht» / «manager»;
  - EN «email» / «company»;
  - one state, one word.

**Screenshots** (ET, fixture build):
- client page `/c`, 390 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/before-client.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/after-client.png
- worker link that does not work, 390 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/before-worker-dead-link.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/after-worker-dead-link.png
- owner, «Lingid», 1280 px — before: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/before-owner-links.png · after: https://github.com/77futures77dada-byte/BuildProof/blob/9979fcf24f15a830d948b3b1ca7800f4533adb62/docs/qa/2027-01/r2/shots/et-copy/after-owner-links.png

**Checks** (`node scripts/run-checks.mjs`):

| check | result | key numbers |
|---|---|---|
| lint | PASS | warnings=3 errors=0 (4s) |
| build | PASS | built in 2.66s, VITE_SUPABASE_URL=fixture (28s) |
| test | PASS | 25 passed (25); 187 passed (187) (15s) |
| check-tokens | PASS | total=0 hex=0 colorfn=0 font=0 palette=0 small=0 weight=0 heavy=0 base=0 files=0 scanned=222 allowlisted=1 temporary=0 (1s) |
| check-contrast | PASS | pairs=118 failures=0 drift=0 (0s) |
| check-ru-latin | PASS | offending=0 strings=1181 (json=835, landing=346) (0s) |
| check-overflow | PASS | routes=40 loads=640 overflow_failures=0 render_failures=0 page_errors=0 a11y_small_targets=0 a11y_small_text=0 heavy_text=0 clipped_text=0 tight_text=0 layout_checks=5 layout_failures=0 theme_failures=0 send_checks=8 send_failures=0 sticky_failures=0 landing_small_targets=0 landing_small_text=0 (a11y = warnings; --strict-a11y to fail) (406s) |
| check-lang-mix | PASS | routes=19 loads=57 findings=0 (160s) |
| check-link-sheets | PASS | cases=4 failures=0 (17s) |
| check-worker-relink | PASS | cases=5 failures=0 (10s) |

**Waits for the owner.** A native Estonian speaker should read the text: https://github.com/77futures77dada-byte/BuildProof/blob/ac2ad0563bfd940aa6397dcf602663b44dd76637/docs/qa/2027-01/r2/et-review.md

**Left for after `claude/qa-fix-landing-truth`** (it rewrites the same landing lines; et-review.md, section 7):
- the FAQ «teie juhid» / «your managers»;
- EN «E-mail» in the sign-up and access forms;
- EN «ehituspäevik» without an explanation.

**Merge.**
- `claude/qa-fix-landing-truth` and `claude/qa-fix-worker-send` contain this branch (merged into them; their new strings follow the same rules). Any merge order into main is conflict-free.
- i18n files: every branch.

Not changed: SQL, RLS, `api/*`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
