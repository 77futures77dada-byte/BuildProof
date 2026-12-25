/**
 * Terms, privacy notice, data processing agreement and contact page, in
 * Estonian and English (QA 2027-01 R1-2).
 *
 * DRAFTS for the lawyer: written from what the product actually stores and
 * who processes it (Supabase, Vercel), under Estonian law and the GDPR. Until
 * LEGAL_REVIEWED in src/config/legal.ts is true, every page says «ülevaatamisel
 * / under legal review».
 *
 * `{key}` inserts a value of LEGAL (src/config/legal.ts). A value that is still
 * missing is shown marked as missing, never as its [placeholder]; a production
 * build fails until all are filled (scripts/check-placeholders.mjs).
 */
import type { LegalKey } from '../../config/legal'
import type { LegalDocId } from './paths'

export type { LegalDocId } from './paths'
export { LEGAL_ALIASES, LEGAL_DOC_IDS, LEGAL_PATHS } from './paths'
export type LegalLang = 'et' | 'en'

export interface LegalSection {
  h: string
  /** Paragraphs; `{key}` is a LEGAL value. */
  p?: string[]
  /** Bulleted list after the paragraphs. */
  ul?: string[]
}

export interface LegalDoc {
  title: string
  /** Link text in footers. */
  short: string
  lead: string
  sections: LegalSection[]
}

export interface LegalUi {
  review: string
  missing: string
  missingNote: string
  version: string
  otherDocs: string
  home: string
  ruNote: string
  /** Label of each LEGAL value, shown in place of a missing one. */
  labels: Record<LegalKey, string>
}

export const LEGAL_UI: Record<LegalLang, LegalUi> = {
  et: {
    review: 'Eelnõu, ülevaatamisel juristi juures. Siduv versioon avaldatakse siin.',
    missing: 'lisamata',
    missingNote: 'Osa ettevõtte andmeid on veel lisamata.',
    version: 'Versioon: eelnõu, 20.12.2026',
    otherDocs: 'Dokumendid',
    home: 'Avalehele',
    ruNote: '',
    labels: {
      founderName: 'kontaktisik',
      phone: 'telefon',
      email: 'e-post',
      companyName: 'ettevõtte nimi',
      registryCode: 'registrikood',
      address: 'aadress',
      vatNumber: 'KMKR',
      hosting: 'andmete asukoht',
      emailProvider: 'e-kirjade saatja',
      analytics: 'analüütika',
      dpaTimeline: 'tähtaeg',
      deleteAfterDays: 'päevade arv',
    },
  },
  en: {
    review: 'Draft, under legal review. The binding version will be published here.',
    missing: 'to be added',
    missingNote: 'Some company details are still to be added.',
    version: 'Version: draft, 20 December 2026',
    otherDocs: 'Documents',
    home: 'Home',
    ruNote: 'Документы доступны на эстонском и английском языках.',
    labels: {
      founderName: 'contact person',
      phone: 'phone',
      email: 'e-mail',
      companyName: 'company name',
      registryCode: 'registry code',
      address: 'address',
      vatNumber: 'VAT number',
      hosting: 'data location',
      emailProvider: 'e-mail sender',
      analytics: 'analytics',
      dpaTimeline: 'date',
      deleteAfterDays: 'number of days',
    },
  },
}

