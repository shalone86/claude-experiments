# What Is Christmas? (three.js lesson)

The Nativity lesson in the same format as the Advent sample (`../lesson.yml`): a 3D scene, a voice, four
click-along questions, a recap of all four at the end, and a Sources section for parents with the exact quotes.
It starts from his Angelio draft (`workshop/courses/celebrate/02-what-is-christmas/lesson.yml`): the quotes, the
first lines, the Holy Eve words and two of the questions are his. Its fourth point (Epiphany and Theophany) is left
out, because January 6 gets two lessons of its own.

## Status and next steps

- **Status:** Sample only, not merged. 3:11 long, computer voice (Kokoro) standing in for his, grey stand-ins for his
  people. 21 of 23 quotes matched to the real pages online; Christ Our Pascha 195 and 196 are not checked yet.
  Private sample page: https://claude.ai/artifact/9wjyQA6ga81AHY1BHZyjjj (audio files there are `.mp4` copies of `audio/*.m4a`).
- **Last worked on:** 2026-12-12. First version (built Dec 7, page published Dec 12): the Bethlehem cave set and its props (`kit.js`), the lesson, the
  page, headless tests.
- **Next steps:**
  1. On the Mac, in this folder: put `sources-local/ugcc-catechism.txt` here (as for Advent), run
     `python3 ../check_sources.py lesson.yml`, then `python3 ../make_data.py lesson.yml lesson.json && python3 build.py`.
     If 195 or 196 don't match, fix the quote to the book's words.
  2. Shalone: his wording for the build, tap and teach questions; a Holy Supper picture (`images/holy-eve.jpg`);
     his voice; the figures below.
  3. Move the format changes below into the shared files (then drop the patches in `build.py`).

## The lesson

| Part | Question | From |
|---|---|---|
| Born in a stable (CCC 525) | **Quiz:** who were the first to see baby Jesus? | his draft |
| Everyone brings a gift (Christ Our Pascha 195) | **Build:** bring the angels' song, the star, the treasure and the shepherds' wonder to the manger | mine; recap uses his fill-in question and wrong answers |
| Holy Eve (Christ Our Pascha 196) | **Tap:** light the Holy Eve candle (the star shines too) | mine; recap is his true-or-false |
| What is Christmas? | **Teach:** which sentence goes on the board? | mine |

East and West: the cave of the icon with the lean-to of a crèche; the Byzantine greeting "Christ is born! Glorify
him!" at the end; Holy Eve from the Byzantine side, marked as a family custom on the Sources page.

## His figures (grey stand-ins until his `<body>-poses.vox`)

| Figure | `body` | Poses used |
|---|---|---|
| Mary | `mary` | kneel |
| Joseph | `joseph` | hold (his staff) |
| Shepherd | `shepherd` | stand, walk, kneel |
| Angel | `angel` | reach for now; a new "sing" frame would fit better |
| Wise man | `wise-man` | hold (a gift), walk, kneel |
| Baby Jesus | (in the manger prop) | lying in the manger: a grey bundle now |
| Child | `child` | stand, walk, reach, wave |
| Class | `child-girl`, `child` | sit, wave |

Made in code (props are fine to make): the cave, the manger, the star, the gifts, the ox, the donkey, the sheep, the
shepherds' fire, the Holy Eve table. His `.vox` of the same name would win.

## Format changes this lesson needs (suggested, not made: the shared files are untouched)

`build.py` patches these into the built page only:
1. **`kicker:`** for the title card's small line (player.js always says "A Catechism lesson for Advent").
2. **Several quote cards**: player.js shows the first quote section's words on every quote card; this lesson has three.
   The patch picks the quote of the section whose cue showed the card.
3. **Icons from a kit**: `window.LessonKitIcons` (note, star, chest, heart, moon) merged into player.js's `ICONS`.
4. **Stand-in tags under the cards**: player.js draws the "Stand-in for …" tags last, so a figure behind a quote card
   covered its words. The patch draws them before the cards. (Tags for figures off the screen still sit at its edge.)

Also worth adding to the shared kit: `kit.js`'s `bethlehem-cave` set and its props (Epiphany could reuse the cave,
star and wise man), and a "sing" pose frame.

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The lesson (sections, questions, recap, stage, sources, claims) |
| `kit.js` | The `bethlehem-cave` set and props: manger, nativity-gifts, bethlehem-star, angel-glory, campfire, flock, ox, donkey, holy-eve-table; card icons |
| `page.html` + `build.py` | Make `index.html` from ../core.js + kit.js + ../player.js (patched, see above) + lesson.json |
| `sources-checked.json` | Which quotes matched their source, and when |
| `audio/` | The computer voice, one file per section and recap question |
| `test/render.cjs` | Save frames: moments of the lesson, or a camera shot (`shot:wide`) |
| `test/player-test.cjs` | Play the built page headless like a child (wrong answers too), then watch straight through |

## Run it

```sh
python3 ../make_data.py lesson.yml lesson.json --voice <folder with kokoro-v1.0.int8.onnx and voices-v1.0.bin>
python3 build.py                       # -> index.html
cd .. && xvfb-run -a node christmas/test/player-test.cjs /tmp/xmas-play
```
