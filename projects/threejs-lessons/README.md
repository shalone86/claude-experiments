# three.js lessons

Catechism lessons as small three.js scenes plus a voice, instead of videos: tiny to download, playable offline in
Angelio's trip mode, interactive (a lesson stops for a child to answer), and still exportable as an MP4 for a TV,
a USB stick or a DVD.

| A quiz card, read aloud | Build the wreath, week by week |
|---|---|
| ![Three cards to pick how many comings](docs/quiz.jpg) | ![The wreath with a wrong candle and a note](docs/build.jpg) |
| **You teach the class: the right sentence is chalked on** | **The recap at the end, with stars for first tries** |
| ![The board with the chosen sentence](docs/teach.jpg) | ![The recap panel with all four answers](docs/recap.jpg) |

## Status and next steps

- **Status:** Sample only. One 2:15 lesson ("What Is Advent?") with four questions (quiz, build, tap, teach) and a
  recap, a computer voice (Kokoro) standing in for his, and grey stand-ins for his voxel people. Private sample page:
  https://claude.ai/artifact/XzMJjMqEGRaAw1niSmYNs8 . Format spec (Claude Doc):
  https://claude.ai/artifact/AVcwNSXAZfm8rryjMenKqs
- **Last worked on:** 2026-12-07. Question kinds `choose`, `build`, `teach` (plus `tap`), `recap: all`; computer voice
  per section with word timings (his recording replaces any section); real pictures as cards and in a frame; pose
  frames 1 to 10 (10 = point, new); new class and board camera shots; the Studio editing plan in the spec.
- **Next steps:**
  1. Try it in a real browser: the voice, the questions, and Save MP4 (then play the file on the TV).
  2. Shalone: man-beard-poses.vox and child-poses.vox with the 10 frames, his question wording, a real nativity picture.
  3. Move it into Angelio: the 3D lesson type in the Lesson Studio (workshop), a player page in Watch & Sing, trip
     mode rows, and a Mac render command (headless Chrome frame stepping + ffmpeg).

## Pose frames

One `<body>-poses.vox` per person: 1 stand, 2-3 walk, 4 kneel, 5 sit, 6 wave, 7 reach, 8 peek, 9 hold (one #00FF00
voxel marks the hand), 10 point (new, proposed for hosts). Cues name the pose (`dad: point`), never the frame.

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The sample lesson: the Lesson Studio's lesson.yml plus `stage:`, per-section `cues:`, `ask:` and `images:` |
| `make_data.py` | lesson.yml → lesson.json. With `--voice`, makes `audio/<section>.m4a` with the computer voice and word timings; a section with his own `audio/<id>.m4a` + `<id>.words.json` keeps them |
| `audio/` | The computer voice, one small file per section (and per recap question), plus `tts-cache.json` so unchanged lines aren't made again |
| `core.js` | Timeline + scene. Everything on screen is a pure function of time t. No DOM: runs in node too |
| `player.js` | Captions, cards, questions, recap, sound, the clock (stops at a question), Save MP4 (WebCodecs + mp4-muxer 5.2.2) |
| `page.html` + `build.py` | Assemble one `index.html` (three.js r128 from cdnjs) |
| `test/` | Headless checks: `render.cjs` saves frames, `player-test.cjs` plays along (wrong answers too) then watches straight through, `sheet.cjs` tiles frames, `tune.cjs` tries camera spots |

## Run it

```sh
python3 make_data.py lesson.yml lesson.json && python3 build.py .            # no voice: beeps, made-up timings
python3 make_data.py lesson.yml lesson.json --voice models/ && python3 build.py .   # computer voice
```

The voice needs PyYAML, numpy, ffmpeg and `kokoro-onnx==0.4.9` with its two model files in `models/`
(`kokoro-v1.0.int8.onnx`, `voices-v1.0.bin`, from the kokoro-onnx releases). Open `index.html` from a local
server (`python3 -m http.server`), since the page fetches `audio/`.

Headless checks (Linux with Xvfb; test-only packages, pinned in `test/package.json`):

```sh
cd test && npm install
xvfb-run -a node render.cjs .. "1,12,27,42.5" frames
xvfb-run -a node player-test.cjs .. frames
```
