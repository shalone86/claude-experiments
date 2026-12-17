#!/bin/sh
# Publishes Cycle Chart (app + sync worker) to https://shalonely.com/cyclechart/
set -e
cd "$(dirname "$0")"
rm -rf public && mkdir -p public/cyclechart
cp app/index.html app/manifest.webmanifest app/sw.js app/icon-192.png app/icon-512.png app/apple-touch-icon.png public/cyclechart/
npx --yes wrangler@4.164.0 d1 migrations apply cycle-chart-sync --remote
npx --yes wrangler@4.164.0 deploy
echo "Live: https://shalonely.com/cyclechart/"
