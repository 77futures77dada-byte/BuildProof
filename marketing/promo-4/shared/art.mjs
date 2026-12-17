// Flat 2D art shared by all promos: one style (flat shapes, no outlines, no
// gradients, no faces beyond a simple profile), BuildProof palette from
// src/styles/tokens.css. The yellow is kept for one thing per frame.
export const C = {
  navy: '#0B2A4A', deep: '#08213B', fg2: '#2E4B6B', muted: '#4A6582', line: '#C9D7E6', surface: '#EEF3F9',
  inverseMuted: '#9DB3CC', inverseLine: '#24476F', yellow: '#FFC72C', white: '#FFFFFF',
  skin: '#E2B48C', skinShade: '#C99772', glove: '#3E4C5E', gloveShade: '#2F3B4B', boot: '#1B2733',
  roof: '#56708C', roofLine: '#46607B', sky: '#DCE8F4', far: '#B9CCE0', mid: '#9DB3CC',
}

/** BuildProof mark + wordmark, as on the landing (LogoMark + «BuildProof»). */
export const logo = (h = 72, word = C.white) => `
<svg class="logo" height="${h}" viewBox="0 0 330 60" xmlns="http://www.w3.org/2000/svg" aria-label="BuildProof">
  <g transform="translate(2 4) scale(2.8)">
    <path d="M2 16V8l7-6 7 6v8" fill="none" stroke="${C.yellow}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M6.2 11l2.2 2.2 4-4.4" fill="none" stroke="${word}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="66" y="45" font-family="Fira Sans" font-weight="500" font-size="44" fill="${word}">BuildProof</text>
</svg>`

/**
 * Worker on a roof, 1080×1920. The right arm (#w-arm, pivot at the shoulder
 * 610,905) holds the phone; rotate it from 0 (phone at the hip) to 38 (phone in
 * front of the body); #w-phone turns back so the screen faces the worker.
 */
export const roofScene = () => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  <rect width="1080" height="1920" fill="${C.sky}"/>
  <circle cx="830" cy="520" r="120" fill="#FFFFFF" opacity=".7"/>
  <path d="M0 1160 L90 1100 L170 1160 L250 1080 L340 1160 L420 1120 L520 1170 L600 1090 L700 1160 L780 1110 L880 1170 L960 1100 L1080 1160 V1400 H0Z" fill="${C.far}"/>
  <path d="M0 1260 L140 1170 L260 1250 L380 1190 L520 1270 L640 1200 L760 1260 L900 1190 L1080 1270 V1500 H0Z" fill="${C.mid}"/>
  <path d="M-40 1420 L1120 1180 L1120 1920 L-40 1920Z" fill="${C.roof}"/>
  ${Array.from({ length: 10 }, (_, i) => `<path d="M-40 ${1500 + i * 48} L1120 ${1260 + i * 48}" stroke="${C.roofLine}" stroke-width="6"/>`).join('')}
  ${Array.from({ length: 14 }, (_, i) => `<path d="M${-40 + i * 90} ${1420 - i * 18.6} L${-40 + i * 90} 1920" stroke="${C.roofLine}" stroke-width="3" opacity=".5"/>`).join('')}
  <path d="M-40 1420 L1120 1180" stroke="${C.fg2}" stroke-width="18"/>
  <!-- worker -->
  <g id="w-body">
    <path d="M470 1270 L455 1355 L525 1355 L530 1270Z" fill="${C.fg2}"/>
    <path d="M560 1262 L580 1345 L645 1338 L612 1255Z" fill="${C.fg2}"/>
    <rect x="440" y="1345" width="95" height="38" rx="14" fill="${C.boot}"/>
    <rect x="575" y="1330" width="95" height="38" rx="14" fill="${C.boot}" transform="rotate(-11 620 1350)"/>
    <path d="M462 1060 L620 1060 L632 1290 L452 1290Z" fill="${C.fg2}"/>
    <rect x="450" y="1150" width="184" height="34" fill="#7A5A2E"/>
    <rect x="560" y="1158" width="36" height="52" rx="6" fill="#5E4522"/>
    <path d="M455 880 Q540 850 625 880 L640 1090 L445 1090Z" fill="${C.navy}"/>
    <rect x="450" y="990" width="188" height="16" fill="${C.line}"/>
    <path d="M478 880 L478 1090 M602 880 L602 1090" stroke="${C.line}" stroke-width="12"/>
    <path d="M470 900 Q420 990 445 1110" stroke="${C.navy}" stroke-width="58" stroke-linecap="round" fill="none"/>
    <circle cx="447" cy="1128" r="32" fill="${C.glove}"/>
    <rect x="515" y="820" width="50" height="60" fill="${C.skinShade}"/>
    <ellipse cx="540" cy="770" rx="62" ry="72" fill="${C.skin}"/>
    <path d="M600 760 q14 4 10 22 q-6 10 -14 6z" fill="${C.skin}"/>
    <path d="M466 748 Q470 660 540 652 Q616 652 620 748Z" fill="${C.yellow}"/>
    <rect x="458" y="738" width="176" height="20" rx="10" fill="${C.yellow}"/>
    <rect x="530" y="646" width="22" height="30" rx="8" fill="${C.yellow}"/>
  </g>
  <g id="w-arm">
    <path d="M610 905 Q660 990 640 1090" stroke="${C.navy}" stroke-width="58" stroke-linecap="round" fill="none"/>
    <g id="w-phone">
    <rect x="606" y="1068" width="68" height="112" rx="12" fill="${C.deep}" transform="rotate(8 640 1120)"/>
    <rect x="614" y="1078" width="52" height="88" rx="6" fill="${C.surface}" transform="rotate(8 640 1120)"/>
    <circle cx="642" cy="1118" r="34" fill="${C.glove}"/>
    <rect x="608" y="1100" width="30" height="58" rx="15" fill="${C.gloveShade}"/>
    </g>
  </g>
</svg>`

/**
 * Gloved hand holding a phone (scene canvas 1080×1920). Back layer goes behind
 * the phone, front layer (thumb, fingertips) over its edges.
 */
export const handBack = () => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  <path d="M300 1330 Q270 1460 330 1600 L380 1920 L800 1920 L790 1620 Q850 1470 820 1320 Z" fill="${C.glove}"/>
  <path d="M370 1780 L800 1760 L805 1840 L372 1862Z" fill="${C.gloveShade}"/>
  <path d="M372 1800 L803 1780" stroke="${C.line}" stroke-width="10" opacity=".85"/>
</svg>`

export const handFront = () => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  ${[1120, 1210, 1300, 1390].map((y, i) => `<rect x="${772 + i * 4}" y="${y}" width="${88 - i * 6}" height="78" rx="38" fill="${C.glove}"/><rect x="${800 + i * 4}" y="${y + 8}" width="${48 - i * 6}" height="62" rx="28" fill="${C.gloveShade}" opacity=".55"/>`).join('')}
  <path d="M250 1610 Q220 1500 262 1440 Q300 1400 330 1450 L345 1560 Q340 1640 300 1660Z" fill="${C.glove}"/>
  <path d="M268 1452 Q300 1420 322 1460 L326 1490 Q296 1470 272 1486Z" fill="${C.gloveShade}"/>
</svg>`
