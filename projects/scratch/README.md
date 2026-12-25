# Scratch Entertainment

A one-page "Living-Room Cafe Cookbook" planner: ideas for live, homemade music, doodling, stories,
games and dance with whoever is in the room, instead of "canned" entertainment. A **Get an idea**
guide asks who is here and what you feel like, then builds one plan (group or solo recipe, a Spice
twist and a DIY build). The **Pantry** searches every prompt, catechism and seasonal idea, DIY
instrument, amplifier, art supply and scratch-bag item. **Habits** holds the house rules. **Why**
holds the thesis and the sources.

Live at **https://shalonely.com/scratch/**

## Status and next steps

- **Status:** Live on its own Cloudflare Worker `scratch` at `shalonely.com/scratch*`.
- **Last worked on:** 2026-12-25. Added animation: Pass-Along Flipbook (group, with twists), Corner
  Flipbook (solo), and zoetrope (with sketch) and thaumatrope builds. Two Why cards, "What scratch
  quietly fixes" and "When the canning factory automates"; a video games answer on Habits; the 1930s
  musicians' union "canned music" campaign as a seventh source. Dec 21: courting card. Dec 19: DIY
  section with sketches, Habits tab, new recipes, design fixes.
- **Next steps:**
  1. Build the new instruments for real and fix any instructions that don't work as written
     (none have been test-built; the straw pan flute lengths are calculated, not measured).
  2. Check the pantry family chips and new recipes on a real phone.
  3. Owner is still deciding how much electronic gear belongs in the Cafe; the rules currently
     allow it but put homemade first for little kids.

## How it's built

Everything is one static file, `public/scratch/index.html` (HTML, CSS and JS inline; fonts from
Google Fonts). Content lives in data arrays near the top of the script, such as `RECIPES`,
`MORE_GROUP`, `SOLO_RECIPES`, `DIY_INSTRUMENTS`, `SPICE_PROMPTS`, `AMP_GEAR`, `BAG`, `SAVING` and
`HOUSE_RULES`. Edit those to
add ideas.

## Publish to Cloudflare

```sh
cd projects/scratch
npx wrangler deploy
```

`wrangler.toml` serves `public/` as static assets on the route `shalonely.com/scratch*`
(`/scratch` redirects to `/scratch/`). Wrangler needs `CLOUDFLARE_API_TOKEN` set, or `wrangler login`.
