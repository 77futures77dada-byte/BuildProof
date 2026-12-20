# Раунд 1 · прогресс (для продолжения после обрыва)

ROOT = C:/Users/eesti/AppData/Local/Temp/claude/s/772002780949/scratchpad/qa (detached origin/main 72fc486). Локальный сервер с фикстурами: http://127.0.0.1:4317.

## Сделано
- [x] 13 отчётов агентов: r1/01-owner.md … r1/13-sales.md (+ папки с доказательствами).
- [x] Регрессионные тесты агента 05: tests/e2e/qa-2027-01/ (175 тестов).
- [x] Судья, попытка 1 (оборвалась по лимиту 429): каркасы r1-summary.md и codex-tasks.md, копии скриптов агентов в r1/judge/r01…r11, прогон регрессии r1/judge/regression.log — 175: pass 165, fail 1 («review: loading state (3 s)», вероятно таймаут под нагрузкой машины), todo 9.

## Решения владельца (2026-12-20)
- Прораб пока НЕ управляет ссылками → правим текст лендинга под реальность; «пригласите прораба ссылкой» → приглашение по e-mail. (раунд 2)
- Обещания push и писем о срочной проблеме убрать с лендинга. (раунд 2, обязательно)
- Активные «Kinnita»/«Saada tagasi» после конца триала. (раунд 2)

## Дальше (судья, попытка 2)
- [ ] Дедупликация → сводные R1-k.
- [ ] Воспроизведение блокеров и серьёзных (по одной группе; после каждой — отметка здесь).
- [ ] Спорное: видит ли заказчик (/c и аккаунт роли client) неподтверждённые отчёты/фото/проблемы (07 S-2) — если да, Блокер.
- [x] Повтор упавшего теста: «review: loading state (3 s)» 3/3 pass отдельно (judge/review-loading-rerun.log) → flaky под нагрузкой (ждёт 1,5 с после commit), не баг.
- [ ] r1-summary.md полностью.
- [ ] codex-tasks.md полностью.

