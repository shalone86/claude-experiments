// Extra kit pieces for the Christmas lesson: the Bethlehem cave (a set) and its props, added to the shared kit
// (core.js) without changing it. Load after core.js. Pieces that prove useful can move into core.js as they are.
// People are never made here: Mary, Joseph, the shepherd, the angel, the wise man and the children are his
// <body>-poses.vox (grey stand-ins until then). Baby Jesus in the manger is a plain grey stand-in bundle too.
(function (root) {
  "use strict";
  const { SETS, PROPS, Vox } = root.LessonCore;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const hash = (x, y, z) => (((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 3, 83492791)) >>> 0) % 1000) / 1000;
  const pick = (arr, x, y, z) => arr[Math.floor(hash(x, y, z) * arr.length) % arr.length];
  /** Only the voxels that can be seen (a solid one with an empty neighbour): big rocks stay cheap to draw. */
  function shell(solid, x0, x1, y0, y1, z0, z1, color, vox) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      if (!solid(x, y, z)) continue;
      if (solid(x + 1, y, z) && solid(x - 1, y, z) && solid(x, y + 1, z) && (y === y0 || solid(x, y - 1, z)) && solid(x, y, z + 1) && solid(x, y, z - 1)) continue;
      vox.set(x, y, z, color(x, y, z));
    }
    return vox;
  }
  const glowPlane = (THREE, color, size) => {                          // a soft round glow (like core's glow), for set pieces
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, amt: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 color; uniform float amt; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float a = pow(max(0.0,1.0-d),2.2)*amt; gl_FragColor = vec4(color*a, a); }",
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.userData.billboard = true;
    return m;
  };

  // ───────── the set: the cave at Bethlehem on Christmas night ─────────
  // A rock cave with a wooden lean-to in front (East and West both: the icon's cave, the crèche's stable), straw, a
  // lantern; the shepherds' field to the right with their fire; hills and the little town behind; a starry sky.
  SETS["bethlehem-cave"] = function (THREE, scene) {
    scene.background = new THREE.Color("#0b1233");
    scene.fog = new THREE.Fog("#0b1233", 11, 30);
    const box = (w, h, d, color, x, y, z, o = {}) => {
      const { cast, ...mo } = o;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, ...mo }));
      m.position.set(x, y, z); m.castShadow = cast ?? true; m.receiveShadow = true; scene.add(m); return m;
    };

    // ground: grass in the field, trodden earth by the cave, straw inside it
    const G = 0.2, ground = new Vox();
    for (let x = -40; x <= 40; x++) for (let z = -45; z <= 32; z++) {
      const wx = x * G, wz = z * G;
      const inCave = Math.hypot((wx + 0.1) / 2.25, (wz + 1.2) / 1.8) < 1 && wz < 0.7;
      const path = Math.abs(wx - 0.2 - wz * 0.15) < 0.55 && wz > -0.2 && wz < 4.2;
      const h = hash(x, 0, z);
      ground.set(x, -1, z, inCave ? (h < 0.5 ? "#7a6038" : "#6e5630") : path ? (h < 0.5 ? "#4d3f2c" : "#56462f")
        : h < 0.33 ? "#1f3a24" : h < 0.66 ? "#24432a" : "#1b3320");
    }
    const groundM = ground.mesh(THREE, G, { shadow: false }); groundM.receiveShadow = true; scene.add(groundM);
    const straw = new Vox();                                           // loose straw on the cave floor
    for (let i = 0; i < 700; i++) {
      const a = hash(i, 3, 1) * Math.PI * 2, r = Math.sqrt(hash(i, 5, 2));
      const x = Math.round((-0.1 + Math.cos(a) * r * 1.8) / 0.04), z = Math.round((-1.1 + Math.sin(a) * r * 1.3) / 0.04);
      straw.set(x, 0, z, pick(["#8a6c38", "#7e6232", "#94743e"], i, 7, 7));
    }
    const strawM = straw.mesh(THREE, 0.04, { shadow: false }); strawM.scale.y = 0.4; scene.add(strawM);

    // the cave: a rock mound, hollowed out, open at the front
    const V = 0.1, rock = new Vox();
    const cx = -0.1, cz = -1.3;
    const solid = (x, y, z) => {
      if (y < 0) return false;
      const wx = x * V, wy = y * V, wz = z * V;
      const bump = (hash(x >> 1, y >> 1, z >> 1) - 0.5) * 0.25;
      const outer = ((wx - cx) / 3.1) ** 2 + (wy / 2.75) ** 2 + ((wz - cz) / 2.25) ** 2 < 1 + bump * 0.2;
      if (!outer) return false;
      const inner = ((wx - cx) / 1.85) ** 2 + (wy / 2.05) ** 2 < 1 && (wz > -1.0 || ((wz + 1.0) / 1.25) ** 2 + ((wx - cx) / 1.85) ** 2 + (wy / 2.05) ** 2 < 1);
      return !inner;
    };
    const rockC = (x, y, z) => {
      const h = hash(x, y, z), wy = y * V;
      if (wy > 2.2 && !solid(x, y + 1, z)) return h < 0.5 ? "#2c4628" : "#33502d";          // grass on top
      return pick(["#6d5c4b", "#5f5041", "#76644f", "#544638", "#68584a"], x, y, z);
    };
    shell(solid, -33, 31, 0, 28, -37, 10, rockC, rock);
    const rockM = rock.mesh(THREE, V); rockM.scale.setScalar(1.2); scene.add(rockM);          // a roomier cave
    // a few boulders by the mouth
    for (const [x, z, s] of [[-2.35, 0.6, 0.28], [2.15, 0.7, 0.22], [-2.8, -0.15, 0.2], [2.65, 0.15, 0.3]]) {
      const b = new Vox(), n = Math.round(s / 0.05);
      shell((i, j, k) => j >= 0 && Math.hypot(i, j * 1.2, k) <= n, -n, n, 0, n, -n, n, (i, j, k) => pick(["#6d5c4b", "#5f5041", "#7a6852"], i, j, k), b);
      const bm = b.mesh(THREE, 0.05); bm.position.set(x, 0, z); scene.add(bm);
    }

    // the wooden lean-to in front of the cave: two posts, a beam, a plank roof
    const wood = ["#6e4a2a", "#5e3f24", "#7a5230"];
    box(0.13, 2.4, 0.13, wood[0], -1.95, 1.2, 0.78); box(0.13, 2.4, 0.13, wood[1], 1.72, 1.2, 0.78);
    box(3.95, 0.13, 0.15, wood[2], -0.12, 2.4, 0.78);
    for (let i = 0; i < 10; i++) {
      const p = box(0.4, 0.05, 1.35, wood[i % 3], -1.92 + i * 0.4, 2.6, 0.36); p.rotation.x = -0.32;
    }
    for (let i = 0; i < 30; i++) {                                     // straw hanging off the roof's edge
      const s = box(0.03, 0.12 + hash(i, 1, 9) * 0.1, 0.03, "#c9a24a", -2.05 + i * 0.13, 2.33, 1.0, { cast: false });
      s.rotation.z = (hash(i, 2, 2) - 0.5) * 0.4;
    }
    // a lantern on the left post
    box(0.04, 0.22, 0.04, "#2b2622", -1.95, 1.98, 0.92, { cast: false });
    const lanternGlass = box(0.13, 0.17, 0.13, "#ffd38a", -1.95, 1.8, 0.96, { emissive: new THREE.Color("#c27a2a"), cast: false });
    box(0.17, 0.03, 0.17, "#2b2622", -1.95, 1.9, 0.96, { cast: false }); box(0.17, 0.03, 0.17, "#2b2622", -1.95, 1.7, 0.96, { cast: false });
    const lantern = new THREE.PointLight("#ffb466", 1.0, 4.5, 1.5); lantern.position.set(-1.8, 1.8, 0.7); scene.add(lantern);
    const lanternHalo = glowPlane(THREE, "#ffb466", 0.6); lanternHalo.position.set(-1.95, 1.8, 0.98); scene.add(lanternHalo);
    // two straw bales inside, by the walls
    for (const [x, z] of [[-1.75, -1.35], [1.6, -1.1]]) {
      const b = new Vox();
      b.box(0, 0, 0, 11, 6, 6, (i, j, k) => (hash(i, j, k) < 0.5 ? "#d4b05a" : "#c59f48"));
      const bm = b.mesh(THREE, 0.05); bm.position.set(x - 0.3, 0, z - 0.17); bm.rotation.y = x < 0 ? 0.5 : -0.4; scene.add(bm);
    }

    // far off: hills, and the little town of Bethlehem with lit windows
    const hills = new Vox();
    const hillH = (x, z) => Math.max(0, 1.6 * Math.exp(-(((x - 10) / 9) ** 2) - (((z + 52) / 6) ** 2)) + 2.4 * Math.exp(-(((x + 14) / 11) ** 2) - (((z + 58) / 7) ** 2))
      + 1.2 * Math.exp(-(((x - 28) / 8) ** 2) - (((z + 46) / 5) ** 2)));
    for (let x = -40; x <= 45; x++) for (let z = -66; z <= -36; z++) {
      const h = Math.round(hillH(x, z) * 4);
      for (let y = Math.max(0, h - 2); y < h; y++) hills.set(x, y, z, hash(x, y, z) < 0.5 ? "#18301e" : "#142a1a");
    }
    const hillsM = hills.mesh(THREE, 0.25, { shadow: false }); scene.add(hillsM);
    const town = new Vox(), windows = new Vox();
    for (let i = 0; i < 16; i++) {
      const x = 22 + Math.round(hash(i, 1, 4) * 26), z = -50 + Math.round(hash(i, 2, 4) * 7), w = 3 + Math.floor(hash(i, 3, 4) * 3), h = 3 + Math.floor(hash(i, 4, 4) * 4);
      const base = Math.round(hillH(x / 2, z / 2) * 8);
      town.box(x, base, z, x + w, base + h, z + 3, (a, b, c) => (hash(a, b, c) < 0.5 ? "#4b4560" : "#544d6a"));
      if (hash(i, 5, 4) < 0.7) windows.set(x + 1 + Math.floor(hash(i, 6, 4) * (w - 1)), base + 1 + Math.floor(hash(i, 7, 4) * (h - 2)), z + 4, "#ffcf7a");
    }
    scene.add(town.mesh(THREE, 0.125, { shadow: false }));
    scene.add(windows.mesh(THREE, 0.125, { mat: { emissive: new THREE.Color("#ffb347"), fog: false }, shadow: false }));

    // the sky: a deep blue that is lighter near the hills, and many small stars
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { glory: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform float glory; varying vec2 vUv;
        void main(){ vec3 top = vec3(0.02,0.03,0.11), low = vec3(0.10,0.13,0.32);
          vec3 c = mix(low, top, smoothstep(0.0, 0.85, vUv.y));
          vec2 d = (vUv - vec2(0.58, 0.3)) * vec2(13.0, 8.0); c += vec3(0.20,0.16,0.07) * glory * exp(-dot(d, d));
          gl_FragColor = vec4(c,1.0); }`,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(90, 34), skyMat);
    sky.position.set(4, 9, -20); scene.add(sky);
    const stars = new Vox();
    for (let i = 0; i < 260; i++) stars.set(Math.floor(hash(i, 1, 2) * 520) - 230, Math.floor(10 + hash(i, 5, 9) * 150), 0, hash(i, 8, 8) < 0.2 ? "#ffe8b0" : "#f2f4ff");
    const starMesh = stars.mesh(THREE, 0.1, { mat: { emissive: new THREE.Color("#e8ecff"), fog: false }, shadow: false });
    starMesh.position.set(0, -1, -19.5); scene.add(starMesh);

    // light: moonlight, a soft blue fill, the lantern, a warm glow from the manger (in the manger prop)
    scene.add(new THREE.HemisphereLight("#5a6cb8", "#1c140e", 0.5));
    const moon = new THREE.DirectionalLight("#9fb2ff", 0.42);
    moon.position.set(4, 6, 4); moon.target.position.set(0.5, 0, -1);
    moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -5, right: 6, top: 5, bottom: -4, near: 0.5, far: 18 });
    moon.shadow.bias = -0.002; moon.shadow.normalBias = 0.03;
    scene.add(moon, moon.target);
    const fill = new THREE.DirectionalLight("#ffcf9a", 0.18); fill.position.set(-2, 3, 5); scene.add(fill);
    scene.add(new THREE.AmbientLight("#3a3f66", 0.35));
    const caveLight = new THREE.PointLight("#ffc98a", 1.15, 5.5, 1.2); caveLight.position.set(0.1, 2.05, -0.4); scene.add(caveLight);

    return {
      marks: {
        manger: { pos: [0, 0, -0.85] },
        gifts: { pos: [0, 0, -0.85] },
        star: { pos: [0.15, 3.1, 1.15] },
        ox: { pos: [-0.62, 0, -1.78], face: -0.98 },
        donkey: { pos: [0.6, 0, -1.85], face: -2.08 },
        mary: { pos: [-0.6, 0, -0.95], face: 1.5 },
        joseph: { pos: [0.9, 0, -1.25], face: -1.2 },
        shepherd: { pos: [3.45, 0, -0.3], face: 0.35 },
        "shepherd-visit": { pos: [1.1, 0, -0.4], face: -2.05 },
        angel: { pos: [4.45, 0, -2.0], face: -0.55 },
        glory: { pos: [4.45, 0, -2.15] },
        wiseman: { pos: [-2.3, 0, 1.4], face: 2.4 },
        "wiseman-visit": { pos: [-1.1, 0, -0.45], face: 2.1 },
        fire: { pos: [3.1, 0, 0.75] },
        flock: { pos: [4.2, 0, -0.5], face: -0.4 },
        kid: { pos: [2.0, 0, 2.45], face: -2.6 },
        board: { pos: [4.3, 0, 1.2], face: -0.75 },
        "board-side": { pos: [4.93, 0, 1.99], face: -1.4 },
        "class-a": { pos: [2.68, 0, 2.42], face: 2.21 },
        "class-b": { pos: [3.2, 0, 2.9], face: 2.57 },
        "kid-watch": { pos: [1.15, 0, 0.9], face: -2.6 },
        table: { pos: [-1.75, 0, 1.85], face: 0.25 },
        "table-side": { pos: [-1.6, 0, 1.22], face: 0.1 },
      },
      shots: {
        wide: { pos: [1.2, 2.6, 8.0], look: [0.7, 1.15, -0.9] },
        cave: { pos: [0.1, 1.7, 5.1], look: [0.0, 1.0, -0.9] },
        manger: { pos: [0.0, 1.55, 0.75], look: [0.0, 0.42, -0.9] },
        "manger-close": { pos: [0.05, 1.0, 0.1], look: [0.0, 0.5, -0.9] },
        animals: { pos: [0.0, 1.45, 0.6], look: [0.0, 0.45, -1.75] },
        field: { pos: [2.6, 1.5, 3.6], look: [3.9, 1.0, -0.8] },
        angel: { pos: [3.7, 1.35, 2.7], look: [4.45, 1.4, -2.0] },
        gifts: { pos: [0.1, 1.9, 5.6], look: [0.05, 1.75, -0.5] },
        star: { pos: [0.1, 1.7, 5.6], look: [0.1, 2.4, 0.9] },
        class: { pos: [0.3, 2.1, 5.7], look: [3.7, 0.95, 1.8] },
        board: { pos: [3.75, 1.45, 3.75], look: [4.5, 1.1, 1.35] },
        end: { pos: [1.3, 2.9, 9.2], look: [0.9, 1.1, -0.8] },
        table: { pos: [-0.6, 1.5, 4.8], look: [-1.6, 0.75, 1.6] },
        "table-close": { pos: [-1.3, 1.25, 3.6], look: [-1.7, 0.62, 1.75] },
        "table-straw": { pos: [-1.35, 0.75, 3.05], look: [-1.75, 0.45, 2.05] },
        "eve-star": { pos: [-0.5, 1.45, 5.9], look: [-1.0, 1.65, 0.9] },
      },
      parts: {
        "sky.glory": { fade: 1.2, set(k) { skyMat.uniforms.glory.value = k; } },
      },
      tick(t, idle) {
        const f = 1 + Math.sin(idle * 7.1) * 0.05 + Math.sin(idle * 13.3) * 0.03;
        lantern.intensity = 0.9 * f; lanternHalo.material.uniforms.amt.value = 0.7 * f;
        lanternGlass.material.emissive.setRGB(0.76 * f, 0.48 * f, 0.16 * f);
      },
    };
  };

  // ───────── props ─────────
  // The manger: a wooden trough on crossed legs, full of straw, with a soft light. Baby Jesus is a plain grey stand-in
  // bundle (a person: his to draw), shown from the start.
  PROPS.manger = function (THREE, { glow, Vox, tint }) {
    const V = 0.035, group = new THREE.Group(), m = new Vox();
    const wood = (x, y, z) => pick(["#8a6038", "#7e5632", "#966a40"], x, y, z);
    for (const sx of [-9, 8]) for (let y = 0; y <= 9; y++) { m.set(sx + Math.round((y - 4.5) * 0.45), y, -3, wood); m.set(sx - Math.round((y - 4.5) * 0.45), y, -3, wood); m.set(sx + Math.round((y - 4.5) * 0.45), y, 3, wood); m.set(sx - Math.round((y - 4.5) * 0.45), y, 3, wood); }
    for (let x = -10; x <= 10; x++) for (let y = 9; y <= 14; y++) {
      const half = 2 + Math.round((y - 9) * 0.5);                      // the trough widens towards the top
      m.set(x, y, -half, wood); m.set(x, y, half, wood);
      if (y === 9) for (let z = -half; z <= half; z++) m.set(x, y, z, wood);
    }
    for (let y = 9; y <= 14; y++) { const half = 2 + Math.round((y - 9) * 0.5); for (let z = -half; z <= half; z++) { m.set(-11, y, z, wood); m.set(11, y, z, wood); } }
    for (let x = -10; x <= 10; x++) for (let z = -4; z <= 4; z++) {    // straw, spilling over the sides
      const top = 13 + (hash(x, 1, z) < 0.35 ? 1 : 0);
      for (let y = 10; y <= top; y++) if (Math.abs(z) <= 2 + Math.round((y - 9) * 0.5) - 1) m.set(x, y, z, hash(x, y, z) < 0.5 ? "#e0bd62" : "#c9a24a");
    }
    for (let i = 0; i < 18; i++) m.set(-12 + Math.floor(hash(i, 2, 2) * 25), 14 + (hash(i, 3, 3) < 0.4 ? 1 : 0), (hash(i, 4, 4) < 0.5 ? -5 : 5), "#d8b45a");
    group.add(m.mesh(THREE, V));
    // the stand-in bundle: swaddled body and head, plain grey (his drawing replaces it)
    const baby = new Vox(), grey = tint("#aab3bd", 0.05), light = tint("#c5ccd4", 0.04);
    baby.box(-4, 15, -1, 2, 16, 1, grey); baby.box(3, 15, -1, 5, 17, 1, light);
    const babyM = baby.mesh(THREE, V); group.add(babyM);
    group.children.forEach((c) => c.position.set(-0.5 * V, 0, -0.5 * V));
    const halo = glow("#ffe7a8", 0.9); halo.position.set(0.05, 0.66, 0); group.add(halo);
    const light2 = new THREE.PointLight("#ffd79a", 1.1, 3.0, 1.4); light2.position.set(0, 0.95, 0.15); group.add(light2);
    const spot = new THREE.Object3D(); spot.position.set(0, 0.62, 0); group.add(spot);
    return {
      group, spots: { baby: spot },
      tick(t, idle) { halo.material.uniforms.amt.value = 0.55 + Math.sin(idle * 1.3) * 0.08; light2.intensity = 1.1 + Math.sin(idle * 1.3) * 0.05; },
    };
  };

  // The gifts every creature brought (Christ – Our Pascha 195): the angels' song (golden notes in the air), the wise
  // men's treasure (gold in a chest, frankincense, myrrh), the shepherds' wonder (a glowing heart). Each is placed by
  // the build question (`start: empty`); the star is its own prop.
  PROPS["nativity-gifts"] = function (THREE, { glow, Vox, tint }) {
    const group = new THREE.Group(), places = {}, spots = {}, hits = {}, bobs = [];
    function piece(key, x, y, z, make, float) {
      const g = new THREE.Group(); make(g); g.position.set(x, y, z); group.add(g);
      const spot = new THREE.Object3D(); spot.position.set(x, y + (float ? 0 : 0.2), z); group.add(spot); spots[key] = spot;
      const S = 1.7;
      places[key] = { set(k) { g.visible = k > 0.001; const e = smooth(k); g.scale.setScalar(S * (0.4 + 0.6 * e + Math.sin(clamp((k - 0.5) / 0.5) * Math.PI) * 0.12)); if (!float) g.position.y = y + (1 - e) * 0.25; } };
      if (float) bobs.push({ g, y, ph: x * 3 });
      return g;
    }
    // the song: two golden notes
    piece("song", -0.2, 1.35, 0.1, (g) => {
      const n = new Vox(), gold = "#ffd35c";
      n.box(0, 0, 0, 2, 1, 0, gold); n.box(2, 2, 0, 2, 8, 0, gold);   // a quaver: head, stem
      n.box(6, 1, 0, 8, 2, 0, gold); n.box(8, 3, 0, 8, 9, 0, gold);   // and its partner
      n.box(2, 8, 0, 8, 9, 0, gold);                                   // the beam
      const m = n.mesh(THREE, 0.026, { mat: { emissive: new THREE.Color("#b8860b") }, shadow: false }); m.position.set(-0.12, -0.12, 0); g.add(m);
      const h = glow("#ffe08a", 0.55); g.add(h);
    }, true);
    // the treasure: a small chest of gold, a censer of frankincense, a jar of myrrh
    piece("treasure", -0.45, 0, 0.55, (g) => {
      const c = new Vox(), wood = tint("#6a3f22", 0.05), gold = (x, y, z) => (hash(x, y, z) < 0.5 ? "#e8b923" : "#ffd35c");
      c.box(-4, 0, -3, 4, 4, 3, wood); c.box(-4, 2, -3, 4, 2, 3, "#c9a24a");
      c.box(-3, 5, -2, 3, 6, 2, gold); c.set(-1, 7, 0, "#fff1a8"); c.set(1, 7, -1, "#ffd35c");    // gold heaped up
      c.box(7, 0, -1, 9, 3, 1, "#b08a3a"); c.box(8, 4, 0, 8, 5, 0, "#d8c8a8");                     // frankincense
      c.box(-9, 0, -1, -7, 4, 1, "#8a3b5a"); c.box(-8, 5, 0, -8, 5, 0, "#c79a3e");                 // myrrh
      const m = c.mesh(THREE, 0.024); m.position.set(0, 0, 0); g.add(m);
      const h = glow("#ffd35c", 0.4); h.position.y = 0.18; g.add(h);
    }, false);
    // the wonder: a glowing heart
    piece("wonder", 0.5, 1.12, 0.45, (g) => {
      const hv = new Vox();
      const H = ["..XX.XX..", ".XXXXXXX.", "XXXXXXXXX", "XXXXXXXXX", ".XXXXXXX.", "..XXXXX..", "...XXX...", "....X...."];
      H.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "X") hv.set(i - 4, 7 - j, 0, j < 2 && i > 1 && i < 4 ? "#ffb3c7" : "#e8456b"); }));
      const m = hv.mesh(THREE, 0.026, { mat: { emissive: new THREE.Color("#8a1530") }, shadow: false }); m.position.set(0, -0.1, 0); g.add(m);
      const h = glow("#ff8fa8", 0.5); g.add(h);
    }, true);
    for (const k of Object.keys(spots)) {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(spots[k].position); group.add(hit); hits[k] = hit;
    }
    return {
      group, places, spots, hits,
      tick(t, idle) { for (const b of bobs) { b.g.position.y = b.y + Math.sin(idle * 1.6 + b.ph) * 0.03; b.g.rotation.y = Math.sin(idle * 0.7 + b.ph) * 0.35; } },
    };
  };

  // The star of Bethlehem: placed by the build ("the heavens — a star"), then made to shine by a tap. Shining, it
  // sends a soft beam down to the manger.
  PROPS["bethlehem-star"] = function (THREE, { glow, Vox, spec }) {
    const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
    const s = new Vox();
    for (let x = -9; x <= 9; x++) for (let y = -9; y <= 9; y++) {
      const a = Math.atan2(y, x), r = Math.hypot(x, y);
      const spike = 2.6 + 6.6 * Math.pow(Math.abs(Math.cos(a * 2)), 14) + 3.2 * Math.pow(Math.abs(Math.cos(a * 2 + Math.PI / 4 * 2)), 14) * 0;
      const diag = 2.6 + 3.4 * Math.pow(Math.abs(Math.cos((a + Math.PI / 4) * 2)), 14);
      if (r <= Math.max(spike, diag)) s.set(x, y, 0, r < 2.2 ? "#fffbe6" : "#ffd35c");
    }
    const mat = { emissive: new THREE.Color("#c99a2a") };
    const m = s.mesh(THREE, 0.026, { mat, shadow: false }); m.position.set(-0.013, -0.013, 0); inner.add(m);
    const halo = glow("#ffe08a", 0.9); halo.position.z = 0.02; inner.add(halo);
    const big = glow("#fff0c0", 3.2); big.position.z = 0.03; inner.add(big);
    // the beam: from the star down to the manger (the manger mark is at 0,0,-0.85; the star at 0.15,3.1,1.15)
    const to = new THREE.Vector3(-0.15, -2.45, -2.0), len = to.length();
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { amt: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform float amt; varying vec2 vUv; void main(){ float a = amt * 0.32 * smoothstep(0.0,0.25,vUv.y) * (1.0 - abs(vUv.x-0.5)*2.0); gl_FragColor = vec4(vec3(1.0,0.88,0.55)*a, a); }",
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.42, len, 24, 1, true), beamMat);
    beam.position.copy(to.clone().multiplyScalar(0.5));
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().normalize());
    group.add(beam);
    const light = new THREE.PointLight("#ffe6a8", 0, 6, 1.4); light.position.set(0, -0.3, 0.2); group.add(light);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.3), new THREE.MeshBasicMaterial({ visible: false })); group.add(hit);
    const spot = new THREE.Object3D(); group.add(spot);
    let shine = 0;
    return {
      group, hits: { star: hit }, spots: { star: spot },
      places: { star: { set(k) { inner.visible = k > 0.001; const e = smooth(k); inner.position.y = (1 - e) * 0.6; inner.scale.setScalar(0.3 + 0.7 * e + Math.sin(clamp((k - 0.5) / 0.5) * Math.PI) * 0.2); } } },
      parts: { shine: { fade: 1.1, set(k) { shine = k; } } },
      tick(t, idle) {
        const tw = Math.sin(idle * 2.1) * 0.1;
        inner.rotation.z = Math.sin(idle * 0.5) * 0.06;
        halo.material.uniforms.amt.value = 0.55 + shine * 0.5 + tw;
        big.material.uniforms.amt.value = shine * (0.55 + tw * 0.5);
        beamMat.uniforms.amt.value = shine * (0.9 + tw);
        light.intensity = shine * 1.4;
        mat.emissive.setRGB(0.79 + shine * 0.2, 0.6 + shine * 0.3, 0.16 + shine * 0.3);
      },
    };
  };


  // The Holy Eve table (his draft's holy-eve-table): a white linen cloth with straw peeking out under it, a candle
  // (a tap lights it), bread and bowls for the meatless supper.
  PROPS["holy-eve-table"] = function (THREE, { glow, Vox, tint }) {
    const V = 0.04, group = new THREE.Group(), t = new Vox();
    const wood = tint("#6e4a2a", 0.06), linen = (x, y, z) => (hash(x, y, z) < 0.5 ? "#f4f1ea" : "#ebe6dc");
    for (const [x, z] of [[-11, -6], [10, -6], [-11, 5], [10, 5]]) t.box(x, 0, z, x + 1, 11, z + 1, wood);
    t.box(-13, 12, -8, 12, 12, 7, linen);                                   // the cloth on the top
    for (let x = -13; x <= 12; x++) for (let y = 8; y <= 11; y++) { t.set(x, y, -8, linen); t.set(x, y, 7, linen); }   // hanging down
    for (let z = -8; z <= 7; z++) for (let y = 8; y <= 11; y++) { t.set(-13, y, z, linen); t.set(12, y, z, linen); }
    // bread (a round braided loaf), two bowls, a dish
    t.box(-3, 13, -3, 2, 14, 2, "#c98a3e"); t.box(-2, 15, -2, 1, 15, 1, "#d99a4c"); t.set(-1, 16, 0, "#e0a85a");
    t.box(-10, 13, -5, -7, 13, -2, "#8a6a4a"); t.box(-10, 14, -5, -10, 14, -2, "#8a6a4a"); t.box(-7, 14, -5, -7, 14, -2, "#8a6a4a"); t.box(-9, 14, -4, -8, 14, -3, "#b5803a");
    t.box(6, 13, 2, 9, 13, 5, "#8a6a4a"); t.box(6, 14, 2, 6, 14, 5, "#8a6a4a"); t.box(9, 14, 2, 9, 14, 5, "#8a6a4a"); t.box(7, 14, 3, 8, 14, 4, "#7a9a4a");
    t.box(-9, 13, 3, -5, 13, 5, "#d8d0c4"); t.set(-8, 14, 4, "#a07850"); t.set(-6, 14, 4, "#8a6a40"); t.set(-7, 14, 3, "#a07850");
    // the candle in its holder
    t.box(5, 13, -5, 8, 13, -2, "#c9a24a"); t.box(6, 14, -4, 7, 19, -3, "#f2e6c8");
    group.add(t.mesh(THREE, V));
    // straw under the cloth, its ends peeking out at the edges
    const strawMat = new THREE.MeshLambertMaterial({ color: "#d9b45a" });
    for (let i = 0; i < 60; i++) {
      const side = i % 4, u = hash(i, 1, 5) * 2 - 1, len = 0.05 + hash(i, 2, 5) * 0.07;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.007, 0.007), strawMat);
      if (side < 2) { m.position.set(u * 0.48, 0.47, (side ? -1 : 1) * (0.33 + len * 0.3)); m.rotation.y = Math.PI / 2 + (hash(i, 3, 5) - 0.5) * 1.2; }
      else { m.position.set((side === 2 ? 1 : -1) * (0.53 + len * 0.3), 0.47, u * 0.3); m.rotation.y = (hash(i, 3, 5) - 0.5) * 1.2; }
      m.rotation.z = (hash(i, 4, 5) - 0.5) * 0.5; m.position.y -= hash(i, 6, 5) * 0.03;
      group.add(m);
    }
    const wickAt = new THREE.Vector3(7 * V, 20.4 * V, -3 * V);
    const flame = new THREE.Group(); flame.position.copy(wickAt); group.add(flame);
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, 0.035), new THREE.MeshBasicMaterial({ color: "#ffb347" })); f1.position.y = 0.035;
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: "#fff3c4" })); f2.position.y = 0.025;
    flame.add(f1, f2);
    const halo = glow("#ffcf7a", 0.7); halo.position.copy(wickAt).add(new THREE.Vector3(0, 0.05, 0)); group.add(halo);
    const light = new THREE.PointLight("#ffc27a", 0, 3.2, 1.6); light.position.copy(wickAt).add(new THREE.Vector3(0, 0.15, 0.1)); group.add(light);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(7 * V, 16 * V, -3 * V); group.add(hit);
    const spot = new THREE.Object3D(); spot.position.copy(wickAt); group.add(spot);
    let on = 0;
    return {
      group, hits: { candle: hit }, spots: { candle: spot },
      parts: { candle: { fade: 0.6, set(k) { on = k; } } },
      tick(tt, idle) {
        const f = 1 + Math.sin(idle * 9.3) * 0.1 + Math.sin(idle * 15.1) * 0.06;
        flame.visible = on > 0.02; flame.scale.set(on, on * f, on);
        halo.material.uniforms.amt.value = on * 0.8 * f; light.intensity = on * 1.1 * f;
      },
    };
  };

  // The glory of the Lord around the angel (Luke 2:9): a great soft light with slow rays, and its light on the field.
  PROPS["angel-glory"] = function (THREE, { glow }) {
    const group = new THREE.Group();
    const g1 = glow("#fff3c8", 3.6); g1.position.y = 1.15; group.add(g1);
    const g2 = glow("#ffd98a", 1.8); g2.position.set(0, 1.2, 0.05); group.add(g2);
    const rays = new THREE.Group(); rays.position.set(0, 1.15, -0.05); group.add(rays);
    const rayMat = new THREE.MeshBasicMaterial({ color: "#fff0c0", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1.5), rayMat); r.position.y = 0.95; const p = new THREE.Group(); p.add(r); p.rotation.z = i * Math.PI / 6; rays.add(p);
    }
    const light = new THREE.PointLight("#fff0c8", 1.6, 7, 1.3); light.position.set(0, 1.6, 0.6); group.add(light);
    return { group, tick(t, idle) { rays.rotation.z = idle * 0.12; g1.material.uniforms.amt.value = 0.8 + Math.sin(idle * 1.7) * 0.1; } };
  };

  // The shepherds' fire: a ring of stones, logs and a flickering flame.
  PROPS.campfire = function (THREE, { glow, Vox }) {
    const group = new THREE.Group(), v = new Vox();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; v.box(Math.round(Math.cos(a) * 6) - 1, 0, Math.round(Math.sin(a) * 6) - 1, Math.round(Math.cos(a) * 6), 1, Math.round(Math.sin(a) * 6), pick(["#6b6660", "#5a5550", "#77716a"], i, 1, 1)); }
    v.box(-4, 0, -1, 4, 1, 0, "#5e3f24"); v.box(-1, 0, -4, 0, 1, 4, "#6e4a2a"); v.box(-3, 2, -3, 2, 2, 2, "#2a1c14");
    group.add(v.mesh(THREE, 0.04));
    const flame = new THREE.Group(); flame.position.y = 0.1; group.add(flame);
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: "#e8541a" })); f1.position.y = 0.06;
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), new THREE.MeshBasicMaterial({ color: "#ff9a2a" })); f2.position.y = 0.14;
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.04), new THREE.MeshBasicMaterial({ color: "#ffe08a" })); f3.position.y = 0.22;
    flame.add(f1, f2, f3);
    const h = glow("#ff9a3a", 1.1); h.position.y = 0.25; group.add(h);
    const light = new THREE.PointLight("#ff9a4a", 1.2, 4.5, 1.6); light.position.y = 0.5; group.add(light);
    return {
      group, tick(t, idle) {
        const f = 1 + Math.sin(idle * 11) * 0.12 + Math.sin(idle * 17.3) * 0.08;
        flame.scale.set(1, f, 1); f1.rotation.y = idle * 2; light.intensity = 1.2 * f; h.material.uniforms.amt.value = 0.75 * f;
      },
    };
  };

  // A few sheep (animals may be made by code; each is his to replace): white wool, dark faces and legs.
  function sheep(THREE, Vox, seed) {
    const v = new Vox(), wool = (x, y, z) => (hash(x + seed, y, z) < 0.5 ? "#e9e4da" : "#d9d3c7");
    v.box(-4, 4, -2, 4, 8, 2, wool); v.box(-3, 9, -1, 3, 9, 1, wool);
    for (const [x, z] of [[-3, -2], [3, -2], [-3, 1], [3, 1]]) v.box(x, 0, z, x, 3, z + 1 > 2 ? z : z, "#2a2522");
    v.box(5, 6, -1, 7, 9, 1, "#2f2a26"); v.set(5, 9, -2, "#2f2a26"); v.set(5, 9, 2, "#2f2a26"); v.set(7, 8, -1, "#e9e4da");
    return v.mesh(THREE, 0.035);
  }
  PROPS.flock = function (THREE, { Vox }) {
    const group = new THREE.Group(), list = [];
    [[0, 0, 0.3], [0.55, -0.35, -0.5], [-0.45, -0.6, 2.6], [0.9, 0.3, 1.9], [0.2, -1.0, 0.9]].forEach(([x, z, r], i) => {
      const s = sheep(THREE, Vox, i * 7); const g = new THREE.Group(); g.add(s); g.position.set(x, 0, z); g.rotation.y = r; group.add(g); list.push(g);
    });
    return { group, tick(t, idle) { list.forEach((g, i) => { g.children[0].position.y = Math.max(0, Math.sin(idle * 0.8 + i * 1.7)) * 0.01; g.children[0].rotation.z = Math.sin(idle * 0.6 + i) * 0.02; }); } };
  };

  // The ox and the donkey, by the manger (a tradition from Isaiah 1:3; Luke names only the manger).
  PROPS.ox = function (THREE, { Vox }) {
    const v = new Vox(), hide = (x, y, z) => (hash(x, y, z) < 0.5 ? "#7a5a3e" : "#6b4e35");
    v.box(-7, 0, -3, 7, 4, 3, hide);                                 // lying down: body
    v.box(-6, 5, -2, 5, 6, 2, hide);
    v.box(8, 2, -2, 11, 6, 2, "#6b4e35"); v.box(12, 2, -1, 13, 4, 1, "#c9b39a");        // head, muzzle
    v.box(9, 7, -4, 9, 7, -3, "#e8dcc4"); v.box(9, 7, 3, 9, 7, 4, "#e8dcc4"); v.set(9, 8, -4, "#e8dcc4"); v.set(9, 8, 4, "#e8dcc4");  // horns
    v.set(11, 5, -2, "#1a1410"); v.set(11, 5, 2, "#1a1410");
    v.box(-8, 2, 0, -8, 3, 0, "#5e4430");
    const group = new THREE.Group(), m = v.mesh(THREE, 0.04); group.add(m);
    return { group, tick(t, idle) { m.position.y = Math.sin(idle * 0.9) * 0.004; } };
  };
  PROPS.donkey = function (THREE, { Vox }) {
    const v = new Vox(), coat = (x, y, z) => (hash(x, y, z) < 0.5 ? "#8a8580" : "#7a7570");
    for (const [x, z] of [[-5, -2], [4, -2], [-5, 1], [4, 1]]) v.box(x, 0, z, x + 1, 8, z + 1, "#5f5a55");
    v.box(-6, 9, -2, 6, 14, 2, coat);
    v.box(6, 13, -1, 8, 18, 1, coat); v.box(8, 17, -1, 12, 20, 1, coat); v.box(11, 17, -1, 13, 18, 1, "#d8d0c4");     // neck, head
    v.box(8, 21, -1, 8, 25, -1, "#7a7570"); v.box(9, 21, 1, 9, 25, 1, "#7a7570");                                   // ears
    v.set(11, 20, -2, "#1a1410"); v.set(11, 20, 2, "#1a1410");
    v.box(-7, 10, 0, -7, 13, 0, "#4a4542");
    const group = new THREE.Group(), m = v.mesh(THREE, 0.035); group.add(m);
    return { group, tick(t, idle) { m.rotation.z = Math.sin(idle * 0.5) * 0.01; } };
  };

  // Small drawn icons for the cards (the player draws these beside a card's words): a note, a star, a chest, a heart.
  root.LessonKitIcons = {
    note(c, x, y, s) {
      c.fillStyle = "#c8901a";
      c.beginPath(); c.ellipse(x - 7 * s, y + 13 * s, 6 * s, 4.5 * s, -0.4, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + 9 * s, y + 9 * s, 6 * s, 4.5 * s, -0.4, 0, Math.PI * 2); c.fill();
      c.fillRect(x - 2 * s, y - 18 * s, 3 * s, 31 * s); c.fillRect(x + 14 * s, y - 22 * s, 3 * s, 31 * s);
      c.beginPath(); c.moveTo(x - 2 * s, y - 18 * s); c.lineTo(x + 17 * s, y - 22 * s); c.lineTo(x + 17 * s, y - 15 * s); c.lineTo(x - 2 * s, y - 11 * s); c.fill();
    },
    star(c, x, y, s) {
      c.fillStyle = "#f2b84b"; c.beginPath();
      for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, r = i % 2 ? 6 * s : (i % 4 ? 13 * s : 22 * s); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.fill(); c.fillStyle = "#fff6d0"; c.beginPath(); c.arc(x, y, 4 * s, 0, Math.PI * 2); c.fill();
    },
    chest(c, x, y, s) {
      c.fillStyle = "#e8b923"; c.beginPath(); c.ellipse(x, y - 6 * s, 12 * s, 6 * s, 0, Math.PI, 0); c.fill();
      c.fillStyle = "#7a4a28"; c.fillRect(x - 14 * s, y - 6 * s, 28 * s, 20 * s);
      c.fillStyle = "#c9a24a"; c.fillRect(x - 14 * s, y - 1 * s, 28 * s, 4 * s); c.fillRect(x - 2 * s, y - 6 * s, 4 * s, 20 * s);
    },
    heart(c, x, y, s) {
      c.fillStyle = "#e8456b"; c.beginPath(); c.moveTo(x, y + 16 * s);
      c.bezierCurveTo(x - 22 * s, y + 1 * s, x - 12 * s, y - 18 * s, x, y - 7 * s);
      c.bezierCurveTo(x + 12 * s, y - 18 * s, x + 22 * s, y + 1 * s, x, y + 16 * s); c.fill();
    },
    moon(c, x, y, s) {
      c.fillStyle = "#d9dcf0"; c.beginPath(); c.arc(x, y, 13 * s, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fbf1e3"; c.beginPath(); c.arc(x + 7 * s, y - 4 * s, 11 * s, 0, Math.PI * 2); c.fill();
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