const ET: Record<LegalDocId, LegalDoc> = {
  terms: {
    title: 'Kasutustingimused',
    short: 'Tingimused',
    lead: 'Need tingimused kehtivad BuildProofi kasutamisel ettevõtte kontoga. Teenus on mõeldud ettevõtetele, mitte tarbijatele.',
    sections: [
      {
        h: '1. Pooled',
        p: [
          'Teenust osutab {founderName} ({companyName}<?, registrikood {registryCode}?>, aadress {address}), edaspidi „meie“. Klient on ettevõte, kellele oleme avanud konto ja kes kasutab teenust oma ehitusobjektide jaoks.',
        ],
      },
      {
        h: '2. Teenus',
        p: [
          'BuildProof on veebirakendus ehitusobjektide käigu jälgimiseks: objektid, etapid, fotod, aruanded, ülesanded ja probleemid. Klient saab luua töölistele isiklikke linke aruannete saatmiseks ja tellijale lingi objekti käigu vaatamiseks. Rakendus töötab brauseris.',
        ],
      },
      {
        h: '3. Konto ja lingid',
        ul: [
          'Pilootperioodil avame kontod käsitsi pärast ligipääsutaotlust.',
          'Klient vastutab, et kasutajate andmed on õiged ja et isiklikud lingid saavad ainult need inimesed, kellele need on mõeldud.',
          'Omanik saab iga lingi igal ajal tühistada. Lingid aeguvad hiljemalt 90 päeva pärast loomist.',
          'Hoidke parool ja lingid saladuses. Kui link või parool on sattunud võõrastesse kätesse, tühistage link või kirjutage meile {email}.',
        ],
      },
      {
        h: '4. Prooviperiood ja tasu',
        ul: [
          'Esimesed 30 päeva on tasuta. Prooviperiood lõpeb 30. päeval kell 23.59 Eesti aja järgi.',
          'Seejärel on tasu 29 € objekti kohta kuus, kokku kuni 99 € kuus, millele lisandub käibemaks.',
          'Arve saadame kord kuus e-postiga. Tasumine pangaülekandega arvel märgitud tähtajaks.',
          'Objekti tasu arvestatakse kalendripäevade kaupa. Pausil või lõpetatud objekti päevi ei arvestata.',
        ],
      },
      {
        h: '5. Ainult lugemiseks',
        p: [
          'Kui prooviperiood on läbi ja jätkamises pole kokku lepitud või arve on tasumata, jäävad objektid ainult lugemiseks: andmeid ei kustutata, kuid uusi aruandeid, kinnitusi ja linke ei saa teha. Muutmine taastub pärast kokkulepet või tasumist.',
        ],
      },
      {
        h: '6. Kliendi andmed',
        p: [
          'Kliendi sisestatud andmed ja fotod kuuluvad kliendile. Me töötleme neid ainult teenuse osutamiseks, kliendi juhiste järgi. Isikuandmete töötlemist reguleerib Andmetöötluse leping, mis on nende tingimuste osa.',
        ],
      },
      {
        h: '7. Lubatud kasutus',
        ul: [
          'Ärge laadige üles ebaseaduslikku sisu ega sisu, mis ei ole seotud ehitustöödega.',
          'Pildistage tööd, mitte inimesi. Kui fotol on inimene või sõiduki number, peab kliendil olema selleks õiguslik alus.',
          'Ärge püüdke pääseda teiste ettevõtete andmetele ega koormata teenust automaatpäringutega.',
        ],
      },
      {
        h: '8. Kättesaadavus',
        p: [
          'Teeme mõistlikke jõupingutusi, et teenus töötaks katkestusteta. Plaanitud hooldustöödest teatame ette. Andmete varukoopiad teeb taristupakkuja. Katkestusteta tööd me ei garanteeri.',
        ],
      },
      {
        h: '9. Vastutus',
        p: [
          'Vastutame tahtluse ja raske hooletuse eest täies ulatuses. Muul juhul on meie vastutus piiratud summaga, mille klient on meile maksnud kahjule eelnenud 12 kuu jooksul, ja me ei vastuta saamata jäänud tulu ega kaudse kahju eest.',
        ],
      },
      {
        h: '10. Lõpetamine',
        p: [
          'Klient võib kasutamise lõpetada igal ajal, kirjutades {email}. Soovi korral anname enne kustutamist üle objektide fotod ja aruanded. Pärast lepingu lõppu kustutame kliendi andmed {deleteAfterDays} päeva jooksul. Arveid säilitame raamatupidamise seaduse järgi 7 aastat.',
        ],
      },
      {
        h: '11. Muudatused',
        p: ['Olulistest muudatustest teatame e-postiga vähemalt 30 päeva ette. Kui klient muudatusega ei nõustu, võib ta lepingu enne muudatuse jõustumist lõpetada.'],
      },
      {
        h: '12. Kohaldatav õigus',
        p: ['Tingimustele kohaldatakse Eesti õigust. Vaidlused lahendame läbirääkimistega; kokkuleppe puudumisel lahendab vaidluse Harju Maakohus.'],
      },
    ],
  },
  privacy: {
    title: 'Privaatsus ja andmekaitse',
    short: 'Privaatsus',
    lead: 'Siin on kirjas, milliseid isikuandmeid BuildProof töötleb, miks, kus neid hoitakse ja kui kaua, ning millised on teie õigused.',
    sections: [
      {
        h: '1. Kes andmeid töötleb',
        p: [
          '{founderName} ({companyName}<?, registrikood {registryCode}?>), aadress {address}, e-post {email}.',
          'Konto, arvelduse ja ligipääsutaotluste andmete puhul oleme vastutav töötleja. Andmete puhul, mida ehitusettevõte sisestab oma objektide kohta (töölised, fotod, tellijad), on vastutav töötleja see ettevõte ja meie oleme volitatud töötleja (vt Andmetöötluse leping).',
        ],
      },
      {
        h: '2. Milliseid andmeid',
        ul: [
          'Konto: nimi, e-post, roll, ettevõte, keele valik.',
          'Ettevõte: nimi ja arvelduse andmed.',
          'Objektid: nimi, aadress, etapid, ülesanded, probleemid ja nende ajalugu.',
          'Isiklikud lingid: töölise või tellija nimi lingi nimes, loomise, aegumise ja viimase kasutuse aeg.',
          'Aruanded: foto, etapp, protsent, märkus, saatmise aeg ja foto tegemise aeg, kui telefon selle annab.',
          'Tehnilised andmed: IP-aadress ja päringute logid taristupakkujate juures.',
          'Asukohta me ei küsi. Foto kodeeritakse enne üleslaadimist uuesti ja selle asukohaandmed (EXIF) jäetakse ära.',
        ],
      },
      {
        h: '3. Eesmärgid ja õiguslik alus',
        ul: [
          'Teenuse osutamine: leping (IKÜM art 6 lg 1 p b).',
          'Ligipääsutaotlusele vastamine: lepingueelsed toimingud (art 6 lg 1 p b).',
          'Arveldus ja raamatupidamine: seadusest tulenev kohustus (art 6 lg 1 p c).',
          'Turvalisus ja vigade leidmine: õigustatud huvi (art 6 lg 1 p f).',
          'Reklaamikirju me ei saada. Analüütika: {analytics}.',
        ],
      },
      {
        h: '4. Kus andmeid hoitakse ja kes neid töötleb',
        ul: [
          'Supabase (andmebaas, sisselogimine, fotode hoidla): {hosting}.',
          'Vercel Inc. (veebilehe ja serveri funktsioonide majutus).',
          'E-kirjad: {emailProvider}.',
        ],
        p: [
          'Kui andmeid töödeldakse väljaspool Euroopa Majanduspiirkonda, toimub see Euroopa Komisjoni tüüptingimuste või EL–USA andmekaitseraamistiku alusel.',
        ],
      },
      {
        h: '5. Kui kaua andmeid hoitakse',
        ul: [
          'Konto ja objektide andmed: lepingu kehtivuse ajal; pärast lõppu kustutame need {deleteAfterDays} päeva jooksul.',
          'Isiklikud lingid kehtivad kuni 90 päeva; omanik saab need varem tühistada.',
          'Ligipääsutaotlused: kuni 12 kuud, kui lepingut ei sõlmita.',
          'Arved: 7 aastat (raamatupidamise seadus).',
        ],
      },
      {
        h: '6. Brauseris hoitav',
        p: [
          'Küpsiseid me ei kasuta. Brauseri mälus hoitakse sisselogimise seanssi, keele ja teema valikut, saatmata aruandeid ja vormide mustandeid. Need on teenuse toimimiseks vajalikud. Jälgimist ega reklaami pole.',
        ],
      },
      {
        h: '7. Teie õigused',
        p: [
          'Teil on õigus tutvuda oma andmetega, neid parandada, lasta need kustutada, piirata nende töötlemist, saada need üle ja esitada vastuväide. Kirjutage {email}; vastame 30 päeva jooksul.',
          'Kui teie andmed on sisestanud ehitusettevõte (näiteks olete tööline või tellija), pöörduge esmalt tema poole; meie aitame teda.',
          'Kaebuse võite esitada Andmekaitse Inspektsioonile (www.aki.ee).',
        ],
      },
      {
        h: '8. Muudatused',
        p: ['Olulistest muudatustest teatame kontoga kasutajatele e-postiga.'],
      },
    ],
  },
  dpa: {
    title: 'Andmetöötluse leping',
    short: 'Andmetöötlus',
    lead: 'See leping on kasutustingimuste osa ja kehtib, kui klient (vastutav töötleja) kasutab BuildProofi (volitatud töötleja) isikuandmete töötlemiseks. Leping vastab IKÜM artiklile 28.',
    sections: [
      {
        h: '1. Ese ja kestus',
        p: ['Volitatud töötleja töötleb isikuandmeid ainult teenuse osutamiseks, lepingu kehtivuse ajal ja kuni andmete kustutamise või tagastamiseni.'],
      },
      {
        h: '2. Töötlemise olemus',
        p: ['Andmete hoidmine, kuvamine ja edastamine kliendi määratud kasutajatele ning isiklike linkide saajatele.'],
      },
      {
        h: '3. Andmesubjektid ja andmed',
        ul: [
          'Andmesubjektid: kliendi töötajad ja alltöövõtjad (töölised, brigadirid), kliendi tellijad, fotodele juhuslikult jäänud inimesed.',
          'Andmed: nimed, e-post, fotod, aruanded, ajad ja tehnilised logid.',
          'Eriliiki isikuandmeid ei töödelda; klient neid teenusesse ei sisesta.',
        ],
      },
      {
        h: '4. Volitatud töötleja kohustused',
        ul: [
          'Töötleb andmeid ainult kliendi dokumenteeritud juhiste järgi: need tingimused ja kliendi tehtud seaded rakenduses.',
          'Tagab, et andmetele ligipääsu omavad inimesed on kohustatud hoidma konfidentsiaalsust.',
          'Rakendab turvameetmeid: krüpteeritud ühendus (HTTPS), ligipääs on piiratud ettevõtte ja rolli kaupa, isiklike linkide võtmeid hoitakse räsina ja lingid aeguvad, varukoopiad teeb taristupakkuja.',
          'Aitab klienti andmesubjekti taotlustele vastamisel.',
          'Teavitab klienti isikuandmetega seotud rikkumisest põhjendamatu viivituseta, hiljemalt 48 tunni jooksul pärast teadasaamist.',
          'Lepingu lõppedes kustutab või tagastab andmed {deleteAfterDays} päeva jooksul, kui seadus ei nõua säilitamist.',
          'Annab kliendile teavet, mis on vajalik kohustuste täitmise tõendamiseks.',
        ],
      },
      {
        h: '5. Alamtöötlejad',
        ul: [
          'Supabase (andmebaas, sisselogimine, fotode hoidla): {hosting}.',
          'Vercel Inc. (veebilehe ja serveri funktsioonide majutus).',
          'E-kirjad: {emailProvider}.',
        ],
        p: [
          'Klient annab üldise loa nende kasutamiseks. Uuest alamtöötlejast teatame e-postiga vähemalt 30 päeva ette; klient võib esitada vastuväite ja lepingu lõpetada.',
          'Andmete edastamine väljapoole Euroopa Majanduspiirkonda toimub Euroopa Komisjoni tüüptingimuste või EL–USA andmekaitseraamistiku alusel.',
        ],
      },
      {
        h: '6. Allkirjastamine',
        p: ['Allkirjastatud lepingu (digiallkiri) saadame soovi korral. Kirjutage {email}.'],
      },
    ],
  },
  contact: {
    title: 'Kontakt',
    short: 'Kontakt',
    lead: 'Küsimused, ligipääs, arved ja andmekaitse: vastame ühe tööpäeva jooksul.',
    sections: [
      {
        h: 'Ettevõte',
        ul: ['{companyName}', '<?Registrikood {registryCode}?>', '<?KMKR {vatNumber}?>', 'Aadress: {address}'],
      },
      {
        h: 'Kontaktid',
        ul: ['Kontaktisik: {founderName}', 'Telefon: {phone}', 'E-post: {email}'],
      },
      {
        h: 'Andmekaitse',
        p: ['Andmete ja õiguste küsimused: {email}. Kaebuse võite esitada Andmekaitse Inspektsioonile (www.aki.ee).'],
      },
    ],
  },
}

