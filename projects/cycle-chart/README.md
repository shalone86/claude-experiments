# Cycle Chart

A phone app for Creighton-style daily charting that replaces the paper chart and stamps. You install
it from a web link and add it to the home screen. Most days take one tap. It sends a picture of the
chart to the doctor or coach.

## Status and next steps

- **Status:** Built and tested in a phone-sized browser. Not deployed yet.
- **Last worked on:** 2026-12-16. First version: daily entry in 1 to 4 taps, automatic stamps and
  Peak count, a chart view, sending the chart as a picture, a PDF or a CSV, and backup and restore.
- **Next steps:**
  1. Run `sh projects/cycle-chart/deploy.sh` (needs the Cloudflare login used for Tile Forge). Then
     open https://shalonely.com/cyclechart/ on her phone and choose **Add to Home Screen**.
  2. Have her chart for a week. Note any tap that feels like too many.
  3. Ask the coach whether the automatic stamps match what she would stamp. Yellow stamps (BIP)
     are set by hand for now.
  4. Maybe add a daily reminder.

## How she uses it

**Today tab**, filled in once at the end of the day:

| What she saw | Taps |
|---|---|
| Same as yesterday | 1 |
| Dry all day (0AD) | 1 |
| Heavy or moderate flow | 2 |
| Mucus, e.g. 2, 4, 10SL, then how often | 3 |
| Mucus 6, 8 or 10, then colours (C, K, L…), then how often | 4 or more |
| Light flow, spotting or brown, then mucus or dry | 3 to 5 |

After saving, the day shows its stamp and code (e.g. `8CK X2`), an **I · Intercourse** toggle, a
note box (for pain, medicine and the like), and **Change**. Under **More** she can mark the Peak by
hand, pick a stamp by hand (including yellow baby), or start a new cycle. If yesterday is blank,
Today offers to fill it in. ‹ and › move between days.

**Chart tab**: one row per cycle, newest first, laid out like the paper chart. Tap any day to edit it.

**Send tab**: pick this cycle, the last 3, or everything.
- **Send to doctor or coach** opens the phone's share sheet with a PNG of the chart (email, text…).
- **Print or save as PDF**, and **Send as a spreadsheet (CSV)**.
- **Save a backup** and **Restore from a backup** (a `.json` file).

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

The app is one static page. The chart is saved only in the phone's browser storage (localStorage)
and is never uploaded. Anything sent to a doctor goes through the phone's own share sheet. Deleting
the home-screen app, or clearing Safari's website data, deletes the chart, so save a backup now and
then.

## Files

- `app/index.html`: the whole app (HTML, CSS and JS, no libraries)
- `app/manifest.webmanifest`, `app/sw.js`, icons: make it installable and let it open offline
- `wrangler.jsonc`, `deploy.sh`: serve `app/` at shalonely.com/cyclechart via the Cloudflare
  Worker `cycle-chart`

To try it locally, open `app/index.html` in a browser. Sending files needs the https version.
