# Tile Forge

A casual-friendly yet deep "Scrabble Balatro" word roguelike spun out from *The Scriptorium Vigil*. Place tiles onto the 5-slot candlelit line, spell any valid Scrabble word for a single **Word Score**, and upgrade letters **Letter-Wide** in the Shop so every copy of a letter in your bag powers up together. Whole-word forges are the exception: they go on the one tile you tap.

## Status and next steps

- **Status:** Playable web game in the painted look, on desktop and portrait phones (`100dvh` no-scroll
  play screen). Live at https://shalonely.com/tileforge/.
- **Last worked on:** 2026-12-03. A GitHub workflow that tests, builds and deploys from GitHub (on pushes
  to `main` that touch Tile Forge, or by hand from a phone). Before that (Dec 1): nine odd forges, whole-word
  forges on one tile, Beatitude made rare, engine tests and a whole-run bot sim.
- **Next steps:**
  1. Add the two Cloudflare secrets to the repo, run **Deploy Tile Forge**, and check it on a phone.
  2. Play-test the nine new forges; the bot clears Terrace 7 more often than before (see Balance).
  3. Maybe a seed box, so a run (and a lucky Beatitude) can be replayed.

## Play Online

Live at **https://shalonely.com/tileforge/** (served via its own Cloudflare Worker `tile-forge` on `shalonely.com/tileforge*`, separate from `shalonely.com/scriptorium/`).

### Local Build

```sh
python3 build.py
```

This bundles `src/template.html`, `src/styles.css` + `src/painted.css`, the three pictures in `src/art/`, the JS files, the music and `src/lexicon.packed.txt` into standalone `index.html` and `tile-forge.html` files that work offline in any browser (fonts come from Google Fonts).

### Publish to Cloudflare

```sh
sh web/deploy.sh
```

Builds `tile-forge.html`, copies it to `web/public/tileforge/index.html`, and runs `wrangler deploy`.

**From GitHub (no Mac needed):** `.github/workflows/tile-forge.yml` runs the tests and then the same
`web/deploy.sh`. It runs by itself when a push to `main` changes `projects/tile-forge/`, or by hand:
github.com > claude-experiments > **Actions** > **Deploy Tile Forge** > **Run workflow**. It only deploys
`main`, and needs two repository secrets: `CLOUDFLARE_API_TOKEN` (Cloudflare's "Edit Cloudflare Workers"
token template) and `CLOUDFLARE_ACCOUNT_ID`.

## The look (painted, round 4)

A flat painted 2D illustration: cel-shaded colour bands, bold sepia ink outlines, warm umber to cream.
The full-screen skies (end, win, lose, the light at infinity) and the home vignette blend smoothly instead,
since wide hard steps there look rough.

- **Three pictures** (`src/art/*.webp`, about 115 KB): the desk with its stone wall and props (wide for
  screens wider than tall, tall for upright phones) and the ledger's vellum paper. They are rendered in
  Blender from `art-src/` (no characters, only props) and put inside the page by `build.py`.
- **Everything else is CSS** (`src/painted.css`, laid over `styles.css`): tiles, buttons, the ledger,
  candles, cards, sheets. No blur filters were added and nothing new animates.
- **2D shadows:** an ink lip right under each thing, plus a flat two-band cast shadow falling down and
  to the right, away from the big desk candle. Tiles on the line lean their shadow away from the line's
  own candle (`--d` on each slot). The candles throw a short shadow too.
