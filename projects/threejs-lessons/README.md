# three.js lessons

Catechism lessons as small three.js scenes plus Shalone's recorded voice, instead of videos: tiny to download,
playable offline in Angelio's trip mode, interactive (a lesson can pause for a child to tap), and still exportable
as an MP4 for a TV, a USB stick or a DVD.

| The lesson waits for a tap (ring after 4 s) | The quote card lights up as he reads |
|---|---|
| ![The sample waiting for a tap on the first candle](docs/ask-waiting.jpg) | ![The Catechism quote card](docs/quote-card.jpg) |

## Status and next steps

- **Status:** Sample only. One 51-second lesson ("What Is Advent?") with beeps standing in for his voice and grey
  stand-ins for his voxel people. Private sample page: https://claude.ai/artifact/XzMJjMqEGRaAw1niSmYNs8
  The format spec is a Claude Doc: https://claude.ai/artifact/AVcwNSXAZfm8rryjMenKqs
- **Last worked on:** 2026-12-01. Lesson format (lesson.yml + `stage:`, `cues:`, `ask:`), the player with a
  tap-to-light candle, captions and quote card, and an in-browser Save MP4 (not yet tried in a real browser).
- **Next steps:**
  1. Try Save MP4 in Chrome on the Mac and play the file on the TV.
  2. Shalone: host and child poses as .vox (idle, point, wave), and the sets the first course needs.
  3. Move it into Angelio: a "3D" lesson type in the Lesson Studio (workshop), a player page in Watch & Sing,
     trip mode rows, and a Mac render command (headless Chrome frame stepping + ffmpeg).

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The sample lesson: the Lesson Studio's lesson.yml plus `stage:`, per-section `cues:` and one `ask:` |
| `make_data.py` | lesson.yml → lesson.json, with made-up word timings (the Studio's Whisper timings replace these) |
| `core.js` | Timeline + scene. Everything on screen is a pure function of time t. No DOM: runs in node too |
| `player.js` | Captions, cards, tap ring, beeps, the clock (pauses at an ask), Save MP4 (WebCodecs + mp4-muxer 5.2.2) |
| `page.html` + `build.py` | Assemble one `index.html` (three.js r128 from cdnjs) |
| `test/` | Headless checks: `render.cjs` saves frames, `player-test.cjs` runs the real player and taps the candle |

## Run it

```sh
python3 make_data.py lesson.yml lesson.json && python3 build.py .   # needs PyYAML
open index.html
```

Headless checks (Linux with Xvfb; test-only packages, pinned in `test/package.json`):

```sh
cd test && npm install
xvfb-run -a node render.cjs .. "1,12,27,42.5" frames
xvfb-run -a node player-test.cjs .. frames "36"
```
