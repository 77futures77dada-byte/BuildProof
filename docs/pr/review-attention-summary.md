# PR: claude/review-attention-summary

Design review 2026-12 (`docs/design/review-2026-12.md`, comes with PR `claude/review-quick-fixes`), variant B «Что горит», step 2: the project list shows what needs attention first. No backend changes.

## What changed

### «Vajab tähelepanu» / «Needs attention» / «Требует внимания» on the project list
- A summary block above the groups, for owner and foreman (`AttentionSummary.tsx`, logic in `src/lib/attention.ts` with tests).
- Built from real data the list already loads, plus one query to `tasks` (`useProjects.ts`):
  - urgent issues (`priority = high`);
  - issues past their due date;
  - overdue tasks (not done, deadline before today);
  - the site deadline passed before 100 %;
  - other open issues.
- One line per problem, worst first. Each line is a link straight to the problem:
  - urgent → `/project/:id/issues?focus=urgent`;
  - tasks → the Tasks tab;
  - deadline → Stages;
  - issues → Issues.
- Only active sites are counted.
- Nothing to do → one calm line: «Kõik on korras: kiireid probleeme ja hilinenud töid pole.» / «All is well: no urgent issues and nothing overdue.» / «Всё в порядке: срочных проблем и просрочек нет.»
- **Stages have no deadline in the DB.** «Просроченные этапы» is therefore told by the overdue tasks of a stage and by the site deadline. A real stage deadline needs a backend field, which is Codex's area.

### Project card: one main indicator
- The issue badge, or the report-freshness chip when there are no issues, is the only strong element.
- Percent (19 px, Plex Mono; was 44 px), freshness text and the bar are secondary grey (`--muted-strong`).
- The card is no longer one big `<a>`. The name is the card link, stretched over the card, so the badge can be its own link.
- Active sites are sorted by alarm: urgent issues, then open issues, then the oldest report.

### «1 open» becomes a badge
- A badge with an icon and a full text: «1 kiire probleem» / «2 avatud probleemi» (own keys `attention.urgent_*` / `attention.open_*`, all plural forms).
- Red edge when urgent.
- 48 px tall. It leads to Issues focused on the urgent ones.
- `Issues?focus=urgent` shows only the urgent open issues, with «Näidatud on ainult kiired probleemid.» and «Näita kõiki (N)». The filter applies only when it hides something.

### One progress bar everywhere
- `ProgressBar` has one style and one thickness: an 8 px rounded track in `--line` with a solid `--fg` fill. It keeps the hatched «waiting for review» segment.
- Removed:
  - the 1 px frame;
  - the 11 ruler ticks;
  - the review-threshold triangle and its label;
  - the `thick` / `thin` variants.
- The 3D stage panel already used the same 8 px rounded bar.
- All callers were updated: card, overview, today, stage card, client page, stage rows.

### At most one yellow button per screen
- Links page: «Loo tellijale link» is now secondary. Worker links stay the one yellow action.
- `scripts/_review/yellow-audit.mjs` (local tool, not committed) counted visible accent-background controls on 14 screens × 2 widths:
  - main: 2 screens over the limit (links, 390 and 1440);
  - this branch: 0.

## Screenshots
- Folders: screenshots were removed from main to keep the repository small; full set at commit [ed58927](https://github.com/77futures77dada-byte/BuildProof/tree/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary): `docs/pr/review-attention-summary/{before,after}/{lang}-{theme}-{width}-{screen}.jpg`, ET / EN / RU × light / dark × 390 / 1440.
- Screens:
  - `dashboard`;
  - `issues-urgent` (demo site has a single urgent issue: no filter line);
  - `issues-urgent-mixed` (1 urgent + 2 other issues injected in the capture, to show the focus);
  - `links`;
  - `overview`;
  - `worker-today`;
  - `client-link` (bars).

| | before | after |
|---|---|---|
| Project list, ET dark 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/before/et-dark-1440-dashboard.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/after/et-dark-1440-dashboard.jpg?raw=true) |
| Project list, RU light 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/before/ru-light-390-dashboard.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/after/ru-light-390-dashboard.jpg?raw=true) |
| Urgent focus, ET light 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/before/et-light-1440-issues-urgent-mixed.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/after/et-light-1440-issues-urgent-mixed.jpg?raw=true) |
| Links, EN dark 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/before/en-dark-390-links.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/after/en-dark-390-links.jpg?raw=true) |
| Overview bar, EN light 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/before/en-light-1440-overview.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-attention-summary/after/en-light-1440-overview.jpg?raw=true) |

## Checks
`node scripts/run-checks.mjs` passed every check. The table is in `docs/design/test-log-claude.md`, section «PR review-attention-summary».

| check | result |
|---|---|
| lint | 0 / 0 |
| build | PASS |
| test | 182 / 182 (+8 new in `attention.test.ts`) |
| check-tokens | 0 |
| check-contrast | 118 pairs, 0 failures |
| check-ru-latin | 0 |
| check-overflow | 40 routes, 0 failures |
| check-lang-mix | 0 findings |
| check-link-sheets | 0 |
| check-worker-relink | 0 |

After the last change (the focus filter only when it hides something), lint, test and check-ru-latin were run again: PASS.

## Not done here / notes for merging
- Until `claude/review-quick-fixes` is merged, on main:
  - `projectCard.activeIssues_*` still reads «1 avatud» / «1 open»;
  - this branch no longer uses it (own keys with the noun).
- `progress.thresholdLabel` is no longer shown (the threshold mark is gone). The key is left in place: PR 1 edits its text, and deleting it here would conflict.
- The review queue «Kinnita» styling and a tertiary button level are outside this step.
