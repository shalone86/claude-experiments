// Lesson player (browser): plays a lesson.json made by the Lesson Studio, lets a child answer the ask by tapping,
// and saves the whole lesson as an MP4. The scene comes from core.js; this file adds the words on screen (captions,
// title and quote cards, the tap ring), the sound, the clock and the export. Same drawOverlay() for screen and MP4.
{
  "use strict";
  const LESSON = JSON.parse(document.getElementById("lesson-data").textContent);
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").trim();
  const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
  const FONT_D = "'Baloo 2', 'Trebuchet MS', sans-serif", FONT_T = "Nunito, 'Segoe UI', sans-serif";

  // ───────── the scene on screen ─────────
  const box = $("stage");
  const gl = document.createElement("canvas"), ov = document.createElement("canvas");
  gl.className = "gl"; ov.className = "ov";
  box.prepend(gl, ov);
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const stage = LessonCore.buildStage(THREE, LESSON);
  const TL = stage.timeline;
  const octx = ov.getContext("2d");
  let VW = 1280, scale = 1;
  const fit = () => {
    const w = box.clientWidth, h = Math.round(w * 9 / 16), dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr);
    stage.camera.aspect = w / h; stage.camera.updateProjectionMatrix();
    VW = clamp(w, 720, 1280); scale = (w * dpr) / VW;   // small screens draw words relatively bigger
  };
  const ro = new ResizeObserver(fit); ro.observe(box); fit();

  // ───────── captions: each section's words in short lines ─────────
  const chunks = [];
  for (const s of TL.sections) {
    let cur = [];
    const push = () => { if (cur.length) chunks.push({ sec: s, words: cur, a: cur[0][0], b: cur[cur.length - 1][1] }); cur = []; };
    for (const w of s.words) {
      cur.push(w);
      const len = cur.map((x) => x[2]).join(" ").length;
      if (/[.!?]$/.test(w[2]) || len > 40 || (/[,;]$/.test(w[2]) && len > 22)) push();
    }
    push();
  }
  for (let i = 0; i < chunks.length; i++) chunks[i].until = Math.min(chunks[i].b + 0.9, chunks[i + 1] && chunks[i + 1].sec === chunks[i].sec ? chunks[i + 1].a : Infinity, chunks[i].sec.t1);
  // the quote card: which words are the highlighted phrase
  for (const s of TL.sections) if (s.quote) {
    const want = norm(s.quote.highlight || "").split(" ").filter(Boolean), got = s.words.map((w) => norm(w[2]));
    s.hl = new Set();
    for (let i = 0; want.length && i + want.length <= got.length; i++) if (want.every((w, j) => got[i + j] === w)) for (let j = 0; j < want.length; j++) s.hl.add(i + j);
  }

  // ───────── drawing the words and rings over the picture ─────────
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function project(cam, v, W, H) { const p = v.clone().project(cam); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, ok: p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2 }; }
  function wrap(c, words, maxW) {
    const lines = []; let line = [], w = 0;
    const sp = c.measureText(" ").width;
    words.forEach((word, i) => {
      const ww = c.measureText(word).width;
      if (line.length && w + sp + ww > maxW) { lines.push(line); line = []; w = 0; }
      line.push({ word, i, ww }); w += (line.length > 1 ? sp : 0) + ww;
    });
    if (line.length) lines.push(line);
    return { lines, sp };
  }
  function cardK(st, t, kind) {
    const c = st.card;
    if (c && c.kind === kind) return smooth((t - c.at) / 0.5);
    if (c && c.off != null && c.was && c.was.kind === kind) return 1 - smooth((t - c.off) / 0.5);
    return 0;
  }

  /** Everything 2D, drawn in a VW-wide space: the same call for the screen and for each MP4 frame. */
  function drawOverlay(c, st, t, o) {
    const W = o.VW, H = W * 9 / 16, cam = o.camera;
    c.save(); c.setTransform(o.scale, 0, 0, o.scale, 0, 0); c.clearRect(0, 0, W, H);
    c.textBaseline = "alphabetic";
    // title card
    const kt = cardK(st, t, "title");
    if (kt > 0) {
      c.globalAlpha = kt;
      const g = c.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, "rgba(18,10,30,0)"); g.addColorStop(1, "rgba(18,10,30,0.85)");
      c.fillStyle = g; c.fillRect(0, H * 0.45, W, H * 0.55);
      const lift = (1 - kt) * 14;
      c.fillStyle = "#f2b84b"; c.font = `800 24px ${FONT_T}`; c.fillText("A Catechism lesson for Advent", 56, H - 128 + lift);
      c.fillStyle = "#fff4e0"; c.font = `800 72px ${FONT_D}`; c.fillText(LESSON.title, 52, H - 62 + lift);
      c.globalAlpha = 1;
    }
    // quote card: the words light up as they are read
    const kq = cardK(st, t, "quote");
    const qs = TL.sections.find((s) => s.quote);
    if (kq > 0 && qs) {
      c.globalAlpha = kq;
      c.font = `700 30px ${FONT_T}`;
      const words = qs.words.map((w) => w[2]);
      words[0] = "“…" + words[0]; words[words.length - 1] += "”";
      const pw = Math.min(W * 0.46, 560), px = W - pw - 36, py = 34 + (1 - kq) * 12;
      const { lines, sp } = wrap(c, words, pw - 64), lh = 40, ph = 62 + lines.length * lh + 46;
      c.fillStyle = "rgba(255,246,228,0.95)"; rr(c, px, py, pw, ph, 20); c.fill();
      c.fillStyle = "#e58fb5"; c.fillRect(px, py + 22, 6, ph - 44);
      lines.forEach((line, li) => {
        let x = px + 32; const y = py + 64 + li * lh;
        for (const { word, i, ww } of line) {
          const said = t >= qs.words[i][0] - 0.05;
          const hl = qs.hl && qs.hl.has(i);
          c.globalAlpha = kq * (said ? 1 : 0.32);
          c.fillStyle = hl ? "#6a2fa3" : "#2a1a3a";
          c.font = `${hl ? 900 : 700} 30px ${FONT_T}`;
          c.fillText(word, x, y);
          if (hl && said) c.fillRect(x, y + 6, ww + (line[line.length - 1].i === i ? 0 : sp), 3);
          x += ww + sp;
        }
      });
      c.globalAlpha = kq; c.fillStyle = "#6a2fa3"; c.font = `800 22px ${FONT_T}`; c.textAlign = "right";
      c.fillText(qs.quote.cite, px + pw - 30, py + ph - 24); c.textAlign = "left";
      c.globalAlpha = 1;
    }
    // stand-in tags above the stand-ins' heads (on screen only)
    if (o.tags) for (const [name, a] of Object.entries(stage.cast)) {
      if (!a.standIn) continue;
      const p = project(cam, o.stageRef.anchor(name), W, H);
      if (!p.ok) continue;
      const label = `Stand-in for your ${LESSON.stage.cast[name].character} .vox`;
      c.font = `800 15px ${FONT_T}`;
      const tw = c.measureText(label).width + 22, x = clamp(p.x - tw / 2, 8, W - tw - 8), y = clamp(p.y - 42, 8, H - 40);
      c.fillStyle = "rgba(30,20,48,0.78)"; rr(c, x, y, tw, 28, 14); c.fill();
      c.fillStyle = "#e9dcff"; c.fillText(label, x + 11, y + 19);
    }
    // the ask: a ring where to tap, the tap itself, sparkles after
    if (st.ask) {
      const a = st.ask, hit = o.stageRef.anchor(a.tap), p = project(cam, hit, W, H);
      if (p.ok) {
        let ring = 0, R = 40;
        if (o.waitedFor >= 0) {                                        // a child is playing: hint after a few seconds
          if (o.waitedFor > (a.hint ?? 4)) { ring = smooth((o.waitedFor - (a.hint ?? 4)) / 0.6); R = 38 + Math.sin(o.waitedFor * 5) * 5; }
        } else if (o.watch && t >= a.waitAt - 0.2 && t < a.autoAt) {  // watching straight through: show where the tap lands
          const k = clamp((t - a.waitAt + 0.2) / (a.autoAt - a.waitAt));
          ring = Math.sin(Math.min(k, 0.999) * Math.PI) ** 0.5; R = 70 - 36 * smooth(k);
        }
        if (ring > 0) {
          c.globalAlpha = ring; c.strokeStyle = "#f2b84b"; c.lineWidth = 6;
          c.beginPath(); c.arc(p.x, p.y, R, 0, Math.PI * 2); c.stroke();
          c.lineWidth = 2; c.strokeStyle = "#fff4e0"; c.beginPath(); c.arc(p.x, p.y, R + 9, 0, Math.PI * 2); c.stroke();
          c.globalAlpha = 1;
        }
        const since = t - a.autoAt;
        if (since >= 0 && since < 0.7) {                                // the tap ripple
          const k = since / 0.7;
          c.globalAlpha = 1 - k; c.strokeStyle = "#fff4e0"; c.lineWidth = 5;
          c.beginPath(); c.arc(p.x, p.y, 20 + k * 60, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
        }
        if (since >= 0 && since < 1.8) {                                // sparkles rising from the flame
          for (let i = 0; i < 12; i++) {
            const r1 = hashStr("s" + i), r2 = hashStr("t" + i), k = clamp((since - r2 * 0.4) / 1.3);
            if (k <= 0 || k >= 1) continue;
            const ang = r1 * Math.PI * 2, dist = 26 + k * (50 + r2 * 50);
            const x = p.x + Math.cos(ang) * dist, y = p.y - 50 + Math.sin(ang) * dist * 0.6 - k * 30, s = (1 - k) * (6 + r1 * 6);
            c.globalAlpha = 1 - k; c.fillStyle = i % 3 ? "#ffd66b" : "#ffffff";
            c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.3, y - s * 0.3); c.lineTo(x + s, y); c.lineTo(x + s * 0.3, y + s * 0.3);
            c.lineTo(x, y + s); c.lineTo(x - s * 0.3, y + s * 0.3); c.lineTo(x - s, y); c.lineTo(x - s * 0.3, y - s * 0.3); c.fill();
          }
          c.globalAlpha = 1;
        }
      }
    }
    for (const m of o.misses || []) {                                   // gentle ring where a tap missed
      const k = (o.now - m.at) / 0.5; if (k > 1) continue;
      c.globalAlpha = 1 - k; c.strokeStyle = "#c7b8d9"; c.lineWidth = 3;
      c.beginPath(); c.arc(m.x, m.y, 12 + k * 26, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
    }
    // captions, word by word (not during the quote card: it is the text)
    if (o.cc && kq < 0.3) {
      const ch = chunks.find((x) => t >= x.a - 0.15 && t < x.until);
      if (ch) {
        c.font = `800 30px ${FONT_T}`;
        const { lines, sp } = wrap(c, ch.words.map((w) => w[2]), W - 160), lh = 40;
        const widths = lines.map((l) => l.reduce((s, x) => s + x.ww, 0) + sp * (l.length - 1));
        const bw = Math.max(...widths) + 44, bh = lines.length * lh + 22, bx = (W - bw) / 2, by = H - bh - 26;
        c.fillStyle = "rgba(20,12,32,0.74)"; rr(c, bx, by, bw, bh, 16); c.fill();
        lines.forEach((l, li) => {
          let x = (W - widths[li]) / 2; const y = by + 41 + li * lh;
          for (const { word, i, ww } of l) {
            const [a, b] = ch.words[i];
            c.fillStyle = t >= a && t < b + 0.08 ? "#f2b84b" : t >= a ? "#fff4e0" : "rgba(255,244,224,0.6)";
            c.fillText(word, x, y); x += ww + sp;
          }
        });
      }
    }
    // a small mark so a saved sample can't pass for the real thing
    c.font = `800 15px ${FONT_T}`;
    const badge = "Sample · beeps for your voice, grey stand-ins for your people";
    const bw = c.measureText(badge).width + 22;
    c.fillStyle = "rgba(20,12,32,0.6)"; rr(c, W - bw - 14, 14, bw, 26, 13); c.fill();
    c.fillStyle = "#e9dcff"; c.fillText(badge, W - bw - 3, 32);
    c.restore();
  }

  // ───────── sound: beeps where his recording will go, a chime when the candle lights ─────────
  const SR = 48000;
  let voiceBuf = null;
  async function makeVoice() {
    const off = new OfflineAudioContext(1, Math.ceil(TL.duration * SR), SR);
    const out = off.createGain(); out.gain.value = 0.9;
    const lp = off.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
    lp.connect(out); out.connect(off.destination);
    for (const s of TL.sections) for (const [a, b, w] of s.words) {
      const n = Math.max(1, Math.round(w.replace(/[^a-z]/gi, "").length / 3.2)), step = (b - a) / n;
      for (let k = 0; k < n; k++) {                                     // one soft blip per syllable-ish
        const t0 = a + k * step, t1 = t0 + step * 0.85, f = (s.quote ? 150 : 185) * (1 + hashStr(w + k) * 0.35);
        const o = off.createOscillator(), g = off.createGain();
        o.type = "triangle"; o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f * 0.92, t1);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16, t0 + 0.025); g.gain.linearRampToValueAtTime(0, t1);
        o.connect(g); g.connect(lp); o.start(t0); o.stop(t1 + 0.02);
      }
    }
    for (const a of TL.asks) if (a.then && a.then.sound === "chime") {
      [[1046.5, 0], [1568, 0.06], [2093, 0.12]].forEach(([f, d]) => {
        const o = off.createOscillator(), g = off.createGain(), t0 = a.autoAt + d;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.22, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 1.8);
        o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 1.9);
      });
    }
    voiceBuf = await off.startRendering();
  }
  const voiceReady = makeVoice().catch(() => null);

  // ───────── the clock ─────────
  let t = 0, playing = false, waiting = null, waitStart = 0, mode = "play", cc = true, tags = true, answered = new Set();
  let actx = null, src = null, at0 = 0, t0 = 0, perf0 = 0;
  const misses = [];
  function startAudio(from) {
    stopAudio();
    t0 = from; perf0 = performance.now() / 1000;
    if (actx && voiceBuf) {
      src = actx.createBufferSource(); src.buffer = voiceBuf; src.connect(actx.destination);
      src.start(0, Math.min(from, voiceBuf.duration - 0.01)); at0 = actx.currentTime;
    }
  }
  function stopAudio() { if (src) { try { src.stop(); } catch (e) {} src.disconnect(); src = null; } }
  const clockNow = () => src ? t0 + (actx.currentTime - at0) : t0 + (performance.now() / 1000 - perf0);
  async function play() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (actx && actx.state === "suspended") actx.resume().catch(() => {});
    await voiceReady;
    if (t >= TL.duration - 0.05) { t = 0; answered.clear(); }
    playing = true; if (!waiting) startAudio(t);
    ui();
  }
  function pause() { playing = false; stopAudio(); ui(); }
  function seek(nt) { t = clamp(nt, 0, TL.duration); waiting = null; answered = new Set([...answered].filter((id) => TL.asks.find((a) => a.section === id).autoAt <= t)); if (playing) startAudio(t); ui(); }
  function answer(a) { answered.add(a.section); waiting = null; t = a.autoAt; if (!playing) playing = true; startAudio(t); ui(); }

  // a tap on the picture: during an ask it is the child's answer, otherwise play/pause
  const ray = new THREE.Raycaster();
  ov.addEventListener("pointerdown", (e) => {
    const r = ov.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const st = stage.state(t), a = st.ask && TL.asks.find((q) => q.section === st.ask.section);
    if (mode === "play" && a && t < a.autoAt && (waiting || playing)) {
      ray.setFromCamera({ x: x / r.width * 2 - 1, y: -(y / r.height) * 2 + 1 }, stage.camera);
      const hitBox = stage.target(a.tap);
      const p = project(stage.camera, stage.anchor(a.tap), r.width, r.height);
      const near = Math.hypot(p.x - x, p.y - y) < Math.max(34, r.width * 0.045);   // generous for small fingers
      if ((hitBox && ray.intersectObject(hitBox).length) || near) return answer(a);
      misses.push({ x: x * (VW / r.width), y: y * (VW / r.width), at: performance.now() / 1000 });
      return;
    }
    playing ? pause() : play();
  });

  // ───────── controls ─────────
  const scrub = $("scrub"), timeEl = $("time"), playBtn = $("play"), bigPlay = $("bigplay"), waitBar = $("waitbar");
  scrub.max = TL.duration.toFixed(2);
  const marks = $("marks");
  marks.innerHTML = TL.sections.map((s) => `<i class="sec" style="left:${(s.t0 / TL.duration * 100).toFixed(2)}%"></i>`).join("")
    + TL.asks.map((a) => `<i class="ask" title="Tap moment" style="left:${(a.waitAt / TL.duration * 100).toFixed(2)}%"></i>`).join("");
  const chips = $("chips");
  chips.innerHTML = TL.sections.map((s) => `<button type="button" data-t="${s.t0}" data-id="${s.id}">${s.id}${s.ask ? " <b>tap</b>" : ""}</button>`).join("");
  chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) seek(+b.dataset.t); });
  scrub.addEventListener("input", () => seek(+scrub.value));
  playBtn.addEventListener("click", () => (playing ? pause() : play()));
  bigPlay.addEventListener("click", play);
  $("skip").addEventListener("click", () => waiting && answer(waiting));
  $("cc").addEventListener("click", (e) => { cc = !cc; e.currentTarget.setAttribute("aria-pressed", cc); });
  $("tags").addEventListener("click", (e) => { tags = !tags; e.currentTarget.setAttribute("aria-pressed", tags); });
  for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => {
    mode = b.dataset.mode;
    for (const x of document.querySelectorAll("[data-mode]")) x.setAttribute("aria-pressed", x === b);
    if (mode === "watch" && waiting) { waiting = null; if (playing) startAudio(t); }
    ui();
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("button, input, textarea, select, a")) return;
    if (e.key === " ") { e.preventDefault(); waiting ? answer(waiting) : playing ? pause() : play(); }
  });
  let lastSec = null;
  function ui() {
    playBtn.textContent = playing ? "Pause" : t >= TL.duration - 0.05 ? "Play again" : "Play";
    playBtn.setAttribute("aria-label", playBtn.textContent);
    bigPlay.hidden = playing || !!waiting;
    waitBar.hidden = !waiting;
  }

  // ───────── the loop ─────────
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    if (playing && !waiting) {
      let nt = clockNow();
      if (mode === "play") for (const a of TL.asks) {
        if (!answered.has(a.section) && t < a.waitAt && nt >= a.waitAt) { nt = a.waitAt; waiting = a; waitStart = now; stopAudio(); ui(); }
      }
      if (nt >= TL.duration) { nt = TL.duration; playing = false; stopAudio(); ui(); }
      t = nt;
    }
    const st = stage.update(t, now);
    renderer.render(stage.scene, stage.camera);
    drawOverlay(octx, st, t, { VW, scale, camera: stage.camera, stageRef: stage, cc, tags, waitedFor: waiting ? now - waitStart : -1,
      watch: mode === "watch", misses, now });
    if (document.activeElement !== scrub) scrub.value = t.toFixed(2);
    timeEl.textContent = `${fmt(t)} / ${fmt(TL.duration)}`;
    if (st.section.id !== lastSec) {
      lastSec = st.section.id;
      for (const b of chips.children) b.setAttribute("aria-current", b.dataset.id === lastSec);
    }
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
  ui();

  // ───────── sizes ─────────
  const spoken = TL.sections.reduce((s, x) => s + x.spoken, 0);
  const kb = (n) => n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  $("sz-lesson").textContent = kb(new Blob([JSON.stringify(LESSON)]).size);
  $("sz-voice").textContent = kb(spoken * 6000);                        // AAC voice at about 48 kbps
  $("sz-video").textContent = kb(TL.duration * 2.5e6 / 8);               // the same minute as a 720p video
  $("sz-dur").textContent = fmt(TL.duration);

  // ───────── save as MP4 (WebCodecs + mp4-muxer, all in this browser) ─────────
  const exBtn = $("export"), exMsg = $("ex-msg"), exBar = $("ex-bar"), exSave = $("ex-save"), exCancel = $("ex-cancel"), exVideo = $("ex-video");
  let downloads = null, cancel = false, lastBlob = null;
  (async () => { try { downloads = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch (e) { downloads = null; } })();
  const loadScript = (url) => new Promise((ok, no) => { if (window.Mp4Muxer) return ok(); const s = document.createElement("script"); s.src = url; s.onload = ok; s.onerror = () => no(new Error("The video library didn't load.")); document.head.append(s); });
  const say = (m) => { exMsg.textContent = m; };

  exBtn.addEventListener("click", async () => {
    if (!("VideoEncoder" in window) || !("VideoFrame" in window)) return say("This browser can't make video files. Chrome or Edge on a computer can, and so can the Mac route in the plan.");
    exBtn.disabled = true; exCancel.hidden = false; exSave.hidden = true; exVideo.hidden = true; cancel = false;
    const W = 1280, H = 720, FPS = 30, N = Math.ceil(TL.duration * FPS);
    let xr = null;
    try {
      say("Getting ready…");
      await loadScript("https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js");
      await voiceReady;
      let vcfg = null;
      for (const codec of ["avc1.42001f", "avc1.4d401f", "avc1.640028"]) {
        const cfg = { codec, width: W, height: H, bitrate: 3_000_000, framerate: FPS, avc: { format: "avc" } };
        if ((await VideoEncoder.isConfigSupported(cfg).catch(() => ({}))).supported) { vcfg = cfg; break; }
      }
      if (!vcfg) throw new Error("This browser can't make H.264 video.");
      let acfg = null;
      if ("AudioEncoder" in window && voiceBuf) for (const cfg of [{ codec: "mp4a.40.2", sampleRate: SR, numberOfChannels: 1, bitrate: 96000 }, { codec: "opus", sampleRate: SR, numberOfChannels: 1, bitrate: 64000 }]) {
        if ((await AudioEncoder.isConfigSupported(cfg).catch(() => ({}))).supported) { acfg = cfg; break; }
      }
      const muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.ArrayBufferTarget(), fastStart: "in-memory", firstTimestampBehavior: "offset",
        video: { codec: "avc", width: W, height: H, frameRate: FPS },
        audio: acfg ? { codec: acfg.codec === "opus" ? "opus" : "aac", numberOfChannels: 1, sampleRate: SR } : undefined,
      });
      let fail = null;
      const venc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { fail = e; } });
      venc.configure(vcfg);
      // a second, hidden stage at 1280×720: the clock runs straight through, frame by frame
      const xc = document.createElement("canvas"); xc.width = W; xc.height = H;
      xr = new THREE.WebGLRenderer({ canvas: xc, antialias: true, preserveDrawingBuffer: true });
      xr.setPixelRatio(1); xr.setSize(W, H, false); xr.shadowMap.enabled = true; xr.shadowMap.type = THREE.PCFSoftShadowMap;
      const xs = LessonCore.buildStage(THREE, LESSON);
      xs.camera.aspect = W / H; xs.camera.updateProjectionMatrix();
      const comp = document.createElement("canvas"); comp.width = W; comp.height = H;
      const cc2 = comp.getContext("2d");
      for (let i = 0; i < N; i++) {
        if (cancel) throw new Error("cancelled");
        if (fail) throw fail;
        const ft = i / FPS, st = xs.update(ft, ft);
        xr.render(xs.scene, xs.camera);
        cc2.drawImage(xc, 0, 0);
        drawOverlay(cc2, st, ft, { VW: W, scale: 1, camera: xs.camera, stageRef: xs, cc: true, tags: false, waitedFor: -1, watch: true });
        const vf = new VideoFrame(comp, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        venc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
        while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
        if (i % 6 === 0) { exBar.value = i / N * 0.95; say(`Drawing frame ${i} of ${N}`); await new Promise((r) => setTimeout(r, 0)); }
      }
      await venc.flush(); venc.close();
      if (acfg) {
        say("Adding the sound…");
        const aenc = new AudioEncoder({ output: (ch, meta) => muxer.addAudioChunk(ch, meta), error: (e) => { fail = e; } });
        aenc.configure(acfg);
        const data = voiceBuf.getChannelData(0), step = 4800;
        for (let i = 0; i < data.length; i += step) {
          const n = Math.min(step, data.length - i);
          const ad = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 1, timestamp: Math.round(i / SR * 1e6), data: data.slice(i, i + n) });
          aenc.encode(ad); ad.close();
        }
        await aenc.flush(); aenc.close();
        if (fail) throw fail;
      }
      muxer.finalize();
      lastBlob = new Blob([muxer.target.buffer], { type: "video/mp4" });
      exBar.value = 1;
      say(`Done: ${fmt(TL.duration)} of 720p video, ${kb(lastBlob.size)}${acfg ? (acfg.codec === "opus" ? ", sound in Opus (this browser had no AAC; some TVs won't play it)" : "") : ", no sound (this browser can't encode audio)"}.`);
      try { exVideo.src = URL.createObjectURL(lastBlob); exVideo.hidden = false; exVideo.onerror = () => { exVideo.hidden = true; }; } catch (e) {}
      exSave.hidden = !downloads;
      if (!downloads) say(exMsg.textContent + " Saving files isn't available in this view.");
    } catch (e) {
      exBar.value = 0;
      say(e.message === "cancelled" ? "Stopped." : `That didn't work: ${e.message || e}`);
    } finally {
      if (xr) { xr.dispose(); xr.forceContextLoss(); }
      exBtn.disabled = false; exCancel.hidden = true;
    }
  });
  exCancel.addEventListener("click", () => { cancel = true; });
  exSave.addEventListener("click", async () => {
    if (!downloads || !lastBlob) return;
    try { await downloads.save({ filename: `${LESSON.slug}-sample.mp4`, data: lastBlob }); say("Saved."); }
    catch (e) {
      const code = e && e.code;
      if (code === "declined") say("Not saved.");
      else if (code === "rate_limited") say("A save is already waiting for you. Try again in a moment.");
      else if (code === "host_unavailable") { exSave.hidden = true; say("This app can't save files. Open the page in a browser on a computer to save it."); }
      else { exSave.hidden = true; say("Saving files isn't available in this view."); }
    }
  });
}
