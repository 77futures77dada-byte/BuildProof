# PR: claude/review-quick-fixes

Design review 2026-12 ([report](../design/review-2026-12.md)), variant B, step 1: quick fixes in text, on the dead worker link and on the landing. No backend changes.

## What changed

### Texts (ET / EN / RU, `src/i18n/locales/*.json`)
- «tööse» → «töösse» in 7 ET keys (pause / complete / resume confirmations, worker banner, two account errors).
- `projectCard.activeIssues_*`: «1 avatud» / «1 open» → «1 avatud probleem» / «1 open issue» / «1 открытая проблема» (all plural forms).
- Review queue title matches its button: «Ootavad kontrolli» / «Reports to review» / «Отчёты на проверке».
- EN: one word for the building site, «site» (≈20 strings had project / object / site mixed).
- One word for verification: «Kontrollitud» / «Verified» / «Проверено».
- «Lõpeta» / «Finish» / «Завершить» for a task; ET «Loobu» for cancel; ET quotes „…“.
- ET owner texts use «Te» consistently; ET «tööline» instead of mixed terms on the links page.
- Threshold label written as a rule: «kontroll üle +25%» / «review above +25%» / «проверка свыше +25%».
- Client empty dashboard names one person (the contractor).
- 3D hints: «hall kontuur / täisvärv» / «grey outline / full colour» / «серый контур / полный цвет».
- Tariff trial uses plural forms (`tariff.trial_*`, RU one/few/many/other).
- RU «Отправить отчёт», «На доработку», «на весь месяц (N дн.)».
- Non-breaking space before «€» and after «kell» / «в» in times.
- `formatDateTimeSmart`: the same date form as other dates on the card (27.11 / 27 Nov).
- 3D site bubbles: «Järgmine aken / Peaaegu valmis» and EN / RU twins (`siteLoopText.ts`).

### Dead worker link (`WorkerLink.tsx`, `LinkPageShell.tsx`)
Before: two banners — «link does not exist» and «site completed, reports are not accepted» (the second one was wrong: the site state is unknown for a dead link).
After: one panel — title «Ссылка больше не работает», the reason, and one action «Попросите у руководителя новую ссылку». The paused / completed banner is shown only for a working link.

### Landing
- Phone hero shot was cut mid-line by a CSS window. It is now cropped at capture time on block edges (from the stamp to the end of the progress block) and shown whole (`docs/screens/landing/capture.mjs`, `shots.ts`, `landing.css`). All 12 `public/landing/*.webp` regenerated.
- Export promise removed everywhere (there is no export in the product): changelog, trust text, data text, plan list, three FAQ answers, ET / EN / RU. `grep` for export / eksport / выгруз / экспорт in landing copy and locales: only the backend error code `export_rate_limit` is left (Codex's contract, not a promise).

### Other
- `docs/design/review-2026-12.md` — the review report.
- `.gitignore`: `docs/design/review-2026-12/` (≈57 MB of local review material, not in git).

## Screenshots
All 60 pairs: screenshots were removed from main to keep the repository small; full set at commit [ed58927](https://github.com/77futures77dada-byte/BuildProof/tree/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes): `docs/pr/review-quick-fixes/{before,after}/{lang}-{theme}-{width}-{screen}.jpg` — screens `worker-link-dead`, `landing`, `review`, `tariff`, `overview-status-sheet`; ET / EN / RU × light / dark × 390 / 1440.

| | before | after |
|---|---|---|
| Dead link, RU light 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/before/ru-light-390-worker-link-dead.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/after/ru-light-390-worker-link-dead.jpg?raw=true) |
| Dead link, ET dark 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/before/et-dark-1440-worker-link-dead.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/after/et-dark-1440-worker-link-dead.jpg?raw=true) |
| Landing, ET dark 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/before/et-dark-390-landing.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/after/et-dark-390-landing.jpg?raw=true) |
| Landing, EN light 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/before/en-light-1440-landing.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/after/en-light-1440-landing.jpg?raw=true) |
| Review queue, EN dark 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/before/en-dark-1440-review.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-quick-fixes/after/en-dark-1440-review.jpg?raw=true) |

## Checks
`node scripts/run-checks.mjs` — all PASS (log: `docs/design/test-log-claude.md`, section «PR review-quick-fixes»): lint 0/0, build, test 174/174, check-tokens 0, check-contrast 118 pairs 0 failures, check-ru-latin 0, check-overflow 40 routes 0 failures, check-lang-mix 0 findings, check-link-sheets 0, check-worker-relink 0.

## Not done here
- The bar ruler and its threshold mark: the bar is redone in PR `claude/review-attention-summary` (one bar style for the whole app). The threshold text was fixed here anyway, because it is still shown until that PR is merged.
- Review findings outside PR 1 scope (Kinnita style on the review queue, button tertiary level, IBM Plex Mono for dates) stay for later PRs.
