// Tests for the forges, run against the real engine: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGame } from './harness.mjs';

const g = loadGame();
const TF = g.TileForge;
const S = TF._getState();
const LETTERS = vm.runInContext('LETTERS', g);

let uid = 900000;
const mk = (letter, mods = [], val) => ({ uid: uid++, letter, val: val ?? LETTERS[letter][0], wild: false, mods: [...mods] });
const word = (w, mods = {}) => [...w].map((ch, j) => mk(ch, mods[j] || []));

// Score a word with the real scorer. The candle sits on an empty slot so light doesn't muddy the numbers.
function score(tiles, { hand = [], bag = null, gold = 0, wordsLeft = 4 } = {}) {
  S.phase = 'play'; S.audit = null; S.stageInTerrace = 0; S.terrace = 1;
  S.wordsLeft = wordsLeft; S.gold = gold; S.hand = hand;
  S.tileCounts = {}; S.wordCounts = {};
  S.bag = bag || [...tiles, ...hand];
  const line = [null, null, null, null, null];
  tiles.forEach((t, j) => { line[j] = t; });
  S.line = line;
  S.candleSlot = 4; // tiles start at slot 0; a 3-letter word leaves slot 4 dark
  const v = g.inspectLine(line, TF.wildFlagsForLine, TF.auditCheck);
  assert.ok(v.valid, `${tiles.map(t => t.letter).join('')} should be a word`);
  return TF.computeScore(v, true);
}
const total = (...a) => score(...a).total;

test('plain word scores letters plus the length bonus', () => {
  // CAT = 30 + 10 + 10, plus 30 for three letters
  assert.equal(total(word('CAT')), 80);
});

test('whole-word forges go on one tile, the rest on every copy', () => {
  const es = [mk('E'), mk('E'), mk('E')];
  S.bag = es.slice();
  const forge = (id, tile) => {
    S.gold = 99;
    S.shopCards = [{ item: TF.UPGRADES[id], cost: 1, sold: false }];
    TF.applyCardToTile(0, tile.uid);
  };
  forge('mult_word_3', es[0]);
  assert.deepEqual(es.map(t => t.mods.length), [1, 0, 0]);
  forge('mult_self_2', es[1]);
  assert.deepEqual(es.map(t => t.mods.includes('mult_self_2')), [true, true, true]);
  for (const id of ['mult_word_2', 'power_word', 'anchorite', 'capital', 'sator']) {
    forge(id, es[2]);
    assert.ok(es[2].mods.includes(id) && !es[0].mods.includes(id), id + ' should hit one tile');
  }
  for (const id of ['hapax', 'marginalia', 'inkblot', 'alms', 'compline', 'palimpsest']) {
    forge(id, es[0]);
    assert.ok(es.every(t => t.mods.includes(id)), id + ' should hit every copy');
  }
});

test('Hapax: ×5 only while it is the only copy of its letter', () => {
  const tiles = word('CAT', { 0: ['hapax'] });
  assert.equal(total(tiles), 30 * 5 + 20 + 30);
  const twin = mk('C', ['hapax']);
  assert.equal(total(tiles, { bag: [...tiles, twin] }), 80);
});

test('Anchorite: ×4 word only when no other tile in the word is forged', () => {
  const alone = word('CAT', { 1: ['anchorite'] });
  assert.equal(total(alone), 80 * 4);
  const crowded = word('CAT', { 1: ['anchorite'], 2: ['add_left_30'] });
  assert.ok(total(crowded) < 200, 'another forged tile turns it off');
});

test('Illuminated Capital: ×3 word only on the first letter', () => {
  assert.equal(total(word('CAT', { 0: ['capital'] })), 240);
  assert.equal(total(word('CAT', { 2: ['capital'] })), 80);
});

test('Sator Square: ×5 word for palindromes', () => {
  // NUN = 10 + 10 + 10 + 30
  assert.equal(total(word('NUN', { 1: ['sator'] })), 60 * 5);
  assert.equal(total(word('NUT', { 1: ['sator'] })), 60);
});

