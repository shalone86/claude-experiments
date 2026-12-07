"""Assemble this lesson's sample page: page.html + ../core.js + kit.js + ../player.js + lesson.json + lesson.yml
-> index.html (one file).

  python3 ../make_data.py lesson.yml lesson.json && python3 build.py

Same as ../build.py, plus kit.js (the stable, the gifts and the front door) loaded after core.js. Two stopgaps change
only the built copy of player.js, never the shared file (see README, "Suggested format changes"):
  - the title card's "A Catechism lesson for Advent" line becomes the lesson's `kicker:`;
  - kit.js can add small card icons (the gifts) through window.LessonIcons."""
import html, json, os

d = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(d)
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core, kit, player = (open(p).read() for p in (f"{up}/core.js", f"{d}/kit.js", f"{up}/player.js"))
for old, new in (('c.fillText("A Catechism lesson for Advent",', 'c.fillText(LESSON.kicker || "A Catechism lesson for Advent",'),
                 ("const ICONS = {", "const ICONS = { ...(window.LessonIcons || {}),")):
    assert player.count(old) == 1, f"player.js changed: update the stopgap for {old!r}"
    player = player.replace(old, new)
for name, body in (("core", core), ("kit", kit), ("player", player)):
    assert "</script" not in body.lower(), name
yml = html.escape(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj)
           .replace("{{CORE}}", core).replace("{{KIT}}", kit).replace("{{PLAYER}}", player))
open(f"{d}/index.html", "w").write(out)
print("index.html", len(out.encode()), "bytes")
