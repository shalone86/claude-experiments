# What Is Epiphany? (three.js lesson sample)

A Three Kings Day lesson in the same format as the Advent sample (`../`): a small 3D room, a voice, four click-along
questions and a recap, and a Sources view for parents with the exact quotes.

![The magi bowing at the stable, the three gifts placed, Dad chalking 20 + C + M + B + 27 over the door, and the kid's sentence on the board](docs/frames.jpg)

## Status and next steps

- **Status:** Sample only, unmerged. 3:47 with the computer voice (Kokoro, am_michael), 17 sections. 25 quotes in 9
  claims, all matched word for word to the pages online. Grey stand-ins for his people and the creche figures. Private sample page: https://claude.ai/artifact/NxN52zWA6cB6NEpTcs8hST
- **Last worked on:** 2026-12-07. First version: the stable, the magi, the star, the three gifts, the chalked door
  (20 + C + M + B + 27), and the class. Then the computer voice, real three.js frames checked headlessly, and the
  door close-up reframed so Dad stands beside the door.
- **Next steps:**
  1. Watch it in a real browser with sound: the voice, the questions, Save MP4.
  2. On the Mac: `python3 ../check_sources.py lesson.yml` to re-check all 25 quotes.
  3. Shalone: the figures and poses below, a real Adoration of the Magi picture at `images/adoration-of-the-magi.jpg`,
     his own wording, intro and outro.

## The four questions

| Kind | What the child does |
|---|---|
| Quiz | What led the wise men to Jesus? (a star, a map, an angel) |
| Build | Give the gifts: drag gold, frankincense and myrrh to "For a king", "For God", "He would die for us" |
| Tap | Tap above the door, and Dad chalks 20 + C + M + B + 27 |
| Teach the class | Pick the sentence for the board; the class waves |

The recap at the end asks all four again.

## Figures and poses he needs

| Figure | Poses |
|---|---|
| Dad (man-beard) | stand, walk, point, wave, reach **up high** (chalking over a door, about 2.2 m; the stand-in's reach stops near 1.6 m) |
| Kid (child) | stand, walk, reach (writes on the board) |
| Class: girl (child-girl) and boy (child) | sit, wave |
| Creche: Mary, Joseph, the Child in the manger | stand or kneel, still |
| Creche: three wise men, crowned | walk in, stand, bow (one kneels) |

The stable, the star, the gifts, the door and the room are props I made in code.

## Facts for his intro and outro

- The feast: January 6, or where it isn't a holy day of obligation (as in the US) the Sunday between January 2
  and 8 (January 3 in 2027).
- The story: Matthew 2:1-12. The Bible doesn't say how many wise men; three comes from the three gifts, and the
  names Caspar (Gaspar in the source), Melchior and Balthasar are later tradition, and the C, M, B on the door.
- The gifts' meanings: St. Irenaeus (gold for a king, frankincense for God, myrrh for the one who would die).
- Chalking the door is a custom, not a rule: the Directory on Popular Piety, 118, names it.
- In the East, January 6 is Theophany (Christ's baptism). The Theophany lesson covers that.

## Sources

Same system as Advent: `claims:` in `lesson.yml`, each with exact quotes; `sources-checked.json` records which matched.
Sources: Catechism 528 and 535 (vatican.va), Matthew 2 and Isaiah 60 with NABRE notes (bible.usccb.org), St. Irenaeus,
Against Heresies III.9.2, and the Catholic Encyclopedia's Magi and Epiphany articles (newadvent.org), the Directory on
Popular Piety 106 and 118 (vatican.va), and the Universal Norms 37 (catholicculture.org). Christ Our Pascha isn't
used yet. No Wikipedia.

## Build

```
cd projects/threejs-lessons/epiphany
python3 ../make_data.py lesson.yml lesson.json --voice ../models/   # computer voice (see ../README.md); leave off for no voice
python3 build.py
```

The page fetches `audio/`, so open it from a local server (`python3 -m http.server`).

`build.py` uses the shared `../core.js` and `../player.js` unchanged, adds `kit.js` (this lesson's set and props), and
writes `index.html`.

## Suggested format changes (not made)

The shared files stay as they are. These would make the next lesson easier:

1. **A `kicker:` field** for the title card's small line. `build.py` patches the built copy so it reads
   `LESSON.kicker` instead of the fixed "A Catechism lesson for Advent".
2. **A hook for tray icons** (`window.LessonIcons`): the gift pictures in the build tray. Also patched in the built copy.
3. **Lesson kits:** a `kit.js` next to a lesson adding `SETS` and `PROPS`, loaded by the shared `build.py`.
4. **Move the creche and the door into core** if other lessons use them (Christmas will want the creche).
5. **A "reach high" pose** (frame 11?) for doors, shelves and the board's top line.
6. **More than one quote card** per lesson, and a picture card that can follow a quote.

## Files

| File | What it does |
|---|---|
| `lesson.yml` | The lesson: words, cues, questions, sources and claims |
| `kit.js` | The `epiphany-corner` set (the prayer corner plus a front door) and props: `creche`, `house-door` |
| `page.html`, `build.py` | Assemble `index.html` |
| `audio/` | The computer voice, one file per section and recap question, plus `tts-cache.json` |
| `sources-checked.json` | Which quotes matched, and when |
| `lesson.json`, `index.html` | Built; don't edit by hand |
