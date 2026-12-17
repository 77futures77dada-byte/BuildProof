// Own music for the promos: no samples, no third-party tracks. Stereo 48 kHz.
//
// A piece is a list of sections; each section has a mood that picks its
// instruments, chords and groove:
//   tense — minor, muted pulse bass in eighths, ticking hats, close dissonant pad
//   light — major, electric piano arpeggio, round bass, soft kick/clap groove
//   calm  — major, pad and sparse piano only (under a voice)
//   silence
// Times are in seconds; beats are counted from 0 so section edges can sit on beats.
import { writeFileSync } from 'node:fs'

export const SR = 48000
const TAU = Math.PI * 2
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12)

// Seeded noise: the same file on every build.
function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1 }

export class Bus {
  constructor(len) { this.L = new Float32Array(len); this.R = new Float32Array(len) }
  add(i, l, r = l) { if (i >= 0 && i < this.L.length) { this.L[i] += l; this.R[i] += r } }
}

// --- voices -------------------------------------------------------------
function epiano(bus, t, dur, midi, vel, pan = 0) {
  const f = midiHz(midi), n = Math.floor((dur + 1.2) * SR), i0 = Math.floor(t * SR)
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4)
  for (let k = 0; k < n; k++) {
    const s = k / SR
    const rel = s > dur ? Math.exp(-(s - dur) * 9) : 1
    const env = Math.exp(-s * 2.2) * rel * Math.min(1, s * 400)
    const idx = 1.6 * Math.exp(-s * 7) + 0.25
    const v = Math.sin(TAU * f * s + idx * Math.sin(TAU * f * s)) * 0.8 + Math.sin(TAU * f * 2.001 * s) * 0.12 * Math.exp(-s * 5)
    const y = v * env * vel
    bus.add(i0 + k, y * gl, y * gr)
  }
}

function pad(bus, t, dur, midis, vel, cutoff = 1600, seed = 3) {
  const i0 = Math.floor(t * SR), n = Math.floor((dur + 0.8) * SR), r = rng(seed)
  const det = [-0.11, 0, 0.09]
  const oscs = []
  for (const m of midis) for (const d of det) oscs.push({ f: midiHz(m + d), ph: (r() + 1) / 2, pan: d * 6 })
  let lpL = 0, lpL2 = 0, lpR = 0, lpR2 = 0
  const a = 1 - Math.exp(-TAU * cutoff / SR)
  for (let k = 0; k < n; k++) {
    const s = k / SR
    const env = Math.min(1, s / 0.35) * (s > dur ? Math.exp(-(s - dur) * 5) : 1)
    let l = 0, rr = 0
    for (const o of oscs) {
      o.ph += o.f / SR; if (o.ph >= 1) o.ph -= 1
      const saw = 2 * o.ph - 1
      l += saw * (1 - o.pan) ; rr += saw * (1 + o.pan)
    }
    lpL += a * (l - lpL); lpL2 += a * (lpL - lpL2)
    lpR += a * (rr - lpR); lpR2 += a * (lpR - lpR2)
    const g = env * vel / oscs.length
    bus.add(i0 + k, lpL2 * g, lpR2 * g)
  }
}

function bass(bus, t, dur, midi, vel, bright = 0.25) {
  const f = midiHz(midi), i0 = Math.floor(t * SR), n = Math.floor((dur + 0.08) * SR)
  for (let k = 0; k < n; k++) {
    const s = k / SR
    const env = Math.min(1, s * 300) * (s > dur ? Math.exp(-(s - dur) * 60) : Math.exp(-s * 1.2))
    let v = Math.sin(TAU * f * s) + bright * Math.sin(TAU * 2 * f * s) * Math.exp(-s * 6) + 0.12 * Math.sin(TAU * 3 * f * s)
    v = Math.tanh(v * 1.4) * env * vel
    bus.add(i0 + k, v)
  }
}

function kick(bus, t, vel) {
  const i0 = Math.floor(t * SR), n = Math.floor(0.42 * SR)
  let ph = 0
  for (let k = 0; k < n; k++) {
    const s = k / SR
    const f = 48 + 95 * Math.exp(-s * 30)
    ph += f / SR
    const v = Math.sin(TAU * ph) * Math.exp(-s * 7.5) + (s < 0.004 ? 0.4 * (1 - s / 0.004) : 0)
    bus.add(i0 + k, Math.tanh(v * 1.3) * vel)
  }
}

