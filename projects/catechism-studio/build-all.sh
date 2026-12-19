#!/bin/bash
# Rebuild every standalone page (one HTML file each, with the scene, player and audio inside).
# Run after changing the studio file, scenes/director.js, a scene file or any audio.
set -e
cd "$(dirname "$0")"
python3 scenes/build-standalone.py demo-john-baptist demo-john-baptist demo-john-baptist.html west_monk
python3 scenes/build-standalone.py lesson-05-creator lesson-05-west-monk lesson-05-scene.html west_monk
for w in west_monk east_monk west_nun east_nun; do
  d=${w//_/-}
  python3 scenes/build-standalone.py lesson-05-creator "lesson-05-$d" "lesson-05-$d.html" "$w"
done
