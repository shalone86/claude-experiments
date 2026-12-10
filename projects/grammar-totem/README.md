# Grammar Totem

A single-file Three.js 3D psychological thriller word-sorting game across four grammar rooms, each with its own desk, wallpaper, and 7-call story.

## Status and next steps

- **Status:** Live at https://shalonely.com/totem/ (Cloudflare Worker `grammar-totem` on `shalonely.com/totem*`).
- **Last worked on:** 2026-12-10. Imported the single-file Three.js 3D word-sorting thriller from `totem-sorter-github.zip`, rebranded as Grammar Totem, added Cloudflare Workers static-asset deploy config (`web/wrangler.jsonc`, `web/deploy.sh`), and published to `shalonely.com/totem/`.
- **Next steps:**
  1. Play-test all four grammar rooms on desktop and mobile.
  2. Merge the `grammar-totem` PR into `main`.
  3. Add a custom PWA icon/manifest if desired.

## Play Online

Live at **https://shalonely.com/totem/** (served via its own Cloudflare Worker `grammar-totem` on `shalonely.com/totem` and `shalonely.com/totem/*`).

## Controls

- **Sort Left / Right:** `A` / `D`, `←` / `→`, or tap/click the Left & Right boxes
- **Upgrades Radial Wheel (Slow-Mo):** Hold `Space` or tap **Upgrades**
- **Answer Wall Phone:** Click/tap the ringing wall phone or press `P`
- **Drink Water / Eat Granola:** Tap the bottom pills or press `Q` / `E`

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
