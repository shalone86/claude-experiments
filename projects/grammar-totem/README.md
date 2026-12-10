# Grammar Totem

A single-file Three.js 3D psychological thriller word-sorting game across four grammar rooms, each with its own desk, wallpaper, and 7-call story.

## Status and next steps

- **Status:** Live at https://shalonely.com/totem/ (Cloudflare Worker `grammar-totem` on `shalonely.com/totem*`).
- **Last worked on:** 2026-12-10. Added Keyboard & Controller (Xbox / PlayStation) prompt switching and full Gamepad API support, moved the intercom banner dynamically below the 3D wall phone so it never obscures the phone when ringing, exported all verbatim dialogue/voiceover scripts to [SCRIPTS.md](SCRIPTS.md), and replaced the menu candle and placeholder favicon with the Deco Altar (Bone & Crimson) SVG mark.
- **Next steps:**
  1. Record/add voiceover tracks (using [SCRIPTS.md](SCRIPTS.md)) and background music.
  2. Play-test all four grammar rooms on desktop, controller, and mobile.
  3. Merge the `grammar-totem` PR into `main`.

## Play Online

Live at **https://shalonely.com/totem/** (served via its own Cloudflare Worker `grammar-totem` on `shalonely.com/totem` and `shalonely.com/totem/*`).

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
