// Headless check for the Christmas lesson: render moments of the lesson (or one camera shot) to PNGs.
//   xvfb-run -a node christmas/test/render.cjs <times, e.g. 5,20,40 | shot:wide,shot:manger> [out dir]
// Uses the packages in ../../test (npm install there once).
const fs = require("fs"), path = require("path");
const here = path.join(__dirname, ".."), up = path.join(here, "..");
module.paths.unshift(path.join(up, "test", "node_modules"));
const createGL = require("gl");
const { PNG } = require("pngjs");
const { createCanvas } = require("@napi-rs/canvas");
global.THREE = require("three");
require(path.join(up, "core.js"));
require(path.join(here, "kit.js"));
const lesson = JSON.parse(fs.readFileSync(path.join(here, "lesson.json"), "utf8"));
const W = +process.env.W || 640, H = +process.env.H || 360;
const gl = createGL(W, H, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
gl.canvas = canvas;
const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const makeCanvas = (w, h) => { const c = createCanvas(w, h); Object.defineProperty(c, "data", { value: undefined }); return c; };
const stage = LessonCore.buildStage(THREE, lesson, { makeCanvas });
stage.camera.aspect = W / H; stage.camera.updateProjectionMatrix();
const shots = LessonCore.SETS[lesson.stage.set](THREE, new THREE.Scene()).shots;
const out = process.argv[3] || "/tmp/xmas";
fs.mkdirSync(out, { recursive: true });
const at = +process.env.AT || 0;                                     // for shot:… frames, the lesson time to pose things at
for (const item of (process.argv[2] || "5").split(",")) {
  let t = +item, name = item;
  if (item.startsWith("shot:")) {
    t = at; stage.update(t, t);
    const s = shots[item.slice(5)];
    stage.camera.position.fromArray(s.pos); stage.camera.lookAt(new THREE.Vector3().fromArray(s.look));
    name = item.slice(5);
  } else stage.update(t, t);
  renderer.render(stage.scene, stage.camera);
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 4; x++) png.data[(H - 1 - y) * W * 4 + x] = px[y * W * 4 + x];
  const f = path.join(out, `${String(name).replace(/[.:]/g, "_")}.png`);
  fs.writeFileSync(f, PNG.sync.write(png));
  console.log(item, f);
}
