// Places music, effects and an optional voice on one stereo 48 kHz track.
// Loudness is set afterwards by ffmpeg loudnorm (build.mjs), not here.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Bus, SR, renderMusic, writeWav } from './synth.mjs'

const TAU = Math.PI * 2
const SFX_DIR = fileURLToPath(new URL('../assets/sfx/', import.meta.url))
const FRAME = 1 / 30

/** Decodes any audio file to stereo float arrays at 48 kHz. */
export function decode(path) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 })
  const f = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const n = f.length / 2, L = new Float32Array(n), R = new Float32Array(n)
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1] }
  return { L, R }
}

// --- synthesised effects (no samples) ---------------------------------------
let seed = 11
const noise = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
function mono(n, fn) { const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = fn(i / SR); return { L, R: L } }

export const SYNTH = {
  // Phone camera shutter: two short filtered clicks 70 ms apart.
  shutter: () => {
    let lp = 0
    return mono(Math.floor(0.16 * SR), (s) => {
      const hit = (t0) => (s >= t0 ? Math.exp(-(s - t0) * 120) : 0)
      lp += 0.45 * (noise() - lp)
      return lp * (hit(0) + 0.7 * hit(0.07)) * 0.9 + Math.sin(TAU * 1800 * s) * hit(0) * 0.08
    })
  },
  // Phone vibration on a table/seat: 160 Hz buzz in two pulses.
  vibrate: () => mono(Math.floor(0.9 * SR), (s) => {
    const on = (s < 0.35 || (s > 0.5 && s < 0.85)) ? 1 : 0
    const edge = Math.min(1, (s % 0.5) * 60, (0.35 - (s % 0.5)) * 60)
    return on * Math.max(0, edge) * (Math.sin(TAU * 160 * s) * 0.5 + Math.sign(Math.sin(TAU * 160 * s)) * 0.12) * 0.5
  }),
  // Generic ringtone: soft marimba-like two-note figure, repeated twice (no brand melody).
  ring: () => {
    const notes = [[0, 76], [0.16, 79], [0.32, 84], [0.48, 79], [0.9, 76], [1.06, 79], [1.22, 84], [1.38, 79]]
    return mono(Math.floor(1.9 * SR), (s) => {
      let v = 0
      for (const [t0, m] of notes) if (s >= t0) {
        const d = s - t0, f = 440 * 2 ** ((m - 69) / 12)
        v += (Math.sin(TAU * f * d) + 0.3 * Math.sin(TAU * f * 4 * d) * Math.exp(-d * 30)) * Math.exp(-d * 9)
      }
      return v * 0.3
    })
  },
}

/**
 * opts: { duration, music: renderMusic spec | null, musicGain,
 *         events: [{ t, sfx: 'click-soft' | SYNTH key | file, gain, rate? }],
 *         voice: wav path | null, voiceGain, duckDb (negative), fadeOut, out }
 */
export function mix(opts) {
  const n = Math.ceil(opts.duration * SR)
  const bus = new Bus(n)
  const musicGain = opts.musicGain ?? 0.5
  if (opts.music) {
    const m = renderMusic({ ...opts.music, duration: opts.duration })
    // ducking envelope from the voice, smoothed (attack 60 ms, release 350 ms)
    let duck = null
    let voice = null
    if (opts.voice && existsSync(opts.voice)) {
      voice = decode(opts.voice)
      duck = new Float32Array(n).fill(1)
      const target = 10 ** ((opts.duckDb ?? -11) / 20)
      let env = 0, g = 1
      const atk = Math.exp(-1 / (0.06 * SR)), rel = Math.exp(-1 / (0.35 * SR))
      for (let i = 0; i < n; i++) {
        const i0 = i - Math.floor((opts.voiceStart ?? 0) * SR)
        const x = i0 >= 0 && i0 < voice.L.length ? Math.abs(voice.L[i0]) : 0
        env = Math.max(x, env * 0.9995)
        const want = env > 0.02 ? target : 1
        g = want < g ? want + (g - want) * atk : want + (g - want) * rel
        duck[i] = g
      }
    }
    for (let i = 0; i < n; i++) { const g = musicGain * (duck ? duck[i] : 1); bus.add(i, m.L[i] * g, m.R[i] * g) }
    if (voice) {
      const vs = Math.floor((opts.voiceStart ?? 0) * SR), vg = opts.voiceGain ?? 1
      for (let i = 0; i < voice.L.length; i++) bus.add(vs + i, voice.L[i] * vg, voice.R[i] * vg)
    }
  }
  const cache = new Map()
  for (const e of opts.events ?? []) {
    let clip = cache.get(e.sfx)
    if (!clip) {
      clip = SYNTH[e.sfx] ? SYNTH[e.sfx]() : decode(e.sfx.includes('/') || e.sfx.includes('\\') ? e.sfx : `${SFX_DIR}${e.sfx}.mp3`)
      cache.set(e.sfx, clip)
    }
    const rate = e.rate ?? 1
    // the sound peaks one frame after its picture (light before sound)
    const i0 = Math.floor((e.t + FRAME) * SR), g = e.gain ?? 0.5, pan = e.pan ?? 0
    const len = Math.floor(clip.L.length / rate)
    for (let i = 0; i < len; i++) {
      const p = i * rate, j = Math.floor(p), fr = p - j
      const l = clip.L[j] + (clip.L[j + 1] ?? 0) * fr - clip.L[j] * fr
      const r = clip.R[j] + (clip.R[j + 1] ?? 0) * fr - clip.R[j] * fr
      bus.add(i0 + i, l * g * (1 - Math.max(0, pan)), r * g * (1 + Math.min(0, pan)))
    }
  }
  // fade out
  const fo = Math.floor((opts.fadeOut ?? 0.8) * SR)
  for (let i = 0; i < fo; i++) { const g = Math.cos((i / fo) * Math.PI / 2); bus.L[n - fo + i] *= g; bus.R[n - fo + i] *= g }
  // short fades around silences are the music's own; a hard cut (opts.cutAt) drops everything for opts.cutFor seconds
  if (opts.cut) {
    const a = Math.floor(opts.cut.at * SR), b = Math.floor((opts.cut.at + opts.cut.for) * SR), ramp = Math.floor(0.012 * SR)
    for (let i = a - ramp; i < b + ramp && i < n; i++) {
      if (i < 0) continue
      const g = i < a ? (a - i) / ramp : i >= b ? (i - b) / ramp : 0
      bus.L[i] *= g; bus.R[i] *= g
    }
  }
  writeWav(opts.out, bus.L, bus.R)
  return opts.out
}