function clap(bus, t, vel, seed) {
  const r = rng(seed), i0 = Math.floor(t * SR), n = Math.floor(0.3 * SR)
  let hp = 0, prev = 0, bp = 0
  for (let k = 0; k < n; k++) {
    const s = k / SR
    const x = r()
    hp = 0.9 * (hp + x - prev); prev = x
    bp += 0.35 * (hp - bp)
    const burst = s < 0.03 ? (Math.floor(s / 0.01) % 2 ? 0.6 : 1) : 1
    const env = Math.exp(-s * 18) * burst
    const body = Math.sin(TAU * 190 * s) * Math.exp(-s * 30) * 0.35
    const y = (bp * 0.9 + body) * env * vel
    bus.add(i0 + k, y * 0.95, y)
  }
}

function hat(bus, t, vel, seed, open = false) {
  const r = rng(seed), i0 = Math.floor(t * SR), n = Math.floor((open ? 0.22 : 0.06) * SR)
  let prev = 0, hp = 0
  for (let k = 0; k < n; k++) {
    const s = k / SR, x = r()
    hp = 0.6 * (hp + x - prev); prev = x
    const y = hp * Math.exp(-s * (open ? 14 : 70)) * vel
    bus.add(i0 + k, y * 0.8, y)
  }
}

function swell(bus, t, dur, vel, seed) {
  // Filtered noise rising into a section change (a soft «whoosh» made of air).
  const r = rng(seed), i0 = Math.floor(t * SR), n = Math.floor(dur * SR)
  let lp = 0
  for (let k = 0; k < n; k++) {
    const p = k / n
    const a = 1 - Math.exp(-TAU * (300 + 5000 * p * p) / SR)
    lp += a * (r() - lp)
    const y = lp * p * p * vel
    bus.add(i0 + k, y, -y * 0.2 + y * 0.8)
  }
}

// --- effects --------------------------------------------------------------
function reverb(L, R, wet = 0.25, size = 0.84) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((d) => Math.floor(d * SR / 44100))
  const aps = [556, 441, 341, 225].map((d) => Math.floor(d * SR / 44100))
  const run = (x, spread) => {
    const out = new Float32Array(x.length)
    for (const d0 of combs) {
      const d = d0 + spread, buf = new Float32Array(d); let idx = 0, filt = 0
      for (let i = 0; i < x.length; i++) {
        const y = buf[idx]; filt = y * 0.7 + filt * 0.3
        buf[idx] = x[i] * 0.015 + filt * size; idx = (idx + 1) % d; out[i] += y
      }
    }
    for (const d0 of aps) {
      const d = d0 + spread, buf = new Float32Array(d); let idx = 0
      for (let i = 0; i < out.length; i++) { const b = buf[idx]; const y = -out[i] + b; buf[idx] = out[i] + b * 0.5; idx = (idx + 1) % d; out[i] = y }
    }
    return out
  }
  const wl = run(L, 0), wr = run(R, 23)
  for (let i = 0; i < L.length; i++) { L[i] += wl[i] * wet; R[i] += wr[i] * wet }
}

// --- harmony ----------------------------------------------------------------
const CHORDS = {
  // D major: I – vi – IV – V (add9 colours)
  light: [[50, [62, 66, 69, 76]], [47, [59, 62, 66, 71]], [43, [59, 62, 67, 74]], [45, [61, 64, 69, 76]]],
  // D minor, close and unresolved: i – VI – iv – V(sus)
  tense: [[38, [62, 65, 69, 76]], [46, [62, 65, 70, 74]], [43, [62, 67, 70, 74]], [45, [62, 64, 69, 73]]],
  calm: [[50, [62, 66, 69, 73]], [43, [59, 62, 67, 71]], [47, [59, 62, 66, 69]], [45, [57, 61, 64, 69]]],
}

/**
 * spec: { bpm, duration, sections: [{ from, to, mood, drums?: 0..1 }], swells?: [t], seed? }
 * Returns { L, R } normalised to −1 dBFS peak before mastering.
 */
