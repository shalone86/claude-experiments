# Catechism Mannequin Studio — Engineering Handoff

> **Before making anything new, read `ASSET-LIST.md`.** It lists every body, presenter, character, outfit, backdrop,
> place, prop, pose and motion that already exists. Reuse what is there, and add whatever you make (owner's rule, 2026-12-18).

## 1. Project Goal & Production Pipeline
A self-contained Three.js procedural humanoid & staging studio built for **Fern / Brew / Spectacles-style posed mannequin videos** covering Catholic Catechism episodes (from Adam & Eve to the Apostles to modern day). Characters hold expressive sculptural poses while camera blocking (dolly, orbit, low pan), dramatic chiaroscuro lighting, and atmospheric FX do the cinematic heavy lifting.

- **Deliverable file:** `humanoid_methods_workshop.html` (single-file HTML/CSS/JS, 3,454 lines, zero build step).
- **Dependencies:** Three.js `r128` (`cdnjs.cloudflare.com`) + Tailwind CSS `3.4.17` CDN.
- **UI Constraint:** Mobile-first unobstructed viewport (`pl-14` top bar clearance on mobile, collapsible bottom control deck).

---

## 2. Locked & Approved Features (Do Not Regress)
_Line numbers for everything named here are in the map in section 4._
1. **Base Mannequin (`buildVertexSculptHumanoid`):**
   - **Method 2 (Vertex Sculpting)** exclusively, Male & Female rigs.
   - **Soft sculpted head** with gentle solid eye sockets and **NO eyeballs** (user rejected eyeballs as creepy and rejected sharper Loomis proportions).
   - **Face refinement (2026-12-17):** the sphere is now 112×84 (was 48×36) so features stay smooth. Only the face, jaw and ears changed; the cranium keeps its old shape so the scalp shells and wigs still fit.
     - The lower face is pulled forward onto a soft curved front plane, so the mouth barrel and chin no longer recede into a muzzle. The chin sits about 6 mm behind the lips.
     - Sculpted features: brow ridge with a nasion dip; almond eye sockets with a closed-lid mound (still no eyeballs); straight nose bridge, rounded tip, nostril wings, and a filled nose-to-lip angle; cheekbones (higher on women); philtrum and cupid's bow; lip line and corners; a fuller lower lip on women; a squarer jaw angle on men.
     - The lower-head taper now eases in from the equator (`t²(2−t)`), which removed a shading crease around the head.
     - Ears are separate sculpted shells (`buildSculptedEar`): helix rim, concha hollow and lobe. They replace the old side bulges.
     - `smoothSeamNormals` removes the UV-seam crease.
     - `rig.headSurface` (`buildHeadSurfaceLookup`) is a direction → radius table. `applyFacialHairToRig` uses it to keep beard cards on the skin whatever the face shape. Card roots may sit up to 3 mm under the skin, and the rest stays at least 2.5 mm outside.
     - Profile check: in `faceView`, sample the centre-line z per y (the x≈0 vertices) rather than judging from screenshots.
   - **5 articulated fingers** per hand and tagged bare body parts (`torso`, `pelvis`, `arms`, `legs`, `feet`, `neck`) toggled via `setBareVisibility`.
2. **100% Hair-Card System (`applyWigToRig` & `applyFacialHairToRig`):**
   - **Hair Cards ONLY** (`buildHairCardRibbon`: 3-vertex arched cross-section, root-to-tip vertex AO, 155-strand procedural alpha-cutout `CanvasTexture`).
   - **Two exceptions since 2026-12-18 (pending user sign-off):** braids/cornrows/locs are rope tubes and afro/puffs/short curls use a displaced coil shell, because twisted or curled flat cards kept reading as flat cards. See section 3b.
   - **Hairline-clipped scalp shell** (`buildClippedScalpShell`) keeps scalp strictly above/behind the forehead so hair never bleeds into eye sockets.
   - **18 Hairstyles** (`crew`, `afro`, `braids`, `cornrows`, `locs`, `puffs`, `shortcurly`, `sidepart`, `slickback`, `tousled`, `biblical`, `tonsure`, `longwaves`, `bob`, `ponytail`, `lowbun`, `pixie`, `halfup`) + `none` (Bald), 6 color swatches, and **5 Hair-Card Facial Hair styles** (`short`, `full`, `mustache`, `goatee`, `chops`).
   - **Back-of-head convention:** `-Z` (back) is `theta ≈ 1.5 * Math.PI` (`sin < 0`); `+Z` (face) is `theta ≈ 0.5 * Math.PI` (`sin > 0`).
3. **Lighting & Atmosphere FX (`applyAtmosphere` & `applyAtmosFX`):**
   - **5 Interrogation / Chiaroscuro Lighting Presets** (user's favorite look): `interrogation` (Overhead Lamp), `caravaggio`, `tribunal` (Cold Tribunal), `vigil` (Candle Vigil with flicker), `silhouette` (Rim Silhouette).
   - Shadow map tuned (`2048×2048`, `bias: -0.0004`, `normalBias: 0.045`) to eliminate moiré shadow acne on robes.
   - **6 Mix-and-Match Atmos FX Modes:** `dust`, `fog` (drifting floor billows + dense fog), `ozone` (blue volumetric spotlight beam + ionized motes), `incense` (curling rising smoke plumes + warm beam), `ash` (falling ash + rising embers), `clean`.
4. **Fitted Outfits Working Cleanly (`applyOutfitToRig`):**
   - Single-piece continuous neck-to-ankle robes (`buildContinuousRobe`) and seamless rounded-shoulder sleeves (`buildSeamlessSleeve`).
   - **Epigonation / palitsa (`east_vestments`):** it was a plain tilted box. It is now `buildEpigonation`: a stiff bevelled lozenge with its own texture (`getEpigonationTexture`: crimson and gold border, upright cross), gold edges, three gold tassels on the lower corners, and a crimson ribbon rising under the epitrachelion.
     - It sits on the right thigh, on the robe surface: `robeSurfacePoint` / `robeProfileAt`, share the profile of `buildContinuousRobe`.
     - It is yawed to the robe normal and pitched to follow the robe's flare, so the lower tassel stays outside the cloth.
     - It is attached to `rig.chest`, so it does not swing with the leg in poses.
   - Working outfits: `none` (Bare Clay), `west_cassock`, `east_cassock`, `west_monk` (Franciscan with smooth draped capuche hood `buildDrapedCapucheHood`), `east_monk` (Riasa + Klobuk), `west_nun` (Poor Clare with white coif, wimple, black veil), `east_nun` (Byzantine Apostolnik).
   - Fitted garments use the torso-only pose-invariant clearance pass in `resolveRigClothCollisions`, which strictly ignores sleeves (`userData.isSleeve = true`) and bare arms.
   - `west_vestments` (Gothic Chasuble) and `east_vestments` (Phelonion + Epitrachelion) now drape over raised/bent arms through bone skinning (see §3).
5. **Poses & Camera Blocking:**
   - 6 Poses (`accusation`, `blessing`, `prayer`, `thinker`, `witness`, `neutral`) in `applyPoseToRig`.
   - 4 Camera modes (`dolly` Fern Dolly, `orbit` Brew Orbit, `lowpan` Spectacles Pan, `free` Orbit/Pan/Zoom).

---

## 3. Overlay Vestment Arm-Collision — SOLVED (Bone Skinning, 2026-12-17)
The poncho-style vestments no longer clip with the arms. Both are now `THREE.SkinnedMesh` (Option A), with a small per-pose correction for the forearms.

- **`makeSkinnedOverlayVestment(mesh, rig, opts)`** wraps a garment built in `rig.chest` space:
  1. **Bind-time shoulder clearance:** pushes the cloth radially *outward* from the body's vertical axis until it clears the rest-pose sleeve (shoulder dome + upper arm + forearm), then smooths the push across neighbours (seam vertices welded). Outward-only means rows never fold. This is what fixed the phelonion's narrow top passing *through* the shoulder joint.
  2. **Skin weights:** chest bone for the torso/orphrey panels; a **wing bone** per arm for cloth out over the arm (`wingStartX`/`wingFullX`, as fractions of shoulder width), fading back to the chest below the elbow (`hangStart`/`hangEnd`, in upper-arm lengths) so long hems hang instead of swinging like a board.
  3. **Skeleton:** 3 `THREE.Bone`s, all children of `rig.chest` (bind space = rest chest space). They are tagged `isOutfit`, so `clearTagged` removes them on outfit change.
- **`updateVestmentWingBones(rig)`** aims each wing bone along shoulder → elbow (swing only, no twist). It is called at the top of `resolveRigClothCollisions`.
- **`applySkinnedArmCorrective(rig, mesh, torsoFloor)`** runs per pose from `resolveRigClothCollisions`. Bones alone can't stop a *bent forearm* sweeping through the front panel, because the elbow is under the cloth and the hand is outside it. The corrective:
  - CPU-skins the cloth and pushes any vertex inside the forearm/hand capsules (and, for the phelonion, the outer 70% of the upper arm) onto the capsule surface.
  - For forearms, it pushes toward the body axis plus `liftBias` × up. So the panel tucks *behind* a forearm on the chasuble (low `liftBias`) and the front-arch hem rides *over* it on the phelonion (high `liftBias`). The upper arm always pushes outward and up.
  - It relaxes the offset over neighbours for 24 iterations (a soft tent, not spikes) and never lets cloth go inside the torso/robe envelope. The result is written back to bind space, so GPU skinning shows it.
- The old `drapeOverArms` wing-lift / capsule-push pass has been **removed** from `resolveRigClothCollisions`. The torso clearance pass is unchanged.
- **Cost:** about 6–8 ms per pose change. Nothing runs per frame.

**Verified (Man + Woman × 6 poses, both vestments):** in every case no cloth vertex sits inside an arm, forearm or hand capsule (original: 199 phelonion / 57 chasuble). Strict "arm axis crosses a cloth triangle" count: phelonion 48 → 5, chasuble 16 → 8. The rest are where the forearm leaves under the hem edge, with the alb's flared cuff showing. I checked them visually from several angles and they don't read as clipping. All 9 outfits × 6 poses × 2 bodies load with no console errors.

**Known leftovers / tuning knobs:**
- A small dark self-shadow patch can show under a strongly raised phelonion wing (Teaching/Point pose).
- In poses where the forearms cross the chasuble's front panel (Contemplating, Prayer), the panel tucks behind the forearm with a visible fold. That is physically plausible, but the folds are geometric, not simulated.
- Per-garment options live where each garment is attached in `applyOutfitToRig`: `armRadius`, `wingStartX`, `wingFullX`, `hangStart`, `hangEnd`, `corrective: { upperR, forearmR, handR, handLen, liftBias, iterations }`. Set `upperR: 0` when the wing already covers the upper arm (chasuble). Starting the upper-arm capsule at the shoulder joint tears the collar.

**Adding a poncho / cloak / mantle:** build it in `rig.chest` space as a (u, v) grid like `buildGothicChasuble`. Wrap it with `makeSkinnedOverlayVestment` and attach it to `rig.chest` on cloth layer 3 with anti-clip on.

---

## 3b. Round 3 changes (2026-12-18)
**Hair (all 18 wigs + 5 beards) — still hair cards + clipped scalp shell, but no longer flat slabs:**
- `makeHairMaterial`: MeshStandardMaterial with Kajiya-Kay strand highlights (needs an `aTangent` attribute on every hair geometry), alpha-to-coverage, and an alpha-tested depth material so shadows are strand-shaped.
- `drawStrandAtlas`: 512×1024 strand atlas with a dense root body and clumped, ragged tips.
- `emitCard` splits each wide card into 1–5 narrow strips with their own fan, depth, wave, length and tint, plus occasional flyaways. `mergeHairCards` then merges everything per material (one draw call each).
- Braids, cornrows and locs are real tubes (`buildHairRope`): plaited bumps for braids/cornrows, knobbly matted ropes for locs. Triggered inside `emitCard` by `ROPE_STYLES` when twist > 1.5.
- Afro, puffs and short curls are coil volumes (see 3c for the current single-shell version): `coilifyShell` displaces the shell into lumps and `getCoilTextures` supplies a ringlet map, with spring-textured fringe cards from `emitHelicalCurl`.
- Hairline and nape: fine wisps cross the shell edge at the forehead/temples, and short hairs taper past the lower edge at the back (`shell.userData.hairlinePoint`). Skipped for cornrows and the coily styles.
- `buildClippedScalpShell` slides edge vertices onto the hairline instead of leaving a stair-stepped cut.
- Side-Part's rear rows follow the crown; its sides root under the top layer. Use that pattern if another short style shows a ledge.

**Hand cross:** `buildHandCross` (gilded budded cross). East vestments attach it to the right wrist; it shows only in `HAND_CROSS_POSES` (blessing, witness) with the fingers closed round the handle. A hanging arm would point it straight out, so other poses hide it.

**Sleeves / vestment fixes:**
- `addSleeves(..., { fitted: true })` gives the West alb a narrow cuff, end cap and hem band. The "hands clip through" report was the hollow open sleeve end showing as a ring.
- Wing bones take `forwardDrape` (East phelonion 0.5): when the arm points forward the wing follows it less, so the Teaching pose no longer hoists the phelonion above the hand.

**Atmosphere:** shader point particles (`makeParticleField`; dust, ash, ozone swirl, embers) lit by the key-light cone and faded near the camera; noise-texture fog billows and incense wisps; a fresnel light-shaft cone that follows the key light.

**Camera:** each move runs on its own clock (`state.camClock`, reset by `startCameraMove`) with a 3 s ease-in and wrapped angles. Before, moves read global time, so starting one late made the camera whip round several times.

**Not done / known limits:** West chasuble in Contemplating still shows the forearm emerging from under the wing (reads fine, not a true drape). Long styles are dark on the side away from the key light under the chiaroscuro presets.

---

## 3c. Round 4 changes (2026-12-18, later)
- **Cross grip:** `HAND_CROSS_GRIP` sets the right hand's knuckle/middle/tip joints directly (`poseFingers(arm, curls, grip)`), closing a full fist. The handle is slimmer (radius 5.6 mm) and crosses the fist on a slight diagonal so it passes through every finger's loop. The finger loop only has room for a rod of about 5 mm radius; a thicker handle will poke through the fingers.
- **Afro / short curls:** no separate outer shell any more. The one scalp shell is swollen by `coilifyShell(mesh, mat, center, amp, inflate, hairlineY)`; the swelling eases in from zero at the hairline, so the mass sits on the head. Ringlet fuzz is rooted on that surface (`coilRoots`).
- **Vestment gather:** `applySkinnedArmCorrective` now starts with a gather step (`corrective.gather`: chasuble 0.76, phelonion 0.4). When an elbow bends, cloth hanging past that elbow is drawn up to it with soft folds, so the forearm leaves under the side hem instead of through the cloth. The amount follows elbow flex (0.45–1.35 rad). The old capsule push still runs afterwards for what is left.
- **Incense:** two brass floor thuribles (`SMOKE_SOURCES`) each emit a shader-driven plume: a thin snaking thread that breaks up, spreads and brightens in the key light. Replaces the old streak sprites (`wispTex` removed).
- **Ash & Embers:** ash is ragged flakes that tumble edge-on and drift on a shared draught; embers have fast sparks and slow ones, a white-hot core cooling to red, and lean with a gust. A flickering low orange `emberGlow` light and faint floor smoke (`fogBillowGain`) sell the unseen fire.
- **Known limits:** the gathered chasuble narrows the front panel on the bent-arm side; upper incense smoke is still slightly puffy up close.

---

## 3d. Round 5 changes (2026-12-18, evening)

User feedback: head hair is great; cross and vestments better; **keep the floor thuribles** (this page is only a test bed for getting the character models right before building variations and full scenes).

- **Facial hair rebuilt** (`applyFacialHairToRig`). The old beards were a few dozen wide cards and read as shapes. Now:
  - `facePoint(phi, y, lift)` finds a point on the sculpted face by azimuth and height (uses `rig.headSurface`).
  - `regions(pt, phi)` gives soft 0..1 masks for moustache, lips (excluded), chin, soul patch, jaw/cheek and sideburn. `STYLE[beardKey]` combines them into a density `m` and a strand length.
  - An opaque dark under-layer patch covers the skin where `m > 0.62`.
  - Strands: a jittered grid over the face emits one narrow card (5–8.5 mm wide) per cell with probability `0.25 + m`; each grows down and outward, bends with gravity, is pushed back outside the skin, and gets its own length and shade. Toward the outline strands get shorter and finer so the edge feathers out. Moustache hairs comb away from the centre line. Full beard length grows toward the chin.
  - Cost: about 22k triangles for Full/Short, 7k Goatee, 1k Moustache. A character refresh with a full beard takes up to ~200 ms (was ~70 ms) because of the surface lookups; it only runs when the character changes.
- **Incense smoke reshaped** to a cone: half-width `w = 0.006 + 0.42 * u^1.75` (u = height / 2.7 m). Each puff holds a fixed place across the plume and curls slowly round a shared snaking centre line; puff size scales with `w`; opacity thins as the plume widens and fades out between 50% and 97% of the height. `SMOKE_PER_PLUME` is 560.
- Not re-checked by eye this round: beards on the woman body, and beards under hoods.

## 3e. Round 6 changes (2026-12-18, night)

- **Nun veils rebuilt.** The old sphere caps and cone drapes are gone. `buildHeadCloth(surf, mat, o)` builds a fitted cloth on the sculpted head (`rig.headSurface`): closed crown, then a round arch opening that frames the face, then lower rings whose radius comes from `o.lower(a, y, Rh)`.
  - `buildCoif` hugs the head and stops above the brows (West: white; East: black, as the apostolnik).
  - `buildVeil` lies over the crown, falls straight past the ears, breaks over the shoulders and hangs down the back with soft folds; hem is longest at centre back.
  - Tunables per outfit: `theta0` (how far forward the front edge sits; smaller = further back), `aSide` (how far round the sides), `bottomY` (length), `pad`.
  - The veil is rigid with the head (as before) and has no arm collision, so raised arms can touch it.
- **Head surface lookup** (`buildHeadSurfaceLookup`): added `radiusSmooth` (bilinear) for cloth, and two outlier filters. The raw table had a band of wrong values at ear level on the sides (cause not found), which showed as a box on the veil. Beards still use `radiusAt`.
- **Woman's face** made more delicate (all in the `F ? … : …` values of the head sculpt): lighter brow and glabella, shallower eye hollows, shorter narrower nose with smaller wings, higher fuller cheekbones, fuller lips on a narrower mouth, narrower tapered jaw and smaller chin. The cranium is unchanged, so every wig still fits.
- **East cassock pectoral cross:** the chain was a half-torus that cut into the chest. It is now a tube laid on the robe surface (`robeSurfacePoint`) from the sides of the neck to the cross, and the cross sits 7.5 mm off the cloth.
- Sweep: 108 outfit × pose × body combinations and all wigs on both bodies, 0 errors.

## 3f. Round 7 changes (2026-12-18, late night)

- **Veils react to the body** (`drapeVeils(rig)`, called at the top of `resolveRigClothCollisions`, so it runs on every pose change). Each veil keeps its built shape in `userData.veilBase` and is re-draped from it:
  1. below the jaw the cloth follows the chest instead of the head (weight `sm(0.035, -0.070, y)` in head space), so it stays on the shoulders when the head turns or bows;
  2. three capsules per arm (upper arm, forearm, hand) push the cloth out with a soft margin (`CLEAR` 10 mm, `SOFT` 35 mm), so it tents over a raised arm. An arm can lift or push the cloth aside but never drags it down.
  Only meshes flagged `userData.isVeil` are affected: the two nun veils and, since round 8, the East monk's klobuk veil (`buildKlobukVeil(mat, hat, shoulderR, bottomY)`: covers the top of the hat, wraps its back and sides, then falls and breaks over the shoulders like the nun veils).
- **Necks shortened by 4.8 cm** on both bodies: the neck joint moved from chest y 0.26 to 0.212 (`createSkeletonRig`). Head, neck mesh and every neck-attached collar come down together, so collars simply show less height above the robe. Veil shoulder-break heights and lengths were re-fitted to match.
- Sweep: 108 outfit × pose × body combinations, 0 errors, no invalid veil vertices.

## 3g. Round 9: first lesson scene (2026-12-18)

The studio can now play scripted scenes. Nothing changes unless the page is opened with `?scene=<name>`.

- **Scene API** (end of `humanoid_methods_workshop.html`, section 10): `window.CatechismStudio` exposes `setCharacter`, `blendPose(from, to, k)`, `setLighting`, `setAtmosphere`, `setCamera`, `onFrame` callbacks, plus `THREE`, `scene`, `camera`, `rig`. With `?scene=<name>` the page adds `body.scene-mode` (studio chrome hidden) and loads `scenes/director.js` then `scenes/<name>.js`.
- **`scenes/director.js`**: reusable player. A scene is a list of beats, each with a narration clip, caption or quote, pose, and camera. It handles the start card, captions, pose tweens, a little head motion while speaking, tap-the-prop checkpoints (raycast against named props), pause, progress bar and an end card. If a clip cannot play, the beat runs silently for its `dur`.
- **`scenes/lesson-05-creator.js`**: Lesson 5 (picked at random), scene "The Artist and the Lamp". West priest in cassock at a table with a mug, a leaf sprig, a pocket watch and a vigil lamp. One checkpoint: tap the object that shows how creation stays in being (the lamp; the watch gets its own explanation). Ends on the lesson's Burst & Focus scratch prompt. Open `lesson-05-scene.html`: a single self-contained page (studio + player + scene + clips inlined) built by `python3 scenes/build-standalone.py lesson-05-creator lesson-05 lesson-05-scene.html`. Re-run that after changing the studio, the player, the scene or the audio.
- **Quotes** (verified word-for-word on 2026-12-18): CCC 295 and CCC 301 from vatican.va (`__P19.HTM`); Christ – Our Pascha 106 and 107 from the owner's PDF. The script itself is a DRAFT and has not had the owner's review.
- **Audio**: `scenes/audio/lesson-05/`, ten clips, each as Opus 28 kbps mono (`.ogg`) and AAC (`.m4a`) fallback, recorded with the Mac's built-in "Daniel" voice as a placeholder. Regenerate with `say -v Daniel -r 168 -o x.aiff "text"` then `ffmpeg -i x.aiff -ac 1 -c:a libopus -b:a 28k x.ogg`.
- **Motion pass (same day, after owner feedback "more motion graphics in the words, more camera movement"):**
  - Text: captions and quotes reveal word by word on the narration clock (`quote.at` = second the quotation starts; `quote.emphasis` words turn gold); an opening quote mark, a gold rule and the citation animate in; optional `headline` sweeps a large title in beside the figure. The boxed caption became a bottom gradient.
  - Camera: every beat travels slowly (`move`, default a push-in and arc) with a slight hand-held drift; `cut: true` jumps instead of gliding; the camera sways around the table while waiting for a tap.
  - A beat can set `lighting` / `atmosphere`; Lesson 5 switches to Candle Vigil when the lamp is chosen. The owner prefers Caravaggio and Candle Vigil for scenes (they flatter the models).
- **Better voice: not done.** Cloudflare Workers AI has `@cf/deepgram/aura-2-en`, but the `CLOUDFLARE_API_TOKEN` in the shell lacks Workers AI permission and the wrangler login has expired. Parked by the owner.
- Nothing was deployed to Cloudflare.

## 3h. Round 10: model upgrades (2026-12-18)

Constraints kept: Method 2 sculpt, one soft head with no eyeballs, 5 fingers, back of head −Z. All existing buttons unchanged; one new row (Skin, Age) was added.

- **Face movement:** the head geometry now carries four small relative morph targets (`rig.face.morphTargetInfluences`): 0 jaw (lips part, chin drops), 1 brow lift, 2 lid press (blink), 3 age. A tiny dark ellipsoid sits just under the closed lips and only shows where the jaw morph parts them. The head uses its own clone of the clay material (`rig.skinMats` lists both) because r128 needs `morphTargets`/`morphNormals` on the material; four targets is the r128 limit with morph normals on.
- **Skin and age:** `state.skin` ('' = body default, or a hex) and `state.age` (0..1), applied by `applySkinAndAge`. Studio row "Skin / Age"; scenes pass them in `character`.
- **Sleeves:** `buildBendySleeve` is one shoulder-to-cuff tube per arm, hung on the shoulder; `updateBendySleeves` (called from `resolveRigClothCollisions`) rotates each ring part-way round the elbow, so the elbow is a smooth bend instead of two tubes and a ball. The shoulder cap is lower and narrower. Cuffs, caps and bands still ride the forearm joint. `buildSeamlessSleeve` is no longer used.
- **Hands:** wrist, thumb-base, heel and back-of-hand pads plus a knuckle at each finger root.
- **Scene player:** the presenter's jaw moves with the caption word timings, the brow lifts on emphasis words, lids blink, and the head turns toward `look` ('camera' by default, a prop name, a point, or `false`). Veils are re-draped when the head turns. Scene API additions: `setFace`, `lookAngles`, `refreshCloth`, `hasVeil`.
- **Presenters:** owner decided monks and nuns only, no priests, no names or introductions. Lesson 5 now uses the Franciscan monk. The priest outfits remain in the studio.
- The gaps listed at the time (build, bare arms, beards) were closed in round 11 below.
- **Checks:** 108 body × outfit × pose combinations with mixed skin and age: 0 errors, 0 invalid vertices, cloth refresh about 1.7 ms. Lesson 5 scene played to the end with a clean console.
- **Next (agreed):** sparse scenery behind the presenter.

## 3i. Round 11: model fixes (2026-12-18)

- **Beards follow the jaw:** `applyFacialHairToRig` gives every beard mesh a morph target built from `rig.jawMove` (the same function the face's jaw morph uses); `setFace({ jaw })` drives `rig.beardMeshes` too.
- **Mouth follows the voice:** `python3 scenes/build-envelopes.py lesson-05` measures each clip's loudness 30 times a second into `scenes/audio/lesson-05/envelope.js`; the player drives the jaw from it at the clip's playback time, and falls back to word timing when there is no envelope or no audio. `build-standalone.py` inlines the envelope. Re-run both after re-recording.
- **Bare arms:** one continuous bending arm per side (`arm.bareArm`, same deformer as the sleeves) with a soft muscle swell, replacing the ball-and-cylinder joints.
- **Shoulders:** sleeve caps lean in toward the neck (`lean` option of `buildBendySleeve`), so the shoulder slopes.
- **Build:** `state.build` (0.93 slight, 1 medium, 1.09 broad; studio buttons in the Skin/Age row). It widens the skeleton's shoulders and hips, the bare body, the arms, and every outfit through `wS`. Rigs are cached per body and build. It changes width only; robe depth is unchanged.
- **Checks:** 108 combinations with mixed build, beard, skin and age and the jaw fully open: 0 errors, 0 invalid vertices. Lesson 5 played with the jaw following the audio.
- **Wide sleeves (round 12):** monastic sleeves now drape. `updateBendySleeve` finds world-down in the sleeve's frame; each ring rests on top of the arm and hangs below it, more toward the cuff, and the cuff's lower edge trails. The bare arm stays visible inside wide sleeves (`arm.showBareArm`). With the arm hanging straight down the sleeve is still a symmetric bell. Checked on both monks and both nuns; 108 combinations, 0 errors.

## 3j. Scenery: backdrops (2026-12-18)

- `scenes/director.js` has `buildBackdrop(kind, stage)`; a scene sets `backdrop: 'west'` or `'east'` (omit for the plain dark studio). Adding `&backdrop=east|west|none` to the address previews any scene against another backdrop.
- **West:** dark coursed-stone wall, flagstone floor, one tall lancet window with leaded glass and a faint light shaft, a blind arch, two piers.
- **East:** plain wall, a dark wood icon screen suggested by gold arch frames (no painted figures), closed royal doors, a three-bar cross, three flickering red hanging lamps.
- Kept deliberately dark so Caravaggio and Candle Vigil lighting still read; all textures are drawn in code (no image files). Lesson 5 uses `west`.
- Not done: the backdrops do not react to a beat's lighting change, and there is no side or front scenery, so only shots facing the back wall are dressed.

## 3k. Darker mood, visible checkpoints, review quiz, slimmer sleeves (2026-12-18)

- **Mood:** scenes run at exposure 0.74 (scene option `exposure`) with a vignette; backdrop lamps dimmed.
- **Checkpoints are shown on screen:** while a scene waits, each choice has a pulsing gold ring and a name label (real buttons, keyboard reachable) and a "Your turn" panel with the question. Checkpoint fields: `question`, `options: { name: 'Label' }`, `review`.
- **Review quiz:** before the last card, every checkpoint returns as a multiple-choice question with its `review` explanation, then a score. The scratch prompt (last card) shows only after the review. `review: false` on a checkpoint leaves it out.
- **Monastic sleeves** are narrower (cuff radius about 5 cm instead of 8) and drape less.
- Owner's rule: every interactive element must be understandable from the video itself.

## 3l. Presenter presets and automatic quiz score (2026-12-18)

- `scenes/director.js` has `PRESENTERS` (west_monk, east_monk, west_nun, east_nun), each with its look and matching backdrop. A scene sets `presenter: '<name>'`; `?presenter=<name>` or a fourth argument to `build-standalone.py` overrides it.
- Built for review: `lesson-05-west-monk.html`, `lesson-05-east-monk.html`, `lesson-05-west-nun.html`, `lesson-05-east-nun.html` (same script and placeholder male voice in all four).
- Review quiz: no "next" or "see result" clicks. The next question follows 3.2 s after an answer; after the last answer the score appears by itself with one button, "Go to the prompt".

## 3m. Veil jitter, West statue and stained glass, presenter movement (2026-12-18)

- **Veil jitter fixed:** the player used to re-drape veils only when the head had turned past a threshold, and pose blends draped them before the gaze moved the head. It now calls the new `studio.refreshVeils()` every frame after head and spine are final. Measured on a hem vertex: under 0.4 mm of frame-to-frame jerk.
- **West backdrop:** the window is stained glass (large dim panes, one plain medallion); the blind arch holds a plain stone Madonna and Child on a plinth (no faces, primitives only, mostly in shadow, one faint lamp). The statue is rough close up.
- **Movement per presenter:** `PRESENTERS[*].motion` = { tempo, nod, sway, blink, look, poseSeconds, tilt, pitch, phase, poses }. `poses` swaps a scripted pose for another (East monk blesses instead of pointing; East nun returns to prayer). A slow spine sway was added for all. A scene can override with `motion`.
- **Planned (owner):** cutaway shots that show what the narrator is explaining, for lessons that need explanation. Not built.

## 3n. No mouth opening (2026-12-18)

- Owner found the dark mouth hole distracting. The jaw morph no longer parts the lips and the dark interior mesh is hidden; talking is jaw movement only.

## 3o. Cutaways (2026-12-18)

- A beat can carry `cutaway`, which shows what the narration is explaining while the clip keeps playing; each part appears at its own second (`at`). Three kinds in `scenes/director.js` (`showCut`, `tickCut`):
  - `compare`: two columns set against each other; the left column's items are struck through once passed.
  - `chain`: boxed steps joined by arrows that draw themselves.
  - `labels`: stays in the 3D scene and pins a label to a named prop; items can have `until` so labels take turns.
- `compare` and `chain` cover the scene with a dark panel; the caption stays at the bottom.
- Lesson 5 uses all three: l2 compare (CCC 295's own words), l5 labels on the watch and lamp, l6 chain (Christ – Our Pascha 106's own words). The two label texts are my paraphrase and need the owner's review.
- Part timings were estimated from the placeholder voice and must be re-timed when the voice is re-recorded.
- Not built: cutaways with pictures, maps or 3D diagrams.

## 3p. Local voice models on the Mac Studio (2026-12-18)

- The owner's Mac Studio (M3 Ultra, 96 GB) is reachable from this Mac as `ssh mac.local` (key login). Everything is in `~/catechism-voices` there (11 GB): a uv Python 3.12 environment with `mlx-audio` 0.6.12, models cached under `hf/` (`HF_HOME`), and `samples.sh`.
- Models (MLX builds, licences read from their Hugging Face pages): `mlx-community/Kokoro-82M-bf16` (Apache-2.0), `mlx-community/chatterbox-fp16` (Apache-2.0; original is MIT), `mlx-community/orpheus-3b-0.1-ft-bf16` (Apache-2.0).
- `torch` must stay below 2.9 there: with 2.16 Kokoro's text step fails (`torch.jit.script` missing).
- Run: `.venv/bin/python -m mlx_audio.tts.generate --model <repo> --text "..." --voice <name> --output_path <dir> --file_prefix <name> --join_audio` (Kokoro also needs `--lang_code a` or `b`).
- Added later the same day: `mlx-community/ZONOS3-Mini` (27 preset voices) and `mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16` (a voice from a written description, `generate_voice_design(text, language, instruct)`), both Apache-2.0; `more_samples.py` on the Studio holds the nine descriptions used. Voxtral was rejected (non-commercial licence). Owner likes Orpheus Tara and Zac and Kokoro Bella so far; wants better male voices and a second female voice.
- 54 comparison clips are in `voice-samples/`, with `voice-samples.html` to play them. The owner has not chosen voices yet; Lesson 5 still uses the placeholder voice.

## 3q. Lesson 5 in the chosen voices (2026-12-18)

- Owner's picks: Qwen designed "monk british", "monk warm", "nun british", and Kokoro `af_bella`. My assignment (easy to swap): West monk = monk british, East monk = monk warm, East nun = nun british, West nun = Bella. Zonos3 voices rejected.
- `~/catechism-voices/record_lesson.py` on the Studio records every clip per presenter from a `{clip: {text}}` JSON (made by loading the scene file in node with a stub director) into `out/lesson-05-<presenter>/` as mono Opus 28 kbps `.ogg` plus `.m4a`, with silence trimmed and a `report.json` of length and median pitch per clip.
- Copied to `scenes/audio/lesson-05-<presenter>/` with an `envelope.js` each. The scene has `presenter: 'west_monk'` and `audioBases` per presenter; `scenes/audio/lesson-05/` is the old placeholder.
- **Timing:** scene times are written against each clip's nominal `dur`. The player now stretches its clock to the real clip length (`run.clip` nominal, `run.real` true seconds), so one script serves voices of different speeds. It assumes the same relative pacing inside a clip; exact word timing would need speech alignment.
- **Known problem:** the three designed voices drift between clips (median pitch e.g. 98 to 167 Hz for the West monk; Bella stays within 200 to 212). Fix planned: clone each voice from the approved sample clip with `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16` (4.5 GB, Apache-2.0, not downloaded; needs `ref_audio` + exact `ref_text`).
- **Fixed the same day:** `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16` is installed and `record_lesson.py` now copies each Qwen voice from its approved sample (`refs/<name>.wav` + `REF_TEXT`). Pitch range per voice is now about 20 Hz (was up to 70). Kokoro did not know "Pascha"; the script feeds it "Paskha", which its dictionary reads as PAHS-ka. The Qwen voices said it correctly (owner's ear).
- Not verified in the browser: the pane was in the background, so animation was paused. Confirmed only that the new clip loads and plays its full length.

## 3r. Breathing, seek bar, veil fixes, rosary, voice candidates (2026-12-18)

- **Breathing** (`scenes/director.js`): quicker in-breath, longer out-breath, about every 4 s per presenter (`mo.tempo`, `mo.phase`; `mo.breath` scales it, 0 turns it off). Lifts chest and shoulders, swells only the chest's own meshes (not the joint, so neck and arms are not stretched). Measured 2.7 mm chest travel while speaking.
- **Seek bar**: bottom edge, true seconds for the voice in use, tick at each checkpoint, click / drag / arrow keys (5 s). `seekTo` replays lighting, props (`onPick` with the correct answer) and pose up to the chosen beat. Seeking past a checkpoint skips it; the review quiz still asks it. Tested with arrow keys only (0:01 to 0:56, then on to the quiz); drag not tested.
- **Chain cutaway**: boxes no longer wrap, so every arrow has a box beside it; below 560 px wide it becomes one column with down arrows (that narrow layout was not viewed).
- **Veils** (`drapeVeils`): colliders now include a shoulder sphere sized from the sleeve cap and one capsule per pair of sleeve rings (the sleeve as shaped in the pose); a hard last pass moves any point left inside, leaning away from the body; a box test skips cloth far from the arms (2 to 5 ms per call). A head map (hair, beard, hat, coif by direction and height) keeps cloth outside whatever moves with the head; this fixed the monk's hair poking through the back of the klobuk veil. The East monk's and East nun's veils were shortened and narrowed to the West nun's proportions (hem -0.345 / -0.355, side angle 0.60 pi), because the longer cloth was being cut by bent arms. A "cloth below a lifted point follows it" pass was tried and removed (ragged cloth under a raised arm).
- **Later the same day:** the East veils' front edge is pulled back below the shoulders (`aLow: 0.47 pi` in `buildVeil`, same taper in `buildKlobukVeil`), so no strip of cloth lies across the upper arm; the West nun's veil is unchanged. Breathing roughly doubled (chest lift 8 mm, depth 5%, shoulders 8 mm) after the owner could not see it.
- **Capelet** (`buildDrapedCapucheHood`): side radius cut from 0.165 to 0.090 so it tucks in at the armholes instead of flaring through the sleeves. Owner confirmed veils and breathing are good.
- **Franciscan Crown** on the West monk: seven-decade bead loop, pendant and wooden cross, one merged mesh on the chest joint, on the side opposite the cord's knots. Rigid (does not swing).
- **Final voices (owner, 2026-12-18):** West monk = monk_british, East monk = monk_rasp_smoky, West nun = nun2_gentle_low, East nun = nun_british; all Qwen, copied from `refs/<name>.wav`. Lesson 5 re-recorded for the West nun and East monk. West nun clip l1 measured higher (202 Hz) than her other nine (167 to 185).
- **Voice candidates**: `voice-candidates.html` (five West nun voices, three raspy East monk voices; references kept on the Studio in `~/catechism-voices/refs/`, script `candidates.py`). Owner has not picked yet. Bella is being replaced because it is a stock voice many people use.

## 3s. Scene cutaways: places with their own figure (2026-12-18)

- **What it is:** a beat can be shot somewhere else. `def.places = { jordan: { backdrop: 'jordan', character: {...}, lighting, atmosphere, exposure, voiceOver } }` and `place: 'jordan'` on a beat. The home set and props are hidden, the place's figure replaces the presenter, the camera cuts, and the narration carries on as voice-over (the figure's lips stay shut unless `voiceOver: false`). Leaving the place restores the presenter, lighting and exposure. Seeking works across places.
- **Places** live in `PLACES` in `scenes/director.js`; each builder returns `{ group, tick, fog, background }` and is built once on first use. First one: `jordan` (dusk sky, river with a moving sheen, far bank and hills, rocks, swaying reeds, low warm rim light).
- **New outfit** `camel_tunic` in the studio (new button in the outfit row): rough camel-hair tunic, leather belt, bare arms and feet. For cutaway figures only, never a presenter.
- **Demo:** `scenes/demo-john-baptist.js` and `demo-john-baptist.html` (about 20 s, West monk's voice, audio in `scenes/audio/demo-john-baptist/`). The narration is the assistant's draft restating Mt 3 / Mk 1 and is not reviewed. Watched once in the test page: both cuts happened, console clean.
- **Limits:** one figure at a time (the studio has a single active character, so presenter and figure cannot share a shot, and a crowd is not possible yet); the swap rebuilds the character (about 0.2 s at the cut); the figure only poses, breathes and looks.
- Also: West monk's hood now lies against his back (`zBack` in `buildDrapedCapucheHood`).

## 3t. Bystanders, gesture library and motions (2026-12-18)

- **Extra figures:** `studio.makeFigure(o, parent)` builds a figure beside the active character (`o` = body, outfit, tint, sash, veil, wig, hairColor, beard, skin, age, pose, at `[x, z]`, faceY, scale); `studio.poseFigure(rig, pose)` re-poses it. Cloth is settled with the figure at the origin, then it is put back (the cloth code works in that frame). A place takes `figures: [{ at, face, pose, ... }]`; they face the middle by default, breathe and shift. Places are built once at start, hidden.
- **New outfit** `biblical_robe` (plain robe, sleeves, sash; `rig.robeTint`, `rig.sashTint`, `rig.robeVeil`). John's shoulder balls are now short close cap sleeves.
- **Gestures:** about 40 new poses registered into `studio.POSES` at the top of `scenes/director.js` (`ARMS`, `FING`, `registerGestures`): open_hands, offer, offer_left, hand_out_low, present_side, present_left, point_up, point_side, chest_point, arms_wide, orans, heart, hands_low, clasp_chest, count1-3, stop, shrug, preach, baptize, weigh_r/l, beckon_a/b, book, bow, look_up, attend, cross_head/chest/left/right (West, open hand) and the same with `_e` (East, three fingers joined). Arm angles were solved numerically for a wrist position and palm direction; the solver is test-only and not in the project.
- **Motions** (`MOTIONS`): sequences of poses that run by themselves: explain, reason, count, weigh, beckon, cross_west, cross_east (right shoulder first, then a bow), pray, wonder, preach, herald, listen. A beat's `pose` may name a pose or a motion. `gestures: [{ at, pose }, { at, head: 'nod' | 'shake' }, { at, look }]` changes things mid-line.
- **Hands that speak:** shoulders and wrists ride the voice's stress a little (more when the arm is raised); `motion.gest` scales it per presenter. Off for a voice-over figure.
- **Used in:** the John demo (John: `preach` then `herald`, five listeners) and Lesson 5 (l1 offer/book/shrug, l3 explain, l6 counts one-two-three with the chain, l7 offer and a nod).
- **Checked:** every pose viewed once on the West monk in a contact sheet; demo watched (both cuts, listeners, seek across the cut); Lesson 5 opened with the East nun. **Not checked:** the sign-of-the-cross motions in motion, counting inside Lesson 5, gestures on each presenter's sleeves and veils.

- **John's sleeves, later the same day:** the tight caps were inside his arms. Now a short loose sleeve (lathe: dome over the shoulder into a cuff, radius about 0.066-0.071 against an arm of 0.052) plus a yoke across the chest top, so the sleeves join the tunic. `camel_tunic` also scales the arms to 0.95 in length; `applyOutfitToRig` resets that scale for every other outfit. The owner noticed that on all models the shoulders sit a little out from the torso and chose NOT to change the body ("will ruin all our hard work"): hide it with clothing per outfit instead.

- **Breathing and scaled chest parts:** breathing used to SET the scale of every mesh on the chest, which blew John's chest yoke (a unit sphere scaled small) up into a giant ball. It now multiplies each part's own built scale (`userData.restScale`). Any chest part may be built with a scale.

## 3u. Joined body, no micromovements, asset list (2026-12-18)

- **Two bodies.** `buildVertexSculptHumanoid(isFemale, build, joined)`. The classic body is unchanged and is forced for the four presenter outfits (`CLASSIC_ONLY`). The joined body is for all new characters: `joined: true` in `setCharacter` (never carried over from the previous character), default for `makeFigure`, for a place's `character` and its `figures`. Rig cache key gains `:joined`.
- **What differs in the joined body:** shoulder joints lower (0.178 instead of 0.215) and 7% narrower, arms 7% shorter, the chest keeps its width to the shoulders with a sloping, rounded top, and each arm carries a **soft shoulder** (`buildSoftShoulder`, `updateSoftShoulder`): a surface from chest over shoulder onto the upper arm. It hangs on the shoulder joint and each vertex turns with the arm by its own share (slerp between chest and arm), so it stays whole in every pose. Updated from `updateBendySleeves`, so it follows every pose change.
- **Cloth uses the same piece** (`addSoftShoulders(mat, 'sleeve' | 'short')` inside `applyOutfitToRig`): `biblical_robe` over its long sleeves, `camel_tunic` as a loose short sleeve. On a classic body those calls do nothing and `camel_tunic` keeps its older sleeve and yoke. Veils collide with the cloth shoulder (`drapeVeils`).
- **To give another outfit joined shoulders:** call `addSoftShoulders` after its robe and sleeves. The presenter outfits must not get it.
- **Micromovements removed** (owner found them distracting): the arm and wrist motion that followed the voice, and the bystanders' head and body sway. Bystanders now hold their pose and breathe. Left in: breathing, blinking, the presenter's slow head and weight shift. Rule is written at the top of `scenes/director.js`.
- **Sleeve clipping fixed (same day).** With an arm raised high (`preach`, `point_up`) the part of the cloth shoulder that lags behind the arm sank into the arm, so skin showed through John's sleeve. `updateSoftShoulder` now keeps every lagging vertex at least `rin` from the arm's axis (`rin` is set per piece: skin 0.050, short sleeve 0.057, long sleeve 0.052, times the arm width). Measured on John in 16 poses: before, 68 and 77 cloth points inside the arm in those two poses; after, none in any pose.
- **Presenters on the joined body: tried, not done.** In a throwaway copy (nothing in the studio changed) the four presenter outfits were put on the joined body with `addSoftShoulders(<habit cloth>, 'sleeve', <width>)` after their `addSleeves`. Everything built and posed without errors and the veils re-draped by themselves. The shoulder line is better on all four. What would need fitting before a switch: the West monk's capelet and the East nun's bib are cut for the wider classic shoulders and their corners stand proud; the wide sleeves show a ridge at the top; sleeves read slightly long because the joined arms are 7% shorter. `addSoftShoulders` would need a width argument (the trial multiplied its `k` by 1.10 to 1.16). The owner has not decided; `CLASSIC_ONLY` still forces the classic body. Pictures: `presenter-trial-monks.jpg`, `presenter-trial-nuns.jpg`.
- **`ASSET-LIST.md`** is new: the list to read before making anything, and to add to afterwards.
- **Checked:** bare joined body in neutral, arms wide, orans and arm overhead; John and robed listeners front and back; the demo replayed (again after the sleeve fix). **Not checked:** the female joined body bare, builds other than 1, and other outfits on a joined body.

## 4. Code Architecture Map (`humanoid_methods_workshop.html`, 4344 lines; sections after the beards start ~40 lines later than listed)
Line numbers are where each section starts (as of 2026-12-18).

| Section | Function / Symbol | Starts at |
|---|---|---|
| Rig & Poses | `createSkeletonRig`, `HAND_CROSS_POSES`, `applyPoseToRig` | 406 |
| Method 2 Sculpted Body & Head | `buildVertexSculptHumanoid` | 608 |
| Hair textures & materials | `drawStrandAtlas`, `getHairCardTextures`, `getCoilTextures`, `coilifyShell`, `makeHairMaterial`, `mergeHairCards` | 833 |
| Hair geometry | `buildClippedScalpShell`, `buildHairCardRibbon`, `buildHairRope` | 1122 |
| 18 Wigs | `applyWigToRig` (`emitCard`, `emitHelicalCurl`, hairline + nape wisps) | 1333 |
| 5 Beards | `applyFacialHairToRig` | 1867 |
| Liturgical textures, hand cross, epigonation | `getChasubleTexture` … `buildHandCross`, `buildEpigonation` | 1992 |
| Torso Clearance + Vestment Solver Entry | `resolveRigClothCollisions` | 2345 |
| Draped Garment Builders | `buildSeamlessSleeve`, `buildContinuousRobe`, `buildGothicChasuble`, `buildByzantinePhelonion`, `buildEpitrachelion` | 2476 |
| Overlay Vestment Bone Skinning | `vestNeighbors`, `makeSkinnedOverlayVestment`, `updateVestmentWingBones`, `applySkinnedArmCorrective` | 2746 |
| Capuche Hood | `buildDrapedCapucheHood` | 3068 |
| Outfit Assembler (8 Outfits + Bare) | `applyOutfitToRig` (`addSleeves`) | 3147 |
| Scene, Lighting (5) & Atmos FX (6) | `makeNoiseCloudTexture`, `PARTICLE_VS/FS`, `makeParticleField`, smoke plumes + thuribles (`SMOKE_SOURCES`), light beam, `applyAtmosFX` | 3467 |
| Camera moves | `wrapAngle`, `startCameraMove` | 4015 |
| Studio State, Events & Render Loop | `refreshActiveCharacter`, `animate` | 3971 |

---

## 5. Planned Next Phase (Per-Episode Modular Expansion)
With overlay vestment draping solved, keep this character + 18-hair-card + lighting/atmos core locked and add era-specific outfits & props per Catechism episode (Genesis/Adam & Eve, Old Testament/Apostles tunics & himations, Medieval, Modern day) as plug-in modules in `applyOutfitToRig`.