- To go back to the old look, drop `painted.css` from `build.py`.
- **Icons:** the favicon and app icons are one painted tile ("T", in the game's EB Garamond) with the
  ink outline, ink lip and leaning shadow; the app icon adds a banded candle flame. Redraw them with
  `python3 art-src/make_icons.py`, then `python3 build.py`.

**Redrawing the pictures:** `blender -b -P art-src/build_scene.py -P art-src/build_backgrounds.py -- --no-render --out renders`,
then `python3 art-src/to_webp.py renders` and `python3 build.py`.

## Reading the forges

Every forge is a glyph: what it does, plus an arrow toward the tile it hits. Hover (desktop) or tap
(phone) a card for the full explanation.

| Glyph | Means |
|---|---|
| `×2` | this tile scores ×2 (no arrow = itself) |
| `◀×2` / `×2▶` | the tile to the left / right scores ×2 |
| `◀×2▶` | the whole word scores ×2 (both arrows = everything) |
| `+40`, `◀+30` | extra points, on itself or a neighbour |
| `↻` | scores one extra time |
| flame | brings candlelight (×3) to a slot |

Colours: blue points, red multiply, purple replay, gold light and money, green combos, clones and wilds.

### The nine odd forges (Dec 2026)

Rule-benders for players who dig: each one is simple alone and gets strange in the right company.

| Forge | Glyph | Rarity | What it does | Plays well with |
|---|---|---|---|---|
| Hapax | `×5¹` | rare | ×5 while it's the only copy of its letter in your bag | Burn the other copies; a clone puts it to sleep |
| Anchorite | `×4†` | uncommon, one tile | ×4 word if no other tile in the word is forged | Plain words, rare letters |
| Illuminated Capital | `1st×3` | uncommon, one tile | ×3 word when it starts the word | Letters that start words (S, P, C) |
| Sator Square | `×5↔` | rare, one tile | ×5 word for palindromes (NUN, NOON, LEVEL) | Wilds, the middle letter |
| Marginalia | `¶` | rare | Left unplayed in your hand, adds its points to every word | Its own ×forges, Q and Z you can't place |
| Ink Blot | `+●` | uncommon | Its points spill onto both neighbours before they multiply | Neighbour ×forges, replays |
| Alms Box | `+10/$` | uncommon | +10 points for each $1 you hold | Saving gold, $3 forges |
| Compline | `☾↻3` | uncommon | Replays 3 more times on the stage's last word | ^1.25, whole-word × |
| Palimpsest | `◀≡` | rare | For that word, also has every forge of the tile on its left | A big stack next door (not wilds, no chains) |

**Candlelight:** a real candle sits over one slot (×3) and moves after every word; the slots beside
it glow warm (×2). Empty slots show their multiplier, and every flame flickers on its own rhythm.

## Balance: Beatitude (Dec 2026)

Beatitude should take training and luck. Two changes:

- **× forges fire up to 3 times** (`MAX_MULT_FIRES` in `src/tile_forge.js`). Replays past that only repeat
  a tile's points. Before, letter-wide replays raised a neighbour ×-stack to the power of its replay
  count, so most strong builds broke the scale.
- **Legendary (^1.25) is a rare find:** 1 card in 500 on Terraces 6–7 and 1 in 400 in Endless (was 1 in 100
  and 1 in 25). ^1.25 is still uncapped, so it plus replays on its crowned tile is the road to infinity.

What the bot did (`tools/run-sim.mjs`: plays the best word it can find, buys the forge that would have
raised its last words most per dollar, runs on into Endless):

| Rules | Runs | Clears Terrace 7 | Reaches Beatitude | Where |
|---|---|---|---|---|
| Before (Nov 27) | 60 | 42% | 38% | Terrace 6–10, 5% before clearing Terrace 7 |
| New forges + one-tile, no tuning | 60 | 75% | 68% | Terrace 6–12 |
| Now | 120 | 71% | 10% | Endless only, Terrace 10–12 |

The bot loses mostly on Terraces 3–5; late goals rarely stop it, so raising them changed little.

## Screens and first-time tips

- **Home screen** with your best word and highest terrace (saved on the device), **win** (Ascended),
  **lose** (The Forge Goes Cold) and **endless end** (The Climb Ends) screens, in the style of
  *The Scriptorium Vigil*.
- **One-word clears:** when a single word covers the whole goal, the choir swells and a censer swings
  across the screen. Ordinary clears just chime. The censer is painted like the rest of the game (flat
  gold, ink outline, flat shadow): a round globe whose four little bells hang down and jingle as it
  swings. Its smoke is real smoke on a canvas: soft see-through puffs leave the globe 60 times a second,
  rise, curl, widen and fade over about three seconds, with a few glowing embers. The puff pictures are
  made in code (no image files), the canvas is half resolution and holds at most 240 puffs, so it stays
  light on phones; the canvas goes away once the smoke has faded. Browsers without canvas get the
  censer with no smoke.
- **Score smoke:** smoke rises behind a word that passes the goal, higher at 10×, 100× and 1000× over.
  Smoke over the whole screen, the glitch and the white-out come only with an infinite score.
- **Beatitude (an infinite score):** after the glitch burns to white, the white clears slowly into a
  blinding sun with two sets of God rays turning against each other, rings of light pulsing out every
  seven seconds, motes of light bursting from the sun and then drifting up, and the vellum card rising
  into view with its lines arriving one by one, to a high shimmer of bells. All CSS plus one small canvas
  for the motes (`showBeatitude()` and `beatificMotes()` in `src/core.js`, the `bf-*` rules in
  `src/painted.css`); with reduced motion it all holds still.
- **Your guardian angel** is a glowing ball of light (no figure), on the page and on every screen.
  It bobs like a fairy and sheds tiny sparkles now and then. No motion and no sparkles when the
  device asks for reduced motion.
- **Busy tiles:** each tile shows one small badge, never wider than the tile: its strongest forge as a
  tag, then a dot for each other forge in that forge's colour (past three, `+N`). The letter never moves.
  Press and hold the tile for the full list. The shop's letter grid still shows a forge bar past three.
  On a small phone tile, a lone tag drops its count bubble if it wouldn't fit.
- **Bought cards** leave a dark, empty slot in the shop.
- **Phones:** the ledger page shrinks its candles and writing line when the screen is short (or an
  Audit banner takes room), so the score line never spills under the rack. In play the Audit banner
  shows just the rule, since the plate above already names the Audit. The top bar is one row: the
  title, the religious order, and Menu (⚙), New Run (↺) and Rules (?) as square icon buttons. The shop's header
  shows the next goal, the next round's Words and Swaps, and your gold (the top bar already says Tile Forge).
- **Seeing a tile's forges:** hover it (desktop) or press and hold it (phone). In the Bag, a tap
  works too. Tooltips colour the key
  words: red multiply, blue points, orange light, purple replay, gold money, green wild and copy.
- **Strongest** in the shop's letter grid sorts your letters by a rough strength score (points through
  every forge), so you can see what to build next. **Most** puts the letters you have the most copies
  of first (6 E's, then 4 A's...), with forged and plain copies of a letter kept together.
