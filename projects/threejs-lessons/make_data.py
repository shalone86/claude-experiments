"""lesson.yml -> lesson.json (+ audio/<section>.m4a with --voice).

  python3 make_data.py lesson.yml lesson.json                      # no voice: made-up word timings, the player beeps
  python3 make_data.py lesson.yml lesson.json --voice models/      # computer voice (Kokoro), one small file per section

The voice is a stand-in that is easy to replace: a section with its own recording (audio/<id>.m4a plus
audio/<id>.words.json from the Lesson Studio's Whisper step) keeps it, and only sections without one get the computer
voice. Cues pinned to a word ("at: Catechism") follow the word, so they still land right after a new take.

Word timings for the computer voice are estimated: each sentence is made on its own (so its start and end are exact),
pauses for commas are found in the sound, and the words in between share the time by their number of sounds."""
import json, os, re, subprocess, sys, tempfile, wave

import numpy as np
import yaml

SR_GAP, LEAD = 0.32, 0.15            # silence between sentences, before the first one


def fake_words(text, rate=1.0):
    t, words = 0.35, []
    for w in text.split():
        dur = (0.16 + 0.045 * len(re.sub(r"[^\w']", "", w))) / rate
        words.append([round(t, 3), round(t + dur * 0.92, 3), w])
        t += dur + (0.28 if w.endswith((",", ";")) else 0.5 if w.endswith((".", "!", "?")) else 0)
    return words


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]


def speech_span(x, sr, thr=0.012):
    """First and last sample louder than thr (smoothed over 10 ms)."""
    env = np.convolve(np.abs(x), np.ones(int(sr * 0.01)) / int(sr * 0.01), mode="same")
    loud = np.nonzero(env > thr)[0]
    return (loud[0], loud[-1]) if len(loud) else (0, len(x) - 1)


def pauses(x, sr, a, b, thr=0.01, min_len=0.09):
    """Quiet stretches inside the speech, as (start, end) samples, longest first."""
    env = np.convolve(np.abs(x), np.ones(int(sr * 0.01)) / int(sr * 0.01), mode="same")
    quiet, out, i = env < thr, [], a
    while i < b:
        if quiet[i]:
            j = i
            while j < b and quiet[j]:
                j += 1
            if j - i >= min_len * sr:
                out.append((i, j))
            i = j
        else:
            i += 1
    return sorted(out, key=lambda p: p[0] - p[1])


def time_words(words, x, sr, weight):
    """[start, end, word] in seconds within one sentence's audio."""
    a, b = speech_span(x, sr)
    breaks = [i for i, w in enumerate(words[:-1]) if w.endswith((",", ";", ":"))]
    gaps = sorted(pauses(x, sr, a, b)[: len(breaks)]) if breaks else []
    if len(gaps) != len(breaks):
        breaks, gaps = [], []
    chunks, starts, spans = [], [0] + [i + 1 for i in breaks], []
    edges = [a] + [p for g in gaps for p in g] + [b]
    for k, s in enumerate(starts):
        e = starts[k + 1] if k + 1 < len(starts) else len(words)
        chunks.append(range(s, e))
        spans.append((edges[2 * k], edges[2 * k + 1]))
    out = []
    for rng, (s0, s1) in zip(chunks, spans):
        ws = [weight(words[i]) for i in rng]
        total, t = sum(ws), s0
        for i, wt in zip(rng, ws):
            d = (s1 - s0) * wt / total
            out.append([t / sr, (t + d * 0.94) / sr, words[i]])
            t += d
    return out


def check_claims(lesson, here):
    """The Sources page: each quote names a source, each claim names real sections, and quotes that
    check_sources.py (or a check before it) matched to the real text are marked with that date."""
    from check_sources import key
    ids = {s["id"] for s in lesson["sections"]}
    srcs = {s["id"] for s in lesson.get("sources") or []}
    path = os.path.join(here, "sources-checked.json")
    done = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    for c in lesson.get("claims") or []:
        for sid in c.get("in") or []:
            if sid not in ids:
                sys.exit(f"claims: \"{c['says']}\" names a section \"{sid}\" that isn't in sections:")
        for q in c["quotes"]:
            if q["from"] not in srcs:
                sys.exit(f"claims: a quote comes from \"{q['from']}\", which isn't in sources:")
            q["checked"] = (done.get(key(q)) or {}).get("checked")