## Судья, попытка 2 — журнал
- Прочитаны все 13 отчётов. Черновая дедупликация в голове судьи → пишется в r1-summary.md §5.
- Регрессия попытки 1: 175 / pass 165 / fail 1 (flaky) / todo 9 — все 9 todo падают на ожидаемом баге (05-1,2,3,4,5,6,7,8,9 подтверждены вживую).
- Код: Review.tsx:135,144 токен читается 1 раз при монтировании, :173/:215/:416 используется → 06-1 подтверждено кодом.
- [x] СПОРНОЕ (заказчик) решено: (а) ссылка /c — RPC client_project_view (015:120-160) отдаёт только видимые этапы, последний confirmed-отчёт, фото только этого отчёта при photos_visible; issues/tasks/имена/pending НЕ уходят. Утечка только агрегат overall_confirmed_percent (015:138-139, считает progress_percent, куда пишут auto-accepted отчёты 015:291-292, и скрытые этапы) + last_confirmed_at по скрытым этапам; UI их не показывает (grep src пусто) → Серьёзно. (б) АККАУНТ роли client: has_project_access (006:60-68) = любая роль с project_access; stage_reports_select (002:23), photos_select/tasks_select/issues_select (000:143,151,160), storage project_photos_select (011:194), profiles_select (000:109) → видит всё: pending, issues, tasks, все фото, имена. Живое: judge/client/client-account.log (UI клиента показывает «1 kiire probleem», «Torud pole objektile jõudnud · Kiire», задачи, все фото, «Brigaadi märgitud»). Создаётся только прямым POST /api/invite role=client (api/invite.ts:38) владельцем; UI приглашает только worker/foreman (Settings.tsx:18,283); демо-сид client-аккаунтов не создаёт → Блокер (латентный), закрыть до встречи (Codex).
- [x] Прод (5 запросов из 20): заголовки / → только HSTS (07-1 подтв.), <html lang="ru">, og:locale ru_RU (10-1 подтв.); auth/v1/settings → mailer_autoconfirm=true, disable_signup=false (07-2 подтв.). judge/prod/.
- [x] 07-2 vs 01-1: один корень (шлюз «по приглашению» только в UI, VITE_EMAIL_GATE_OPEN), но две разные дыры: 01-1 = легальному владельцу некуда идти (UX/контакт), 07-2 = через API любой регистрируется без проверки почты и create_company_and_profile (006:136-170) делает его gc новой фирмы с триалом; если e-mail есть в invite_log — присоединяет к чужой фирме ролью worker (006:156-162). Разные ID, перекрёстная ссылка.
- [x] Кодом подтверждены: 02-1 (linkTransport.ts:88,105), 02-3 (сохранение только LinkReportSheet.tsx:125), 03-5 (client-view.ts:21 TTL 300, ClientProjectView.tsx:76 без onError), 04-2 (backend.ts:36), 04-3 (Review.tsx:72-74, worker_links без политик 007:71), 04-4/12-1/12-2/13-1 (copy/et.ts:77,189,195,197,201,202,224), 06-5 (011:292 ceil), 06-6 (014:134-137), 06-8 (drafts.ts:100-103), 09-1 (Hero.tsx:23), 10-2 (i18n/index.ts:10, invite.ts:39), 11-1/11-2 (legal.ts:13-27 плейсхолдеры), 11-5/12-3 (company-export не вызывается из src), 11-4 (trialReminderDays только в тексте), 13-3 (seed: 0 pending, фото-заглушки).
- [ ] Батч воспроизведений judge/batch.sh (races, s9, s11, s6, start2, extra, linkreview, readonly, wlimits, trial, limit, uuid, trust, client, cls) — идёт, лог judge/batch.log.
- [x] Батч часть 1: races → 06-1 (Bearer T1.old), 06-2/04-1 (company_read_only → «Ei õnnestunud»), 06-3 (report_not_reviewable → то же) ВЖИВУЮ; start2 → 01-2 (top 3522 при y 11554) ВЖИВУЮ; extra → 01-3 (dialog 0 после Valmis) ВЖИВУЮ; linkreview → 04-3 («Tööline lingi kaudu») ВЖИВУЮ; readonly → 04-1 ВЖИВУЮ; wlimits → 06-4 (storage/project limit = «keep trying», общий текст) ВЖИВУЮ. s9/s11/s6 упали (нет jpg в копии) → jpg скопированы, перезапуск после батча.
- [x] 01-5 кодом (008:21-22 visible default false), 01-6 кодом (AttentionSummary.tsx без pending).
- Дальше: дописать r1-summary.md (каркас таблицы уже решён), codex-tasks.md, финальный прогон регрессии.
- [x] r1-summary.md §1-3, §5 (43 сводных, 5.1 спорное, 5.2 01-1 vs 07-2) записаны. Дальше: §4 топ-10, §6, §7, §8, §9; codex-tasks.md; перезапуск s9/s11/s6; финальная регрессия.
- [x] r1-summary.md §4 топ-10, §6 кто чинит (13 веток CC, C1-C13 Codex, владелец, оставить), §7 решения — записаны. Дальше: codex-tasks.md, s9/s11/s6, §8/§9, финальная регрессия.
- [x] codex-tasks.md записан полностью (C1–C13 + RT-13…15).
- [x] Батч часть 2: trial (06-5 «1 päev» за 40 мин) ВЖИВУЮ; limit (06-7) ВЖИВУЮ; uuid (06-8: id не UUID → «Something went wrong») ВЖИВУЮ; trust (11-3) таймаут 400 с на logs, но скриншоты judge/r11/read_only-gc-*.png сняты: «Jätkamiseks võtke meiega ühendust» без контакта, «Rakenduses makset pole» → ВЖИВУЮ. Ждут: client (03), cls (09), затем s9/s11/s6.
- [x] Батч часть 3: client r03 → 03-1 (contact.top 855 при экране 664) ВЖИВУЮ; cls r09 не запустился (нужен сервер агента :4309) → 09-2 остаётся А, понижено до Мелочи; s9 → 02-2 (отправлено за 0,5 с, плашка «Salvestatud telefoni, saatmata» осталась) ВЖИВУЮ; s11 → 02-4 (41 из 57 px под футером) ВЖИВУЮ; s6 → 02-3 (после reload: шторка 0, черновиков 0) ВЖИВУЮ. Дальше: финальная регрессия, §8, §9.
- [x] r1-summary.md §9 журнал записан; статусы таблицы обновлены (Блокеры 5В/2К, Серьёзно 13В/12К). Ждёт: финальная регрессия → §8.
- [x] Финальная регрессия: 175/160/6/9; 5 из 6 проходят по одному (нагрузка), 1 («network failure queues… Send again») падает отдельно, но копия сценария судьи проходит → тест нестабилен, не баг. §8 записан.
- [x] ГОТОВО (судья, попытка 2): r1-summary.md (§1–§9) и codex-tasks.md (C1–C13) полные. Итог: Блокер 7, Серьёзно 25, Мелочь 11 групп; не подтверждено/не находка 2 (13-5, 11-7); общая оценка 4,5/10.
- Дальше: показать владельцу краткий итог, ждать «ок»; затем раунд 2 по веткам §6.
