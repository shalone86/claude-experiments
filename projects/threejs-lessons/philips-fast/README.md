# What Is Philip's Fast? (sample)

A second three.js lesson in the same format as the Advent sample: Philip's Fast (the Nativity Fast) of the Byzantine
churches, with a six-candle wreath, four click-along questions, a recap and a Sources view for parents.

## Status and next steps

- **Status:** Sample only, not merged or deployed. No voice yet (beeps where the computer voice would speak); all
  wording is a placeholder for his. Grey stand-ins for his voxel people. Private sample page:
  https://claude.ai/artifact/FV3ivvDq33ae6Z3UqBYzQ7
- **Last worked on:** 2026-12-07. Script with 4 questions (quiz, build six candles, tap to light, teach the class) and a
  recap; new `fast-wreath` prop (`candles: 6`, or 7); Sources view line by line (18 quotes matched on the source pages,
  3 Christ – Our Pascha quotes still to check against the book); `check-sources.mjs` for that check.
- **Next steps:**
  1. On the Mac: `node check-sources.mjs <path to ugcc-catechism.txt>` and flip `checked:` for CoP 175 and 786.
  2. The computer voice: `python3 ../make_data.py lesson.yml lesson.json --voice ../models/`, then `python3 build.py` (needs kokoro-onnx, see ../README.md).
  3. His wording, a real nativity icon and a Saint Philip picture (`images/`), then his recording.

## What the sources say

| Question | Answer | Where |
|---|---|---|
| When | Nov 15 to Dec 24, the day after St Philip (Nov 14); old calendar Nov 28 to Jan 6 | UGCC, OSV, Wikipedia |
| How long | 40 days, about six weeks: longer than Advent's four Sundays | UGCC, OSV, USCCB |
| The wreath | A family custom borrowed from the West, not part of the services | OSV, Legacy Icons |
| Candles | Six (a UGCC priest's family; Legacy Icons) or seven (Fr Obregon, Orthodox) | same |

Every line, with its exact words and link, is in the page's "Sources, line by line".

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The lesson, plus `sources:` (id, label, url) and each section's `cites:` (exact words, `checked:`, `custom:` for family customs) |
| `kit.js` | The `fast-wreath` prop, added to `LessonCore.PROPS` without touching `../core.js` |
| `page.html` | The sample page (a copy of `../page.html` with a Sources view and room for `kit.js`) |
| `build.py` | lesson.json + `../core.js` + `kit.js` + `../player.js` → `index.html`, and writes the Sources view |
| `check-sources.mjs` | Checks the Christ – Our Pascha quotes word for word against the book's text. No packages |

Build: `python3 ../make_data.py lesson.yml lesson.json && python3 build.py`.

## Format changes this lesson needed (for the shared files)

- `kicker:` for the title card (player.js has "A Catechism lesson for Advent" built in; `build.py` swaps it for now).
- More than one quote card (the player shows only the first section with `quote:`).
- `sources:` and `cites:` plus a Sources view, for every lesson.
- `fast-wreath` could move into `core.js` next to `advent-wreath`.
