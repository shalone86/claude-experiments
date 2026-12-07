"""Assemble this lesson's sample page: page.html + ../core.js + kit.js + ../player.js + lesson.json -> index.html.

  python3 ../make_data.py lesson.yml lesson.json --voice <kokoro models folder>   # or without --voice: beeps
  python3 build.py

Same as ../build.py, plus:
  - kit.js (this lesson's set and props) is loaded after core.js;
  - stopgap: the title card's "A Catechism lesson for Advent" line is hard-coded in player.js; in the built page it
    becomes the lesson's `kicker:` (player.js itself is unchanged; see the README for the suggested fix)."""
import html, json, os

d = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(d)
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core, kit, player = (open(p).read() for p in (f"{up}/core.js", f"{d}/kit.js", f"{up}/player.js"))
old = 'c.fillText("A Catechism lesson for Advent",'
assert player.count(old) == 1, "player.js changed: update the kicker stopgap"
player = player.replace(old, 'c.fillText(LESSON.kicker || "A Catechism lesson for Advent",')
for name, body in (("core", core), ("kit", kit), ("player", player)):
    assert "</script" not in body.lower(), name
yml = html.escape(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj)
           .replace("{{CORE}}", core).replace("{{KIT}}", kit).replace("{{PLAYER}}", player))
assert not any(f"{{{{{k}}}}}" in out for k in ("YML", "LESSON_JSON", "CORE", "KIT", "PLAYER")), "a placeholder was left"
open(f"{d}/index.html", "w").write(out)
quotes = [q for c in lesson.get("claims") or [] for q in c["quotes"]]
print("index.html", len(out.encode()), "bytes;", sum(1 for q in quotes if q.get("checked")), "of", len(quotes), "quotes matched")
