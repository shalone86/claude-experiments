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

- **Status:** Sample only. One 2:31 lesson ("What Is Advent?") with four questions (quiz, build, tap, teach) and a
  recap, a computer voice (Kokoro) standing in for his, and grey stand-ins for his voxel people. Every teaching line has
  its source, with exact quotes, on the page for parents. Private sample page:
  https://claude.ai/artifact/XzMJjMqEGRaAw1niSmYNs8 . Format spec (Claude Doc):
  https://claude.ai/artifact/AVcwNSXAZfm8rryjMenKqs
- **Last worked on:** 2026-12-07. Sources for parents: `claims:` in lesson.yml (7 claims, 17 exact quotes from CCC
  522, 524, 525, the Universal Norms 39 and 41, GIRM 346, the US bishops' Advent page, Matthew 2:1, John 14:3 and
  Christ Our Pascha 175), `check_sources.py`, and a "Where this comes from" section on the page. 16 quotes were matched
  to the real pages online; CoP 175 isn't checked yet. New part: why the pink candle (Gaudete Sunday), and `say_as`
  so the computer voice says Gaudete right. Earlier the same day: question kinds, recap, computer voice, pictures,
  pose frames 1 to 10, the Studio editing plan.
- **Next steps:**
  1. On the Mac: copy `sources-local/ugcc-catechism.txt` from the workshop (or make it with pdftotext), then run
     `python3 check_sources.py lesson.yml`. It re-checks all 17 quotes, including Christ Our Pascha 175.
  2. Try it in a real browser: the voice, the questions, and Save MP4 (then play the file on the TV).
  3. Shalone: man-beard-poses.vox and child-poses.vox with the 10 frames, his question wording, a real nativity picture.
  4. Move it into Angelio: the 3D lesson type in the Lesson Studio (workshop), a player page in Watch & Sing, trip
     mode rows, and a Mac render command (headless Chrome frame stepping + ffmpeg).

## Sources

Each claim in `claims:` says what the lesson teaches, which sections say it, and the source's exact words behind it
(never a paraphrase; our own explanations go in `note:`). `python3 check_sources.py lesson.yml` fetches each source
once (kept in `sources/`, not committed), checks every quote word for word, and records the matches in
`sources-checked.json`; the page shows each quote as matched or "not checked yet". Christ Our Pascha is read from
`sources-local/ugcc-catechism.txt` on the Mac. Editing a quote un-checks it until the script runs again.

## Pose frames

One `<body>-poses.vox` per person: 1 stand, 2-3 walk, 4 kneel, 5 sit, 6 wave, 7 reach, 8 peek, 9 hold (one #00FF00
voxel marks the hand), 10 point (new, proposed for hosts). Cues name the pose (`dad: point`), never the frame.

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The sample lesson: the Lesson Studio's lesson.yml plus `stage:`, per-section `cues:`, `ask:`, `images:`, and `sources:` + `claims:` |
| `check_sources.py`, `sources-checked.json` | Check every quote against its real source; the record of which quotes matched, and when |
| `make_data.py` | lesson.yml → lesson.json. With `--voice`, makes `audio/<section>.m4a` with the computer voice and word timings; a section with his own `audio/<id>.m4a` + `<id>.words.json` keeps them |
| `audio/` | The computer voice, one small file per section (and per recap question), plus `tts-cache.json` so unchanged lines aren't made again |
| `core.js` | Timeline + scene. Everything on screen is a pure function of time t. No DOM: runs in node too |
| `player.js` | Captions, cards, questions, recap, sound, the clock (stops at a question), Save MP4 (WebCodecs + mp4-muxer 5.2.2) |
| `page.html` + `build.py` | Assemble one `index.html` (three.js r128 from cdnjs) |
| `christmas/` | The second lesson, "What Is Christmas?": its own lesson.yml, a kit.js with the Bethlehem cave and its props, and a build.py that patches a few format gaps into its page only (see its README) |
| `test/` | Headless checks: `render.cjs` saves frames, `player-test.cjs` plays along (wrong answers too) then watches straight through, `sheet.cjs` tiles frames, `tune.cjs` tries camera spots |

## Run it

```sh
python3 make_data.py lesson.yml lesson.json && python3 build.py .            # no voice: beeps, made-up timings
python3 make_data.py lesson.yml lesson.json --voice models/ && python3 build.py .   # computer voice
python3 check_sources.py lesson.yml                                         # check the quotes (then make_data again)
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
