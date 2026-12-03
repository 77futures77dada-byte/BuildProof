# claude/polish-pass: polish list and high-priority fixes

**Base:** `origin/main` e4deda8.
**Why:** walk the app as gc, foreman, worker and client, and on the public
pages, on the fixture stand. Find what is cut, what overlaps, what mixes
languages, which buttons are under 44 px, and which empty states give no
hint. Write the findings down first, then fix the high-priority ones.

## How it was checked

- **Screens:** 4 roles + an owner without objects + a worker on an empty
  object + the public pages (landing, sign-in, worker link live / missing /
  dead, client link).
- **Languages and widths:** ET / EN / RU at 360 px (touch) and 1280 px
  (mouse). 246 page loads in all.
- **What a scratch script measured on every load** (the script is not
  committed):
  - controls under 44 px;
  - text cut by an `overflow: hidden` box or an ellipsis, and text off the
    screen;
  - overlapping text;
  - mixed languages (the same rules as `check-lang-mix`).
- **By eye:** every RU screen at 360 and 1280, and 12 ET screens at 360.

The findings, with priority, screen, problem and fix, are in
`docs/design/polish-list.md` (in Russian).

## High priority, fixed here (one commit each)

| # | Screen | Problem | Fix |
|---|---|---|---|
| В1 | Dead worker link `/w` | An empty «Этапы» heading under «Ссылка больше не действует» | The stages section is hidden while the link is dead |
| В2 | Review queue `/review` | The object filter's first chip said «Все этапы» / «Kõik etapid» / «All stages» | New key `review.allProjects`: «Все объекты» / «Kõik objektid» / «All sites» |
| В3 | Client without objects | No next step | «Попросите подрядчика открыть вам доступ — объект появится здесь» (ET/EN/RU) |
| В4 | Client photos, empty | Only «Фото пока нет.» | «Они появятся, когда бригада отправит отчёт с фото.» (ET/EN/RU) |
| В5 | Landing, panel drawing | The «360» dimension was cut by the SVG's top edge | The `viewBox` gets 10 units of room on top |

These high items are fixed on `claude/typography-air` (task 2) and are not
repeated here:
- В6: the landing header at 360 (theme select, «EN», «Войти»);
- В7: the cut project name and address in the stamp;
- В8: cut issue titles and people in the overview cards;
- В9: the tabs at 1024–1279.

## Found, not fixed (medium and low; proposals in the list)

- **С1, controls under 44 px on desktop:** header, tabs and «Отметить» are
  40 px; «…» and the 3D chips are 36 px. This is the owner's desktop-density
  rule of 2026-11-28 and the 1366×768 fit. On the phone, 0 controls are
  under 44 px.
- **С2:** 3D labels overlap the level marks.
- **С3–С4:** tab and chip strips are cut at the edge with no scroll cue.
- **С5:** the task list shows every edit field at once.
- **С6–С8:** empty states for links, a stage without photos, and an object
  without stages.
- **С9:** «Отозвать ссылку» wraps inside its button.
- **Н1:** the worker sees «порог проверки».
- **Н2:** a stale route label in `check-overflow`.

**Language mix:** 0 findings in 246 loads.

## Checks

- `node scripts/run-checks.mjs`: exit 0, every step passed. lint 0/0; build;
  test 23 files / 164 tests; tokens; contrast; ru-latin; overflow 0 failures
  and fit 6/6; lang-mix 0; link-sheets 4/4. Logged in
  `docs/design/test-log-claude.md`.
- `npm run lint`: exit 0. `npm test`: exit 0.
- `ALLOW_PLACEHOLDERS=1 npm run build`: exit 0.
- Plain `npm run build` still stops in `prebuild` at `check-placeholders`.
  The legal fields in `src/config/legal.ts` are not filled in. This is the
  same on `main`; this branch does not touch them.
- The five fixes were checked on the fixtures in ET, EN and RU:
  - the first review chip says «Все объекты» / «Kõik objektid» / «All sites»;
  - the dead link has no «Этапы» heading;
  - no landing SVG text is outside its box.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
