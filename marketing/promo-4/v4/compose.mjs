// Promo 4 «How my day works» (45–60 s): 16:9 for LinkedIn and the site, plus a
// 9:16 cut with the same voice. Built with HyperFrames like the others.
//
// One real take per device (day-d 1440×900, day-m 390×844) is cut into the
// script's beats; the voice is the clock. Voice: draft TTS lines (voice/tts-<lang>)
// or the founder's recording (--voice founder), split at its pauses.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { C, logo } from '../shared/art.mjs'
import { esc } from '../shared/html.mjs'
import { page } from '../shared/page.mjs'
import { decode } from '../audio/mix.mjs'
import { SR, writeWav } from '../audio/synth.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
export const NAME = '4-day'
export const VARIANTS = ['16x9', '9x16']
export const NEEDS = ['day-d', 'day-m', 'worker', 'client-m']
/** Where each line may start at the earliest (film seconds); the founder records to these. */
export const SLOTS = [0.6, 7.5, 11.5, 18.6, 25.8, 34.5]
const SEG = { A: [0, 7.0], B: [7.0, 11.0], C: [11.0, 18.2], D: [18.2, 25.5], E1: [25.5, 29.5], E2: [29.5, 34.2] }

// ---- voice -------------------------------------------------------------------
function speechSegments(wav) {
  const err = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'silencedetect=n=-38dB:d=0.45', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const starts = [...err.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1])
  const ends = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1])
  const total = +(err.match(/Duration: (\d+):(\d+):([\d.]+)/) ?? []).slice(1).reduce((a, x, i) => a + x * [3600, 60, 1][i], 0)
  const segs = []
  let cur = 0
  if (starts[0] === 0 || (starts.length && starts[0] < 0.05)) { cur = ends[0]; starts.shift(); ends.shift() }
  for (let i = 0; i < starts.length; i++) { if (starts[i] - cur > 0.15) segs.push([cur, starts[i]]); cur = ends[i] ?? total }
  if (total - cur > 0.15) segs.push([cur, total])
  return segs
}

/** Builds out/build/4-day-<lang>.voice.wav and returns the line timings. */
export function prepare(T, opts, lang) {
  const lines = T.v4.lines
  const clips = []
  if (opts.voice === 'founder') {
    const src = join(ROOT, `founder-voice.${lang}.wav`)
    if (!existsSync(src)) throw new Error(`--voice founder: ${src} is missing (README, "Founder voice")`)
    const clean = join(ROOT, `out/build/founder-${lang}.clean.wav`)
    mkdirSync(join(ROOT, 'out/build'), { recursive: true })
    execFileSync('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'error', '-i', src, '-af',
      'highpass=f=80,afftdn=nf=-25,acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2,loudnorm=I=-16:TP=-2:LRA=7', '-ar', String(SR), '-ac', '1', clean])
    const segs = speechSegments(clean)
    if (segs.length !== lines.length) throw new Error(`founder-voice.${lang}.wav: found ${segs.length} phrases, expected ${lines.length}. Leave a pause of at least 0.5 s between lines and none inside a line.`)
    const all = decode(clean)
    for (const [a, b] of segs) clips.push(all.L.slice(Math.floor(Math.max(0, a - 0.08) * SR), Math.ceil((b + 0.12) * SR)))
  } else {
    for (let i = 1; i <= lines.length; i++) {
      const f = join(ROOT, `voice/tts-${lang}/line-${String(i).padStart(2, '0')}.wav`)
      if (!existsSync(f)) throw new Error(`${f} is missing: run audio/tts.py (README)`)
      clips.push(decode(f).L)
    }
  }
  const timing = []
  let prevEnd = 0
  clips.forEach((c, i) => {
    const start = Math.max(SLOTS[i], prevEnd + 0.4)
    const end = start + c.length / SR
    timing.push({ start, end, text: lines[i].text })
    prevEnd = end
  })
  const duration = +Math.min(60, Math.max(45, prevEnd + 3.2)).toFixed(2)
  const L = new Float32Array(Math.ceil(duration * SR))
  clips.forEach((c, i) => { const o = Math.floor(timing[i].start * SR); for (let k = 0; k < c.length && o + k < L.length; k++) L[o + k] = c[k] })
  const voiceWav = join(ROOT, `out/build/4-day-${lang}.voice.wav`)
  writeWav(voiceWav, L, L)
  const cues = subtitles(timing)
  writeFileSync(join(ROOT, `out/4-day-${lang}.srt`), srt(cues))
  return { timing, cues, duration, voiceWav }
}

