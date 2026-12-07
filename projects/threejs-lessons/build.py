"""Assemble the sample page: page.html + core.js + player.js + lesson.json + lesson.yml -> index.html (one file)."""
import html, json, sys
d = sys.argv[1] if len(sys.argv) > 1 else "."
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core = open(f"{d}/core.js").read()
player = open(f"{d}/player.js").read()
for name, body in (("core", core), ("player", player)):
    assert "</script" not in body.lower(), name
yml = html.escape(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj)
           .replace("{{CORE}}", core).replace("{{PLAYER}}", player))
open(f"{d}/index.html", "w").write(out)
print("index.html", len(out.encode()), "bytes")
