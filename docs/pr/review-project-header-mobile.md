# PR: claude/review-project-header-mobile

Design review 2026-12 (`docs/design/review-2026-12.md`, comes with PR `claude/review-quick-fixes`), variant B, step 3: a short project header on the phone, a main action from the state of the site, 3D as a secondary block. No backend changes.

## What changed

### Project header on 390 × 844: 393 px → 158 px
Measured from the top of the page to the bottom of the tab strip, 5 tabs × ET / EN / RU × light / dark. The worst case is 159 px, against a target of ≤ 220. The review measured ~418 px with the bottom border and gaps.

- **Phone:** one block, then the tabs.
  - The block holds back «‹» (to all sites), the site name, address · last report in grey, and «Menüü».
  - The app row (logo, price, settings, language, sign out) is not shown on the phone on project pages: `AppHeader compactPhone`.
- **«Menüü»** opens one sheet (`PhoneMenu` in `AppHeader.tsx`) holding:
  - the review queue (`data-review-entry`);
  - the site status (`data-status-entry`);
  - price, theme, language and sign out.
- **Desktop:** the same simple title row (name · address · last report). The two buttons stay at the end of the tab row.

### The drawing stamp is gone
- No «Leht 1/7» / «Sheet 1/7» and no «Vastutaja» cell.
- No 1 px grid of cells. The title block keeps `data-stamp` for the landing capture.
- The last report date stays in Plex Mono.

### All 7 tabs reachable, the open one always in view
- The owner tab strip still scrolls sideways on a phone.
- The open tab is scrolled into view with 48 px of its neighbour showing. This happens on open, when fonts arrive and on resize (`Tabs.tsx`).
- Local measurement (`header-height.mjs`, 30 page loads) counted open tabs out of view:
  - main: 18;
  - this branch: 0.

### Main action from the state of the site
In `mainAction()` (`ProjectDashboard.tsx`), the first matching row wins:
1. An open urgent issue → «Sulge kiire probleem» / «Close the urgent issue» / «Закрыть срочную проблему». It opens `issues?focus=urgent`; the filter comes with `claude/review-attention-summary`, and without it the list already puts urgent issues first.
2. Reports waiting for review on this site → «Kontrolli aruandeid (N)» / «Review reports (N)» / «Проверить отчёты (N)». It opens `/review?project=…`, using a small count query (`usePendingReviewCount`).
3. Then the existing rows: invite, silent people, open the last report, «Märgi etapp».

### 3D is secondary
- **Phone:** the model moved under the stages and the issues. It is still lazy and still loads three.js only near the screen.
- **Desktop:** the order is unchanged (`check-overflow` «overview-layout» fixes it there).
- The level marks (+0,00 … +8,80 ▽) and the overall dimension line (10 000) were removed from the drawing; only the stage callouts are left. The helper functions and their test were removed with them.

### Not changed here: the progress bar ticks
The ruler ticks and threshold triangle of `ProgressBar` are removed in `claude/review-attention-summary`. That PR gives all bars one style. Doing it here as well would make the two PRs conflict on one file. The screenshots of this branch still show the ruler.

## Screenshots
- Folders: screenshots were removed from main to keep the repository small; full set at commit [ed58927](https://github.com/77futures77dada-byte/BuildProof/tree/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile): `docs/pr/review-project-header-mobile/{before,after}/{lang}-{theme}-{width}-{screen}.jpg`, ET / EN / RU × light / dark × 390 / 1440.
- Screens:
  - `overview`;
  - `overview-status-sheet` (opened through «Menüü» on the phone);
  - `overview-menu` (after only, phone only);
  - `stages`;
  - `issues`;
  - `links` (last tab: the open tab in view).

| | before | after |
|---|---|---|
| Overview, ET dark 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/before/et-dark-390-overview.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/after/et-dark-390-overview.jpg?raw=true) |
| Links (last tab), ET light 390 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/before/et-light-390-links.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/after/et-light-390-links.jpg?raw=true) |
| Menu sheet, RU light 390 | — | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/after/ru-light-390-overview-menu.jpg?raw=true) |
| Overview, EN light 1440 | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/before/en-light-1440-overview.jpg?raw=true) | ![](https://github.com/77futures77dada-byte/BuildProof/blob/ed589278aa4d228bd9eb1f246a02a926a340d788/docs/pr/review-project-header-mobile/after/en-light-1440-overview.jpg?raw=true) |

## Checks
`node scripts/run-checks.mjs` passed every check. The table is in `docs/design/test-log-claude.md`, section «PR review-project-header-mobile».

| check | result |
|---|---|
| lint | 0 / 0 |
| build | PASS |
| test | 172 / 172 (main has 174: the two tests of the removed level-mark helpers went with them) |
| check-tokens | 0 |
| check-contrast | 118 pairs, 0 failures |
| check-ru-latin | 0 |
| check-overflow | 40 routes, 0 failures; overview-layout 5 checks, 0 failures |
| check-lang-mix | 0 findings |
| check-link-sheets | 0 |
| check-worker-relink | 0 |

## Not done here / notes
- The stamp keys `project.stamp.owner` / `sheet` / `label` / `object` / `address` are no longer shown. They stay in the locales: PR 1 edits `stamp.object`, and deleting it here would conflict. Delete them after both PRs are merged.
- Workers and foremen get the same short header on the phone. The worker keeps their 4 stretched tabs, and their «Menüü» holds theme, language and sign out.
