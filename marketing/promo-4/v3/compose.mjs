// Promo 3 «A calm client» (20 s, 1080×1920).
// 0–7 s the client calls again and again (clock 10:00 → 12:00 → 14:00) · 7–10 s
// the owner copies a client link from the real «Link is ready» sheet · 10–14 s
// the client opens the real /c page at home · 14–16 s a quiet phone · 16–20 s
// line and end card.
// The brief had 16–20 s for «Fewer anxious calls. More trust in your firm.» plus
// the end card; that is 12 words, so it is split into three beats of ≥ 1.8 s.
import { C } from '../shared/art.mjs'
import { siteScene, sofaScene } from '../shared/scenes.mjs'
import { phone, phoneCss, taps } from '../shared/phone.mjs'
import { bigLine, cap, endCard, page } from '../shared/page.mjs'
import { esc } from '../shared/html.mjs'

export const NAME = '3-client'
export const DURATION = 20
export const NEEDS = ['links-m', 'client-m']
export const KEYFRAMES = [1.8, 5.5, 8.2, 9.7, 12.5, 15.0, 17.0, 19.5]
const RINGS = [0.2, 2.5, 4.8]
const LINKS_AT = 7.0, LINKS_FROM = 4.0 // film second, recording second
const CLIENT_AT = 10.6, CLIENT_FROM = 1.0

const phoneGlyph = (rot) => `<svg viewBox="0 0 40 40" width="44" height="44"><path transform="rotate(${rot} 20 20)" d="M12 6c2 0 3 4 4 7 .4 1.4-1 2.4-2 3 1.4 3.2 3.8 5.6 7 7 .6-1 1.6-2.4 3-2 3 1 7 2 7 4 0 3-3 6-6 6C15 31 9 25 9 15c0-3 0-9 3-9z" fill="#fff"/></svg>`

