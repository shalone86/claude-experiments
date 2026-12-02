# Three Feed

An Android app (sideloaded APK) that shows new three.js creations from around the web in one feed. No social media account needed.

<img src="docs/feed.jpg" width="260" alt="The feed, with sample posts"> <img src="docs/sources.jpg" width="260" alt="The sources panel">

*(Screenshots use sample posts and stand-in pictures.)*

## Status and next steps

- **Status:** v1.0 built (`apk/three-feed.apk`); not yet tried on a phone.
- **Last worked on:** Dec 2, 2026. First version: feed, filters, pull to refresh, offline, sources panel.
- **Next steps:**
  1. Install it on the phone and check which sources load (sliders icon shows each one).
  2. If Reddit or Codrops fail on the phone, drop them or find another address.
  3. Tweak the look after using it for a few days.

## What it does

- One feed, newest first, grouped by day, with each post's picture (or a drawn wireframe when it has none).
- Tap a post to open it in your browser.
- Pull down (or tap ↻) to refresh. It also refreshes on open if it's been 12 minutes.
- Works offline: the last posts and their pictures stay on the phone (posts for 60 days, pictures for 30).
- "New" marks posts that came in since you last left the app.
- Chips at the top filter to one source. The sliders icon turns sources on and off and shows whether each one loaded.

## What it doesn't do

- No Twitter/X: its API now costs money.
- No accounts, likes, or replies. Nothing is sent anywhere except plain requests to the feeds themselves.
- No notifications (yet).

## Sources

| Source | On by default | Checked Dec 2 |
|---|---|---|
| three.js forum, Showcase category (JSON list) | yes | loads |
| r/threejs newest (RSS) | yes | couldn't check from the cloud; should work from a phone |
| Mastodon #threejs (mastodon.social RSS) | yes | loads |
| Hacker News stories mentioning three.js (Algolia API) | yes | loads (no pictures; the app looks up the linked page's preview picture) |
| Codrops three.js tag (RSS) | yes | couldn't check from the cloud |
| three.js releases (GitHub Atom) | yes | standard GitHub feed |
| dev.to #threejs (RSS) | no | loads (mostly tutorials) |
| Bluesky #threejs (public search API) | no | Bluesky sometimes refuses searches without an account |

Add or change sources in `web/sources.js` (each has a url and a parse function).

## Install on your phone

1. On the phone, open [`apk/three-feed.apk`](apk/three-feed.apk) on GitHub and tap the download button (Chrome may ask if you want to keep the file: tap **Download anyway**).
2. Open the downloaded file (from the download notice, or Files → Downloads).
3. If Android says Chrome isn't allowed to install apps: tap **Settings**, turn on **Allow from this source**, go back, tap **Install**.
4. If Play Protect warns about an unknown app: tap **More details → Install anyway**.
5. Open **Three Feed** from the app drawer. (You can turn "Allow from this source" back off afterward.)

Updates: install the newer APK the same way. It installs over the old one and keeps saved posts, as long as it's signed with the same key (below).

## How it works

`app/` is a tiny Java WebView shell (no libraries). It serves the `web/` folder from `https://appassets.androidplatform.net/`, and answers two paths itself: `/proxy?u=` fetches a feed on the phone (so there are no browser cross-site limits) and `/img?u=` downloads a picture, shrinks it to 1080 px wide WebP and keeps it in the app's cache. `web/app.js` fetches every turned-on source, merges posts with the saved ones in localStorage, and draws the cards.

## Build

Builds on Ubuntu without Gradle or Android Studio:

```
sudo apt-get install -y android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange
KEYSTORE=/path/to/three-feed.keystore ./build.sh
```

Output: `dist/three-feed.apk`; copy it to `apk/three-feed.apk` and commit to update the download link. The signing key is **not** in git; it's kept in the Claude project files folder (`threejs-feed/three-feed.keystore`). Use the same key for every update, or Android will refuse to install over the old app.

Optional screen test (headless Chrome, sample feeds in `test/fixtures`): `HB=<folder with puppeteer-core and @sparticuz/chromium> node test/ui.test.cjs`. Icon: `python3 tools/make_icons.py`.
