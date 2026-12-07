// Contact sheet: tile PNGs into one picture with their names, to look at many frames at once.
const fs = require("fs"), path = require("path");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
(async () => {
  const [dir, out] = process.argv.slice(2), cols = +(process.argv[4] || 4), w = +(process.argv[5] || 480);
  const files = process.argv.slice(6).length ? process.argv.slice(6) : fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort((a, b) => parseFloat(a.replace(/\D*([\d_]+).*/, "$1").replace("_", ".")) - parseFloat(b.replace(/\D*([\d_]+).*/, "$1").replace("_", ".")));
  const imgs = await Promise.all(files.map((f) => loadImage(path.join(dir, f))));
  const h = Math.round(w * imgs[0].height / imgs[0].width), C = +cols, R = Math.ceil(imgs.length / C);
  const cv = createCanvas(C * w, R * (h + 22)), c = cv.getContext("2d");
  c.fillStyle = "#111"; c.fillRect(0, 0, cv.width, cv.height);
  imgs.forEach((im, i) => { const x = (i % C) * w, y = Math.floor(i / C) * (h + 22); c.drawImage(im, x, y + 22, w, h); c.fillStyle = "#fff"; c.font = "16px sans-serif"; c.fillText(files[i], x + 6, y + 16); });
  fs.writeFileSync(out, cv.toBuffer("image/jpeg", 85));
})();