export function renderMusic(spec) {
  const { bpm, duration } = spec
  const beat = 60 / bpm, bar = beat * 4
  const len = Math.ceil((duration + 2) * SR)
  const dry = new Bus(len), wet = new Bus(len), drums = new Bus(len), low = new Bus(len)
  const kicks = []
  let seed = spec.seed ?? 7
  for (const sec of spec.sections) {
    if (sec.mood === 'silence') continue
    const prog = CHORDS[sec.mood]
    // beats count from the section start, so a section may begin off the grid (after a cut)
    for (let b = 0; sec.from + b * beat < sec.to - 1e-6; b++) {
      const t = sec.from + b * beat, barIdx = Math.floor(b / 4), inBar = b % 4
      const [root, notes] = prog[barIdx % prog.length]
      const nextEdge = Math.min(sec.to, sec.from + (barIdx + 1) * bar)
      const d = sec.drums ?? 0
      if (inBar === 0) {
        const chordDur = nextEdge - t
        if (sec.mood === 'tense') pad(wet, t, chordDur, notes, 0.22, 1100, seed++)
        else pad(wet, t, chordDur, notes, sec.mood === 'calm' ? 0.2 : 0.16, sec.mood === 'calm' ? 1400 : 2200, seed++)
      }
      if (sec.mood === 'light') {
        // eighth-note arpeggio, up and back
        const order = [0, 1, 2, 3, 2, 1, 3, 2]
        for (let e = 0; e < 2; e++) {
          const te = t + e * beat / 2
          if (te >= sec.to) break
          const n = notes[order[(inBar * 2 + e) % order.length]]
          epiano(wet, te, beat * 0.45, n, 0.26 + (e === 0 ? 0.05 : 0), (e ? 0.35 : -0.35))
        }
        bass(low, t, beat * 0.8, root, 0.17)
        if (inBar % 2 === 1 && t + beat / 2 < sec.to) bass(low, t + beat / 2, beat * 0.35, root + (inBar === 3 ? 12 : 0), 0.12)
        if (d > 0) {
          if (inBar === 0 || inBar === 2) { kick(drums, t, 0.55 * d); kicks.push(t) }
          if (inBar === 1 || inBar === 3) clap(drums, t, 0.32 * d, seed++)
          for (let s = 0; s < 4; s++) hat(drums, t + s * beat / 4, (s % 2 ? 0.05 : 0.09) * d, seed++)
        }
      } else if (sec.mood === 'tense') {
        for (let e = 0; e < 2; e++) { const te = t + e * beat / 2; if (te < sec.to) bass(low, te, beat * 0.3, root, 0.17, 0.45) }
        if (d > 0) {
          if (inBar === 0 || (inBar === 2 && barIdx % 2)) { kick(drums, t, 0.5 * d); kicks.push(t) }
          for (let s = 0; s < 4; s++) hat(drums, t + s * beat / 4, (s === 2 ? 0.1 : 0.045) * d, seed++, false)
          if (inBar === 3) epiano(wet, t + beat / 2, beat * 0.3, notes[3] + 12, 0.07, 0.5)
        }
      } else if (sec.mood === 'calm') {
        if (inBar === 0) bass(low, t, bar * 0.9, root, 0.13, 0.1)
        if (inBar === 0 || inBar === 2) epiano(wet, t, beat * 1.6, notes[inBar === 0 ? 3 : 2], 0.12, inBar ? 0.3 : -0.3)
      }
    }
  }
  for (const s of spec.swells ?? []) swell(wet, s - 1.2, 1.2, 0.12, seed++)

  reverb(wet.L, wet.R, 0.32)
  // Sidechain: pad, keys and bass dip under each kick.
  const duck = new Float32Array(len).fill(1)
  for (const k of kicks) {
    const i0 = Math.floor(k * SR)
    for (let i = 0; i < 0.22 * SR && i0 + i < len; i++) duck[i0 + i] = Math.min(duck[i0 + i], 1 - 0.45 * Math.exp(-i / SR * 14))
  }
  const L = new Float32Array(len), R = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    L[i] = (wet.L[i] + low.L[i]) * duck[i] + dry.L[i] + drums.L[i]
    R[i] = (wet.R[i] + low.R[i]) * duck[i] + dry.R[i] + drums.R[i]
  }
  // gentle bus saturation, then peak to −1 dBFS
  let peak = 0
  for (let i = 0; i < len; i++) { L[i] = Math.tanh(L[i] * 0.9); R[i] = Math.tanh(R[i] * 0.9); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])) }
  const g = peak ? 0.89 / peak : 1
  const n = Math.ceil(duration * SR)
  return { L: L.subarray(0, n).map((x) => x * g), R: R.subarray(0, n).map((x) => x * g) }
}

export function writeWav(path, L, R) {
  const n = L.length, buf = Buffer.alloc(44 + n * 8)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write('WAVE', 8); buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24)
  buf.writeUInt32LE(SR * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34); buf.write('data', 36); buf.writeUInt32LE(n * 8, 40)
  for (let i = 0; i < n; i++) { buf.writeFloatLE(L[i], 44 + i * 8); buf.writeFloatLE(R[i], 48 + i * 8) }
  writeFileSync(path, buf)
}
