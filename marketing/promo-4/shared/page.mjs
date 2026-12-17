// Root HyperFrames document shared by the promos.
import { C, logo } from './art.mjs'
import { esc, fontFaces } from './html.mjs'

export function page({ lang, duration, w = 1080, h = 1920, css = '', body, js }) {
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=${w}, height=${h}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      ${fontFaces}
      html, body { margin: 0; background: ${C.navy}; }
      #root { position: relative; width: ${w}px; height: ${h}px; overflow: hidden; background: ${C.navy}; font-family: 'Fira Sans', sans-serif; }
      .full { position: absolute; left: 0; top: 0; width: ${w}px; height: ${h}px; }
      .cap { position: absolute; left: 90px; width: 870px; top: 200px; text-align: center; font-weight: 500; font-size: 66px; line-height: 1.15; letter-spacing: -0.5px; text-wrap: balance; }
      .cap span { display: inline-block; }
      .big { position: absolute; left: 90px; width: 870px; top: 820px; text-align: center; color: #fff; font-weight: 500; font-size: 92px; line-height: 1.12; text-wrap: balance; }
      .end-logo { position: absolute; left: 0; width: ${w}px; top: 640px; text-align: center; }
      .end-line { position: absolute; left: 90px; width: 870px; top: 860px; text-align: center; color: #fff; font-weight: 500; font-size: 76px; }
      .end-site { position: absolute; left: 90px; width: 870px; top: 990px; text-align: center; color: ${C.inverseMuted}; font-weight: 400; font-size: 52px; }
      ${css}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="${w}" data-height="${h}" data-fps="30">
      ${body}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      const E = 'power2.inOut';
      ${js}
      window.__timelines = window.__timelines || {};
      window.__timelines['main'] = tl;
    </script>
  </body>
</html>
`
}

/** A caption clip with its fade-in. */
export const cap = (id, start, dur, text, color = C.white) => ({
  html: `<div id="${id}" class="clip cap" data-start="${start}" data-duration="${dur}" data-track-index="5" style="color:${color};z-index:30"><span>${esc(text)}</span></div>`,
  js: `tl.fromTo('#${id} span', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: E }, ${start});`,
})

/** Big centred line on navy. */
export const bigLine = (id, start, dur, text) => ({
  html: `<div id="${id}" class="clip full" data-start="${start}" data-duration="${dur}" data-track-index="7" style="z-index:40;background:${C.navy}"><div class="big"><span>${esc(text)}</span></div></div>`,
  js: `tl.fromTo('#${id} .big span', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, ${start + 0.05});
      tl.fromTo('#${id}', { opacity: 0 }, { opacity: 1, duration: 0.3, ease: E }, ${start});`,
})

/** End card: logo, one line, the site; settles in 0.45 s, then holds. */
export const endCard = (id, start, dur, line, site) => ({
  html: `<div id="${id}" class="clip full" data-start="${start}" data-duration="${dur}" data-track-index="8" style="z-index:41;background:${C.navy}">
        <div class="end-logo">${logo(110)}</div>
        <div class="end-line">${esc(line)}</div>
        <div class="end-site">${esc(site)}</div>
      </div>`,
  js: `tl.fromTo('#${id} .end-logo', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, ${start});
      tl.fromTo('#${id} .end-line', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, ${start + 0.05});
      tl.fromTo('#${id} .end-site', { opacity: 0 }, { opacity: 1, duration: 0.35, ease: E }, ${start + 0.1});`,
})
