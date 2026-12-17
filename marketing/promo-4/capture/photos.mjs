// Flat 2D "photos" the worker sends in the recording. They are illustrations in
// the same style as the ad's people and scenes, not photographs of a real site.

const tiles = (x0, y0, w, rows, rowH, color, gap) => {
  let out = ''
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * rowH
    out += `<rect x="${x0}" y="${y}" width="${w}" height="${rowH - gap}" fill="${color}"/>`
    for (let x = x0 + (r % 2 ? 40 : 0); x < x0 + w; x += 80) out += `<rect x="${x}" y="${y}" width="4" height="${rowH - gap}" fill="#1B2733" opacity=".35"/>`
  }
  return out
}

/** Roof under renovation: lower half tiled, upper half bare battens. */
export const ROOF_PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="#BFD9EE"/>
  <circle cx="1010" cy="150" r="70" fill="#FFE7A3"/>
  <rect y="610" width="1200" height="290" fill="#6F9A6B"/>
  <path d="M0 640 Q90 560 180 640 Q260 570 340 640 Z" fill="#4F7A52"/>
  <path d="M900 640 Q990 540 1080 640 Q1150 580 1200 630 V640 Z" fill="#4F7A52"/>
  <rect x="210" y="430" width="780" height="330" fill="#E9E2D3"/>
  <rect x="300" y="520" width="120" height="140" fill="#8FB3CF"/><rect x="560" y="520" width="120" height="140" fill="#8FB3CF"/><rect x="820" y="520" width="110" height="240" fill="#6B4F35"/>
  <path d="M150 440 L600 150 L1050 440 Z" fill="#C89B5E"/>
  <clipPath id="roof"><path d="M150 440 L600 150 L1050 440 Z"/></clipPath>
  <g clip-path="url(#roof)">${Array.from({ length: 9 }, (_, i) => `<rect x="150" y="${190 + i * 28}" width="900" height="8" fill="#9C7442"/>`).join('')}${tiles(100, 300, 1000, 5, 30, '#3A4A5C', 4)}</g>
  <path d="M150 440 L600 150 L1050 440" fill="none" stroke="#2A3A4C" stroke-width="14" stroke-linejoin="round"/>
  <rect x="760" y="210" width="70" height="120" fill="#A4553F"/><rect x="750" y="200" width="90" height="18" fill="#7E3F2E"/>
  <rect x="1060" y="300" width="12" height="470" fill="#D9C38E"/><rect x="1110" y="300" width="12" height="470" fill="#D9C38E"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="1060" y="${330 + i * 50}" width="62" height="10" fill="#D9C38E"/>`).join('')}
</svg>`

/** Timber frame of the walls, for an older report in the list. */
export const FRAME_PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="#C9DDEC"/>
  <rect y="640" width="1200" height="260" fill="#8C7A5E"/>
  <rect x="160" y="620" width="880" height="40" fill="#B9B2A4"/>
  ${Array.from({ length: 12 }, (_, i) => `<rect x="${180 + i * 74}" y="300" width="22" height="330" fill="#D6AE72"/>`).join('')}
  <rect x="170" y="290" width="860" height="26" fill="#C29A5E"/><rect x="170" y="600" width="860" height="22" fill="#C29A5E"/>
  <path d="M200 600 L560 316" stroke="#B88C50" stroke-width="18"/>
</svg>`