- **First-time tips** light up where to tap, once each: the rack, playing a word, the candle, holding a
  tile, picking an upgrade, forging a letter, and the first Audit. Menu → "Show first-time tips again"
  resets them. They live in `src/scenes.js`.

## Sound

Music and effects come from *The Scriptorium Vigil* (`src/audio/loopA/B/C/D/E/G.mp3`, embedded by
`build.py`): A on the home screen, G while playing, B in the Forge, C during Audits, D when one word clears the whole goal and E when
you run out of words. Menu → Sound has Music and Effects sliders, saved on the device.

## Core Mechanics

- **Letter-Wide Forging:** Shop cards upgrade **ALL copies** of a letter in your bag (grouped as `×N` Letter Stacks on the Workbench; copies with different forges get their own stack). **Whole-word forges go on one tile** (`×2W`, `×3W`, `^1.25`, Anchorite, Capital, Sator), so a common letter doesn't carry them six times over: you crown one copy and hope to draw it. Mix `+Score`, `Multiply`, `Replay`, stackable `Candlelight` (`WARM ×2`, `BRIGHT ×3`, `BLAZING ×6+`), `Clone`, `Forge Combo` (digraphs/trigraphs), and `Wild` upgrades.
- **40 Rarity-Tiered Upgrades:** `Common`, `Uncommon`, `Rare`, and `Legendary` (`Word ^1.25`), plus Workbench thinning (`🔥 Burn Tile`, `📑 Clone +1`, `🔗 Fuse 2 Tiles`).
- **Replays:** a replay repeats a tile's points every time, but its × forges (neighbour and whole-word) fire at most 3 times. `^1.25` fires every time, which is why it's the road to Beatitude.
- **Wilds & Clones:** Max `2` Wild `?` tiles per run. Wilds keep their forges (a Wild `?` can't take new ones, and neighbours can't retrigger it). A letter can carry one wild forge (`◀?` or `?▶`), on top of any other forges; a tile made wild during play keeps its forges but can't make its own neighbour wild, so wilds don't chain. Every clone, paid ($11) or from a ⧉ forge, copies the tile with all its forges; the anti-spam Audits keep that in check.
- **7 Terraces × 15 Audits + Anti-Spam Audits:** Each Terrace plays Vigil I → Vigil II → Audit, unlocking Endless mode after Terrace 7 (hitting `∞ Beatitude` ends the run). In Endless the goal's number of digits grows 30% each stage (`ENDLESS_*` in `src/core.js`): about 1e10 by Endless 9, 1e50 by Endless 12, and 1e300 (right next to infinity) at Endless 14. Steady upgrades can't keep up; only a real power engine (Word ^1.25 with replays) reaches the top, and surviving there means you break the scale. Playing the same word `>= 3` times (`Index Expurgatorius`) or relying on the same tile `>= 7` times (`Censored Glyph`) schedules a targeted Audit against that spam. A vowel-heavy build (70% of forges on vowels, or 60% of letters played are vowels) schedules `The Vowel Fast`: vowels score 0 and their forges don't fire for that Audit.
- **Live Goal Scale (`10%`–`200%`) & 6 Religious Orders:** Open `⚙ Menu` to adjust the live goal multiplier anytime or join a stricter Order. Each adds to the last, gentlest first: **Benedictine** (the moderate Rule: base rules), **Franciscan** (poverty: -1 Swap), **Dominican** (study: goals ×1.35), **Cistercian** (simplicity: no Fusing), **Trappist** (silence: -1 Word), **Carthusian** (the strictest: shop prices +$2, goals ×1.75). In the code they keep their old ids (`white` … `gold`) so saved wins carry over.
- **Word Definition Preview:** Displays a 1-line truncated dictionary definition beside the angel judgement badge when a valid word is formed.

