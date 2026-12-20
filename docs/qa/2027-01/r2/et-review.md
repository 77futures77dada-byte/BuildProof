# Estonian copy: what to read before the meetings

**For:** a native Estonian proofreader, and the owner who hires them.
**Status:** waits for the owner (proofreading by a native speaker).

> Для владельца: этот файл — задание для вычитки носителем эстонского. Код уже приведён к одному обращению «Teie» (ветка `claude/qa-fix-et-copy`). Осталось дать файл вычитчику и вернуть его правки в формате «ключ → новый текст» (раздел 5). Раздел 4 — вопросы, где нужно решение человека, а не только грамматика.

## 1. What the product is

BuildProof is a web app for small Estonian construction firms. Workers send photos and a stage percentage from their phones. The owner checks the reports. The client sees the checked progress.

The readers are:
- the **owner** (*omanik*) and the **foreman** (*brigadir*): in the app;
- the **worker** (*tööline*): only the worker link `/w`;
- the **client** (*tellija*): only the client link `/c`.

## 2. Rules already applied

1. **One form of address: «Teie».** Every sentence that speaks to the reader uses the polite plural: *vajutage, proovige, avage, küsige, teie töövõtja*. This holds on owner screens, the worker link and the client link. Before, the worker and client links used *sina* (*vajuta, ava, sinu töövõtja*), and some owner hints mixed both in one sentence.
2. **Buttons keep the short imperative**: *Saada*, *Kinnita*, *Salvesta*, *Proovi uuesti*. Most Estonian apps label buttons this way. Inside a sentence, a button name is quoted: „Saada uuesti“.
3. **Quotes**: Estonian „…“, English “…”. The Russian «…» is gone from ET and EN.
4. **Roles**: *omanik*, *brigadir*, *tööline*, *tellija*. The word *juht* is not used for a role.
5. **One state, one word.** The client page says *Kontrollitud* for checked progress, in both the percent line and the stage date. A report sent back to the worker is *Tagasi saadetud* everywhere.
6. **Percent**: «60%», with no space, as in the rest of the app.

The test `src/i18n/copyRules.test.ts` keeps rules 1, 3, 4 and 5 for `et.json`: the build fails if a «sina» form returns.

## 3. What to read, in this order

The full text is in two files:
- `src/i18n/locales/et.json`: the app, about 850 strings;
- `src/features/landing/copy/et.ts`: the landing page.

If time is short, read these screens first:

| # | Screen | Keys in `et.json` | Who reads it |
|---|---|---|---|
| 1 | Landing page | all of `landing/copy/et.ts` | a firm owner, first contact |
| 2 | Worker link | `workerLink.*`, `linkPage.*`, `send.*`, `report.*` | a worker on a phone, often in a hurry |
| 3 | Client link | `clientView.*` | the client (a private person) |
| 4 | Sign-in and access request | `auth.*`, `invite.*` | the owner |
| 5 | Reports to check | `review.*`, `status.*` | the owner |
| 6 | Links and stage visibility | `links.*` | the owner |
| 7 | Trial, tariff, read-only | `account.*`, `tariff.*` | the owner |

## 4. Questions that need a person's decision

| # | Question | Now |
|---|---|---|
| Q1 | Is the short imperative on buttons (*Saada*, *Kinnita*) right next to «Teie» in sentences, or should buttons also use the plural form (*Saatke*)? | short imperative |
| Q2 | Lower-case *teie* inside a sentence, or capital *Teie*? | lower-case |
| Q3 | *brigadir* or *töödejuhataja* for the foreman? | *brigadir* |
| Q4 | *firma* or *ettevõte* for the customer's company? The app uses both. | both |
| Q5 | «(levi puudus)» for a report sent later because there was no signal: is it clear? | «levi puudus» |
| Q6 | «Autor: {{name}}, Eesti» (the maker of the app) at the bottom of the sign-in and tariff pages: does it sound right? | «Autor: …» |
| Q7 | «Mida me ei garanteeri» (what we do not promise): *garanteeri* or *luba*? *lubama* also means «allow». | *garanteeri* |
| Q8 | Three labels were unclear to test readers: «Hind» (the tariff page; it shows the price and the trial), «Objekti mudel» (the 3D house on the overview), «Võta kõik tagasi ({{count}})» (undo all confirmations just made on the review page). Better words? | unchanged |

