// Whole-run balance sim: a bot plays full runs on the real engine (shop, audits, endless) and we count
// how often it reaches Beatitude (an infinite word) and where.
//   node tools/run-sim.mjs --runs 40 --seed 1            (this engine)
//   TF_SRC=/path/to/old/src node tools/run-sim.mjs ...   (another copy of src/, to compare)
// The bot plays the best word it can find, swaps bad hands, and buys the forge that would have
// raised its last few words the most per dollar. It skips copy, wild, combo, grow and gold forges.
import { loadGame } from '../test/harness.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const RUNS = +arg('runs', 20), SEED = +arg('seed', 1), MAX_TERRACE = +arg('maxTerrace', 14);
const ONE_COPY_OLD = new Set(['forge_combo', 'wild_self']);
const SKIP = new Set(['forge_combo', 'wild_self', 'wild_left', 'wild_right', 'clone_self', 'clone_left', 'clone_right', 'grow_2', 'gold_3']);

let seed = SEED;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
// Strip the play animation's waits so a word scores at once
const noWait = (src) => src.replace(/await sleep\(\d+\);/g, '').replace('const reveal = await glitchToWhite();', 'const reveal = () => {};');
const g = loadGame(noWait, { random: rnd });
const TF = g.TileForge;
let S = TF._getState(); // startRun makes a new state object, so read it again after
const ONE_COPY = new Set(Object.values(TF.UPGRADES).filter(u => /one tile/.test(u.short)).map(u => u.id).concat(['forge_combo', 'wild_self']));
const oneCopy = (id) => (ONE_COPY.size > 2 ? ONE_COPY : ONE_COPY_OLD).has(id);
const key = (t) => (t.wild ? '?' : t.letter);

// ---- words ----
const seqs = (() => {
  const out = [], used = Array(7).fill(false), cur = [];
  const rec = () => { if (cur.length) out.push(cur.slice()); if (cur.length === 5) return;
    for (let i = 0; i < 7; i++) { if (used[i]) continue; used[i] = true; cur.push(i); rec(); cur.pop(); used[i] = false; } };
  rec(); return out;
})();
let okCache = new Map();
function bestPlay() {
  const hand = S.hand;
  let best = null;
  const seen = new Set();
  for (const idx of seqs) {
    if (idx.some(i => i >= hand.length)) continue;
    const tiles = idx.map(i => hand[i]);
    if (tiles.some(t => t.lead)) continue;
    const sig = tiles.map(t => t.uid).join(',');
    if (seen.has(sig)) continue; seen.add(sig);
    const letters = tiles.map(key).join('');
    const memo = okCache.get(letters);
    if (memo === false) continue;
    for (let off = 0; off + tiles.length <= 5; off++) {
      const line = [null, null, null, null, null];
      tiles.forEach((t, j) => { line[off + j] = t; });
      S.line = line;
      const v = g.inspectLine(line, TF.wildFlagsForLine, TF.auditCheck);
      if (!v.valid) { okCache.set(letters, false); break; }
      okCache.set(letters, true);
      const tot = TF.computeScore(v, true).total;
      if (!best || tot > best.total) best = { tiles, off, total: tot, word: v.word };
    }
  }
  S.line = [null, null, null, null, null];
  return best;
}

// ---- shop ----
const recent = []; // the bot's last words, replayed to price a forge
const bought = {}; // forges bought, over all runs
function remember(play) {
  recent.push({ tiles: play.tiles.slice(), off: play.off, candle: S.candleSlot, hand: S.hand.filter(t => !play.tiles.includes(t)),
    wordsLeft: S.wordsLeft, gold: S.gold });
  if (recent.length > 16) recent.shift();
}
function scoreRecent(apply) {
  const keep = { line: S.line, hand: S.hand, gold: S.gold, wl: S.wordsLeft, cs: S.candleSlot, audit: S.audit, sit: S.stageInTerrace, phase: S.phase };
  S.audit = null; S.stageInTerrace = 0; S.phase = 'play';
  let sum = 0;
  for (const r of recent) {
    const clone = (t) => ({ ...t, mods: t.mods.slice() });
    const tiles = r.tiles.map(clone), hand = r.hand.map(clone);
    apply(tiles, hand);
    const line = [null, null, null, null, null];
    tiles.forEach((t, j) => { line[r.off + j] = t; });
    S.line = line; S.hand = hand; S.gold = keep.gold; S.wordsLeft = r.wordsLeft; S.candleSlot = r.candle;
    const v = g.inspectLine(line, TF.wildFlagsForLine, null);
    const tot = v.valid ? TF.computeScore(v, true).total : 0;
    sum += isFinite(tot) ? Math.log(tot + 1) : 750;
  }
  Object.assign(S, { line: keep.line, hand: keep.hand, gold: keep.gold, wordsLeft: keep.wl, candleSlot: keep.cs, audit: keep.audit, stageInTerrace: keep.sit, phase: keep.phase });
  return sum / Math.max(1, recent.length);
}
function crownOf(L) {
  return S.bag.filter(t => !t.lead && !t.wild && key(t) === L).sort((a, b) => b.mods.length - a.mods.length || a.uid - b.uid)[0];
}
function bestBuy() {
  const base = scoreRecent(() => {});
  const letters = new Set();
  for (const r of recent) for (const t of r.tiles) if (!t.wild && !t.lead) letters.add(key(t));
  let best = null;
  S.shopCards.forEach((c, ci) => {
    if (c.sold || c.cost > S.gold || SKIP.has(c.item.id)) return;
    const id = c.item.id;
    for (const L of letters) {
      const crown = crownOf(L);
      if (!crown) continue;
      const copies = S.bag.filter(t => !t.lead && key(t) === L).length;
      let gain;
      if (id === 'add_self_20' || id === 'add_self_40') {
        const add = id === 'add_self_20' ? 20 : 40;
        gain = scoreRecent((tiles, hand) => [...tiles, ...hand].forEach(t => { if (key(t) === L) t.val += add; })) - base;
      } else if (oneCopy(id)) {
        // the crown shows up in a word with that letter about (copies in word / copies in bag) of the time
        gain = 0;
        const g1 = scoreRecent((tiles) => { const t = tiles.find(x => key(x) === L); if (t) t.mods.push(id); }) - base;
        gain = g1 / copies;
      } else {
        gain = scoreRecent((tiles, hand) => [...tiles, ...hand].forEach(t => { if (key(t) === L) t.mods.push(id); })) - base;
      }
      const per = gain / c.cost;
      if (gain > 0.02 && (!best || per > best.per)) best = { ci, uid: crown.uid, per, id, L };
    }
  });
  return best;
}
function shop() {
  let rerolls = 0;
  for (let guard = 0; guard < 30; guard++) {
    const b = bestBuy();
    if (b) { TF.applyCardToTile(b.ci, b.uid); bought[b.id] = (bought[b.id] || 0) + 1; continue; }
    const rc = S.rerollCost != null ? S.rerollCost : 5;
    if (rerolls < 3 && S.gold >= rc + 9) { TF.handleAction('reroll'); rerolls++; continue; }
    break;
  }
}

