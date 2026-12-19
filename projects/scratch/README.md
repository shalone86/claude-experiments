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
- **Last worked on:** 2026-12-19. Bigger DIY section: 24 instruments sorted by family (drums and
  shakers, melodic, winds, reeds and buzzers, strings) with an "OK to wreck" tag, 14 art supplies,
  and a new Game supplies filter with 9 builds. New house rule: little kids get homemade
  instruments first. Inline SVG sketches (the `SKETCH` map) for the pan flute, straw oboe,
  craft-stick harmonica, bucket bass, diddley bow, pocket book and the Amplify horn shape. Earlier the same day: Habits tab, Nature Walk, four new group recipes, three
  solo recipes, Scratch bag filter, and five design fixes (title, pill recipe picker, short hero,
  one-line house-rules box, no phones or videos in recipes). Dec 16: first deploy, Amplify, dark
  band fix.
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
