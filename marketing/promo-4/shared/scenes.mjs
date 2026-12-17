// More flat 2D scenes in the style of art.mjs (same palette, no outlines).
import { C } from './art.mjs'

/** Standing person at (x, y = feet), height ~640 px. opts: helmet colour or null, jacket, armUp. */
export function person(x, y, { helmet = C.white, jacket = C.navy, hair = '#5A4632', id = 'p', phoneUp = false } = {}) {
  const s = (dx, dy) => `${x + dx} ${y + dy}`
  return `<g id="${id}">
    <path d="M${s(-70, -380)} L${s(-55, -10)} L${s(-10, -10)} L${s(-5, -300)}Z" fill="${C.fg2}"/>
    <path d="M${s(5, -300)} L${s(12, -10)} L${s(57, -10)} L${s(70, -380)}Z" fill="${C.fg2}"/>
    <rect x="${x - 75}" y="${y - 22}" width="78" height="30" rx="12" fill="${C.boot}"/><rect x="${x - 2}" y="${y - 22}" width="78" height="30" rx="12" fill="${C.boot}"/>
    <path d="M${s(-90, -600)} Q${s(0, -625)} ${s(90, -600)} L${s(98, -360)} L${s(-98, -360)}Z" fill="${jacket}"/>
    <rect x="${x - 96}" y="${y - 470}" width="192" height="14" fill="${C.line}"/>
    <rect x="${x - 22}" y="${y - 650}" width="44" height="50" fill="${C.skinShade}"/>
    <ellipse cx="${x}" cy="${y - 700}" rx="56" ry="64" fill="${C.skin}"/>
    ${helmet ? `<path d="M${s(-60, -715)} Q${s(-56, -800)} ${s(0, -806)} Q${s(56, -800)} ${s(60, -715)}Z" fill="${helmet}"/><rect x="${x - 70}" y="${y - 724}" width="140" height="18" rx="9" fill="${helmet}"/>`
      : `<path d="M${s(-58, -700)} Q${s(-60, -778)} ${s(0, -772)} Q${s(58, -778)} ${s(58, -700)} Q${s(40, -740)} ${s(0, -742)} Q${s(-40, -740)} ${s(-58, -700)}Z" fill="${hair}"/>`}
    <path d="M${s(-80, -580)} Q${s(-125, -480)} ${s(-100, -380)}" stroke="${jacket}" stroke-width="50" stroke-linecap="round" fill="none"/>
    <circle cx="${x - 100}" cy="${y - 365}" r="26" fill="${C.skin}"/>
    ${phoneUp
      ? `<path d="M${s(80, -580)} Q${s(120, -500)} ${s(40, -560)}" stroke="${jacket}" stroke-width="50" stroke-linecap="round" fill="none"/>
         <rect x="${x + 6}" y="${y - 690}" width="34" height="64" rx="8" fill="${C.deep}"/><circle cx="${x + 36}" cy="${y - 590}" r="25" fill="${C.skin}"/>`
      : `<path d="M${s(80, -580)} Q${s(125, -480)} ${s(100, -380)}" stroke="${jacket}" stroke-width="50" stroke-linecap="round" fill="none"/><circle cx="${x + 100}" cy="${y - 365}" r="26" fill="${C.skin}"/>`}
  </g>`
}

/** Building site, 1080×1920: timber frame house, ground, a contractor. */
export const siteScene = ({ phoneUp = true } = {}) => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  <rect width="1080" height="1920" fill="${C.sky}"/>
  <path d="M0 1180 L140 1120 L300 1170 L470 1100 L640 1160 L820 1110 L1080 1170 V1400 H0Z" fill="${C.far}"/>
  <rect y="1300" width="1080" height="620" fill="#A99A80"/>
  <rect y="1300" width="1080" height="26" fill="#958670"/>
  <g transform="translate(520 0)">
    <rect x="0" y="1240" width="520" height="70" fill="#B9B2A4"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${14 + i * 70}" y="900" width="20" height="340" fill="#D6AE72"/>`).join('')}
    <rect x="0" y="890" width="520" height="24" fill="#C29A5E"/>
    <path d="M-10 900 L260 700 L530 900" fill="none" stroke="#C29A5E" stroke-width="22" stroke-linejoin="round"/>
    <path d="M60 1230 L250 920" stroke="#B88C50" stroke-width="14"/>
  </g>
  <rect x="80" y="1320" width="220" height="70" fill="#7E8EA0"/><rect x="100" y="1270" width="180" height="50" fill="#8E9DAE"/>
  ${person(400, 1560, { helmet: C.white, id: 'contractor', phoneUp })}