## Files

| File | Purpose |
|---|---|
| `src/template.html` | HTML shell with bundled inline mount targets |
| `src/styles.css` | Candlelit desk, verdigris shop, menu modal, and mobile `100dvh` CSS |
| `src/painted.css` | The painted look on top: colour bands, ink outlines, 2D shadows |
| `src/art/` | The three painted pictures (desk wide, desk tall, vellum), embedded at build time |
| `art-src/` | Blender scripts that render those pictures, and `to_webp.py` to shrink them |
| `art-src/make_icons.py` | Draws the painted tile icons: the favicon (put into `src/template.html`) and the app icons in `web/app/` |
| `web/app/` | The installable app's manifest, service worker and icons, copied next to the game by `deploy.sh` |
| `src/audio.js` | Sound effects and music (shared with The Scriptorium Vigil) |
| `src/audio/` | Music loops, embedded at build time |
| `src/scenes.js` | Home, win, lose and endless-end screens, the censer, and first-time tips |
| `src/core.js` | ENABLE lexicon unpacker, goal scaling, 15 Audits + anti-spam Audits, Candlelight, `DICT_DEFS` |
| `src/tile_forge.js` | Tile Forge gameplay engine, 40 upgrades, 6 Religious Orders (difficulty), drag-and-drop, and Shop UI |
| `src/lexicon.packed.txt` | Prefix-packed ~168k ENABLE Scrabble lexicon |
| `build.py` | Bundles source files into standalone `index.html` and `tile-forge.html` |
| `test/` | `node --test test/*.test.mjs`: each forge scored by the real engine (no dependencies) |
| `tools/run-sim.mjs` | A bot plays whole runs on the real engine and counts wins and Beatitudes: `node tools/run-sim.mjs --runs 40` |
| `web/wrangler.jsonc` | Cloudflare Workers static-asset config for `shalonely.com/tileforge*` |
| `web/deploy.sh` | Build + publish script to Cloudflare Workers |
