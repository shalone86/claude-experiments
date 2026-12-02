/* Three Feed: the feed screen.
 *
 * Flow: show the saved posts at once, then (if they are older than a few
 * minutes) fetch every turned-on source through the phone (/proxy), merge
 * the new posts with the saved ones, save, and draw again. Pictures load
 * through /img, which keeps a small copy on the phone for offline use.
 */
(function () {
  'use strict';

  const S = window.ThreeFeedSources;
  const KEY = { items: 'tf.items.v1', meta: 'tf.meta.v1', on: 'tf.on.v1', pics: 'tf.pics.v1' };
  const STALE_MS = 12 * 60 * 1000;      // refresh on open when older than this
  const KEEP_DAYS = 60;                 // forget posts older than this
  const KEEP_MAX = 500;                 // and keep at most this many
  const PAGE = 40;                      // cards drawn per screenful
  const FETCH_TIMEOUT = 30000;

  const $ = (sel) => document.querySelector(sel);
  const feedEl = $('#feed');

  // ------------------------------------------------------------ saved state

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // storage full: drop the oldest half of the posts and try once more
      if (key === KEY.items && Array.isArray(value) && value.length > 50) {
        save(key, value.slice(0, Math.floor(value.length / 2)));
      }
    }
  }

  let items = load(KEY.items, []);
  const meta = Object.assign({ lastFetch: 0, seenUntil: 0, status: {} }, load(KEY.meta, {}));
  const on = load(KEY.on, {});
  const pics = load(KEY.pics, {});        // page url -> picture url ('' when the page has none)
  S.SOURCES.forEach((s) => { if (typeof on[s.id] !== 'boolean') on[s.id] = s.on; });
  if (!meta.seenUntil) meta.seenUntil = Date.now() - 2 * 24 * 3600 * 1000;

  const loaded = new Set();               // pictures already shown once (no fade next time)
  let filter = 'all';
  let shown = PAGE;
  let busy = false;

  // ------------------------------------------------------------ small helpers

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function ago(t, now) {
    if (!t) return '';
    const s = Math.max(0, (now - t) / 1000);
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    if (s < 7 * 86400) return Math.floor(s / 86400) + 'd';
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function agoLong(t) {
    if (!t) return 'never';
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return Math.floor(s / 86400) + ' d ago';
  }

  function dayLabel(t) {
    const d = new Date(t);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const diff = Math.round((today - day) / 86400000);
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
    return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3600);
  }

  function picUrl(u) {
    return '/img?u=' + encodeURIComponent(u);
  }

  // ------------------------------------------------------------ drawn placeholder art
  // A wireframe solid on a faint floor grid, different for every post.

  const SOLIDS = (function () {
    const p = (1 + Math.sqrt(5)) / 2;
    const ico = [];
    [-1, 1].forEach((a) => [-p, p].forEach((b) => { ico.push([0, a, b], [a, b, 0], [b, 0, a]); }));
    const cube = [];
    [-1, 1].forEach((x) => [-1, 1].forEach((y) => [-1, 1].forEach((z) => cube.push([x, y, z]))));
    const octa = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const tetra = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    function edges(v) {
      let min = Infinity;
      for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
        const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
        if (d < min) min = d;
      }
      const e = [];
      for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
        const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
        if (Math.abs(d - min) < 1e-6) e.push([i, j]);
      }
      return e;
    }
    return [ico, cube, octa, tetra].map((v) => ({ v, e: edges(v) }));
  })();

  function art(seed, color, w, h) {
    let r = seed || 1;
    const rnd = () => { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; return ((r >>> 0) % 10000) / 10000; };
    const solid = SOLIDS[seed % SOLIDS.length];
    const ax = rnd() * Math.PI * 2;
    const ay = rnd() * Math.PI * 2;
    const R = Math.min(w, h) * (0.26 + rnd() * 0.06);
    const cx = w * (0.5 + (rnd() - 0.5) * 0.18);
    const cy = h * 0.46;
    const maxR = Math.max(...solid.v.map((p) => Math.hypot(p[0], p[1], p[2])));
    const pts = solid.v.map(([x, y, z]) => {
      let y1 = y * Math.cos(ax) - z * Math.sin(ax);
      let z1 = y * Math.sin(ax) + z * Math.cos(ax);
      const x2 = x * Math.cos(ay) + z1 * Math.sin(ay);
      const z2 = -x * Math.sin(ay) + z1 * Math.cos(ay);
      return [cx + (x2 / maxR) * R, cy - (y1 / maxR) * R, z2 / maxR];
    });
    const id = 'g' + seed.toString(36);
    let lines = '';
    solid.e.slice().sort((a, b) => (pts[a[0]][2] + pts[a[1]][2]) - (pts[b[0]][2] + pts[b[1]][2])).forEach(([i, j]) => {
      const f = ((pts[i][2] + pts[j][2]) / 2 + 1) / 2;
      lines += `<line x1="${pts[i][0].toFixed(1)}" y1="${pts[i][1].toFixed(1)}" x2="${pts[j][0].toFixed(1)}" y2="${pts[j][1].toFixed(1)}" stroke="${color}" stroke-opacity="${(0.25 + 0.75 * f).toFixed(2)}" stroke-width="${(0.9 + 1.3 * f).toFixed(2)}"/>`;
    });
    let dots = '';
    pts.forEach((p) => {
      const f = (p[2] + 1) / 2;
      dots += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(1 + 1.6 * f).toFixed(1)}" fill="#fff" fill-opacity="${(0.35 + 0.65 * f).toFixed(2)}"/>`;
    });
    // floor grid in perspective
    let grid = '';
    const hy = h * 0.74;
    for (let k = -6; k <= 6; k++) {
      grid += `<line x1="${(w / 2 + k * w * 0.05).toFixed(1)}" y1="${hy}" x2="${(w / 2 + k * w * 0.32).toFixed(1)}" y2="${h}" />`;
    }
    for (let k = 0; k < 5; k++) {
      const y = hy + (h - hy) * Math.pow(k / 4, 1.8);
      grid += `<line x1="0" y1="${y.toFixed(1)}" x2="${w}" y2="${y.toFixed(1)}" />`;
    }
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><radialGradient id="${id}" cx="50%" cy="42%" r="65%"><stop offset="0" stop-color="${color}" stop-opacity="0.22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
      <rect width="${w}" height="${h}" fill="#0d1016"/><rect width="${w}" height="${h}" fill="url(#${id})"/>
      <g stroke="${color}" stroke-opacity="0.12" stroke-width="1">${grid}</g>
      <g stroke-linecap="round">${lines}</g>${dots}</svg>`;
  }

  // ------------------------------------------------------------ drawing the feed

  const ICON = {
    heart: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-8.6C1.2 8.2 3 4.5 6.6 4.5c2 0 3.4 1.1 4.4 2.6 1-1.5 2.4-2.6 4.4-2.6 3.6 0 5.4 3.7 3.8 6.9C19 15.6 12 20 12 20z" fill="currentColor"/></svg>',
    chat: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    up: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M12 5l7 9H5z" fill="currentColor"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>',
  };

  function visibleItems() {
    return items
      .filter((it) => on[it.src] && S.BY_ID[it.src] && (filter === 'all' || it.src === filter))
      .sort((a, b) => b.date - a.date);
  }

  function cardHTML(it, now) {
    const src = S.BY_ID[it.src];
    const color = src.color;
    const isNew = it.date > meta.seenUntil;
    const image = it.image || pics[it.url] || '';
    const isPost = !it.title; // social posts have text but no title
    let stats = '';
    if (it.stats) {
      if (it.stats.likes) stats += `<span class="sep">·</span><span class="stat">${ICON.heart}${it.stats.likes}</span>`;
      if (it.stats.replies) stats += `<span class="sep">·</span><span class="stat">${ICON.chat}${it.stats.replies}</span>`;
      if (it.stats.points) stats += `<span class="sep">·</span><span class="stat">${ICON.up}${it.stats.points}</span>`;
      if (it.stats.comments) stats += `<span class="sep">·</span><span class="stat">${ICON.chat}${it.stats.comments}</span>`;
    }
    const metaRow = `<div class="meta">${it.author ? `<span class="who">${esc(it.author)}</span><span class="sep">·</span>` : ''}<time>${esc(ago(it.date, now))}</time>${stats}${isNew ? '<span class="new">New</span>' : ''}</div>`;
    const words = `${it.title ? `<h3 class="title">${esc(it.title)}</h3>` : ''}${it.text ? `<p class="text">${esc(it.text)}</p>` : ''}`;
    const seed = hash(it.id);

    if (image || it.video) {
      return `<a class="card${isPost ? ' post' : ''}" href="${esc(it.url)}" style="--c:${color}">
        <div class="media" data-seed="${seed}">
          ${image ? `<img loading="lazy" decoding="async" alt=""${loaded.has(image) ? ' class="ok"' : ''} src="${esc(picUrl(image))}">` : art(seed, color, 320, 200)}
          <span class="badge"><span class="dot"></span>${esc(src.short)}</span>
          ${it.video ? `<span class="play">${ICON.play}</span>` : ''}
        </div>
        <div class="body">${words}${metaRow}</div></a>`;
    }
    return `<a class="card compact${isPost ? ' post' : ''}" href="${esc(it.url)}" style="--c:${color}">
      <div class="thumb">${art(seed, color, 120, 120)}</div>
      <div class="body"><div class="src"><span class="dot"></span>${esc(src.short)}</div>${words}${metaRow}</div></a>`;
  }

  function render() {
    const list = visibleItems();
    const now = Date.now();
    let html = '';
    let lastDay = '';
    list.slice(0, shown).forEach((it) => {
      const d = dayLabel(it.date);
      if (d !== lastDay) { html += `<div class="day">${esc(d)}</div>`; lastDay = d; }
      html += cardHTML(it, now);
    });
    if (!list.length) html = emptyHTML();
    feedEl.innerHTML = html;
    $('#more').textContent = list.length > shown ? '' : list.length ? 'You’re all caught up' : '';
    renderChips();
    renderSub();
  }

  function emptyHTML() {
    const anyOn = S.SOURCES.some((s) => on[s.id]);
    if (!anyOn) return `<div class="empty"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><h3>All sources are off</h3><p>Turn some on to fill your feed.</p><button data-act="sources">Choose sources</button></div>`;
    if (busy) return `<div class="empty"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><h3>Gathering scenes…</h3><p>Fetching the newest three.js posts.</p></div>`;
    if (filter !== 'all') return `<div class="empty"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><h3>Nothing here yet</h3><p>No saved posts from ${esc(S.BY_ID[filter].name)}.</p></div>`;
    return `<div class="empty"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><h3>No posts yet</h3><p>Check your connection, then pull down to refresh.</p><button data-act="refresh">Try again</button></div>`;
  }

  function renderChips() {
    const counts = {};
    items.forEach((it) => { counts[it.src] = (counts[it.src] || 0) + (it.date > meta.seenUntil ? 1 : 0); });
    let html = `<button class="chip${filter === 'all' ? ' on' : ''}" data-f="all">All</button>`;
    S.SOURCES.filter((s) => on[s.id]).forEach((s) => {
      const st = meta.status[s.id];
      const fail = st && !st.ok;
      html += `<button class="chip${filter === s.id ? ' on' : ''}${fail ? ' fail' : ''}" data-f="${s.id}" style="--c:${s.color}"><span class="dot"></span>${esc(s.short)}${counts[s.id] ? `<span class="n">${counts[s.id]}</span>` : ''}</button>`;
    });
    $('#chips').innerHTML = html;
  }

  function renderSub() {
    const fresh = items.filter((it) => on[it.src] && it.date > meta.seenUntil).length;
    const when = busy ? 'Refreshing…' : 'Updated ' + agoLong(meta.lastFetch);
    $('#sub').innerHTML = esc(when) + (fresh ? ` · <b>${fresh} new</b>` : '');
  }

  // pictures that fail turn into drawn art
  document.addEventListener('load', (e) => {
    if (e.target.tagName !== 'IMG') return;
    e.target.classList.add('ok');
    const m = /[?&]u=([^&]+)/.exec(e.target.getAttribute('src') || '');
    if (m) loaded.add(decodeURIComponent(m[1]));
  }, true);
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    const box = img.closest('.media');
    if (!box) return;
    const card = box.closest('.card');
    const color = getComputedStyle(card).getPropertyValue('--c').trim() || '#6ee7f0';
    img.insertAdjacentHTML('afterend', art(Number(box.dataset.seed) || 7, color, 320, 200));
    img.remove();
  }, true);

  // draw more cards as you near the bottom
  const moreObs = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && visibleItems().length > shown) {
      shown += PAGE;
      render();
    }
  }, { rootMargin: '900px 0px' });
  moreObs.observe($('#more'));

  // ------------------------------------------------------------ fetching

  async function fetchText(url, head) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
    try {
      const r = await fetch('/proxy?' + (head ? 'head=1&' : '') + 'u=' + encodeURIComponent(url), { signal: ctrl.signal, cache: 'no-store' });
      const body = await r.text();
      if (!r.ok) throw new Error(body || 'HTTP ' + r.status);
      return body;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Timed out');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchSource(src) {
    let lastErr = null;
    for (const url of src.urls) {
      try {
        const text = await fetchText(url);
        return src.parse(text, src.id);
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('No address');
  }

  function merge(fresh) {
    const byId = new Map();
    items.forEach((it) => byId.set(it.id, it));
    fresh.forEach((it) => {
      const old = byId.get(it.id);
      // keep a picture we already found for this post
      if (old && !it.image && old.image) it.image = old.image;
      byId.set(it.id, it);
    });
    const cutoff = Date.now() - KEEP_DAYS * 86400000;
    const future = Date.now() + 86400000;
    items = [...byId.values()]
      .filter((it) => it.date > cutoff && it.date < future)
      .sort((a, b) => b.date - a.date)
      .slice(0, KEEP_MAX);
  }

  async function refresh(manual) {
    if (busy) return;
    busy = true;
    document.body.classList.add('busy');
    $('#btnRefresh').classList.add('spin');
    renderSub();
    if (!items.length) render();

    const list = S.SOURCES.filter((s) => on[s.id]);
    const results = await Promise.allSettled(list.map((s) => fetchSource(s)));
    const fresh = [];
    let failed = 0;
    results.forEach((r, i) => {
      const s = list[i];
      if (r.status === 'fulfilled') {
        fresh.push(...r.value);
        meta.status[s.id] = { ok: true, count: r.value.length, at: Date.now() };
      } else {
        failed++;
        meta.status[s.id] = { ok: false, error: String((r.reason && r.reason.message) || r.reason).slice(0, 120), at: Date.now() };
      }
    });
    if (fresh.length) merge(fresh);
    if (failed < list.length) meta.lastFetch = Date.now();
    save(KEY.items, items);
    save(KEY.meta, meta);

    busy = false;
    document.body.classList.remove('busy');
    $('#btnRefresh').classList.remove('spin');
    endPull();
    render();
    if (!$('#sheet').hidden) renderSources();

    if (list.length && failed === list.length) {
      toast(navigator.onLine === false ? 'You’re offline. Showing saved posts.' : 'Couldn’t reach any source. Showing saved posts.');
    } else if (failed) {
      toast(failed === 1 ? '1 source didn’t load. Tap the sliders icon for details.' : failed + ' sources didn’t load. Tap the sliders icon for details.');
    } else if (manual) {
      const n = items.filter((it) => on[it.src] && it.date > meta.seenUntil).length;
      toast(n ? n + ' new since you last looked' : 'You’re up to date');
    }
    findPictures();
  }

  // For posts without a picture (Hacker News links, some articles), look at
  // the linked page's preview picture (og:image), a few at a time.
  let picRun = false;
  async function findPictures() {
    if (picRun) return;
    picRun = true;
    try {
      const todo = visibleItems()
        .filter((it) => !it.image && S.BY_ID[it.src].lookForPicture && !(it.url in pics))
        .slice(0, 16);
      let changed = false;
      const worker = async () => {
        while (todo.length) {
          const it = todo.shift();
          try {
            const html = await fetchText(it.url, true);
            pics[it.url] = S.pagePicture(html, it.url) || '';
          } catch (e) {
            pics[it.url] = '';
          }
          changed = true;
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (changed) {
        // forget pictures for pages no longer saved
        const keep = new Set(items.map((it) => it.url));
        Object.keys(pics).forEach((u) => { if (!keep.has(u)) delete pics[u]; });
        save(KEY.pics, pics);
        const y = window.scrollY;
        render();
        window.scrollTo(0, y);
      }
    } finally {
      picRun = false;
    }
  }

  // ------------------------------------------------------------ sources sheet

  function renderSources() {
    $('#srcList').innerHTML = S.SOURCES.map((s) => {
      const st = meta.status[s.id];
      let status = '<div class="src-status">Not checked yet</div>';
      if (!on[s.id]) status = '<div class="src-status">Off</div>';
      else if (st && st.ok) status = `<div class="src-status ok">${st.count} ${st.count === 1 ? 'post' : 'posts'} · checked ${esc(agoLong(st.at))}</div>`;
      else if (st) status = `<div class="src-status bad">Didn’t load (${esc(st.error)}) · ${esc(agoLong(st.at))}</div>`;
      return `<li style="--c:${s.color}">
        <div class="src-info">
          <div class="src-name"><span class="dot"></span>${esc(s.name)}<a class="src-open" href="${esc(s.home)}">Open</a></div>
          <div class="src-about">${esc(s.about)}</div>
          ${status}
        </div>
        <label class="switch"><input type="checkbox" data-src="${s.id}"${on[s.id] ? ' checked' : ''} aria-label="${esc(s.name)}"><span></span></label>
      </li>`;
    }).join('');
  }

  function openSheet() {
    renderSources();
    $('#scrim').hidden = false;
    $('#sheet').hidden = false;
    requestAnimationFrame(() => {
      $('#scrim').classList.add('show');
      $('#sheet').classList.add('show');
    });
  }

  let sheetChanged = false;
  function closeSheet() {
    if ($('#sheet').hidden) return false;
    $('#scrim').classList.remove('show');
    $('#sheet').classList.remove('show');
    setTimeout(() => { $('#scrim').hidden = true; $('#sheet').hidden = true; }, 280);
    if (sheetChanged) {
      sheetChanged = false;
      const needs = S.SOURCES.some((s) => on[s.id] && !meta.status[s.id]);
      if (needs) refresh(false);
    }
    return true;
  }

  $('#srcList').addEventListener('change', (e) => {
    const id = e.target.dataset.src;
    if (!id) return;
    on[id] = e.target.checked;
    save(KEY.on, on);
    if (filter === id && !on[id]) filter = 'all';
    sheetChanged = true;
    shown = PAGE;
    render();
    renderSources();
  });

  $('#btnClear').addEventListener('click', () => {
    if (!confirm('Clear all saved posts? They come back on the next refresh.')) return;
    items = [];
    meta.status = {};
    meta.lastFetch = 0;
    save(KEY.items, items);
    save(KEY.meta, meta);
    closeSheet();
    render();
    refresh(true);
  });

  // ------------------------------------------------------------ taps

  $('#btnSources').addEventListener('click', openSheet);
  $('#scrim').addEventListener('click', closeSheet);
  $('#btnRefresh').addEventListener('click', () => refresh(true));
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    filter = b.dataset.f;
    shown = PAGE;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  });
  feedEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.act === 'refresh') refresh(true);
    if (b.dataset.act === 'sources') openSheet();
  });

  // ------------------------------------------------------------ pull to refresh

  const ptr = $('#ptr');
  const PULL_GO = 72;
  let startY = 0;
  let pull = 0;
  let pulling = false;

  function setHead() {
    document.documentElement.style.setProperty('--head', $('#top').offsetHeight + 'px');
  }
  setHead();
  window.addEventListener('resize', setHead);

  function showPull(d) {
    const ease = Math.min(1, d / PULL_GO);
    feedEl.style.transform = `translateY(${d}px)`;
    $('#more').style.transform = `translateY(${d}px)`;
    ptr.style.opacity = String(ease);
    ptr.style.transform = `translateY(${d / 2 - 22}px)`;
    ptr.querySelector('.cube').style.transform = `rotateX(-24deg) rotateY(${d * 4}deg)`;
  }

  function endPull() {
    document.body.classList.remove('pulling');
    feedEl.style.transform = '';
    $('#more').style.transform = '';
    ptr.classList.remove('go');
    ptr.style.opacity = '0';
    ptr.style.transform = '';
    ptr.querySelector('.cube').style.transform = '';
  }

  window.addEventListener('touchstart', (e) => {
    if (window.scrollY > 0 || !$('#sheet').hidden || busy) return;
    startY = e.touches[0].clientY;
    pulling = true;
    pull = 0;
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!pulling) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0 || window.scrollY > 0) {
      if (pull) endPull();
      pull = 0;
      return;
    }
    pull = Math.min(140, dy * 0.5);
    document.body.classList.add('pulling');
    showPull(pull);
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchend', () => {
    if (!pulling) return;
    pulling = false;
    document.body.classList.remove('pulling');
    if (pull >= PULL_GO) {
      feedEl.style.transform = 'translateY(56px)';
      $('#more').style.transform = 'translateY(56px)';
      ptr.style.transform = 'translateY(6px)';
      ptr.style.opacity = '1';
      ptr.classList.add('go');
      refresh(true);
    } else {
      endPull();
    }
    pull = 0;
  });

  // ------------------------------------------------------------ app lifecycle (called from Android)

  function markSeen() {
    const newest = items.filter((it) => on[it.src]).reduce((m, it) => Math.max(m, it.date), 0);
    if (newest > meta.seenUntil) {
      meta.seenUntil = newest;
      save(KEY.meta, meta);
    }
  }

  window.__back = closeSheet;
  window.__pause = markSeen;
  window.__resume = function () {
    renderSub();
    if (!busy && Date.now() - meta.lastFetch > STALE_MS) refresh(false);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') markSeen();
  });
  setInterval(renderSub, 60000);

  // ------------------------------------------------------------ start

  feedEl.classList.add('intro');
  render();
  setTimeout(() => feedEl.classList.remove('intro'), 900);
  if (!items.length || Date.now() - meta.lastFetch > STALE_MS) refresh(false);
  else findPictures();
})();
