# Предлагаемые правки ET / EN (агент 10)

Код не менялся. Все правки предложены, не применены. Файл ET = `src/i18n/locales/et.json`, EN = `src/i18n/locales/en.json`, если не указано иное. Группы: A опечатки/формы, B кавычки, C Teie вместо sina, D единый термин, E EN.
Решение владельца нужно по группам C (на /w и /c) и D (какой из пары терминов оставить): правки даны для варианта «Teie» и «Kinnitatud/Kontrollitud по схеме ниже».

## A. ET: формы, опечатки, ясность
| Ключ | Было | Стало | Причина |
|---|---|---|---|
| invite.sent | …Kui minuti pärast pole, vaadaku rämpsposti. | …vaadake rämpsposti. | Форма 3 л. «vaadaku» выбивается; везде «vaadake» (auth.codeSent) |
| auth.haveInviteCode | Mul on kutse kood | Mul on kutsekood | Сложное слово пишется слитно |
| auth.skipUseCode | Jäta vahele, login koodiga | Jäta vahele, login sisse koodiga | «login» не глагол; RU: «войду кодом» |
| account.error.active_project_limit | …Lõpetage üks, et see tagasi võtta. | …Lõpetage üks, et see objekt töösse tagasi võtta. | «see» без антецедента, непонятно, что «вернуть» |
| clientView.empty | Töövõtja pole veel ühtegi etappi avanud | Töövõtja pole veel ühtegi etappi avanud. | нет точки (EN тоже) |
| linkPage.error.invalidLink | Link ei kehti enam, küsi omanikult uus | Link ei kehti enam. Küsige omanikult uus. | запятая вместо точки, sina→Teie |
| clientView.invalidLink | Link ei kehti enam, küsi töövõtjalt uus | Link ei kehti enam. Küsige töövõtjalt uus. | то же |
| src/features/landing/copy/et.ts demo.stages.house.r.sent | T, 07:40 (oli levita) | T, 07:40 (levi puudus) | «oli levita» неграмматично |
| src/features/landing/copy/et.ts trust.kept[0].text | …oli levita… | …levi puudus… | то же |
| src/features/landing/copy/et.ts flow.steps[*].aria | 60 % / 40 → 80 % | 60% / 40 → 80% | в UI везде «60%» без пробела, на лендинге смесь |
| auth.madeBy | Teeb {{name}}, Eesti | Autor: {{name}}, Eesti | «Teeb X» звучит как обрывок |
| send.staleResend | Saada uue %-ga | Saada uue protsendiga | «%-ga» в кнопке читается плохо |
| src/features/landing/copy/et.ts trust.notTitle | Mida me ei luba | Mida me ei garanteeri | «lubama» = и «разрешать», и «обещать»; RU «не обещаем» |

## B. Кавычки: «…» вместо эстонских „…“ / английских “…”
| Ключ | ET было → стало | EN было → стало |
|---|---|---|
| send.queuedToday | «Saada uuesti» → „Saada uuesti“ | «Send again» → “Send again” |
| send.unknownHintToday | «Kontrolli uuesti» → „Kontrolli uuesti“ | «Check again» → “Check again” |
| send.retryStopped | «Saada uuesti» → „Saada uuesti“ | «Send again» → “Send again” |
| send.reasonReadOnly | «Saada uuesti» → „Saada uuesti“ | (в EN уже “…”) |
| report.offlineSaved | «Täna» «Saada uuesti» → „Täna“ „Saada uuesti“ | «Today» «Send again» → “Today” “Send again” |

Причина: русские кавычки-ёлочки в ET/EN; остальной UI уже использует „…“ (ET) и “…” (EN).

