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
  // Sections play one after another. A section lasts as long as its recording (or `hold` seconds). An `ask` section
  // plays its question, then waits for the child at `waitAt`; a right answer jumps the clock to `autoAt`, where the
  // outcome happens. Played straight through (or exported), the clock just runs past, so the video shows the outcome.
  function compile(lesson) {
    const sections = [];
    const cues = [];
    const asks = [];
    let t = 0;
    for (const s of lesson.sections) {
      const words = (s.words || []).map(([a, b, w]) => [t + a, t + b, w]);
      const spoken = s.words && s.words.length ? s.words[s.words.length - 1][1] + 0.35 : 0;
      let dur = s.ask ? spoken + (s.ask.hold ?? 4) : Math.max(spoken + (s.pad ?? 0.5), s.hold ?? 0);
      const sec = { id: s.id, t0: t, t1: t + dur, words, spoken, audio: s.audio, say: s.say, quote: s.quote, src: s };
      if (s.ask) {
        const a = { ...s.ask, section: s.id, waitAt: t + spoken, autoAt: t + spoken + (s.ask.auto ?? 1.5) };
        a.autoAt = Math.min(a.autoAt, sec.t1 - 0.3);
        sec.ask = a; asks.push(a);
        if (a.then) cues.push({ ...a.then, t: a.autoAt, from: s.id });
      }
      for (const c of s.cues || []) cues.push({ ...c, t: resolveAt(c.at, sec), from: s.id });
      sections.push(sec);
      t += dur;
    }
    cues.sort((a, b) => a.t - b.t);
    return { lesson, sections, cues, asks, duration: t };
  }

  /** `at:` is seconds into the section, "end", or a phrase from the recording (its first word's time). */
  function resolveAt(at, sec) {
    if (at == null || at === 0 || at === "start") return sec.t0;
    if (typeof at === "number") return sec.t0 + at;
    if (at === "end") return sec.t1 - 0.05;
    const want = norm(at).split(" ");
    const got = sec.words.map((w) => norm(w[2]));
    for (let i = 0; i + want.length <= got.length; i++) {
      if (want.every((w, j) => got[i + j] === w)) return sec.words[i][0];
    }
    throw new Error(`Section "${sec.id}": I can't find "${at}" in the recording.`);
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
  function buildStage(THREE, lesson, opts = {}) {
    const tl = compile(lesson);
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
      const built = PROPS[p.kit](THREE, { glow, Vox, tint });
      const mark = set.marks[p.mark];
      built.group.position.set(...mark.pos);
      built.group.rotation.y = mark.face ?? 0;
      scene.add(built.group);
      props[name] = { ...built, spec: p };
    }
    // the cast: his characters. Stand-ins are built here only until his .vox models are loaded instead.
    const cast = {};
    for (const [name, c] of Object.entries(lesson.stage.cast || {})) {
      const fig = (opts.figures && opts.figures[name]) || standIn(THREE, c.character === "child" ? 0.68 : 1, name);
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

    const v3 = (a) => new THREE.Vector3(...a);
    function shot(name) {
      if (set.shots[name]) return set.shots[name];
      throw new Error(`No camera shot "${name}" in this set.`);
    }

    /** Where each actor is at time t: walks are worked out from their cues, in order. */
    function actorAt(name, t) {
      const a = cast[name];
      let pos = set.marks[a.home].pos.slice(), face = set.marks[a.home].face ?? 0, pose = "idle", poseAt = 0, walk = null;
      for (const c of tl.cues) {
        if (c.t > t) break;
        const v = c[name];
        if (v == null) continue;
        if (typeof v === "string") { pose = v; poseAt = c.t; continue; }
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
      return { pos, face, pose, poseAt, walk };
    }

    /** Everything that depends on t (and only on t). */
    function state(t) {
      const st = { t, camFrom: null, camTo: null, camK: 1, shown: {}, on: {}, card: null, cardK: 0, section: null, ask: null };
      let camPrev = null, camCur = null;
      for (const c of tl.cues) {
        if (c.t > t) break;
        if (c.camera) { camPrev = camCur; camCur = c; }
        if (c.show) st.shown[c.show] = c.t;
        if (c.hide) st.shown[c.hide] = -c.t;
        if (c.light) st.on[c.light] = c.t;
        if (c.unlight) delete st.on[c.unlight];
        if (c.card) st.card = c.card === "none" ? { off: c.t, was: st.card } : { kind: c.card, at: c.t, from: c.from };
      }
      st.camTo = camCur ? camCur.camera : "wide";
      st.camFrom = camPrev ? camPrev.camera : st.camTo;
      st.camK = camCur ? smooth((t - camCur.t) / (camCur.ease ?? (camPrev ? 1.4 : 0.01))) : 1;
      st.section = tl.sections.find((s) => t >= s.t0 && t < s.t1) || tl.sections[tl.sections.length - 1];
      for (const a of tl.asks) {
        const s = tl.sections.find((x) => x.id === a.section);
        if (t >= s.t0 && t < s.t1) st.ask = { ...a, t0: s.t0, t1: s.t1 };
      }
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
      // props appearing (a little pop) or hidden
      for (const [name, p] of Object.entries(props)) {
        const at = st.shown[name];
        if (p.spec.hidden) {
          const k = at != null && at >= 0 ? clamp((t - at) / 0.6) : 0;
          p.group.visible = k > 0;
          p.group.scale.setScalar(0.3 + 0.7 * smooth(k) + Math.sin(k * Math.PI) * 0.15);
        } else p.group.visible = !(at != null && at < 0);
        if (p.tick) p.tick(t, idle);
      }
      // parts switched on (candles, dawn light…), each with its own fade
      for (const [key, part] of Object.entries(parts)) part.set(st.on[key] != null ? clamp((t - st.on[key]) / (part.fade ?? 0.5)) : 0, idle);
      // people
      for (const [name, a] of Object.entries(cast)) {
        const s = actorAt(name, t);
        a.group.position.set(s.pos[0], 0, s.pos[2]);
        a.group.rotation.y = s.face;
        a.pose(s.pose, clamp((t - s.poseAt) / 0.35), s.walk, idle);
      }
      // glows always face the camera
      scene.traverse((o) => { if (o.userData.billboard) o.quaternion.copy(camera.quaternion); });
      if (set.tick) set.tick(t, idle);
      return st;
    }

    /** What a tap can hit for an ask: "wreath.candle1" → its (generous) hit box. */
    function target(key) {
      const [prop, part] = key.split(".");
      return props[prop] && props[prop].hits && props[prop].hits[part];
    }
    /** A point in the scene for the overlay: where to draw a label or a hint ring. */
    function anchor(key) {
      if (cast[key]) return cast[key].head.getWorldPosition(new THREE.Vector3());
      const hit = target(key);
      if (hit) return hit.getWorldPosition(new THREE.Vector3());
      return null;
    }

    return { THREE, scene, camera, timeline: tl, update, state, target, anchor, cast, props, glowMats };
  }

  // ───────── 4. a stand-in person (until his .vox is loaded) ─────────
  // A plain grey mannequin built from voxels, the size of his characters, with the poses a lesson asks for.
  function standIn(THREE, scale, name) {
    const V = 0.062 * scale;
    const group = new THREE.Group();
    const body = new Vox(), lArm = new Vox(), rArm = new Vox(), head = new Vox(), lLeg = new Vox(), rLeg = new Vox();
    const grey = tint("#8c97a3", 0.06), dark = tint("#5d6670", 0.06), light = tint("#c5ccd4", 0.04);
    // feet at y=0; 28 voxels tall at scale 1 (about 1.74 m)
    lLeg.box(-3, -12, -1, -1, -1, 1, dark); rLeg.box(1, -12, -1, 3, -1, 1, dark);
    body.box(-3, 12, -2, 3, 21, 2, grey);
    body.box(-1, 22, -1, 1, 22, 1, light);
    head.box(-3, 0, -3, 3, 5, 3, light);
    head.set(-1, 3, 3, "#2a2f36"); head.set(1, 3, 3, "#2a2f36");
    lArm.box(-1, -10, -1, 0, 0, 0, grey); rArm.box(0, -10, -1, 1, 0, 0, grey);
    const part = (vx, x, y) => { const g = new THREE.Group(); const m = vx.mesh(THREE, V); g.add(m); g.position.set(x * V, y * V, 0); group.add(g); return g; };
    const bodyG = part(body, 0, 0);
    const legL = part(lLeg, 0, 12), legR = part(rLeg, 0, 12);
    const armL = part(lArm, -4, 21), armR = part(rArm, 4, 21);
    const headG = part(head, 0, 23);
    const headTop = new THREE.Object3D(); headTop.position.set(0, 7 * V, 0); headG.add(headTop);
    let last = "idle";
    function pose(name, k, walk, idle) {
      const breathe = Math.sin(idle * 1.9 + scale * 3) * 0.012;
      bodyG.scale.y = 1 + breathe; headG.position.y = 23 * V * (1 + breathe);
      legL.rotation.x = legR.rotation.x = 0;
      if (walk) { const s = Math.sin(walk.phase) * 0.5; legL.rotation.x = s; legR.rotation.x = -s; }
      // arms: each pose is a target angle, eased in over k
      // point: arm out to the right and forward (about 50° right of where they face), a little down
      const goal = { idle: [0, 0, 0.06, -0.06], point: [-1.0, 0.8, 0.06, -0.06], wave: [-2.6, 0.35 + Math.sin(idle * 7) * 0.35, 0.06, -0.06] }[name] || [0, 0, 0.06, -0.06];
      armR.rotation.x = lerp(0, goal[0], k); armR.rotation.z = lerp(0, goal[1], k);
      armL.rotation.z = goal[2]; armR.rotation.z += goal[3] * (1 - k);
      if (walk) { const s = Math.sin(walk.phase) * 0.45; armL.rotation.x = -s; if (name === "idle") armR.rotation.x = s; }
      last = name;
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
        },
        shots: {
          wide: { pos: [0.7, 1.85, 3.7], look: [-0.3, 0.95, -1.1] },
          dad: { pos: [-1.0, 1.6, 0.95], look: [-1.85, 1.35, -0.85] },
          lectern: { pos: [-0.75, 1.8, 0.95], look: [-1.8, 1.25, -0.9] },
          window: { pos: [0.75, 1.35, 0.55], look: [1.5, 1.65, -2.6] },
          wreath: { pos: [-0.6, 1.5, 0.15], look: [0.2, 0.84, -1.45] },
          "wreath-close": { pos: [-0.2, 1.36, -0.3], look: [0.18, 0.93, -1.45] },
          end: { pos: [0.2, 2.15, 4.2], look: [-0.1, 0.9, -1.2] },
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
    // An Advent wreath: fir ring with berries, three purple candles and one rose one. candle1..4 can be lit.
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
      const ringM = ring.mesh(THREE, V); ringM.position.set(-0.5 * V, 0, -0.5 * V); group.add(ringM);
      const parts = {}, hits = {};
      const angles = [-Math.PI * 0.25, -Math.PI * 0.75, Math.PI * 0.75, Math.PI * 0.25]; // candle1 front left, then round
      const colors = ["#6a2fa3", "#6a2fa3", "#e58fb5", "#6a2fa3"];
      angles.forEach((a, i) => {
        const cg = new THREE.Group();
        const c = new Vox();
        c.box(-1, 0, -1, 0, 8, 0, tint(colors[i], 0.05));
        c.set(-1, 9, -1, "#3a2a20");
        const cm = c.mesh(THREE, V); cg.add(cm);
        cg.position.set(Math.sin(a) * R * V, 3 * V, Math.cos(a) * R * V);
        group.add(cg);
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
      return { group, parts, hits };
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
  };

  root.LessonCore = { compile, buildStage, resolveAt, SETS, PROPS, Vox };
})(typeof window !== "undefined" ? window : globalThis);
