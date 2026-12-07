"""Check every quote in a lesson's `claims:` word for word against its real source, like Angelio's
`npm run check-songs`. Pages are fetched once and kept as text in sources/ (not committed); a book kept on this Mac
(`file:`, e.g. sources-local/ugcc-catechism.txt made with pdftotext) is read from disk.

  python3 check_sources.py lesson.yml

Each quote gets ✓ (found word for word), ✗ (not found: fix it) or ? (the source couldn't be read here).
A ✓ is recorded in sources-checked.json with today's date, and the lesson's Sources page shows it as checked;
a ✗ removes it. Exit code 1 while anything is ✗ or ?.
"""
import datetime, html, json, os, re, sys, time, unicodedata, urllib.error, urllib.request

import yaml


def norm(s):
    """Words only: case, accents, punctuation and line breaks don't count (the same rule as Angelio's check)."""
    s = unicodedata.normalize("NFKD", s).lower().replace("‘", "'").replace("’", "'")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9']+", " ", s)).strip()


def key(q):
    return f"{q['from']}: {norm(q['text'])}"


def text_of(page):
    page = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", page)
    page = re.sub(r"(?is)<sup.*?</sup>", " ", page)              # footnote numbers
    page = html.unescape(re.sub(r"<[^>]+>", " ", page))
    return re.sub(r"\s\*\s", " ", page)                          # Bible footnote markers


def read_source(src, here):
    if src.get("file"):                                          # a book kept on this computer
        path = os.path.join(here, src["file"])
        if os.path.exists(path):
            return open(path, encoding="utf-8", errors="replace").read()
        if not src.get("url") or src["url"].lower().endswith(".pdf"):
            raise OSError(f"{src['file']} isn't on this computer")
    cache = os.path.join(here, "sources", f"{src['id']}.txt")
    if os.path.exists(cache):
        return open(cache, encoding="utf-8").read()
    req = urllib.request.Request(src["url"], headers={"User-Agent": "lesson-quote-check/1.0"})
    for wait in (0, 20, 60):                                     # some sites turn scripts away for a minute
        if wait:
            print(f"  … {src['label']} didn't answer; asking again in {wait} s")
            time.sleep(wait)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                raw, ctype = r.read(), r.headers.get("content-type", "")
            break
        except urllib.error.HTTPError as e:
            if e.code not in (403, 429, 503) or wait == 60:
                raise
    latin = re.search(r"8859-1|windows-1252", ctype, re.I) or "vatican.va" in src["url"]
    text = text_of(raw.decode("latin-1" if latin else "utf-8", errors="replace"))
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    open(cache, "w", encoding="utf-8").write(text)
    return text


def main():
    yml = sys.argv[1] if len(sys.argv) > 1 else "lesson.yml"
    here = os.path.dirname(os.path.abspath(yml))
    lesson = yaml.safe_load(open(yml, encoding="utf-8"))
    sources = {s["id"]: s for s in lesson.get("sources") or []}
    record_path = os.path.join(here, "sources-checked.json")
    record = json.load(open(record_path, encoding="utf-8")) if os.path.exists(record_path) else {}
    texts, bad, unchecked, today = {}, 0, 0, datetime.date.today().isoformat()

    for claim in lesson.get("claims") or []:
        print(f"\n{claim['says']}")
        for q in claim["quotes"]:
            cite = q.get("cite", q["from"])
            src = sources.get(q["from"])
            if not src:
                bad += 1; print(f"  ✗ {cite}: no source called \"{q['from']}\" under sources:"); continue
            if src["id"] not in texts:
                try:
                    raw = read_source(src, here)
                    texts[src["id"]] = norm(raw) + " | " + norm(re.sub(r"(\w)\s?-\s+(\w)", r"\1\2", raw))
                except Exception as e:                           # noqa: BLE001: any failure means "couldn't read"
                    texts[src["id"]] = None
                    print(f"  ! couldn't read {src['label']} ({e}); its quotes can't be checked here")
            text = texts[src["id"]]
            parts = [norm(p) for p in re.split(r"…|\.\.\.", q["text"]) if norm(p)]
            if text is None:
                unchecked += 1; print(f"  ? {cite}: \"{q['text']}\"")
            elif all(p in text for p in parts):
                record[key(q)] = {"checked": today, "how": "matched word for word by check_sources.py"}
                print(f"  ✓ {cite}: \"{q['text']}\"")
            else:
                bad += 1; record.pop(key(q), None)
                print(f"  ✗ {cite}: not found word for word: \"{q['text']}\"")

    json.dump(dict(sorted(record.items())), open(record_path, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    if bad:
        print(f"\n{bad} quote(s) need fixing.")
    if unchecked:
        print(f"{'' if bad else chr(10)}{unchecked} quote(s) couldn't be checked: their source couldn't be read here.")
    if not bad and not unchecked:
        print("\nAll quotes match their sources.")
    sys.exit(1 if bad or unchecked else 0)


if __name__ == "__main__":
    main()