## C. ET: «Teie» вместо «sina» (смесь в одном экране/предложении)
Владелец (/project/:id/links), тот же экран, где соседние ключи на «Teie».
| Ключ | Было | Стало |
|---|---|---|
| links.client.hint | …mille allpool avad. Aegunud linki pikendada ei saa: looge uus. | …mille allpool avate. … (в одном предложении было «avad» + «looge») |
| links.visibility.hint | Märgi, mida näidata. | Märkige, mida näidata. |
| links.error.unauthorized | Seanss aegus. Logi uuesti sisse. | Seanss aegus. Logige uuesti sisse. |
| links.error.invalid_display_name | Sisesta nimi, kuni 80 märki. | Sisestage nimi, kuni 80 märki. |
| links.error.link_not_found | Värskenda nimekirja. | Värskendage nimekirja. |
| links.error.invalid_visibility | Värskenda lehte. | Värskendage lehte. |
| links.error.stage_not_found | Värskenda lehte. | Värskendage lehte. |
| links.error.network | Proovi uuesti. | Proovige uuesti. |
| links.error.generic | Proovi uuesti. | Proovige uuesti. |
| links.error.export_rate_limit | Proovi mõne minuti pärast uuesti. | Proovige mõne minuti pärast uuesti. |
| links.error.invalid_upload_size | Vali teine. | Valige teine. |
| links.error.worker_link_upload_in_progress | palun oota | palun oodake |
| house.empty | Lisa ehitusetapid, … | Lisage ehitusetapid, … |
| house.hint | Puuduta etappi … | Puudutage etappi … |
| house.playInterrupt | Peatamiseks puuduta ükskõik kus | Peatamiseks puudutage ükskõik kus |

Публичные страницы /w и /c целиком на «sina» (RU-источник везде «Вы»). Это решение владельца; если «Teie», то:
| Ключ | Было | Стало |
|---|---|---|
| workerLink.offlineSaved | …ava see leht ja saadame. | …avage see leht ja saadame. |
| workerLink.queuedHint | …vajuta „Saada uuesti“. | …vajutage „Saada uuesti“. |
| workerLink.photoNeeded | Lisa vähemalt üks foto | Lisage vähemalt üks foto |
| workerLink.tooLarge | Eemalda üks ja saada uuesti. | Eemaldage üks ja saatke uuesti. |
| workerLink.compressFailed | Pildista kaameraga uuesti. | Pildistage kaameraga uuesti. |
| workerLink.stopped | Vajuta „Saada uuesti“ või ava see leht… | Vajutage „Saada uuesti“ või avage see leht… |
| workerLink.otherObjectDrafts_one/_other | …kui avad selle objekti lingi. | …kui avate selle objekti lingi. |
| workerLink.expirySoon | Küsi objekti omanikult aegsasti uus. | Küsige objekti omanikult aegsasti uus. |
| linkPage.noLink.text | Ava omaniku saadetud link tervikuna. | Avage omaniku saadetud link tervikuna. |
| linkPage.error.rateLimit | …vajuta hiljem „Saada uuesti“. | …vajutage hiljem „Saada uuesti“. |
| linkPage.error.photo | Pildista uuesti ja saada. | Pildistage uuesti ja saatke. |
| linkPage.error.stageNotFound | Vali teine etapp. | Valige teine etapp. |
| linkPage.error.percent | Vali see uuesti. | Valige see uuesti. |
| linkPage.error.loadNetwork | Kontrolli võrku. | Kontrollige võrku. |
| linkPage.error.generic | Proovi uuesti. | Proovige uuesti. |
| linkPage.error.readOnly | …vajuta „Saada uuesti“. | …vajutage „Saada uuesti“. |
| linkPage.error.inProgress | palun oota | palun oodake |
| linkPage.dead.not_found | Kontrolli, et kopeerisid selle tervikuna. | Kontrollige, et kopeerisite selle tervikuna. |
| clientView.emptyWho | …otsustab sinu töövõtja. | …otsustab teie töövõtja. |
| clientView.photoUnavailable | Värskenda lehte. | Värskendage lehte. |
| clientView.askContractor | …küsi oma töövõtjalt. | …küsige oma töövõtjalt. |
| clientView.noLink.text | Ava töövõtja saadetud link tervikuna. | Avage töövõtja saadetud link tervikuna. |
| clientView.noLink.who | …annab sinu töövõtja. | …annab teie töövõtja. |

