"""Draft voice for promo 4: Kokoro-82M (Apache-2.0) through kokoro-onnx, on this machine.

    python audio/tts.py <lang> <out-dir> <text.json>

Reads v4.lines[].say from text.<lang>.json and writes line-01.wav ... (24 kHz mono).
English uses the British voice bm_george. Kokoro has no Estonian voice: for ET the
same voice reads eSpeak-NG Estonian phonemes (lang "et"), so it sounds accented.
It is a placeholder until founder-voice.<lang>.wav exists (README).
Model files: the ones `npx hyperframes tts` downloads to ~/.cache/hyperframes/tts.
"""
import json
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

lang, out_dir, text_file = sys.argv[1], sys.argv[2], sys.argv[3]
cache = os.path.expanduser("~/.cache/hyperframes/tts")
kokoro = Kokoro(os.path.join(cache, "models", "kokoro-v1.0.onnx"), os.path.join(cache, "voices", "voices-v1.0.bin"))
with open(text_file, encoding="utf-8") as f:
    lines = json.load(f)["v4"]["lines"]
os.makedirs(out_dir, exist_ok=True)
for i, line in enumerate(lines, 1):
    samples, rate = kokoro.create(line["say"], voice="bm_george", speed=0.98 if lang == "en" else 0.92, lang="en-gb" if lang == "en" else "et")
    path = os.path.join(out_dir, f"line-{i:02d}.wav")
    sf.write(path, samples, rate)
    print(f"{path} {len(samples) / rate:.2f}s")
