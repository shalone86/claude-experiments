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
- **Last worked on:** 2026-12-31. On 12-25: Design pass: Pantry ideas fold and load 30 at a time (62 phone
  screens down to about 4), every tab and recipe has its own link and Back works, Why and Habits
  fold (Why leads with "What scratch quietly fixes"), category icons, a real desktop layout with the
  menu on top, darker terracotta for contrast, tab icon and link preview image. Same day: flipbooks,
  zoetrope, thaumatrope, two Why cards, seventh source. Every recipe has its own doodle
  (`ICON` per category, `DOODLE` by title slug; the owner is keeping these, not drawing their own). Earlier: courting card, DIY section, Habits.
  Also a PWA now: installs to the home screen and works offline.
  Then new Obstacles and Abilities rules, set by the owner: own 7 secret Abilities, the writer explains
  their Obstacle, a tied vote fails, debate one no-voter, Abilities are reusable, unbeaten Obstacles go back in the pile (out after 3 tries), keep beaten Obstacles as points, tie-breaker
  round. Shared Ability pile and race board are optional spices. Owner wants these rules kept short:
  put new ideas in the spices, not the main steps.
  2026-12-26: added the owner's Crowd Story recipe (Stories), with its own doodle and spices.
  2026-12-28: Why card "What if AI gets really good?" (`#why/ai`), a closeness line, and two questions
  (is this site canned, what about artists) in Habits, and a Magnifica humanitas quote (section 100, checked against vatican.va). Says openly that AI helped make the site.
  2026-12-30: Sousa card gained the 1906 to 1909 copyright fight, checked against the hearing transcript,
  the 1908 ruling and the 1909 act; the "infernal machines" quote is now credited to the hearing.
  2026-12-31: added "Having to be good" to What scratch quietly fixes, and reworded "Too tired
  for any of it?" in Habits to say it's tiring at first and gets easier. Added a Stress line with three
  linked studies (one randomized trial, two small ones; keep the claims modest).
- **Next steps:**
  1. Build the DIY instruments and the zoetrope for real and fix any instructions that don't work.
  2. Check it on a real phone and a real computer.
  3. Owner is still deciding how much electronic gear belongs in the Cafe.

## What gets added (owner's rule)

The owner brings notes to chat; push back, whittle them down, and check whether the site already says it.
Add something only if it's new, helps people build a scratch habit, and doesn't balloon the site.

- **New original recipes and spices:** yes. Keep a recipe's main steps short; extras go in the spices.
- **Thoughts and ideas:** not always. At most one line in an existing card, ideally replacing a weaker one.
- Nothing goes on the site until the owner says to add it.

## How it's built

The page is one static file, `public/scratch/index.html` (HTML, CSS and JS inline; fonts from
Google Fonts), plus icons, the link preview `og.png`, and
`manifest.webmanifest` and `sw.js`, which make it installable and usable offline (the page is fetched
fresh whenever there's a connection, so updates need no version bump). Links use the part
after `#`, such as `#music/group-jam`, `#solo/art/corner-flipbook`, `#pantry/inst/wind`,
`#habits/save` and `#why/courting`; recipe links come from titles, so renaming a recipe changes its link. Content lives in data arrays near the top of the script, such as `RECIPES`,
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
