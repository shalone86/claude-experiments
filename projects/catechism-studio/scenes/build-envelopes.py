#!/usr/bin/env python3
"""Measure how loud each narration clip is over time, so the presenter's mouth can follow the voice.

Usage (from the folder that holds humanoid_methods_workshop.html; needs ffmpeg):
    python3 scenes/build-envelopes.py lesson-05

Writes scenes/audio/<folder>/envelope.js: 30 loudness values per second for every .ogg clip.
Re-run it whenever the clips are re-recorded.
"""
import json, math, os, struct, subprocess, sys
folder = sys.argv[1]
adir = os.path.join('scenes', 'audio', folder)
RATE, FPS = 8000, 30
out = {}
for f in sorted(os.listdir(adir)):
    if not f.endswith('.ogg'): continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(adir, f), '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    n = len(raw) // 2
    pcm = struct.unpack('<%dh' % n, raw[:n * 2])
    win = RATE // FPS
    rms = [math.sqrt(sum(v * v for v in pcm[i:i + win]) / max(1, len(pcm[i:i + win]))) for i in range(0, n, win)]
    top = sorted(rms)[int(len(rms) * 0.95)] or 1
    out[f[:-4]] = [round(min(1, v / top), 2) for v in rms]
key = 'scenes/audio/%s/' % folder
js = 'window.CATECHISM_ENV = window.CATECHISM_ENV || {};\nwindow.CATECHISM_ENV[%s] = %s;\n' % (json.dumps(key), json.dumps(out, separators=(',', ':')))
open(os.path.join(adir, 'envelope.js'), 'w').write(js)
print(os.path.join(adir, 'envelope.js'), len(out), 'clips', len(js) // 1024, 'KB')
