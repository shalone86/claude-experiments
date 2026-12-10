# Grammar Totem

A single-file Three.js 3D psychological thriller word-sorting game across four grammar rooms, each with its own desk, wallpaper, and 7-call story.

## Status and next steps

- **Status:** Live at https://shalonely.com/totem/ (Cloudflare Worker `grammar-totem` on `shalonely.com/totem*`).
- **Last worked on:** 2026-12-10. Added dual-mode **Auto-Flow (Arcade)** + **Story Mode**: automatic room shifts every 100 words until Call 2 locks a room's 7-call story, +6 HP on every 10x combo streak, +25 HP on room shifts, escalating deal speeds and mistake penalties, and an overall Arcade Personal Best badge on Game Over. Also includes Keyboard & Controller options, phone-below banner placement, `SCRIPTS.md`, and Deco Altar (Bone & Crimson) branding.
- **Next steps:**
  1. Record/add voiceover tracks (using [SCRIPTS.md](SCRIPTS.md)) and background music.
  2. Play-test all four grammar rooms on desktop, controller, and mobile.
  3. Merge the `grammar-totem` PR into `main`.

## Play Online

Live at **https://shalonely.com/totem/** (served via its own Cloudflare Worker `grammar-totem` on `shalonely.com/totem` and `shalonely.com/totem/*`).

## Game Modes (Arcade Auto-Flow & Story Mode)

- **Arcade Auto-Flow (No Menu Required):** Just start sorting. Every **100 words sorted**, the room transitions automatically (`Nouns & Verbs` → `Adjectives & Adverbs` → `Pronouns & Prepositions` → `Subjects & Predicates`, then looping) with `+25 HP`, a 2s breather, faster deals, and higher score multipliers (`1× → 1.25× → 1.5× → 2× → 2.5×+`). Every **10x combo streak** heals `+6 HP`, while wrong-sort penalties escalate across shifts (`-6 → -8 → -10 → -12 → -14 HP`).
- **Story / Incremental Mode:** Answering **Call 1** does not interrupt Auto-Flow, while answering **Call 2** locks you into that room's 7-call story arc and radial upgrade tree until the climax and Morning Silence epilogue.

## Controls

Open `Controls` in the top bar (or `☰ Menu → Controls`) to switch on-screen prompts between **Keyboard**, **Controller (Xbox)**, and **Controller (PlayStation)** — both keyboard and gamepad inputs remain active at all times.

### Keyboard & Mouse
- **Sort Left / Right:** `A` / `D`, `←` / `→`, or click/tap the Left & Right boxes
- **Upgrades Radial Wheel (Slow-Mo):** Hold `Space` (or `Tab` to toggle) / tap **Upgrades**; `←`/`→` + `Enter` or click to buy
- **Answer Wall Phone:** Click/tap the ringing wall phone or press `P` (`Enter` / `Space` / `Esc` during a call)
- **Drink Water / Eat Granola:** Tap the bottom pills or press `Q` (`8`) / `E` (`9`)
- **Menu / Mute:** `Esc` / `M`

### Controller (Gamepad API — Xbox / PlayStation)
- **Sort Left / Right:** `LB`/`L1`, `D-Pad ◀`, or Left Stick ◀ / `RB`/`R1`, `D-Pad ▶`, or Left Stick ▶
- **Upgrades Radial Wheel (Slow-Mo):** Hold `LT`/`L2` or `RT`/`R2`; aim Left Stick (or `D-Pad ◀/▶`) and press `A`/`✕` to buy
- **Answer Wall Phone:** `Y`/`△` or `D-Pad ▲` (`A`/`✕` reveals/hangs up, `B`/`○` hangs up)
- **Drink Water / Eat Granola:** `X`/`□` (Water) / `B`/`○` (Granola)
- **Menu / Mute:** `Start`/`Options` / `Select`/`Share`

## Voiceover Scripts

All 28 phone call scripts (4 rooms × 7 calls) and every intercom, inner-thought, climax, and ending line are documented verbatim in [SCRIPTS.md](SCRIPTS.md).

## Local Preview

Open `index.html` in a browser or serve locally:

```sh
python3 -m http.server 8000
```

## Publish to Cloudflare

```sh
sh web/deploy.sh
```

Stages `index.html` into `web/public/totem/index.html` and runs `wrangler deploy`.
