// Headless check: render the sample lesson at a few moments to PNGs (node + headless-gl under Xvfb).
const fs = require("fs"), path = require("path");
const createGL = require("gl");
const { PNG } = require("pngjs");
const { createCanvas } = require("@napi-rs/canvas");
global.THREE = require("three");
const dir = process.argv[2];
require(path.join(dir, "core.js"));
const lesson = JSON.parse(fs.readFileSync(path.join(dir, "lesson.json"), "utf8"));
const W = +process.env.W || 640, H = +process.env.H || 360;
const gl = createGL(W, H, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
gl.canvas = canvas;
const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// napi canvases have a data() method that headless-gl mistakes for ImageData; hide it
const makeCanvas = (w, h) => { const c = createCanvas(w, h); Object.defineProperty(c, "data", { value: undefined }); return c; };
const stage = LessonCore.buildStage(THREE, lesson, { makeCanvas });
stage.camera.aspect = W / H; stage.camera.updateProjectionMatrix();
const times = (process.argv[3] || "1,5,12,22,27,32,36,40,42.5,47,50.5").split(",").map(Number);
const out = process.argv[4] || "/tmp";
for (const t of times) {
  const st = stage.update(t, t);
  renderer.render(stage.scene, stage.camera);
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 4; x++) png.data[(H - 1 - y) * W * 4 + x] = px[y * W * 4 + x];
  const f = path.join(out, `frame-${String(t).replace(".", "_")}.png`);
  fs.writeFileSync(f, PNG.sync.write(png));
  // where the overlay would put things, to check the projection math too
  const a = stage.anchor("wreath.candle1").project(stage.camera);
  console.log(t, st.section.id, st.camTo, st.card && st.card.kind, st.ask ? st.ask.kind : "", "candle1 on screen at", ((a.x + 1) / 2 * W).toFixed(0), ((1 - a.y) / 2 * H).toFixed(0), f);
}
