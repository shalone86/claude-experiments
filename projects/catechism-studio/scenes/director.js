/* Catechism scene director.
 *
 * Plays one scene on top of the Catechism Mannequin Studio (window.CatechismStudio):
 * narration clips in order, each with a caption, a pose, and a camera move, plus
 * tap-the-prop checkpoints and a closing card. A scene file only describes WHAT happens:
 *
 *   CatechismDirector.play({
 *     lesson: 'Lesson 5', title: '...', audioBase: 'scenes/audio/lesson-05/',
 *     character: { body, outfit, wig, beard, hairColor, pose },
 *     lighting: 'caravaggio', atmosphere: 'dust',
 *     build(studio, stage) { ...add props to stage...; return { tappables: { name: object3D } }; },
 *     tick(dt, time) { ...optional per-frame prop animation... },
 *     beats: [
 *       { audio: 'l1', dur: 6.4, caption: '...', pose: 'thinker', camera: {...} },
 *       { audio: 'l2', dur: 11.6, caption: '...', quote: { text, cite, tradition: 'West' } },
 *       { checkpoint: { correct: 'lamp', feedback: { lamp: {audio, dur, caption}, watch: {...}, other: {...} } },
 *         audio: 'l4', dur: 7.2, caption: '...' },
 *       { card: { heading, sections: [{ label, text }] } }
 *     ]
 *   });
 *
 * `dur` (seconds) times the word-by-word text reveal, and runs the beat silently if a clip cannot play.
 *
 * On-screen words (all optional, per beat):
 *   caption ................ revealed word by word across the clip
 *   quote: { text, cite, tradition, at, emphasis: ['wisdom', ...] }
 *                            `at` = second in the clip where the quotation itself starts; words in
 *                            `emphasis` turn gold as they are spoken; the citation lands at the end
 *   headline: { text, at, hold }   a large title line that sweeps in beside the figure
 * Presenter (automatic): the mouth moves with the words, the brow lifts on emphasis words, the lids
 *   press in an occasional blink, and the head turns toward `look`:
 *   look: 'camera' (default) | false (keep the pose's own head angle) | a prop name from build()'s
 *         tappables | [x, y, z]
 * Scenery: backdrop: 'west' | 'east' (omit for the plain dark studio). Sparse on purpose: a wall, a floor
 *   and one or two shapes that catch light, so the eye stays on the presenter and the words.
 * Mood: scenes run darker than the studio (exposure: 0.74 by default, with a vignette); set
 *   exposure on the scene to change it.
 * Checkpoints: everything the viewer can tap is marked ON SCREEN while the scene waits: a gold ring and
 *   a name label on each object, and a "Your turn" panel with the question. Nothing relies on the
 *   narration alone.  checkpoint: { question, options: { name: 'Label' }, correct, hint, review, feedback }
 * Review: before the last card, every checkpoint comes back as a multiple-choice question (same
 *   question and options; `review` is the one-line explanation shown after answering). The last card
 *   (the scratch prompt) appears only after the review.
 * Cutaways (per beat): leave the presenter and SHOW what the narration is explaining. The clip keeps
 *   playing and the caption stays; every part appears at its own second (`at`) in the clip.
 *   cutaway: { kind: 'compare', at, until, title, left: { heading, points: [{ text, at }] }, right: {...} }
 *            two columns set against each other (not this / but this; West / East; before / after)
 *   cutaway: { kind: 'chain', at, until, title, items: [{ text, sub, at }] }
 *            steps joined by arrows that draw themselves, for a sequence or a line of reasoning
 *   cutaway: { kind: 'labels', items: [{ on: '<prop name>', text, at }] }
 *            stays in the 3D scene and pins a short label to a prop (pair it with a camera on the props);
 *            an item may also have `until`, so neighbouring labels take turns instead of overlapping
 *   compare and chain cover the scene with a dark panel; `at`/`until` on the cutaway itself say when it
 *   opens and closes (default: the whole beat).
 * No micromovements (owner, 2026-12-18): a figure moves from one pose to the next and holds it. Do not add
 *   small continuous motion to arms, hands or bystanders. Breathing, blinking and the presenter's slow head
 *   and weight shift are the only idle motion.
 * Places (scene cutaways): def.places = { jordan: { backdrop: 'jordan', character: {...} } } and place: 'jordan' on a beat
 *   cut the whole picture to another setting with its own figure while the narration carries on. See PLACES.
 * Seek bar: along the bottom edge, in true seconds for the voice in use, with a tick at each checkpoint.
 *   Click, drag, or use the arrow keys (5 s) when it has focus. Seeking rebuilds lighting, props and pose
 *   for the chosen moment; seeking past a checkpoint skips it (the review quiz still asks it).
 * Camera (per beat): camera: { theta, phi, radius, target, rate }, plus
 *   cut: true .............. jump to this shot instead of gliding
 *   move: { theta, phi, radius, target: [dx,dy,dz] }   slow travel added over the beat (default: a
 *                            gentle push-in and arc); a slight hand-held drift is always on
 */
