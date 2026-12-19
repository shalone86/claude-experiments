# Cycle Chart

A phone app for Creighton-style daily charting that replaces the paper chart and stamps. You install
it from a web link and add it to the home screen. Most days take one tap. It sends a picture of the
chart to the doctor or coach.
With a sync code, the same chart works on several devices.

## Status and next steps

- **Status:** Built and tested in a phone-sized browser. Sync was tested between two browsers against
  the worker running locally. Not deployed yet.
- **Last worked on:** 2026-12-19. She now saves each check during the day (up to 3). The app works out
  the day's most fertile sign and X1/X2, and the 3rd matching check makes it AD. Earlier (Dec 17): added a drawing to every mucus and colour button (sticky,
  tacky, stretchy, shiny, gummy, clear, cloudy, pasty, yellow…). Added encrypted sync between devices with a sync code (Send tab),
  like Angelio's. Created the D1 database `cycle-chart-sync` and its tables in Cloudflare. First
  version (Dec 16): daily entry in 1 to 4 taps, automatic stamps and Peak count, a chart view,
  sending the chart as a picture, PDF or CSV, and backup and restore.
- **Next steps:**
  1. Run `sh projects/cycle-chart/deploy.sh` (needs the Cloudflare login used for Tile Forge). Then
     open https://shalonely.com/cyclechart/ on her phone and choose **Add to Home Screen**.
     Turn on sync there and link a second device with the code.
  2. Have her chart for a week. Note any tap that feels like too many.
  3. Ask the coach whether the automatic stamps match what she would stamp. Yellow stamps (BIP)
     are set by hand for now.
  4. Maybe add a daily reminder.

## How she uses it

**Today tab**: she taps each time she checks, up to 3 checks a day.

| What she saw at a check | Taps |
|---|---|
| Dry | 1 |
| Heavy or moderate flow | 2 |
| Mucus 2, 2W, 4 or 10DL/SL/WL | 2 |
| Mucus 6, 8 or 10, then what it looked like (C, K, L…), then **Save check** | 4 or more |
| Light flow, spotting or brown, then mucus or dry | 3 or more |
| Same as yesterday, the whole day at once (first check only) | 1 |

The app works out the day's entry from the checks. It takes the most fertile sign seen: peak-type
(clear, stretchy or lubricative) beats the rest, then 10 > 8 > 6 > 4 > 2W > 2 > dry, and bleeding
takes the heaviest. How often is the number of checks that showed that sign: 1 is X1, 2 is X2, and
3 is AD (all day). After the 3rd check the day is done and **Add check** goes away. If the most
fertile sign was seen at only one of the three checks, the day still says X1. Each check is listed
with its time and an ✕ to remove it. Under **More**, how often can be set by hand.

Each mucus and colour button has a small drawing of what it looks like: fingertips showing how far
it stretches, a tissue for damp, wet and shiny, and a blob for each colour and texture. These are
our own simple sketches, not the Creighton teaching photos, which are copyrighted.

After saving, the day shows its stamp and code (e.g. `8CK X2`), an **I · Intercourse** toggle, a
note box (for pain, medicine and the like), and **Change**. Under **More** she can mark the Peak by
hand, pick a stamp by hand (including yellow baby), or start a new cycle. If yesterday is blank,
Today offers to fill it in. ‹ and › move between days.

**Chart tab**: one row per cycle, newest first, laid out like the paper chart. Tap any day to edit it.

**Send tab**: pick this cycle, the last 3, or everything.
- **Send to doctor or coach** opens the phone's share sheet with a PNG of the chart (email, text…).
- **Print or save as PDF**, and **Send as a spreadsheet (CSV)**.
- **Save a backup** and **Restore from a backup** (a `.json` file).

## Sync between devices

On the **Send** tab, **Turn on sync** makes a code like `ROSE-7K4M-2QXH-9PWD`. Typing that code on
another device under **Already have a sync code?** links it, and both devices then show and edit the
same chart. The app syncs when it opens, when it comes back on screen, and a moment after each change.
A small "Synced" dot in the header shows it is on.

- **End-to-end encrypted.** The code never leaves the device. From it the app derives (PBKDF2,
  250,000 rounds) an AES-GCM key that locks the whole chart before it is sent, and a separate id the
  server files it under. The server stores only unreadable bytes and can't recover the code from the
  id. The code has about 65 bits of randomness. Anyone who has the code can read the chart, so it
  should be shared only between your own devices.
- **Merging.** Each day carries the time it was last changed. On sync, the newest change of each day
  wins, and deleting a day counts as a change. Two devices editing different days never clash.
- **Server.** `worker/index.js`, at `/cyclechart/api/sync/<id>`. GET returns `{data, rev}`. PUT
  `{data, rev}` saves only if `rev` still matches; otherwise it returns 409 and the app merges and
  tries again. DELETE erases the copy. Each address is limited to 600 reads and 600 writes an hour.
  A chart not updated for 2 years is deleted by the nightly cron. The data lives in the D1 database
  `cycle-chart-sync` (tables in `migrations/0001_sync.sql`).
- **Stop syncing** keeps the chart on that device. **Stop and erase cloud copy** also deletes the
  server copy.

## How it works out stamps

These are suggestions for her coach to check. Any day can be changed by hand.

- **Cycle day 1** is the first day of H, M or L flow, at least 10 days after the last cycle began.
  **New cycle starts today** under More overrides this.
- **Peak-type mucus** is 10, 10DL, 10SL, 10WL, or any mucus marked K, C/K or L. This follows the
  instruction sheet's definition: clear, stretchy or lubricative.
- **Peak** is the last peak-type day of the cycle, not counting the period. It shows only once a
  later day has been recorded. A Peak set by hand replaces it.
- **Stamps:** any bleeding is red, dry is green, and mucus up to and including Peak is a white baby.
  Mucus after Peak is a green baby. The three days after Peak are numbered 1 2 3.

## Privacy

The chart is saved in the device's browser storage (localStorage). Without sync it never leaves the
device. With sync it is encrypted on the device first (see above). Anything sent to a doctor goes
through the phone's own share sheet. Without sync, deleting the home-screen app or clearing Safari's
website data deletes the chart, so turn on sync or save a backup now and then.

## Files

- `app/index.html`: the whole app (HTML, CSS and JS, no libraries)
- `app/manifest.webmanifest`, `app/sw.js`, icons: make it installable and let it open offline
- `worker/index.js`: the sync store; `migrations/`: its D1 tables
- `wrangler.jsonc`, `deploy.sh`: serve `app/` and the sync API at shalonely.com/cyclechart via the
  Cloudflare Worker `cycle-chart`

To try it locally, open `app/index.html` in a browser (sync is off there). To test sync locally, copy
`app/` into `public/cyclechart/` as `deploy.sh` does, then run
`npx wrangler d1 migrations apply cycle-chart-sync --local` and `npx wrangler dev`, and open
http://localhost:8787/cyclechart/. Sending files needs the https version.
