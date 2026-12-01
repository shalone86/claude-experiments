// Loads Tile Forge's real core.js + tile_forge.js in Node with a do-nothing DOM, for tests and balance sims.
import fs from 'node:fs';
import vm from 'node:vm';
const SRC = process.env.TF_SRC || new URL('../src', import.meta.url).pathname;
function fake(name = 'x') {
  const fn = function () { return fake(name + '()'); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (k === 'then') return undefined;
      if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
      if (k === 'style') return {};
      if (k === 'dataset') return {};
      if (k === 'textContent' || k === 'innerHTML' || k === 'value') return '';
      return fake(name + '.' + String(k));
    },
    set() { return true; },
    apply() { return fake(name + '()'); },
    construct() { return fake('new ' + name); }
  });
}
export function loadGame(transform = (x) => x, opts = {}) {
  const lex = fs.readFileSync(SRC + '/lexicon.packed.txt', 'utf8');
  const document = fake('document');
  const realDoc = new Proxy({}, {
    get(t, k) {
      if (k === 'getElementById') return (id) => (id === 'lexicon' ? { textContent: lex } : fake('#' + id));
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      return document[k];
    }
  });
  const ctx = {
    document: realDoc, window: fake('window'), localStorage: { getItem: () => null, setItem() {} },
    console, Math: opts.random ? Object.assign(Object.create(Math), { random: opts.random }) : Math, setTimeout: (f) => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    performance: { now: () => 0 }, navigator: { vibrate() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    AudioContext: undefined, Audio: function () { return fake('audio'); }, CustomEvent: function () {}, fetch: () => Promise.reject()
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // SFX / MUSIC / scene helpers are only called during play; stub them as do-nothings
  const stubs = `var SFX=new Proxy({},{get:()=>()=>{}});var MUSIC=new Proxy({},{get:()=>()=>{}});`;
  vm.runInContext(stubs, ctx);
  const core = fs.readFileSync(SRC + '/core.js', 'utf8');
  vm.runInContext(core, ctx, { filename: 'core.js' });
  const scenes = fs.readFileSync(SRC + '/scenes.js', 'utf8');
  try { vm.runInContext(scenes, ctx, { filename: 'scenes.js' }); } catch (e) { /* scene code is DOM only */ }
  const tf = fs.readFileSync(SRC + '/tile_forge.js', 'utf8');
  vm.runInContext(transform(tf) + '\n;globalThis.TileForge = TileForge;', ctx, { filename: 'tile_forge.js' });
  return ctx;
}
