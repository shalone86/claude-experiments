// Checks the lesson's Christ – Our Pascha quotes word for word against the catechism's own text.
// No packages. On the Mac: pdftotext the catechism PDF once (Angelio's sources-local/ugcc-catechism.txt), then
//   node check-sources.mjs ../../../../angelio/sources-local/ugcc-catechism.txt
// It prints each quote as MATCH or NOT FOUND, with the words just before a match so the paragraph number shows.
// A match here means the words are in the book; flip `checked:` in lesson.yml by hand after a look.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const book = process.argv[2];
if (!book || !fs.existsSync(book)) {
  console.error("Usage: node check-sources.mjs <ugcc-catechism.txt>  (pdftotext of Christ – Our Pascha)");
  process.exit(2);
}

// Same idea as Angelio's check-song-quotes norm(): curly quotes, dashes, line-break hyphens and spacing don't count.
const norm = (s) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .replace(/\s+/g, " ").toLowerCase().trim();

const text = norm(fs.readFileSync(book, "utf8"));
const lesson = JSON.parse(fs.readFileSync(path.join(here, "lesson.json"), "utf8"));
let bad = 0, n = 0;
for (const sec of lesson.sections) {
  for (const c of sec.cites || []) {
    if (c.source !== "cop") continue;
    n++;
    const q = norm(c.text);
    const at = text.indexOf(q);
    if (at < 0) { bad++; console.log(`NOT FOUND  ${c.cite} (${sec.id}): "${c.text}"`); continue; }
    console.log(`MATCH      ${c.cite} (${sec.id})\n           ...${text.slice(Math.max(0, at - 90), at)}[${q.slice(0, 40)}...]`);
  }
}
console.log(`\n${n - bad} of ${n} Christ – Our Pascha quotes found word for word.`);
process.exit(bad ? 1 : 0);
