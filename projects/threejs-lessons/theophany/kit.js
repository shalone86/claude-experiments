// Theophany kit: the set and props this lesson needs, added to the shared kit after core.js loads (core.js is unchanged).
//   set   prayer-corner-theophany  the Advent prayer corner with a white and gold runner, a round stand for the water
//                                  blessing, light from heaven through the window, and the marks and shots below
//   props theophany-icon           an icon board built in three pieces: heaven's voice, the dove, the Son in the Jordan
//         dove                     the Holy Spirit as a dove, coming down outside the window
//         water-blessing           a bowl of water, a hand cross that dips three times, a three-branched candle
//         sprinkle                 holy water drops, three sprinkles
// Props, animals and light are made in code (his rule: people are always his). The Son is shown by a halo and the
// letters IC XC, not a drawn figure.
(function () {
  "use strict";
  const { SETS, PROPS, Vox } = LessonCore;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = (x, y, z) => (((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 3, 83492791)) >>> 0) % 1000) / 1000;
  const GOLD = "#d4a83f";

  // ───────── the set ─────────
  SETS["prayer-corner-theophany"] = function (THREE, scene) {
    const base = SETS["prayer-corner"](THREE, scene);
    const box = (w, h, d, color, x, y, z, o = {}) => {
      const { cast, ...mo } = o;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, ...mo }));
      m.position.set(x, y, z); m.castShadow = cast ?? true; m.receiveShadow = true; scene.add(m); return m;
    };
    const cyl = (r1, r2, h, color, x, y, z, o = {}) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 28), new THREE.MeshLambertMaterial({ color, ...o }));
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
    };
    // the runner: white and gold for the feast, not Advent purple
    scene.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHexString() === "5b2d86") o.material.color.set("#f3eee2"); });
    for (const dx of [-0.17, 0.17]) {
      box(0.025, 0.004, 0.8, GOLD, 0.2 + dx, 0.784, -1.45, { cast: false });
      box(0.025, 0.25, 0.004, GOLD, 0.2 + dx, 0.66, -1.052, { cast: false });
    }
    // a round stand for the water blessing, with a white cloth
    const sx = -0.75, sz = -1.75;
    cyl(0.2, 0.22, 0.03, "#6e4526", sx, 0.015, sz);
    cyl(0.045, 0.055, 0.66, "#7a4b28", sx, 0.36, sz);
    cyl(0.27, 0.27, 0.035, "#8a5a32", sx, 0.70, sz);
    cyl(0.285, 0.285, 0.01, "#f6f2e8", sx, 0.721, sz);
    cyl(0.287, 0.287, 0.004, GOLD, sx, 0.715, sz);
    // light from heaven: three rays through the window (part "window.rays")
    const rayMat = new THREE.ShaderMaterial({
      uniforms: { amt: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform float amt; varying vec2 vUv;
        void main(){ float y = 1.0 - vUv.y, x = vUv.x - 0.5, a = 0.0;
          for (int i = -1; i <= 1; i++) { float c = float(i) * 0.16 * y, w = 0.02 + 0.05 * y; a += smoothstep(w, 0.0, abs(x - c)); }
          a = min(a, 1.0) * (1.0 - y * 0.8) * amt;
          gl_FragColor = vec4(vec3(1.0, 0.88, 0.6) * a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.9), rayMat);
    rays.position.set(1.55, 1.3, -2.42); rays.visible = false; scene.add(rays);
    const heaven = new THREE.PointLight("#ffe2a8", 0, 4, 1.8); heaven.position.set(1.55, 2.0, -2.1); scene.add(heaven);
    // the trikirion's candles light the left of the room a little
    Object.assign(base.marks, {
      "priest-door": { pos: [-2.75, 0, -2.05], face: 1.3 },
      "priest-spot": { pos: [-1.35, 0, -1.65], face: 1.73 },
      "blessing-stand": { pos: [sx, 0.726, sz] },
      "blessing-mid": { pos: [-0.3, 0, -0.8], face: -2.2 },
      "priest-bless": { pos: [-0.35, 0, -0.3], face: 0.96 },
      sprinkle: { pos: [-0.15, 1.32, -0.16], face: 0.96 },
      "priest-out": { pos: [-2.4, 0, 1.9], face: 2.4 },
    });
    Object.assign(base.shots, {
      "icon-board": { pos: [0.2, 1.22, -0.4], look: [0.2, 1.1, -1.45] },
      "blessing-wide": { pos: [0.9, 1.6, 0.3], look: [-1.0, 0.95, -1.75] },
      heaven: { pos: [1.15, 1.55, -0.75], look: [1.55, 1.85, -2.7] },
      blessing: { pos: [-0.55, 1.55, -0.75], look: [-0.8, 0.85, -1.75] },
      home: { pos: [1.3, 1.6, 2.2], look: [-0.1, 1.0, -0.4] },
    });
    base.parts["window.rays"] = {
      fade: 1.6,
      set(k, idle) {
        rays.visible = k > 0.001;
        rayMat.uniforms.amt.value = k * (0.75 + Math.sin(idle * 1.7) * 0.08);
        heaven.intensity = k * 0.9;
      },
    };
    return base;
  };

  // ───────── the icon, built in three pieces ─────────
  // A gold board on a little stand. The Jordan and its banks are painted on; `voice`, `dove` and `son` drop in.
  PROPS["theophany-icon"] = function (THREE, { makeCanvas }) {
    const group = new THREE.Group(), W = 0.4, H = 0.54, CW = 400, CH = 540;
    const wood = new THREE.MeshLambertMaterial({ color: "#5c3a21" });
    const add = (w, h, d, x, y, z, parent = group, mat = wood) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    add(0.3, 0.03, 0.14, 0, 0.015, 0);                                   // the foot
    const tab = new THREE.Group(); tab.position.set(0, 0.03, 0.03); tab.rotation.x = -0.12; group.add(tab);
    add(W + 0.04, H + 0.04, 0.025, 0, H / 2 + 0.02, -0.013, tab);        // the board
    const leg = add(0.03, 0.42, 0.03, 0, 0.2, -0.11); leg.rotation.x = 0.35;
    const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
    const layer = (cv, z, transparent) => {
      const map = tex(cv);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({
        map, emissive: new THREE.Color("#555555"), emissiveMap: map, transparent, depthWrite: !transparent }));
      m.position.set(0, H / 2 + 0.02, z); tab.add(m); return m;
    };

    // the painted ground: gold, the rocky banks and the river
    const bcv = makeCanvas(CW, CH), b = bcv.getContext("2d");
    b.fillStyle = "#d9ab45"; b.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 220; i++) { b.fillStyle = `rgba(255,240,190,${0.05 + hash(i, 1, 2) * 0.08})`; b.fillRect(hash(i, 3, 4) * CW, hash(i, 5, 6) * CH, 3, 3); }
    const bank = (side) => {
      b.fillStyle = "#9a6a3a"; b.beginPath();
      const x0 = side < 0 ? 0 : CW;
      b.moveTo(x0, CH * 0.36);
      for (let i = 0; i <= 6; i++) {
        const y = CH * (0.36 + i * 0.105), x = CW / 2 + side * (CW * 0.11 + i * CW * 0.035 + (i % 2) * 18);
        b.lineTo(x, y); b.lineTo(x + side * 22, y + CH * 0.05);
      }
      b.lineTo(x0, CH); b.closePath(); b.fill();
      b.strokeStyle = "#e6c27c"; b.lineWidth = 3;
      for (let i = 0; i < 6; i++) { const y = CH * (0.42 + i * 0.1); b.beginPath(); b.moveTo(x0 + side * -6, y); b.lineTo(CW / 2 + side * (CW * 0.16 + i * 14), y + 14); b.stroke(); }
    };
    bank(-1); bank(1);
    const river = b.createLinearGradient(0, CH * 0.4, 0, CH);
    river.addColorStop(0, "#2d5f9a"); river.addColorStop(1, "#14305a");
    b.fillStyle = river; b.beginPath();
    b.moveTo(CW * 0.42, CH * 0.4); b.lineTo(CW * 0.58, CH * 0.4); b.lineTo(CW * 0.8, CH * 0.97); b.lineTo(CW * 0.2, CH * 0.97); b.closePath(); b.fill();
    b.strokeStyle = "rgba(210,235,255,0.55)"; b.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const y = CH * (0.47 + i * 0.055), half = CW * (0.09 + i * 0.03);
      b.beginPath();
      for (let x = -half; x <= half; x += 6) b.lineTo(CW / 2 + x, y + Math.sin(x / 9 + i) * 3);
      b.stroke();
    }
    b.strokeStyle = "#8c2b22"; b.lineWidth = 6; b.strokeRect(14, 14, CW - 28, CH - 28);
    const ground = layer(bcv, 0.001, false);

    // the three pieces, each on its own clear layer over the board
    const piece = (draw) => { const cv = makeCanvas(CW, CH), c = cv.getContext("2d"); draw(c); return cv; };
    const voice = piece((c) => {                                         // heaven opening at the top, rays coming down
      const g = c.createRadialGradient(CW / 2, 14, 10, CW / 2, 14, CW * 0.26);
      g.addColorStop(0, "#3d5ea8"); g.addColorStop(1, "#16234f");
      c.fillStyle = g; c.beginPath(); c.arc(CW / 2, 14, CW * 0.26, 0, Math.PI); c.fill();
      c.strokeStyle = "#f6e6b0"; c.lineWidth = 3; c.beginPath(); c.arc(CW / 2, 14, CW * 0.26, 0, Math.PI); c.stroke();
      c.fillStyle = "#fff6d8";
      for (let i = 0; i < 14; i++) { const a = hash(i, 2, 7) * Math.PI, r = CW * (0.06 + hash(i, 9, 1) * 0.17); c.fillRect(CW / 2 + Math.cos(a) * r - 2, 14 + Math.sin(a) * r - 2, 4, 4); }
      c.fillStyle = "rgba(255,244,205,0.9)";
      for (const dx of [-1, 0, 1]) {
        c.beginPath(); c.moveTo(CW / 2 + dx * 10 - 5, CH * 0.12); c.lineTo(CW / 2 + dx * 10 + 5, CH * 0.12);
        c.lineTo(CW / 2 + dx * 30 + 4, CH * 0.55); c.lineTo(CW / 2 + dx * 30 - 4, CH * 0.55); c.closePath(); c.fill();
      }
    });
    const dove = piece((c) => {                                          // the dove in a circle of light, coming down
      const x = CW / 2, y = CH * 0.33;
      const g = c.createRadialGradient(x, y, 4, x, y, CW * 0.12);
      g.addColorStop(0, "rgba(255,252,235,1)"); g.addColorStop(1, "rgba(255,240,190,0.15)");
      c.fillStyle = g; c.beginPath(); c.arc(x, y, CW * 0.12, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ffffff"; c.strokeStyle = "#7d8899"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y - 8); c.quadraticCurveTo(x - 30, y - 34, x - 44, y - 16); c.quadraticCurveTo(x - 24, y - 6, x - 6, y + 4); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x, y - 8); c.quadraticCurveTo(x + 30, y - 34, x + 44, y - 16); c.quadraticCurveTo(x + 24, y - 6, x + 6, y + 4); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(x, y, 9, 18, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(x, y + 20, 7, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#e08a2a"; c.beginPath(); c.moveTo(x - 3, y + 26); c.lineTo(x + 3, y + 26); c.lineTo(x, y + 33); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x - 7, y - 16); c.lineTo(x, y - 30); c.lineTo(x + 7, y - 16); c.closePath(); c.fillStyle = "#ffffff"; c.fill(); c.stroke();
    });
    const son = piece((c) => {                                           // light in the river, a cross halo, IC XC
      const x = CW / 2, y = CH * 0.6;
      const g = c.createLinearGradient(0, y, 0, CH * 0.95);
      g.addColorStop(0, "rgba(255,250,232,0.95)"); g.addColorStop(1, "rgba(255,250,232,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(x - 20, y + 30); c.lineTo(x + 20, y + 30); c.lineTo(x + 34, CH * 0.95); c.lineTo(x - 34, CH * 0.95); c.closePath(); c.fill();
      c.fillStyle = "#f0c95a"; c.beginPath(); c.arc(x, y, 40, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#8c2b22"; c.lineWidth = 3; c.stroke();
      c.lineWidth = 9; c.beginPath(); c.moveTo(x, y - 36); c.lineTo(x, y + 12); c.moveTo(x - 36, y); c.lineTo(x + 36, y); c.stroke();
      c.fillStyle = "#fff7df"; c.beginPath(); c.arc(x, y + 6, 22, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#8c2b22"; c.font = "900 40px Georgia, serif"; c.textAlign = "center";
      c.fillText("IC", x - 82, y + 14); c.fillText("XC", x + 82, y + 14);
      c.fillRect(x - 100, y - 26, 36, 4); c.fillRect(x + 64, y - 26, 36, 4);
    });
    const places = {}, spots = {};
    [["voice", voice, 0.1], ["dove", dove, 0.33], ["son", son, 0.6]].forEach(([name, cv, fy], i) => {
      const m = layer(cv, 0.003 + i * 0.002, true), y0 = m.position.y;
      places[name] = {
        set(k) {                                                         // drops onto the board and fades in
          m.visible = k > 0.001;
          const e = smooth(k);
          m.position.y = y0 + (1 - e) * 0.06; m.material.opacity = e;
        },
      };
      const s = new THREE.Object3D(); s.position.set(0, H / 2 + 0.02 + (0.5 - fy) * H, 0.02); tab.add(s);
      spots[name] = s;
    });
    return { group, places, spots, hits: { icon: ground } };
  };

  // ───────── the dove outside the window ─────────
  PROPS.dove = function (THREE, { glow }) {
    const group = new THREE.Group(), bird = new THREE.Group(), V = 0.026;
    group.add(bird);
    const body = new Vox(), wingL = new Vox(), wingR = new Vox();
    const white = (x, y, z) => (hash(x, y, z) < 0.2 ? "#eef1f6" : "#ffffff");
    body.box(-1, -1, -3, 1, 1, 2, white);                                // body, pointing at us
    body.box(-1, 0, 3, 1, 2, 4, white);                                  // head
    body.set(0, 1, 5, "#e08a2a"); body.set(-1, 2, 4, "#2a2f36"); body.set(1, 2, 4, "#2a2f36");
    body.box(-1, 0, -6, 1, 0, -4, white); body.box(-2, 0, -6, 2, 0, -6, "#dde3ec");   // tail
    for (let i = 0; i < 9; i++) for (let z = -2; z <= 1 - Math.floor(i / 3); z++) {
      const c = i > 6 ? "#c9d1dc" : "#ffffff";
      wingL.set(-1 - i, 0, z, c); wingR.set(1 + i, 0, z, c);
    }
    const bm = body.mesh(THREE, V, { mat: { emissive: new THREE.Color("#8a8a8a") }, shadow: false });
    bm.position.set(-0.5 * V, -0.5 * V, 0); bird.add(bm);
    const wing = (vx, side) => {
      const g = new THREE.Group(); g.position.set(side * 1.0 * V, 0.5 * V, 0); bird.add(g);
      const m = vx.mesh(THREE, V, { mat: { emissive: new THREE.Color("#8a8a8a") }, shadow: false });
      m.position.set(-side * 1.0 * V - 0.5 * V, -0.5 * V, 0); g.add(m); return g;
    };
    const L = wing(wingL, -1), R = wing(wingR, 1);
    bird.rotation.x = 1.15;                                              // coming down head first, wings toward us
    const halo = glow("#fff3c4", 0.9); halo.position.z = -0.08; bird.add(halo);
    return {
      group,
      spots: { dove: bird },
      parts: {
        descend: {
          fade: 2.4,
          set(k) { bird.position.y = 0.32 * (1 - smooth(k)); halo.material.uniforms.amt.value = 0.35 + 0.65 * k; },
        },
      },
      tick(t, idle) { const f = Math.sin(idle * 8) * 0.55 + 0.15; L.rotation.z = -f; R.rotation.z = f; },
    };
  };

  // ───────── the water blessing ─────────
  // On the stand: a brass bowl of water, a hand cross standing in a holder, a three-branched candle behind.
  // Parts: `candles` (lit), `dip` (the cross goes over the bowl, dips three times, comes back; the water shines).
  PROPS["water-blessing"] = function (THREE, { glow, tint }) {
    const group = new THREE.Group();
    const brass = new THREE.MeshLambertMaterial({ color: "#c9a44e", side: THREE.DoubleSide });
    const bx = -0.05;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.02, 24), brass); foot.position.set(bx, 0.01, 0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.09, 0.09, 32, 1, true), brass); bowl.position.set(bx, 0.065, 0);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), brass); bottom.rotation.x = -Math.PI / 2; bottom.position.set(bx, 0.021, 0);
    for (const m of [foot, bowl, bottom]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
    const waterMat = new THREE.MeshLambertMaterial({ color: "#3d7fb8", emissive: new THREE.Color("#0b1d33"), transparent: true, opacity: 0.92 });
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.137, 32), waterMat); water.rotation.x = -Math.PI / 2; water.position.set(bx, 0.095, 0); group.add(water);
    const shine = glow("#bfe8ff", 0.42); shine.position.set(bx, 0.13, 0); group.add(shine);
    const rippleMat = new THREE.MeshBasicMaterial({ color: "#e6f6ff", transparent: true, opacity: 0, depthWrite: false });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 32), rippleMat); ripple.rotation.x = -Math.PI / 2; ripple.position.set(bx, 0.097, 0); group.add(ripple);
    // the hand cross: three bars and a handle; it stands in a little holder at the bowl's right
    const V = 0.011, cx = new Vox(), gold = tint("#d8b04a", 0.07);
    cx.box(0, 0, 0, 0, 3, 0, "#7a4b28");                                   // the handle
    cx.box(0, 4, 0, 0, 21, 0, gold);
    cx.box(-2, 19, 0, 2, 19, 0, gold);                                     // the small top bar
    cx.box(-4, 16, 0, 4, 16, 0, gold);                                     // the main bar
    for (let x = -3; x <= 3; x++) cx.set(x, 9 - Math.round(x / 3), 0, gold); // the slanted foot bar
    const cross = new THREE.Group(); group.add(cross);
    const cm = cx.mesh(THREE, V); cm.position.set(-0.5 * V, 0, -0.5 * V); cross.add(cm);
    const rest = [0.19, 0.03, 0.04];
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.04, 16), brass); holder.position.set(rest[0], 0.02, rest[2]); holder.castShadow = true; group.add(holder);
    const crossSpot = new THREE.Object3D(); crossSpot.position.y = 0.14; cross.add(crossSpot);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.16), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.13; cross.add(hit);
    const bowlSpot = new THREE.Object3D(); bowlSpot.position.set(bx, 0.1, 0); group.add(bowlSpot);
    // the three-branched candle
    const tri = new THREE.Group(); tri.position.set(-0.08, 0, -0.19); group.add(tri);
    const goldM = new THREE.MeshLambertMaterial({ color: "#c9a44e" }), wax = new THREE.MeshLambertMaterial({ color: "#f3e7c4" });
    const piece = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; tri.add(m); return m; };
    piece(new THREE.CylinderGeometry(0.035, 0.04, 0.015, 16), goldM, 0, 0.008, 0);
    piece(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), goldM, 0, 0.07, 0);
    piece(new THREE.BoxGeometry(0.12, 0.012, 0.012), goldM, 0, 0.13, 0);
    const flames = [];
    [-0.055, 0, 0.055].forEach((x, i) => {
      const h = i === 1 ? 0.1 : 0.085;
      piece(new THREE.CylinderGeometry(0.009, 0.009, h, 10), wax, x, 0.136 + h / 2, 0);
      const f = new THREE.Group(); f.position.set(x, 0.14 + h + 0.012, 0); tri.add(f);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, 0.012), new THREE.MeshBasicMaterial({ color: "#ff9a2a" }));
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.006), new THREE.MeshBasicMaterial({ color: "#fff4c2" }));
      const halo = glow("#ffb347", 0.16); f.add(outer, inner, halo); flames.push({ f, halo, i });
    });
    const candleLight = new THREE.PointLight("#ffa04a", 0, 2.4, 2); candleLight.position.set(-0.08, 0.3, -0.12); group.add(candleLight);

    return {
      group,
      hits: { cross: hit },
      spots: { cross: crossSpot, bowl: bowlSpot },
      parts: {
        candles: {
          fade: 0.6,
          set(k, idle) {
            for (const { f, halo, i } of flames) {
              const fl = 1 + Math.sin(idle * 13 + i * 2) * 0.08;
              f.visible = k > 0.001; f.scale.set(k, k * fl, k); halo.material.uniforms.amt.value = k * 0.8;
            }
            candleLight.intensity = k * 0.9 * (1 + Math.sin(idle * 11) * 0.05);
          },
        },
        dip: {
          fade: 4.4,
          set(k, idle) {
            let x = rest[0], y = rest[1], z = rest[2], u = -1;
            if (k > 0 && k < 0.14) { const p = smooth(k / 0.14); x = lerp(rest[0], bx, p); z = lerp(rest[2], 0, p); y = 0.03 + 0.17 * Math.sin(p * Math.PI / 2); }
            else if (k >= 0.14 && k < 0.86) { u = (k - 0.14) / 0.72 * 3; x = bx; z = 0; y = 0.2 - 0.17 * Math.sin((u % 1) * Math.PI); }
            else if (k >= 0.86 && k < 1) { const q = smooth((k - 0.86) / 0.14); x = lerp(bx, rest[0], q); z = lerp(0, rest[2], q); y = 0.03 + 0.17 * Math.cos(q * Math.PI / 2); }
            cross.position.set(x, y, z);
            const f = u % 1;                                              // a ripple after each dip
            if (u >= 0 && f > 0.35) { const r = 0.02 + (f - 0.35) * 0.18; ripple.scale.setScalar(r); rippleMat.opacity = 0.8 * (1 - (f - 0.35) / 0.65); }
            else rippleMat.opacity = 0;
            const blessed = smooth((k - 0.14) / 0.72);
            waterMat.emissive.set("#0b1d33").lerp(new THREE.Color("#5fb6e6"), blessed * (0.85 + Math.sin(idle * 2.2) * 0.1));
            shine.material.uniforms.amt.value = blessed * (0.75 + Math.sin(idle * 2.6) * 0.12);
          },
        },
      },
    };
  };

  // ───────── holy water drops: three sprinkles ─────────
  PROPS.sprinkle = function (THREE) {
    const group = new THREE.Group(), drops = [];
    const mat = new THREE.MeshBasicMaterial({ color: "#d8f1ff" });
    for (let j = 0; j < 36; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), mat); m.visible = false; group.add(m);
      drops.push({ m, b: j % 3, a: (hash(j, 4, 1) - 0.5) * 1.1, s: 0.7 + hash(j, 8, 3) * 0.45, lift: 0.2 + hash(j, 2, 9) * 0.2 });
    }
    return {
      group,
      parts: {
        spray: {
          fade: 3.3,
          set(k) {
            for (const d of drops) {
              const u = clamp((k - d.b / 3) * 3 / 0.9);
              d.m.visible = k > 0 && k < 1 && u > 0 && u < 1;
              if (!d.m.visible) continue;
              const r = u * 0.85 * d.s;
              d.m.position.set(Math.sin(d.a) * r, u * d.lift - u * u * 0.95, Math.cos(d.a) * r);
            }
          },
        },
      },
    };
  };

  // ───────── the "your picture" card for this lesson: a dove over the water, not the Advent star ─────────
  const drawPicture = LessonCore.drawPicture;
  LessonCore.drawPicture = function (c, w, h, img, name) {
    if (img && (img.naturalWidth || img.width)) return drawPicture(c, w, h, img, name);
    c.save();
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#1f3566"); g.addColorStop(1, "#2f6aa3");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(255,240,210,0.55)"; c.lineWidth = Math.max(3, w / 90); c.setLineDash([w / 30, w / 45]);
    c.strokeRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88); c.setLineDash([]);
    const x = w / 2, y = h * 0.36, s = Math.min(w, h) / 220;            // a white dove
    c.fillStyle = "#ffffff";
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 30 * s, y - 30 * s, x - 48 * s, y - 12 * s); c.quadraticCurveTo(x - 24 * s, y - 2 * s, x - 6 * s, y + 8 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 30 * s, y - 30 * s, x + 48 * s, y - 12 * s); c.quadraticCurveTo(x + 24 * s, y - 2 * s, x + 6 * s, y + 8 * s); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(x, y + 6 * s, 9 * s, 18 * s, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x, y + 26 * s, 7 * s, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "rgba(220,240,255,0.8)"; c.lineWidth = Math.max(2, w / 120);
    for (let i = 0; i < 3; i++) { c.beginPath(); for (let xx = w * 0.2; xx <= w * 0.8; xx += 4) c.lineTo(xx, h * (0.62 + i * 0.06) + Math.sin(xx / (w / 30) + i) * h * 0.01); c.stroke(); }
    c.fillStyle = "#fff4e0"; c.textAlign = "center"; c.font = `800 ${Math.round(w / 9)}px Nunito, sans-serif`;
    c.fillText("Your picture", x, h * 0.9);
    c.restore();
  };
})();
