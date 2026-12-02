/**
 * Landing copy, Estonian.
 *
 * TODO native ET review: not translated on purpose (buildproof-decisions.md
 * §6 — Estonian copy is written by a native speaker, not machine-translated).
 * The displayed marker remains until review. Replace values key by key,
 * keeping the shape of `LandingCopy`.
 */

import { en } from './en'
import type { LandingCopy } from './ru'

export const et: LandingCopy = {
  ...en,
  meta: {
    // TODO native ET review
    fallbackNote: 'TODO native ET review',
  },
  // TODO native ET review: own translation of the «Памятка» block, not by a native speaker
  flow: {
    eyebrow: 'Meelespea',
    title: 'Objektifotost kontrollitud protsendini',
    object: 'Võru, Jüri 8',
    steps: [
      { title: 'Foto ja protsent telefonist', text: 'Töötaja avab oma lingi, teeb foto ja märgib etapi protsendi. Ilma parooli ja rakenduseta.', aria: 'Telefon: etapi „Katus“ foto, skaala 60 %, nupp „Saada“' },
      { title: 'Omanik kontrollib', text: 'Väike aruanne võetakse kohe vastu. Suur hüpe on viirutatud ja ootab teie kontrolli, pärast seda tempel „Kontrollitud“.', aria: 'Aruannete leht: „Katus“ 60 % templiga „Kontrollitud“, „Aknad“ 40 → 80 % viirutatud ja ootavad kontrolli' },
      { title: 'Tellija näeb ainult kontrollitut', text: 'Oma lingiga näeb ta kontrollitud protsenti ja fotosid etappidest, mille te talle avasite.', aria: 'Tellija leht: „Katus“ 60 % kontrollitud, „Aknad“ pole näidatud' },
    ],
    labels: { roof: 'Katus', windows: 'Aknad', send: 'Saada', photos: '5 fotot', reports: 'ARUANDED', checked: 'KONTROLLITUD ✓', pending: 'ootab kontrolli', confirm: 'Kinnita', client: 'TELLIJA LEHT', hidden: 'pole näidatud' },
    note: 'Demo-objekt: aadress, inimesed ja kuupäevad on välja mõeldud.',
  },
}
