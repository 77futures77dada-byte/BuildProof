# Promo 4 «A day» — founder voiceover, English

Read this into one file: `marketing/promo-4/founder-voice.en.wav`. Then rebuild:

```
node marketing/promo-4/build.mjs --only 4 --lang en --voice founder
```

## How to record

- Use a phone in a quiet room with soft furnishings (no kitchen, no stairwell).
- Hold the phone 20 cm from your mouth, slightly to the side so breath does not hit it.
- Save the recording as WAV, 48 kHz (mono or stereo). If the phone can only make M4A, convert it with `ffmpeg -i in.m4a -ar 48000 founder-voice.en.wav`.
- Read all six lines in one take, in order.
- Leave **at least 1 second of silence** between lines (`‖` below). The build cuts the file at those pauses and expects exactly six phrases.
- Leave **no pause longer than 0.4 s inside a line**. A short breath at `/` is fine.
- Speak calmly, as if you were telling a colleague. Do not rush: each line has room (see "Room").
- The build removes hum and noise, evens out the level and normalises it. Do not add effects yourself.

## Script

"Starts at" is the moment in the film where the line begins. "Room" is the time before the next line's slot. A longer line pushes the next ones later and the film grows, up to 60 s.

| # | Starts at | Room | Line | Picture |
|---|---|---|---|---|
| 1 | 00:00.6 | 6.5 s | A construction firm owner's morning in Estonia. / I open one screen. ‖ | The owner's Sites list with "Needs attention" |
| 2 | 00:07.5 | 3.6 s | Tartu. / All good. ‖ | Tartu site: 77 % done, report today |
| 3 | 00:11.5 | 6.7 s | Elva. / The pipes haven't arrived. / I call the supplier right away. ‖ | Elva: urgent issue "Plumbing pipes have not arrived" |
| 4 | 00:18.6 | 6.8 s | Võru (say "VUH-roo"). / I sign off the stage from a dated photo. ‖ | Reports to review → Confirmed |
| 5 | 00:25.8 | 8.3 s | My workers send photos from a link. / My clients see only what I've verified. ‖ | Worker links; then worker and client phones side by side |
| 6 | 00:34.5 | up to 22 s | Thirty days free, no card needed. / Then twenty-nine euros per site a month. / Never more than ninety-nine euros, plus VAT. | End card: 30 days free, build-proof-three.vercel.app |

The address and "30 days free" stay on screen for about 3 s after your last word, then the last frame holds for 1 s.

## Subtitles

The burned-in subtitles and `out/4-day-en.srt` follow the written lines in `text.en.json` (`v4.lines[].text`), timed to the phrases the build finds. If you change a word while reading, change it there too.
