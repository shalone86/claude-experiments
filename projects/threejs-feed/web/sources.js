/* Three Feed: where posts come from, and how each feed is read.
 *
 * Each source has a url, and a parse(text) that turns the feed into items:
 *   { id, src, title, text, url, date (ms), author, image, video, stats }
 * The app fetches every url through the phone (/proxy) and merges the items.
 * To add a source: add an entry to SOURCES with a parse function below.
 */
(function (root) {
  'use strict';

  const SOURCES = [
    {
      id: 'forum', name: 'three.js forum', short: 'Forum', color: '#6ee7f0', on: true,
      about: 'Showcase category on discourse.threejs.org',
      home: 'https://discourse.threejs.org/c/showcase/7',
      urls: ['https://discourse.threejs.org/c/showcase/7/l/latest.json?order=created'],
      parse: parseDiscourse,
    },
    {
      id: 'reddit', name: 'r/threejs', short: 'Reddit', color: '#ff7a45', on: true,
      about: 'Newest posts on the three.js subreddit',
      home: 'https://www.reddit.com/r/threejs/new/',
      urls: ['https://www.reddit.com/r/threejs/new/.rss', 'https://old.reddit.com/r/threejs/new/.rss'],
      parse: parseReddit,
    },
    {
      id: 'mastodon', name: 'Mastodon #threejs', short: 'Mastodon', color: '#a78bfa', on: true,
      about: 'Posts tagged #threejs, seen from mastodon.social',
      home: 'https://mastodon.social/tags/threejs',
      urls: ['https://mastodon.social/tags/threejs.rss'],
      parse: parseMastodon,
    },
    {
      id: 'hn', name: 'Hacker News', short: 'HN', color: '#fbbf24', on: true,
      about: 'Stories that mention three.js',
      home: 'https://news.ycombinator.com/',
      urls: ['https://hn.algolia.com/api/v1/search_by_date?query=three.js&tags=story&hitsPerPage=50'],
      parse: parseHN, lookForPicture: true,
    },
    {
      id: 'codrops', name: 'Codrops', short: 'Codrops', color: '#f472b6', on: true,
      about: 'Three.js demos and write-ups on tympanus.net/codrops',
      home: 'https://tympanus.net/codrops/tag/three-js/',
      urls: ['https://tympanus.net/codrops/tag/three-js/feed/'],
      parse: parseFeed, lookForPicture: true,
    },
    {
      id: 'releases', name: 'three.js releases', short: 'Releases', color: '#94a3b8', on: true,
      about: 'New versions of three.js on GitHub',
      home: 'https://github.com/mrdoob/three.js/releases',
      urls: ['https://github.com/mrdoob/three.js/releases.atom'],
      parse: parseReleases,
    },
    {
      id: 'devto', name: 'dev.to #threejs', short: 'dev.to', color: '#a3e635', on: false,
      about: 'Articles tagged threejs (lots of tutorials)',
      home: 'https://dev.to/t/threejs',
      urls: ['https://dev.to/feed/tag/threejs'],
      parse: parseFeed, lookForPicture: true,
    },
    {
      id: 'bluesky', name: 'Bluesky #threejs', short: 'Bluesky', color: '#4f9dff', on: false,
      about: 'Bluesky sometimes refuses searches made without an account',
      home: 'https://bsky.app/hashtag/threejs',
      urls: ['https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=%23threejs&sort=latest&limit=50'],
      parse: parseBluesky,
    },
  ];

  const BY_ID = {};
  SOURCES.forEach((s) => { BY_ID[s.id] = s; });

  // ------------------------------------------------------------ helpers

  function parseXML(text) {
    const doc = new DOMParser().parseFromString(text.replace(/^﻿/, '').trim(), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('This feed is not readable XML');
    return doc;
  }

  function parseHTML(html) {
    return new DOMParser().parseFromString('<!doctype html><body>' + (html || ''), 'text/html');
  }

  function kids(el, name) {
    // Children by local name, whatever the namespace prefix (media:content, dc:creator...).
    const out = [];
    if (!el) return out;
    for (const c of el.children) if (c.localName === name) out.push(c);
    return out;
  }
  function kid(el, name) { return kids(el, name)[0] || null; }
  function txt(el) { return el ? el.textContent.trim() : ''; }
  function deep(el, name) {
    const list = el.getElementsByTagNameNS('*', name);
    return list.length ? list[0] : null;
  }

  function htmlToText(html) {
    if (!html) return '';
    if (!/[<&]/.test(html)) return html.replace(/\s+/g, ' ').trim();
    const doc = parseHTML(html);
    doc.querySelectorAll('script,style,noscript').forEach((n) => n.remove());
    // keep line breaks between paragraphs
    doc.querySelectorAll('br,p,div,li,h1,h2,h3,h4').forEach((n) => n.append(' '));
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function absUrl(u, base) {
    if (!u) return '';
    try {
      const x = new URL(u.trim(), base || undefined);
      return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
    } catch (e) {
      return '';
    }
  }

  function firstImage(html, base) {
    if (!html || !/<img/i.test(html)) return '';
    const doc = parseHTML(html);
    for (const img of doc.querySelectorAll('img')) {
      const cls = (img.getAttribute('class') || '') + ' ' + (img.getAttribute('alt') || '');
      if (/emoji|avatar|gravatar|icon|badge|pixel/i.test(cls)) continue;
      const w = parseInt(img.getAttribute('width') || '0', 10);
      const h = parseInt(img.getAttribute('height') || '0', 10);
      if ((w && w < 80) || (h && h < 60)) continue;
      let src = img.getAttribute('data-src') || img.getAttribute('src') || '';
      if (!src && img.getAttribute('srcset')) src = img.getAttribute('srcset').split(',')[0].trim().split(' ')[0];
      if (!src || src.startsWith('data:')) continue;
      if (/\.svg(\?|$)/i.test(src)) continue;
      const u = absUrl(src, base);
      if (u) return u;
    }
    return '';
  }

  function toTime(s) {
    if (s == null || s === '') return 0;
    if (typeof s === 'number') return s < 1e12 ? s * 1000 : s;
    const t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  }

  function clip(s, n) {
    s = (s || '').trim();
    if (s.length <= n) return s;
    const cut = s.slice(0, n);
    const sp = cut.lastIndexOf(' ');
    return (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:!-]+$/, '') + '…';
  }

  function cleanUrl(u) {
    try {
      const x = new URL(u);
      [...x.searchParams.keys()].forEach((k) => { if (/^utm_|^ref$|^ref_src$/.test(k)) x.searchParams.delete(k); });
      x.hash = '';
      return x.href;
    } catch (e) {
      return u;
    }
  }

  function item(src, o) {
    const url = cleanUrl(o.url || '');
    return {
      id: src + '|' + url,
      src,
      title: (o.title || '').trim(),
      text: (o.text || '').trim(),
      url,
      date: o.date || 0,
      author: (o.author || '').trim(),
      image: o.image || '',
      video: !!o.video,
      stats: o.stats || null,
    };
  }

  function valid(list) {
    return list.filter((it) => it.url && /^https?:/.test(it.url) && (it.title || it.text));
  }

  // ------------------------------------------------------------ generic RSS / Atom

  function readEntries(text) {
    const doc = parseXML(text);
    const rootEl = doc.documentElement;
    const atom = rootEl.localName === 'feed';
    const nodes = atom ? kids(rootEl, 'entry') : kids(kid(rootEl, 'channel') || rootEl, 'item');
    const base = atom ? '' : txt(kid(kid(rootEl, 'channel'), 'link'));
    return nodes.map((n) => {
      let link = '';
      if (atom) {
        const links = kids(n, 'link');
        const alt = links.find((l) => (l.getAttribute('rel') || 'alternate') === 'alternate') || links[0];
        link = alt ? alt.getAttribute('href') || '' : '';
      } else {
        link = txt(kid(n, 'link'));
        const guid = kid(n, 'guid');
        if (!link && guid && guid.getAttribute('isPermaLink') !== 'false') link = txt(guid);
      }
      // the post body: content:encoded, Atom <content>, <description> or <summary>
      // (media:content also has the local name "content", but it holds a file, not the body)
      const body = kids(n, 'content').find((c) => !c.getAttribute('url') && !/mrss/.test(c.namespaceURI || ''));
      const html = txt(kid(n, 'encoded')) || txt(body) || txt(kid(n, 'description')) || txt(kid(n, 'summary'));
      const authorEl = kid(n, 'author');
      const author = txt(kid(n, 'creator')) || (authorEl ? (txt(kid(authorEl, 'name')) || txt(authorEl)) : '');
      // pictures and videos named outside the post body
      let image = '';
      let video = false;
      const thumb = deep(n, 'thumbnail');
      if (thumb && thumb.getAttribute('url')) image = thumb.getAttribute('url');
      const media = [...n.getElementsByTagNameNS('*', 'content')].filter((m) => m.getAttribute('url'));
      const enclosures = kids(n, 'enclosure');
      for (const m of media.concat(enclosures)) {
        const type = (m.getAttribute('type') || '').toLowerCase();
        const medium = (m.getAttribute('medium') || '').toLowerCase();
        const u = m.getAttribute('url');
        if (type.startsWith('video') || /\.(mp4|webm|mov)(\?|$)/i.test(u)) { video = true; continue; }
        if (!image && (type.startsWith('image') || (!type && medium === 'image'))) image = u;
      }
      return {
        node: n,
        title: htmlToText(txt(kid(n, 'title'))),
        url: absUrl(link, base) || link,
        date: toTime(txt(kid(n, 'published')) || txt(kid(n, 'updated')) || txt(kid(n, 'pubDate')) || txt(kid(n, 'date'))),
        author,
        html,
        image: absUrl(image, link) || '',
        video,
      };
    });
  }

  function parseFeed(text, src) {
    return valid(readEntries(text).map((e) => item(src, {
      title: e.title,
      text: clip(htmlToText(e.html), 240),
      url: e.url,
      date: e.date,
      author: e.author,
      image: e.image || firstImage(e.html, e.url),
      video: e.video,
    })));
  }

  // ------------------------------------------------------------ three.js forum (Discourse JSON)

  function parseDiscourse(text, src) {
    const data = JSON.parse(text);
    const base = 'https://discourse.threejs.org';
    const users = {};
    (data.users || []).forEach((u) => { users[u.id] = u; });
    const topics = (data.topic_list && data.topic_list.topics) || [];
    return valid(topics
      .filter((t) => !t.pinned && !t.pinned_globally && t.visible !== false && t.slug && t.id)
      .map((t) => {
        const posters = t.posters || [];
        const op = posters.find((p) => /original poster/i.test(p.description || '')) || posters[0];
        const user = op && users[op.user_id];
        const replies = Math.max(0, (t.posts_count || 1) - 1);
        return item(src, {
          title: htmlToText(t.title || t.fancy_title || ''),
          url: base + '/t/' + encodeURIComponent(t.slug) + '/' + t.id,
          date: toTime(t.created_at),
          author: user ? user.username : '',
          image: absUrl(t.image_url, base + '/'),
          stats: { likes: t.like_count || 0, replies },
        });
      }));
  }

  // ------------------------------------------------------------ Reddit (Atom)

  function parseReddit(text, src) {
    return valid(readEntries(text).map((e) => {
      const doc = parseHTML(e.html);
      const md = doc.querySelector('.md');
      const body = md ? htmlToText(md.innerHTML) : '';
      let image = e.image;
      if (!image) image = firstImage(e.html, e.url);
      const linkTo = [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href') || '').find((h) => /v\.redd\.it|youtube\.com|youtu\.be|streamable/i.test(h));
      // Reddit thumbnails come as small previews; ask for a bigger version when we can
      if (image && /preview\.redd\.it|external-preview\.redd\.it/.test(image)) image = image.replace(/&amp;/g, '&');
      return item(src, {
        title: e.title,
        text: clip(body, 240),
        url: e.url,
        date: e.date,
        author: e.author.replace(/^\/?u\//, 'u/'),
        image,
        video: e.video || !!linkTo,
      });
    }));
  }

  // ------------------------------------------------------------ Mastodon (RSS, no titles)

  function mastodonAuthor(link) {
    try {
      const u = new URL(link);
      const m = u.pathname.match(/\/@([^/]+)/) || u.pathname.match(/\/users\/([^/]+)/);
      if (!m) return u.host;
      return u.host === 'mastodon.social' ? '@' + m[1] : '@' + m[1] + '@' + u.host;
    } catch (e) {
      return '';
    }
  }

  function parseMastodon(text, src) {
    return valid(readEntries(text).map((e) => item(src, {
      title: '',
      text: clip(htmlToText(e.html), 420),
      url: e.url,
      date: e.date,
      author: e.author || mastodonAuthor(e.url),
      image: e.image || firstImage(e.html, e.url),
      video: e.video,
    })));
  }

  // ------------------------------------------------------------ Hacker News (Algolia JSON)

  const THREE_RE = /three(\.|\s|-)?js|react[\s-]?three|\br3f\b|threlte|tresjs/i;

  function parseHN(text, src) {
    const data = JSON.parse(text);
    return valid((data.hits || [])
      .filter((h) => h.title && THREE_RE.test([h.title, h.url, h.story_text].join(' ')))
      .map((h) => item(src, {
        title: h.title,
        text: clip(htmlToText(h.story_text || ''), 200),
        url: h.url || 'https://news.ycombinator.com/item?id=' + h.objectID,
        date: toTime(h.created_at_i || h.created_at),
        author: h.author,
        stats: { points: h.points || 0, comments: h.num_comments || 0, discuss: 'https://news.ycombinator.com/item?id=' + h.objectID },
      })));
  }

  // ------------------------------------------------------------ three.js releases (GitHub Atom)

  function parseReleases(text, src) {
    return valid(readEntries(text).map((e) => item(src, {
      title: 'three.js ' + e.title,
      text: clip(htmlToText(e.html), 200),
      url: e.url,
      date: e.date,
      author: 'mrdoob/three.js',
    })));
  }

  // ------------------------------------------------------------ Bluesky (JSON)

  function bskyMedia(embed) {
    if (!embed) return { image: '', video: false };
    const t = embed.$type || '';
    if (t.indexOf('images') >= 0 && embed.images && embed.images[0]) return { image: embed.images[0].thumb || embed.images[0].fullsize, video: false };
    if (t.indexOf('video') >= 0) return { image: embed.thumbnail || '', video: true };
    if (t.indexOf('external') >= 0 && embed.external) return { image: embed.external.thumb || '', video: false };
    if (t.indexOf('recordWithMedia') >= 0) return bskyMedia(embed.media);
    return { image: '', video: false };
  }

  function parseBluesky(text, src) {
    const data = JSON.parse(text);
    return valid((data.posts || []).map((p) => {
      const handle = (p.author && p.author.handle) || '';
      const rkey = (p.uri || '').split('/').pop();
      const m = bskyMedia(p.embed);
      return item(src, {
        title: '',
        text: clip((p.record && p.record.text) || '', 420),
        url: handle && rkey ? 'https://bsky.app/profile/' + handle + '/post/' + rkey : '',
        date: toTime((p.record && p.record.createdAt) || p.indexedAt),
        author: '@' + handle,
        image: m.image,
        video: m.video,
      });
    }));
  }

  // ------------------------------------------------------------ page pictures (og:image)

  function pagePicture(html, pageUrl) {
    const doc = parseHTML(html);
    const pick = (sel) => {
      const el = doc.querySelector(sel);
      return el ? absUrl(el.getAttribute('content') || el.getAttribute('href') || '', pageUrl) : '';
    };
    return pick('meta[property="og:image"]') || pick('meta[property="og:image:url"]') ||
      pick('meta[name="twitter:image"]') || pick('meta[name="twitter:image:src"]') || pick('link[rel="image_src"]');
  }

  const api = { SOURCES, BY_ID, parseFeed, parseDiscourse, parseReddit, parseMastodon, parseHN, parseReleases, parseBluesky, pagePicture, htmlToText, firstImage, clip, cleanUrl, THREE_RE };
  root.ThreeFeedSources = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
