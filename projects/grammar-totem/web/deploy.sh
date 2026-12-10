#!/bin/sh
# Publishes Grammar Totem to https://shalonely.com/totem/
set -e
cd "$(dirname "$0")/.."
rm -rf web/public && mkdir -p web/public/totem
cp index.html web/public/totem/index.html
cd web && npx --yes wrangler@4 deploy
echo "Live: https://shalonely.com/totem/"
