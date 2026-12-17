// Promo 1 «Expectation vs reality» (20 s, 1080×1920).
// 0–8 s an owner in a parked car digs through a generic group chat · 8–8.8 s the
// chat closes, the sound cuts out · 8.8–16 s the real owner list (dash-m
// recording) with a slow push to «Needs attention», then Elva's urgent issue ·
// 16–20 s line and end card.
import { C } from '../shared/art.mjs'
import { carScene } from '../shared/scenes.mjs'
import { P, S, phone, phoneCss, taps } from '../shared/phone.mjs'
import { bigLine, cap, endCard, page } from '../shared/page.mjs'
import { esc } from '../shared/html.mjs'

export const NAME = '1-chaos'
export const DURATION = 20
export const NEEDS = ['dash-m']
export const KEYFRAMES = [1.5, 5.2, 8.3, 10.8, 15.4, 17.0, 19.5]
const REC_AT = 8.8
const NOTES = [0.9, 1.6, 2.3, 2.6, 3.1, 3.7, 4.2, 4.6, 5.1, 5.5, 5.9, 6.2, 6.6, 6.9, 7.2, 7.5]
const BANNERS = [1.6, 3.1, 4.6, 6.2]
const VIBES = [2.0, 5.3]

const photoSvg = (seed) => `<svg viewBox="0 0 300 200" width="300" height="200"><defs><filter id="bl${seed}"><feGaussianBlur stdDeviation="9"/></filter></defs>
  <g filter="url(#bl${seed})"><rect width="300" height="200" fill="${['#9DB3CC', '#B9A68A', '#8EA6BD'][seed % 3]}"/><rect x="${40 + seed * 17 % 90}" y="60" width="150" height="110" fill="#6B5A44"/><rect y="150" width="300" height="50" fill="#5E6E58"/><circle cx="${200 - seed * 13 % 80}" cy="50" r="30" fill="#E9E2D3"/></g></svg>`
const memeSvg = (seed) => `<svg viewBox="0 0 300 220" width="300" height="220"><rect width="300" height="220" fill="${seed % 2 ? '#F2C6C2' : '#CFE3D0'}"/>
  <circle cx="150" cy="120" r="62" fill="${seed % 2 ? '#E39B93' : '#8DBA90'}"/><circle cx="128" cy="108" r="9" fill="#2B3A4C"/><circle cx="172" cy="108" r="9" fill="#2B3A4C"/><path d="M122 146 Q150 ${seed % 2 ? 128 : 166} 178 146" stroke="#2B3A4C" stroke-width="7" fill="none" stroke-linecap="round"/>
  <rect x="40" y="18" width="220" height="16" rx="8" fill="#fff"/><rect x="80" y="188" width="140" height="14" rx="7" fill="#fff"/></svg>`
const wave = (seed) => Array.from({ length: 22 }, (_, i) => `<i style="height:${8 + ((i * 37 + seed * 11) % 26)}px"></i>`).join('')

function chat(T) {
  const rows = T.v1.msgs.map(([who, kind, val], i) => {
    const mine = who === 'Andres'
    const body = kind === 'text' ? `<b class="m-txt">${esc(val)}</b>`
      : kind === 'voice' ? `<b class="m-voice"><span class="m-play"></span><span class="m-wave">${wave(i)}</span><span class="m-dur">${val}</span></b>`
      : kind === 'photo' ? `<b class="m-img">${photoSvg(i)}</b>` : `<b class="m-img">${memeSvg(i)}</b>`
    return `<div class="m-row${mine ? ' mine' : ''}">${mine ? '' : `<em>${esc(who)}</em>`}${body}</div>`
  }).join('')
  const banners = BANNERS.map((t, i) => {
    const [who, what] = T.v1.banners[i % T.v1.banners.length]
    return `<div class="m-banner" id="ban-${i}"><span class="m-dot"></span><b>${esc(T.v1.group)}</b><br>${esc(who)}: ${esc(what)}</div>`
  }).join('')
  return `<div class="ph-screen" id="chat">
          <div id="chat-col">${rows}</div>
          <div class="m-head"><span class="m-back">‹</span><span class="m-badge" id="badge">12</span><span class="m-ava"></span><span class="m-title">${esc(T.v1.group)}<small>${esc(T.v1.members)}</small></span></div>
          ${banners}
          <div id="thumb"></div>
          <div id="chat-off"></div>
        </div>`
}

