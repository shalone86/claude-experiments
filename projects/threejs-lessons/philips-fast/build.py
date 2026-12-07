"""Assemble this lesson's sample page: page.html + ../core.js + kit.js + ../player.js + lesson.json -> index.html.

  python3 ../make_data.py lesson.yml lesson.json && python3 build.py

Same as ../build.py, plus two things the shared files don't do yet:
  - kit.js (the Nativity Fast wreath) is loaded after core.js;
  - the Sources view for parents is made from lesson.yml's `sources:`, each section's `cites:` and `notes:`.
And one stopgap: the title card's "A Catechism lesson for Advent" line is hard-coded in player.js; here it becomes the
lesson's `kicker:` (only in the built page; player.js itself is unchanged)."""
import html, json, os, sys

import yaml

d = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(d)
page = open(f"{d}/page.html").read()
lesson = json.load(open(f"{d}/lesson.json"))
y = yaml.safe_load(open(f"{d}/lesson.yml"))
lj = json.dumps(lesson, separators=(",", ":")).replace("<", "\\u003c")
core, kit, player = (open(p).read() for p in (f"{up}/core.js", f"{d}/kit.js", f"{up}/player.js"))
old = 'c.fillText("A Catechism lesson for Advent",'
assert player.count(old) == 1, "player.js changed: update the kicker stopgap"
player = player.replace(old, 'c.fillText(LESSON.kicker || "A Catechism lesson for Advent",')
for name, body in (("core", core), ("kit", kit), ("player", player)):
    assert "</script" not in body.lower(), name

e = html.escape
src = {s["id"]: s for s in y.get("sources", [])}


def mark(c):
    out = []
    if str(c.get("checked", "no")).startswith("no"):
        out.append('<span class="mk no">Not checked yet</span>')
    else:
        out.append('<span class="mk ok">Matched</span>')
    return "".join(out)


items = []
for s in y["sections"]:
    cites = s.get("cites") or []
    if not cites:
        continue
    kind = "Question" if s.get("ask") else "Quotation" if s.get("quote") else "Said"
    rows = []
    for c in cites:
        so = src[c["source"]]
        link = f'<a href="{e(so["url"])}" rel="noopener" target="_blank">{e(so["label"])}</a>' if so.get("url") else e(so["label"])
        tag = ' <span class="mk cu">Family custom</span>' if c.get("custom") else ""
        note = f' {e(c["note"])}' if c.get("note") else ""
        rows.append(f'<li>{mark(c)}<span><q>{e(c["text"].strip())}</q>{note}{tag}'
                    f'<span class="who">{e(c["cite"])} · {link}</span></span></li>')
    said = " ".join(str(s.get("say", "")).split())
    items.append(f'<li><p class="said"><small>{kind}</small>{e(said)}</p><ul class="cites">{"".join(rows)}</ul></li>')

notes = "".join(f"<li>{e(n)}</li>" for n in y.get("notes", []))
checked = sum(1 for s in y["sections"] for c in s.get("cites") or [] if not str(c.get("checked", "no")).startswith("no"))
todo = sum(1 for s in y["sections"] for c in s.get("cites") or [] if str(c.get("checked", "no")).startswith("no"))
sources = f"""<section class="band src" id="sources"><div class="wrap">
  <h2>Sources, line by line</h2>
  <p class="lede">For parents: what each line of the lesson rests on, in the exact words of the source. The Catechism of the
  Catholic Church and Christ – Our Pascha (the Ukrainian Catholic catechism) come first; Church pages give the dates; the
  wreath is a home custom, so it's marked as one.</p>
  <p class="legend"><span><span class="mk ok">Matched</span> found word for word on the source page ({checked})</span>
  <span><span class="mk no">Not checked yet</span> Christ – Our Pascha, to check against the book ({todo})</span>
  <span><span class="mk cu">Family custom</span> not Church teaching</span></p>
  <ol class="lines">{"".join(items)}</ol>
  <ul class="notes">{notes}</ul>
</div></section>"""

yml = e(open(f"{d}/lesson.yml").read())
out = (page.replace("{{YML}}", yml).replace("{{LESSON_JSON}}", lj).replace("{{SOURCES}}", sources)
           .replace("{{CORE}}", core).replace("{{KIT}}", kit).replace("{{PLAYER}}", player))
open(f"{d}/index.html", "w").write(out)
print("index.html", len(out.encode()), "bytes;", checked, "matched,", todo, "to check")
