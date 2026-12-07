"""Assemble this lesson's sample page: page.html + ../core.js + kit.js + ../player.js + lesson.json -> index.html.

  python3 ../make_data.py lesson.yml lesson.json && python3 build.py

Same as ../build.py, plus two things the shared files don't do yet:
  - kit.js (the Jesse Tree, its ornaments and camera spots) is loaded after core.js;
  - the question cards can show the ornaments: player.js's card icons are only candles, so here its ICONS also take
    the kit's (LessonCore.icons). Only in the built page; player.js itself is unchanged."""
import html, json, os

d = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(d)
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core, kit, player = (open(p).read() for p in (f"{up}/core.js", f"{d}/kit.js", f"{up}/player.js"))
old = "const ICONS = {"
assert player.count(old) == 1, "player.js changed: update the card icon stopgap"
player = player.replace(old, "const ICONS = { ...(LessonCore.icons || {}),")
for name, body in (("core", core), ("kit", kit), ("player", player)):
    assert "</script" not in body.lower(), name
yml = html.escape(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj)
           .replace("{{CORE}}", core).replace("{{KIT}}", kit).replace("{{PLAYER}}", player))
open(f"{d}/index.html", "w").write(out)
print("index.html", len(out.encode()), "bytes")