## 5. How to send changes back

One row per change, in a table or a spreadsheet:

| key or file:line | now | proposed | why (optional) |
|---|---|---|---|
| `workerLink.photoNeeded` | Lisage vähemalt üks foto | … | … |

Keep `{{name}}`, `{{count}}` and the other `{{…}}` parts as they are: the app puts values there. Keys that end in `_one` / `_other` are the singular and plural of one text.

## 6. Changed in this branch

| key | before | after |
|---|---|---|
| `auth.madeBy` | Teeb {{name}}, Eesti | Autor: {{name}}, Eesti |
| `auth.haveInviteCode` | Mul on kutse kood | Mul on kutsekood |
| `auth.skipUseCode` | Jäta vahele, login koodiga | Jäta vahele, login sisse koodiga |
| `invite.sent` | Kutse saadeti aadressile {{email}}. Kui minuti pärast pole, vaadaku rämpsposti. | Kutse saadeti aadressile {{email}}. Kui minuti pärast pole, vaadake rämpsposti. |
| `send.queuedToday` | Salvestatud telefoni, saatmata. Kui ühendus tekib, vajutage «Saada uuesti». | Salvestatud telefoni, saatmata. Kui ühendus tekib, vajutage „Saada uuesti“. |
| `send.unknownHintToday` | Kui ühendus tekib, vajutage «Kontrolli uuesti». | Kui ühendus tekib, vajutage „Kontrolli uuesti“. |
| `send.retryStopped` | Ise enam ei saadeta. Vajutage «Saada uuesti». | Ise enam ei saadeta. Vajutage „Saada uuesti“. |
| `send.staleResend` | Saada uue %-ga | Saada uue protsendiga |
| `send.reasonReadOnly` | Prooviaeg on läbi, firma on ainult lugemisrežiimis. Aruanne on telefonis. Kui juurdepääsu pikendatakse, vajutage «Saada uuesti». | Prooviaeg on läbi, firma on ainult lugemisrežiimis. Aruanne on telefonis. Kui juurdepääsu pikendatakse, vajutage „Saada uuesti“. |
| `report.offlineSaved` | Aruanne salvestatakse telefoni. Kui see ühenduse tekkides ise ei lähe, vajutage vaates «Täna» «Saada uuesti». | Aruanne salvestatakse telefoni. Kui see ühenduse tekkides ise ei lähe, vajutage vaates „Täna“ „Saada uuesti“. |
| `house.empty` | Lisa ehitusetapid, et näha objekti mudelit. | Lisage ehitusetapid, et näha objekti mudelit. |
| `house.hint` | Puuduta etappi või maja osa, et näha üksikasju. | Puudutage etappi või maja osa, et näha üksikasju. |
| `house.playInterrupt` | Peatamiseks puuduta ükskõik kus | Peatamiseks puudutage ükskõik kus |
| `links.client.hint` | Tellija näeb ainult kinnitatud edenemist nende etappide kohta, mille allpool avad. Aegunud linki pikendada ei saa: looge uus. | Tellija näeb ainult kinnitatud edenemist nende etappide kohta, mille allpool avate. Aegunud linki pikendada ei saa: looge uus. |
| `links.visibility.hint` | Alguses ei näe tellija ühtegi etappi. Märgi, mida näidata. Fotode jaoks on eraldi märge. | Alguses ei näe tellija ühtegi etappi. Märkige, mida näidata. Fotode jaoks on eraldi märge. |
| `links.error.unauthorized` | Seanss aegus. Logi uuesti sisse. | Seanss aegus. Logige uuesti sisse. |
| `links.error.invalid_display_name` | Sisesta nimi, kuni 80 märki. | Sisestage nimi, kuni 80 märki. |
| `links.error.link_not_found` | Linki ei leitud. Värskenda nimekirja. | Linki ei leitud. Värskendage nimekirja. |
| `links.error.invalid_visibility` | Salvestamine ei õnnestunud. Värskenda lehte. | Salvestamine ei õnnestunud. Värskendage lehte. |
| `links.error.stage_not_found` | Etappi ei leitud. Värskenda lehte. | Etappi ei leitud. Värskendage lehte. |
| `links.error.network` | Ühendus puudub. Proovi uuesti. | Ühendus puudub. Proovige uuesti. |
| `links.error.generic` | Midagi läks valesti. Proovi uuesti. | Midagi läks valesti. Proovige uuesti. |
| `links.error.export_rate_limit` | Liiga palju eksporte järjest. Proovi mõne minuti pärast uuesti. | Liiga palju eksporte järjest. Proovige mõne minuti pärast uuesti. |
| `links.error.invalid_upload_size` | Fail on liiga suur või tühi. Vali teine. | Fail on liiga suur või tühi. Valige teine. |
| `links.error.worker_link_upload_in_progress` | Eelmine saatmine on veel pooleli, palun oota. | Eelmine saatmine on veel pooleli, palun oodake. |
| `workerLink.photoNeeded` | Lisa vähemalt üks foto | Lisage vähemalt üks foto |
| `workerLink.tooLarge` | Fotod on liiga suured. Eemalda üks ja saada uuesti. | Fotod on liiga suured. Eemaldage üks ja saatke uuesti. |
| `workerLink.offlineSaved` | Aruanne salvestatakse telefoni. Kui võrk tuleb tagasi, ava see leht ja saadame. | Aruanne salvestatakse telefoni. Kui võrk tuleb tagasi, avage see leht ja saadame. |
| `workerLink.queuedHint` | Kuni see leht on avatud, proovime uuesti. Kui ei läinud, vajuta „Saada uuesti“. | Kuni see leht on avatud, proovime uuesti. Kui ei läinud, vajutage „Saada uuesti“. |
| `workerLink.status.rejected` | Tagasi lükatud | Tagasi saadetud |
| `workerLink.compressFailed` | Fotot ei õnnestunud avada. Pildista kaameraga uuesti. | Fotot ei õnnestunud avada. Pildistage kaameraga uuesti. |
| `workerLink.stopped` | Ise enam ei proovi. Vajuta „Saada uuesti“ või ava see leht, kui võrk on olemas. | Ise enam ei proovi. Vajutage „Saada uuesti“ või avage see leht, kui võrk on olemas. |
| `workerLink.otherObjectDrafts_one` | Telefonis on {{count}} aruanne teise objekti kohta. See läheb teele, kui avad selle objekti lingi. | Telefonis on {{count}} aruanne teise objekti kohta. See läheb teele, kui avate selle objekti lingi. |
| `workerLink.otherObjectDrafts_other` | Telefonis on {{count}} aruannet teise objekti kohta. Need lähevad teele, kui avad selle objekti lingi. | Telefonis on {{count}} aruannet teise objekti kohta. Need lähevad teele, kui avate selle objekti lingi. |
| `workerLink.expirySoon` | Link lakkab töötamast {{date}}. Küsi objekti omanikult aegsasti uus. | Link lakkab töötamast {{date}}. Küsige objekti omanikult aegsasti uus. |
| `linkPage.noLink.text` | Ava omaniku saadetud link tervikuna. | Avage omaniku saadetud link tervikuna. |
| `linkPage.error.invalidLink` | Link ei kehti enam, küsi omanikult uus | Link ei kehti enam. Küsige omanikult uus. |
| `linkPage.error.rateLimit` | Selle tunni jooksul on liiga palju aruandeid. Aruanne on telefonis, vajuta hiljem „Saada uuesti“. | Selle tunni jooksul on liiga palju aruandeid. Aruanne on telefonis; proovime 10 minuti pärast uuesti. |
| `linkPage.error.photo` | Foto ei sobinud. Pildista uuesti ja saada. | Foto ei sobinud. Pildistage uuesti ja saatke. |
| `linkPage.error.stageNotFound` | Seda etappi objektil enam pole. Vali teine etapp. | Seda etappi objektil enam pole. Valige teine etapp. |
| `linkPage.error.percent` | Protsenti ei võetud vastu. Vali see uuesti. | Protsenti ei võetud vastu. Valige see uuesti. |
| `linkPage.error.loadNetwork` | Ei laadinud. Kontrolli võrku. | Ei laadinud. Kontrollige võrku. |
| `linkPage.error.generic` | Ei õnnestunud. Proovi uuesti. | Ei õnnestunud. Proovige uuesti. |
| `linkPage.error.readOnly` | Prooviaeg on läbi, firma on ainult lugemisrežiimis. Aruanne on telefonis. Kui juurdepääsu pikendatakse, vajuta „Saada uuesti“. | Prooviaeg on läbi, firma on ainult lugemisrežiimis. Aruanne on telefonis. Kui juurdepääsu pikendatakse, vajutage „Saada uuesti“. |
| `linkPage.error.inProgress` | Eelmine saatmine on veel pooleli, palun oota. | Eelmine saatmine on veel pooleli, palun oodake. |
| `linkPage.dead.revoked` | Juht lülitas selle lingi välja. | Omanik lülitas selle lingi välja. |
| `linkPage.dead.not_found` | Sellist linki ei ole. Kontrolli, et kopeerisid selle tervikuna. | Sellist linki ei ole. Kontrollige, et kopeerisite selle tervikuna. |
| `linkPage.dead.hint` | Küsi oma juhilt uus link. | Küsige objekti omanikult uus link. |
| `linkPage.dead.hintPhotos` | Küsi oma juhilt uus link. Fotod on salvestatud ja lähevad teele, kui avad uue lingi. | Küsige objekti omanikult uus link. Fotod on salvestatud ja lähevad teele, kui avate uue lingi. |
| `clientView.empty` | Töövõtja pole veel ühtegi etappi avanud | Töövõtja pole veel ühtegi etappi avanud. |
| `clientView.emptyWho` | Milliseid etappe näidata, otsustab sinu töövõtja. | Milliseid etappe näidata, otsustab teie töövõtja. |
| `clientView.confirmedOn` | Kinnitatud · {{date}} | Kontrollitud · {{date}} |
| `clientView.confirmedPlain` | Kinnitatud | Kontrollitud |
| `clientView.photoUnavailable` | Osa fotosid pole ajutiselt saadaval. Värskenda lehte. | Osa fotosid pole ajutiselt saadaval. Värskendage lehte. |
| `clientView.askContractor` | Tööde käigu kohta küsi oma töövõtjalt. | Tööde käigu kohta küsige oma töövõtjalt. |
| `clientView.invalidLink` | Link ei kehti enam, küsi töövõtjalt uus | Link ei kehti enam. Küsige töövõtjalt uus. |
| `clientView.noLink.text` | Ava töövõtja saadetud link tervikuna. | Avage töövõtja saadetud link tervikuna. |
| `clientView.noLink.who` | Uue lingi annab sinu töövõtja. | Uue lingi annab teie töövõtja. |
| `account.error.active_project_limit` | Töös või pausil on juba 10 objekti. Lõpetage üks, et see tagasi võtta. | Töös või pausil on juba 10 objekti. Lõpetage üks, et see objekt töösse tagasi võtta. |

