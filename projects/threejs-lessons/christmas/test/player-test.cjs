// Headless run of the built Christmas page's own scripts (core.js, kit.js and player.js as patched by build.py, taken
// out of index.html): fake DOM, headless-gl for the 3D, @napi-rs/canvas for the words on top. Plays along like a child:
// a wrong card then the right one, a wrong gift in the build, a missed tap then the candle, all four recap questions;
// then watches straight through. Saves composite frames and prints what happened.
//   xvfb-run -a node christmas/test/player-test.cjs <out dir> [watch times]
// (a copy of ../../test/player-test.cjs, changed for this lesson; uses the packages in ../../test)
const fs = require("fs"), path = require("path"), vm = require("vm");
module.paths.unshift(path.join(__dirname, "..", "..", "test", "node_modules"));
const createGL = require("gl");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const F = path.join(__dirname, "..", "..", "test", "node_modules/@fontsource");
GlobalFonts.registerFromPath(`${F}/nunito/files/nunito-latin-800-normal.woff2`, "Nunito");
GlobalFonts.registerFromPath(`${F}/nunito/files/nunito-latin-700-normal.woff2`, "Nunito");
GlobalFonts.registerFromPath(`${F}/baloo-2/files/baloo-2-latin-800-normal.woff2`, "Baloo 2");
const dir = path.join(__dirname, ".."), out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
global.THREE = require("three");
const page = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const blocks = [...page.matchAll(/<script( [^>]*)?>([\s\S]*?)<\/script>/g)].filter((m) => !/src=/.test(m[1] || ""));
const lessonJson = blocks.find((m) => /lesson-data/.test(m[1] || ""))[2];
const code = blocks.filter((m) => !/type=/.test(m[1] || "")).map((m) => m[2]);   // core, kit, player
const W = 1280, H = 720;
const glctx = createGL(W, H, { preserveDrawingBuffer: true, antialias: true });

let now = 0;
global.performance = { now: () => now * 1000 };
let rafQ = [];
global.requestAnimationFrame = (f) => rafQ.push(f);
global.ResizeObserver = class { constructor(f) {} observe() {} };
global.devicePixelRatio = 1;
const els = {};
function el(id, extra = {}) {
  const listeners = {};
  return els[id] = els[id] || Object.assign({
    id, hidden: false, textContent: "", innerHTML: "", value: "", dataset: {}, children: [], clientWidth: W, style: {},
    setAttribute(k, v) { this[k] = v; }, addEventListener(k, f) { listeners[k] = f; }, fire(k, e) { listeners[k] && listeners[k](e); },
    prepend(...a) { this.kids = a; }, closest() { return null; },
  }, extra);
}
const modeBtns = [el("mode-play", { dataset: { mode: "play" } }), el("mode-watch", { dataset: { mode: "watch" } })];
let canvases = [];
global.document = {
  getElementById: (id) => id === "lesson-data" ? { textContent: lessonJson } : el(id),
  createElement: (tag) => {
    if (tag !== "canvas") return el("x" + Math.random());
    const c = createCanvas(W, H), real = c.getContext.bind(c), listeners = {};
    Object.defineProperty(c, "data", { value: undefined });             // napi's data() looks like ImageData to headless-gl
    Object.assign(c, { style: {}, className: "", listeners, addEventListener(k, f) { listeners[k] = f; }, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) });
    c.getContext = (kind) => kind === "2d" ? real("2d") : (glctx.canvas = c, glctx);
    canvases.push(c);
    return c;
  },
  querySelectorAll: (q) => q === "[data-mode]" ? modeBtns : [], addEventListener() {}, activeElement: null, head: { append() {} },
  fonts: { ready: Promise.resolve() },
};
global.window = global;
global.Blob = require("buffer").Blob;
if (code.length !== 3) throw new Error(`expected 3 scripts in index.html, found ${code.length}`);
for (const c of code) vm.runInThisContext(c);

const [glc, ovc] = canvases;
const P = global.LessonPlayer;
function step(dt) { now += dt; const q = rafQ; rafQ = []; for (const f of q) f(now * 1000); }
const run = (secs) => { for (let i = 0; i < Math.round(secs * 30); i++) step(1 / 30); };
function save(name) {
  const px = new Uint8Array(W * H * 4);
  glctx.readPixels(0, 0, W, H, glctx.RGBA, glctx.UNSIGNED_BYTE, px);
  const flipped = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) px.subarray(y * W * 4, (y + 1) * W * 4).forEach((v, i) => { flipped[(H - 1 - y) * W * 4 + i] = v; });
  const comp = createCanvas(W, H), c = comp.getContext("2d");
  const id = c.createImageData(W, H); id.data.set(flipped); c.putImageData(id, 0, 0);
  c.drawImage(ovc, 0, 0);
  fs.writeFileSync(path.join(out, name + ".png"), comp.toBuffer("image/png"));
}
const click = (x, y) => { ovc.listeners.pointerdown({ clientX: x, clientY: y }); step(1 / 30); };
const clickHit = (h) => click(h.x + h.w / 2, h.y + h.h / 2);
const T = () => P.t.toFixed(2);
let n = 0;
const shot = (label) => save(`p-${String(++n).padStart(2, "0")}-${label}`);