// ---- subtitles: ≤ 7 words a cue, ≥ 1.8 s on screen -------------------------------
function chunks(text) {
  // greedy: at most 7 words (a lone dash is not a word), a sentence end closes a cue
  const words = text.split(/\s+/), out = []
  let cur = []
  const count = (ws) => ws.filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  for (const w of words) {
    if (count([...cur, w]) > 7) {
      // prefer to break after a dash, so a cue holds a whole phrase
      const d = cur.lastIndexOf('—')
      if (d > 0) { out.push(cur.slice(0, d + 1).join(' ')); cur = cur.slice(d + 1) } else { out.push(cur.join(' ')); cur = [] }
    }
    cur.push(w)
    if (/[.!?]$/.test(w) && count(cur) >= 2) { out.push(cur.join(' ')); cur = [] }
  }
  if (cur.length) out.push(cur.join(' '))
  return out
}
function subtitles(timing) {
  const cues = []
  timing.forEach((line, li) => {
    const parts = chunks(line.text)
    const total = parts.reduce((a, p) => a + p.length, 0)
    const limit = (timing[li + 1]?.start ?? line.end + 3) - 0.05
    let t = line.start
    parts.forEach((p, i) => {
      let end = i === parts.length - 1 ? line.end + 0.3 : t + ((line.end - line.start) * p.length) / total
      end = Math.min(Math.max(end, t + 1.8), limit)
      cues.push({ start: +t.toFixed(2), end: +end.toFixed(2), text: p })
      t = end
    })
  })
  return cues
}
const stamp = (s) => { const ms = Math.round(s * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}` }
const srt = (cues) => cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n')


/** The take cut into the script's segments: film second <-> recording second. */
function cut(rec) {
  const tap = (label) => rec.taps.find((t) => t.label === label)
  const m = rec.marks
  // film segment → recording time at its start, playback rate
  const lenA = tap('tartu').t - 0.3
  const plan = [
    ['A', 0, lenA / (SEG.A[1] - SEG.A[0])],
    ['B', tap('tartu').t - 0.3, 1],
    ['C', tap('elva').t - 0.3, 1],
    ['D', m.voru - 0.1, 1],
    ['E1', m.links, 1],
  ]
  const filmOf = (r) => { for (const [k, from, rate] of plan) { const [a, b] = SEG[k]; const f = a + (r - from) / rate; if (f >= a && f < b) return f } return null }
  return { tap, m, plan, filmOf }
}

// ---- picture -----------------------------------------------------------------
export function compose(T, data, opts, variant, prep) {
  const wide = variant === '16x9'
  const W = wide ? 1920 : 1080, H = wide ? 1080 : 1920
  const rec = wide ? data['day-d'] : data['day-m']
  const src = wide ? 'assets/day-d.mp4' : 'assets/day-m.mp4'
  // the recording's box on the canvas and its CSS-px scale
  const V = wide ? { x: 240, y: 24, w: 1440, h: 900, k: 1 } : { x: 332, y: 200, w: 416, h: 900, k: 416 / 390 }
  const at = (x, y) => [V.x + x * V.k, V.y + y * V.k]
  const { tap, m, plan, filmOf } = cut(rec)
  const videos = plan.map(([k, from, rate]) => {
    const [a, b] = SEG[k]
    return `<video id="v-${k}" class="clip" src="${src}" muted playsinline data-start="${a}" data-duration="${(b - a + (k === 'E1' ? 0.3 : 0)).toFixed(2)}" data-media-start="${from.toFixed(3)}"${rate !== 1 ? ` data-playback-rate="${rate.toFixed(3)}"` : ''} data-track-index="2" style="position:absolute;left:${V.x}px;top:${V.y}px;width:${V.w}px;height:${V.h}px;object-fit:cover;border-radius:${wide ? 14 : 44}px"></video>`
  }).join('\n          ')
  const tapList = rec.taps.map((t) => ({ ...t, at: filmOf(t.t) })).filter((t) => t.at != null)
  const ring = wide ? 76 : 120
  const taps = tapList.map((t, i) => { const [x, y] = at(t.x, t.y); return `<div id="tap-${i}" class="clip tap" data-start="${t.at.toFixed(3)}" data-duration="0.6" data-track-index="9" style="left:${(x - ring / 2).toFixed(1)}px;top:${(y - ring / 2).toFixed(1)}px;width:${ring}px;height:${ring}px"><i></i></div>` }).join('\n          ')
  const tapJs = tapList.map((t, i) => `tl.fromTo('#tap-${i} i', { scale: 0.35, opacity: 0.9 }, { scale: 1.5, opacity: 0, duration: 0.55, ease: 'power2.out' }, ${t.at.toFixed(3)});`).join('\n      ')
  // gentle zooms onto what the voice talks about
  const z = (t0, t1, label, scale) => { const tp = tap(label); const [ox, oy] = at(tp.x, tp.y); return `tl.to('#cam', { scale: ${scale}, duration: 0.8, ease: E, transformOrigin: '${ox.toFixed(0)}px ${oy.toFixed(0)}px' }, ${t0.toFixed(2)});\n      tl.to('#cam', { scale: 1, duration: 0.7, ease: E }, ${t1.toFixed(2)});` }
  const attn = wide ? [V.x + 700, V.y + 95] : [V.x + 195 * V.k, V.y + 230 * V.k]
  const zooms = [
    `tl.fromTo('#cam', { scale: 1 }, { scale: ${wide ? 1.35 : 1.25}, duration: 1.2, ease: E, transformOrigin: '${attn[0].toFixed(0)}px ${attn[1].toFixed(0)}px' }, 2.2);\n      tl.to('#cam', { scale: 1, duration: 0.8, ease: E }, 5.6);`,
    z(filmOf(tap('issue-open').t) + 0.9, SEG.C[1] - 0.8, 'issue-open', wide ? 1.4 : 1.2),
    z(filmOf(tap('confirm').t) - 1.4, SEG.D[1] - 0.8, 'confirm', wide ? 1.45 : 1.25),
  ].join('\n      ')

  // E2: the worker's and the client's own phones, side by side
  const ph = wide ? { h: 820, y: 60, xs: [560, 980] } : { h: 760, y: 250, xs: [170, 585] }
  ph.w = Math.round((ph.h * 390) / 844)
  const phoneBox = (id, file, from, x) => `<div class="mini" style="left:${x - 14}px;top:${ph.y - 14}px;width:${ph.w + 28}px;height:${ph.h + 28}px"></div>
          <video id="${id}" class="clip" src="${file}" muted playsinline data-start="${SEG.E2[0]}" data-duration="${(SEG.E2[1] - SEG.E2[0] + 0.3).toFixed(2)}" data-media-start="${from}" data-track-index="3" style="position:absolute;left:${x}px;top:${ph.y}px;width:${ph.w}px;height:${ph.h}px;object-fit:cover;border-radius:${wide ? 34 : 30}px"></video>`

  const end = prep.timing[prep.timing.length - 1].end
  const sub = wide ? { top: 948, size: 46, w: 1700 } : { top: 1230, size: 56, w: 860 }
  const cues = prep.cues.map((c, i) => `<div id="cue-${i}" class="clip cue" data-start="${c.start}" data-duration="${(c.end - c.start).toFixed(2)}" data-track-index="6"><span>${esc(c.text)}</span></div>`).join('\n      ')
  const css = `
      .tap { position: absolute; z-index: 5; } .tap i { position: absolute; inset: 0; border-radius: 50%; background: rgba(11, 42, 74, .28); border: ${wide ? 4 : 5}px solid #fff; box-sizing: border-box; }
      #view { position: absolute; left: 0; top: 0; width: ${W}px; height: ${wide ? 940 : 1180}px; overflow: hidden; }
      #cam { position: absolute; inset: 0; }
      .mini { position: absolute; border-radius: ${wide ? 46 : 42}px; background: ${C.deep}; }
      ${wide ? '' : `#frame { position: absolute; left: ${V.x - 20}px; top: ${V.y - 20}px; width: ${V.w + 40}px; height: ${V.h + 40}px; border-radius: 62px; background: ${C.deep}; }`}
      .cue { position: absolute; left: ${(W - sub.w) / 2}px; width: ${sub.w}px; top: ${sub.top}px; text-align: center; color: #fff; font-weight: 500; font-size: ${sub.size}px; line-height: 1.2; text-wrap: balance; z-index: 50; }
      #fin { position: absolute; inset: 0; background: ${C.navy}; }
      #fin .lg { position: absolute; left: 0; width: ${W}px; top: ${wide ? 330 : 640}px; text-align: center; }
      #fin .ln { position: absolute; left: 0; width: ${W}px; top: ${wide ? 520 : 860}px; text-align: center; color: #fff; font-weight: 500; font-size: ${wide ? 64 : 76}px; }
      #fin .st { position: absolute; left: 0; width: ${W}px; top: ${wide ? 630 : 990}px; text-align: center; color: ${C.inverseMuted}; font-size: ${wide ? 46 : 52}px; }`
  const body = `
      <div id="view">
        <div id="cam">
          ${wide ? '' : '<div id="frame"></div>'}
          ${videos}
          ${taps}
        </div>
        <div id="e2" class="full" style="background:${C.navy}">
          ${phoneBox('v-worker', 'assets/worker.mp4', 2.2, ph.xs[0])}
          ${phoneBox('v-client', 'assets/client-m.mp4', 1.5, ph.xs[1])}
        </div>
      </div>
      <div id="fin" class="clip" data-start="${SEG.E2[1]}" data-duration="${(prep.duration - SEG.E2[1]).toFixed(2)}" data-track-index="8">
        <div class="lg">${logo(wide ? 120 : 110)}</div>
        <div class="ln">${esc(T.common.free30)}</div>
        <div class="st">${esc(T.site)}</div>
      </div>
      ${cues}`
  const js = `
      ${zooms}
      ${tapJs}
      tl.fromTo('#e2', { opacity: 0 }, { opacity: 1, duration: 0.35, ease: E }, ${SEG.E2[0] - 0.15});
      tl.fromTo('#e2 .mini, #e2 video', { y: 60 }, { y: 0, duration: 0.4, ease: E, stagger: 0.05 }, ${SEG.E2[0] - 0.15});
      tl.fromTo('#fin', { opacity: 0 }, { opacity: 1, duration: 0.4, ease: E }, ${SEG.E2[1]});
      tl.fromTo('#fin .lg', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: E }, ${SEG.E2[1] + 0.1});
      // the line and the address come after the voice: never more than 7 words with a subtitle
      tl.fromTo('#fin .ln', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: E }, ${(end + 0.35).toFixed(2)});
      tl.fromTo('#fin .st', { opacity: 0 }, { opacity: 1, duration: 0.4, ease: E }, ${(end + 0.45).toFixed(2)});
      ${prep.cues.map((c, i) => `tl.fromTo('#cue-${i} span', { opacity: 0 }, { opacity: 1, duration: 0.2, ease: E }, ${c.start});`).join('\n      ')}`
  return page({ lang: T.lang, duration: prep.duration, w: W, h: H, css, body, js })
}

export function keyframes(prep) {
  return [2.0, 9.5, 16.8, 23.8, 27.5, 32.0, prep.timing[5].start + 2, prep.duration - 0.5]
}

export function sound(data, T, opts, variant, prep) {
  const rec = variant === '16x9' ? data['day-d'] : data['day-m']
  return {
    duration: prep.duration,
    musicGain: 0.42,
    voice: prep.voiceWav,
    voiceGain: 1,
    duckDb: -11,
    music: { bpm: 96, sections: [{ from: 0, to: prep.duration, mood: 'calm' }] },
    events: [
      ...rec.taps.map((t) => ({ t: cut(rec).filmOf(t.t), sfx: 'click-soft', gain: 0.4 })).filter((e) => e.t != null),
      { t: cut(rec).filmOf(rec.marks.confirmed) ?? SEG.D[0] + 5, sfx: 'ping', gain: 0.3 },
      { t: SEG.E2[0] - 0.15, sfx: 'whoosh-short', gain: 0.12 },
      { t: SEG.E2[1], sfx: 'whoosh-short', gain: 0.1, rate: 0.9 },
    ],
    fadeOut: 0.8,
  }
}
