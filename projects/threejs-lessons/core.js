// Lesson core: turns a lesson file into a timeline, and the timeline into a three.js scene at any moment t.
// Everything on screen is a pure function of t (plus `idle`, used only for flicker and breathing), so the player can
// pause for a child's tap, seek anywhere, and the MP4 export can step frame by frame and get the same picture.
// No DOM here: the same file runs in the browser and in node (headless tests). three.js r128 (Angelio's vendored copy).
(function (root) {
  "use strict";

  // ───────── little helpers ─────────
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  const hash = (x, y, z) => (((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 3, 83492791)) >>> 0) % 1000) / 1000;

  // ───────── 1. the timeline ─────────
  // Sections play one after another. A section lasts as long as its voice (or `hold` seconds). A section with an
  // `ask` plays its question, then waits for the child at `waitAt`; a right answer jumps the clock to `autoAt`, where
  // the outcome happens. A build question has one step per piece, each with its own wait. Played straight through
  // (or exported), the clock just runs past every wait, so the video shows the outcomes with no one there.
  /** His pose frames: one <body>-poses.vox per body (Angelio's docs/diorama-poses.md). point (10) is new, for hosts. */
  const POSES = { stand: 1, walk: [2, 3], kneel: 4, sit: 5, wave: 6, reach: 7, peek: 8, hold: 9, point: 10 };
  // The line shown with a question: its own `q:`, else the first sentence that asks something, else the last sentence.
  const askLine = (say) => {
    const ss = String(say || "").match(/[^.!?]+[.!?]+/g) || [String(say || "")];
    return (ss.find((x) => x.includes("?")) || ss[ss.length - 1]).trim();
  };

  /** A section with `recap: all` is followed by every earlier question again (each ask's `recap:` block). */
  function expand(lesson) {
    const out = [], withRecap = lesson.sections.filter((s) => s.ask && s.ask.recap);
    for (const s of lesson.sections) {
      out.push(s);
      if (s.recap !== "all") continue;
      withRecap.forEach((q) => {
        const r = q.ask.recap, own = q.ask.choose ? q.ask : {};
        out.push({
          id: `${q.id}-recap`, say: r.say, q: r.q, words: r.words, audio: r.audio, dur: r.dur, recapOf: q.id, cues: r.cues,
          ask: { choose: r.choose || own.choose, answer: r.answer ?? own.answer, auto: r.auto ?? 1.4, hold: r.hold ?? 1.8 },
        });
      });
    }
    return out;
  }

  function compile(lesson) {
    const sections = [], cues = [], asks = [];
    const castNames = Object.keys((lesson.stage && lesson.stage.cast) || {});
    let t = 0, recapAt = null;
    for (const s of expand(lesson)) {
      const words = (s.words || []).map(([a, b, w]) => [t + a, t + b, w]);
      const lastWord = s.words && s.words.length ? s.words[s.words.length - 1][1] : 0;
      const spoken = s.say ? Math.max(lastWord + 0.35, (s.dur || 0) + 0.1) : 0;
      const A = s.ask;
      const kind = !A ? null : A.tap ? "tap" : A.build ? "build" : A.write ? "teach" : "choose";
      const n = kind === "build" ? A.build.length : 1;
      const auto = A ? A.auto ?? 1.5 : 0, gap = A ? A.gap ?? 1.2 : 0;
      const dur = A ? spoken + auto + (n - 1) * gap + (A.hold ?? 3) : Math.max(spoken + (s.pad ?? 0.5), s.hold ?? 0);
      const sec = { id: s.id, t0: t, t1: t + dur, words, spoken, audio: s.audio, say: s.say, quote: s.quote, src: s, recapOf: s.recapOf };
      if (s.recap === "all") recapAt = t;
      if (A) {
        const steps = [];
        for (let i = 0; i < n; i++) {
          const autoAt = Math.min(t + spoken + auto + i * gap, sec.t1 - 0.3);
          steps.push({ i, id: `${s.id}#${i}`, section: s.id, waitAt: i ? autoAt - gap * 0.45 : t + spoken, autoAt });
        }
        const choices = (A.choose || []).map((c, i) => {
          const o = typeof c === "string" ? { text: c } : { ...c };
          o.right = i + 1 === A.answer; o.at = findAt(o.say || o.text, sec);
          return o;
        });
        if ((kind === "choose" || kind === "teach") && !choices.some((c) => c.right)) throw new Error(`Question "${s.id}": answer must be a number from 1 to ${choices.length}.`);
        const tray = kind === "build" ? Object.entries(A.tray).map(([id, p]) => ({ id, ...p })) : [];
        const a = { ...A, kind, section: s.id, steps, waitAt: steps[0].waitAt, autoAt: steps[n - 1].autoAt, choices, tray,
          recapOf: s.recapOf, t0: sec.t0, t1: sec.t1, q: A.q || s.q || askLine(s.say) };
        sec.ask = a; asks.push(a);
        if (A.sound !== "none") steps.forEach((st) => cues.push({ chime: kind === "build" ? 0.75 : 1, t: st.autoAt, from: s.id }));
        if (kind === "build") A.build.forEach((b, i) => cues.push({ place: b.slot, t: steps[i].autoAt, from: s.id }));
        if (kind === "teach") cues.push({ write: A.write, text: choices.find((c) => c.right).text, t: a.autoAt, from: s.id });
        if (A.then) cues.push({ ...A.then, t: a.autoAt, from: s.id });
      }
      for (const c of s.cues || []) cues.push({ ...c, t: resolveAt(c.at, sec), from: s.id });
      sections.push(sec);
      t += dur;
    }
    for (const c of cues) for (const name of castNames) {
      const v = c[name];
      if (typeof v === "string" && !(v in POSES)) throw new Error(`"${name}: ${v}" in section "${c.from}": the poses are ${Object.keys(POSES).join(", ")}.`);
    }
    cues.sort((a, b) => a.t - b.t);
    return { lesson, sections, cues, asks, duration: t, recapAt };
  }

  /** `at:` is seconds into the section, "end", or a phrase from the voice (its first word's time). */
  function resolveAt(at, sec) {
    if (at == null || at === 0 || at === "start") return sec.t0;
    if (typeof at === "number") return sec.t0 + at;
    if (at === "end") return sec.t1 - 0.05;
    const found = findAt(at, sec);
    if (found == null) throw new Error(`Section "${sec.id}": I can't find "${at}" in the voice.`);
    return found;
  }
  function findAt(phrase, sec) {
    const want = norm(phrase).split(" ").filter(Boolean);
    const got = sec.words.map((w) => norm(w[2]));
    for (let i = 0; want.length && i + want.length <= got.length; i++) {
      if (want.every((w, j) => got[i + j] === w)) return sec.words[i][0];
    }
    return null;
  }

  // ───────── 2. the kit: a voxel sculptor ─────────
  class Vox {
    constructor() { this.m = new Map(); }
    set(x, y, z, c) { this.m.set(`${x},${y},${z}`, [x, y, z, typeof c === "function" ? c(x, y, z) : c]); }
    box(x0, y0, z0, x1, y1, z1, c) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, c); }
    mesh(THREE, size, opts = {}) {
      const list = [...this.m.values()];
      const geo = new THREE.BoxGeometry(size, size, size);
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, ...opts.mat });
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      const m4 = new THREE.Matrix4(), col = new THREE.Color();
      list.forEach(([x, y, z, c], i) => {
        m4.makeTranslation((x + 0.5) * size, (y + 0.5) * size, (z + 0.5) * size);
        mesh.setMatrixAt(i, m4);
        mesh.setColorAt(i, col.set(c));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
      return mesh;
    }
  }
  const tint = (hex, amt) => (x, y, z) => {
    const n = parseInt(hex.slice(1), 16), k = 1 + (hash(x, y, z) - 0.5) * 2 * amt;
    const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0");
    return "#" + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
  };

  // ───────── 3. the stage ─────────
  /** opts.makeCanvas(w, h): a 2D canvas for the class board and pictures (the browser's by default; node passes one).
   *  opts.images: { name: image or canvas } for the lesson's real pictures (missing ones show a "your picture" card). */
  function buildStage(THREE, lesson, opts = {}) {
    const tl = compile(lesson);
    const makeCanvas = opts.makeCanvas || ((w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; });
    const images = opts.images || {};
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#120c1e");
    scene.fog = new THREE.Fog("#120c1e", 7, 14);
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 40);
    const set = SETS[lesson.stage.set](THREE, scene);
    const glowMats = [];
    const glow = (color, size) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(color) }, amt: { value: 1 } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform vec3 color; uniform float amt; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float a = pow(max(0.0,1.0-d),2.2)*amt; gl_FragColor = vec4(color*a, a); }",
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      glowMats.push(mat);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      m.userData.billboard = true;
      return m;
    };

    // props from the kit
    const props = {};
    for (const [name, p] of Object.entries(lesson.stage.props || {})) {
      const built = PROPS[p.kit](THREE, { glow, Vox, tint, makeCanvas, spec: p });
      const mark = set.marks[p.mark];
      built.group.position.set(...mark.pos);
      built.group.rotation.y = mark.face ?? 0;
      scene.add(built.group);
      props[name] = { ...built, spec: p };
    }
    // the cast: his characters. Stand-ins are built here only until his <body>-poses.vox files are loaded instead.
    const cast = {};
    for (const [name, c] of Object.entries(lesson.stage.cast || {})) {
      const fig = (opts.figures && opts.figures[name]) || standIn(THREE, /^child/.test(c.body) ? 0.68 : 1, name);
      const mark = set.marks[c.mark];
      fig.group.position.set(...mark.pos);
      fig.group.rotation.y = mark.face ?? 0;
      scene.add(fig.group);
      cast[name] = { ...fig, spec: c, home: c.mark };
    }

    // the parts a cue can turn on: "wreath.candle1", "window.dawn"
    const parts = {};
    for (const [name, p] of Object.entries(props)) for (const [k, v] of Object.entries(p.parts || {})) parts[`${name}.${k}`] = v;
    for (const [k, v] of Object.entries(set.parts || {})) parts[k] = v;

    function shot(name) {
      if (set.shots[name]) return set.shots[name];
      throw new Error(`No camera shot "${name}" in this set.`);
    }

    /** Where each actor is at time t, and its pose: walks are worked out from their cues, in order. */
    function actorAt(name, t) {
      const a = cast[name];
      let pos = set.marks[a.home].pos.slice(), face = set.marks[a.home].face ?? 0, pose = a.spec.pose || "stand", prev = pose, poseAt = -9, walk = null;
      for (const c of tl.cues) {
        if (c.t > t) break;
        const v = c[name];
        if (v == null) continue;
        if (typeof v === "string") { prev = pose; pose = v; poseAt = c.t; continue; }
        if (v.walk) {
          const to = set.marks[v.walk], from = pos;
          const dist = Math.hypot(to.pos[0] - from[0], to.pos[2] - from[2]);
          const dur = dist / (v.speed ?? 0.85);
          const k = clamp((t - c.t) / dur);
          const heading = Math.atan2(to.pos[0] - from[0], to.pos[2] - from[2]);
          if (k < 1) { walk = { phase: (t - c.t) * 6.5 }; face = heading; pos = [lerp(from[0], to.pos[0], k), 0, lerp(from[2], to.pos[2], k)]; }
          else { pos = to.pos.slice(); face = to.face ?? heading; }
        }
      }
      return { pos, face, pose, prev, poseAt, walk };
    }

    /** Everything that depends on t (and only on t). */
    function state(t) {
      const st = { t, camFrom: null, camTo: null, camK: 1, shown: {}, on: {}, placed: {}, written: {}, pictures: {}, card: null, section: null, ask: null };
      let camPrev = null, camCur = null;
      for (const c of tl.cues) {
        if (c.t > t) break;
        if (c.camera) { camPrev = camCur; camCur = c; }
        if (c.show) for (const n of [].concat(c.show)) st.shown[n] = c.t;
        if (c.hide) for (const n of [].concat(c.hide)) st.shown[n] = -c.t;
        if (c.light) st.on[c.light] = c.t;
        if (c.unlight) delete st.on[c.unlight];
        if (c.place) st.placed[c.place] = c.t;
        if (c.write) st.written[c.write] = { t: c.t, text: c.text };
        if (c.picture) st.pictures[c.picture] = { image: c.image, t: c.t };
        if (c.card) st.card = c.card === "none" ? { off: c.t, was: st.card }
          : typeof c.card === "object" ? { kind: "image", ...c.card, at: c.t, from: c.from } : { kind: c.card, at: c.t, from: c.from };
      }
      st.camTo = camCur ? camCur.camera : "wide";
      st.camFrom = camPrev ? camPrev.camera : st.camTo;
      st.camK = camCur ? smooth((t - camCur.t) / (camCur.ease ?? (camPrev ? 1.4 : 0.01))) : 1;
      st.section = tl.sections.find((s) => t >= s.t0 && t < s.t1) || tl.sections[tl.sections.length - 1];
      st.ask = st.section.ask || null;
      return st;
    }

    const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    function update(t, idle = t) {
      const st = state(t);
      // camera: ease from the last shot to this one
      const A = shot(st.camFrom), B = shot(st.camTo), k = st.camK;
      camera.position.copy(tmpA.fromArray(A.pos).lerp(tmpB.fromArray(B.pos), k));
      const look = tmpA.fromArray(A.look).lerp(tmpB.fromArray(B.look), k);
      // a slow drift so held shots breathe (a pure function of t)
      camera.position.x += Math.sin(t * 0.21) * 0.03; camera.position.y += Math.sin(t * 0.17) * 0.015;
      camera.lookAt(look);
      // props appearing (a little pop) or hidden, pieces placed, the board written, pictures shown
      for (const [name, p] of Object.entries(props)) {
        const at = st.shown[name];
        if (p.spec.hidden) {
          const k = at != null && at >= 0 ? clamp((t - at) / 0.6) : 0;
          p.group.visible = k > 0;
          p.group.scale.setScalar(0.3 + 0.7 * smooth(k) + Math.sin(k * Math.PI) * 0.15);
        } else p.group.visible = !(at != null && at < 0);
        if (p.places) for (const [k, pl] of Object.entries(p.places)) {
          const when = st.placed[`${name}.${k}`];
          pl.set(p.spec.start === "empty" ? (when != null ? clamp((t - when) / 0.5) : 0) : 1);
        }
        if (p.write) { const w = st.written[name]; p.write(w ? w.text : "", w ? clamp((t - w.t - 0.2) / (w.text.length / 22)) : 0); }
        if (p.picture) { const pc = st.pictures[name] || (p.spec.image ? { image: p.spec.image, t: -9 } : null); p.picture(pc ? images[pc.image] || null : null, pc ? pc.image : null); }
        if (p.tick) p.tick(t, idle);
      }
      // parts switched on (candles, dawn light…), each with its own fade
      for (const [key, part] of Object.entries(parts)) part.set(st.on[key] != null ? clamp((t - st.on[key]) / (part.fade ?? 0.5)) : 0, idle);
      // people: hidden ones pop in when shown
      for (const [name, a] of Object.entries(cast)) {
        const at = st.shown[name];
        let vis = 1;
        if (a.spec.hidden) vis = at != null && at >= 0 ? clamp((t - at) / 0.45) : 0;
        else if (at != null && at < 0) vis = 0;
        a.group.visible = vis > 0;
        const s = actorAt(name, t);
        a.group.position.set(s.pos[0], 0, s.pos[2]);
        a.group.rotation.y = s.face;
        a.group.scale.setScalar(vis < 1 ? 0.5 + 0.5 * smooth(vis) : 1);
        a.pose(s.pose, clamp((t - s.poseAt) / 0.35), s.walk, idle, s.prev);
      }
      // glows always face the camera
      scene.traverse((o) => { if (o.userData.billboard) o.quaternion.copy(camera.quaternion); });
      if (set.tick) set.tick(t, idle);
      return st;
    }

    /** What a tap can hit: "wreath.candle1" → its (generous) hit box. */
    function target(key) {
      const [prop, part] = key.split(".");
      return props[prop] && props[prop].hits && props[prop].hits[part];
    }
    /** A point in the scene for the overlay: where to draw a label or a hint ring. */
    function anchor(key) {
      if (cast[key]) return cast[key].head.getWorldPosition(new THREE.Vector3());
      const [prop, part] = key.split(".");
      const spot = props[prop] && props[prop].spots && props[prop].spots[part];
      if (spot) return spot.getWorldPosition(new THREE.Vector3());
      const hit = target(key);
      if (hit) return hit.getWorldPosition(new THREE.Vector3());
      return null;
    }

    return { THREE, scene, camera, timeline: tl, update, state, target, anchor, cast, props, glowMats, images };
  }

  // ───────── 4. a stand-in person (until his <body>-poses.vox is loaded) ─────────
  // A plain grey mannequin built from voxels, the size of his characters, with his pose frames' names. His file swaps
  // whole frames (stand = 1, walk = 2 and 3 in turn, … point = 10); the stand-in eases between them instead.
  function standIn(THREE, scale, name) {
    const V = 0.062 * scale;
    const group = new THREE.Group();
    const body = new Vox(), lArm = new Vox(), rArm = new Vox(), head = new Vox(), lLeg = new Vox(), rLeg = new Vox();
    const grey = tint("#8c97a3", 0.06), dark = tint("#5d6670", 0.06), light = tint("#c5ccd4", 0.04);
    // feet at y=0; 28 voxels tall at scale 1 (about 1.74 m)
    lLeg.box(-3, -12, -1, -1, -1, 1, dark); rLeg.box(1, -12, -1, 3, -1, 1, dark);
    body.box(-3, 0, -2, 3, 9, 2, grey);
    body.box(-1, 10, -1, 1, 10, 1, light);
    head.box(-3, 0, -3, 3, 5, 3, light);
    head.set(-1, 3, 3, "#2a2f36"); head.set(1, 3, 3, "#2a2f36");
    lArm.box(-1, -10, -1, 0, 0, 0, grey); rArm.box(0, -10, -1, 1, 0, 0, grey);
    const hips = new THREE.Group(); group.add(hips);                 // everything above the legs hangs from the hips
    const part = (vx, parent, x, y) => { const g = new THREE.Group(); g.add(vx.mesh(THREE, V)); g.position.set(x * V, y * V, 0); parent.add(g); return g; };
    hips.position.y = 12 * V;
    const torso = new THREE.Group(); hips.add(torso);
    const bodyG = part(body, torso, 0, 0);
    const legL = part(lLeg, hips, 0, 0), legR = part(rLeg, hips, 0, 0);
    const armL = part(lArm, torso, -4, 9), armR = part(rArm, torso, 4, 9);
    const headG = part(head, torso, 0, 11);
    const headTop = new THREE.Object3D(); headTop.position.set(0, 7 * V, 0); headG.add(headTop);
    // each pose: [right arm x, right arm z], [left arm x, left arm z], lean forward, hips down (voxels), legs x
    const P = (idle) => ({
      stand: [[0, -0.06], [0, 0.06], 0, 0, 0],
      point: [[-1.0, 0.8], [0, 0.06], 0, 0, 0],
      wave: [[-2.6, 0.35 + Math.sin(idle * 7) * 0.35], [0, 0.06], 0, 0, 0],
      reach: [[-2.0, 0.1], [-0.3, 0.06], 0.12, 0, 0],
      peek: [[-2.5, 0.95], [0, 0.06], 0.28, 0, 0],
      hold: [[-1.25, 0.2], [-1.25, -0.2], 0, 0, 0],
      sit: [[-0.6, -0.1], [-0.6, 0.1], 0, 10.5, -Math.PI / 2],
      kneel: [[-0.25, -0.06], [-0.25, 0.06], 0, 5.5, 1.15],
    });
    function pose(name, k, walk, idle, prev) {
      const all = P(idle), A = all[prev] || all.stand, B = all[name] || all.stand, e = smooth(k);
      const L = (i, j) => lerp(j == null ? A[i] : A[i][j], j == null ? B[i] : B[i][j], e);
      const breathe = Math.sin(idle * 1.9 + scale * 3) * 0.012;
      bodyG.scale.y = 1 + breathe;
      armR.rotation.x = L(0, 0); armR.rotation.z = L(0, 1);
      armL.rotation.x = L(1, 0); armL.rotation.z = L(1, 1);
      torso.rotation.x = L(2);
      hips.position.y = (12 - L(3)) * V;
      legL.rotation.x = legR.rotation.x = L(4);
      if (name === "kneel") legR.rotation.x = lerp(A[4], 0.25, e);         // one knee up
      if (walk) {                                                        // frames 2 and 3, in turn
        const s = Math.sin(walk.phase) * 0.5;
        legL.rotation.x = s; legR.rotation.x = -s;
        armL.rotation.x = -s * 0.9; if (name === "stand") armR.rotation.x = s * 0.9;
      }
    }
    return { group, pose, head: headTop, standIn: true, label: name };
  }

  // ───────── 5. sets ─────────
  const SETS = {
    // A family prayer corner at night: plank floor, a window on the back wall, a table for the wreath, a lectern.
    "prayer-corner"(THREE, scene) {
      const box = (w, h, d, color, x, y, z, o = {}) => {
        const { cast, ...mo } = o;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, ...mo }));
        m.position.set(x, y, z); m.castShadow = cast ?? true; m.receiveShadow = true; scene.add(m); return m;
      };
      // floor planks
      for (let i = 0; i < 24; i++) {
        const c = ["#6b4528", "#734b2b", "#5f3d23", "#7a5130"][i % 4];
        box(0.26, 0.04, 6, c, -3.1 + i * 0.27, -0.02, 0, { cast: false });
      }
      // walls: back wall with a window opening, left wall, a darker skirting
      const wall = "#d9c9b0", wx = 1.55, ww = 1.0, wy = 1.0, wh = 1.25;
      box(wx - ww / 2 + 3.2, 3.2, 0.12, wall, (-3.2 + wx - ww / 2) / 2, 1.6, -2.56);
      box(3.2 - (wx + ww / 2), 3.2, 0.12, wall, (wx + ww / 2 + 3.2) / 2, 1.6, -2.56);
      box(ww, wy, 0.12, wall, wx, wy / 2, -2.56);
      box(ww, 3.2 - wy - wh, 0.12, wall, wx, wy + wh + (3.2 - wy - wh) / 2, -2.56);
      box(0.12, 3.2, 5.2, "#cfbea4", -3.2, 1.6, 0);
      box(0.12, 3.2, 5.2, "#cfbea4", 3.2, 1.6, 0, { cast: false });
      box(6.4, 0.14, 0.05, "#4a2f1c", 0, 0.07, -2.49);
      box(0.05, 0.14, 5.2, "#4a2f1c", -3.13, 0.07, 0);
      // window frame, sill and the sky behind it (night that can turn to dawn)
      box(ww + 0.12, 0.08, 0.2, "#efe6d4", wx, wy - 0.02, -2.46);
      box(ww + 0.12, 0.06, 0.16, "#efe6d4", wx, wy + wh, -2.5);
      box(0.06, wh, 0.16, "#efe6d4", wx - ww / 2, wy + wh / 2, -2.5);
      box(0.06, wh, 0.16, "#efe6d4", wx + ww / 2, wy + wh / 2, -2.5);
      box(0.04, wh, 0.08, "#efe6d4", wx, wy + wh / 2, -2.52);
      box(ww, 0.04, 0.08, "#efe6d4", wx, wy + wh * 0.55, -2.52);
      const skyMat = new THREE.ShaderMaterial({
        uniforms: { dawn: { value: 0 } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `uniform float dawn; varying vec2 vUv;
          void main(){ vec3 nTop = vec3(0.04,0.05,0.16), nLow = vec3(0.13,0.12,0.33);
            vec3 dTop = vec3(0.30,0.34,0.62), dLow = vec3(1.0,0.62,0.42);
            vec3 c = mix(mix(nLow,nTop,vUv.y), mix(dLow,dTop,pow(vUv.y,0.8)), dawn); gl_FragColor = vec4(c,1.0); }`,
      });
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), skyMat);
      sky.position.set(wx, wy + wh / 2, -3.4); scene.add(sky);
      // little stars outside
      const stars = new Vox();
      for (let i = 0; i < 26; i++) stars.set(Math.floor(hash(i, 1, 2) * 40) - 20, Math.floor(hash(i, 5, 9) * 30), 0, "#fff6d8");
      const starMesh = stars.mesh(THREE, 0.018, { mat: { emissive: new THREE.Color("#fff6d8") }, shadow: false });
      starMesh.position.set(wx, wy + 0.25, -3.3); scene.add(starMesh);
      // table with an Advent-purple runner
      box(1.3, 0.06, 0.75, "#8a5a32", 0.2, 0.74, -1.45);
      for (const [x, z] of [[-0.38, -1.75], [0.78, -1.75], [-0.38, -1.15], [0.78, -1.15]]) box(0.06, 0.72, 0.06, "#6e4526", x, 0.36, z);
      box(0.42, 0.012, 0.8, "#5b2d86", 0.2, 0.776, -1.45, { cast: false });
      box(0.42, 0.25, 0.012, "#5b2d86", 0.2, 0.66, -1.06, { cast: false });
      // lectern with an open book
      box(0.1, 1.0, 0.1, "#6e4526", -1.55, 0.5, -0.85);
      box(0.5, 0.05, 0.4, "#6e4526", -1.55, 0.03, -0.85);
      const top = box(0.56, 0.05, 0.42, "#8a5a32", -1.55, 1.05, -0.85); top.rotation.x = 0.35;
      const page = (x) => { const p = box(0.22, 0.02, 0.3, "#f4ecd8", -1.55 + x, 1.09, -0.84); p.rotation.x = 0.35; p.rotation.z = x > 0 ? -0.05 : 0.05; };
      page(-0.115); page(0.115);
      const ribbon = box(0.015, 0.005, 0.22, "#b8262f", -1.53, 1.1, -0.7, { cast: false }); ribbon.rotation.x = 0.6;
      // a bookshelf on the left wall
      box(0.32, 1.5, 1.0, "#5c3a21", -2.96, 0.75, 0.9);
      const bookC = ["#2f5d8a", "#8c2f2f", "#d0a24a", "#3f6b3a", "#6a3d8a", "#c9c2b0"];
      for (let row = 0; row < 3; row++) {
        box(0.3, 0.03, 0.96, "#4a2f1c", -2.92, 0.32 + row * 0.42, 0.9);
        let z = 0.45;
        for (let i = 0; z < 1.32; i++) {
          const w = 0.05 + hash(i, row, 3) * 0.04, h = 0.22 + hash(row, i, 7) * 0.1;
          box(0.2, h, w, bookC[(i * 3 + row) % bookC.length], -2.88, 0.335 + row * 0.42 + h / 2, z, { cast: false });
          z += w + 0.008;
        }
      }
      // a wooden cross on the back wall, a round rug, a floor lamp
      box(0.07, 0.55, 0.04, "#7a4b28", -0.55, 2.05, -2.48); box(0.34, 0.07, 0.04, "#7a4b28", -0.55, 2.17, -2.48);
      const rug = new Vox();
      for (let x = -14; x <= 14; x++) for (let z = -9; z <= 9; z++) {
        const r = Math.hypot(x / 14, z / 9);
        if (r <= 1) rug.set(x, 0, z, r > 0.86 ? "#7d2f3f" : r > 0.7 ? "#e2c27a" : tint("#a8455a", 0.05));
      }
      const rugM = rug.mesh(THREE, 0.06, { shadow: false }); rugM.scale.y = 0.15; rugM.position.set(0.9, 0, 0.55); scene.add(rugM);
      box(0.05, 1.5, 0.05, "#2e2a26", 2.55, 0.75, -1.9); box(0.3, 0.05, 0.3, "#2e2a26", 2.55, 0.03, -1.9);
      box(0.42, 0.28, 0.42, "#f2d7a1", 2.55, 1.58, -1.9, { emissive: new THREE.Color("#a8742c"), cast: false });

      // light: warm lamp, a little moonlight through the window, soft fill
      scene.add(new THREE.HemisphereLight("#ffd9b8", "#2a1a2e", 0.42));
      const lamp = new THREE.PointLight("#ffc07a", 1.0, 6, 1.6); lamp.position.set(2.45, 1.55, -1.7); scene.add(lamp);
      const key = new THREE.DirectionalLight("#ffd2a0", 0.42);
      key.position.set(2.5, 3.2, 2.0); key.target.position.set(-0.6, 0.6, -1.2);
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 10 });
      key.shadow.bias = -0.002; key.shadow.normalBias = 0.02;
      scene.add(key, key.target);
      const moon = new THREE.DirectionalLight("#8fa2ff", 0.18); moon.position.set(1.5, 2.5, -4); scene.add(moon);

      return {
        marks: {
          "lectern-side": { pos: [-2.1, 0, -0.9], face: 0.6 },
          rug: { pos: [1.15, 0, 0.75], face: -0.3 },
          "table-front": { pos: [0.95, 0, -0.95], face: -2.75 },
          table: { pos: [0.2, 0.78, -1.45] },
          window: { pos: [wx, wy + 0.82, -2.85] },
          icon: { pos: [0.22, 1.66, -2.49] },
          board: { pos: [2.62, 0, 0.35], face: -Math.PI / 2 },
          "board-side": { pos: [2.2, 0, 1.12], face: -2.2 },
          "class-a": { pos: [1.15, 0, 0.85], face: 1.9 },
          "class-b": { pos: [1.1, 0, 0.05], face: 1.38 },
        },
        shots: {
          wide: { pos: [0.7, 1.85, 3.7], look: [-0.3, 0.95, -1.1] },
          dad: { pos: [-1.0, 1.6, 0.95], look: [-1.85, 1.35, -0.85] },
          lectern: { pos: [-0.75, 1.8, 0.95], look: [-1.8, 1.25, -0.9] },
          window: { pos: [0.75, 1.35, 0.55], look: [1.5, 1.65, -2.6] },
          wreath: { pos: [-0.6, 1.5, 0.15], look: [0.2, 0.84, -1.45] },
          "wreath-close": { pos: [-0.2, 1.36, -0.3], look: [0.18, 0.93, -1.45] },
          end: { pos: [0.2, 2.15, 4.2], look: [-0.1, 0.9, -1.2] },
          icon: { pos: [0.1, 1.55, -0.85], look: [0.22, 1.5, -2.5] },
          class: { pos: [-0.2, 1.75, 2.4], look: [2.3, 0.75, 0.2] },
          board: { pos: [1.3, 1.45, -0.6], look: [2.62, 1.0, 0.65] },
        },
        parts: {
          "window.dawn": {
            fade: 2.5,
            set(k) { skyMat.uniforms.dawn.value = k * 0.85; moon.color.set("#8fa2ff").lerp(new THREE.Color("#ffb38a"), k); moon.intensity = 0.18 + k * 0.35; },
          },
        },
        tick(t, idle) { lamp.intensity = 1.0 + Math.sin(idle * 2.3) * 0.02; },
      };
    },
  };

  // ───────── 6. props ─────────
  const PROPS = {
    // An Advent wreath: fir ring with berries, three purple candles and one rose one. candle1..4 can be lit, and
    // placed (`start: empty` leaves the four brass holders bare until a build question puts each candle in).
    "advent-wreath"(THREE, { glow, Vox, tint }) {
      const V = 0.026, group = new THREE.Group();
      const ring = new Vox();
      const R = 8.2, r = 2.6;
      for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) for (let y = 0; y <= 5; y++) {
        if (Math.hypot(Math.hypot(x, z) - R, (y - 1.6) * 1.15) <= r) {
          const h = hash(x, y, z);
          ring.set(x, y, z, h < 0.06 ? "#d63a3a" : h < 0.4 ? "#1f6b34" : h < 0.7 ? "#2b8741" : "#175a2a");
        }
      }
      // a purple bow at the front
      ring.box(-2, 3, 10, 2, 4, 11, "#6a35a0"); ring.set(-3, 4, 11, "#7d45b8"); ring.set(3, 4, 11, "#7d45b8"); ring.box(-1, 1, 11, -1, 2, 11, "#6a35a0"); ring.box(1, 1, 11, 1, 2, 11, "#6a35a0");
      const angles = [-Math.PI * 0.25, -Math.PI * 0.75, Math.PI * 0.75, Math.PI * 0.25]; // candle1 front left, then round
      for (const a of angles) {                                          // a brass holder under each candle
        const cx = Math.round(Math.sin(a) * R), cz = Math.round(Math.cos(a) * R);
        ring.box(cx - 2, 3, cz - 2, cx + 1, 3, cz + 1, (x, y, z) => (hash(x, y, z) < 0.5 ? "#c9a24a" : "#b08a3a"));
        for (let x = cx - 2; x <= cx + 1; x++) for (let z = cz - 2; z <= cz + 1; z++) for (let y = 4; y <= 6; y++) ring.m.delete(`${x},${y},${z}`);
      }
      const ringM = ring.mesh(THREE, V); ringM.position.set(-0.5 * V, 0, -0.5 * V); group.add(ringM);
      const parts = {}, hits = {}, places = {}, spots = {};
      const colors = ["#6a2fa3", "#6a2fa3", "#e58fb5", "#6a2fa3"];
      angles.forEach((a, i) => {
        const cg = new THREE.Group();
        const c = new Vox();
        c.box(-1, 0, -1, 0, 8, 0, tint(colors[i], 0.05));
        c.set(-1, 9, -1, "#3a2a20");
        const cm = c.mesh(THREE, V); cg.add(cm);
        const baseY = 4 * V;
        cg.position.set(Math.sin(a) * R * V, baseY, Math.cos(a) * R * V);
        group.add(cg);
        places[`candle${i + 1}`] = {
          set(k) {                                                         // drops in from above with a little bounce
            cg.visible = k > 0.001;
            const e = smooth(k);
            cg.position.y = baseY + (1 - e) * 0.3 + Math.sin(clamp((k - 0.6) / 0.4) * Math.PI) * 0.025;
          },
        };
        // the flame: two voxels and a glow, and its light
        const flame = new THREE.Group();
        const outer = new THREE.Mesh(new THREE.BoxGeometry(V * 1.6, V * 3, V * 1.6), new THREE.MeshBasicMaterial({ color: "#ff9a2a" }));
        const inner = new THREE.Mesh(new THREE.BoxGeometry(V * 0.9, V * 1.8, V * 0.9), new THREE.MeshBasicMaterial({ color: "#fff4c2" }));
        outer.position.y = V * 11.6; inner.position.y = V * 11.2;
        const halo = glow("#ffb347", 0.5); halo.position.y = V * 11.8;
        flame.add(outer, inner, halo); flame.position.set(-0.5 * V, 0, -0.5 * V);
        cg.add(flame);
        const light = new THREE.PointLight("#ffa04a", 0, 2.2, 2); light.position.set(0, V * 12, 0); cg.add(light);
        // a hit box bigger than the candle, for small fingers
        const spot = new THREE.Object3D(); spot.position.set(cg.position.x, baseY + 0.14, cg.position.z); group.add(spot);
        spots[`candle${i + 1}`] = spot;                                    // where the candle stands, placed or not
        const hit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.y = 0.14; cg.add(hit);
        hits[`candle${i + 1}`] = hit;
        parts[`candle${i + 1}`] = {
          fade: 0.45,
          set(k, idle) {
            flame.visible = k > 0.001;
            const f = 1 + Math.sin(idle * 13 + i) * 0.08 + Math.sin(idle * 7.3 + i * 2) * 0.06;
            flame.scale.set(k, k * f, k);
            halo.material.uniforms.amt.value = k * (0.85 + Math.sin(idle * 9 + i) * 0.1);
            light.intensity = k * 1.3 * f;
          },
        };
      });
      return { group, parts, hits, places, spots };
    },

    // The star of Bethlehem, seen through the window.
    "night-star"(THREE, { glow, Vox }) {
      const group = new THREE.Group();
      const s = new Vox();
      for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) {
        const a = Math.atan2(y, x), r = Math.hypot(x, y);
        const spike = 3.2 + 3.6 * Math.pow(Math.abs(Math.cos(a * 2.5)), 6);
        if (r <= spike) s.set(x, y, 0, r < 2 ? "#fffbe6" : "#ffd35c");
      }
      const m = s.mesh(THREE, 0.022, { mat: { emissive: new THREE.Color("#ffcf4a") }, shadow: false });
      group.add(m);
      const g = glow("#ffd77a", 1.0); g.position.z = 0.02; group.add(g);
      return { group, tick(t, idle) { m.rotation.z = Math.sin(idle * 0.6) * 0.06; g.material.uniforms.amt.value = 0.8 + Math.sin(idle * 2.1) * 0.15; } };
    },

    // A chalkboard on an easel, for "now you teach": `title` is chalked at the top; a teach question writes its answer.
    chalkboard(THREE, { makeCanvas, spec }) {
      const group = new THREE.Group(), bw = 1.1, bh = 0.72, by = 0.78;
      const wood = new THREE.MeshLambertMaterial({ color: "#7a4b28" });
      const add = (w, h, d, mat, x, y, z, rx = 0) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx;
        m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
      };
      add(0.05, 1.72, 0.05, wood, -0.46, 0.86, 0.02); add(0.05, 1.72, 0.05, wood, 0.46, 0.86, 0.02);
      add(0.05, 1.7, 0.05, wood, 0, 0.8, -0.3, 0.33);
      add(bw + 0.14, 0.04, 0.1, wood, 0, by - 0.05, 0.08);
      add(bw + 0.08, bh + 0.08, 0.035, wood, 0, by + bh / 2, 0.05);
      const chalk = new THREE.MeshLambertMaterial({ color: "#f4efe2" });
      add(0.08, 0.018, 0.018, chalk, 0.3, by - 0.02, 0.1); add(0.06, 0.018, 0.018, chalk, 0.4, by - 0.02, 0.09);
      const W = 1024, H = Math.round(W * bh / bw), cv = makeCanvas(W, H), c = cv.getContext("2d");
      const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: new THREE.Color("#4a4a4a"), emissiveMap: tex });
      const surf = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat);
      surf.position.set(0, by + bh / 2, 0.07); surf.receiveShadow = true; group.add(surf);
      const FONT = "'Baloo 2', 'Trebuchet MS', sans-serif";
      let drawn = null;
      function write(text, k) {
        const n = Math.round(text.length * clamp(k)), key = text.slice(0, n);
        if (key === drawn) return;
        drawn = key;
        c.fillStyle = "#24392d"; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 16; i++) {                                    // old chalk smudges
          c.fillStyle = `rgba(255,255,255,${0.025 + hash(i, 2, 3) * 0.03})`;
          c.beginPath(); c.ellipse(hash(i, 1, 1) * W, hash(i, 4, 2) * H, 60 + hash(i, 3, 3) * 150, 18 + hash(i, 5, 5) * 40, hash(i, 6, 6) * 3, 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = "rgba(255,250,235,0.93)"; c.textAlign = "center"; c.textBaseline = "alphabetic";
        c.font = `800 104px ${FONT}`; c.fillText(spec.title || "", W / 2, 128);
        c.fillRect(W / 2 - 150, 146, 300, 6);
        c.textAlign = "left"; c.font = `800 70px ${FONT}`;
        const lines = [], sp = c.measureText(" ").width; let line = "";
        for (const word of text.split(" ")) { const tryL = line ? line + " " + word : word; if (line && c.measureText(tryL).width > W - 120) { lines.push(line); line = word; } else line = tryL; }
        if (line) lines.push(line);
        let left = n, y = 260, x = 60;
        for (const l of lines) {
          if (left <= 0) break;
          const part = l.slice(0, left); left -= l.length + 1;
          c.fillText(part, 60, y); x = 60 + c.measureText(part).width; y += 88;
        }
        if (n > 0 && n < text.length) { c.fillStyle = "#ffffff"; c.fillRect(x + 6, y - 88 - 34, 12, 34); }   // the chalk tip
        tex.needsUpdate = true;
      }
      write("", 0);
      return { group, write, hits: { surface: surf } };
    },

    // A framed picture on the wall: one of the lesson's real images (an icon, a painting, a photo).
    "picture-frame"(THREE, { makeCanvas, spec }) {
      const group = new THREE.Group(), w = spec.w ?? 0.44, h = spec.h ?? 0.56, b = 0.045;
      const gold = new THREE.MeshLambertMaterial({ color: "#c79a3e", emissive: new THREE.Color("#3a2810") });
      const add = (x, y, sx, sy) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.04), gold); m.position.set(x, y, 0.02); m.castShadow = true; group.add(m); };
      add(0, h / 2 + b / 2, w + 2 * b, b); add(0, -h / 2 - b / 2, w + 2 * b, b); add(-w / 2 - b / 2, 0, b, h); add(w / 2 + b / 2, 0, b, h);
      const cv = makeCanvas(400, Math.round(400 * h / w)), tex = new THREE.CanvasTexture(cv);
      tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      const surf = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, emissive: new THREE.Color("#555555"), emissiveMap: tex }));
      surf.position.z = 0.015; group.add(surf);
      let last = undefined;
      function picture(img, name) {
        if (img === last) return;
        last = img; drawPicture(cv.getContext("2d"), cv.width, cv.height, img, name); tex.needsUpdate = true;
      }
      return { group, picture, hits: { picture: surf } };
    },
  };

  /** A real picture, cropped to fill w × h; until there is one, a plain card that says which picture goes here. */
  function drawPicture(c, w, h, img, name) {
    c.save();
    if (img && (img.naturalWidth || img.width)) {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, s = Math.max(w / iw, h / ih);
      c.drawImage(img, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
    } else {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#2b2350"); g.addColorStop(1, "#5a3f78");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,240,210,0.55)"; c.lineWidth = Math.max(3, w / 90); c.setLineDash([w / 30, w / 45]);
      c.strokeRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88); c.setLineDash([]);
      const cx = w / 2, cy = h * 0.4, r = Math.min(w, h) * 0.16;            // a little star over a stable roof
      c.fillStyle = "#ffd35c"; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      c.fill();
      c.fillStyle = "rgba(255,240,210,0.85)"; c.beginPath(); c.moveTo(w * 0.28, h * 0.68); c.lineTo(cx, h * 0.56); c.lineTo(w * 0.72, h * 0.68); c.closePath(); c.fill();
      c.fillRect(w * 0.33, h * 0.68, w * 0.34, h * 0.1);
      c.fillStyle = "#fff4e0"; c.textAlign = "center"; c.font = `800 ${Math.round(w / 9)}px Nunito, sans-serif`;
      c.fillText("Your picture", cx, h * 0.88);
    }
    c.restore();
  }

  root.LessonCore = { compile, buildStage, resolveAt, SETS, PROPS, Vox, POSES, drawPicture };
})(typeof window !== "undefined" ? window : globalThis);