(async () => {
  await new Promise((r) => setTimeout(r, 50));
  step(0.016); shot("poster");
  els.bigplay.fire("click"); await new Promise((r) => setTimeout(r, 20));
  const mid = (id, f = 0.6) => { const x = P.sections.find((s) => s.id === id); return x.t0 + (x.t1 - x.t0) * f; };
  const wantAt = [[mid("title", 0.5), "title"], [mid("quote"), "quote-ccc"], [mid("explain", 0.75), "explain-angel"], [mid("gifts-quote"), "quote-cop195"],
    [mid("home", 0.8), "quote-cop196"], [mid("holy-eve", 0.73), "picture-card"], [mid("lit", 0.8), "lit"]].sort((a, b) => a[0] - b[0]);
  for (let g = 0; g < 30 * 400 && els.play.textContent !== "Play again"; g++) {
    step(1 / 30);
    while (wantAt.length && P.t >= wantAt[0][0]) shot(wantAt.shift()[1]);
    const w = P.waiting;
    if (!w) continue;
    const kind = w.ask.kind, sec = w.ask.section;
    console.log(`waiting at ${T()} for ${sec} (${kind}) step ${w.i}; bar: "${els.waittext.textContent}"`);
    if (kind === "tap") {
      run(5); shot("tap-hint");
      click(100, 100); console.log("  missed tap, still waiting:", !!P.waiting);
      const st = P.stage; st.update(P.t); st.camera.updateMatrixWorld();
      const p = st.anchor(w.ask.tap).project(st.camera);
      click((p.x + 1) / 2 * W, (1 - p.y) / 2 * H); console.log("  tapped", w.ask.tap, "-> t", T(), "waiting:", !!P.waiting);
      run(0.5); shot("tap-done");
      continue;
    }
    run(0.6);
    const hits = P.hits;
    if (kind === "build") {
      const want = w.ask.build[w.i].takes, right = hits.find((h) => h.id === want), wrong = hits.find((h) => h.id !== want);
      if (w.i === 0) shot("build-waiting");
      if (w.i === 2) { clickHit(wrong); run(0.2); console.log("  wrong piece; still waiting:", !!P.waiting); shot("build-wrong"); }
      clickHit(right); console.log(`  put ${want} on -> t ${T()}`);
      if (w.i === 3) { run(0.7); shot("build-done"); }
      continue;
    }
    const right = hits.find((h) => h.right), wrong = hits.find((h) => !h.right);
    if (!right) { console.log("  NO CARDS TO PICK", hits.length); break; }
    shot(`${sec}-cards`);
    if (wrong && (sec === "shepherds" || sec === "build-recap" || sec === "teach")) { clickHit(wrong); run(0.25); console.log("  wrong card; still waiting:", !!P.waiting); shot(`${sec}-wrong`); }
    clickHit(right); console.log(`  picked "${w.ask.choices.find((c) => c.right).text}" -> t ${T()}`);
    run(0.5); shot(`${sec}-right`);
    if (kind === "teach") { run(1.8); shot("teach-board"); }
  }
  console.log("ended at", T(), els.time.textContent, "| sizes", els["sz-lesson"].textContent, els["sz-voice"].textContent, els["sz-video"].textContent);
  // back to the recap's end to see the stars, then watch straight through from the start
  const at = (id, f = 0.5) => { const x = P.sections.find((s) => s.id === id); return +(x.t0 + (x.t1 - x.t0) * f).toFixed(2); };
  els.scrub.value = String(at("goodbye", 0) - 0.2); els.scrub.fire("input"); step(1 / 30); step(1 / 30); shot("learned-stars");
  // the parents' Sources section
  fs.writeFileSync(path.join(out, "sources.html"), els.claims.innerHTML);
  console.log("sources:", els["src-sum"].textContent, "|", (els.claims.innerHTML.match(/<article/g) || []).length, "claims");
  modeBtns[1].fire("click");
  const times = process.argv[4] ? process.argv[4].split(",").map(Number)
    : ["shepherds", "build", "gifts-done", "light-candle", "teach", "remember"].map((id) => at(id, 0.75));
  for (const at of times) { els.scrub.value = String(at); els.scrub.fire("input"); step(1 / 30); step(1 / 30); shot(`watch-${at}`); }
  els.scrub.value = "0"; els.scrub.fire("input"); els.play.fire("click"); await new Promise((r) => setTimeout(r, 20));
  let stops = 0;
  for (let g = 0; g < 30 * 200 && els.play.textContent !== "Play again"; g++) { step(1 / 30); if (P.waiting) stops++; }
  console.log("watch mode: ended at", T(), "frames spent waiting:", stops);
})();
