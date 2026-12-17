// Builds the BuildProof promos: HyperFrames picture + own sound, mastered to
// −14 LUFS / ≤ −1 dBTP, checked with ffprobe and ebur128.
//
//   node marketing/promo-4/build.mjs                 all videos, en + et
//   node marketing/promo-4/build.mjs --only 2 --lang en
//   node marketing/promo-4/build.mjs --voice founder  promo 4 with founder-voice.{en,et}.wav
//   node marketing/promo-4/build.mjs --deliver <dir>  also copy the MP4s there
//
// Recordings of the real app (rec/) come from capture/*.mjs against a local
// fixture build; see README.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mix } from './audio/mix.mjs'

const ROOT = fileURLToPath(new URL('.', import.meta.url))
const HF = 'hyperframes@0.10.46'
const args = process.argv.slice(2)
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def }
const only = opt('only', null)
const langs = (opt('lang', 'en,et')).split(',')
const deliver = opt('deliver', null)
const opts = { voice: opt('voice', 'tts') }
const VIDEOS = ['1', '2', '3', '4'].filter((v) => !only || only.split(',').includes(v))

const run = (cmd, a, o = {}) => execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, shell: process.platform === 'win32' && cmd === 'npx', ...o }).toString()
const ff = (a) => execFileSync('ffmpeg', ['-hide_banner', '-y', ...a], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 })

function ebur(file) {
  const txt = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const sum = txt.slice(txt.lastIndexOf('Summary:'))
  const num = (re) => +(sum.match(re)?.[1] ?? NaN)
  return { I: num(/I:\s+(-?[\d.]+) LUFS/), LRA: num(/LRA:\s+(-?[\d.]+) LU/), TP: num(/Peak:\s+(-?[\d.]+) dBFS/) }
}

function master(inWav, outWav) {
  // two-pass loudnorm to −14 LUFS integrated, true peak −1.5 dBTP (margin under −1)
  const first = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', inWav, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const s0 = first.lastIndexOf('{'), m = JSON.parse(first.slice(s0, first.indexOf('}', s0) + 1))
  const f = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
  ff(['-i', inWav, '-af', `${f},aresample=48000`, '-c:a', 'pcm_f32le', outWav])
}

function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,bit_rate,channels:format=duration,size', '-of', 'json', file], { encoding: 'utf8' }))
  const v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio')
  return { duration: +j.format.duration, sizeMB: +(j.format.size / 1048576).toFixed(2), video: v && `${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate} (${v.nb_frames} frames)`, audio: a && `${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch ${Math.round(a.bit_rate / 1000)} kb/s` }
}

const report = existsSync(join(ROOT, 'out/report.json')) ? JSON.parse(readFileSync(join(ROOT, 'out/report.json'), 'utf8')) : {}

for (const v of VIDEOS) {
  const mod = await import(`./v${v}/compose.mjs`)
  for (const lang of langs) {
    const T = JSON.parse(readFileSync(join(ROOT, `text.${lang}.json`), 'utf8'))
    const data = {}
    for (const need of mod.NEEDS ?? []) {
      const j = join(ROOT, `rec/${need}-${lang}.json`)
      if (!existsSync(j)) throw new Error(`missing ${j}: run capture/${need}-path.mjs first (README)`)
      data[need] = JSON.parse(readFileSync(j, 'utf8'))
    }
    const prep = mod.prepare ? mod.prepare(T, opts, lang) : null
    const duration = prep?.duration ?? mod.DURATION
    for (const variant of mod.VARIANTS ?? [null]) {
    const name = `${mod.NAME}-${lang}${variant ? `-${variant}` : ''}`
    console.log(`\n▶ ${name}${prep ? ` (${duration} s, voice: ${opts.voice})` : ''}`)
    const dir = join(ROOT, `out/build/${name}`)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(join(dir, 'assets'), { recursive: true })
    cpSync(join(ROOT, 'assets/fonts'), join(dir, 'assets/fonts'), { recursive: true })
    copyFileSync(join(ROOT, 'shared/hyperframes.json'), join(dir, 'hyperframes.json'))
    const needs = mod.NEEDS ?? []
    for (const need of needs) copyFileSync(join(ROOT, `rec/${need}-${lang}.mp4`), join(dir, `assets/${needs.length === 1 ? 'rec' : need}.mp4`))
    const input = needs.length === 1 ? data[needs[0]] : data
    writeFileSync(join(dir, 'index.html'), mod.compose(T, input, opts, variant, prep))

    // picture
    const silent = join(ROOT, `out/build/${name}.video.mp4`)
    console.log('  render (HyperFrames)…')
    run('npx', ['--yes', HF, 'render', dir, '-o', silent, '--fps', '30', '--quality', 'delivery', '--video-frame-format', 'png', '--quiet', '--skill=hyperframes'], { cwd: ROOT })

    // sound
    const raw = join(ROOT, `out/build/${name}.mix.wav`), mastered = join(ROOT, `out/build/${name}.master.wav`)
    mix({ ...mod.sound(input, T, opts, variant, prep), out: raw })
    master(raw, mastered)

    // mux
    mkdirSync(join(ROOT, 'out'), { recursive: true })
    const final = join(ROOT, `out/${name}.mp4`)
    ff(['-i', silent, '-i', mastered, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(duration), '-movflags', '+faststart', final])

    // checks
    const p = probe(final), l = ebur(final)
    const ok = Math.abs(p.duration - duration) <= 0.1 && p.sizeMB <= 40 && Math.abs(l.I + 14) <= 1 && l.TP <= -1
    console.log(`  ${p.video} · ${p.audio} · ${p.duration.toFixed(3)} s · ${p.sizeMB} MB`)
    console.log(`  loudness I ${l.I} LUFS · true peak ${l.TP} dBTP · LRA ${l.LRA} LU ${ok ? '✓' : '✗ CHECK'}`)
    report[name] = { file: `out/${name}.mp4`, ...p, loudness: l, ok, ...(prep ? { voice: opts.voice, srt: `out/4-day-${lang}.srt` } : {}) }

    // key frames
    const fdir = join(ROOT, `out/frames/${name}`)
    rmSync(fdir, { recursive: true, force: true })
    mkdirSync(fdir, { recursive: true })
    for (const t of mod.keyframes ? mod.keyframes(prep) : mod.KEYFRAMES) ff(['-ss', String(t), '-i', final, '-frames:v', '1', join(fdir, `t${t.toFixed(2).padStart(5, '0')}s.png`)])
    if (deliver) {
      mkdirSync(deliver, { recursive: true }); copyFileSync(final, join(deliver, `${name}.mp4`))
      if (prep) copyFileSync(join(ROOT, `out/4-day-${lang}.srt`), join(deliver, `4-day-${lang}.srt`))
    }
    }
  }
}
writeFileSync(join(ROOT, 'out/report.json'), JSON.stringify(report, null, 2))
