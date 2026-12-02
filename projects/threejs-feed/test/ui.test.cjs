// Runs the feed screen in headless Chrome at phone size, with the sample feeds
// in test/fixtures standing in for the real sites, and checks the results.
// Optional dev check, not part of build.sh. Needs puppeteer-core plus a Chrome:
//   HB=/path/with/node_modules node test/ui.test.cjs [screenshot-dir]
// (HB is a folder where `npm i puppeteer-core @sparticuz/chromium` was run.)
const path = require('path');
const fs = require('fs');
const HB = process.env.HB || '';
const req = (m) => require(HB ? path.join(HB, 'node_modules', m) : m);
const puppeteer = req('puppeteer-core');
const chromium = req('@sparticuz/chromium');

const ROOT = path.join(__dirname, '..');
const WEB = path.join(ROOT, 'web');
const FIX = path.join(__dirname, 'fixtures');
const OUT = process.argv[2] || '';
const HOST = 'https://appassets.androidplatform.net';

const FEEDS = {
  'discourse.threejs.org': 'forum.json',
  'www.reddit.com': 'reddit.atom',
  'mastodon.social': 'mastodon.rss',
  'hn.algolia.com': 'hn.json',
  'tympanus.net': 'codrops.rss',
  'github.com': 'releases.atom',
  'dev.to': 'devto.rss',
  'public.api.bsky.app': 'bluesky.json',
};

let offline = false;
const fails = [];
function check(ok, msg) {
  console.log((ok ? 'ok   ' : 'FAIL ') + msg);
  if (!ok) fails.push(msg);
}

