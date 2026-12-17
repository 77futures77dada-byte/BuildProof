// Fonts of the app (public/fonts): Fira Sans 400/500 for text, IBM Plex Mono for
// numbers and dates. Latin + Latin Extended cover õ ä ö ü š ž.
const face = (family, file, weight, range) =>
  `@font-face { font-family: '${family}'; src: url('assets/fonts/${file}') format('woff2'); font-weight: ${weight}; font-style: normal; font-display: block; unicode-range: ${range}; }`
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF'

export const fontFaces = [
  face('Fira Sans', 'fira-sans-latin-400-normal.woff2', 400, LATIN),
  face('Fira Sans', 'fira-sans-latin-ext-400-normal.woff2', 400, LATIN_EXT),
  face('Fira Sans', 'fira-sans-latin-500-normal.woff2', 500, LATIN),
  face('Fira Sans', 'fira-sans-latin-ext-500-normal.woff2', 500, LATIN_EXT),
  face('IBM Plex Mono', 'ibm-plex-mono-latin-400-normal.woff2', 400, LATIN),
  face('IBM Plex Mono', 'ibm-plex-mono-latin-ext-400-normal.woff2', 400, LATIN_EXT),
].join('\n      ')

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