</svg>`

/** First-person view from a parked car's driver seat, 1080×1920. The phone screen is left empty. */
export const carScene = () => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  <rect width="1080" height="1920" fill="${C.deep}"/>
  <g transform="translate(0 230)">
  <path d="M60 190 Q540 120 1020 190 L1060 860 Q540 820 20 860Z" fill="#AFC6DC"/>
  <rect x="40" y="640" width="1000" height="220" fill="#8EA6BD"/>
  ${[[90, 600, '#6B829C'], [380, 590, '#C9D7E6'], [690, 605, '#5B7088']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="250" height="110" rx="40" fill="${c}"/><rect x="${x + 40}" y="${y - 50}" width="170" height="70" rx="26" fill="${c}"/><circle cx="${x + 55}" cy="${y + 112}" r="26" fill="#2B3A4C"/><circle cx="${x + 195}" cy="${y + 112}" r="26" fill="#2B3A4C"/>`).join('')}
  <path d="M0 820 Q540 760 1080 820 L1080 1100 L0 1100Z" fill="#1A2E45"/>
  <rect x="360" y="880" width="360" height="90" rx="20" fill="#24476F"/>
  </g>
  <circle cx="250" cy="1260" r="330" fill="none" stroke="#22374F" stroke-width="70"/>
  <path d="M60 1300 Q250 1200 440 1300" stroke="#22374F" stroke-width="60" fill="none"/>
  <path d="M0 1500 Q540 1430 1080 1500 V1920 H0Z" fill="#0F2339"/>
</svg>`

/** Living room with a client on a sofa, 1080×1920. */
export const sofaScene = () => `
<svg viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
  <rect width="1080" height="1920" fill="#E7DED2"/>
  <rect x="620" y="300" width="340" height="460" fill="#BFD9EE"/><rect x="620" y="300" width="340" height="460" fill="none" stroke="#FFFFFF" stroke-width="18"/><path d="M790 300 V760 M620 530 H960" stroke="#FFFFFF" stroke-width="12"/>
  <rect x="120" y="380" width="260" height="190" fill="#C9D7E6"/><rect x="140" y="400" width="220" height="150" fill="#8FB3CF"/>
  <rect y="1450" width="1080" height="470" fill="#B79C7E"/>
  <rect x="80" y="1080" width="920" height="260" rx="60" fill="#4A6582"/>
  <rect x="60" y="1260" width="960" height="200" rx="50" fill="#56708C"/>
  <rect x="120" y="1440" width="40" height="80" fill="#2E3A4A"/><rect x="920" y="1440" width="40" height="80" fill="#2E3A4A"/>
  <g id="client">
    <path d="M420 1280 L380 1640 L450 1640 L500 1300Z" fill="#2E4B6B"/><path d="M560 1290 L600 1640 L670 1640 L620 1280Z" fill="#2E4B6B"/>
    <rect x="360" y="1625" width="100" height="34" rx="14" fill="#1B2733"/><rect x="590" y="1625" width="100" height="34" rx="14" fill="#1B2733"/>
    <path d="M420 960 Q540 930 660 960 L680 1300 L400 1300Z" fill="#7E9F7A"/>
    <rect x="515" y="900" width="50" height="60" fill="${C.skinShade}"/>
    <ellipse cx="540" cy="850" rx="58" ry="66" fill="${C.skin}"/>
    <path d="M482 850 Q478 768 540 764 Q604 768 598 850 Q586 800 540 798 Q494 800 482 850Z" fill="#8A6A4A"/>
    <path d="M430 990 Q400 1100 500 1130" stroke="#7E9F7A" stroke-width="48" stroke-linecap="round" fill="none"/>
    <path d="M650 990 Q680 1100 580 1130" stroke="#7E9F7A" stroke-width="48" stroke-linecap="round" fill="none"/>
    <rect x="505" y="1040" width="70" height="120" rx="12" fill="${C.deep}"/><rect x="512" y="1050" width="56" height="96" rx="6" fill="${C.surface}"/>
    <circle cx="510" cy="1130" r="24" fill="${C.skin}"/><circle cx="572" cy="1130" r="24" fill="${C.skin}"/>
  </g>
</svg>`