export function compose(T, rec) {
  const close = { at: 8.0, x: 26, y: 46 } // back chevron, CSS px of the chat screen (390×844 scale)
  const tp = taps('tap', [close, ...rec.taps.map((t) => ({ ...t, at: REC_AT + t.t }))])
  const c1 = cap('cap-1', 0.3, 3.7, T.v1.cap1), c2 = cap('cap-2', 4.0, 3.9, T.v1.cap2), c3 = cap('cap-3', 9.2, 6.8, T.v1.order)
  const stop = bigLine('stop', 16, 2, T.v1.stop), end = endCard('end', 18, 2, T.common.free30, T.site)
  const css = `${phoneCss}
    #chat { background: #E9EDF2; }
    #chat-col { position: absolute; left: 0; top: 0; width: ${S.w}px; padding: 120px 18px 40px; box-sizing: border-box; }
    .m-row { display: flex; flex-direction: column; align-items: flex-start; margin: 0 0 16px; }
    .m-row.mine { align-items: flex-end; }
    .m-row em { font-style: normal; font-size: 17px; color: #6B7C8F; margin: 0 0 4px 10px; }
    .m-row b { font-weight: 400; background: #fff; border-radius: 22px; padding: 12px 18px; font-size: 24px; color: #1F2A36; }
    .m-row.mine b { background: #D7E3EF; }
    .m-voice { display: flex; align-items: center; gap: 10px; }
    .m-play { width: 0; height: 0; border-left: 18px solid #4A6582; border-top: 11px solid transparent; border-bottom: 11px solid transparent; }
    .m-wave { display: flex; align-items: center; gap: 3px; height: 36px; } .m-wave i { display: block; width: 4px; border-radius: 2px; background: #8FA3B8; }
    .m-dur { font-family: 'IBM Plex Mono', monospace; font-size: 18px; color: #6B7C8F; }
    .m-img { padding: 6px !important; } .m-img svg { display: block; width: 260px; height: auto; border-radius: 16px; }
    .m-head { position: absolute; left: 0; top: 0; width: ${S.w}px; height: 104px; background: #F7F9FB; display: flex; align-items: center; gap: 12px; padding: 30px 18px 0; box-sizing: border-box; border-bottom: 2px solid #DDE3EA; }
    .m-back { font-size: 54px; color: #4A6582; line-height: 1; margin-top: -8px; }
    .m-badge { min-width: 44px; height: 34px; border-radius: 17px; background: ${C.stale ?? '#B3261E'}; color: #fff; font: 400 20px/34px 'IBM Plex Mono', monospace; text-align: center; margin-left: -10px; }
    .m-ava { width: 50px; height: 50px; border-radius: 50%; background: #9DB3CC; }
    .m-title { font-size: 24px; font-weight: 500; color: #1F2A36; line-height: 1.15; } .m-title small { display: block; font-size: 17px; font-weight: 400; color: #6B7C8F; }
    .m-banner { position: absolute; left: 14px; top: 14px; width: ${S.w - 28}px; box-sizing: border-box; padding: 14px 18px 14px 50px; border-radius: 24px; background: rgba(250, 251, 253, .97); font-size: 21px; color: #1F2A36; opacity: 0; }
    .m-banner b { font-weight: 500; } .m-dot { position: absolute; left: 16px; top: 18px; width: 22px; height: 22px; border-radius: 6px; background: #9DB3CC; }
    #thumb { position: absolute; left: 300px; top: 600px; width: 90px; height: 130px; border-radius: 45px; background: ${C.skin}; opacity: 0; }
    #chat-off { position: absolute; inset: 0; background: #05101C; opacity: 0; }
    #stage { position: absolute; inset: 0; }
    /* the zoom lifts the light windshield behind the captions: give them a navy backing */
    .cap span { background: rgba(8, 33, 59, .9); padding: 10px 32px 16px; border-radius: 28px; }`
  const NOTE_JS = JSON.stringify(NOTES)
  const body = `
      <div id="stage" class="full">
        <div class="full">${carScene()}</div>
        ${phone('p', `${chat(T)}
        <video id="rec" class="clip ph-screen" src="assets/rec.mp4" muted playsinline data-start="${REC_AT}" data-duration="${(16.2 - REC_AT).toFixed(2)}" data-track-index="3"></video>`, { skin: true })}
        ${tp.html}
      </div>
      ${c1.html}
      ${c2.html}
      ${c3.html}
      ${stop.html}
      ${end.html}`
  const js = `
      // chat: the thumb scrolls up and down looking for one photo
      const col = '#chat-col';
      tl.fromTo(col, { y: -1500 }, { y: -700, duration: 1.3, ease: E }, 0.5);
      tl.to(col, { y: -1350, duration: 1.1, ease: E }, 2.1);
      tl.to(col, { y: -350, duration: 1.4, ease: E }, 3.5);
      tl.to(col, { y: -1100, duration: 1.2, ease: E }, 5.2);
      tl.to(col, { y: -500, duration: 1.0, ease: E }, 6.7);
      [[0.4, 0.5, 1.8, 'up'], [2.0, 2.1, 3.2, 'down'], [3.4, 3.5, 4.9, 'up'], [5.1, 5.2, 6.4, 'down'], [6.6, 6.7, 7.7, 'up']].forEach(([a, b, c, dir]) => {
        tl.fromTo('#thumb', { opacity: 0, y: dir === 'up' ? -120 : 160 }, { opacity: 0.95, y: dir === 'up' ? -120 : 160, duration: 0.1, ease: 'none' }, a);
        tl.to('#thumb', { y: dir === 'up' ? 200 : -160, duration: c - b, ease: E }, b);
        tl.to('#thumb', { opacity: 0, duration: 0.15, ease: 'none' }, c);
      });
      // unread counter grows with every notification
      const notes = ${NOTE_JS};
      const badge = document.getElementById('badge');
      const cnt = { v: 0 };
      tl.fromTo(cnt, { v: 0 }, { v: 8, duration: 8, ease: 'none', onUpdate: () => { badge.textContent = String(12 + notes.filter((n) => n <= cnt.v).length * 3); } }, 0);
      ${BANNERS.map((t, i) => `tl.fromTo('#ban-${i}', { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: 0.25, ease: E }, ${t});
      tl.to('#ban-${i}', { opacity: 0, y: -40, duration: 0.25, ease: E }, ${t + 0.9});`).join('\n      ')}
      tl.fromTo('#p-hb, #p-hf', { x: 0 }, { x: 6, duration: 0.08, ease: 'none', yoyo: true, repeat: 5 }, ${VIBES[0]});
      tl.fromTo('#p-hb, #p-hf', { x: 0 }, { x: 6, duration: 0.08, ease: 'none', yoyo: true, repeat: 5 }, ${VIBES[1]});
      // 8 s: the owner closes the chat; the screen goes dark
      tl.to(col, { x: ${S.w}, duration: 0.35, ease: E }, 8.05);
      tl.fromTo('#chat-off', { opacity: 0 }, { opacity: 1, duration: 0.3, ease: E }, 8.15);
      tl.fromTo('#rec', { opacity: 0 }, { opacity: 1, duration: 0.3, ease: E }, ${REC_AT});
      // order: slow push to «Needs attention», back for the tap, then to the issue
      tl.fromTo('#stage', { scale: 1 }, { scale: 1.3, duration: 2.0, ease: E, transformOrigin: '540px 760px' }, 9.3);
      tl.to('#stage', { scale: 1.06, duration: 0.6, ease: E, transformOrigin: '540px 760px' }, ${(REC_AT + rec.taps[0].t - 0.75).toFixed(2)});
      tl.to('#stage', { scale: 1.28, duration: 1.0, ease: E, transformOrigin: '540px 860px' }, ${(REC_AT + rec.marks['scroll-issues'] + 0.4).toFixed(2)});
      tl.to('#stage', { scale: 1.0, opacity: 0.0, duration: 0.3, ease: E }, 15.9);
      ${tp.js}
      ${c1.js}
      ${c2.js}
      ${c3.js}
      ${stop.js}
      ${end.js}`
  return page({ lang: T.lang, duration: DURATION, css, body, js })
}

export function sound(rec) {
  return {
    duration: DURATION,
    musicGain: 0.5,
    music: {
      bpm: 120,
      sections: [
        { from: 0, to: 8.5, mood: 'tense', drums: 0.9 },
        { from: 8.5, to: REC_AT, mood: 'silence' },
        { from: REC_AT, to: 12.8, mood: 'light', drums: 0.4 },
        { from: 12.8, to: DURATION, mood: 'light', drums: 0.9 },
      ],
      swells: [16],
    },
    cut: { at: 8.5, for: REC_AT - 8.5 },
    events: [
      ...NOTES.map((t, i) => ({ t, sfx: 'notification', gain: 0.22 + (i % 3) * 0.05, rate: [1, 1.12, 0.92, 1.25][i % 4], pan: [-0.4, 0.3, 0, 0.5][i % 4] })),
      ...VIBES.map((t) => ({ t, sfx: 'vibrate', gain: 0.5 })),
      { t: 8.0, sfx: 'click-soft', gain: 0.5 },
      ...rec.taps.map((t) => ({ t: REC_AT + t.t, sfx: 'click-soft', gain: 0.5 })),
      { t: 16, sfx: 'whoosh-short', gain: 0.2 },
    ],
    fadeOut: 0.8,
  }
}