## D. Единый термин
| Ключ | Было | Стало | Причина |
|---|---|---|---|
| linkPage.dead.revoked (ET) | Juht lülitas selle lingi välja. | Omanik lülitas selle lingi välja. | в продукте «omanik»; «juht» нигде не роль |
| linkPage.dead.hint (ET) | Küsi oma juhilt uus link. | Küsige objekti omanikult uus link. | то же; noLink.who уже «objekti omanik» |
| linkPage.dead.hintPhotos (ET) | Küsi oma juhilt uus link. … kui avad uue lingi. | Küsige objekti omanikult uus link. … kui avate uue lingi. | то же |
| linkPage.dead.revoked (EN) | Your manager turned this link off. | The site owner turned this link off. | в EN «owner» везде, «manager» только тут |
| linkPage.dead.hint / hintPhotos (EN) | Ask your manager for a new link. | Ask the site owner for a new link. | то же |
| src/features/landing/copy/et.ts price.included[0] | Kuni N omanikku ja juhti | Kuni N omanikku ja brigadiri | роли в приложении: Omanik, Brigadir |
| src/features/landing/copy/et.ts faq «Kus on minu fotod…» | teie juhid | teie brigadirid | то же |
| src/features/landing/copy/en.ts price.included[0] / faq | owners and managers / your managers | owners and foremen / your foremen | роли: Owner, Foreman |
| workerLink.status.rejected (ET) | Tagasi lükatud | Tagasi saadetud | status.returned = «Tagasi saadetud»; одно состояние = одно слово |
| workerLink.status.rejected (EN) | Rejected | Sent back | status.returned = “Sent back” |
| clientView.confirmedOn (ET) | Kinnitatud · {{date}} | Kontrollitud · {{date}} | на экране /c рядом «Kontrollitud: 52%» и «Kinnitatud · дата» для одного состояния |
| clientView.confirmedPlain (ET) | Kinnitatud | Kontrollitud | то же |
| clientView.confirmedOn / confirmedPlain (EN) | Confirmed | Verified | рядом «Verified: 52%» |
| clientView.summary.last (ET/EN) | Viimane kinnitus / Last confirmation | оставить | ок (действие, не состояние) |

## E. EN
| Ключ / файл | Было | Стало | Причина |
|---|---|---|---|
| auth.emailNotConfirmed | Your e-mail … Open the e-mail from BuildProof | Your email … Open the email from BuildProof | везде «Email», «e-mail» только в 3 ключах |
| links.worker.hint | No e-mail or password needed | No email or password needed | то же |
| links.invite.hint | No e-mail needed | No email needed | то же |
| src/features/landing/copy/en.ts trust.email, final.emailLabel/hint/created/exists, faq | E-mail / e-mail | Email / email | то же (лендинг целиком «e-mail») |
| en.ts hero.shotAlt | apartment renovation | flat renovation | EN-GB (flat, colour, millimetres) один вариант; tabs уже «Flat renovation» |
| en.ts trust.not[2].strong | Not a replacement for ehituspäevik. | Not a replacement for the construction diary (ehituspäevik). | единственное место без пояснения (в FAQ пояснено) |
| en.ts footer.vat | KMKR | VAT no. (KMKR) | английскому читателю аббревиатура неясна |
| «firm» → «company»: auth.signupLater, auth.signupLaterNoContact, auth.recoveryOwner, send.reasonReadOnly, links.error.company_read_only, linkPage.error.readOnly, account.readOnly.title, account.readOnly.team, account.error.company_read_only | the firm is read-only / owner of your firm / connect firms | the company is read-only / owner of your company / connect companies | рядом идёт «company» (onboarding, settings.accessHint); один термин |
| en.ts how.withPendingLabel | INCL. PENDING | INCL. AWAITING REVIEW | та же подпись в demo.withPending именно так |
