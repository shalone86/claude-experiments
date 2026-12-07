# What Is a Jesse Tree? (three.js lesson sample)

A Jesse Tree lesson in the same format as the Advent sample one folder up: a small 3D scene, captions, four
click-along questions, a recap, and a Sources view for parents. The tree and its 28 ornaments are Angelio's Jesse
Tree props (from his family's "Jesse Tree Adventure" sheet), copied into `kit.js`.

## Status and next steps

- **Status:** Sample only, not merged. No voice yet (beeps and made-up timings), grey stand-ins for his voxel people,
  placeholder wording, and empty frames where his pictures go. All 18 quotes in the Sources view are matched word for
  word. Private sample page: https://claude.ai/artifact/W4AyajShWvjRrRWPSpnKtd
- **Last worked on:** 2026-12-07. First version: script (21 lines), tree and ornament props, the `jesse-corner` set,
  four questions (quiz, build, tap, teach), recap, 10 claims with 18 exact quotes (CCC, Christ Our Pascha, NABRE,
  OCA, a Byzantine Catholic parish, a Melkite bulletin, USCCB).
- **Next steps:**
  1. Shalone: his wording, voice, the four pictures (`images/jesse-window.jpg`, `david.jpg`, `nativity.jpg`,
     `forefathers.jpg`), and his video intro and outro.
  2. On the Mac: make `../sources-local/ugcc-catechism.txt` (pdftotext of Christ Our Pascha) and
     `../sources-local/st-george-bulletin-2025-12-21.txt` (pdftotext of the St. George bulletin), then run
     `python3 ../check_sources.py lesson.yml`. It re-checks every quote; those two were read from the PDFs online.
  3. Try it in a real browser on a phone and the TV (Save MP4).
  4. Move it into Angelio with the Advent lesson (Lesson Studio, Watch & Sing, trip mode).

## What the lesson does

| Part | What happens |
|---|---|
| Isaiah 11:1 | "A shoot from the stump of Jesse": a green sprout grows from the tree's stump |
| Quiz | Who was Jesse? One of the Three Kings, King David's dad, or a fisherman |
| Build | Hang four ornaments in story order: Creation, Noah, Abraham, King David |
| Tap | Tap the top of the tree to hang Jesus (the Nativity ornament) |
| East and West | The fast before Christmas, the Sunday of the Holy Forefathers, the Sunday before Christmas (Jesus' family tree); the O Antiphons ("O Root of Jesse") |
| Teach | Pick the sentence for the board: "A Jesse Tree tells God's story, from Creation to Jesus." |
| Recap | All four questions again, with stars for first tries |

Not quoted, so it stays in notes: the Jesse Tree custom itself (no Church document describes it), and the order of
the Bible stories. No Christ Our Pascha paragraph on the Forefathers Sundays was found.

## Build it

```sh
python3 ../make_data.py lesson.yml lesson.json && python3 build.py     # makes index.html
```

`build.py` joins `page.html` + `../core.js` + `kit.js` + `../player.js` + `lesson.json`. Open `index.html` in a
browser (three.js r128 comes from cdnjs).

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The lesson: lines, cues, questions, pictures, sources and claims |
| `kit.js` | The `jesse-tree` prop (ornaments drop onto hooks, a glowing top, the sprout) and the `jesse-corner` set |
| `sources-checked.json` | Which quotes matched, and when |
| `page.html`, `build.py` | The sample page around the lesson |
| `lesson.json`, `index.html` | Made by the commands above; don't edit by hand |

## Ideas for the shared format

This lesson leaves `core.js`, `player.js` and `page.html` alone (the Christmas lesson is being built at the same
time). Small changes that would help every lesson:

1. **Card icons from kits:** `player.js` has a fixed `ICONS` list. Let a kit add its own (`LessonCore.icons`);
   `build.py` patches this in for now.
2. **Kicker from the lesson:** the page says "A Catechism lesson for Advent" no matter what; use `LESSON.kicker`.
3. **More than one quote card:** only the first `quote:` section shows the card.
4. **Sets that extend sets:** `jesse-corner` wraps `prayer-corner` to add camera shots and a mark; a `base:` field
   would do that without code.
5. **One sources format:** settle on `claims:` (this lesson and Advent) for every lesson.