Landing page (`src/features/landing/copy/et.ts`):
- the demo «Katus» row: «(oli levita)» → «(levi puudus)»;
- the trust section title and `notTitle`: «ei luba» → «ei garanteeri»;
- the price list: «omanikku ja juhti» → «omanikku ja brigadiri»;
- the «Meelespea» step pictures: «60 %» → «60%».

English, for reference (not for the Estonian proofreader):

| key | before | after |
|---|---|---|
| `auth.emailNotConfirmed` | Your e-mail is not confirmed yet. Open the e-mail from BuildProof and confirm the address. | Your email is not confirmed yet. Open the email from BuildProof and confirm the address. |
| `auth.signupLater` | Right now we connect firms by invitation. Write to us: | Right now we connect companies by invitation. Write to us: |
| `auth.signupLaterNoContact` | Right now we connect firms by invitation. If you were invited, sign in. | Right now we connect companies by invitation. If you were invited, sign in. |
| `auth.recoveryOwner` | We reset passwords by hand: tell the owner of your firm. | We reset passwords by hand: tell the owner of your company. |
| `send.queuedToday` | Saved on this phone, not sent. When you have a connection, tap «Send again». | Saved on this phone, not sent. When you have a connection, tap “Send again”. |
| `send.unknownHintToday` | When you have a connection, tap «Check again». | When you have a connection, tap “Check again”. |
| `send.retryStopped` | No longer sending by itself. Tap «Send again». | No longer sending by itself. Tap “Send again”. |
| `send.reasonReadOnly` | The trial is over, the firm is read-only. The report is saved on the phone. Once access is extended, press “Send again”. | The trial is over, the company is read-only. The report is saved on the phone. Once access is extended, press “Send again”. |
| `report.offlineSaved` | The report will be saved on this phone. If it does not go by itself when you have a connection, tap «Send again» on «Today». | The report will be saved on this phone. If it does not go by itself when you have a connection, tap “Send again” on “Today”. |
| `links.worker.hint` | The worker opens the link on a phone and sends a report with photos. No e-mail or password needed. An expired link cannot be extended: create a new one. | The worker opens the link on a phone and sends a report with photos. No email or password needed. An expired link cannot be extended: create a new one. |
| `links.invite.hint` | Create a link and send it to the worker in any messenger. No e-mail needed. | Create a link and send it to the worker in any messenger. No email needed. |
| `links.error.company_read_only` | The trial is over, the firm is read-only. | The trial is over, the company is read-only. |
| `workerLink.status.rejected` | Rejected | Sent back |
| `linkPage.error.readOnly` | The trial is over, the firm is read-only. The report is saved on the phone. Once access is extended, press “Send again”. | The trial is over, the company is read-only. The report is saved on the phone. Once access is extended, press “Send again”. |
| `linkPage.dead.revoked` | Your manager turned this link off. | The site owner turned this link off. |
| `linkPage.dead.hint` | Ask your manager for a new link. | Ask the site owner for a new link. |
| `linkPage.dead.hintPhotos` | Ask your manager for a new link. Your photos are saved and will go out when you open the new one. | Ask the site owner for a new link. Your photos are saved and will go out when you open the new one. |
| `clientView.empty` | Your contractor has not opened any stages yet | Your contractor has not opened any stages yet. |
| `clientView.confirmedOn` | Confirmed · {{date}} | Verified · {{date}} |
| `clientView.confirmedPlain` | Confirmed | Verified |
| `account.readOnly.title` | The trial is over, the firm is read-only. | The trial is over, the company is read-only. |
| `account.readOnly.team` | Sites, photos and reports stay visible, but new reports and changes are not saved. Ask the firm owner. | Sites, photos and reports stay visible, but new reports and changes are not saved. Ask the company owner. |
| `account.error.company_read_only` | The trial is over, the firm is read-only. The change was not saved. | The trial is over, the company is read-only. The change was not saved. |

Landing page (`src/features/landing/copy/en.ts`): «INCL. PENDING» → «INCL. AWAITING REVIEW», «E-mail» → «Email» in three sign-up texts and the trust list, «owners and managers» → «owners and foremen», «KMKR» → «VAT no. (KMKR)», «60 %» → «60%».

## 7. Left for after `claude/qa-fix-landing-truth` is merged

That branch rewrites the same landing lines. To avoid a merge conflict, these wait for it:
- ET FAQ «Kus on minu fotod…»: «teie juhid» → «teie brigadirid»;
- EN FAQ: «your managers» → «your foremen»;
- EN sign-up and access-request form: «E-mail» → «Email»;
- EN trust list: «Not a replacement for ehituspäevik.» → «Not a replacement for the construction diary (ehituspäevik).».
