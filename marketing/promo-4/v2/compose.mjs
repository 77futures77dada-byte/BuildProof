// Promo 2 «A few taps» (15 s, 1080×1920): HyperFrames root composition.
// 0–3 s worker on a roof · 3–11 s the real /w recording in a gloved hand, with
// the measured timer · 11–15 s result and end card.
import { C, handBack, handFront, logo, roofScene } from '../shared/art.mjs'
import { fontFaces, esc } from '../shared/html.mjs'

export const DURATION = 15
export const REC_AT = 3 // the recording starts at this second of the film

// Phone screen box on the 1080×1920 canvas (recording is 390×844 CSS px at ×2).
const S = { x: 309, y: 498, w: 462, h: 1000 }
const P = { x: S.x - 22, y: S.y - 22, w: S.w + 44, h: S.h + 44 }
const toScreen = (x, y) => [S.x + (x * S.w) / 390, S.y + (y * S.h) / 844]

export function events(rec) {
  return {
    taps: rec.taps.map((t) => ({ ...t, at: REC_AT + t.t })),
    shutter: REC_AT + rec.shutter,
    sent: REC_AT + rec.sent,
  }
}

export function compose(T, rec) {
  const ev = events(rec)
  const seconds = Math.round(rec.sent)
  const caps = [
    ['cap-1', 0.25, 2.75, T.v2.noSignup, C.navy],
    ['cap-2', 3.0, 3.0, T.v2.step1, C.white],
    ['cap-3', 6.0, 3.0, T.v2.step2, C.white],
    ['cap-4', 9.0, 2.0, T.v2.anyone, C.white],
  ]
  const taps = ev.taps.map((t, i) => {
    const [x, y] = toScreen(t.x, t.y)
    return `<div id="tap-${i}" class="clip tap" data-start="${t.at.toFixed(3)}" data-duration="0.6" data-track-index="6" style="left:${x - 60}px;top:${y - 60}px"><i></i></div>`
  }).join('\n      ')
  const tapTweens = ev.taps.map((t, i) => `tl.fromTo('#tap-${i} i', { scale: 0.35, opacity: 0.9 }, { scale: 1.5, opacity: 0, duration: 0.55, ease: 'power2.out' }, ${t.at.toFixed(3)});`).join('\n      ')

  return `<!doctype html>
<html lang="${T.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      ${fontFaces}
      html, body { margin: 0; background: ${C.navy}; }
      #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: ${C.navy}; font-family: 'Fira Sans', sans-serif; }
      .full { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; }
      .cap { position: absolute; left: 90px; width: 870px; top: 200px; text-align: center; font-weight: 500; font-size: 66px; line-height: 1.15; letter-spacing: -0.5px; }
      .cap span { display: inline-block; }
      #phone { position: absolute; left: ${P.x}px; top: ${P.y}px; width: ${P.w}px; height: ${P.h}px; border-radius: 76px; background: ${C.deep}; }
      #rec { position: absolute; left: ${S.x}px; top: ${S.y}px; width: ${S.w}px; height: ${S.h}px; border-radius: 54px; object-fit: cover; }
      #flash { position: absolute; left: ${S.x}px; top: ${S.y}px; width: ${S.w}px; height: ${S.h}px; border-radius: 54px; background: #fff; }
      .tap { position: absolute; width: 120px; height: 120px; }
      .tap i { position: absolute; inset: 0; border-radius: 50%; background: rgba(11, 42, 74, .28); border: 5px solid #fff; box-sizing: border-box; }
      #timer { position: absolute; left: ${P.x + P.w - 250}px; top: 388px; width: 250px; height: 72px; border-radius: 36px; background: ${C.deep}; border: 2px solid ${C.inverseLine}; box-sizing: border-box;
        color: #fff; font-family: 'IBM Plex Mono', monospace; font-size: 50px; line-height: 68px; text-align: center; }
      #done-time { position: absolute; left: 90px; width: 870px; top: 700px; text-align: center; color: ${C.inverseMuted}; font-family: 'IBM Plex Mono', monospace; font-size: 120px; }
      #done-text { position: absolute; left: 90px; width: 870px; top: 880px; text-align: center; color: #fff; font-weight: 500; font-size: 92px; line-height: 1.1; }
      #end-logo { position: absolute; left: 0; width: 1080px; top: 640px; text-align: center; }
      #end-free { position: absolute; left: 90px; width: 870px; top: 860px; text-align: center; color: #fff; font-weight: 500; font-size: 76px; }
      #end-site { position: absolute; left: 90px; width: 870px; top: 990px; text-align: center; color: ${C.inverseMuted}; font-weight: 400; font-size: 52px; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${DURATION}" data-width="1080" data-height="1920" data-fps="30">
      <div id="s1" class="clip full" data-start="0" data-duration="3.05" data-track-index="1">
        <div id="s1-art" class="full">${roofScene()}</div>
      </div>
      <div id="s2" class="full">
        <div id="s2-in" class="full">
          <div id="hand-back" class="full">${handBack()}</div>
          <div id="phone"></div>
          <video id="rec" class="clip" src="assets/rec.mp4" muted playsinline data-start="${REC_AT}" data-duration="${(11.4 - REC_AT).toFixed(2)}" data-track-index="3"></video>
          <div id="flash"></div>
          <div id="hand-front" class="full">${handFront()}</div>
          <div id="timer">0:00.0</div>
        </div>
      </div>
      ${taps}
      ${caps.map(([id, start, dur, text, color]) => `<div id="${id}" class="clip cap" data-start="${start}" data-duration="${dur}" data-track-index="5" style="color:${color}"><span>${esc(text)}</span></div>`).join('\n      ')}
      <div id="s3" class="clip full" data-start="11" data-duration="2" data-track-index="7">
        <div id="done-time">0:0${rec.sent.toFixed(1)}</div>
        <div id="done-text"><span>${esc(T.v2.done.replace('{n}', seconds))}</span></div>
      </div>
      <div id="s4" class="clip full" data-start="12.95" data-duration="2.05" data-track-index="8">
        <div id="end-logo">${logo(110)}</div>
        <div id="end-free">${esc(T.common.freeWorkers)}</div>
        <div id="end-site">${esc(T.site)}</div>
      </div>
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      const E = 'power2.inOut';
      // scene 1: slow push-in, the worker lifts the phone
      tl.fromTo('#s1-art', { scale: 1 }, { scale: 1.05, duration: 2.65, ease: 'none', transformOrigin: '540px 1000px' }, 0);
      tl.fromTo('#w-arm', { rotation: 0 }, { rotation: 38, duration: 0.9, ease: E, svgOrigin: '610 905' }, 0.7);
      tl.fromTo('#w-phone', { rotation: 0 }, { rotation: -40, duration: 0.9, ease: E, svgOrigin: '640 1120' }, 0.7);
      tl.fromTo('#cap-1 span', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 0.25);
      // 1 → 2: match cut into the phone
      tl.to('#s1-art', { scale: 1.6, opacity: 0, duration: 0.35, ease: E, transformOrigin: '640px 1050px' }, 2.65);
      tl.fromTo('#s2-in', { opacity: 0, y: 70, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: E, transformOrigin: '540px 1000px' }, 2.65);
      tl.fromTo('#hand-back, #hand-front', { y: 0 }, { y: -10, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 3);
      // timer: measured time from opening the link to «Sent», then it stops
      const clock = { v: 0 };
      const timer = document.getElementById('timer');
      const fmt = (v) => '0:' + (v < 10 ? '0' : '') + v.toFixed(1);
      tl.fromTo(clock, { v: 0 }, { v: ${rec.sent.toFixed(3)}, duration: ${rec.sent.toFixed(3)}, ease: 'none', onUpdate: () => { timer.textContent = fmt(clock.v); } }, ${REC_AT});
      tl.fromTo('#timer', { opacity: 0 }, { opacity: 1, duration: 0.3, ease: E }, ${REC_AT});
      tl.fromTo('#timer', { backgroundColor: '${C.deep}' }, { backgroundColor: '#11683F', duration: 0.3, ease: E }, ${ev.sent.toFixed(3)});
      // camera shutter (the phone's own camera, outside BuildProof)
      tl.fromTo('#flash', { opacity: 0 }, { opacity: 0.85, duration: 0.06, ease: 'none' }, ${(ev.shutter - 0.06).toFixed(3)});
      tl.to('#flash', { opacity: 0, duration: 0.25, ease: 'power1.out' }, ${ev.shutter.toFixed(3)});
      ${tapTweens}
      ${caps.slice(1).map(([id, start]) => `tl.fromTo('#${id} span', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: E }, ${start});`).join('\n      ')}
      // 2 → 3
      tl.to('#s2-in', { opacity: 0, y: 120, duration: 0.35, ease: E }, 11);
      tl.fromTo('#done-time', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 11.05);
      tl.fromTo('#done-text span', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 11.05);
      tl.to('#done-time, #done-text', { opacity: 0, duration: 0.25, ease: E }, 12.75);
      // end card, settled by 13.4; the last second is a still frame
      tl.fromTo('#end-logo', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 12.95);
      tl.fromTo('#end-free', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 13.0);
      tl.fromTo('#end-site', { opacity: 0 }, { opacity: 1, duration: 0.35, ease: E }, 13.05);
      window.__timelines = window.__timelines || {};
      window.__timelines['main'] = tl;
    </script>
  </body>
</html>
`
}

export const NAME = '2-worker'
export const SIZE = { w: 1080, h: 1920 }
export const KEYFRAMES = [1.8, 5.5, 8.45, 10.95, 12.2, 14.5]
/** Needs the /w recording of the same language (capture/worker-path.mjs). */
export const NEEDS = ['worker']

export function sound(rec) {
  const ev = events(rec)
  return {
    duration: DURATION,
    musicGain: 0.5,
    music: {
      bpm: 120,
      sections: [
        { from: 0, to: 3, mood: 'light', drums: 0 },
        { from: 3, to: 11, mood: 'light', drums: 0.75 },
        { from: 11, to: DURATION, mood: 'light', drums: 1 },
      ],
      swells: [3, 11],
    },
    events: [
      { t: 2.65, sfx: 'whoosh-short', gain: 0.22 },
      ...ev.taps.map((t, i) => ({ t: t.at, sfx: i % 2 ? 'click' : 'click-soft', gain: i % 2 ? 0.35 : 0.55 })),
      { t: ev.shutter - 0.03, sfx: 'shutter', gain: 0.7 },
      { t: ev.sent, sfx: 'ping', gain: 0.4 },
    ],
    fadeOut: 0.8,
  }
}
