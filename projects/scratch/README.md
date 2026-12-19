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
- **Last worked on:** 2026-12-19. Added the owner's notes: a fourth tab (Habits) holding the Kitchen
  Test, scratch bag, gear budget, electronic-gear rules, "Scratch vs. saving" and the movies and
  subscriptions middle ground; a sixth recipe (Nature Walk, group and solo); group recipes Call and
  Response Sing, Sing a Story, Speed Portraits and Serial Story with their twists; solo recipes Copy
  a Random Page, Story Drills and Solo Walk; a Scratch bag filter in the Pantry. Earlier (Dec 16):
  first deploy, Amplify section, dark band fix.
  Then five design fixes: page title, pill recipe picker, one-sentence hero with Read more, the Gear
  Rule box cut to one line (full text now in Habits), and no phone apps or recorders in solo recipes.
- **Next steps:**
  1. Check the new tab, recipes and pill-style recipe picker on a real phone.
  2. The solo dance recipe and dance Culinary School line still point to dance videos; decide whether
     that fits the Kitchen Test.
  3. Maybe a sketch of the horn shape for the Amplify intro.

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
