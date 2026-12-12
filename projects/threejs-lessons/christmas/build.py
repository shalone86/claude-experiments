"""Assemble the Christmas sample page: page.html + ../core.js + kit.js + ../player.js + lesson.json + lesson.yml
-> index.html (one file).

  python3 ../make_data.py lesson.yml lesson.json --voice <models>/ && python3 build.py

Same as ../build.py, plus kit.js (the Bethlehem cave and its props) loaded after core.js. Four things the shared
player.js doesn't do yet are patched into the built page only (player.js itself is unchanged; see README, "Format
changes"):
  - the title card's "A Catechism lesson for Advent" line becomes the lesson's `kicker:`;
  - each quote card shows its own section's quote (player.js always shows the first one);
  - kit.js can add icons for the cards (window.LessonKitIcons: a note, a star, a chest, a heart, a moon);
  - the stand-in tags are drawn under the cards, not over them."""
import html, json, os

d = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(d)
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core, kit, player = (open(p).read() for p in (f"{up}/core.js", f"{d}/kit.js", f"{up}/player.js"))


def patch(src, old, new, what):
    assert src.count(old) == 1, f"player.js changed: update the {what} patch in christmas/build.py"
    return src.replace(old, new)


player = patch(player, 'c.fillText("A Catechism lesson for Advent",', 'c.fillText(LESSON.kicker || "A Catechism lesson for Advent",', "kicker")
player = patch(player, "const qs = TL.sections.find((s) => s.quote);",
               "const qc = st.card && (st.card.kind ? st.card : st.card.was), "
               "qs = (qc && TL.sections.find((s) => s.quote && s.id === qc.from)) || TL.sections.find((s) => s.quote);",
               "quote card")
player = patch(player, "const ICONS = {", "const ICONS = { ...(window.LessonKitIcons || {}),", "icons")
# the stand-in tags go under the cards (player.js draws them over the quote card, where they hid its words)
tags_at = player.find("    // stand-in tags above the stand-ins' heads")
tags_end = player.find("\n    const a = st.ask;", tags_at)
assert tags_at > 0 and tags_end > 0, "player.js changed: update the stand-in tags patch in christmas/build.py"
tags = player[tags_at:tags_end + 1]
player = patch(player[:tags_at] + player[tags_end + 1:], "    // title card\n", tags + "    // title card\n", "stand-in tags")
for name, body in (("core", core), ("kit", kit), ("player", player)):
    assert "</script" not in body.lower(), name

yml = html.escape(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj)
           .replace("{{CORE}}", core).replace("{{KIT}}", kit).replace("{{PLAYER}}", player))
assert "{{" not in out, "page.html has a placeholder build.py doesn't fill"
open(f"{d}/index.html", "w").write(out)
print("index.html", len(out.encode()), "bytes")