(async () => {
  const browser = await puppeteer.launch({
    args: [...chromium.args, '--no-proxy-server'],
    executablePath: await chromium.executablePath(),
    headless: true,
  });
  const page = await browser.newPage();
  await page.emulate({
    viewport: { width: 412, height: 892, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 ThreeFeed/1.0',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== HOST) return r.respond({ status: 404, body: 'outside request blocked in test: ' + u.href });
    if (u.pathname === '/proxy') {
      if (offline) return r.respond({ status: 502, contentType: 'text/plain', body: 'Unable to resolve host' });
      const target = new URL(u.searchParams.get('u'));
      if (u.searchParams.get('head') === '1') {
        const has = /skyofsound/.test(target.host);
        return r.respond({ status: 200, contentType: 'text/plain', body: has ? '<html><head><meta property="og:image" content="/og.png"></head></html>' : '<html><head></head></html>' });
      }
      const f = FEEDS[target.host];
      if (!f) return r.respond({ status: 502, contentType: 'text/plain', body: 'HTTP 404' });
      return r.respond({ status: 200, contentType: 'text/plain', body: fs.readFileSync(path.join(FIX, f), 'utf8') });
    }
    if (u.pathname === '/img') {
      const src = u.searchParams.get('u');
      if (/cad\.png/.test(src)) return r.respond({ status: 502, body: 'HTTP 404' }); // one broken picture
      const n = [...src].reduce((a, c) => a + c.charCodeAt(0), 0) % 6;
      const file = path.join(HB || __dirname, 'sample' + n + '.png');
      if (!fs.existsSync(file)) return r.respond({ status: 404, body: '' });
      return r.respond({ status: 200, contentType: 'image/png', body: fs.readFileSync(file) });
    }
    const name = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
    const file = path.join(WEB, name);
    if (!file.startsWith(WEB) || !fs.existsSync(file)) return r.respond({ status: 404, body: '' });
    const type = name.endsWith('.html') ? 'text/html' : name.endsWith('.css') ? 'text/css' : 'text/javascript';
    return r.respond({ status: 200, contentType: type, body: fs.readFileSync(file) });
  });

  await page.goto(HOST + '/index.html');
  await page.waitForFunction(() => !document.body.classList.contains('busy') && document.querySelectorAll('.card').length > 0, { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1500));

  const counts = await page.evaluate(() => {
    const by = {};
    document.querySelectorAll('.card').forEach((c) => {
      const label = (c.querySelector('.badge, .src') || {}).textContent || '?';
      by[label.trim()] = (by[label.trim()] || 0) + 1;
    });
    return by;
  });
  console.log('cards by source:', JSON.stringify(counts));
  check(counts.Forum === 3, 'forum: 3 posts, pinned "About" topic left out');
  check(counts.Reddit === 3, 'reddit: 3 posts');
  check(counts.Mastodon === 3, 'mastodon: 3 posts');
  check(counts.HN === 2, 'hacker news: 2 three.js stories, off-topic one left out');
  check(counts.Codrops === 1, 'codrops: 1 post');
  check(counts.Releases === 1, 'releases: 1 post');
  check(!counts['dev.to'] && !counts.Bluesky, 'dev.to and Bluesky off by default');

  const detail = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.card')];
    const first = cards[0];
    const find = (re) => cards.find((c) => re.test(c.textContent));
    const hn = find(/Skyofsound/);
    const ferry = find(/ferry/);
    const glass = find(/muddy/);
    const robot = find(/robot arm/);
    const cad = find(/DabbleCAD/);
    return {
      firstTitle: first.textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
      days: [...document.querySelectorAll('.day')].map((d) => d.textContent),
      hnImg: hn && hn.querySelector('img') ? decodeURIComponent(hn.querySelector('img').getAttribute('src')) : '',
      hnHref: hn && hn.getAttribute('href'),
      ferryImg: ferry && !!ferry.querySelector('img'),
      ferryWho: ferry && ferry.querySelector('.who').textContent,
      glassCompact: glass && glass.classList.contains('compact'),
      glassText: glass && glass.querySelector('.text') && glass.querySelector('.text').textContent,
      robotPlay: robot && !!robot.querySelector('.play'),
      cadFallback: cad && !cad.querySelector('img') && !!cad.querySelector('.media svg'),
      sub: document.querySelector('#sub').textContent,
      ampTitle: !!find(/Procedural city & traffic/),
    };
  });
  console.log(JSON.stringify(detail, null, 1));
  check(/Skyofsound/.test(detail.firstTitle), 'newest post first');
  check(detail.days[0] === 'Today' && detail.days[1] === 'Yesterday', 'day headings');
  check(detail.hnImg.includes('https://skyofsound.test/og.png'), 'page preview picture found for a Hacker News link');
  check(detail.hnHref === 'https://skyofsound.test/', 'Hacker News card opens the project');
  check(detail.ferryImg && detail.ferryWho === '@pixelsmith@mastodon.gamedev.test', 'mastodon picture and author');
  check(detail.glassCompact && /muddy on mobile/.test(detail.glassText), 'reddit text post shows its words');
  check(detail.robotPlay, 'video posts get a play mark');
  check(detail.cadFallback, 'broken picture turns into drawn art');
  check(detail.ampTitle, 'HTML entities in titles decoded');
  check(/new/.test(detail.sub), 'header counts new posts');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'feed.png') });
  if (OUT) await page.screenshot({ path: path.join(OUT, 'feed-full.png'), fullPage: true });

  // filter chip
  await page.click('.chip[data-f="mastodon"]');
  await new Promise((r) => setTimeout(r, 500));
  const onlyMasto = await page.evaluate(() => [...document.querySelectorAll('.card')].every((c) => /Mastodon/.test((c.querySelector('.badge, .src') || {}).textContent)));
  check(onlyMasto, 'chip filters to one source');
  await page.click('.chip[data-f="all"]');

  // sources sheet
  await page.click('#btnSources');
  await new Promise((r) => setTimeout(r, 500));
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sources.png') });
  const status = await page.evaluate(() => document.querySelector('#srcList').textContent.replace(/\s+/g, ' '));
  check(/3 posts · checked/.test(status), 'sheet shows each source status');
  await page.click('input[data-src="devto"]');
  await page.evaluate(() => window.__back());
  await page.waitForFunction(() => document.querySelectorAll('.card').length > 0 && !document.body.classList.contains('busy'), { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 800));
  const hasDev = await page.evaluate(() => [...document.querySelectorAll('.card')].some((c) => /dev\.to/.test(c.textContent)));
  check(hasDev, 'turning on a source fetches it');

  // offline: saved posts stay
  offline = true;
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.card').length > 0, { timeout: 10000 });
  await page.click('#btnRefresh');
  await page.waitForFunction(() => !document.body.classList.contains('busy'), { timeout: 10000 });
  const off = await page.evaluate(() => ({ n: document.querySelectorAll('.card').length, toast: document.querySelector('#toast').textContent }));
  check(off.n >= 14, 'offline: saved posts still shown (' + off.n + ')');
  check(/Showing saved posts/.test(off.toast), 'offline: says so');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'offline.png') });

  // pull to refresh gesture
  offline = false;
  const client = await page.target().createCDPSession();
  const touch = async (type, y) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await touch('touchStart', 220);
  for (let y = 230; y <= 420; y += 20) await touch('touchMove', y);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'pull.png') });
  await touch('touchEnd', 420);
  const started = await page.evaluate(() => document.body.classList.contains('busy'));
  check(started, 'pulling down refreshes');
  await page.waitForFunction(() => !document.body.classList.contains('busy'), { timeout: 10000 });

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nall checks passed');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
