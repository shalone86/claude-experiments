// Try camera spots: node tune.cjs <lesson dir> <out dir> <t> '<name>:px,py,pz>lx,ly,lz' ...
const fs = require("fs"), path = require("path"), createGL = require("gl"), { PNG } = require("pngjs"), { createCanvas } = require("@napi-rs/canvas");
global.THREE = require("three");
const [dir, out, T, ...cands] = process.argv.slice(2);
require(path.join(dir, "core.js"));
const lesson = JSON.parse(fs.readFileSync(path.join(dir, "lesson.json"), "utf8"));
const W = 640, H = 360, gl = createGL(W, H, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl }; gl.canvas = canvas;
const r = new THREE.WebGLRenderer({ canvas, context: gl }); r.setSize(W, H, false); r.shadowMap.enabled = true;
const makeCanvas = (w, h) => { const c = createCanvas(w, h); Object.defineProperty(c, "data", { value: undefined }); return c; };
const st = LessonCore.buildStage(THREE, lesson, { makeCanvas }); st.camera.aspect = W / H; st.camera.updateProjectionMatrix();
for (const cand of cands) {
  const [name, spec] = cand.split(":"), [p, l] = spec.split(">").map((x) => x.split(",").map(Number));
  st.update(+T, +T); st.camera.position.set(...p); st.camera.lookAt(...l);
  r.render(st.scene, st.camera);
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 4; x++) png.data[(H - 1 - y) * W * 4 + x] = px[y * W * 4 + x];
  fs.writeFileSync(path.join(out, `${name}.png`), PNG.sync.write(png));
}
