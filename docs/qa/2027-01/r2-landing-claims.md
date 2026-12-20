# Лендинг: обещание → где это в продукте (QA 2027-01, раунд 2)

Правило владельца: каждое обещание лендинга должно иметь реальный экран, иначе его нет на лендинге. Тексты: `src/features/landing/copy/{et,en,ru}.ts`. Состояние на ветке `claude/qa-fix-landing-truth`.

Статусы: **есть** — экран или поведение существует сейчас; **договор** — условие оплаты или договора, в коде его нет, выполняется вручную владельцем; **убрано** — обещание снято, в продукте этого нет.

## Что есть

| Раздел | Обещание (ET) | Где в продукте | Статус |
|---|---|---|---|
| Hero | Töölised saadavad fotod isikliku lingi kaudu | `/w#t=…`, лист отчёта `LinkReportSheet` | есть |
| Hero | Te näete, mis on vastu võetud ja mis ootab kontrolli | Обзор объекта, этапы, очередь `/review` | есть |
| Hero | 30 päeva tasuta, ilma kaardita | триал (миграция 011), оплаты картой нет | есть |
| Hero / CTA | Alusta — 30 päeva tasuta | ведёт на `/access` «Ligipääsu taotlus»: форма, черновик в браузере, e-mail / телефон / копирование | есть (контакты ждут владельца, `legal.ts`) |
| Kuidas | Tööline avab teilt saadud isikliku lingi, ilma paroolita | владелец создаёт ссылку на вкладке «Lingid» | есть |
| Kuidas | Etapp on eelmisest korrast ette valitud | `LinkReportSheet` `initialStageId` | есть |
| Kuidas | Suured nupud +10, +25 ja 100% | `report.plus10/plus25/done100` | есть |
| Kuidas | Hüpe üle 25% ootab kontrolli, väike aruanne võetakse kohe vastu | `submit` (миграции 007/015), очередь `/review` | есть |
| Kuidas | Suure hüppe kinnitab brigadir või teie | `/review` для ролей gc и foreman | есть |
| Kuidas | Tellijale avate ainult valitud etapid; ta näeb kontrollitud protsenti ja fotosid | ссылка заказчика, видимость этапов, `/c` | есть |
| Esimene päev | Looge objekt → isiklik link WhatsAppi/SMS-iga → tööline saadab → näete aruannet | создание объекта, «Lingid», «Jaga»/копирование, `/w`, Обзор | есть |
| Võrdlus | Ajalugu näitab, kes ja millal tööde käiku muutis | `StageHistoryPanel` | есть |
| Usaldus | Saatmise aeg iga aruande juures | `sentAt` в отчётах, очередь черновиков | есть |
| Usaldus | Igal töölisel isiklik link; omanik loob ja tühistab | «Lingid»: создать, отозвать | есть |
| Usaldus | Muudatuste logi fotode kõrval | `StageHistoryPanel` | есть |
| Usaldus | Asukohta ei jälgi | геолокация не запрашивается; EXIF при обычном сжатии отбрасывается | есть |
| Usaldus | Saatmata aruanne jääb telefoni, telefon hoiatab | очередь черновиков на `/w`, жёлтая плашка | есть |
| Usaldus | Teie andmed: hoiustamine, e-kirjad, analüütika, DPA | блок показывает только заполненные поля `legal.ts` | ждёт владельца (`legal.ts`) |
| Hind | 29 € objekti kohta kuus, kuni 99 € + km; tabel | `src/config/pricing.ts`, `/tariff` | есть |
| Hind | Pärast prooviperioodi saadame arve, tasumine pangaülekandega | счёт выставляет владелец вручную | договор |
| Hind | Kalendripäevad, pausipäevad ei loe, viimane kuu päevade kaupa | правило счёта; пауза объекта есть в продукте (миграция 014) | договор |
| Hind | Kuni 10 objekti ja 50 GB | лимиты объектов и хранилища (миграции 009/013) | есть |
| Hind | Kuni 3 omanikku ja juhti | условие тарифа, в коде не ограничено | договор |
| Hind | 31. päev: objektid jäävad ainult lugemiseks ega kustu | режим «только чтение» (миграция 011), данные не удаляются | есть |
| KKK | Töölised ei vaja kontot; näete, millal iga etapi kohta viimati aru anti | `/w` без входа; «viimane aruanne» на этапах | есть |
| KKK | Kus on fotod, kes näeb; kustutame soovil | RLS по компании и объекту; удаление вручную по письму | есть / вручную |
| KKK | Mis siis, kui levi pole | очередь черновиков `/w` | есть |
| KKK | Kiire probleem tõuseb nimekirjas üles, punane | «Vajab tähelepanu» на дашборде, `UrgentBadge` | есть |
| KKK | Kuidas loobuda: kirjutage meile; konto jääb lugemiseks | ручной процесс, режим «только чтение» | есть / вручную |
| Meelespea | Foto ja protsent → omanik kontrollib → tellija näeb kontrollitut | `/w` → `/review` → `/c` | есть |

## Что убрано с лендинга (ET, EN, RU)

| Было | Почему убрано |
|---|---|
| Tõukemärguanne ja e-kiri kiirest probleemist (KKK) | нет service worker, push и отправки писем (`reminder_email_outbox` без отправителя) |
| Valmimise prognoos (KKK) | прогноза в приложении нет |
| Loobumine ühe nupuga seadetes (KKK) | такой кнопки нет; отказ — письмом |
| Meeldetuletus 5 päeva enne prooviperioodi lõppu (Hind) | рассылки нет |
| Meeldetuletused lähevad brigadirile (KKK) | рассылки нет |
| Brigadir saadab lingi ja saab selle tühistada; «Saatke brigadirile isiklik link» | ссылки создаёт и отзывает только владелец (решение 2026-12-20) |
| Alltöövõtjad on loetletud jaotises «Teie andmed» | списка нет; появится на странице Privaatsus (ветка `claude/qa-fix-legal-pages`) |
| Korduvad fotod märgitakse ära | сервер считает `duplicate_of`, но владелец его нигде не видит |
| Pildistatud (foto tegemise aeg), ka demoobjektis | время съёмки сохраняется, но в приложении не показывается |
| Tellija näeb märkust «protsent ei ole arve» oma lehel | на `/c` такой пометки нет |
| Kutsuge brigadir lingiga; «Alusta» kerib vormini | регистрация закрыта; кнопки ведут на `/access` |
| E-arve soovi korral | не настроено; счёт по e-mail, оплата переводом |

## Ждёт владельца

- `src/config/legal.ts` и `founder.ts`: телефон и e-mail. Без них `/access` предлагает только скопировать текст заявки.
- Таблица заявок на сервере (Codex, `docs/qa/2027-01/codex-tasks.md` C14): пока заявка живёт в браузере посетителя до отправки.
