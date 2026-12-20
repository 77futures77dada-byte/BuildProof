// Link previews (og:*, twitter:*, description) and <html lang> per public page.
//
// The app is a client-only SPA: WhatsApp, Messenger, Slack and search engines read
// the HTML as served and never run JS. index.html carries the Estonian card (`et`
// below, kept equal by tests/e2e/qa-2027-01/r2-meta-locale.test.mjs); at build time
// vite.config.ts writes a copy of the built index.html for every other page into
// dist/meta/<name>.html with its own <head> block, and vercel.json rewrites the page's
// path to that copy. The app inside is the same; only the preview and `lang` differ.
// The site address is the Vercel one until the owner's domain exists.
// QA 2027-01 R1-8: every link used to show a Russian preview with lang="ru".

export const SITE = 'https://build-proof-three.vercel.app'

/** Pages with their own preview. `path` is what vercel.json rewrites to `/meta/<name>.html`. */
export const META_PAGES = {
  et: {
    path: '/',
    lang: 'et',
    ogLocale: 'et_EE',
    title: 'BuildProof — ehitusobjekti käik fotode ja aruannetega',
    description: 'Töölised saadavad isikliku lingi kaudu foto ja etapi protsendi. Te näete, mis on vastu võetud ja mis ootab kontrolli — ilma brigadirile helistamata.',
    image: '/og-image.png',
    imageAlt: 'BuildProof — ehitusobjekti käik fotode ja aruannetega',
  },
  en: {
    path: '/en',
    lang: 'en',
    ogLocale: 'en_GB',
    title: 'BuildProof — site progress from photos and reports',
    description: 'Workers send a photo and the stage percentage through a personal link. You see what is accepted and what waits for review — without calling the foreman.',
    image: '/og-image-en.png',
    imageAlt: 'BuildProof — construction progress from photos and reports',
  },
  ru: {
    path: '/ru',
    lang: 'ru',
    ogLocale: 'ru_RU',
    title: 'BuildProof — ход стройки по фото и отчётам',
    description: 'Рабочие присылают фото и процент этапа по личной ссылке. Вы видите, что принято и что ждёт проверки, — без звонков бригадиру.',
    image: '/og-image-ru.png',
    imageAlt: 'BuildProof — ход стройки по фото и отчётам',
  },
  w: {
    path: '/w',
    lang: 'et',
    ogLocale: 'et_EE',
    title: 'BuildProof — aruande saatmine',
    description: 'Isiklik link: tehke foto, valige etapp ja märkige, kui palju on tehtud. Ilma paroolita.',
    image: '/og-image.png',
    imageAlt: 'BuildProof — ehitusobjekti käik fotode ja aruannetega',
    robots: 'noindex,nofollow',
  },
  c: {
    path: '/c',
    lang: 'et',
    ogLocale: 'et_EE',
    title: 'BuildProof — objekti käik',
    description: 'Tellija leht: kontrollitud etapid ja fotod teie objektilt.',
    image: '/og-image.png',
    imageAlt: 'BuildProof — ehitusobjekti käik fotode ja aruannetega',
    robots: 'noindex,nofollow',
  },
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Landing pages in other languages, for <link rel="alternate" hreflang>. Link pages have none. */
const ALTERNATES = ['et', 'en', 'ru']

/** The <head> block between <!-- meta:start --> and <!-- meta:end --> for one page. */
export function metaBlock(p) {
  const url = SITE + p.path
  const image = SITE + p.image
  const alternates = p.robots
    ? []
    : [
        ...ALTERNATES.map((k) => `    <link rel="alternate" hreflang="${k}" href="${SITE + META_PAGES[k].path}" />`),
        `    <link rel="alternate" hreflang="x-default" href="${SITE}/" />`,
      ]
  return [
    '<!-- meta:start -->',
    `    <meta name="description" content="${esc(p.description)}" />`,
    ...(p.robots ? [`    <meta name="robots" content="${esc(p.robots)}" />`] : []),
    ...alternates,
    '    <meta property="og:site_name" content="BuildProof" />',
    `    <meta property="og:locale" content="${p.ogLocale}" />`,
    `    <meta property="og:title" content="${esc(p.title)}" />`,
    `    <meta property="og:description" content="${esc(p.description)}" />`,
    '    <meta property="og:type" content="website" />',
    `    <meta property="og:url" content="${url}" />`,
    `    <meta property="og:image" content="${image}" />`,
    '    <meta property="og:image:width" content="1200" />',
    '    <meta property="og:image:height" content="630" />',
    '    <meta property="og:image:type" content="image/png" />',
    `    <meta property="og:image:alt" content="${esc(p.imageAlt)}" />`,
    '    <meta name="twitter:card" content="summary_large_image" />',
    `    <meta name="twitter:title" content="${esc(p.title)}" />`,
    `    <meta name="twitter:description" content="${esc(p.description)}" />`,
    `    <meta name="twitter:image" content="${image}" />`,
    `    <title>${esc(p.title)}</title>`,
    '    <!-- meta:end -->',
  ].join('\n')
}

/** index.html with the page's lang and <head> block. Throws when the markers are missing. */
export function pageHtml(indexHtml, p) {
  if (!/<!-- meta:start -->[\s\S]*?<!-- meta:end -->/.test(indexHtml)) throw new Error('meta-pages: index.html has no <!-- meta:start --> … <!-- meta:end --> block')
  return indexHtml
    .replace(/<html lang="[^"]*">/, `<html lang="${p.lang}">`)
    .replace(/<!-- meta:start -->[\s\S]*?<!-- meta:end -->/, metaBlock(p))
}
