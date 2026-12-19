/* Lesson 5 — God the Father Almighty, Creator of Heaven and Earth
 * Scene: "The Artist and the Lamp"  (DRAFT — script and checkpoint await the owner's review)
 *
 * Quotes were checked word-for-word on 2026-12-18 against:
 *   CCC 295, CCC 301 .............. https://www.vatican.va/archive/ENG0015/__P19.HTM
 *   Christ – Our Pascha 106, 107 .. the owner's PDF (2nd English ed.), section III.A.1
 * Footnote markers are dropped. Line-break hyphens in the PDF ("cre-ating", "master-piece") are joined.
 * The watchmaker contrast paraphrases CCC 285 (Deism) and is not presented as a quotation.
 * The closing card is the lesson's scratch prompt, copied from catholic_courses_50_lessons.json.
 */
(function () {
  'use strict';
  const D = window.CatechismDirector, S = window.CatechismStudio, THREE = S.THREE;

  const TABLE = { x: 0.80, z: 0.34, top: 0.80 };
  const CAM = {
    wide:  { theta: 0.42, phi: 1.42, radius: 3.3, target: [0.30, 1.02, 0.10], rate: 1.2 },
    face:  { theta: 0.20, phi: 1.46, radius: 1.45, target: [0.02, 1.42, 0.0], rate: 1.2 },
    east:  { theta: 0.62, phi: 1.40, radius: 2.1, target: [0.32, 1.12, 0.12], rate: 1.0 },
    table: { theta: 0.16, phi: 1.12, radius: 1.30, target: [TABLE.x, TABLE.top + 0.06, TABLE.z], rate: 1.4 },
    lamp:  { theta: -0.10, phi: 1.22, radius: 0.95, target: [TABLE.x + 0.22, TABLE.top + 0.10, TABLE.z], rate: 1.2 },
    close: { theta: 0.30, phi: 1.44, radius: 2.5, target: [0.25, 1.10, 0.10], rate: 0.9 }
  };

  function build(studio, stage) {
    const M = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7 }, o || {}));
    const mesh = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

    // Table
    const wood = M(0x5a3d26, { roughness: 0.8 }), woodDark = M(0x3f2a1a, { roughness: 0.85 });
    const table = new THREE.Group(); table.position.set(TABLE.x, 0, TABLE.z); table.rotation.y = -0.10; stage.add(table);
    mesh(new THREE.BoxGeometry(0.98, 0.04, 0.50), wood, table, 0, TABLE.top - 0.02, 0);
    mesh(new THREE.BoxGeometry(0.90, 0.07, 0.42), woodDark, table, 0, TABLE.top - 0.075, 0);
    [[-0.43, -0.19], [0.43, -0.19], [-0.43, 0.19], [0.43, 0.19]].forEach(([x, z]) => mesh(new THREE.BoxGeometry(0.05, TABLE.top - 0.04, 0.05), woodDark, table, x, (TABLE.top - 0.04) / 2, z));

    const item = x => { const g = new THREE.Group(); g.position.set(x, TABLE.top, 0.02); table.add(g); return g; };

    // Mug
    const mug = item(-0.33);
    const clay = M(0xb9683f, { roughness: 0.55 });
    mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.085, 24, 1, true), clay, mug, 0, 0.0425, 0).material.side = THREE.DoubleSide;
    mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 24), clay, mug, 0, 0.003, 0);
    mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.002, 24), M(0x2a1a10, { roughness: 0.3 }), mug, 0, 0.066, 0);   // coffee
    const handle = mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI), clay, mug, 0.040, 0.044, 0); handle.rotation.z = -Math.PI / 2;

    // Leaf sprig in a small glass
    const leaf = item(-0.11);
    mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.07, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide }), leaf, 0, 0.035, 0);
    const green = M(0x4d7a3a, { roughness: 0.6, side: THREE.DoubleSide }), stemMat = M(0x5b4a2a);
    const stem = mesh(new THREE.CylinderGeometry(0.0028, 0.0035, 0.24, 6), stemMat, leaf, 0.012, 0.12, 0); stem.rotation.z = -0.12;
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, y = 0.10 + i * 0.022;
      const lf = mesh(new THREE.SphereGeometry(0.022, 10, 8), green, leaf, 0.012 + (y - 0.12) * 0.12 + side * 0.022, y, 0);
      lf.scale.set(1, 0.45, 0.12); lf.rotation.set(0.3 * side, 0.4 * side, side * 0.75);
    }
    const tipLeaf = mesh(new THREE.SphereGeometry(0.022, 10, 8), green, leaf, 0.028, 0.255, 0); tipLeaf.scale.set(0.5, 1, 0.12);

    // Pocket watch, propped on its chain so the face reads from the camera
    const watch = item(0.11);
    const gold = M(0xc9a24a, { roughness: 0.3, metalness: 0.8 });
    const w = new THREE.Group(); w.position.set(0, 0.034, 0); w.rotation.x = -1.05; watch.add(w);
    mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.012, 32), gold, w).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.002, 32), M(0xf4efe2, { roughness: 0.4 }), w, 0, 0, 0.0065).rotation.x = Math.PI / 2;
    const ink = M(0x16130f);
    for (let h = 0; h < 12; h++) { const a = h / 12 * Math.PI * 2; mesh(new THREE.BoxGeometry(0.002, 0.006, 0.001), ink, w, Math.sin(a) * 0.029, Math.cos(a) * 0.029, 0.008).rotation.z = -a; }
    const hourHand = mesh(new THREE.BoxGeometry(0.003, 0.018, 0.001), ink, w, 0, 0, 0.0085); hourHand.geometry.translate(0, 0.008, 0); hourHand.rotation.z = -1.0;
    const minHand = mesh(new THREE.BoxGeometry(0.002, 0.027, 0.001), ink, w, 0, 0, 0.0090); minHand.geometry.translate(0, 0.012, 0);
    mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 10), gold, w, 0, 0.046, 0);
    mesh(new THREE.TorusGeometry(0.009, 0.002, 6, 14), gold, w, 0, 0.058, 0);
    for (let k = 0; k < 9; k++) { const l = mesh(new THREE.TorusGeometry(0.006, 0.0015, 5, 10), gold, watch, 0.03 + k * 0.011, 0.004, -0.06 - Math.sin(k * 0.7) * 0.012); l.rotation.set(Math.PI / 2, 0, k % 2 ? 0.6 : -0.6); }

    // Vigil lamp: brass stand, red glass, a flame that is fed
    const lamp = item(0.33);
    const brass = M(0xb8893a, { roughness: 0.35, metalness: 0.85 });
    mesh(new THREE.CylinderGeometry(0.040, 0.048, 0.010, 24), brass, lamp, 0, 0.005, 0);
    mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.060, 12), brass, lamp, 0, 0.040, 0);
    mesh(new THREE.CylinderGeometry(0.030, 0.012, 0.014, 20), brass, lamp, 0, 0.076, 0);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xb01a1a, emissive: 0x8a1408, emissiveIntensity: 0.9, transparent: true, opacity: 0.72, roughness: 0.15, side: THREE.DoubleSide });
    mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.060, 24, 1, true), glassMat, lamp, 0, 0.112, 0).castShadow = false;
    mesh(new THREE.CylinderGeometry(0.031, 0.025, 0.030, 20), M(0xd8b24a, { roughness: 0.25, transparent: true, opacity: 0.85 }), lamp, 0, 0.098, 0).castShadow = false; // oil
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    const flame = mesh(new THREE.SphereGeometry(0.010, 12, 10), flameMat, lamp, 0, 0.132, 0); flame.castShadow = false; flame.scale.set(0.8, 1.9, 0.8);
    const glow = new THREE.PointLight(0xff9a4a, 0.9, 1.6, 1.8); glow.position.set(0, 0.15, 0); lamp.add(glow);

    // Gold rings on the table that pulse under each object while the scene waits for a tap
    const rings = [mug, leaf, watch, lamp].map(g => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.058, 0.066, 40), new THREE.MeshBasicMaterial({ color: 0xd9b25c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.0015; g.add(r); return r;
    });

    const st = { flame, glow, glassMat, minHand, hourHand, rings, lampBoost: 0, lampTarget: 0 };
    return { tappables: { mug, leaf, watch, lamp }, st, reset() { st.lampTarget = 0; } };
  }

  function tick(dt, t, info) {
    const st = info.built.st;
    st.lampBoost += (st.lampTarget - st.lampBoost) * Math.min(1, dt * 3);
    const flick = 1 + Math.sin(t * 11.3) * 0.08 + Math.sin(t * 23.7) * 0.05;
    st.flame.scale.set(0.8 + st.lampBoost * 0.25, (1.9 + st.lampBoost * 0.9) * flick, 0.8 + st.lampBoost * 0.25);
    st.glow.intensity = (0.9 + st.lampBoost * 1.6) * flick;
    st.glassMat.emissiveIntensity = 0.9 + st.lampBoost * 0.9;
    st.minHand.rotation.z = -t * 0.35;                       // the watch runs on by itself
    st.hourHand.rotation.z = -1.0 - t * 0.03;
    const want = info.awaiting ? 0.55 + Math.sin(t * 4) * 0.35 : 0;
    st.rings.forEach(r => { r.material.opacity += (want - r.material.opacity) * Math.min(1, dt * 6); r.scale.setScalar(1 + (info.awaiting ? Math.sin(t * 4) * 0.06 : 0)); });
  }

  D.play({
    lesson: 'Lesson 5 · Part 1: The Faith We Profess',
    title: 'God the Father Almighty, Creator of Heaven and Earth',
    audioBase: 'scenes/audio/lesson-05/',
    // one recording per presenter (voices chosen by the owner, 2026-12-18); the folder above is the old placeholder
    presenter: 'west_monk',
    audioBases: { west_monk: 'scenes/audio/lesson-05-west-monk/', east_monk: 'scenes/audio/lesson-05-east-monk/', west_nun: 'scenes/audio/lesson-05-west-nun/', east_nun: 'scenes/audio/lesson-05-east-nun/' },
    // Presenters are monks and nuns only (owner's decision, 2026-12-18): no priests, no names, no introductions.
    character: { body: 'male', outfit: 'west_monk', wig: 'tonsure', beard: 'short', hairColor: '#3b261d', skin: '#cfa684', age: 0.55, pose: 'neutral' },
    lighting: 'caravaggio',
    backdrop: 'west',
    atmosphere: 'dust',
    poseSeconds: 1.3,
    build, tick,
    intro: {
      eyebrow: 'Lesson 5 · Scene draft',
      heading: 'The Artist and the Lamp',
      body: 'A two-minute scene on God the Creator, with one tap-the-object checkpoint and a short review at the end. Sound on.'
    },
    beats: [
      { audio: 'l1', dur: 6.4, pose: 'offer', gestures: [{ at: 2.5, pose: 'book', look: false }, { at: 4.4, pose: 'shrug', look: 'camera' }], camera: CAM.wide, cut: true, move: { radius: -0.5, theta: -0.16, target: [0, 0.08, 0] },
        headline: { text: 'Why is there anything at all?', at: 3.6, hold: 3.4 },
        caption: 'Pick up something ordinary. A mug. A leaf. Look at your own hand. Why is there anything here at all?' },
      { audio: 'l2', dur: 11.6, pose: 'accusation', camera: CAM.face, move: { radius: -0.22, theta: 0.22, phi: -0.04 },
        caption: 'The Catechism of the Catholic Church answers plainly.',
        quote: { tradition: 'West', cite: 'CCC 295', at: 3.3, emphasis: ['wisdom', 'necessity', 'fate', 'chance'], text: 'We believe that God created the world according to his wisdom. It is not the product of any necessity whatever, nor of blind fate or chance.' },
        // cutaway: the quotation's own contrast, set side by side (words taken from CCC 295)
        cutaway: { kind: 'compare', at: 5.4, title: 'Why is there a world?',
          left: { heading: 'Not from', points: [{ text: 'necessity', at: 8.3 }, { text: 'blind fate', at: 9.7 }, { text: 'chance', at: 10.3 }] },
          right: { heading: 'But from', points: [{ text: 'his wisdom', at: 5.9 }] } } },
      { audio: 'l3', dur: 12.5, pose: 'explain', camera: CAM.east, cut: true, move: { radius: -0.35, theta: -0.30, target: [0.12, -0.06, 0.05] },
        caption: 'The Christian East says the same thing with an artist’s eye.',
        quote: { tradition: 'East', cite: 'Christ – Our Pascha 107', at: 6.4, emphasis: ['artist', 'masterpiece', 'delights'], text: 'Like an artist, God creates a masterpiece; he examines his creation with attention, and he delights in it.' } },
      { audio: 'l4', dur: 7.2, pose: 'neutral', look: 'watch', camera: CAM.table, move: { radius: -0.12, theta: 0.18, phi: 0.05 },
        headline: { text: 'Did the artist walk away?', at: 0.3, hold: 2.6 },
        caption: 'But did the artist finish, and walk away? Tap the object that shows how creation stays in being.',
        checkpoint: {
          question: 'Which object shows how creation stays in being?',
          options: { mug: 'Mug', leaf: 'Leaf', watch: 'Watch', lamp: 'Lamp' },
          review: 'The lamp. A flame burns only while it is fed, and God upholds and sustains his creatures at every moment (CCC 301).',
          correct: 'lamp', hint: 'Tap the mug, the leaf, the watch or the lamp',
          onPick(name, right, built) { if (right) built.st.lampTarget = 1; },
          feedback: {
            lamp: { audio: 'l4yes', dur: 3.6, caption: 'Yes. The lamp. A flame burns only while it is fed.' },
            watch: { audio: 'l4watch', dur: 7.0, caption: 'Not the watch. A watch runs on its own once it is wound. That is the picture the Church sets aside. Try again.' },
            other: { audio: 'l4no', dur: 3.8, caption: 'Not quite. Look for the one that only shines while it is being fed.' }
          }
        } },
      { audio: 'l5', dur: 15.8, pose: 'blessing', look: 'lamp', camera: CAM.lamp, cut: true, lighting: 'vigil', move: { radius: 1.05, theta: 0.42, phi: 0.20, target: [-0.34, 0.40, 0] },
        caption: 'The Catechism says:',
        quote: { tradition: 'West', cite: 'CCC 301', at: 1.5, emphasis: ['abandon', 'every', 'moment', 'upholds', 'sustains'], text: 'With creation, God does not abandon his creatures to themselves. He not only gives them being and existence, but also, and at every moment, upholds and sustains them in being, enables them to act and brings them to their final end.' },
        // cutaway: stays in the scene and labels the two props the checkpoint was about
        cutaway: { kind: 'labels', items: [{ on: 'watch', text: 'Wound once, then runs alone', at: 2.6, until: 8.0 }, { on: 'lamp', text: 'Burns only while it is fed', at: 8.6 }] } },
      { audio: 'l6', dur: 10.7, pose: 'clasp_chest', gestures: [{ at: 3.3, pose: 'count1' }, { at: 6.3, pose: 'count2' }, { at: 8.7, pose: 'count3' }], camera: CAM.close, move: { radius: -0.7, theta: -0.34, target: [-0.18, 0.22, -0.05] },
        caption: 'And Christ – Our Pascha:',
        quote: { tradition: 'East', cite: 'Christ – Our Pascha 106', at: 1.9, emphasis: ['always', 'present', 'creating'], text: 'God is the Creator. This means that God not only created the world, but that he is always present in his creation, and that he is always creating.' },
        // cutaway: the three claims of the sentence as a chain (words taken from Christ – Our Pascha 106)
        cutaway: { kind: 'chain', at: 3.0, title: 'God is the Creator',
          items: [{ text: 'He created the world', at: 3.6 }, { text: 'He is always present in it', at: 6.6 }, { text: 'He is always creating', at: 9.0 }] } },
      { audio: 'l7', dur: 4.5, pose: 'offer', gestures: [{ at: 2.4, head: 'nod' }], camera: CAM.wide, move: { radius: 0.5, theta: 0.12 },
        headline: { text: 'Your page is waiting.', at: 2.2, hold: 3 },
        caption: 'So take a pencil, and the nearest ordinary thing. Your page is waiting.' },
      { camera: CAM.wide,
        card: {
          eyebrow: 'Lesson 5 · Pencil and paper',
          heading: 'Burst & Focus',
          sections: [
            { label: 'Burst', text: 'Pick one ordinary object in the room (a mug, leaf, or your own hand) and fill half the page with a blind contour sketch without looking down at the paper.' },
            { label: 'Focus', text: 'Underneath, write one detail about how it is put together that makes you grateful.' }
          ]
        } }
    ]
  });
})();
