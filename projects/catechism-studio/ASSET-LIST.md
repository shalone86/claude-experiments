# Asset list: what already exists

**Rule (owner, 2026-12-18).** Read this list before making any character, outfit, prop, backdrop, place,
pose or motion. If it is here, reuse it. If you make something new, add it here in the same session,
with where it lives and how to call it. One line each is enough.

Last updated: 2026-12-18. The owner's standing rules are in `CLAUDE.md`.

## Bodies

| Body | Who uses it | How to ask for it |
|---|---|---|
| Classic | The four presenters, always. The studio forces it for the outfits `west_monk`, `east_monk`, `west_nun`, `east_nun`, whatever is asked. Do not change it. | Default of `setCharacter`. |
| Joined (soft shoulders) | Every new character. Chest, shoulder and arm are one surface that bends with the arm; shoulders sit lower and narrower, arms 7% shorter. | `joined: true` in `setCharacter`; default for a place's `character` and for `makeFigure` / a place's `figures`. |

Both come as `body: 'male' | 'female'` with `build` (0.93 slight, 1 medium, 1.09 broad), `skin` (hex) and `age` (0 to 1).

## Presenters (locked; monks and nuns only, no priests, no names)

| Key | Look | Voice (Qwen clone) | Backdrop |
|---|---|---|---|
| `west_monk` | Franciscan: brown habit, capuche hood, white cord, Franciscan Crown rosary, tonsure, short beard | monk_british | west |
| `east_monk` | Black riassa, klobuk with veil, long hair, full beard, broad build | monk_rasp_smoky | east |
| `west_nun` | Poor Clare: brown habit, white coif and wimple, black veil, cord | nun2_gentle_low | west |
| `east_nun` | Black habit, black veil (apostolnik), slight build | nun_british | east |

Defined in `PRESENTERS` in `scenes/director.js`. Chosen with `presenter:` in a scene or `?presenter=` on the address.

## Characters for cutaways

| Character | Made of | Where |
|---|---|---|
| John the Baptist | joined male, outfit `camel_tunic`, wig `biblical`, beard `full`, hair `#2a2018`, skin `#b98a5e`, age 0.4 | `places.jordan.character` in `scenes/demo-john-baptist.js` |
| Five listeners at the Jordan | joined, outfit `biblical_robe`: man in rust robe (crew hair, full beard); woman in slate blue with veil; old man in grey (long grey hair, full beard); older woman in olive with veil; young man in dark brown (short curly hair, short beard) | `places.jordan.figures` in `scenes/demo-john-baptist.js` |

## Outfits (studio file, `applyOutfitToRig`)

| Key | What it is | Notes |
|---|---|---|
| `none` | Bare clay mannequin | |
| `west_cassock`, `west_vestments`, `east_cassock`, `east_vestments` | Priest outfits | Exist in the studio, **not used**: presenters are never priests |
| `west_monk`, `east_monk`, `west_nun`, `east_nun` | The presenters' habits | Classic body only |
| `camel_tunic` | Rough camel-hair tunic, leather belt, short loose sleeves, bare forearms and feet | For John the Baptist |
| `biblical_robe` | Plain long robe with sleeves and a cloth sash | `tint` (robe colour), `sash` (sash colour), `veil: true` (head covering) through `makeFigure` or a place's `figures` |

Hair (`wig`): none, crew, afro, braids, cornrows, locs, puffs, shortcurly, sidepart, slickback, tousled, biblical, tonsure, longwaves, bob, ponytail, lowbun, pixie, halfup.
Beards (`beard`): none, short, full, mustache, goatee, chops.

## Backdrops (behind a presenter; `buildBackdrop` in `scenes/director.js`)

| Key | What is in it |
|---|---|
| `west` | Stone chapel wall and flagstone floor, tall lancet window with dim stained glass and a shaft of light, blind arch with a carved Madonna and Child (no faces, mostly shadow), two piers |
| `east` | Same wall and floor, icon screen suggested by gold edges (no painted figures), cross above, hanging red-glass lamps |

## Places (whole other settings to cut away to; `PLACES` in `scenes/director.js`)

| Key | What is in it |
|---|---|
| `jordan` | The river Jordan at dusk: bare ground, band of river with a moving sheen, far bank and dark hills, rocks, six clumps of swaying reeds, ember sky, low warm rim light and a soft fill. The owner likes it. |

## Props

| Prop | Where | Notes |
|---|---|---|
| Wooden table | `build()` in `scenes/lesson-05-creator.js` | Stands at the presenter's left hand |
| Mug | same | Tappable (`mug`) |
| Leaf sprig in a small glass | same | Tappable (`leaf`) |
| Pocket watch on its chain, hands that run | same | Tappable (`watch`) |
| Vigil lamp: brass stand, red glass, live flame | same | Tappable (`lamp`); brightens when fed |
| Gold marker rings | same | Pulse under each object while the scene waits for a tap |
| Franciscan Crown rosary | studio file, part of `west_monk` | Hangs from the cord |

Props are built inside one scene file today. To reuse one in another lesson, move its builder into a shared file first and note that here.

## Poses and motions

Poses built into the studio (pose buttons, locked): accusation, blessing, prayer, thinker, witness, neutral.

Poses added in `scenes/director.js` (`registerGestures`): open_hands, offer, offer_left, hand_out_low, present_side, present_left,
point_up, point_side, chest_point, arms_wide, orans, heart, hands_low, clasp_chest, count1, count2, count3, stop, shrug, preach,
baptize, weigh_r, weigh_l, beckon_a, beckon_b, book, bow, look_up, attend, cross_head, cross_chest, cross_left, cross_right
(West, open hand) and the same four with `_e` (East, three fingers joined).

Motions (`MOTIONS`; sequences of poses that run by themselves): explain, reason, count, weigh, beckon, cross_west, cross_east,
pray, wonder, preach, herald, listen.

Rule (owner, 2026-12-18): many different motions, **no micromovements**. A figure moves to a pose and holds it.
Only breathing, blinking and the presenter's slow head and weight shift run in between.

## Lighting, atmosphere, on-screen pieces

Lighting (`setLighting`): interrogation, caravaggio, tribunal, vigil, silhouette.
Atmosphere (`setAtmosphere`): dust, fog, ozone, incense, ash, clean.
Cutaway graphics (`cutaway.kind`): compare (two columns), chain (boxes joined by arrows), labels (labels on props).
Player pieces: captions, quotes with citation, headlines, tap-the-object checkpoint, review quiz, scratch-prompt card, seek bar.

## Scenes and pages

The pages are built files and are not kept in git: run `./build-all.sh` to make them.

| Scene file | Page(s) | Audio folder(s) |
|---|---|---|
| `scenes/lesson-05-creator.js` (draft, owner still to vet script and quiz) | `lesson-05-scene.html`, `lesson-05-west-monk.html`, `lesson-05-east-monk.html`, `lesson-05-west-nun.html`, `lesson-05-east-nun.html` | `scenes/audio/lesson-05-<presenter>/` |
| `scenes/demo-john-baptist.js` (technique demo, narration unreviewed) | `demo-john-baptist.html` | `scenes/audio/demo-john-baptist/` |