test('Marginalia: an unplayed letter adds its points to the word', () => {
  const tiles = word('CAT');
  const z = mk('Z', ['marginalia']);
  assert.equal(total(tiles, { hand: [z] }), 80 + 100);
  const z3 = mk('Z', ['marginalia', 'mult_self_3']);
  assert.equal(total(tiles, { hand: [z3] }), 80 + 300, 'its own × forges count');
  assert.equal(total(tiles, { hand: [mk('Z')] }), 80, 'no forge, no points');
});

test('Ink Blot: its points spill onto both neighbours', () => {
  // A (10) spills onto C and T: 40 + 10 + 20 + 30
  assert.equal(total(word('CAT', { 1: ['inkblot'] })), 100);
});

test('Alms Box: +10 per $1 held', () => {
  const tiles = word('CAT', { 0: ['alms'] });
  assert.equal(total(tiles, { gold: 7 }), 80 + 70);
  assert.equal(total(tiles, { gold: 0 }), 80);
});

test('Compline: replays 3 more times on the last word only', () => {
  const tiles = word('CAT', { 0: ['compline'] });
  assert.equal(total(tiles, { wordsLeft: 2 }), 80);
  assert.equal(total(tiles, { wordsLeft: 1 }), 80 + 3 * 30);
});

test('Palimpsest: borrows its left neighbour’s forges, with no chains and no wild forges', () => {
  // C carries ×3 tile; A borrows it
  const t1 = word('CAT', { 0: ['mult_self_3'], 1: ['palimpsest'] });
  assert.equal(total(t1), 90 + 30 + 10 + 30);
  // Chains don't pass: T borrows A's own forges only (palimpsest itself is not lent)
  const t2 = word('CAT', { 0: ['mult_self_3'], 1: ['palimpsest'], 2: ['palimpsest'] });
  assert.equal(total(t2), 90 + 30 + 10 + 30);
  // Wild forges stay put
  const t3 = word('CAT', { 0: ['wild_right'], 1: ['palimpsest'] });
  assert.deepEqual(TF.wildFlagsForLine(t3, [0, 1, 2]), [false, true, false]);
  // Borrowing never changes the real tile
  assert.deepEqual(t1[1].mods, ['palimpsest']);
});

test('a forged grow on a borrowed tile still grows every copy of that letter', () => {
  const tiles = word('CAT', { 0: ['grow_2'], 1: ['palimpsest'] });
  const otherA = mk('A');
  S.phase = 'play'; S.audit = null; S.wordsLeft = 4; S.gold = 0; S.hand = [];
  S.bag = [...tiles, otherA];
  S.line = [...tiles, null, null]; S.candleSlot = 4;
  const v = g.inspectLine(S.line, TF.wildFlagsForLine, TF.auditCheck);
  TF.computeScore(v, false);
  assert.equal(tiles[1].val, 20);
  assert.equal(otherA.val, 20);
});

test('Beatitude still reachable: huge replay stacks give infinity', () => {
  const big = word('CAT', { 0: Array(40).fill('replay_self').concat(Array(12).fill('power_word')) });
  assert.equal(total(big), Infinity);
});

test('× forges fire at most 3 times, however many replays', () => {
  // A carries ×2 word and 5 replays: the word doubles 3 times, A's points repeat 6 times
  const tiles = word('CAT', { 1: ['mult_word_2', ...Array(5).fill('replay_self')] });
  assert.equal(total(tiles), (30 + 10 * 6 + 10 + 30) * 8);
});

test('without ^1.25, even a huge replay and × stack stays finite', () => {
  const stack = [...Array(12).fill('mult_right_4'), ...Array(12).fill('mult_left_4'), ...Array(8).fill('replay_self'),
    'replay_left', 'replay_right', ...Array(10).fill('light_self')];
  const tiles = word('EEL', { 0: stack, 1: stack });
  assert.ok(isFinite(total(tiles)));
});

test('the menu demo still reaches Beatitude with S-T-A-R-E', () => {
  TF.handleAction('demoCombo');
  const St = TF._getState();
  const pick = (ch) => St.hand.find(t => t.letter === ch);
  St.line = ['S', 'T', 'A', 'R', 'E'].map(pick);
  St.hand = St.hand.filter(t => !St.line.includes(t));
  St.candleSlot = 2;
  const v = g.inspectLine(St.line, TF.wildFlagsForLine, TF.auditCheck);
  assert.ok(v.valid);
  assert.equal(TF.computeScore(v, true).total, Infinity);
});
