// Headless run of the real player.js: fake DOM, headless-gl for the 3D, @napi-rs/canvas for the words on top.
// Plays in "child plays along" mode, checks it waits at the ask, taps the candle, and saves composite frames.
const fs = require("fs"), path = require("path");
const createGL = require("gl");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { PNG } = require("pngjs");
const F = path.join(__dirname, "node_modules/@fontsource");
GlobalFonts.registerFromPath(`${F}/nunito/files/nunito-latin-800-normal.woff2`, "Nunito");
GlobalFonts.registerFromPath(`${F}/nunito/files/nunito-latin-700-normal.woff2`, "Nunito");
GlobalFonts.registerFromPath(`${F}/baloo-2/files/baloo-2-latin-800-normal.woff2`, "Baloo 2");
const dir = process.argv[2], out = process.argv[3];
global.THREE = require("three");
require(path.join(dir, "core.js"));
const W = 1280, H = 720;
const glctx = createGL(W, H, { preserveDrawingBuffer: true, antialias: true });

let now = 0;
global.performance = { now: () => now * 1000 };
let rafQ = [];
global.requestAnimationFrame = (f) => rafQ.push(f);
global.ResizeObserver = class { constructor(f) {} observe() {} };
global.devicePixelRatio = 1;
const els = {};
function el(id) {
  const listeners = {};
  return els[id] = els[id] || {
    id, hidden: false, textContent: "", innerHTML: "", value: "", dataset: {}, children: [], clientWidth: W,
    setAttribute(k, v) { this[k] = v; }, addEventListener(k, f) { listeners[k] = f; }, fire(k, e) { listeners[k] && listeners[k](e); },
    prepend(...a) { this.kids = a; }, closest() { return null; },
  };
}
global.document = {
  getElementById: (id) => id === "lesson-data" ? { textContent: fs.readFileSync(path.join(dir, "lesson.json"), "utf8") } : el(id),
  createElement: (tag) => {
    if (tag !== "canvas") return el("x" + Math.random());
    const c = { width: W, height: H, style: {}, className: "", listeners: {}, addEventListener(k, f) { this.listeners[k] = f; }, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) };
    let real2d = null;
    c.getContext = (kind) => {
      if (kind === "2d") { real2d = real2d || createCanvas(c.width, c.height); c._2d = real2d; return real2d.getContext("2d"); }
      glctx.canvas = c; return glctx;
    };
    (global._canvases = global._canvases || []).push(c);
    return c;
  },
  querySelectorAll: () => [], addEventListener() {}, activeElement: null, head: { append() {} },
  fonts: { ready: Promise.resolve() },
};
global.window = global;
global.Blob = require("buffer").Blob;
require(path.join(dir, "player.js"));

const [glc, ovc] = global._canvases;
const lesson = JSON.parse(fs.readFileSync(path.join(dir, "lesson.json"), "utf8"));
function step(dt) { now += dt; const q = rafQ; rafQ = []; for (const f of q) f(now * 1000); }
function save(name) {
  const px = new Uint8Array(W * H * 4);
  glctx.readPixels(0, 0, W, H, glctx.RGBA, glctx.UNSIGNED_BYTE, px);
  const flipped = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) px.subarray(y * W * 4, (y + 1) * W * 4).forEach((v, i) => { flipped[(H - 1 - y) * W * 4 + i] = v; });
  const comp = createCanvas(W, H), c = comp.getContext("2d");
  const id = c.createImageData(W, H); id.data.set(flipped); c.putImageData(id, 0, 0);
  c.drawImage(ovc._2d, 0, 0);
  fs.writeFileSync(path.join(out, name), comp.toBuffer("image/png"));
}
(async () => {
  await new Promise((r) => setTimeout(r, 50));
  step(0.016); save("p-00-poster.png");
  els.bigplay.fire("click"); await new Promise((r) => setTimeout(r, 20));
  const shots = (process.argv[4] || "1.5,6,12,16,22,27,33,38").split(",").map(Number);
  let lessonT = () => +els.scrub.value;
  for (const want of shots) { while (lessonT() < want - 0.02) step(1 / 30); save(`p-${String(want).replace(".", "_")}.png`); console.log("t", els.scrub.value, els.time.textContent); }
  // keep going: it should stop and wait at the ask
  for (let i = 0; i < 30 * 4; i++) step(1 / 30);
  console.log("after 4 s more: t", els.scrub.value, "waitbar hidden:", els.waitbar.hidden);
  for (let i = 0; i < 30 * 2; i++) step(1 / 30);
  save("p-waiting-hint.png");
  console.log("waiting 6 s: t", els.scrub.value);
  // tap somewhere wrong, then on the candle
  ovc.listeners.pointerdown({ clientX: 100, clientY: 100 }); step(1 / 30);
  console.log("missed tap: t", els.scrub.value, "still waiting:", !els.waitbar.hidden);
  const st = (() => { const s = LessonCore.buildStage(THREE, lesson); s.camera.aspect = W / H; s.camera.updateProjectionMatrix(); s.update(+els.scrub.value); s.camera.updateMatrixWorld(); return s; })();
  const p = st.anchor("wreath.candle1").project(st.camera);
  const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
  ovc.listeners.pointerdown({ clientX: x, clientY: y }); step(1 / 30);
  console.log("tapped candle at", x.toFixed(0), y.toFixed(0), "-> t", els.scrub.value, "waiting:", !els.waitbar.hidden);
  for (let i = 0; i < 12; i++) step(1 / 30);
  save("p-after-tap.png");
  for (let g = 0; g < 30 * 30 && +els.scrub.value < 47; g++) step(1 / 30);
  save("p-47.png");
  for (let g = 0; g < 30 * 30 && els.play.textContent !== "Play again"; g++) step(1 / 30);
  console.log("ended at", els.scrub.value, els.time.textContent, "sizes", els["sz-lesson"].textContent, els["sz-voice"].textContent, els["sz-video"].textContent);
})();
