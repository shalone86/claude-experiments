/* DEMO — a scene cutaway: the presenter's voice carries on while the picture cuts to another place
 * with its own figure (John the Baptist at the Jordan), then returns.
 *
 * This is a technical demonstration, not a lesson. The narration is a draft by the assistant and has
 * NOT been reviewed by the owner. It quotes nothing; it restates Matthew 3:1-6, 11 and Mark 1:4-8 in
 * plain words. "Forerunner" is the traditional title. Check the wording before any real use.
 */
(function () {
  'use strict';
  const D = window.CatechismDirector;
  const CAM = {
    home:   { theta: 0.30, phi: 1.44, radius: 2.5, target: [0.05, 1.12, 0.05], rate: 1.0 },
    homeIn: { theta: 0.16, phi: 1.46, radius: 1.5, target: [0.02, 1.42, 0.0], rate: 1.2 },
    river:  { theta: 0.86, phi: 1.43, radius: 6.6, target: [0.1, 1.10, 0.9], rate: 1.0 },
    john:   { theta: 0.03, phi: 1.45, radius: 4.3, target: [0.0, 1.36, 0.3], rate: 1.0 }
  };
  D.play({
    lesson: 'Demo · Scene cutaway',
    title: 'John the Baptist',
    presenter: 'west_monk',
    audioBase: 'scenes/audio/demo-john-baptist/',
    character: { body: 'male', outfit: 'west_monk', wig: 'tonsure', beard: 'short', hairColor: '#3b261d', skin: '#cfa684', age: 0.55, pose: 'neutral' },
    lighting: 'caravaggio', backdrop: 'west', atmosphere: 'dust',
    places: {
      jordan: { backdrop: 'jordan', lighting: 'caravaggio', atmosphere: 'dust',
        character: { body: 'male', outfit: 'camel_tunic', wig: 'biblical', beard: 'full', hairColor: '#2a2018', skin: '#b98a5e', age: 0.4, build: 1 },
        // the people he is speaking to: they stand in front of him and face him
        figures: [
          { at: [-1.25, 1.9], body: 'male', tint: 0x7a4b3a, sash: 0x33241c, wig: 'crew', beard: 'full', hairColor: '#1d1712', skin: '#8a5a3c', age: 0.5, pose: 'hands_low' },
          { at: [-0.62, 2.4], body: 'female', tint: 0x4f5d6b, sash: 0x2c3640, veil: true, skin: '#c59a72', age: 0.3, pose: 'clasp_chest', scale: 0.95 },
          { at: [0.62, 2.0], body: 'male', tint: 0x6f6a5c, sash: 0x4a3a2a, wig: 'biblical', beard: 'full', hairColor: '#8a8478', skin: '#b98a5e', age: 0.95, pose: 'thinker' },
          { at: [1.35, 2.5], body: 'female', tint: 0x6a6a45, sash: 0x8a7a5a, veil: true, skin: '#a87850', age: 0.7, pose: 'heart', scale: 0.93 },
          { at: [2.0, 1.7], body: 'male', tint: 0x5a4a3a, sash: 0x2e2a22, wig: 'shortcurly', beard: 'short', hairColor: '#2a1c12', skin: '#6f4a32', age: 0.2, pose: 'attend', scale: 0.97 }
        ] }
    },
    intro: { eyebrow: 'Demo · not a lesson', heading: 'Cutting away to another scene', body: 'Half a minute. The presenter speaks, the picture cuts to John the Baptist at the Jordan, then comes back. Sound on.' },
    beats: [
      { audio: 'j1', dur: 3.2, gap: 0.8, pose: 'offer', camera: CAM.home, cut: true, move: { radius: -0.4, theta: -0.1 },
        caption: 'Before Jesus began to preach, another voice was heard first.' },
      { audio: 'j2', dur: 6.9, gap: 1.4, place: 'jordan', pose: 'preach', look: [0.3, 1.5, 2.2], camera: CAM.river, move: { radius: -1.5, theta: -0.20, target: [0, 0.08, -0.2] },
        headline: { text: 'John the Baptist', at: 0.3, hold: 4.0 },
        caption: 'John the Baptist lived in the wilderness, dressed in camel’s hair, and called the people to repent beside the river Jordan.' },
      { audio: 'j3', dur: 5.0, gap: 1.6, place: 'jordan', pose: 'herald', look: [-0.6, 1.5, 2.2], camera: CAM.john, cut: true, move: { radius: -0.6, theta: -0.05 },
        caption: 'He baptized with water, and he pointed beyond himself, to the one who was coming after him.' },
      { audio: 'j4', dur: 2.3, gap: 1.2, pose: 'open_hands', gestures: [{ at: 1.2, head: 'nod' }], camera: CAM.homeIn, move: { radius: 0.25, theta: 0.1 },
        caption: 'That is why the Church calls him the Forerunner.' },
      { camera: CAM.home, card: { eyebrow: 'Demo', heading: 'End of the demonstration', sections: [{ label: 'What you saw', text: 'One voice, two places. Any lesson can cut away like this to a person or a place it is explaining.' }] } }
    ]
  });
})();
