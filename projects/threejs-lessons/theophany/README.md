# What Is Theophany? (three.js lesson sample)

A second lesson in the three.js format, for January 6 in the Byzantine calendar: Christ's baptism in the Jordan, the
Holy Trinity shown, the Great Blessing of Waters, and house blessings. The Magi stay out (they have their own lesson);
one line says the West keeps January 6 as Epiphany.

## Status and next steps

- **Status:** Sample only, not merged. About 3 minutes, four questions and a recap, computer voice (Kokoro) standing in
  for his, grey stand-ins for his voxel people, a placeholder icon. 23 of 26 quotes matched to the real pages online;
  the three from Christ Our Pascha 197 are "not checked yet".
  Private sample page: https://claude.ai/artifact/2MYEMZWM3Uj9TsLVpaY2jz (its audio files are the same sound as
  `.mp4`, since the page host doesn't serve `.m4a`).
- **Last worked on:** 2026-12-07. Script, scenes (icon board, dove at the window, water blessing with a hand cross and
  trikirion, sprinkling), voice, sources, headless play-through.
- **Next steps:**
  1. On the Mac: put `sources-local/ugcc-catechism.txt` in this folder (pdftotext of Christ Our Pascha), then
     `python3 ../check_sources.py lesson.yml` to check the CoP 197 quotes and re-check the rest.
  2. Shalone: his own wording for the lines and questions, a real Theophany icon picture (`images/theophany.jpg`),
     his voice, and the pose files below.
  3. Try it in a real browser, then decide what of "Format changes" below goes into the shared files.

## What happens

| Part | On screen | Question |
|---|---|---|
| Lead, quote | Dad points at the Catechism; CCC 535 on a card | |
| Explain | Picture card, then heaven opens at the window, the dove comes down, three rays | |
| Persons | | Quiz: how many Persons showed themselves? (Three) |
| Build | An icon board on the table | Build: Father's voice, the dove, the Son in the river |
| West | One line: January 6 is Epiphany in the West | |
| Water | The priest blesses water, sings the troparion | Tap: dip the cross (three dips) |
| Home | The priest sprinkles the home | |
| Teach | Two classmates, a chalkboard | Teach: which sentence goes on the board? |
| Remember, goodbye | Recap of all four; "Christ is baptized! In the Jordan!" | |

## Figures and poses needed (his .vox files)

| Who | Body | Poses used |
|---|---|---|
| Dad | `man-beard-poses` | stand, point, wave |
| Child | `child-poses` | stand, walk, peek, reach |
| Classmate 1 | `child-girl-poses` | sit, wave |
| Classmate 2 | `child-poses` | sit, wave |
| Priest | `east-priest-poses` (new body: Eastern priest in vestments) | stand, walk, hold, wave |

Props are made in code (`kit.js`): the icon board and its three pieces, the dove, the bowl, hand cross, trikirion and
water drops, the round stand, and the window rays. He can swap any of them.

## Sources

`claims:` in lesson.yml: 9 claims, 26 exact quotes. Catechism 528 and 535 (vatican.va), Matthew 3:13-17 (USCCB),
the Universal Norms 37 and 38, the Melkite Greek Catholic pages on the Theophany liturgy and the Great Blessing of
Waters, the Archeparchy of Pittsburgh on house blessings, and St. Michael's (Byzantine Catholic) for the greeting.
Christ Our Pascha 197 is quoted from a parish bulletin until it's checked against the book. CoP 202 (the ice cross)
is left out on purpose: it failed a check earlier.

## Format changes this lesson needed (not made in the shared files)

The shared files (`core.js`, `player.js`, `make_data.py`, `page.html`, `build.py`, `check_sources.py`) are unchanged.
What this lesson worked around:

1. **Title kicker:** `player.js` always says "A Catechism lesson for Advent". Here `build.py` swaps in
   `LESSON.kicker`. Suggest a `kicker:` field in lesson.yml, read by player.js.
2. **Lesson-only sets and props:** `kit.js` adds them to `LessonCore.SETS` / `PROPS` after core.js loads. Suggest a
   `kit.js` slot in the shared page.html and build.py.
3. **Picture placeholder:** the placeholder picture is drawn by `LessonCore.drawPicture`; `kit.js` overrides it for a
   Theophany scene. Suggest a per-lesson placeholder.
4. **Build tray icons:** `ICONS` in player.js only has candles, so the tray shows words only. Suggest letting a kit add
   icons.
5. **One quote card:** the player shows a quote card for the first section with `quote:` only.
6. **Walks:** one straight line per cue; a path round furniture needs two cues. Suggest waypoint walks.

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The lesson: lines, cues, questions, sources and claims |
| `kit.js` | This lesson's set (the prayer corner with a blessing stand and window rays) and props |
| `page.html`, `build.py` | The page (blue for Theophany) and the build into `index.html` |
| `sources-checked.json` | Which quotes matched, and when |
| `audio/` | The computer voice, one file per section |

## Run it

```sh
python3 ../make_data.py lesson.yml lesson.json --voice ../models/ && python3 build.py
python3 ../check_sources.py lesson.yml    # then make_data again
```