(function () {
  'use strict';
  const studio = window.CatechismStudio;
  if (!studio) return;
  const THREE = studio.THREE;

  const css = `
  #cd-root { position: fixed; inset: 0; z-index: 50; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: #f3ead8; pointer-events: none; }
  #cd-root * { box-sizing: border-box; }
  #cd-tap { position: absolute; inset: 0; pointer-events: auto; }
  #cd-tap.cd-await { cursor: pointer; }
  #cd-top { position: absolute; top: 0; left: 0; right: 0; padding: 14px 18px; display: flex; align-items: center; gap: 12px; background: linear-gradient(#05060acc, #05060a00); }
  #cd-lesson { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #d9b25c; white-space: nowrap; }
  #cd-title { font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 17px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #cd-bar { display: none; }
  #cd-time { font-size: 12px; font-variant-numeric: tabular-nums; color: #cfc6b3; white-space: nowrap; }
  #cd-seek { position: absolute; left: 0; right: 0; bottom: 0; height: 26px; pointer-events: auto; cursor: pointer; touch-action: none; opacity: 0; transition: opacity .4s; outline: none; }
  #cd-root.cd-started #cd-seek { opacity: 1; }
  #cd-seek .cd-trk { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: #ffffff26; transition: height .15s; }
  #cd-seek:hover .cd-trk, #cd-seek:focus-visible .cd-trk, #cd-seek.cd-drag .cd-trk { height: 9px; }
  #cd-seek .cd-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: #d9b25c; }
  #cd-seek .cd-thumb { position: absolute; top: 50%; width: 15px; height: 15px; margin: -7.5px 0 0 -7.5px; border-radius: 50%; background: #f0cf85; box-shadow: 0 0 0 3px #0008; transform: scale(0); transition: transform .15s; }
  #cd-seek:hover .cd-thumb, #cd-seek:focus-visible .cd-thumb, #cd-seek.cd-drag .cd-thumb { transform: scale(1); }
  #cd-seek .cd-tick { position: absolute; top: 0; bottom: 0; width: 5px; margin-left: -2.5px; background: #fff3cf; border-radius: 2px; }
  #cd-seek .cd-tip { position: absolute; bottom: 16px; transform: translateX(-50%); font-size: 11px; font-variant-numeric: tabular-nums; background: #0d1018; border: 1px solid #d9b25c66; border-radius: 6px; padding: 2px 6px; opacity: 0; pointer-events: none; }
  #cd-seek:hover .cd-tip, #cd-seek.cd-drag .cd-tip { opacity: 1; }
  .cd-btn { pointer-events: auto; cursor: pointer; border: 1px solid #d9b25c88; background: #0b0e14cc; color: #f3ead8; border-radius: 999px; padding: 7px 14px; font-size: 13px; }
  .cd-btn:hover { background: #1b1f2a; }
  .cd-btn:focus-visible { outline: 2px solid #d9b25c; outline-offset: 2px; }
  #cd-scrim { position: absolute; left: 0; right: 0; bottom: 0; height: 46%; background: linear-gradient(#05060a00, #05060ab8 55%, #05060af2); opacity: 0; transition: opacity .6s; }
  #cd-scrim.cd-on { opacity: 1; }
  #cd-cap { position: absolute; left: 50%; bottom: 34px; transform: translateX(-50%); width: min(820px, calc(100% - 36px)); text-align: center; font-size: clamp(17px, 2.1vw, 22px); line-height: 1.45; opacity: 0; transition: opacity .35s; text-wrap: balance; text-shadow: 0 1px 12px #000c; }
  #cd-cap.cd-on { opacity: 1; }
  .cd-w { display: inline-block; opacity: 0; transform: translateY(.4em); filter: blur(5px); transition: opacity .45s, transform .55s cubic-bezier(.2,.7,.2,1), filter .45s, color .6s; }
  .cd-w.cd-in { opacity: 1; transform: none; filter: none; }
  .cd-w.cd-em.cd-in { color: #e8c676; }
  #cd-cap .cd-lead { display: block; font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: #c9c2b2; margin-bottom: 10px; }
  #cd-cap .cd-mark { display: block; height: 30px; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 64px; line-height: 64px; color: #d9b25c; opacity: 0; transform: scale(.4) translateY(10px); transition: opacity .5s, transform .7s cubic-bezier(.2,1.4,.3,1); }
  #cd-cap .cd-quote { display: block; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: clamp(20px, 2.9vw, 30px); line-height: 1.32; }
  #cd-cap .cd-quote.cd-long { font-size: clamp(17px, 2.2vw, 23px); line-height: 1.38; }
  #cd-cap .cd-rule { display: block; height: 1px; width: 0; margin: 14px auto 10px; background: linear-gradient(90deg, #d9b25c00, #d9b25c, #d9b25c00); transition: width 1.4s cubic-bezier(.2,.7,.2,1); }
  #cd-cap .cd-cite { display: inline-block; font-size: 11px; letter-spacing: .3em; text-transform: uppercase; color: #d9b25c; opacity: 0; transform: translateY(8px); transition: opacity .6s, transform .6s, letter-spacing 1.2s cubic-bezier(.2,.7,.2,1); }
  #cd-cap .cd-cite b { font-weight: 600; margin-right: .9em; padding: 2px 8px 2px 10px; border: 1px solid #d9b25c88; border-radius: 999px; letter-spacing: .14em; }
  #cd-cap.cd-q .cd-mark { opacity: 1; transform: none; }
  #cd-cap.cd-q .cd-rule { width: min(300px, 60%); }
  #cd-cap.cd-cited .cd-cite { opacity: 1; transform: none; letter-spacing: .14em; }
  #cd-cap .cd-hint { display: block; margin-top: 12px; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #d9b25c; animation: cd-pulse 1.6s ease-in-out infinite; }
  #cd-cap.cd-right { color: #f0d595; }
  #cd-cap.cd-wrong { animation: cd-shake .4s; }
  @keyframes cd-pulse { 50% { opacity: .45; } }
  @keyframes cd-shake { 25% { transform: translateX(calc(-50% - 7px)); } 75% { transform: translateX(calc(-50% + 7px)); } }
  #cd-head { position: absolute; right: 6%; top: 17%; max-width: min(44%, 520px); text-align: right; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: clamp(26px, 4.6vw, 54px); line-height: 1.08; font-weight: 600; text-shadow: 0 2px 24px #000; text-wrap: balance; }
  #cd-head .cd-hw { display: inline-block; opacity: 0; transform: translateX(28px); filter: blur(8px); transition: opacity .7s, transform .9s cubic-bezier(.2,.7,.2,1), filter .7s; }
  #cd-head.cd-on .cd-hw { opacity: 1; transform: none; filter: none; }
  #cd-head.cd-out .cd-hw { opacity: 0; transform: translateX(-18px); filter: blur(6px); transition-delay: 0s !important; }
  #cd-head i { display: block; height: 2px; width: 0; margin: 14px 0 0 auto; background: #d9b25c; transition: width 1.1s cubic-bezier(.2,.7,.2,1) .25s; }
  #cd-head.cd-on i { width: 84px; }
  #cd-head.cd-out i { width: 0; transition-delay: 0s; }
  @media (prefers-reduced-motion: reduce) { .cd-w, #cd-head .cd-hw, #cd-cap .cd-mark, #cd-cap .cd-cite { transform: none !important; filter: none !important; } #cd-cap .cd-hint, #cd-cap.cd-wrong { animation: none; } }
  #cd-vig { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at 50% 46%, #0000 38%, #000000b8 100%); }
  #cd-ask { position: absolute; left: 50%; top: 64px; transform: translate(-50%, -10px); width: min(520px, calc(100% - 32px)); padding: 12px 18px; border-radius: 14px; background: #0d1018e6; border: 1px solid #d9b25c88; text-align: center; opacity: 0; transition: opacity .4s, transform .4s; pointer-events: none; }
  #cd-ask.cd-on { opacity: 1; transform: translate(-50%, 0); }
  #cd-ask b { display: block; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; color: #d9b25c; font-weight: 600; margin-bottom: 4px; }
  #cd-ask span { font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 18px; line-height: 1.3; color: #f3ead6; }
  #cd-marks { position: absolute; inset: 0; pointer-events: none; }
  .cd-mk { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; transition: opacity .35s; }
  #cd-marks.cd-on .cd-mk { opacity: 1; }
  .cd-mk button { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); width: 74px; height: 74px; border-radius: 50%; border: 2px solid #e8c676; background: #d9b25c14; cursor: pointer; pointer-events: none; padding: 0; animation: cd-ring 1.5s ease-in-out infinite; }
  #cd-marks.cd-on .cd-mk button { pointer-events: auto; }
  .cd-mk button:hover, .cd-mk button:focus-visible { background: #d9b25c40; outline: none; border-color: #fff3cf; }
  .cd-mk i { position: absolute; left: 0; top: -46px; transform: translate(-50%, -100%); white-space: nowrap; font-style: normal; font-size: 12px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #14110a; background: #e3c070; padding: 4px 10px; border-radius: 999px; box-shadow: 0 2px 10px #000a; }
  .cd-mk i::after { content: ''; position: absolute; left: 50%; top: 100%; width: 1px; height: 9px; background: #e3c070; }
  @keyframes cd-ring { 0%, 100% { box-shadow: 0 0 0 0 #e8c67688; } 50% { box-shadow: 0 0 0 12px #e8c67600; } }
  .cd-opts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 4px 0 14px; }
  .cd-opt { padding: 12px 14px; border-radius: 12px; border: 1px solid #d9b25c55; background: #151a26; color: #f3ead6; font-size: 15px; text-align: left; cursor: pointer; font-family: inherit; }
  .cd-opt:hover:not(:disabled) { border-color: #d9b25c; background: #1c2333; }
  .cd-opt:disabled { cursor: default; opacity: .55; }
  .cd-opt.cd-ok { border-color: #7fc98a; background: #16301e; opacity: 1; }
  .cd-opt.cd-no { border-color: #d9796c; background: #33181a; opacity: 1; }
  .cd-verdict { min-height: 44px; }
  .cd-verdict b { color: #d9b25c; }
  #cd-cut { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 76px 24px 30vh; box-sizing: border-box; background: radial-gradient(ellipse at 50% 40%, #12100cf2 0%, #050506fa 75%); opacity: 0; transition: opacity .55s; pointer-events: none; }
  #cd-cut.cd-on { opacity: 1; }
  #cd-cut .cd-ct { font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: #d9b25c; margin-bottom: 22px; text-align: center; }
  #cd-cut .cd-it { opacity: 0; transform: translateY(10px); filter: blur(5px); transition: opacity .6s, transform .6s, filter .6s, color .5s; color: #d8cfbd; }
  #cd-cut .cd-it.cd-in { opacity: 1; transform: none; filter: none; }
  #cd-cut .cd-it.cd-now { color: #f0cf85; }
  .cd-cmp { display: grid; grid-template-columns: 1fr 1px 1fr; gap: 0 clamp(18px, 4vw, 44px); width: min(760px, 100%); }
  .cd-cmp > i { background: linear-gradient(#d9b25c00, #d9b25c88, #d9b25c00); }
  .cd-cmp h2 { font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: #9d9482; font-weight: 600; margin: 0 0 14px; }
  .cd-cmp .cd-r h2 { color: #d9b25c; }
  .cd-cmp .cd-l { text-align: right; } .cd-cmp .cd-l .cd-it.cd-in:not(.cd-now) { color: #8f8777; text-decoration: line-through; text-decoration-color: #8f877788; }
  .cd-cmp .cd-it { font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: clamp(20px, 3.4vw, 34px); line-height: 1.25; margin-bottom: 10px; }
  .cd-cmp .cd-r .cd-it { font-size: clamp(26px, 4.6vw, 46px); }
  .cd-chain { display: flex; align-items: stretch; justify-content: center; flex-wrap: nowrap; width: min(900px, 100%); }
  .cd-chain .cd-it { flex: 1 1 0; min-width: 0; max-width: 260px; padding: 16px 14px; border: 1px solid #d9b25c55; border-radius: 14px; background: #0f1219; text-align: center; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: clamp(15px, 2.3vw, 26px); line-height: 1.25; display: flex; flex-direction: column; justify-content: center; }
  .cd-chain .cd-it.cd-now { border-color: #e8c676; box-shadow: 0 0 34px #d9b25c33; }
  .cd-chain .cd-it small { display: block; margin-top: 6px; font-family: system-ui, sans-serif; font-size: 12px; letter-spacing: .04em; color: #9d9482; }
  .cd-chain .cd-ar { flex: 0 0 clamp(22px, 4vw, 54px); align-self: center; height: 2px; margin: 0 6px; background: #d9b25c; transform: scaleX(0); transform-origin: left; transition: transform .6s; position: relative; }
  .cd-chain .cd-ar.cd-in { transform: scaleX(1); }
  .cd-chain .cd-ar::after { content: ''; position: absolute; right: -1px; top: -4px; border-left: 8px solid #d9b25c; border-top: 5px solid #0000; border-bottom: 5px solid #0000; }
  #cd-pins { position: absolute; inset: 0; pointer-events: none; }
  .cd-pin { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; transition: opacity .6s; }
  .cd-pin.cd-in { opacity: 1; }
  .cd-pin span { position: absolute; left: 0; bottom: 128px; transform: translateX(-50%); width: max-content; max-width: 190px; text-align: center; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 17px; line-height: 1.25; color: #f3ead6; background: #0d1018e0; border: 1px solid #d9b25c88; border-radius: 10px; padding: 7px 12px; }
  .cd-pin.cd-now span { border-color: #e8c676; color: #f0cf85; }
  .cd-pin::after { content: ''; position: absolute; left: 0; bottom: 26px; width: 1px; height: 102px; background: linear-gradient(#d9b25c, #d9b25c00); }
  /* The boxes never wrap, so an arrow always has its next box beside it. On a narrow screen the chain
     becomes one column and the arrows point down. */
  @media (max-width: 560px) { .cd-chain { flex-direction: column; align-items: center; } .cd-chain .cd-it { flex: 0 0 auto; width: min(320px, 100%); max-width: none; font-size: 19px; padding: 12px 14px; } .cd-chain .cd-ar { flex: 0 0 22px; width: 2px; height: 22px; margin: 5px 0; transform: scaleY(0); transform-origin: top; } .cd-chain .cd-ar.cd-in { transform: scaleY(1); } .cd-chain .cd-ar::after { right: -4px; top: auto; bottom: -1px; border-left: 5px solid #0000; border-right: 5px solid #0000; border-top: 8px solid #d9b25c; border-bottom: 0; } }
  #cd-veil { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: #05060ad9; pointer-events: auto; transition: opacity .5s; overflow: auto; padding: 20px; }
  #cd-veil.cd-off { opacity: 0; pointer-events: none; }
  .cd-card { width: min(560px, 100%); padding: 28px 30px; border-radius: 18px; background: #0d1018; border: 1px solid #d9b25c55; text-align: left; }
  .cd-card h1 { font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 26px; margin: 6px 0 10px; font-weight: 600; line-height: 1.2; }
  .cd-card .cd-eyebrow { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #d9b25c; }
  .cd-card p { margin: 0 0 14px; font-size: 15px; line-height: 1.55; color: #ddd5c4; }
  .cd-card .cd-label { display: block; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: #d9b25c; margin-bottom: 3px; }
  .cd-card .cd-row { display: flex; gap: 10px; margin-top: 6px; flex-wrap: wrap; }
  .cd-card .cd-primary { background: #d9b25c; color: #14110a; border-color: #d9b25c; font-weight: 600; padding: 9px 20px; font-size: 14px; }
  .cd-card .cd-primary:hover { background: #e8c676; }
  @media (max-width: 560px) { #cd-cap { bottom: 16px; } #cd-title { font-size: 15px; } #cd-head { top: 12%; max-width: 70%; } }
  `;

  const el = (tag, attrs, html) => { const n = document.createElement(tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (html !== undefined) n.innerHTML = html; return n; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ease = k => k * k * (3 - 2 * k);


  // ---- backdrops -------------------------------------------------------------------------------
  // Sparse scenery a scene picks by name. Everything sits behind and beside the presenter, is lit by
  // its own few dim lamps, and falls off into the studio's darkness and fog.
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function canvasTex(w, h, draw, rx, ry) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 4; return t;
  }
  // Coursed stone or flagstones: blocks of slightly different tone with dark joints
  function stoneTex(seed, rgb, cols, rows, stagger, rx, ry) {
    return canvasTex(512, 512, (g, w, h) => {
      const r = rng(seed), bw = w / cols, bh = h / rows;
      g.fillStyle = `rgb(${rgb[0] * 0.5 | 0},${rgb[1] * 0.5 | 0},${rgb[2] * 0.5 | 0})`; g.fillRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
        const k = 0.80 + r() * 0.34, x = (i + (stagger && j % 2 ? 0.5 : 0)) * bw;
        g.fillStyle = `rgb(${rgb[0] * k | 0},${rgb[1] * k | 0},${rgb[2] * k | 0})`;
        g.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
      }
      for (let n = 0; n < 5000; n++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.07})`; g.fillRect(r() * w, r() * h, 2, 2); }
    }, rx, ry);
  }
  function glowTex(inner, outer) {
    return canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 62); q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  }
  // Upright opening with a pointed (West) or round (East) head, as a 2D outline
  function archShape(w, h, pointed, inset) {
    const i = inset || 0, hw = w / 2 - i, top = h - i, spring = top - (pointed ? w * 0.95 : w / 2 - i);
    const sh = new THREE.Shape();
    sh.moveTo(-hw, i); sh.lineTo(-hw, spring);
    if (pointed) { sh.quadraticCurveTo(-hw, spring + (top - spring) * 0.62, 0, top); sh.quadraticCurveTo(hw, spring + (top - spring) * 0.62, hw, spring); }
    else sh.absarc(0, spring, hw, Math.PI, 0, true);
    sh.lineTo(hw, i); sh.lineTo(-hw, i);
    return sh;
  }
  function archFrame(w, h, pointed, band, mat, depth) {
    const outer = archShape(w, h, pointed, 0); outer.holes.push(archShape(w, h, pointed, band));
    return new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: depth || 0.04, bevelEnabled: false }), mat);
  }

  // ---- places: somewhere else to cut away to ---------------------------------------------------
  // A place is a whole other setting with its own figure, used while the presenter's voice carries on.
  // Each builder returns { group, tick(t), fog: [colour, density], background } and is built once.
  const PLACES = {
    // The Jordan at dusk: bare ground, a band of river, reeds, the far bank and hills, a low sun.
    jordan(stage) {
      const g = new THREE.Group(); stage.add(g);
      const tickers = [];
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.receiveShadow = true; g.add(m); return m; };
      let sd = 41; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      // sky: night blue overhead, ember band at the horizon
      const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
      const cx = cv.getContext('2d'), gr = cx.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#070b16'); gr.addColorStop(0.36, '#101a2c'); gr.addColorStop(0.47, '#4a2f2c'); gr.addColorStop(0.505, '#b0653a'); gr.addColorStop(0.52, '#2a1c17'); gr.addColorStop(1, '#0c0a08');
      cx.fillStyle = gr; cx.fillRect(0, 0, 8, 256);
      const sky = add(new THREE.SphereGeometry(34, 24, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.BackSide, fog: false, depthWrite: false }), 0, 1.2, 0);
      sky.renderOrder = -10;
      const sun = add(new THREE.PlaneGeometry(22, 7), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,170,95,0.85)', 'rgba(255,150,80,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), -9, 1.9, -30);
      sun.lookAt(0, 1.4, 0);
      // ground and river
      const ground = add(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ map: stoneTex(31, [128, 108, 82], 1, 1, false, 9, 9), color: 0x6a5a48, roughness: 1 }), 0, 0.006, 0);
      ground.rotation.x = -Math.PI / 2;
      const water = add(new THREE.PlaneGeometry(40, 5.4), new THREE.MeshStandardMaterial({ color: 0x1a2c38, roughness: 0.22, metalness: 0.55 }), 0, 0.012, -5.6);
      water.rotation.x = -Math.PI / 2;
      const sheen = add(new THREE.PlaneGeometry(9, 4.6), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,160,90,0.55)', 'rgba(255,150,80,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), -2.6, 0.02, -5.6);
      sheen.rotation.x = -Math.PI / 2;
      tickers.push(t => { sheen.material.opacity = 0.75 + Math.sin(t * 1.3) * 0.12 + Math.sin(t * 3.1) * 0.06; sheen.position.x = -2.6 + Math.sin(t * 0.21) * 0.25; });
      // far bank and hills, as dark shapes against the sky
      const dark = new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 1 });
      add(new THREE.BoxGeometry(44, 0.5, 2.4), dark, 0, 0.2, -9.6);
      for (let i = 0; i < 9; i++) { const h = add(new THREE.SphereGeometry(1, 14, 8), dark, -19 + i * 4.8 + rnd() * 2, 0, -13 - rnd() * 5); h.scale.set(4.5 + rnd() * 3, 1.1 + rnd() * 1.7, 2.5); }
      // rocks and reeds along this bank
      const rock = new THREE.MeshStandardMaterial({ color: 0x3f372e, roughness: 0.95, flatShading: true });
      [[-1.9, -1.7, 0.34], [2.3, -2.2, 0.46], [3.4, -0.6, 0.22], [-3.1, -2.6, 0.5], [1.2, -2.7, 0.2]].forEach(([x, z, r]) => { const m = add(new THREE.DodecahedronGeometry(r, 0), rock, x, r * 0.35, z); m.scale.y = 0.6; m.rotation.y = rnd() * 6; m.castShadow = true; });
      const reedMat = new THREE.MeshStandardMaterial({ color: 0x4d4a2c, roughness: 0.9 });
      [[-2.7, -2.9], [-1.2, -3.0], [0.9, -3.1], [2.9, -2.9], [4.4, -2.7], [-4.6, -2.8]].forEach(([cx0, cz0], ci) => {
        const clump = new THREE.Group(); clump.position.set(cx0, 0, cz0); g.add(clump);
        for (let k = 0; k < 11; k++) {
          const h = 0.7 + rnd() * 0.8, r = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.009, h, 5), reedMat);
          r.geometry.translate(0, h / 2, 0); r.position.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.3); r.rotation.set((rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.25); clump.add(r);
        }
        tickers.push(t => { clump.rotation.z = Math.sin(t * 0.9 + ci * 1.7) * 0.035; clump.rotation.x = Math.sin(t * 0.6 + ci) * 0.02; });
      });
      // light: the last of the sun from behind and to one side, a little cool sky from above
      const rim = new THREE.DirectionalLight(0xffa565, 1.15); rim.position.set(-4.5, 2.2, -5); g.add(rim); g.add(rim.target);
      g.add(new THREE.HemisphereLight(0x33445f, 0x2a1d14, 0.42));
      // a low fire-coloured fill from the near side, so the people standing with their backs to us are not cut-outs
      const fill = new THREE.PointLight(0xffb070, 0.85, 9, 1.6); fill.position.set(2.6, 1.5, 4.6); g.add(fill);
      return { group: g, tick(t) { for (let i = 0; i < tickers.length; i++) tickers[i](t); }, fog: [0x1a1512, 0.045], background: 0x0c0a08 };
    }
  };

  function buildBackdrop(kind, stage) {
    const g = new THREE.Group(); stage.add(g);
    const tickers = [];
    const WALL_Z = -2.7;
    const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.receiveShadow = true; (parent || g).add(m); return m; };
    const west = kind !== 'east';

    // floor: flagstones laid over the studio floor (and its marker ring)
    const floorMat = new THREE.MeshStandardMaterial({ map: stoneTex(west ? 11 : 12, west ? [112, 104, 94] : [96, 84, 74], 4, 4, true, 7, 7), color: 0x4a4540, roughness: 0.92, metalness: 0.02 });
    const floor = add(new THREE.CircleGeometry(9, 48), floorMat, 0, 0.004, 0); floor.rotation.x = -Math.PI / 2;

    // back wall, with a low bench-high plinth so it does not meet the floor in a bare line
    const wallMat = new THREE.MeshStandardMaterial({ map: west ? stoneTex(21, [124, 116, 104], 6, 10, true, 4, 2.4) : stoneTex(22, [118, 104, 88], 1, 1, false, 3, 2), color: 0x2e2b27, roughness: 0.95 });
    add(new THREE.PlaneGeometry(13, 6), wallMat, 0, 3, WALL_Z);
    add(new THREE.BoxGeometry(13, 0.32, 0.16), new THREE.MeshStandardMaterial({ color: west ? 0x39342e : 0x2a1e16, roughness: 0.9 }), 0, 0.16, WALL_Z + 0.08);

    const haze = (w0, h0, x0, y0, x1, w1, d1, color, opacity) => {
      // faint volume of light from an opening down to a patch of floor
      const z0 = WALL_Z + 0.06, z1 = WALL_Z + 0.5 + d1;
      const P = [x0 - w0 / 2, y0, z0, x0 + w0 / 2, y0, z0, x0 + w0 / 2, y0 + h0, z0, x0 - w0 / 2, y0 + h0, z0,
                 x1 - w1 / 2, 0.01, z1 + d1, x1 + w1 / 2, 0.01, z1 + d1, x1 + w1 / 2, 0.01, z1 - d1 * 0.4, x1 - w1 / 2, 0.01, z1 - d1 * 0.4];
      const I = [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setIndex(I);
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      g.add(m);
      const pool = add(new THREE.PlaneGeometry(w1 * 1.9, d1 * 3.2), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,225,170,0.55)', 'rgba(255,225,170,0)'), color, transparent: true, opacity: opacity * 3.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x1, 0.012, z1 + d1 * 0.3);
      pool.rotation.x = -Math.PI / 2;
      return m;
    };

    if (west) {
      // WEST: a tall lancet window to one side, a blind arch to the other, two plain piers
      const stone = new THREE.MeshStandardMaterial({ color: 0x4e4840, roughness: 0.9 });
      // stained glass: a few large panes of deep colour between dark leads, one plain medallion; kept dim
      const glass = new THREE.MeshBasicMaterial({ map: canvasTex(192, 640, (c, w, h) => {
        const r = rng(7), cols = ['#1c3f8a', '#8a1d22', '#b8862a', '#1f5a3a', '#243f7a', '#7a1a30', '#c9a24a'];
        c.fillStyle = '#0b0806'; c.fillRect(0, 0, w, h);
        const cw = w / 4, rh = h / 10;
        for (let j = 0; j < 10; j++) for (let i = 0; i < 4; i++) {
          const edge = i === 0 || i === 3;
          c.fillStyle = edge ? cols[(j % 2) ? 2 : 6] : cols[(r() * 5) | 0];
          c.globalAlpha = 0.55 + r() * 0.45;
          c.fillRect(i * cw + 3, j * rh + 3, cw - 6, rh - 6);
        }
        c.globalAlpha = 1;
        c.fillStyle = '#0b0806'; c.beginPath(); c.arc(w / 2, h * 0.36, 60, 0, 7); c.fill();
        const q = c.createRadialGradient(w / 2, h * 0.36, 4, w / 2, h * 0.36, 54); q.addColorStop(0, '#fff0c0'); q.addColorStop(1, '#c98a2a');
        c.fillStyle = q; c.beginPath(); c.arc(w / 2, h * 0.36, 53, 0, 7); c.fill();
        const fade = c.createLinearGradient(0, 0, 0, h); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,0.55)');
        c.fillStyle = fade; c.fillRect(0, 0, w, h);
      }), color: 0xa89888 });
      const WX = -2.15, WY = 1.05, WW = 0.95, WH = 3.0;
      const pane = add(new THREE.ShapeGeometry(archShape(WW, WH, true, 0.06)), glass, WX, WY, WALL_Z + 0.02);
      const uv = pane.geometry.attributes.uv, pp = pane.geometry.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / WW + 0.5, pp.getY(i) / WH);
      const fr = archFrame(WW + 0.26, WH + 0.16, true, 0.15, stone, 0.10); fr.position.set(WX, WY - 0.03, WALL_Z); g.add(fr);
      add(new THREE.BoxGeometry(0.045, WH - 0.5, 0.05), stone, WX, WY + (WH - 0.5) / 2, WALL_Z + 0.05);      // mullion
      add(new THREE.BoxGeometry(WW + 0.5, 0.10, 0.22), stone, WX, WY - 0.06, WALL_Z + 0.09);                 // sill
      haze(WW * 0.8, WH * 0.8, WX, WY + 0.2, WX + 1.15, 1.5, 0.9, 0xffd9a0, 0.050);
      const sun = new THREE.SpotLight(0xffd7a0, 0.8, 9, 0.5, 0.8, 1.2); sun.position.set(WX - 0.2, 3.4, WALL_Z + 0.3); sun.target.position.set(WX + 1.6, 0, 0.2); g.add(sun, sun.target);
      // blind arch (a shallow recess) on the other side, and two piers for depth
      const recess = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 1 });
      add(new THREE.ShapeGeometry(archShape(1.25, 2.9, true, 0.07)), recess, 2.5, 0.32, WALL_Z + 0.015);
      const fr2 = archFrame(1.5, 3.05, true, 0.14, stone, 0.08); fr2.position.set(2.5, 0.30, WALL_Z); g.add(fr2);
      // Madonna and Child in the blind arch: plain carved stone, no faces, mostly shadow with a soft edge of light
      const statue = new THREE.Group(); statue.position.set(2.5, 0, WALL_Z + 0.30); g.add(statue);
      const carved = new THREE.MeshStandardMaterial({ color: 0x6f675c, roughness: 0.85 });
      const sAdd = (geo, x, y, z, sx, sy, sz) => { const m = add(geo, carved, x, y, z, statue); m.castShadow = true; if (sx) m.scale.set(sx, sy, sz); return m; };
      sAdd(new THREE.BoxGeometry(0.50, 0.92, 0.42), 0, 0.46, 0);                                   // plinth
      sAdd(new THREE.BoxGeometry(0.58, 0.06, 0.50), 0, 0.95, 0);
      const robe = [[0.215, 0], [0.20, 0.10], [0.165, 0.42], [0.135, 0.70], [0.125, 0.86], [0.150, 0.98], [0.135, 1.06], [0.060, 1.12], [0, 1.13]].map(v => new THREE.Vector2(v[0], v[1]));
      sAdd(new THREE.LatheGeometry(robe, 28), 0, 0.98, 0, 1, 1, 0.78);                             // robed figure
      sAdd(new THREE.SphereGeometry(0.078, 20, 16), 0, 2.17, 0.02, 0.92, 1.12, 0.98);              // head, inclined toward the child
      const veil = [[0.001, 0.115], [0.070, 0.095], [0.100, 0.02], [0.112, -0.10], [0.150, -0.26], [0.175, -0.50]].map(v => new THREE.Vector2(v[0], v[1]));
      const veilM = sAdd(new THREE.LatheGeometry(veil, 24, 0.62, Math.PI * 2 - 1.24), 0, 2.18, 0.0, 1, 1, 0.95); veilM.material = carved.clone(); veilM.material.side = THREE.DoubleSide;
      // the Child, seated on her left arm
      sAdd(new THREE.SphereGeometry(0.085, 16, 12), 0.115, 1.80, 0.135, 0.85, 1.25, 0.8);
      sAdd(new THREE.SphereGeometry(0.058, 16, 12), 0.125, 1.97, 0.145);
      const arm = (x, y, z, rz, rx, len) => { const m = sAdd(new THREE.CylinderGeometry(0.036, 0.030, len, 10), x, y, z); m.rotation.set(rx, 0, rz); return m; };
      arm(0.150, 1.72, 0.10, 0.15, -1.15, 0.26);                                                   // her arm under the Child
      arm(0.085, 1.84, 0.185, 0.5, -1.2, 0.11).scale.set(0.5, 1, 0.5);                             // his small raised arm
      statue.rotation.y = -0.28;                                                                   // turned a little toward the room
      const sLamp = new THREE.SpotLight(0xffe2b0, 1.0, 5, 0.42, 0.9, 1.5); sLamp.position.set(1.2, 3.5, WALL_Z + 1.6); sLamp.target.position.set(2.5, 1.9, WALL_Z + 0.3); g.add(sLamp, sLamp.target);
      [-4.3, 4.5].forEach(x => { add(new THREE.CylinderGeometry(0.26, 0.28, 5, 20), stone, x, 2.5, WALL_Z + 0.55); add(new THREE.BoxGeometry(0.72, 0.3, 0.72), stone, x, 0.15, WALL_Z + 0.55); });
      const wash = new THREE.PointLight(0xffc98a, 0.28, 7.5, 1.6); wash.position.set(0.6, 3.6, WALL_Z + 1.3); g.add(wash);
    } else {
      // EAST: an icon screen suggested by gold edges (no painted figures), a cross above, hanging lamps
      const wood = new THREE.MeshStandardMaterial({ color: 0x2c1c12, roughness: 0.8 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.85, emissive: 0x3a2808, emissiveIntensity: 0.6 });
      const SZ = WALL_Z + 0.35;
      add(new THREE.BoxGeometry(7.2, 2.75, 0.14), wood, 0, 1.375, SZ);
      add(new THREE.BoxGeometry(7.4, 0.14, 0.24), gold, 0, 2.80, SZ);                                          // cornice
      add(new THREE.BoxGeometry(7.4, 0.10, 0.20), gold, 0, 0.42, SZ);                                          // base rail
      const panel = (x, w, h, tint, doors) => {
        add(new THREE.ShapeGeometry(archShape(w, h, false, 0.05)), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.6, emissive: tint, emissiveIntensity: 0.06 }), x, 0.50, SZ + 0.075);
        const f = archFrame(w + 0.14, h + 0.08, false, 0.075, gold, 0.035); f.position.set(x, 0.47, SZ + 0.07); g.add(f);
        if (doors) add(new THREE.BoxGeometry(0.025, h - w / 2 - 0.05, 0.03), gold, x, 0.52 + (h - w / 2 - 0.05) / 2, SZ + 0.09); // closed royal doors
      };
      panel(0, 1.15, 2.15, 0x1a0c08, true);
      panel(-1.55, 0.92, 1.85, 0x3a0f0c); panel(1.55, 0.92, 1.85, 0x0e1c38);
      panel(-2.85, 0.80, 1.65, 0x0e1c38); panel(2.85, 0.80, 1.65, 0x3a0f0c);
      add(new THREE.BoxGeometry(0.05, 0.62, 0.04), gold, 0, 3.22, SZ); add(new THREE.BoxGeometry(0.34, 0.05, 0.04), gold, 0, 3.32, SZ);
      add(new THREE.BoxGeometry(0.18, 0.04, 0.04), gold, 0, 3.45, SZ);
      const slant = add(new THREE.BoxGeometry(0.22, 0.04, 0.04), gold, 0, 3.07, SZ); slant.rotation.z = 0.35;
      // hanging lamps: red glass, a small flame, a soft glow on the screen behind
      const glassM = new THREE.MeshStandardMaterial({ color: 0xa01818, emissive: 0x8a1408, emissiveIntensity: 1.1, transparent: true, opacity: 0.8, roughness: 0.2 });
      const chain = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.4, metalness: 0.8 });
      [[-1.55, 2.02], [0, 2.30], [1.55, 2.02]].forEach(([x, y], i) => {
        const z = SZ + 0.42;
        add(new THREE.CylinderGeometry(0.004, 0.004, 3.9 - y, 5), chain, x, y + (3.9 - y) / 2 + 0.05, z);
        add(new THREE.SphereGeometry(0.055, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), glassM, x, y, z);
        add(new THREE.TorusGeometry(0.05, 0.007, 6, 18), chain, x, y + 0.025, z).rotation.x = Math.PI / 2;
        const fl = add(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }), x, y + 0.05, z); fl.scale.y = 1.8;
        const halo = add(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,170,90,0.55)', 'rgba(255,170,90,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.5 }), x, y + 0.03, z - 0.05);
        const L = new THREE.PointLight(0xff9a4a, 0.85, 3.4, 1.7); L.position.set(x, y + 0.05, z + 0.05); g.add(L);
        tickers.push(t => { const f = 1 + Math.sin(t * 9.7 + i * 2.1) * 0.07 + Math.sin(t * 21.3 + i) * 0.04; L.intensity = 0.85 * f; fl.scale.y = 1.8 * f; halo.material.opacity = 0.5 * f; });
      });
      const wash = new THREE.PointLight(0xffb060, 0.2, 7, 1.6); wash.position.set(0, 3.5, WALL_Z + 1.5); g.add(wash);
    }
    return { group: g, tick(t) { for (let i = 0; i < tickers.length; i++) tickers[i](t); } };
  }

  // The four presenters (monks and nuns only; no names, no introductions). A scene sets
  // presenter: 'west_monk' | 'east_monk' | 'west_nun' | 'east_nun'; each brings its matching backdrop.
  // ?presenter=... on the address, or window.CATECHISM_PRESENTER, previews a scene with another one.
  // ---- gestures and motions ----------------------------------------------------------------------
  // The studio has six poses. These add about forty more, plus MOTIONS: short sequences of poses that
  // play by themselves (counting on the fingers, the sign of the cross, an explaining loop, preaching).
  // A beat's `pose` may name a pose or a motion; `gestures: [{ at, pose }]` changes it mid-line, and
  // `{ at, head: 'nod' | 'shake' }` adds a nod or a shake of the head.
  // Arm angles were solved for a hand position and palm direction; they are written for the right arm
  // and mirrored for the left. Each entry: [shoulder, elbow, wrist].
  const ARMS = {
    open_hands: [[-0.051, -0.068, 0.039], [-1.479, -0.7, 0], [0.171, -0.6, 0.156]],
    offer: [[-0.567, 0.116, 0.072], [-1.188, -0.7, 0], [-0.345, -0.6, -0.404]],
    point_up: [[-2.069, 0.336, -0.53], [-1.244, -0.207, 0], [0.228, -0.115, -0.063]],
    arms_wide: [[-0.561, -0.515, -0.658], [-1.233, -0.7, 0], [0.053, -0.505, -0.6]],
    orans: [[-1.159, -0.414, -0.972], [-2.107, 0.332, 0], [0.033, 0.19, -0.119]],
    heart: [[-0.224, 0.965, -0.255], [-2.026, -0.461, 0], [0.195, -0.157, 0.345]],
    hands_low: [[-0.096, 0.834, -0.036], [-1.052, -0.105, 0], [-0.001, -0.067, -0.109]],
    hands_low_l: [[-0.191, -0.698, -0.075], [-0.903, 0.045, 0], [0.001, 0.023, 0.021]],
    clasp_chest: [[-0.119, 0.795, -0.129], [-1.908, 0.152, 0], [-0.496, 0.257, -0.412]],
    count: [[-0.519, 0.033, -0.227], [-2.142, 0.7, 0], [0.122, 0.6, -0.544]],
    stop: [[-0.787, 0.128, -0.097], [-1.482, 0.7, 0], [-0.174, 0.6, -0.6]],
    shrug: [[-0.072, -0.602, -0.052], [-1.666, -0.7, 0], [-0.345, -0.6, -0.379]],
    point_side: [[-0.449, -0.123, -1.5], [-1.035, 0.214, 0], [0.004, 0.119, 0.289]],
    present_side: [[-0.58, -0.9, -0.398], [-1.113, -0.7, 0], [0.158, -0.6, 0.201]],
    preach: [[-1.816, 0.648, -0.742], [-1.119, 0.467, 0], [0.284, 0.171, -0.148]],
    baptize: [[-1.364, 1.02, 0.068], [-0.604, 0.393, 0], [0.002, 0.196, 0.068]],
    cross_head: [[-1.16, 0.709, -0.009], [-2.098, -0.7, 0], [-0.445, -0.416, -0.347]],
    cross_chest: [[0.25, 0.673, -0.398], [-1.799, 0.048, 0], [-0.353, -0.528, 0.6]],
    cross_left: [[-0.75, 1.1, 0.166], [-1.872, -0.453, 0], [0.138, -0.203, 0.222]],
    cross_right: [[0.109, 0.46, -0.305], [-2.182, -0.7, 0], [-0.6, -0.6, 0.6]],
    weigh_hi: [[-0.197, -0.029, -0.04], [-1.879, -0.7, 0], [-0.232, -0.6, -0.6]],
    weigh_lo: [[-0.065, 0.107, -0.102], [-1.136, -0.7, 0], [0.386, -0.6, 0.6]],
    beckon: [[-0.52, 0.098, -0.003], [-1.594, -0.7, 0], [-0.205, -0.6, -0.6]],
    book: [[-0.097, 0.381, 0.037], [-1.595, -0.7, 0], [-0.35, -0.6, -0.348]],
    hand_out_low: [[-0.087, -0.074, -0.098], [-1.113, -0.7, 0], [-0.061, -0.6, -0.6]],
    chest_point: [[0.012, 0.734, -0.389], [-1.969, -0.079, 0], [-0.489, -0.21, 0.353]]
  };
  const FING = {
    open: [0.10, 0.08, 0.10, 0.14, 0.18], flat: [0.05, 0.02, 0.02, 0.03, 0.05], rest: [0.15, 0.18, 0.20, 0.22, 0.24],
    cup: [0.30, 0.40, 0.45, 0.50, 0.55], curl: [0.5, 0.95, 1.0, 1.05, 1.1], point: [0.85, 0.05, 1.38, 1.42, 1.45],
    one: [0.85, 0.05, 1.38, 1.42, 1.45], two: [0.85, 0.05, 0.06, 1.38, 1.42], three: [0.9, 0.05, 0.05, 0.06, 1.40],
    east: [0.62, 0.38, 0.38, 1.35, 1.38]       // thumb and first two fingers joined, the other two folded
  };
  const MOTIONS = {
    // [pose, seconds to reach it, seconds to hold it]
    explain:  { loop: true, keys: [['open_hands', 1.0, 1.5], ['offer', 0.8, 1.4], ['hand_out_low', 0.9, 1.3], ['present_side', 0.9, 1.5], ['open_hands', 1.0, 1.0], ['chest_point', 0.9, 1.3]] },
    reason:   { loop: true, keys: [['weigh_r', 0.9, 1.0], ['weigh_l', 0.9, 1.0], ['open_hands', 0.9, 1.4], ['count1', 0.8, 1.6]] },
    count:    { keys: [['count1', 0.7, 1.4], ['count2', 0.35, 1.4], ['count3', 0.35, 60]] },
    weigh:    { loop: true, keys: [['weigh_r', 0.9, 0.8], ['weigh_l', 0.9, 0.8]] },
    beckon:   { loop: true, keys: [['beckon_a', 0.5, 0.25], ['beckon_b', 0.35, 0.2]] },
    cross_west: { keys: [['cross_head', 0.9, 0.45], ['cross_chest', 0.6, 0.4], ['cross_left', 0.55, 0.35], ['cross_right', 0.55, 0.45], ['clasp_chest', 0.9, 60]] },
    cross_east: { keys: [['cross_head_e', 0.9, 0.45], ['cross_chest_e', 0.6, 0.4], ['cross_right_e', 0.55, 0.35], ['cross_left_e', 0.55, 0.45], ['bow', 1.0, 1.2], ['clasp_chest', 1.0, 60]] },
    pray:     { loop: true, keys: [['prayer', 1.4, 3.5], ['bow', 1.6, 2.5], ['orans', 1.8, 3.5]] },
    wonder:   { loop: true, keys: [['look_up', 1.3, 2.6], ['open_hands', 1.1, 1.8], ['heart', 1.1, 2.2]] },
    preach:   { loop: true, keys: [['preach', 1.0, 1.9], ['arms_wide', 1.1, 1.6], ['point_up', 0.9, 1.7], ['stop', 0.8, 1.2], ['open_hands', 1.0, 1.2]] },
    herald:   { loop: true, keys: [['point_side', 1.1, 2.4], ['chest_point', 1.0, 1.3], ['shrug', 0.9, 1.2], ['point_side', 1.0, 2.2], ['offer', 1.0, 1.4]] },
    listen:   { loop: true, keys: [['attend', 1.6, 4.0], ['hands_low', 1.6, 5.0], ['thinker', 1.6, 4.5]] }
  };
  (function registerGestures() {
    const S = window.CatechismStudio, P = S.POSES, N = P.neutral;
    const mir = a => [[a[0][0], -a[0][1], -a[0][2]], [a[1][0], -a[1][1], 0], [a[2][0], -a[2][1], -a[2][2]]];
    // G(name, right arm, left arm, right fingers, left fingers, body overrides); null arm = hanging
    function G(name, r, l, rf, lf, o) {
      const p = JSON.parse(JSON.stringify(N));
      if (r) { const a = ARMS[r]; p.rShoulder = a[0]; p.rElbow = a[1]; p.rWrist = a[2]; }
      if (l) { const a = ARMS[l + '_l'] || mir(ARMS[l]); p.lShoulder = a[0]; p.lElbow = a[1]; p.lWrist = a[2]; }
      p.rFingers = FING[rf || 'rest']; p.lFingers = FING[lf || 'rest'];
      P[name] = Object.assign(p, o || {});
    }
    const up = { neckRot: [-0.10, 0, 0], headRot: [-0.12, 0, 0] }, down = { neckRot: [0.10, 0, 0], headRot: [0.12, 0, 0] };
    G('open_hands', 'open_hands', 'open_hands', 'open', 'open');
    G('offer', 'offer', null, 'open', 'rest', { chestRot: [0.03, 0.06, 0] });
    G('offer_left', null, 'offer', 'rest', 'open', { chestRot: [0.03, -0.06, 0] });
    G('hand_out_low', 'hand_out_low', null, 'open', 'rest');
    G('present_side', 'present_side', null, 'open', 'rest', { chestRot: [0, -0.10, 0], headRot: [0, -0.12, 0] });
    G('present_left', null, 'present_side', 'rest', 'open', { chestRot: [0, 0.10, 0], headRot: [0, 0.12, 0] });
    G('point_up', 'point_up', null, 'point', 'rest', up);
    G('point_side', 'point_side', null, 'point', 'rest', { chestRot: [0, -0.16, 0], neckRot: [0, -0.14, 0], headRot: [0, -0.22, 0] });
    G('chest_point', 'chest_point', null, 'cup', 'rest');
    G('arms_wide', 'arms_wide', 'arms_wide', 'open', 'open', { chestRot: [-0.03, 0, 0] });
    G('orans', 'orans', 'orans', 'flat', 'flat', up);
    G('heart', 'heart', null, 'flat', 'rest', { neckRot: [0.05, 0, 0], headRot: [0.06, 0, 0.03] });
    G('hands_low', 'hands_low', 'hands_low', 'cup', 'cup');
    G('clasp_chest', 'clasp_chest', 'clasp_chest', 'cup', 'cup');
    G('count1', 'count', null, 'one', 'rest'); G('count2', 'count', null, 'two', 'rest'); G('count3', 'count', null, 'three', 'rest');
    G('stop', 'stop', null, 'flat', 'rest');
    G('shrug', 'shrug', 'shrug', 'open', 'open', { headRot: [0, 0, 0.09], neckRot: [0, 0, 0.04] });
    G('preach', 'preach', 'open_hands', 'flat', 'open', { chestRot: [-0.05, 0, 0], neckRot: [-0.05, 0, 0], headRot: [-0.06, 0, 0] });
    G('baptize', 'baptize', 'open_hands', 'cup', 'open', { spineRot: [0.12, 0, 0], chestRot: [0.08, 0, 0], neckRot: [0.04, 0, 0], headRot: [0.05, 0, 0] });
    G('weigh_r', 'weigh_hi', 'weigh_lo', 'open', 'open', { headRot: [0, -0.08, 0.04] });
    G('weigh_l', 'weigh_lo', 'weigh_hi', 'open', 'open', { headRot: [0, 0.08, -0.04] });
    G('beckon_a', 'beckon', null, 'open', 'rest'); G('beckon_b', 'beckon', null, 'curl', 'rest');
    G('book', 'book', 'book', 'flat', 'flat', down);
    G('bow', 'hands_low', 'hands_low', 'cup', 'cup', { spineRot: [0.24, 0, 0], chestRot: [0.16, 0, 0], neckRot: [0.20, 0, 0], headRot: [0.16, 0, 0] });
    G('look_up', 'hand_out_low', 'hand_out_low', 'open', 'open', { chestRot: [-0.05, 0, 0], neckRot: [-0.20, 0, 0], headRot: [-0.22, 0, 0] });
    G('attend', null, null, 'rest', 'rest', { spineRot: [0.04, 0, 0], neckRot: [0.02, 0, 0.03], headRot: [0, 0, 0.07] });
    ['head', 'chest', 'left', 'right'].forEach(k => {
      const lean = k === 'head' ? { neckRot: [0.06, 0, 0], headRot: [0.08, 0, 0] } : {};
      G('cross_' + k, 'cross_' + k, null, 'flat', 'rest', lean);          // West: open hand
      G('cross_' + k + '_e', 'cross_' + k, null, 'east', 'rest', lean);   // East: three fingers joined
    });
  })();

  const firstPose = name => MOTIONS[name] ? MOTIONS[name].keys[0][0] : name;
  const PRESENTERS = {
    west_monk: { backdrop: 'west', character: { body: 'male', outfit: 'west_monk', wig: 'tonsure', beard: 'short', hairColor: '#3b261d', skin: '#cfa684', age: 0.55, build: 1 },
                 motion: { tempo: 1.0, nod: 1.0, sway: 0.010, blink: 1.0, look: 0.78, poseSeconds: 1.3, tilt: 0, phase: 0 } },
    east_monk: { backdrop: 'east', character: { body: 'male', outfit: 'east_monk', wig: 'biblical', beard: 'full', hairColor: '#2a2420', skin: '#b07d57', age: 0.55, build: 1.09 },
                 // slow and grave: long settles, little nodding, restrained gestures
                 motion: { tempo: 0.68, nod: 0.55, sway: 0.006, blink: 1.6, look: 0.62, poseSeconds: 2.0, tilt: 0, phase: 1.9, poses: { accusation: 'blessing' } } },
    west_nun:  { backdrop: 'west', character: { body: 'female', outfit: 'west_nun', wig: 'lowbun', beard: 'none', hairColor: '#3b261d', skin: '#855a3c', age: 0.55, build: 1 },
                 // quick and warm: brisk gestures, more nodding, a slight tilt of the head
                 motion: { tempo: 1.25, nod: 1.45, sway: 0.014, blink: 0.8, look: 0.86, poseSeconds: 1.0, tilt: 0.055, phase: 3.3 } },
    east_nun:  { backdrop: 'east', character: { body: 'female', outfit: 'east_nun', wig: 'lowbun', beard: 'none', hairColor: '#2a2420', skin: '#e6cdb9', age: 0.55, build: 0.93 },
                 // still and recollected: small movements, eyes lower, hands return to prayer
                 motion: { tempo: 0.85, nod: 0.75, sway: 0.007, blink: 1.25, look: 0.68, poseSeconds: 1.6, tilt: -0.03, pitch: 0.05, phase: 5.1, poses: { accusation: 'witness', thinker: 'prayer' } } }
  };

  function play(def) {
    const whoKey = new URLSearchParams(location.search).get('presenter') || window.CATECHISM_PRESENTER || def.presenter;
    const who = PRESENTERS[whoKey];
    // each presenter has their own recording of the narration: audioBases: { west_monk: 'scenes/audio/...-west-monk/' }
    if (who && def.audioBases && def.audioBases[whoKey]) def = Object.assign({}, def, { audioBase: def.audioBases[whoKey] });
    if (who) def = Object.assign({}, def, { character: Object.assign({ pose: (def.character && def.character.pose) || 'neutral' }, who.character), backdrop: who.backdrop });
    // how this presenter moves (each of the four has their own tempo and habits)
    const mo = Object.assign({ tempo: 1, nod: 1, sway: 0.010, blink: 1, look: 0.78, poseSeconds: def.poseSeconds || 1.3, tilt: 0, pitch: 0, phase: 0, poses: {} }, who && who.motion, def.motion);
    document.head.appendChild(el('style', null, css));
    const root = el('div', { id: 'cd-root' });
    root.innerHTML = `
      <div id="cd-vig"></div>
      <div id="cd-tap"></div>
      <div id="cd-pins"></div>
      <div id="cd-cut" aria-hidden="true"></div>
      <div id="cd-marks"></div>
      <div id="cd-ask" aria-hidden="true"><b>Your turn · tap one</b><span></span></div>
      <div id="cd-top"><div id="cd-bar"></div><span id="cd-lesson">${esc(def.lesson || '')}</span><span id="cd-title">${esc(def.title || '')}</span>
        <span id="cd-time"></span><button class="cd-btn" id="cd-pause" type="button">Pause</button></div>
      <div id="cd-seek" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0"><div class="cd-trk"><div class="cd-fill"></div><div class="cd-thumb"></div></div><div class="cd-tip"></div></div>
      <div id="cd-scrim"></div>
      <div id="cd-head" aria-hidden="true"></div>
      <div id="cd-cap"></div>
      <div id="cd-sr" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></div>
      <div id="cd-veil"><div class="cd-card" id="cd-card"></div></div>`;
    document.body.appendChild(root);
    const $ = id => root.querySelector('#' + id);
    const cap = $('cd-cap'), scrim = $('cd-scrim'), head = $('cd-head'), sr = $('cd-sr'), veil = $('cd-veil'), card = $('cd-card'), tap = $('cd-tap'), marks = $('cd-marks'), cut = $('cd-cut'), pins = $('cd-pins'), ask = $('cd-ask'), seek = $('cd-seek'), timeEl = $('cd-time'), bar = $('cd-bar'), pauseBtn = $('cd-pause');

    // ---- stage -------------------------------------------------------------------------------
    studio.setCharacter(def.character || {});
    if (def.lighting) studio.setLighting(def.lighting);
    if (def.atmosphere) studio.setAtmosphere(def.atmosphere);
    studio.renderer.toneMappingExposure = def.exposure === undefined ? 0.74 : def.exposure;
    const stage = new THREE.Group();
    studio.scene.add(stage);
    // ?backdrop=west|east|none on the address previews a scene against another backdrop
    const dropName = new URLSearchParams(location.search).get('backdrop') || def.backdrop;
    const drop = dropName && dropName !== 'none' ? buildBackdrop(dropName, stage) : null;
    const built = (def.build && def.build(studio, stage)) || {};
    const tappables = built.tappables || {};
    if (def.beats[0] && def.beats[0].camera) studio.setCamera(def.beats[0].camera, true);

    // ---- run state ---------------------------------------------------------------------------
    const run = { i: -1, paused: false, awaiting: null, audio: null, timer: 0, timerOn: false, done: false,
                  poseFrom: (def.character && def.character.pose) || 'neutral', poseTo: null, poseK: 1, headBase: null, speaking: false, t: 0, clip: 0, words: [], citeAt: 0, quoteAt: 0, head: null, cam: null, camT: 0, camDur: 6,
                  jaw: 0, brow: 0, spineBase: null, blinkAt: 2.5, look: 'camera', lookW: 0, yaw: 0, pitch: 0, neckBase: null, clothAt: 99, hasVeil: studio.hasVeil };
    const useOgg = !!new Audio().canPlayType('audio/ogg; codecs="opus"');
    // Loudness of each clip over time (scenes/build-envelopes.py), so the mouth follows the actual voice
    const envOf = () => (window.CATECHISM_ENV || {})[def.audioBase] || {};
    if (def.audioBase && !(window.CATECHISM_ENV || {})[def.audioBase]) { const sc = document.createElement('script'); sc.src = def.audioBase + 'envelope.js'; document.head.appendChild(sc); }
    const embedded = window.CATECHISM_AUDIO || {};   // standalone pages carry the clips inline
    const src = name => { const f = name + (useOgg ? '.ogg' : '.m4a'); return embedded[f] || (def.audioBase || '') + f; };

    // ---- timeline and seeking --------------------------------------------------------------------
    // Real clip lengths are read up front, so the bar and the clock show true seconds for this voice.
    const realLen = {};
    def.beats.forEach(b => { if (!b.audio) return; const p = new Audio(); p.preload = 'metadata'; p.addEventListener('loadedmetadata', () => { if (isFinite(p.duration)) realLen[b.audio] = p.duration; }); p.src = src(b.audio); });
    const lenOf = c => realLen[c.audio] || c.dur || 4;
    const GAP = 0.45;
    function timeline() {
      const starts = []; let t = 0;
      def.beats.forEach((b, i) => { starts[i] = t; if (!b.card) t += lenOf(b) + GAP; });
      return { starts, total: Math.max(1, t) };
    }
    const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    const fill = seek.querySelector('.cd-fill'), thumb = seek.querySelector('.cd-thumb'), tip = seek.querySelector('.cd-tip'), trk = seek.querySelector('.cd-trk');
    let dragT = null, tickN = -1;
    function drawSeek() {
      const tl = timeline(), b = def.beats[run.i];
      let pos = run.i < 0 ? 0 : run.done ? tl.total : (tl.starts[run.i] || 0) + (b && !b.card ? Math.min(lenOf(b), run.beatReal || 0) : 0);
      if (dragT !== null) pos = dragT;
      const k = Math.min(1, pos / tl.total) * 100;
      fill.style.width = k + '%'; thumb.style.left = k + '%';
      timeEl.textContent = mmss(pos) + ' / ' + mmss(tl.total);
      seek.setAttribute('aria-valuemax', Math.round(tl.total)); seek.setAttribute('aria-valuenow', Math.round(pos)); seek.setAttribute('aria-valuetext', mmss(pos) + ' of ' + mmss(tl.total));
      // a tick on the bar wherever the scene stops for the viewer's answer
      const key = Math.round(tl.total * 10);
      if (key !== tickN) {
        tickN = key; trk.querySelectorAll('.cd-tick').forEach(n => n.remove());
        def.beats.forEach((bb, i) => { if (bb.checkpoint) { const n = el('div', { class: 'cd-tick', title: 'Your turn' }); n.style.left = ((tl.starts[i] + lenOf(bb)) / tl.total * 100) + '%'; trk.appendChild(n); } });
      }
      return tl;
    }
    function seekTo(t) {
      if (run.i < 0) return;                              // not started yet: the Begin card is still up
      const tl = timeline(); t = Math.max(0, Math.min(tl.total - 0.3, t));
      let i = 0;
      def.beats.forEach((b, k) => { if (!b.card && tl.starts[k] <= t) i = k; });
      // rebuild everything that earlier beats would have changed, then start inside the chosen beat
      stopAudio(); veil.classList.add('cd-off'); run.done = false;
      run.awaitFb = false;
      if (run.paused) { run.paused = false; pauseBtn.textContent = 'Pause'; }
      if (built.reset) built.reset();
      run.homeLight = null; run.i = i; switchPlace(null);
      if (def.lighting) studio.setLighting(def.lighting);
      if (def.atmosphere) studio.setAtmosphere(def.atmosphere);
      for (let k = 0; k < i; k++) {
        const b = def.beats[k];
        if (b.lighting && !b.place) { studio.setLighting(b.lighting); run.homeLight = b.lighting; }
        if (b.atmosphere && !b.place) studio.setAtmosphere(b.atmosphere);
        if (b.checkpoint && b.checkpoint.onPick) b.checkpoint.onPick(b.checkpoint.correct, true, built);
      }
      run.snap = true; run.seekOff = Math.min(Math.max(0, t - tl.starts[i]), lenOf(def.beats[i]) - 0.1);
      const offNow = run.seekOff;
      goto(i);
      run.snap = false;
      run.beatReal = offNow;   // so the bar and the next arrow-key step start from here at once
    }
    const seekAt = ev => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * timeline().total; };
    seek.addEventListener('pointermove', ev => { const t = seekAt(ev); tip.textContent = mmss(t); tip.style.left = (t / timeline().total * 100) + '%'; if (dragT !== null) dragT = t; });
    seek.addEventListener('pointerdown', ev => { if (run.i < 0) return; seek.setPointerCapture(ev.pointerId); seek.classList.add('cd-drag'); dragT = seekAt(ev); });
    const endDrag = ev => { if (dragT === null) return; const t = dragT; dragT = null; seek.classList.remove('cd-drag'); if (ev.type === 'pointerup') seekTo(t); };
    seek.addEventListener('pointerup', endDrag); seek.addEventListener('pointercancel', endDrag);
    seek.addEventListener('keydown', ev => {
      const step = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -15, PageUp: 15 }[ev.key];
      if (ev.key === 'Home') { ev.preventDefault(); return seekTo(0); }
      if (!step) return;
      ev.preventDefault();
      const tl = timeline(); seekTo((tl.starts[Math.max(0, run.i)] || 0) + (run.beatReal || 0) + step);
    });

    function say(clip, after) {
      // Plays one narration clip, then calls after(). Falls back to a silent timer if audio is unavailable.
      stopAudio();
      run.speaking = true; run.clip = 0; run.real = 0; run.nominal = clip.dur || 0;
      if (clip === def.beats[run.i]) run.beatReal = 0; run.env = (clip.audio && envOf()[clip.audio]) || null;
      const finish = () => { if (finish.done) return; finish.done = true; run.speaking = false; run.audio = null; run.timerOn = false; after && after(); };
      const fallback = () => { run.audio = null; run.timer = (clip.dur || 4) + 0.2; run.timerOn = true; run.onTimer = finish; };
      if (!clip.audio) return fallback();
      const a = new Audio(src(clip.audio));
      run.audio = a;
      // resuming part-way through a clip after a seek
      const off = run.seekOff || 0; run.seekOff = 0;
      if (off > 0) {
        run.real = off; run.clip = off * (clip.dur || 1) / lenOf(clip);
        const jump = () => { try { a.currentTime = Math.min(Math.max(0, a.duration - 0.05), off); } catch (e) {} };
        if (a.readyState >= 1) jump(); else a.addEventListener('loadedmetadata', jump, { once: true });
      }
      a.addEventListener('ended', () => { run.timer = clip.gap === undefined ? 0.45 : clip.gap; run.timerOn = true; run.onTimer = finish; });
      a.addEventListener('error', fallback);
      const p = a.play();
      if (p && p.catch) p.catch(fallback);
    }
    function stopAudio() { if (run.audio) { run.audio.pause(); run.audio = null; } run.timerOn = false; }

    // Text is split into words; each word carries the second (within the clip) at which it appears.
    function words(text, t0, t1, emphasis) {
      const list = String(text).split(/\s+/).filter(Boolean), total = list.reduce((n, w) => n + w.length + 1, 0) || 1;
      const em = (emphasis || []).map(w => w.toLowerCase());
      let acc = 0;
      return list.map(w => {
        const t = t0 + (t1 - t0) * acc / total; acc += w.length + 1;
        const key = w.toLowerCase().replace(/[^a-z'’-]/g, '');
        return `<span class="cd-w${em.indexOf(key) >= 0 ? ' cd-em' : ''}" data-t="${t.toFixed(2)}">${esc(w)}</span>`;
      }).join(' ');
    }
    function showCaption(b, hint, tone) {
      const dur = (b.dur || 4) * 0.92;
      let html = '';
      run.quoteAt = run.citeAt = Infinity;
      if (hint) {
        html = `<span>${esc(b.caption || '')}</span><span class="cd-hint">${esc(hint)}</span>`;
      } else if (b.quote) {
        const q = b.quote, at = q.at !== undefined ? q.at : (b.caption ? dur * 0.25 : 0.2);
        if (b.caption) html += `<span class="cd-lead">${words(b.caption, 0.1, Math.max(0.6, at - 0.5))}</span>`;
        html += `<span class="cd-mark">&ldquo;</span><span class="cd-quote${q.text.length > 170 ? ' cd-long' : ''}">${words(q.text, at, dur, q.emphasis)}</span>` +
                `<span class="cd-rule"></span><span class="cd-cite">${q.tradition ? '<b>' + esc(q.tradition) + '</b>' : ''}${esc(q.cite)}</span>`;
        run.quoteAt = Math.max(0, at - 0.35); run.citeAt = dur - 0.6;
      } else html = words(b.caption || '', 0.1, dur);
      cap.className = (html ? 'cd-on' : '') + (tone ? ' cd-' + tone : '');
      cap.innerHTML = html;
      run.words = Array.from(cap.querySelectorAll('.cd-w')).map(n => ({ n, t: +n.dataset.t }));
      scrim.classList.toggle('cd-on', !!html);
      sr.textContent = (b.caption || '') + (b.quote ? ' ' + b.quote.text + ' ' + b.quote.cite : '') + (hint ? ' ' + hint : '');
    }
    function showHeadline(h) {
      head.className = '';
      run.head = null;
      if (!h) return;
      head.innerHTML = String(h.text).split(/\s+/).map((w, i) => `<span class="cd-hw" style="transition-delay:${(i * 0.09).toFixed(2)}s">${esc(w)}</span>`).join(' ') + '<i></i>';
      run.head = { at: h.at === undefined ? 0.3 : h.at, end: (h.at === undefined ? 0.3 : h.at) + (h.hold || 3.2), state: 0 };
    }

    // ---- places ------------------------------------------------------------------------------
    // def.places = { name: { backdrop: 'jordan', character: {...}, lighting, atmosphere, exposure, voiceOver } }
    // A beat with place: 'name' is shot there: the home set and props are hidden, the place's figure
    // stands in, and (voiceOver, the default) the narration carries on without that figure's lips moving.
    const placeBuilt = {};
    // The setting and its bystanders are built once, hidden, so the cut itself is quick.
    // figures: [{ at: [x, z], face: [x, z] (a point to face; default the middle), pose, ...character }]
    function buildPlace(name) {
      const pl = def.places[name];
      if (placeBuilt[name] || !PLACES[pl.backdrop]) return;
      const pb = placeBuilt[name] = PLACES[pl.backdrop](studio.scene);
      pb.figs = (pl.figures || []).map((f, i) => {
        const to = f.face || [0, 0], o = Object.assign({ outfit: 'biblical_robe', age: 0.4 }, f, { pose: firstPose(f.pose || 'neutral') });
        o.faceY = Math.atan2(to[0] - f.at[0], to[1] - f.at[1]);
        const rig = studio.makeFigure(o, pb.group);
        return { rig, ph: i * 1.7 + 0.6, head: rig.head.rotation.clone(), cy: rig.chest.position.y, sp: rig.spine.rotation.clone() };
      });
      const tick0 = pb.tick;
      pb.tick = t => {
        tick0(t);
        for (const f of pb.figs) {      // bystanders hold their pose and breathe; no fidgeting (owner, 2026-12-18)
          const r = f.rig, T = t * (0.8 + (f.ph % 1) * 0.3) + f.ph * 3;
          const br = 0.5 - 0.5 * Math.cos(T * 1.5);
          r.chest.position.y = f.cy + br * 0.006;
          for (const m of r.chest.children) if (m.isMesh) { const k = m.userData.restScale || (m.userData.restScale = m.scale.clone()); m.scale.set(k.x * (1 + br * 0.012), k.y, k.z * (1 + br * 0.04)); }
        }
      };
      pb.group.visible = false;
    }
    if (def.places) Object.keys(def.places).forEach(buildPlace);
    function switchPlace(name) {
      name = name && def.places && def.places[name] ? name : null;
      if (name === (run.place || null)) return false;
      const pose = firstPose((def.beats[run.i] && def.beats[run.i].pose) || 'neutral');
      Object.keys(placeBuilt).forEach(k => { placeBuilt[k].group.visible = k === name; });
      stage.visible = !name;
      run.place = name;
      const pl = name && def.places[name];
      if (pl) {
        buildPlace(name);
        studio.setCharacter(Object.assign({ beard: 'none', build: 1, age: 0.5, joined: true }, pl.character, { pose }));
        studio.setLighting(pl.lighting || def.lighting || 'caravaggio');
        if (pl.atmosphere) studio.setAtmosphere(pl.atmosphere);
        const pb = placeBuilt[name];
        if (pb && pb.fog) { studio.scene.fog.color.setHex(pb.fog[0]); studio.scene.fog.density = pb.fog[1]; }
        if (pb && pb.background !== undefined) studio.scene.background.setHex(pb.background);
        studio.renderer.toneMappingExposure = pl.exposure === undefined ? 0.9 : pl.exposure;
      } else {
        studio.setCharacter(Object.assign({}, def.character, { pose: mo.poses[pose] || pose }));
        studio.rig.root.position.set(0, 0, 0); studio.rig.root.rotation.y = 0;
        studio.setLighting(run.homeLight || def.lighting || 'caravaggio');
        if (def.atmosphere) studio.setAtmosphere(def.atmosphere);
        studio.renderer.toneMappingExposure = def.exposure === undefined ? 0.74 : def.exposure;
      }
      run.voiceOver = !!pl && pl.voiceOver !== false;
      run.poseFrom = run.poseName = pl ? pose : (mo.poses[pose] || pose); run.poseTo = null; run.poseK = 1; run.motion = null; run.motionName = null;
      run.headBase = null; run.neckBase = null; run.spineBase = null; run.breathRig = null; run.jaw = 0;
      run.hasVeil = studio.hasVeil;
      return true;
    }

    // ---- pose engine: a named pose, or a motion that steps through poses by itself ----
    function poseTo(name, secs) {
      if (!studio.POSES[name]) return;
      if (name === run.poseName) return;
      if (run.poseTo && studio.POSES.__blend) { studio.POSES.__from = JSON.parse(JSON.stringify(studio.POSES.__blend)); run.poseFrom = '__from'; }
      run.poseTo = name; run.poseName = name; run.poseK = 0; run.poseDur = secs || mo.poseSeconds;
    }
    function startPose(name) {
      const m = MOTIONS[name];
      if (!m) { run.motion = null; run.motionName = null; poseTo(name); return; }
      if (run.motionName === name) return;
      run.motionName = name;
      const k = m.keys[0], slow = 1 / (mo.tempo || 1);
      run.motion = { keys: m.keys, loop: !!m.loop, i: 0, wait: (k[1] + k[2]) * slow };
      poseTo(k[0], k[1] * slow);
    }
    function tickMotion(dt) {
      const m = run.motion; if (!m) return;
      m.wait -= dt; if (m.wait > 0) return;
      let i = m.i + 1;
      if (i >= m.keys.length) { if (!m.loop) { run.motion = null; return; } i = 0; }
      m.i = i; const k = m.keys[i], slow = 1 / (mo.tempo || 1);
      m.wait = (k[1] + k[2]) * slow; poseTo(k[0], k[1] * slow);
    }

    function stageBeat(b) {
      const moved = switchPlace(b.place);
      if (b.camera) {
        run.cam = { c: b.camera, move: b.move || { radius: -0.05 * b.camera.radius, theta: 0.07 }, seed: run.i * 1.7 };
        run.camT = 0; run.camDur = Math.max(4, b.dur || 6);
        studio.setCamera(b.camera, !!b.cut || !!run.snap || moved);
      }
      if (b.lighting) { studio.setLighting(b.lighting); if (!run.place) run.homeLight = b.lighting; }
      if (b.atmosphere) studio.setAtmosphere(b.atmosphere);
      showHeadline(b.headline);
      run.look = b.look === undefined ? 'camera' : b.look;
      const pz = b.pose && (run.place ? b.pose : (mo.poses[b.pose] || b.pose));
      if (pz) startPose(pz);
      run.gi = 0; run.headG = null;
      if (b.onEnter) b.onEnter(studio, built);
    }

    // While the scene waits for a tap, every choice is marked on screen: ring, name label, question panel
    const labelOf = (cp, name) => (cp.options && cp.options[name]) || name.charAt(0).toUpperCase() + name.slice(1);
    let markList = [];
    function setAwait(cp) {
      tap.classList.toggle('cd-await', !!cp);
      marks.classList.toggle('cd-on', !!cp);
      ask.classList.toggle('cd-on', !!cp);
      if (!cp) return;
      ask.querySelector('span').textContent = cp.question || 'Tap your answer';
      marks.innerHTML = ''; markList = [];
      Object.keys(cp.options || tappables).forEach(name => {
        if (!tappables[name]) return;
        const m = el('div', { class: 'cd-mk' });
        m.innerHTML = `<i>${esc(labelOf(cp, name))}</i><button type="button" aria-label="${esc(labelOf(cp, name))}"></button>`;
        m.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); choose(name); });
        marks.appendChild(m); markList.push({ m, name });
      });
    }
    const _mp = new THREE.Vector3(), _mb = new THREE.Box3();
    function placeMarks() {
      const w = tap.clientWidth, h = tap.clientHeight;
      markList.forEach(k => {
        _mb.setFromObject(tappables[k.name]).getCenter(_mp).project(studio.camera);
        k.m.style.transform = `translate(${((_mp.x + 1) / 2 * w).toFixed(1)}px, ${((1 - _mp.y) / 2 * h).toFixed(1)}px)`;
        k.m.style.display = _mp.z < 1 ? '' : 'none';
      });
    }

    // Cutaways: show what the narration is explaining. Parts appear on the narration clock.
    function showCut(c) {
      cut.classList.remove('cd-on'); pins.innerHTML = ''; run.cut = null;
      if (!c) return;
      const it = (x, extra) => `<div class="cd-it" data-at="${+x.at || 0}">${esc(x.text)}${x.sub ? '<small>' + esc(x.sub) + '</small>' : ''}</div>`;
      const st = { c, at: c.at || 0, until: c.until === undefined ? Infinity : c.until, parts: [], pinned: [], panel: c.kind !== 'labels' };
      if (c.kind === 'labels') {
        (c.items || []).forEach(x => {
          if (!tappables[x.on]) return;
          const n = el('div', { class: 'cd-pin' }, `<span>${esc(x.text)}</span>`);
          pins.appendChild(n); st.parts.push({ n, at: +x.at || 0, until: x.until }); st.pinned.push({ n, on: x.on });
        });
      } else {
        const title = c.title ? `<div class="cd-ct">${esc(c.title)}</div>` : '';
        if (c.kind === 'compare') {
          const col = (k, cls) => `<div class="${cls}"><h2>${esc(k.heading || '')}</h2>${(k.points || []).map(it).join('')}</div>`;
          cut.innerHTML = title + `<div class="cd-cmp">${col(c.left, 'cd-l')}<i></i>${col(c.right, 'cd-r')}</div>`;
        } else {
          cut.innerHTML = title + `<div class="cd-chain">${(c.items || []).map((x, k) => (k ? `<div class="cd-ar" data-at="${Math.max(0, (+x.at || 0) - 0.5)}"></div>` : '') + it(x)).join('')}</div>`;
        }
        st.parts = Array.from(cut.querySelectorAll('[data-at]')).map(n => ({ n, at: +n.dataset.at }));
      }
      run.cut = st;
      sr.textContent += ' ' + (c.title || '') + ' ' + [].concat(c.items || [], (c.left && c.left.points) || [], (c.right && c.right.points) || []).map(x => x.text).join('. ');
    }
    function tickCut() {
      const st = run.cut;
      if (!st) return;
      const open = run.clip >= st.at && run.clip < st.until;
      if (st.panel) cut.classList.toggle('cd-on', open);
      let last = null;
      st.parts.forEach(p => { const on = open && run.clip >= p.at && !(run.clip >= p.until); p.n.classList.toggle('cd-in', on); p.n.classList.remove('cd-now'); if (on && p.n.classList.contains('cd-it') || on && !st.panel) last = p.n; });
      if (last) last.classList.add('cd-now');
      if (st.pinned.length) {
        const w = tap.clientWidth, h = tap.clientHeight;
        st.pinned.forEach(k => {
          _mb.setFromObject(tappables[k.on]).getCenter(_mp).project(studio.camera);
          k.n.style.transform = `translate(${((_mp.x + 1) / 2 * w).toFixed(1)}px, ${((1 - _mp.y) / 2 * h).toFixed(1)}px)`;
        });
      }
    }

    function goto(i) {
      run.i = i; run.awaiting = null; setAwait(null); showCut(null);
      bar.style.width = (100 * Math.min(1, i / (def.beats.length - 1))) + '%';
      const b = def.beats[i];
      if (!b) return;
      if (b.card) { stopAudio(); cap.classList.remove('cd-on'); scrim.classList.remove('cd-on'); stageBeat(b); return showReview(() => showCard(b.card, true)); }
      stageBeat(b);
      showCaption(b);
      showCut(b.cutaway);
      say(b, () => {
        if (b.checkpoint) {
          run.awaiting = b.checkpoint;
          setAwait(b.checkpoint);
          showCaption(b, b.checkpoint.hint || 'Tap one of the marked objects');
        } else goto(i + 1);
      });
    }

    // Review quiz: each checkpoint in the scene returns as one multiple-choice question
    function showReview(after) {
      const qs = def.beats.filter(b => b.checkpoint && b.checkpoint.review !== false).map(b => b.checkpoint);
      if (!qs.length) return after();
      let n = 0, score = 0;
      veil.classList.remove('cd-off');
      const step = () => {
        if (n >= qs.length) {
          // the score appears by itself; the only click left is the one that opens the prompt
          const res = el('div', null, `<h1 style="margin-top:14px">${score} of ${qs.length} correct</h1><div class="cd-row"><button class="cd-btn cd-primary" id="cd-go" type="button">${esc(def.reviewContinue || 'Go to the prompt')}</button></div>`);
          card.appendChild(res);
          res.querySelector('#cd-go').addEventListener('click', after);
          res.querySelector('#cd-go').focus();
          return;
        }
        const cp = qs[n], names = Object.keys(cp.options || tappables);
        card.innerHTML = `<div class="cd-eyebrow">Review · question ${n + 1} of ${qs.length}</div><h1>${esc(cp.question || 'Which one was it?')}</h1>` +
          `<div class="cd-opts">${names.map(k => `<button class="cd-opt" type="button" data-k="${esc(k)}">${esc(labelOf(cp, k))}</button>`).join('')}</div>` +
          `<p class="cd-verdict" aria-live="polite"></p>`;
        const verdict = card.querySelector('.cd-verdict');
        card.querySelectorAll('.cd-opt').forEach(btn => btn.addEventListener('click', () => {
          const right = btn.dataset.k === cp.correct;
          if (right) score++;
          card.querySelectorAll('.cd-opt').forEach(o => { o.disabled = true; if (o.dataset.k === cp.correct) o.classList.add('cd-ok'); });
          if (!right) btn.classList.add('cd-no');
          verdict.innerHTML = `<b>${right ? 'Correct.' : 'Not quite.'}</b> ${esc(cp.review || 'The answer is ' + labelOf(cp, cp.correct) + '.')}`;
          // no click needed: the next question follows after a moment to read; after the last, the score
          n++;
          if (n >= qs.length) step(); else setTimeout(step, 3200);
        }));
      };
      step();
    }

    function showCard(c, isEnd) {
      run.done = !!isEnd;
      card.innerHTML = `<div class="cd-eyebrow">${esc(c.eyebrow || def.lesson || '')}</div><h1>${esc(c.heading || def.title || '')}</h1>` +
        (c.body ? `<p>${esc(c.body)}</p>` : '') +
        (c.sections || []).map(s => `<p><span class="cd-label">${esc(s.label)}</span>${esc(s.text)}</p>`).join('') +
        `<div class="cd-row"><button class="cd-btn cd-primary" id="cd-go" type="button">${isEnd ? 'Watch again' : 'Begin'}</button></div>`;
      veil.classList.remove('cd-off');
      card.querySelector('#cd-go').addEventListener('click', () => {
        veil.classList.add('cd-off'); root.classList.add('cd-started');
        if (isEnd) startPose((def.character && def.character.pose) || 'neutral');
        if (built.reset) built.reset();
        if (isEnd && def.lighting) studio.setLighting(def.lighting);
        if (isEnd && def.atmosphere) studio.setAtmosphere(def.atmosphere);
        goto(0);
      });
    }

    // ---- checkpoints: tap a prop -------------------------------------------------------------
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function pick(ev) {
      const r = tap.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, studio.camera);
      let best = null, bestD = Infinity;
      for (const name in tappables) {
        const hit = ray.intersectObject(tappables[name], true)[0];
        if (hit && hit.distance < bestD) { bestD = hit.distance; best = name; }
      }
      return best;
    }
    tap.addEventListener('click', ev => { const name = pick(ev); if (name) choose(name); });
    function choose(name) {
      const cp = run.awaiting;
      if (!cp || run.paused || run.speaking) return;
      if (cp.options && !cp.options[name]) return;
      const right = name === cp.correct;
      const fb = cp.feedback[name] || cp.feedback.other;
      if (cp.onPick) cp.onPick(name, right, built);
      const b = def.beats[run.i];
      showCaption({ caption: fb.caption, dur: fb.dur }, null, right ? 'right' : 'wrong');
      setAwait(null);
      run.awaitFb = true;
      say(fb, () => {
        run.awaitFb = false;
        if (right) goto(run.i + 1);
        else { setAwait(cp); showCaption(b, cp.hint || 'Tap one of the marked objects'); }
      });
    }

    pauseBtn.addEventListener('click', () => {
      run.paused = !run.paused;
      pauseBtn.textContent = run.paused ? 'Resume' : 'Pause';
      if (run.audio) run.paused ? run.audio.pause() : run.audio.play();
    });

    // ---- per-frame: timers, pose tweens, a little life in the head, markers ------------------
    studio.onFrame.push((dt, time) => {
      if (run.paused) return;
      run.t += dt;
      if (run.timerOn) { run.timer -= dt; if (run.timer <= 0) { run.timerOn = false; const f = run.onTimer; run.onTimer = null; f && f(); } }
      // text: reveal words on the narration clock, so pausing or a slow clip keeps them in step
      // The scene's times (word reveal, quote, headline, cutaway parts) are written against each clip's
      // nominal `dur`. A recorded voice may be slower or faster, so the clock is stretched to the real clip:
      // run.clip runs 0..dur whatever the recording's length; run.real is the true playback second.
      if (run.speaking) {
        const a = run.audio;
        if (a && a.currentTime > 0) { run.real = a.currentTime; run.clip = a.duration > 0 && run.nominal ? a.currentTime * run.nominal / a.duration : a.currentTime; }
        else { run.clip += dt; run.real = run.clip; }
        if (run.audio ? true : run.timerOn) { const bNow = def.beats[run.i]; if (bNow && run.nominal === (bNow.dur || 0) && !run.awaitFb) run.beatReal = run.real; }
      }
      let cur = null, nxt = null;
      for (let k = 0; k < run.words.length; k++) {
        const w = run.words[k];
        if (run.clip >= w.t) { cur = w; if (!w.on) { w.on = true; w.n.classList.add('cd-in'); if (w.n.classList.contains('cd-em')) run.brow = 1; } }
        else { nxt = w; break; }
      }
      // face: the jaw flutters through each word and rests at punctuation; brow and blink add a little life
      let jawT = 0;
      if (run.speaking && run.env && run.audio) {
        const f = run.real * 30, i0 = Math.floor(f), e0 = run.env[i0] || 0, e1 = run.env[i0 + 1] || 0;
        jawT = Math.pow(Math.max(0, Math.min(1, (e0 + (e1 - e0) * (f - i0) - 0.07) / 0.62)), 0.75);
      } else if (run.speaking && cur) {
        const rest = /[.,;:?!]$/.test(cur.n.textContent) && nxt && nxt.t - run.clip < 0.22;
        if (!rest && (nxt || run.clip < cur.t + 0.5)) jawT = 0.22 + 0.78 * Math.abs(Math.sin(run.clip * 15.5 + cur.t)) * (0.55 + 0.45 * Math.abs(Math.sin(run.clip * 5.3)));
      }
      run.jaw += (jawT - run.jaw) * Math.min(1, dt * 24);
      run.brow = Math.max(0, run.brow - dt * 1.4);
      if (run.t > run.blinkAt + 0.2) run.blinkAt = run.t + (2.4 + Math.random() * 3.5) * mo.blink;
      const bl = run.t - run.blinkAt;
      studio.setFace({ jaw: run.voiceOver ? 0 : run.jaw * 0.9, brow: ease(Math.min(1, run.brow)) * 0.9, lid: bl > 0 && bl < 0.2 ? Math.sin(bl / 0.2 * Math.PI) : 0 });
      if (run.clip >= run.quoteAt) cap.classList.add('cd-q');
      if (run.clip >= run.citeAt) cap.classList.add('cd-cited');
      if (run.head) {
        if (run.head.state === 0 && run.clip >= run.head.at) { run.head.state = 1; head.classList.add('cd-on'); }
        else if (run.head.state === 1 && (run.clip >= run.head.end || !run.speaking)) { run.head.state = 2; head.classList.add('cd-out'); }
      }
      // camera: slow travel across the beat plus a slight hand-held drift, so no shot is ever static
      if (run.cam) {
        run.camT += dt;
        const c = run.cam.c, m = run.cam.move, z = run.cam.seed;
        const k = 1 - Math.pow(1 - Math.min(1, run.camT / run.camDur), 2);
        const sway = run.awaiting ? 0.03 : 0.014;
        const mt = m.target || [0, 0, 0];
        studio.setCamera({
          theta: c.theta + (m.theta || 0) * k + Math.sin(run.t * (run.awaiting ? 0.45 : 0.31) + z) * sway,
          phi: c.phi + (m.phi || 0) * k + Math.sin(run.t * 0.23 + z * 2) * 0.007,
          radius: c.radius + (m.radius || 0) * k + Math.sin(run.t * 0.19 + z) * 0.012 * c.radius,
          target: [c.target[0] + mt[0] * k, c.target[1] + mt[1] * k + Math.sin(run.t * 0.37 + z) * 0.004, c.target[2] + mt[2] * k],
          rate: c.rate
        });
      }
      const rig = studio.rig;
      // timed gestures inside the line, then the running motion
      const gs = def.beats[run.i] && def.beats[run.i].gestures;
      while (gs && gs[run.gi || 0] && run.speaking && run.clip >= gs[run.gi || 0].at) {
        const g = gs[run.gi || 0]; run.gi = (run.gi || 0) + 1;
        if (g.pose) startPose(run.place ? g.pose : (mo.poses[g.pose] || g.pose));
        if (g.head) run.headG = { type: g.head, t: 0 };
        if (g.look !== undefined) run.look = g.look;
      }
      tickMotion(dt);
      if (run.poseTo) {
        run.poseK = Math.min(1, run.poseK + dt / (run.poseDur || mo.poseSeconds));
        studio.blendPose(run.poseFrom, run.poseTo, ease(run.poseK));
        run.headBase = rig.head.rotation.clone(); run.neckBase = rig.neck.rotation.clone(); run.spineBase = rig.spine.rotation.clone();
        if (run.poseK >= 1) { run.poseFrom = run.poseTo; run.poseTo = null; }
      }
      if (rig) {
        if (!run.headBase) { run.headBase = rig.head.rotation.clone(); run.neckBase = rig.neck.rotation.clone(); }
        if (!run.spineBase) run.spineBase = rig.spine.rotation.clone();
        // gaze: neck and head share a turn toward the target, blended over the pose's own head angle
        let tx = null;
        if (run.look === 'camera') tx = studio.camera.position;
        else if (Array.isArray(run.look)) tx = new THREE.Vector3(run.look[0], run.look[1], run.look[2]);
        else if (run.look && tappables[run.look]) tx = tappables[run.look].getWorldPosition(new THREE.Vector3());
        if (tx) {
          const a = studio.lookAngles(tx.x, tx.y, tx.z);
          const gy = Math.max(-0.95, Math.min(0.95, a.yaw)), gp = Math.max(-0.30, Math.min(0.42, a.pitch));
          run.yaw += (gy - run.yaw) * Math.min(1, dt * 2.2); run.pitch += (gp - run.pitch) * Math.min(1, dt * 2.2);
        }
        run.lookW += ((tx ? mo.look : 0) - run.lookW) * Math.min(1, dt * 2.0 * mo.tempo);
        const W = run.lookW, hb = run.headBase, nb = run.neckBase;
        // the head also breathes and, while speaking, nods slightly with the words
        const talk = run.speaking ? 1 : 0.35;
        rig.neck.rotation.y = nb.y * (1 - W) + W * run.yaw * 0.35;
        rig.neck.rotation.x = nb.x * (1 - W) + W * run.pitch * 0.35;
        const T = run.t * mo.tempo + mo.phase;
        rig.head.rotation.y = hb.y * (1 - W) + W * run.yaw * 0.65 + Math.sin(T * 0.9) * 0.022 * talk * mo.nod;
        rig.head.rotation.x = hb.x * (1 - W) + W * (run.pitch + mo.pitch) * 0.65 + (Math.sin(T * 2.3) * 0.012 * talk + Math.sin(T * 5.1) * 0.008 * (run.speaking ? 1 : 0)) * mo.nod;
        rig.head.rotation.z = hb.z + mo.tilt * (0.6 + 0.4 * Math.sin(T * 0.21));
        // a slow shift of weight and breath through the spine
        const sb = run.spineBase;
        rig.spine.rotation.z = sb.z + Math.sin(T * 0.43) * mo.sway;
        rig.spine.rotation.y = sb.y + Math.sin(T * 0.29 + 1.3) * mo.sway * 1.4;
        // a nod or a shake of the head, asked for by a gesture
        if (run.headG) {
          const hg = run.headG; hg.t += dt; const env = Math.sin(Math.min(1, hg.t / 1.3) * Math.PI);
          if (hg.type === 'nod') rig.head.rotation.x += Math.sin(hg.t * 9.5) * 0.085 * env;
          else rig.head.rotation.y += Math.sin(hg.t * 10.5) * 0.11 * env;
          if (hg.t >= 1.3) run.headG = null;
        }
        // breathing: a quicker in-breath and a longer out-breath lift the chest and shoulders and fill the
        // ribs front to back; shallower while speaking. About one breath every four seconds, per presenter.
        if (run.breathRig !== rig) { run.breathRig = rig; run.breathBase = { cy: rig.chest.position.y, ly: rig.leftArm.shoulder.position.y, ry: rig.rightArm.shoulder.position.y }; }
        const bb = run.breathBase, bph = (run.t * mo.tempo * 0.25 + mo.phase * 0.37) % 1;
        const br = (bph < 0.4 ? 0.5 - 0.5 * Math.cos(bph / 0.4 * Math.PI) : 0.5 + 0.5 * Math.cos((bph - 0.4) / 0.6 * Math.PI)) * (run.speaking ? 0.75 : 1) * (mo.breath === undefined ? 1 : mo.breath);
        rig.chest.position.y = bb.cy + br * 0.008;
        // the ribs fill front to back: only the torso's own clothing and body swell, not the neck or arms
        for (const m of rig.chest.children) if (m.isMesh) { const k = m.userData.restScale || (m.userData.restScale = m.scale.clone()); m.scale.set(k.x * (1 + br * 0.014), k.y, k.z * (1 + br * 0.05)); }
        rig.leftArm.shoulder.position.y = bb.ly + br * 0.008; rig.rightArm.shoulder.position.y = bb.ry + br * 0.008;
        rig.spine.rotation.x = sb.x - br * 0.016;
        // veils hang from the head over the shoulders: re-drape them every frame, after the head and
        // shoulders have their final position, so they never lag a frame behind or move in steps
        if (run.hasVeil) studio.refreshVeils();
      }
      if (run.awaiting && !run.speaking) placeMarks();
      tickCut();
      drawSeek();
      if (drop && !run.place) drop.tick(run.t);
      if (run.place && placeBuilt[run.place]) placeBuilt[run.place].tick(run.t);
      if (def.tick) def.tick(dt, run.t, { awaiting: !!run.awaiting && !run.speaking, built });
    });

    showCard(def.intro || { heading: def.title }, false);
    return run;
  }

  window.CatechismDirector = { play };
})();
