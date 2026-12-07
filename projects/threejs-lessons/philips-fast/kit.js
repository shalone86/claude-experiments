// Extra kit pieces for the Philip's Fast lesson, added to the shared kit (core.js) without changing it.
// Load after core.js. If this prop proves useful, it can move into core.js's PROPS as it is.
(function (root) {
  "use strict";
  const { PROPS } = root.LessonCore;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const hash = (x, y, z) => (((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(z + 3, 83492791)) >>> 0) % 1000) / 1000;

  // A Nativity Fast wreath: a fir ring with `candles` candles (6 by default, one for each week of the fast; families
  // differ, so `candles: 7` and `colors:` follow the family's own custom). candle1..N can be lit, and placed
  // (`start: empty` leaves the brass holders bare until a build question puts each candle in).
  PROPS["fast-wreath"] = function (THREE, { glow, Vox, tint, spec }) {
    const N = clamp(Math.round(spec.candles ?? 6), 3, 8);
    const colors = [].concat(spec.colors || "#e8c36a");                // beeswax by default
    const V = 0.026, group = new THREE.Group();
    const ring = new Vox();
    const R = 8.6, r = 2.6, lim = 13;
    for (let x = -lim; x <= lim; x++) for (let z = -lim; z <= lim; z++) for (let y = 0; y <= 5; y++) {
      if (Math.hypot(Math.hypot(x, z) - R, (y - 1.6) * 1.15) <= r) {
        const h = hash(x, y, z);
        ring.set(x, y, z, h < 0.05 ? "#c43b3b" : h < 0.4 ? "#1f6b34" : h < 0.7 ? "#2b8741" : "#175a2a");
      }
    }
    // a red bow at the front
    ring.box(-2, 3, 11, 2, 4, 12, "#a32a2a"); ring.set(-3, 4, 12, "#bd3a3a"); ring.set(3, 4, 12, "#bd3a3a");
    ring.box(-1, 1, 12, -1, 2, 12, "#a32a2a"); ring.box(1, 1, 12, 1, 2, 12, "#a32a2a");
    // candle1 at the front left (where the wreath shots see it best), then round the ring
    const angles = Array.from({ length: N }, (_, i) => -Math.PI * 0.25 - i * (2 * Math.PI / N));
    for (const a of angles) {                                          // a brass holder under each candle
      const cx = Math.round(Math.sin(a) * R), cz = Math.round(Math.cos(a) * R);
      ring.box(cx - 2, 3, cz - 2, cx + 1, 3, cz + 1, (x, y, z) => (hash(x, y, z) < 0.5 ? "#c9a24a" : "#b08a3a"));
      for (let x = cx - 2; x <= cx + 1; x++) for (let z = cz - 2; z <= cz + 1; z++) for (let y = 4; y <= 6; y++) ring.m.delete(`${x},${y},${z}`);
    }
    const ringM = ring.mesh(THREE, V); ringM.position.set(-0.5 * V, 0, -0.5 * V); group.add(ringM);
    const parts = {}, hits = {}, places = {}, spots = {};
    angles.forEach((a, i) => {
      const cg = new THREE.Group();
      const c = new Vox();
      c.box(-1, 0, -1, 0, 8, 0, tint(colors[i % colors.length], 0.05));
      c.set(-1, 9, -1, "#3a2a20");
      cg.add(c.mesh(THREE, V));
      const baseY = 4 * V;
      cg.position.set(Math.sin(a) * R * V, baseY, Math.cos(a) * R * V);
      group.add(cg);
      const key = `candle${i + 1}`;
      places[key] = {
        set(k) {                                                         // drops in from above with a little bounce
          cg.visible = k > 0.001;
          const e = smooth(k);
          cg.position.y = baseY + (1 - e) * 0.3 + Math.sin(clamp((k - 0.6) / 0.4) * Math.PI) * 0.025;
        },
      };
      const flame = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.BoxGeometry(V * 1.6, V * 3, V * 1.6), new THREE.MeshBasicMaterial({ color: "#ff9a2a" }));
      const inner = new THREE.Mesh(new THREE.BoxGeometry(V * 0.9, V * 1.8, V * 0.9), new THREE.MeshBasicMaterial({ color: "#fff4c2" }));
      outer.position.y = V * 11.6; inner.position.y = V * 11.2;
      const halo = glow("#ffb347", 0.5); halo.position.y = V * 11.8;
      flame.add(outer, inner, halo); flame.position.set(-0.5 * V, 0, -0.5 * V);
      cg.add(flame);
      const light = new THREE.PointLight("#ffa04a", 0, 2.2, 2); light.position.set(0, V * 12, 0); cg.add(light);
      const spot = new THREE.Object3D(); spot.position.set(cg.position.x, baseY + 0.14, cg.position.z); group.add(spot);
      spots[key] = spot;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.14; cg.add(hit);
      hits[key] = hit;
      parts[key] = {
        fade: 0.45,
        set(k, idle) {
          flame.visible = k > 0.001;
          const f = 1 + Math.sin(idle * 13 + i) * 0.08 + Math.sin(idle * 7.3 + i * 2) * 0.06;
          flame.scale.set(k, k * f, k);
          halo.material.uniforms.amt.value = k * (0.85 + Math.sin(idle * 9 + i) * 0.1);
          light.intensity = k * 1.1 * f;
        },
      };
    });
    return { group, parts, hits, places, spots };
  };
})(typeof window !== "undefined" ? window : globalThis);