// ---- runs ----
function playRun() {
  TF.handleAction('startRun');
  S = TF._getState();
  recent.length = 0;
  let maxWord = 0, infAt = null, won = false;
  let lastStage = '';
  for (let guard = 0; guard < 4000; guard++) {
    const spec = TF.stageSpec(S.terrace, S.stageInTerrace, S.audit);
    const here = S.terrace + '.' + S.stageInTerrace;
    if (here !== lastStage) { okCache = new Map(); lastStage = here; }
    if (S.phase === 'shop') { shop(); TF.handleAction('nextStage'); continue; }
    const p = bestPlay();
    const need = (spec.goal - S.score) / Math.max(1, S.wordsLeft);
    if ((!p || p.total < need * 0.35) && S.swapsLeft > 0) { TF.handleAction('swapAll'); continue; }
    const before = S.wordsLeft;
    if (p) {
      remember(p);
      const line = [null, null, null, null, null];
      p.tiles.forEach((t, j) => { line[p.off + j] = t; });
      S.hand = S.hand.filter(t => !p.tiles.includes(t));
      S.line = line;
      maxWord = Math.max(maxWord, p.total);
    } else {
      const t = S.hand.find(x => !x.lead) || S.hand[0];
      S.hand = S.hand.filter(x => x !== t); S.line = [t, null, null, null, null];
    }
    TF.handleAction('inscribe');
    if (S.broken) {
      infAt = S.terrace + 1;
      if (process.env.VERBOSE && p) {
        const sum = (t) => key(t) + '[' + Object.entries(t.mods.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).map(([k, c]) => k + (c > 1 ? '×' + c : '')).join(' ') + ']';
        console.error('  ∞ ' + p.word + ': ' + p.tiles.map(sum).join(' '));
      }
      break;
    }
    if (S.phase === 'play' && S.score >= spec.goal && spec.final) { won = true; TF.genShop(); S.phase = 'shop'; continue; }
    if (S.phase === 'play' && S.wordsLeft <= 0 && S.score < spec.goal) break;
    if (S.phase === 'play' && S.wordsLeft === before) break; // nothing happened
    if (S.terrace >= MAX_TERRACE) break;
  }
  return { reached: S.terrace + 1, won, infAt, maxWord };
}

const t0 = Date.now();
const res = [];
for (let i = 0; i < RUNS; i++) {
  res.push(playRun());
  if (process.env.VERBOSE) console.error(i, JSON.stringify(res[i]), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
const n = res.length;
const pct = (k) => Math.round(100 * k / n) + '%';
const inf = res.filter(r => r.infAt);
const byT = {};
for (const r of inf) { const t = Math.floor(r.infAt); byT[t] = (byT[t] || 0) + 1; }
const reached = res.map(r => r.reached).sort((a, b) => a - b);
console.log(JSON.stringify({
  runs: n, src: process.env.TF_SRC || 'this', seed: SEED,
  wonT7: pct(res.filter(r => r.won).length),
  beatitude: pct(inf.length),
  beatitudeByTerrace: byT,
  beatitudeBeforeWinning: pct(inf.filter(r => !r.won).length),
  medianTerraceReached: reached[Math.floor(n / 2)],
  lostAtTerrace: res.filter(r => !r.won && !r.infAt).reduce((m, r) => ((m[r.reached] = (m[r.reached] || 0) + 1), m), {}),
  secs: Math.round((Date.now() - t0) / 1000)
}));
if (process.env.VERBOSE) console.error('bought', JSON.stringify(Object.entries(bought).sort((a, b) => b[1] - a[1])));
