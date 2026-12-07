// The Epiphany lesson's own kit: a set and two props, added to the shared ones in ../core.js (which stays unchanged).
// Loaded after core.js. Props are code-made (his rule allows that); every person, the creche figures included, is a
// plain grey stand-in until his own figures replace them.
(function (root) {
  "use strict";
  const { SETS, PROPS, Vox } = root.LessonCore;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = (x, y, z) => (((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 3, 83492791)) >>> 0) % 1000) / 1000;

  // ───────── the set: the Advent prayer corner at Christmastide ─────────
  // Same room, a front door on the left wall (for the chalk blessing) and a white runner in place of the violet one.
  SETS["epiphany-corner"] = function (THREE, scene) {
    const base = SETS["prayer-corner"](THREE, scene);
    scene.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x5b2d86) o.material.color.set("#f1e8d2"); });
    return {
      ...base,
      marks: {
        ...base.marks,
        door: { pos: [-3.14, 0, -1.5], face: Math.PI / 2 },          // on the left wall, facing into the room
        "door-front": { pos: [-2.72, 0, -2.15], face: -1.15 },       // where the dad stands to chalk it, beside the door
        "door-kid": { pos: [-2.0, 0, 0.05], face: -2.52 },         // where the child watches from
      },
      shots: {
        ...base.shots,
        creche: { pos: [-0.6, 1.5, 0.15], look: [0.2, 0.9, -1.45] },
        "creche-close": { pos: [-0.15, 1.3, -0.4], look: [0.2, 0.92, -1.45] },
        door: { pos: [-0.1, 1.7, 1.25], look: [-2.9, 1.3, -1.35] },
        "door-close": { pos: [-1.2, 1.7, -0.35], look: [-3.0, 1.8, -1.8] },
      },
    };
  };

  // ───────── a grey peg figure, the kind in a children's creche set ─────────
  // A stand-in like the people: his own figures replace these. Feet at y=0; `upper` bends at the waist to bow.
  function peg(THREE, h, color, crown) {
    const V = 0.011, group = new THREE.Group();
    group.rotation.order = "YXZ";                                       // turn to face, then lean forward
    const low = new Vox(), up = new Vox(), waist = Math.round(h * 0.45);
    const round = (x, z, r) => Math.hypot(x + 0.5, z + 0.5) <= r;
    for (let y = 0; y < h - 4; y++) for (let x = -3; x <= 2; x++) for (let z = -3; z <= 2; z++) {
      const r = 2.9 - (y / h) * 0.9;
      if (round(x, z, r)) (y < waist ? low : up).set(x, y - (y < waist ? 0 : waist), z, color);
    }
    for (let y = h - 4; y < h; y++) for (let x = -2; x <= 1; x++) for (let z = -2; z <= 1; z++) {
      if (round(x, z, 2.1)) up.set(x, y - waist, z, "#c5ccd4");
    }
    if (crown) for (let x = -2; x <= 1; x++) for (let z = -2; z <= 1; z++) {
      if (x === -2 || x === 1 || z === -2 || z === 1) up.set(x, h - waist, z, "#d9b24a");
      if ((x === -2 || x === 1) && (z === -2 || z === 1)) up.set(x, h - waist + 1, z, "#e9c766");
    }
    const lowM = low.mesh(THREE, V); group.add(lowM);
    const upper = new THREE.Group(); upper.position.y = waist * V; group.add(upper);
    upper.add(up.mesh(THREE, V));
    return { group, upper, height: h * V };
  }

  // ───────── the creche: a stable on the table, figures, the star, and three gifts to place ─────────
  // parts: magi (the wise men walk in from the end of the table), bow (they bow to the Child), star (over the stable)
  // places and spots: gift1 (gold), gift2 (frankincense), gift3 (myrrh), in front of the manger
  PROPS.creche = function (THREE, { glow, tint }) {
    const V = 0.02, group = new THREE.Group();
    const st = new Vox();
    const wood = tint("#7a5130", 0.08), dark = tint("#5a3a20", 0.07), straw = tint("#d9b768", 0.1);
    st.box(-16, 0, -14, 15, 0, -2, straw);                              // straw floor
    st.box(-16, 1, -14, 15, 17, -14, (x, y, z) => ((x + 16) % 6 === 0 ? "#5a3a20" : wood(x, y, z)));   // plank back wall
    st.box(-16, 1, -13, -16, 9, -4, wood); st.box(15, 1, -13, 15, 9, -4, wood);                       // low side walls
    for (const x of [-16, 15]) { st.box(x, 1, -3, x, 19, -3, dark); st.box(x, 1, -14, x, 19, -14, dark); }  // posts
    st.box(-16, 18, -14, 15, 19, -3, dark);                              // the beam the roof sits on
    for (let x = -19; x <= 18; x++) {                                    // a pitched roof
      const y = 20 + Math.round((18.5 - Math.abs(x + 0.5)) * 0.42);
      for (let z = -16; z <= 0; z++) st.set(x, y, z, hash(x, y, z) < 0.25 ? "#4b2f19" : "#6b4527");
    }
    // the manger, with hay
    st.box(-4, 1, -9, -4, 4, -9, dark); st.box(3, 1, -9, 3, 4, -9, dark); st.box(-4, 1, -6, -4, 4, -6, dark); st.box(3, 1, -6, 3, 4, -6, dark);
    st.box(-4, 4, -9, 3, 4, -6, wood); st.box(-4, 5, -9, 3, 6, -9, wood); st.box(-4, 5, -6, 3, 6, -6, wood);
    st.box(-4, 5, -8, -4, 6, -7, wood); st.box(3, 5, -8, 3, 6, -7, wood);
    st.box(-3, 5, -8, 2, 6, -7, straw);
    // the Child, a small grey stand-in in the manger
    st.box(-2, 7, -8, 1, 7, -7, "#b7bfc8"); st.box(2, 7, -8, 2, 8, -7, "#d3d9df");
    const stM = st.mesh(THREE, V); stM.position.set(-0.5 * V, 0, -0.5 * V); group.add(stM);

    // Mary and Joseph beside the manger (standing stand-ins), the three magi waiting at the end of the table
    const mary = peg(THREE, 13, "#9aa4af"); mary.group.position.set(-0.16, V, -0.16); mary.group.rotation.y = 0.5; group.add(mary.group);
    const joseph = peg(THREE, 16, "#7f8994"); joseph.group.position.set(0.17, V, -0.2); joseph.group.rotation.y = -0.5; group.add(joseph.group);
    const manger = new THREE.Vector3(0, 0, -0.15);
    const magi = [0, 1, 2].map((i) => {
      const p = peg(THREE, [16, 15, 14][i], ["#8c97a3", "#7d8893", "#96a0aa"][i], true);
      const from = [0.43 + i * 0.075, 0, 0.12 - i * 0.05], to = [0.2 + i * 0.08, 0, -0.02 + i * 0.075];
      group.add(p.group);
      return { ...p, from, to, i };
    });
    function placeMagi(k, b) {
      for (const m of magi) {
        const e = smooth(clamp(k * 1.15 - m.i * 0.07));                 // they set off one after another
        const x = lerp(m.from[0], m.to[0], e), z = lerp(m.from[2], m.to[2], e);
        const hop = e > 0 && e < 1 ? Math.abs(Math.sin(e * Math.PI * 7)) * 0.008 : 0;
        const kneel = m.i === 2 ? b * 0.035 : 0;
        m.group.position.set(x, hop - kneel, z);   // on the table, in front of the stable
        m.group.rotation.y = Math.atan2(manger.x - x, manger.z - z);
        m.upper.rotation.x = b * (m.i === 2 ? 0.25 : 0.55);
      }
    }
    let magiK = 0, bowK = 0;
    placeMagi(0, 0);

    // the star over the stable
    const star = new THREE.Group();
    const sv = new Vox();
    for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
      const a = Math.atan2(y, x), r = Math.hypot(x, y), spike = 2.2 + 2.8 * Math.pow(Math.abs(Math.cos(a * 2.5)), 6);
      if (r <= spike) sv.set(x, y, 0, r < 1.5 ? "#fffbe6" : "#ffd35c");
    }
    const sm = sv.mesh(THREE, 0.014, { mat: { emissive: new THREE.Color("#ffcf4a") }, shadow: false });
    sm.position.set(-0.007, -0.007, 0); star.add(sm);
    const halo = glow("#ffd77a", 0.42); halo.position.z = 0.01; star.add(halo);
    const starLight = new THREE.PointLight("#ffd98a", 0, 1.4, 2); star.add(starLight);
    star.position.set(0, 0.63, -0.12); group.add(star);

    // three gifts, each dropped in front of the manger by the build question
    const G = 0.008, places = {}, spots = {};
    const gifts = {
      gift1(v) {                                                         // gold: a little chest
        v.box(-3, 0, -2, 3, 3, 2, tint("#e0b23a", 0.08)); v.box(-3, 4, -2, 3, 5, 2, "#c9962a");
        v.box(-3, 2, -2, 3, 2, 2, "#a8781e"); v.set(0, 3, 3, "#7a5410"); v.box(-1, 6, -1, 1, 6, 1, "#ffe48a");
      },
      gift2(v) {                                                         // frankincense: a brass jar with a lid
        for (let y = 0; y <= 6; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
          const r = y < 1 ? 2.2 : y < 5 ? 3.2 : 2.2;
          if (Math.hypot(x, z) <= r) v.set(x, y, z, y === 5 ? "#9a7a2c" : tint("#c9a24a", 0.07)(x, y, z));
        }
        v.box(0, 7, 0, 0, 8, 0, "#9a7a2c");
        v.set(1, 10, 0, "#d8d2c8"); v.set(0, 11, 1, "#e2ddd4"); v.set(1, 12, 1, "#ece8e0");     // a wisp of smoke
      },
      gift3(v) {                                                         // myrrh: a dark flask with a stopper
        for (let y = 0; y <= 5; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
          const r = y < 1 ? 2.2 : y < 4 ? 2.9 : 2.0;
          if (Math.hypot(x, z) <= r) v.set(x, y, z, tint("#6b2f2a", 0.08)(x, y, z));
        }
        v.box(-1, 6, -1, 0, 8, 0, "#7d3a33"); v.box(-1, 9, -1, 0, 9, 0, "#c79a6a");
      },
    };
    const where = { gift1: [-0.1, 0.05], gift2: [0.0, 0.085], gift3: [0.1, 0.05] };
    for (const [k, draw] of Object.entries(gifts)) {
      const v = new Vox(); draw(v);
      const g = new THREE.Group(), m = v.mesh(THREE, G); m.position.set(-0.5 * G, 0, -0.5 * G); g.add(m);
      const [x, z] = where[k], baseY = 0;
      g.position.set(x, baseY, z); group.add(g);
      places[k] = {
        set(k2) {                                                        // drops in from above with a little bounce
          g.visible = k2 > 0.001;
          const e = smooth(k2);
          g.position.y = baseY + (1 - e) * 0.22 + Math.sin(clamp((k2 - 0.6) / 0.4) * Math.PI) * 0.02;
        },
      };
      const spot = new THREE.Object3D(); spot.position.set(x, baseY + 0.04, z); group.add(spot);
      spots[k] = spot;
    }
    spots.manger = new THREE.Object3D(); spots.manger.position.set(0, 0.16, -0.15); group.add(spots.manger);

    const parts = {
      magi: { fade: 3.5, set(k) { magiK = k; placeMagi(magiK, bowK); } },
      bow: { fade: 1.2, set(k) { bowK = k; placeMagi(magiK, bowK); } },
      star: {
        fade: 1.0,
        set(k, idle) {
          star.visible = k > 0.001;
          star.scale.setScalar(0.4 + 0.6 * smooth(k));
          sm.rotation.z = Math.sin(idle * 0.7) * 0.08;
          halo.material.uniforms.amt.value = k * (0.85 + Math.sin(idle * 2.3) * 0.12);
          starLight.intensity = k * 0.9;
        },
      },
    };
    const hits = { manger: new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.25), new THREE.MeshBasicMaterial({ visible: false })) };
    hits.manger.position.set(0, 0.12, -0.15); group.add(hits.manger);
    return { group, parts, hits, places, spots };
  };

  // ───────── the front door, and the chalk over it ─────────
  // part: chalk (the year and C+M+B written letter by letter over the door). hit and spot: lintel (where to tap).
  PROPS["house-door"] = function (THREE, { makeCanvas, spec }) {
    const group = new THREE.Group(), w = 0.9, h = 2.05;
    const add = (sx, sy, sz, color, x, y, z, o = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshLambertMaterial({ color, ...o }));
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
    };
    // the door: a stained panel door in a frame
    add(w, h, 0.04, "#6a4426", 0, h / 2, 0.04);
    for (const [x, y, ph] of [[-0.2, 1.48, 0.72], [0.2, 1.48, 0.72], [-0.2, 0.52, 0.72], [0.2, 0.52, 0.72]]) add(0.3, ph, 0.012, "#5a381e", x, y, 0.066);
    add(0.05, 0.05, 0.05, "#c9a24a", -0.34, 1.0, 0.085, { emissive: new THREE.Color("#3a2a10") });   // the knob, on the room side
    add(0.07, h + 0.07, 0.06, "#7a5130", -w / 2 - 0.035, (h + 0.07) / 2, 0.05);
    add(0.07, h + 0.07, 0.06, "#7a5130", w / 2 + 0.035, (h + 0.07) / 2, 0.05);
    // the lintel board over the door, where the blessing is chalked
    const lw = w + 0.24, lh = 0.24, ly = h + 0.07 + lh / 2;
    add(lw, lh, 0.06, "#5e3c21", 0, ly, 0.05);
    const W = 1024, H = Math.round((W * lh) / lw), cv = makeCanvas(W, H), c = cv.getContext("2d");
    const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.02, lh - 0.02), new THREE.MeshLambertMaterial({ map: tex, emissive: new THREE.Color("#2a2a2a"), emissiveMap: tex }));
    surf.position.set(0, ly, 0.081); surf.receiveShadow = true; group.add(surf);
    const yy = String(spec.year || new Date().getFullYear());
    const text = `${yy.slice(0, 2)} + C + M + B + ${yy.slice(2)}`;
    let drawn = -1;
    function chalk(n) {
      if (n === drawn) return;
      drawn = n;
      c.fillStyle = "#5e3c21"; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(0,0,0,${0.06 + hash(i, 3, 1) * 0.08})`; c.fillRect(0, hash(i, 1, 9) * H, W, 2 + hash(i, 2, 2) * 3); }   // grain
      c.fillStyle = "rgba(250,246,236,0.92)"; c.textAlign = "left"; c.textBaseline = "middle";
      const font = (px) => `800 ${px}px 'Baloo 2', 'Trebuchet MS', sans-serif`;
      c.font = font(150);
      const fit = Math.min(1, (W - 90) / Math.max(1, c.measureText(text).width));
      c.font = font(Math.floor(150 * fit));
      const full = c.measureText(text).width, x0 = (W - full) / 2, part = text.slice(0, n);
      c.fillText(part, x0, H / 2 + 8);
      if (n > 0 && n < text.length) { const x = x0 + c.measureText(part).width; c.fillRect(x + 6, H / 2 - 20, 14, 40); }   // the chalk tip
      tex.needsUpdate = true;
    }
    chalk(0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.1, lh + 0.25, 0.2), new THREE.MeshBasicMaterial({ visible: false }));
    lintel.position.set(0, ly, 0.1); group.add(lintel);
    const spot = new THREE.Object3D(); spot.position.set(0, ly, 0.1); group.add(spot);
    return {
      group,
      hits: { lintel },
      spots: { lintel: spot },
      parts: { chalk: { fade: 2.4, set(k) { chalk(Math.round(text.length * clamp(k))); } } },
    };
  };

  // ───────── small card icons for the gifts (used by the tray and the recap) ─────────
  root.LessonIcons = {
    "gift-gold"(c, x, y, s) {
      c.fillStyle = "#e0b23a"; c.fillRect(x - 12 * s, y - 2 * s, 24 * s, 16 * s);
      c.fillStyle = "#c9962a"; c.beginPath(); c.ellipse(x, y - 2 * s, 12 * s, 7 * s, 0, Math.PI, 0); c.fill();
      c.fillStyle = "#a8781e"; c.fillRect(x - 12 * s, y + 3 * s, 24 * s, 3 * s);
      c.fillStyle = "#7a5410"; c.fillRect(x - 2 * s, y, 4 * s, 6 * s);
    },
    "gift-incense"(c, x, y, s) {
      c.strokeStyle = "rgba(120,110,100,0.7)"; c.lineWidth = 2 * s; c.beginPath();
      c.moveTo(x, y - 12 * s); c.quadraticCurveTo(x + 6 * s, y - 18 * s, x, y - 24 * s); c.stroke();
      c.fillStyle = "#c9a24a"; c.beginPath(); c.ellipse(x, y + 5 * s, 11 * s, 10 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#9a7a2c"; c.fillRect(x - 8 * s, y - 7 * s, 16 * s, 4 * s); c.fillRect(x - 2 * s, y - 11 * s, 4 * s, 4 * s);
    },
    "gift-myrrh"(c, x, y, s) {
      c.fillStyle = "#6b2f2a"; c.beginPath(); c.ellipse(x, y + 6 * s, 10 * s, 9 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillRect(x - 4 * s, y - 10 * s, 8 * s, 10 * s);
      c.fillStyle = "#c79a6a"; c.fillRect(x - 5 * s, y - 15 * s, 10 * s, 5 * s);
      c.fillStyle = "rgba(255,255,255,0.25)"; c.fillRect(x - 6 * s, y + 2 * s, 3 * s, 7 * s);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
