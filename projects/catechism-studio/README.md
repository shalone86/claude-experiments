# catechism-studio

A single-file Three.js "mannequin studio" and a scene player for interactive catechism videos: posed
figures in habits, candle-lit sets, narration, tap-the-object checkpoints and quizzes. It is the test bed
for revamping catholiccourses.org as a 50-lesson East-West adult Catholic catechism.

## Status and next steps

- **Status:** The studio and player work. There is a draft Lesson 5 scene recorded for all four presenters,
  and a short demo that cuts away to John the Baptist at the Jordan. Scripts and quizzes are drafts that
  the owner has not yet vetted.
- **Last worked on:** 2026-12-18. Added a second body with joined shoulders for new characters, fixed a
  sleeve that clipped on a raised arm, removed small fidgeting motions, wrote `ASSET-LIST.md`, and moved
  the project into this repo.
- **Next steps:**
  1. Decide whether to refit the four presenters onto the joined body. An unfitted trial is in
     `presenter-trial-monks.jpg` and `presenter-trial-nuns.jpg`; what it would take is in `HANDOFF.md`, section 3u.
  2. Build the next full lesson with an East presenter and a scene cutaway.
  3. Still unchecked: the female joined body without clothes, slight and broad builds on the joined body,
     and a replay of the Lesson 5 pages since the fidgets were removed.

## Read first

| File | What it is |
|---|---|
| `CLAUDE.md` | The owner's standing rules for this project |
| `ASSET-LIST.md` | Every body, presenter, character, outfit, backdrop, place, prop, pose and motion that exists. Check it before making anything; add to it afterwards |
| `HANDOFF.md` | Engineering notes: how each part is built, what must not regress, what was checked |

## How to run it

The studio needs internet access the first time, for Three.js r128 and Tailwind from their CDNs.

- **Studio:** open `humanoid_methods_workshop.html` in a browser.
- **A scene:** serve this folder and add `?scene=` to the studio's address.

```bash
python3 -m http.server 8791
```

  Then open `http://localhost:8791/humanoid_methods_workshop.html?scene=demo-john-baptist` or
  `...?scene=lesson-05-creator&presenter=east_nun` (presenters: `west_monk`, `east_monk`, `west_nun`, `east_nun`).
- **Standalone pages** (one HTML file each with everything inside, easy to send to someone):

```bash
./build-all.sh
```

## What is where

| Piece | File | Notes |
|---|---|---|
| Studio: figures, outfits, hair, lighting, atmosphere, camera | `humanoid_methods_workshop.html` | One file, no build step. Exposes `window.CatechismStudio` |
| Scene player: timeline, captions, gestures, cutaways, checkpoints, quiz | `scenes/director.js` | Also holds the presenters, backdrops and places |
| Lesson 5 draft scene | `scenes/lesson-05-creator.js` | Props: table, mug, leaf, watch, vigil lamp |
| John the Baptist cutaway demo | `scenes/demo-john-baptist.js` | Narration is an unreviewed draft |
| Narration audio | `scenes/audio/<scene>-<presenter>/` | Mono Opus `.ogg` plus `.m4a`, with `envelope.js` for mouth movement |
| Page builders | `scenes/build-standalone.py`, `scenes/build-envelopes.py`, `build-all.sh` | |