export function compose(T, data) {
  const links = data['links-m'], client = data['client-m']
  const tp = taps('tap', links.taps.filter((t) => t.t >= LINKS_FROM).map((t) => ({ ...t, at: LINKS_AT + t.t - LINKS_FROM })))
  const c1 = cap('cap-send', 7.0, 3.0, T.v3.send)
  const c2 = cap('cap-sees', 10.0, 4.0, T.v3.sees, C.navy)
  const c3 = cap('cap-calls', 14.0, 2.0, T.v3.calls, C.navy)
  const trust = bigLine('trust', 16, 2, T.v3.trust), end = endCard('end', 18, 2, T.common.free30, T.site)
  const css = `${phoneCss}
    #clock { position: absolute; left: 390px; top: 190px; width: 300px; height: 92px; border-radius: 46px; background: ${C.navy}; color: #fff; font: 400 64px/92px 'IBM Plex Mono', monospace; text-align: center; z-index: 25; }
    #call { position: absolute; left: 160px; top: 330px; width: 760px; height: 220px; border-radius: 44px; background: rgba(255,255,255,.97); z-index: 24; }
    #call .ava { position: absolute; left: 40px; top: 50px; width: 120px; height: 120px; border-radius: 50%; background: ${C.surface}; }
    #call .ava::after { content: ''; position: absolute; left: 34px; top: 22px; width: 52px; height: 52px; border-radius: 50%; background: ${C.inverseMuted}; box-shadow: 0 64px 0 18px ${C.inverseMuted}; clip-path: inset(0 -30px -40px -30px); }
    #call .name { position: absolute; left: 190px; top: 74px; font-size: 60px; font-weight: 500; color: ${C.navy}; }
    #call .btn { position: absolute; top: 60px; width: 100px; height: 100px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
    #call .no { left: 500px; background: #B3261E; } #call .yes { left: 620px; background: #11683F; }
    .bubble { position: absolute; left: 160px; width: 760px; top: 600px; z-index: 24; text-align: center; }
    .bubble span { display: inline-block; background: #fff; color: ${C.navy}; font-size: 58px; font-weight: 500; line-height: 1.15; padding: 26px 40px; border-radius: 40px 40px 40px 10px; }
    #calm-clock { position: absolute; left: 390px; top: 380px; width: 300px; height: 92px; border-radius: 46px; background: ${C.navy}; color: #fff; font: 400 64px/92px 'IBM Plex Mono', monospace; text-align: center; }`
  const body = `
      <div id="s-site" class="clip full" data-start="0" data-duration="7.3" data-track-index="1">${siteScene({ phoneUp: true })}
        <div id="clock">10:00</div>
        <div id="call"><div class="ava"></div><div class="name">${esc(T.v3.client)}</div><div class="btn no">${phoneGlyph(135)}</div><div class="btn yes">${phoneGlyph(0)}</div></div>
      </div>
      <div id="q1" class="clip bubble" data-start="1.0" data-duration="2.4" data-track-index="4"><span>${esc(T.v3.q1)}</span></div>
      <div id="q2" class="clip bubble" data-start="3.8" data-duration="3.2" data-track-index="4"><span>${esc(T.v3.q2)}</span></div>
      <div id="s-links" class="full">
        ${phone('pl', `<video id="rec-links" class="clip ph-screen" src="assets/links-m.mp4" muted playsinline data-start="${LINKS_AT - 0.3}" data-media-start="${LINKS_FROM - 0.3}" data-duration="3.6" data-track-index="3"></video>`, { skin: true })}
        ${tp.html}
      </div>
      <div id="s-sofa" class="clip full" data-start="10" data-duration="4.05" data-track-index="2">${sofaScene()}</div>
      <div id="s-client" class="full">
        ${phone('pc', `<video id="rec-client" class="clip ph-screen" src="assets/client-m.mp4" muted playsinline data-start="${CLIENT_AT}" data-media-start="${CLIENT_FROM}" data-duration="${(14.05 - CLIENT_AT).toFixed(2)}" data-track-index="3"></video>`, { skin: true })}
      </div>
      <div id="s-calm" class="clip full" data-start="14" data-duration="2.05" data-track-index="2">${siteScene({ phoneUp: false })}<div id="calm-clock">15:00</div></div>
      ${c1.html}
      ${c2.html}
      ${c3.html}
      ${trust.html}
      ${end.html}`
  const js = `
      // calls: every ring shakes the call card; the clock jumps by two hours
      ${RINGS.map((t) => `tl.fromTo('#call', { x: 0 }, { x: 10, duration: 0.06, ease: 'none', yoyo: true, repeat: 9 }, ${t});`).join('\n      ')}
      tl.fromTo('#call', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.3, ease: E }, 0);
      const clock = document.getElementById('clock');
      const k = { v: 0 };
      tl.fromTo(k, { v: 0 }, { v: 7, duration: 7, ease: 'none', onUpdate: () => { clock.textContent = k.v < 2.4 ? '10:00' : k.v < 4.8 ? '12:00' : '14:00'; } }, 0);
      tl.fromTo('#clock', { scale: 1 }, { scale: 1.12, duration: 0.15, ease: E, yoyo: true, repeat: 1 }, 2.4);
      tl.fromTo('#clock', { scale: 1 }, { scale: 1.12, duration: 0.15, ease: E, yoyo: true, repeat: 1 }, 4.8);
      tl.fromTo('#q1 span', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3, ease: E }, 1.0);
      tl.fromTo('#q2 span', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3, ease: E }, 3.8);
      // 7 s: the owner's phone with the real «create link» sheet
      tl.fromTo('#s-site', { opacity: 1 }, { opacity: 0, duration: 0.3, ease: E }, 6.75);
      tl.fromTo('#s-links', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.35, ease: E }, 6.7);
      tl.to('#s-links', { opacity: 0, y: 80, duration: 0.3, ease: E }, 9.95);
      // 10 s: the client at home opens the link
      tl.fromTo('#s-sofa svg', { scale: 1 }, { scale: 1.05, duration: 4, ease: 'none', transformOrigin: '540px 1100px' }, 10);
      tl.fromTo('#s-client', { opacity: 0, y: 120, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: E, transformOrigin: '540px 1100px' }, ${CLIENT_AT - 0.2});
      tl.to('#s-client', { opacity: 0, duration: 0.25, ease: E }, 13.9);
      ${tp.js}
      ${c1.js}
      ${c2.js}
      ${c3.js}
      ${trust.js}
      ${end.js}`
  return page({ lang: T.lang, duration: DURATION, css, body, js })
}

export function sound(data) {
  const links = data['links-m']
  const copied = LINKS_AT + links.marks.copied - LINKS_FROM
  return {
    duration: DURATION,
    musicGain: 0.5,
    music: {
      bpm: 120,
      sections: [
        { from: 0, to: 7, mood: 'tense', drums: 0.7 },
        { from: 7, to: 14, mood: 'light', drums: 0.5 },
        { from: 14, to: DURATION, mood: 'light', drums: 0.9 },
      ],
      swells: [7, 16],
    },
    events: [
      ...RINGS.map((t) => ({ t, sfx: 'ring', gain: 0.42 })),
      ...RINGS.map((t) => ({ t: t + 0.05, sfx: 'vibrate', gain: 0.35 })),
      ...links.taps.filter((t) => t.t >= LINKS_FROM).map((t) => ({ t: LINKS_AT + t.t - LINKS_FROM, sfx: 'click-soft', gain: 0.5 })),
      { t: copied, sfx: 'ping', gain: 0.35 },
      { t: 16, sfx: 'whoosh-short', gain: 0.2 },
    ],
    fadeOut: 0.8,
  }
}
