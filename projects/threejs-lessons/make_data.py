"""lesson.yml -> lesson.json, with stand-in word timings.

In the real workflow the Lesson Studio already writes audio/<section>.words.json (Whisper) after each recording;
here we pretend: a steady talking pace, slower for the quotation, a breath after commas and full stops."""
import json, re, sys, yaml

src, out = sys.argv[1], sys.argv[2]
lesson = yaml.safe_load(open(src))

def fake_words(text, rate):
    t, words = 0.35, []
    for w in text.split():
        core = re.sub(r"[^\w']", "", w)
        length = 0.16 + 0.045 * len(core)
        dur = length / rate
        words.append([round(t, 3), round(t + dur * 0.92, 3), w])
        t += dur
        if w.endswith((",", ";")):
            t += 0.28
        elif w.endswith((".", "!", "?")):
            t += 0.5
    return words

for s in lesson["sections"]:
    if s.get("say"):
        s["words"] = fake_words(s["say"], 0.82 if s.get("quote") else 1.0)
        s["audio"] = f"audio/{s['id']}.m4a"

json.dump(lesson, open(out, "w"), indent=1)
total = sum((s["words"][-1][1] if s.get("words") else 0) for s in lesson["sections"])
print("spoken seconds", round(total, 1))
