// Phone held in a hand on the 1080×1920 canvas, with a recording (or any HTML)
// on its screen. Same geometry as promo 2.
import { C, handBack, handFront } from './art.mjs'

export const S = { x: 309, y: 498, w: 462, h: 1000 }
export const P = { x: S.x - 22, y: S.y - 22, w: S.w + 44, h: S.h + 44 }
/** CSS px of a 390×844 recording to canvas px. */
export const toScreen = (x, y) => [S.x + (x * S.w) / 390, S.y + (y * S.h) / 844]

const bare = (svg) => svg.replaceAll(C.gloveShade, C.skinShade).replaceAll(C.glove, C.skin).replace(/<path d="M370 1780[^>]*>/, `<path d="M370 1760 L800 1740 L805 1920 L372 1920Z" fill="${C.navy}"/>`).replace(/<path d="M372 1800[^>]*>/, '')

export const phoneCss = `
  .ph-frame { position: absolute; left: ${P.x}px; top: ${P.y}px; width: ${P.w}px; height: ${P.h}px; border-radius: 76px; background: ${C.deep}; }
  .ph-screen { position: absolute; left: ${S.x}px; top: ${S.y}px; width: ${S.w}px; height: ${S.h}px; border-radius: 54px; overflow: hidden; }
  video.ph-screen { object-fit: cover; }
  .tap { position: absolute; width: 120px; height: 120px; }
  .tap i { position: absolute; inset: 0; border-radius: 50%; background: rgba(11, 42, 74, .28); border: 5px solid #fff; box-sizing: border-box; }`

/** Layers: back hand, frame, [screen content], front hand. `skin`: bare hand instead of a glove. */
export function phone(id, screen, { skin = false } = {}) {
  const b = handBack(), f = handFront()
  return `<div id="${id}-hb" class="full">${skin ? bare(b) : b}</div>
        <div class="ph-frame"></div>
        ${screen}
        <div id="${id}-hf" class="full">${skin ? bare(f) : f}</div>`
}

/** Tap rings for recorded taps: [{ at (film s), x, y (CSS px) }]. Returns { html, js }. */
export function taps(prefix, list) {
  const html = list.map((t, i) => {
    const [x, y] = toScreen(t.x, t.y)
    return `<div id="${prefix}-${i}" class="clip tap" data-start="${t.at.toFixed(3)}" data-duration="0.6" data-track-index="9" style="left:${(x - 60).toFixed(1)}px;top:${(y - 60).toFixed(1)}px;z-index:20"><i></i></div>`
  }).join('\n      ')
  const js = list.map((t, i) => `tl.fromTo('#${prefix}-${i} i', { scale: 0.35, opacity: 0.9 }, { scale: 1.5, opacity: 0, duration: 0.55, ease: 'power2.out' }, ${t.at.toFixed(3)});`).join('\n      ')
  return { html, js }
}
