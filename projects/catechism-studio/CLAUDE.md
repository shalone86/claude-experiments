# catechism-studio: rules for Claude

Before changing anything, read `ASSET-LIST.md` (what already exists) and `HANDOFF.md` (how it is built,
what must not regress, what was and was not checked). When you make a new character, outfit, prop,
backdrop, place, pose or motion, add it to `ASSET-LIST.md` in the same session.

## The owner's standing rules (decided 2026-12-17 and 2026-12-18)

**Content**
- Never quote the Catechism of the Catholic Church or "Christ – Our Pascha" from memory. Check every
  paragraph number and every word-for-word quote against the primary source (vatican.va for the CCC).
- The owner personally vets every script and quiz before anything is published. Scripts here are drafts
  until the owner says otherwise.
- Sources: CCC (West), Christ – Our Pascha (East), the Catholic Encyclopedia (history and context).

**Presenters**
- Monks and nuns only, never priests. Rotate East and West, men and women, lesson by lesson.
- No names, introductions, backstory or personality lines. They are presenters, not characters.
- The four presenters stay on the classic body. Do not change the classic body or the presenter outfits
  to fix how shoulders look unless the owner asks. New characters use the joined body (`joined: true`).
- Voices are final: West monk `monk_british`, East monk `monk_rasp_smoky`, West nun `nun2_gentle_low`,
  East nun `nun_british`. No stock voices for presenters.

**Look**
- Dark and moody. Caravaggio and Candle Vigil lighting. Sparse scenery, mostly in shadow.
- On-screen words are animated, not static caption boxes. The camera keeps moving.
- Monks' sleeves are not oversized. No visible mouth hole. The head hair is liked as it is.

**Motion**
- Many different gestures and motions in each lesson.
- No micromovements: a figure moves to a pose and holds it. Breathing, blinking and the presenter's slow
  head and weight shift are the only idle motion.
- Each presenter moves a little differently.
- A cutaway figure never uses the narrator's pose. A figure speaking to people has 3 to 5 listeners.

**Structure of a lesson video**
- Everything the viewer can tap or answer must be understandable from the picture itself (markers,
  labels, the written question), never from narration alone.
- A full video ends with a review quiz covering its interactive parts. The scratch prompt comes after it.
- When a lesson explains a person or place, cut the whole picture to that place with its own figure
  while the presenter's voice continues, then return.

**Must not regress in the studio**
- Method 2 vertex sculpting. Soft head with no eyeballs. Five fingers per hand. Back of the head is -Z.
- The lighting, atmosphere, outfit, pose and camera buttons are locked as feature sets: their internals
  may improve and rows may be added, but none is removed or renamed.

## Working notes
- Audio is mono Opus at about 28 kbps (`.ogg`) with an `.m4a` copy. Narration is generated on the owner's
  own machine with local text-to-speech; the recording scripts and voice references are not in this repo.
- HTML audio pages do not play for the owner in chat: send audio as individual files.
- After changing the studio file, the player, a scene or audio, run `./build-all.sh`. The pages it makes
  are git-ignored.
- Look at changes on screen before calling them done, in motion as well as in stills.
