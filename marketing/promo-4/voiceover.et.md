# Promo 4 «Päev» — asutaja pealelugemine, eesti keel

<!-- TODO native ET review: the script text comes from text.et.json, which still needs a native check. -->

Loe see ühte faili: `marketing/promo-4/founder-voice.et.wav`. Seejärel ehita uuesti:

```
node marketing/promo-4/build.mjs --only 4 --lang et --voice founder
```

## Kuidas salvestada

- Kasuta telefoni vaikses toas, kus on pehmeid pindu (mitte köögis ega trepikojas).
- Hoia telefoni suust 20 cm kaugusel, veidi küljel, et hingus mikrofoni ei puhuks.
- Salvesta WAV-failina, 48 kHz (mono või stereo). Kui telefon teeb ainult M4A-faili, teisenda see: `ffmpeg -i in.m4a -ar 48000 founder-voice.et.wav`.
- Loe kõik kuus rida ühe võttega, järjekorras.
- Jäta ridade vahele **vähemalt 1 sekund vaikust** (`‖` allpool). Ehitus lõikab faili nendest pausidest ja ootab täpselt kuut fraasi.
- Ära tee rea sees üle 0,4 s pausi. Lühike hingetõmme kohas `/` on lubatud.
- Räägi rahulikult, nagu kolleegile. Ära kiirusta: igal real on ruumi (vt „Ruum“).
- Ehitus eemaldab mürina ja müra, ühtlustab ja normaliseerib helitugevuse. Ära lisa ise efekte.

## Tekst

„Algab“ on hetk filmis, kus rida algab. „Ruum“ on aeg järgmise rea kohani. Pikem rida lükkab järgmised read hilisemaks ja film pikeneb, kuni 60 sekundini.

| # | Algab | Ruum | Rida | Pilt |
|---|---|---|---|---|
| 1 | 00:00.6 | 6,5 s | Ehitusfirma omaniku hommik Eestis. / Avan ühe ekraani. ‖ | Omaniku objektide nimekiri, „Vajab tähelepanu“ |
| 2 | 00:07.5 | 3,6 s | Tartu. / Kõik korras. ‖ | Tartu objekt, tänane aruanne |
| 3 | 00:11.5 | 6,7 s | Elva. / Torud pole kohale jõudnud. / Helistan kohe tarnijale. ‖ | Elva: kiire probleem torudega |
| 4 | 00:18.6 | 6,8 s | Võru. / Kinnitan etapi kuupäevaga foto järgi. ‖ | Ülevaatamist ootavad aruanded → kinnitatud |
| 5 | 00:25.8 | 8,3 s | Töölised saadavad fotod lingi kaudu. / Tellijad näevad ainult seda, mille olen kinnitanud. ‖ | Tööliste lingid, siis tööline ja tellija kõrvuti |
| 6 | 00:34.5 | kuni 22 s | Kolmkümmend päeva tasuta, kaarti pole vaja. / Edasi kakskümmend üheksa eurot objekti kohta kuus. / Mitte kunagi üle üheksakümne üheksa euro, pluss käibemaks. | Lõpukaart: 30 päeva tasuta, build-proof-three.vercel.app |

Aadress ja „30 päeva tasuta“ jäävad ekraanile umbes 3 s pärast viimast sõna, siis seisab viimane kaader veel 1 s.

## Subtiitrid

Põletatud subtiitrid ja `out/4-day-et.srt` järgivad kirjalikke ridu failis `text.et.json` (`v4.lines[].text`) ja ajastuvad fraaside järgi, mille ehitus leiab. Kui muudad lugedes mõnda sõna, muuda see ka sinna.