def main():
    src, out = sys.argv[1], sys.argv[2]
    models = sys.argv[sys.argv.index("--voice") + 1] if "--voice" in sys.argv else None
    lesson = yaml.safe_load(open(src))
    check_claims(lesson, os.path.dirname(os.path.abspath(src)))
    here = os.path.dirname(os.path.abspath(out))
    lines = []                                  # (target dict, id, text): sections and recap questions
    for s in lesson["sections"]:
        if s.get("say"):
            lines.append((s, s["id"], s["say"], 0.9 if s.get("quote") else 1.0))
        r = (s.get("ask") or {}).get("recap")
        if r and r.get("say"):
            lines.append((r, f"{s['id']}-recap", r["say"], 1.0))
    if not models:
        for tgt, sid, text, rate in lines:
            tgt["words"] = fake_words(text, rate)
        json.dump(lesson, open(out, "w"), indent=1)
        print("no voice; made-up timings for", len(lines), "lines")
        return

    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(models, "kokoro-v1.0.int8.onnx"), os.path.join(models, "voices-v1.0.bin"))
    v = lesson.get("voice") or {}
    speaker = v.get("speaker", "am_michael")
    os.makedirs(os.path.join(here, "audio"), exist_ok=True)

    say_as = {w.lower(): ipa for w, ipa in (v.get("say_as") or {}).items()}   # words the voice gets wrong, as IPA

    def used(text):
        return {w: ipa for w, ipa in say_as.items() if re.search(rf"\b{re.escape(w)}\b", text, re.I)}

    def speak(sent, speed):
        if not used(sent):
            return k.create(sent, voice=speaker, speed=speed, lang="en-us")
        ph = k.tokenizer.phonemize(sent, "en-us")
        for w, ipa in used(sent).items():
            ph = ph.replace(k.tokenizer.phonemize(w, "en-us"), ipa)
        return k.create(ph, voice=speaker, speed=speed, lang="en-us", is_phonemes=True)

    def weight(w):
        core = re.sub(r"[^\w']", "", w)
        ph = say_as.get(core.lower()) or (k.tokenizer.phonemize(core, "en-us") if core else "")
        return max(len(re.sub(r"[ˈˌː\s]", "", ph)), 1) + 0.6

    cache_path = os.path.join(here, "audio", "tts-cache.json")    # unchanged lines are not made again
    cache = json.load(open(cache_path)) if os.path.exists(cache_path) else {}
    total_bytes = 0
    for tgt, sid, text, rate in lines:
        own = os.path.join(here, "audio", f"{sid}.words.json")
        if os.path.exists(own):               # his recording: keep it
            tgt["words"], tgt["audio"] = json.load(open(own)), f"audio/{sid}.m4a"
            total_bytes += os.path.getsize(os.path.join(here, "audio", f"{sid}.m4a"))
            continue
        key = f"{speaker}|{v.get('speed', 1.0) * rate}|{text}" + (f"|{used(text)}" if used(text) else "")
        m4a = os.path.join(here, "audio", f"{sid}.m4a")
        if sid in cache and cache[sid]["key"] == key and os.path.exists(m4a):
            tgt.update(words=cache[sid]["words"], audio=f"audio/{sid}.m4a", dur=cache[sid]["dur"])
            total_bytes += os.path.getsize(m4a)
            continue
        parts, words, t = [np.zeros(int(24000 * LEAD), np.float32)], [], LEAD
        for sent in sentences(text):
            x, sr = speak(sent, v.get("speed", 1.0) * rate)
            for a, b, w in time_words(sent.split(), x, sr, weight):
                words.append([round(t + a, 3), round(t + b, 3), w])
            parts += [x.astype(np.float32), np.zeros(int(sr * SR_GAP), np.float32)]
            t += len(x) / sr + SR_GAP
        audio = np.concatenate(parts[:-1])
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
            wav = f.name
        with wave.open(wav, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000)
            w.writeframes((np.clip(audio * 1.6, -1, 1) * 32767).astype(np.int16).tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "48k", m4a], check=True)
        os.unlink(wav)
        total_bytes += os.path.getsize(m4a)
        tgt["words"], tgt["audio"], tgt["dur"] = words, f"audio/{sid}.m4a", round(len(audio) / 24000, 3)
        cache[sid] = {"key": key, "words": words, "dur": tgt["dur"]}
        print(f"{sid:22s} {tgt['dur']:5.1f} s  {os.path.getsize(m4a) // 1024:3d} KB")
    json.dump(cache, open(cache_path, "w"))
    lesson["voice"] = {**v, "bytes": total_bytes}
    json.dump(lesson, open(out, "w"), indent=1)
    print("voice total", total_bytes // 1024, "KB")


if __name__ == "__main__":
    main()
