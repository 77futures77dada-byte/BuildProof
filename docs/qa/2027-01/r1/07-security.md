# Агент 07 «Безопасность» · раунд 1

## 1. Шапка
Что проверено
- Прод https://build-proof-three.vercel.app без входа: заголовки `/` и `/w`; главный бандл, чанки `App` и `supabaseClient`; `.map`; анонимный Supabase REST/Storage/Auth (anon-ключ из бандла, роль `anon`); все 10 `api/*` (неверный метод, без токена, мусорный токен, мусорное/битое тело, SVG под видом фото, preflight OPTIONS).
- Код: все `api/*.ts` и `api/_lib`, миграции 000–015 (RLS, политики, security definer, grants, storage-бакет), клиентские места рендера данных и работа с токеном ссылок (`src/lib/linkSession.ts`, `useLinkPageMeta.ts`).
- Локально на фикстурах (http://127.0.0.1:4317): XSS-проба: каждое свободное текстовое поле (name, title, description, comment, responsible_party, full_name, address, display_name, project_name) заменено на `<img src=x onerror=…>"><svg onload=…>javascript:alert(1)`; 14 экранов (gc: dashboard, review, project/today/stages/photos/tasks/issues/settings/links; worker w1; `/w`; `/c`).

Не проверено
- Вход и межкомпанийные проверки (паролей нет): только анализ RLS, тест-кейсы в разделе 5.
- Реальная загрузка файлов (запись в прод запрещена): MIME и магические байты проверены по коду и пробой с фейковым токеном (отказ до обращения к БД).
- Часть анонимных запросов к Supabase не прошла из-за таймаутов DNS (`worker_links`, `client_links`, `tasks`, RPC `client_project_view` и `billing_account_status`); для них вывод только по коду (revoke all у anon). Всего на прод ушло порядка 60 запросов, ≤1 в секунду.
- Нагрузочный перебор токенов не делался (запрещён); оценка по энтропии.

## 2. Итог
- Находок: Блокер 0 · Серьёзно 2 · Мелочь 2. Подозрений 4.
- Изоляция данных по коду крепкая: RLS включён на всех 17 таблицах, закрытые таблицы без политик, все RPC для ссылок только для `service_role` и с проверкой `auth.role()`, `search_path` везде задан. Анонимный REST на проде отдаёт `[]` или 401.
- Токены ссылок: 32 случайных байта (`randomBytes`), в БД только SHA-256, срок ≤90 дней, отзыв есть, токен в `#`, после чтения стирается из адреса, в API идёт в `Authorization`, не в URL.
- XSS не найден: `dangerouslySetInnerHTML`/`innerHTML` в `src/` нет, `javascript:` из данных негде попасть в `href`; на фикстурах 14 экранов, 0 срабатываний.
- Главное слабое место: на проде нет ни одного защитного заголовка (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy) и в Supabase Auth включён `mailer_autoconfirm` при открытой регистрации.

## 3. Находки

### 07-1 На проде нет защитных заголовков (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy)
Агент: 07 · Экран/маршрут: `/`, `/w`, все ответы Vercel · Устройство/язык: любое
Серьёзность: Серьёзно
Шаги: 1. `curl -D - https://build-proof-three.vercel.app/` и то же для `/w`. 2. Смотреть заголовки ответа.
Ожидание: `Content-Security-Policy` (хотя бы `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
Факт: есть только `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (дефолт Vercel) и `Access-Control-Allow-Origin: *` на статике. Остальных нет. `vercel.json` содержит только rewrite, секции `headers` нет. Страницы с токеном (`/w`, `/c`) получают `referrer=no-referrer` и `robots` только `<meta>`-тегом после запуска React (`useLinkPageMeta.ts`; в комментарии сказано, что заголовок покрыл бы и первый запрос).
Доказательство: `07-security/headers-root.txt`, `07-security/headers-w.txt`.
Почему это важно для фирмы: любой сайт может встроить BuildProof во фрейм (кликджекинг на экране подтверждения), а при XSS в будущем нет второго рубежа. Покупатель с аудитом безопасности отметит это сразу.
Предложение: в `vercel.json` добавить `headers` для `/(.*)`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` + CSP с `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin` (для `/w` и `/c`: `no-referrer`), `Permissions-Policy: camera=(self), geolocation=(), microphone=()` (камера нужна для фото). CSP начать с `default-src 'self'; img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'` и проверить лендинг, шрифты, 3D. Кто чинит: Claude Code

### 07-2 В Supabase Auth включено автоподтверждение почты при открытой регистрации
Агент: 07 · Экран/маршрут: Supabase Auth (`/auth/v1/settings`) · Устройство/язык: —
Серьёзность: Серьёзно
Шаги: 1. `GET <supabase>/auth/v1/settings` с публичным anon-ключом (запрос только на чтение). 2. Смотреть `mailer_autoconfirm`, `disable_signup`.
Ожидание: подтверждение почты обязательно (или вход только по одноразовому коду, который и подтверждает адрес).
Факт: `"mailer_autoconfirm": true`, `"disable_signup": false`, `"email": true`, анонимные пользователи выключены, внешние провайдеры выключены. Значит регистрацию по паролю на чужой адрес можно завершить без доступа к ящику.
Доказательство: `07-security/anon-rest.log` (последняя строка `AUTH settings`).
Почему это важно для фирмы: можно заранее занять адрес сотрудника или клиента и создать компанию от его имени; письма-приглашения и привязка по домену полагаются на то, что адрес принадлежит человеку. Для продажи это вопрос доверия.
Предложение: проверить, нужен ли парольный вход; если вход идёт по коду из письма, включить `Confirm email` (отключить autoconfirm). Если autoconfirm задуман для тестов, выключить на проде до встречи. Кто чинит: владелец (настройка Supabase) + Codex (проверить, что `create_company_and_profile` и email-gate держатся без autoconfirm)

### 07-3 Битый JSON в `/api/worker-link-submit` возвращает 413 «request_body_too_large»
Агент: 07 · Экран/маршрут: `POST /api/worker-link-submit` · Устройство/язык: —
Серьёзность: Мелочь
Шаги: 1. `POST /api/worker-link-submit` с `Content-Type: application/json`, тело `{bad`, любой Bearer.
Ожидание: 400 `invalid_json`.
Факт: 413 `{"error":"request_body_too_large"}` (в `bodyTooLarge` исключение при разборе тела считается «слишком большим»).
Доказательство: `07-security/api-probe.log` (строка `malformed-json`).
Почему это важно для фирмы: вводящий в заблуждение код при разборе сбоев у рабочих; безопасности не вредит, стек не раскрывается.
Предложение: ловить ошибку разбора отдельно и отдавать 400. Кто чинит: Codex

### 07-4 Токен ссылки хранится в localStorage открытым текстом до истечения срока
Агент: 07 · Экран/маршрут: `/w`, `/c` · Устройство/язык: любое
Серьёзность: Мелочь
Шаги: код `src/lib/linkSession.ts`: `browserStorage()` возвращает `localStorage`; токен записывается через `write(...)` для повторных заходов; из адреса токен удаляется `replaceState`.
Ожидание: по возможности токен только в памяти или `sessionStorage`; либо явное решение владельца.
Факт: токен живёт в `localStorage` до срока ссылки (до 90 дней) или до `forgetLinkToken`. На общем телефоне рабочего следующий пользователь браузера увидит чужие ссылки, плюс любой будущий XSS забирает токены.
Доказательство: код (`src/lib/linkSession.ts` строки ~147–170); экранный повтор не делался.
Почему это важно для фирмы: рабочие часто делят телефоны; ссылка всё равно отзывается владельцем, поэтому риск ограничен.
Предложение: оставить как продуктовое решение (ради «открыл и работает»), но добавить кнопку «Выйти с этого телефона» на `/w` (если уже есть, проверить в раунде 3) и в тексте инструкции для рабочих указать отзыв ссылки. Кто чинит: владелец (решение) / Claude Code

## 4. Подозрения, не подтверждено
- S-1 `photos_delete` (миграция 011, строка про `photos_delete`): `using (company_can_write() and (role='gc' or uploaded_by=auth.uid()))` без проверки компании или проекта. Защищает то, что `DELETE` с фильтром требует прохождения SELECT-политики и что Supabase требует WHERE, но политика сама по себе не изолирует. Проверить в раунде 3 двумя аккаунтами из разных компаний: `DELETE /rest/v1/photos?id=eq.<чужой>` и `?id=not.is.null`; ожидание 0 удалённых строк.
- S-2 Роль `client` как аккаунт (приглашение через `/api/invite`, `project_access`): `has_project_access` даёт ей чтение `stage_reports` (включая неподтверждённые), `issues`, `tasks`, `photos`, а `profiles_select` показывает все профили компании. Это противоречит правилу «заказчик видит только проверенное», действующему для ссылки `/c`. Нужен вход под `client`: что видно по REST и в UI. Если роль в продукте не используется, закрыть её в `/api/invite`.
- S-3 Прямая загрузка авторизованным пользователем в Storage: бакет `project-photos` ограничен MIME `jpeg/png/webp` и 10 МБ, но MIME берётся из заголовка клиента, а не из содержимого; магические байты проверяет только `api/worker-link-submit`. Фото владельца/прораба идут напрямую в Storage. Проверка: загрузить файл с текстом HTML под `image/jpeg`; ожидание: отдача подписанной ссылки с `Content-Type: image/jpeg` (+ nosniff от Supabase), без исполнения.
- S-4 Анонимные запросы, не прошедшие по DNS (`worker_links`, `client_links`, `tasks`, RPC `client_project_view`, `billing_account_status`): по коду anon не имеет прав (`revoke all ... from anon`), на проде не подтверждено. `.map`-файл по предполагаемому адресу даёт 403 (бандл без `sourceMappingURL`), расхождение 403/404 не страшно.

## 5. Для Codex (БД/API)
1. Битый JSON → 400 (07-3). Причина: `bodyTooLarge` ловит исключение разбора. Воспроизведение: `curl -X POST .../api/worker-link-submit -H 'Authorization: Bearer <43 символа>' -H 'Content-Type: application/json' -d '{bad'`. Готово: 400 `invalid_json`, 413 только при реальном превышении.
2. Подтвердить, что `mailer_autoconfirm=false` не ломает onboarding и email-gate (07-2). Готово: регистрация требует подтверждения; тест с неподтверждённым адресом не создаёт компанию.
3. Ужесточить `photos_delete` (S-1): добавить `public.has_project_access(project_id)`. Готово: чужой `photos.id` не удаляется ни при каком фильтре; тест в `supabase/tests`.
4. Решить по роли `client` (S-2): либо SELECT-политики `stage_reports`/`issues`/`tasks` только для gc/foreman/worker, либо запрет создания `client` в `/api/invite`. Готово: тест-кейс ниже проходит.
5. Опционально: проверка магических байтов для прямой загрузки в Storage (триггер на `storage.objects` невозможен по содержимому; проще загрузка через API) (S-3).

Тест-кейсы раунда 3 (с паролями, два аккаунта A и B из разных компаний)
- RT-1 A читает `GET /rest/v1/{projects,project_stages,stage_reports,photos,tasks,issues,profiles,project_access,stage_history}` с `id=eq.<id B>` или `project_id=eq.<проект B>`: ждём `[]`.
- RT-2 A: `PATCH` и `DELETE` на те же таблицы по id B: 0 строк, 200/204 без изменений (проверить, что запись B не изменилась).
- RT-3 A: `POST /rest/v1/photos` с `project_id` B; с `project_id` A, но `storage_path` = путь проекта B: ждём 403/ошибку триггера `photo_project_path_guard`.
- RT-4 A: `POST /rest/v1/rpc/{update_stage_progress,review_stage_report,pause_project,resume_project,complete_project,owner_mark_stage_progress}` с id B: `forbidden`/`project_not_found`.
- RT-5 A: Storage `GET /storage/v1/object/sign/project-photos/<project B>/…`, `list` с `prefix=<project B>`, `DELETE`: 400/404/пусто.
- RT-6 A: `/api/worker-links` и `/api/client-links` с `action: list/create/revoke` и `project_id`/`link_id` B: 404 `project_not_found`/`link_not_found`.
- RT-7 A: `/api/client-visibility` GET/POST со `stage_id` B и своим `project_id`: 404 `stage_not_found`.
- RT-8 A: `POST /api/invite` с `project_ids` B: 403; `GET /api/company-export`, `/api/company-storage`: только данные A.
- RT-9 Токены: ссылка отозвана → `/api/worker-link-stages|reports|submit`, `/api/client-view` дают 401 сразу; просроченная ссылка тоже; токен рабочего в `/api/client-view` и наоборот: 401.
- RT-10 Рабочий с токеном: попытка отправить отчёт по `stage_id` другого проекта: ошибка `stage_not_found`; 11-й отчёт подряд: 429 `worker_link_rate_limit`.
- RT-11 Роль `worker`/`foreman`/`client` (аккаунты): `GET /rest/v1/stage_reports?status=eq.pending` и `issues`; `PATCH /rest/v1/projects` (ждём отказ); `profiles?role=...` (роль не обновляется).
- RT-12 Загрузка: `/api/worker-link-submit` c валидным токеном: PNG с расширением jpg под `image/jpeg` (ждём 413 `photo_size_or_type_invalid`), SVG с `<script>` (400 `invalid_photo`), файл >2 МБ (413), 6 фото (400 `invalid_photo_count`), тело >4,5 МБ (413).

## 6. Для владельца
- Решить про `mailer_autoconfirm` (07-2) до встречи и включить заголовки безопасности (07-1).
- Решить, нужна ли роль `client` с аккаунтом, или заказчик работает только по ссылке `/c` (S-2).
- Решить про токен в `localStorage` (07-4): оставить ради удобства или добавить «Выйти с телефона».

## Приложение: что сделано правильно (проверено)
- Ссылки: `randomBytes(32).toString('base64url')` (256 бит), хэш SHA-256 в БД, сравнение по хэшу, срок по умолчанию 30 дней и максимум 90, лимит 100/50 активных ссылок на объект, отзыв `revoked_at`, `last_used_at`.
- Все RPC ссылок: `security definer`, `set search_path`, `revoke all from public,anon,authenticated`, `grant to service_role`, внутри `auth.role()='service_role'`. Прод: anon на `authorize_worker_link` получает `42501 permission denied`.
- API: все 10 ответили ожидаемо (405 неверный метод, 401 без/с мусорным токеном, 400 мусорное тело), в ответах только короткие коды, без стека; CORS-заголовков на API нет, preflight даёт 405; секретов service_role в бандле нет, ключ в бандле с `role: anon`.
- Storage: бакет закрытый, MIME и лимит заданы, политики по папке-uuid проекта, удаление запрещено для файлов отчёта, триггер пути фото.
- Анонимный REST прода: `projects`, `profiles`, `companies`, `photos`, `stage_reports` дают `[]`; Storage list даёт `[]`; `stage_templates` читаются анонимно по замыслу (названия этапов).
- XSS: `07-security/xss-check.mjs`, результат `07-security/xss-result.json`: 14 экранов, срабатываний 0, payload виден как текст. 3D-подписи через `textContent`.