const EN: Record<LegalDocId, LegalDoc> = {
  terms: {
    title: 'Terms of use',
    short: 'Terms',
    lead: 'These terms apply when BuildProof is used with a company account. The service is for businesses, not consumers.',
    sections: [
      {
        h: '1. Parties',
        p: [
          'The service is provided by {founderName} ({companyName}<?, registry code {registryCode}?>, address {address}), “we”. The customer is the company we have opened an account for and that uses the service for its construction sites.',
        ],
      },
      {
        h: '2. The service',
        p: [
          'BuildProof is a web app for following construction progress: sites, stages, photos, reports, tasks and problems. The customer can create personal links for workers to send reports and a link for the client to view progress. The app runs in the browser.',
        ],
      },
      {
        h: '3. Account and links',
        ul: [
          'During the pilot we open accounts by hand after an access request.',
          'The customer makes sure user details are correct and that personal links reach only the people they are meant for.',
          'The owner can revoke any link at any time. Links expire at most 90 days after they are created.',
          'Keep passwords and links secret. If a link or password has reached the wrong person, revoke the link or write to {email}.',
        ],
      },
      {
        h: '4. Trial and fees',
        ul: [
          'The first 30 days are free. The trial ends on day 30 at 23:59 Estonian time.',
          'After that the fee is €29 per site per month, at most €99 per month in total, plus VAT.',
          'We send an invoice by e-mail once a month. Payment by bank transfer by the due date on the invoice.',
          'A site is charged by calendar day. Days when a site is paused or finished are not charged.',
        ],
      },
      {
        h: '5. Read-only',
        p: [
          'When the trial has ended and continuation is not agreed, or an invoice is unpaid, sites become read-only: no data is deleted, but no new reports, confirmations or links can be made. Editing returns after agreement or payment.',
        ],
      },
      {
        h: '6. Customer data',
        p: [
          'Data and photos entered by the customer belong to the customer. We process them only to provide the service, on the customer’s instructions. Processing of personal data is governed by the Data processing agreement, which is part of these terms.',
        ],
      },
      {
        h: '7. Acceptable use',
        ul: [
          'Do not upload unlawful content or content unrelated to construction work.',
          'Photograph the work, not people. If a photo shows a person or a licence plate, the customer needs a legal basis for it.',
          'Do not try to reach other companies’ data or load the service with automated requests.',
        ],
      },
      {
        h: '8. Availability',
        p: [
          'We make reasonable efforts to keep the service running. Planned maintenance is announced in advance. Backups are made by the infrastructure provider. We do not guarantee uninterrupted operation.',
        ],
      },
      {
        h: '9. Liability',
        p: [
          'We are fully liable for intent and gross negligence. Otherwise our liability is limited to the amount the customer paid us in the 12 months before the damage, and we are not liable for lost profit or indirect damage.',
        ],
      },
      {
        h: '10. Ending',
        p: [
          'The customer can stop at any time by writing to {email}. On request we hand over the sites’ photos and reports before deletion. After the contract ends we delete the customer’s data within {deleteAfterDays} days. Invoices are kept for 7 years under the Accounting Act.',
        ],
      },
      {
        h: '11. Changes',
        p: ['We announce material changes by e-mail at least 30 days in advance. A customer who does not accept a change can end the contract before it takes effect.'],
      },
      {
        h: '12. Governing law',
        p: ['Estonian law applies. Disputes are settled by negotiation; failing agreement, by Harju County Court.'],
      },
    ],
  },
  privacy: {
    title: 'Privacy and data protection',
    short: 'Privacy',
    lead: 'What personal data BuildProof processes, why, where it is kept and for how long, and what your rights are.',
    sections: [
      {
        h: '1. Who processes the data',
        p: [
          '{founderName} ({companyName}<?, registry code {registryCode}?>), address {address}, e-mail {email}.',
          'For account, billing and access-request data we are the controller. For data a construction company enters about its sites (workers, photos, clients) that company is the controller and we are its processor (see the Data processing agreement).',
        ],
      },
      {
        h: '2. What data',
        ul: [
          'Account: name, e-mail, role, company, language choice.',
          'Company: name and billing details.',
          'Sites: name, address, stages, tasks, problems and their history.',
          'Personal links: the worker’s or client’s name in the link name, when it was created, expires and was last used.',
          'Reports: photo, stage, percentage, note, time sent and the time the photo was taken if the phone provides it.',
          'Technical data: IP address and request logs at the infrastructure providers.',
          'We do not ask for location. Photos are re-encoded before upload and their location data (EXIF) is left out.',
        ],
      },
      {
        h: '3. Purposes and legal basis',
        ul: [
          'Providing the service: contract (GDPR Art. 6(1)(b)).',
          'Answering an access request: steps before a contract (Art. 6(1)(b)).',
          'Billing and accounting: legal obligation (Art. 6(1)(c)).',
          'Security and finding errors: legitimate interest (Art. 6(1)(f)).',
          'We send no marketing e-mail. Analytics: {analytics}.',
        ],
      },
      {
        h: '4. Where data is kept and who processes it',
        ul: [
          'Supabase (database, sign-in, photo storage): {hosting}.',
          'Vercel Inc. (hosting of the website and server functions).',
          'E-mail: {emailProvider}.',
        ],
        p: [
          'Where data is processed outside the European Economic Area, this is done under the European Commission’s standard contractual clauses or the EU–US Data Privacy Framework.',
        ],
      },
      {
        h: '5. How long data is kept',
        ul: [
          'Account and site data: while the contract is in force; after it ends we delete it within {deleteAfterDays} days.',
          'Personal links are valid for up to 90 days; the owner can revoke them earlier.',
          'Access requests: up to 12 months if no contract follows.',
          'Invoices: 7 years (Accounting Act).',
        ],
      },
      {
        h: '6. Kept in the browser',
        p: [
          'We use no cookies. The browser’s storage keeps the sign-in session, the language and theme choice, unsent reports and form drafts. They are needed for the service to work. There is no tracking and no advertising.',
        ],
      },
      {
        h: '7. Your rights',
        p: [
          'You have the right to access, correct and erase your data, to restrict its processing, to receive it, and to object. Write to {email}; we answer within 30 days.',
          'If your data was entered by a construction company (for example you are a worker or a client), contact that company first; we will help it.',
          'You can complain to the Estonian Data Protection Inspectorate (www.aki.ee).',
        ],
      },
      {
        h: '8. Changes',
        p: ['We announce material changes to account holders by e-mail.'],
      },
    ],
  },
  dpa: {
    title: 'Data processing agreement',
    short: 'Data processing',
    lead: 'This agreement is part of the terms of use and applies when the customer (controller) uses BuildProof (processor) to process personal data. It follows Article 28 of the GDPR.',
    sections: [
      {
        h: '1. Subject and duration',
        p: ['The processor processes personal data only to provide the service, while the contract is in force and until the data is deleted or returned.'],
      },
      {
        h: '2. Nature of processing',
        p: ['Storing, displaying and passing data to the users the customer chooses and to the holders of personal links.'],
      },
      {
        h: '3. Data subjects and data',
        ul: [
          'Data subjects: the customer’s employees and subcontractors (workers, foremen), the customer’s clients, people who happen to be in photos.',
          'Data: names, e-mail, photos, reports, times and technical logs.',
          'No special categories of personal data are processed; the customer does not enter them.',
        ],
      },
      {
        h: '4. Processor’s obligations',
        ul: [
          'Processes data only on the customer’s documented instructions: these terms and the settings the customer makes in the app.',
          'Ensures that people with access to the data are bound by confidentiality.',
          'Applies security measures: encrypted connection (HTTPS), access limited by company and role, personal-link keys stored as hashes and links that expire, backups by the infrastructure provider.',
          'Helps the customer answer data-subject requests.',
          'Notifies the customer of a personal data breach without undue delay, at the latest within 48 hours of becoming aware of it.',
          'When the contract ends, deletes or returns the data within {deleteAfterDays} days unless the law requires keeping it.',
          'Gives the customer the information needed to show that these obligations are met.',
        ],
      },
      {
        h: '5. Sub-processors',
        ul: [
          'Supabase (database, sign-in, photo storage): {hosting}.',
          'Vercel Inc. (hosting of the website and server functions).',
          'E-mail: {emailProvider}.',
        ],
        p: [
          'The customer gives general permission to use them. We announce a new sub-processor by e-mail at least 30 days in advance; the customer can object and end the contract.',
          'Transfers outside the European Economic Area are made under the European Commission’s standard contractual clauses or the EU–US Data Privacy Framework.',
        ],
      },
      {
        h: '6. Signing',
        p: ['We send a signed agreement (digital signature) on request. Write to {email}.'],
      },
    ],
  },
  contact: {
    title: 'Contact',
    short: 'Contact',
    lead: 'Questions, access, invoices and data protection: we answer within one working day.',
    sections: [
      {
        h: 'Company',
        ul: ['{companyName}', '<?Registry code {registryCode}?>', '<?VAT number {vatNumber}?>', 'Address: {address}'],
      },
      {
        h: 'Contacts',
        ul: ['Contact person: {founderName}', 'Phone: {phone}', 'E-mail: {email}'],
      },
      {
        h: 'Data protection',
        p: ['Questions about data and rights: {email}. You can complain to the Estonian Data Protection Inspectorate (www.aki.ee).'],
      },
    ],
  },
}

export const LEGAL_DOCS: Record<LegalLang, Record<LegalDocId, LegalDoc>> = { et: ET, en: EN }

/** Splits a text into plain parts and `{key}` references. */
/**
 * Optional fragments «<?… {key} …?>» are kept only when every LEGAL value
 * inside is not `null` (does not apply, e.g. no registry code before the OÜ
 * exists); otherwise the whole fragment disappears. Placeholders still count
 * as present, so they show as «lisamata».
 */
export function resolveOptional(text: string, isAbsent: (key: LegalKey) => boolean): string {
  return text.replace(/<\?([\s\S]*?)\?>/g, (_, inner: string) =>
    [...inner.matchAll(/\{(\w+)\}/g)].some((m) => isAbsent(m[1] as LegalKey)) ? '' : inner)
}

export function splitValues(text: string): (string | { key: LegalKey })[] {
  const out: (string | { key: LegalKey })[] = []
  let last = 0
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push({ key: m[1] as LegalKey })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
