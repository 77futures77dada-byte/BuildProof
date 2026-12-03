# Worker page: photos no longer get stuck behind a dead link

## Problem

When a worker link was revoked or expired, the worker page showed the photo as
«Сохранено на телефоне, не отправлено», the line «Ссылка больше не действует»
under it, and the buttons «Удалить» and «Отправить снова». «Отправить снова»
could never work. The photo stayed tied to the old link. If the old link still
had its token on the phone (the worker never reopened it after the owner
revoked it), the photo did not move to a new link either.

## What changed

**Dead link (a)**
- When the link no longer works, the page shows no «Отправить снова» and no
  error line under each photo. It shows the reason once, then one large hint:
  «Попросите у владельца новую ссылку. Фото сохранены и уйдут, когда вы
  откроете новую». Without photos on the phone, the hint is just «Попросите у
  владельца новую ссылку».
- The API returns `invalid_worker_link` for all three cases, so the page works
  out the reason itself, without DB changes:
  - The link never opened on this phone: «не найдена».
  - The link is past the `expires_at` that this phone remembered from
    `worker-link-stages`: «просрочена». This field is new in `StoredLink`.
  - Otherwise: «отозвана».
  - If the API later sends `worker_link_expired`, `worker_link_revoked` or
    `worker_link_not_found`, that code wins.
- Once a send fails with «ссылка не действует», the page checks the link
  again. Nothing more is sent with the dead token, automatically or by hand.

**Move to the new link (b)**
- When a new link of the same object opens, the page asks each old link that
  still has a token and owns photos of this object whether it still works.
  It asks once per old link, with one GET. A dead link loses its token, and
  its photos move to the new link. They are sent right away, not at the first
  15 s retry.
- The new link sends the photo again with the same `client_request_id`.
  Photos travel inside the request, so the server stores them under
  `<project>/worker-links/<new link id>/…`. If the old link already created
  the report, migration 015 returns that report (`duplicate_request`) and no
  second report is made.
- Photos of another object are never sent with this link. They are listed
  with «Это фото из другого объекта» and only «Удалить» (with confirmation).
  This includes photos owned by a dead link of that other object; before,
  nothing on the page showed them. The server answer
  `client_request_id_conflict` now maps to the new draft error
  `other_project`: the photo is kept, is not retried and can only be deleted.

**Photos are never deleted by themselves (c)**: a photo leaves the phone only
after the server accepts it, or after «Удалить» plus confirmation. Nothing in
this change deletes a photo.

**Texts (e)**: ET, EN and RU. `check-lang-mix` now also renders the dead-link
screen.

## Tests (d)

- `src/lib/linkRelink.test.ts` uses a fake server that follows
  `api/worker-link-submit.ts` and migration 015. It covers:
  - the queue while the link is revoked (photo kept, no report);
  - the move to the new link: the old link is probed and forgotten, the photo
    goes out with the new token and the same id, and is stored under the new
    link's folder;
  - a photo of another object (filtered out, or a server conflict leads to
    `other_project` with delete only);
  - a duplicate: the old link's answer is lost, the new link sends again, and
    the server still has 1 report;
  - the reason logic.
- `scripts/check-worker-relink.mjs` is a browser check on the fixtures, at
  360 px. Before each case it puts links and a photo into the page's
  localStorage and IndexedDB. It covers:
  - the dead link, with each of the three reasons;
  - the move to the new link;
  - a photo of another object.
  It runs as part of `run-checks`.

## Checks

`npm run lint`, `npm test` and the build passed. `node scripts/run-checks.mjs`
passed every step: lint, build, test (174 tests), tokens, contrast, ru-latin,
overflow, lang-mix, link-sheets and worker-relink. The run is logged in
`docs/design/test-log-claude.md`.

## Not done / left

- The API still returns one code for all three cases. The reason comes from
  what this phone remembers. A link opened for the first time after it was
  revoked shows as «не найдена».
- If the new link is in another worker's name, the photo does not move by
  itself. It stays under «отчёт по этому объекту с другой ссылки» with
  «Отправить от моего имени». This protects a phone shared by several people
  and was decided in persona-fixes-a.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
