# Scratch Entertainment

A one-page "Living-Room Cafe Cookbook" planner: ideas for live, homemade music, doodling, stories,
games and dance with whoever is in the room, instead of "canned" entertainment. A **Get an idea**
guide asks who is here and what you feel like, then builds one plan (group or solo recipe, a Spice
twist and a DIY build). The **Pantry** searches every prompt, catechism and seasonal idea, DIY
instrument, amplifier and art supply. **Why** holds the thesis, the house rules and the sources.

Live at **https://shalonely.com/scratch/**

## Status and next steps

- **Status:** Live on its own Cloudflare Worker `scratch` at `shalonely.com/scratch*`.
- **Last worked on:** 2026-12-16. First deploy (from the Claude Duet zip), then added the Kitchen
  Test house rules, an "Electronic gear in the Cafe" card, an Amplify section in the Pantry
  (zero-power DIY, passive gear to buy, wired speaker and house mixer), and pocket synths in the
  Group Jam ingredients.
- **Next steps:**
  1. Check the new sections on a phone.
  2. Maybe a sketch of the horn shape (narrow throat flaring to the opening) for the Amplify intro.
  3. The Solo Jam still suggests a phone metronome app; decide whether that's fine for Culinary
     School practice under the Kitchen Test.

## How it's built

Everything is one static file, `public/scratch/index.html` (HTML, CSS and JS inline; fonts from
Google Fonts). Content lives in data arrays near the top of the script, such as `RECIPES`,
`DIY_INSTRUMENTS`, `SPICE_PROMPTS`, `AMP_GEAR`, `HOUSE_RULES` and `ELECTRIC_RULES`. Edit those to
add ideas.

## Publish to Cloudflare

```sh
cd projects/scratch
npx wrangler deploy
```

`wrangler.toml` serves `public/` as static assets on the route `shalonely.com/scratch*`
(`/scratch` redirects to `/scratch/`). Wrangler needs `CLOUDFLARE_API_TOKEN` set, or `wrangler login`.
