#!/usr/bin/env bash
# Builds dist/three-feed.apk without Gradle, using Ubuntu's Android tools:
#   sudo apt-get install -y android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange
#
# Signing: updates only install over the old app when they are signed with the
# same key. Point KEYSTORE at the saved key (it is not kept in git). If the file
# doesn't exist, a new key is made there, and the next build must use it.
#   KEYSTORE=/path/to/three-feed.keystore ./build.sh
set -euo pipefail

cd "$(dirname "$0")"
ROOT=$(pwd)
SDK=${ANDROID_SDK:-/usr/lib/android-sdk}
JAR="$SDK/platforms/android-23/android.jar"
KEYSTORE=${KEYSTORE:-$ROOT/.keys/three-feed.keystore}
KS_PASS=${KS_PASS:-threefeed}
ALIAS=three-feed
OUT="$ROOT/build"
DIST="$ROOT/dist"

for tool in aapt dalvik-exchange zipalign apksigner javac keytool; do
  command -v "$tool" >/dev/null || { echo "Missing $tool (see the top of build.sh)"; exit 1; }
done
[ -f "$JAR" ] || { echo "Missing $JAR (apt-get install android-sdk-platform-23)"; exit 1; }

echo "1/6 check the feed code"
node --check web/app.js
node --check web/sources.js

rm -rf "$OUT" && mkdir -p "$OUT/classes" "$OUT/assets/web" "$OUT/gen" "$DIST"

echo "2/6 copy the web app into assets"
cp web/*.html web/*.css web/*.js "$OUT/assets/web/"

echo "3/6 compile Java"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$JAR" -d "$OUT/classes" \
  $(find app/java -name '*.java')

echo "4/6 convert to dex"
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"

echo "5/6 package"
aapt package -f -M app/AndroidManifest.xml -S app/res -A "$OUT/assets" \
  -I "$JAR" -F "$OUT/unsigned.apk"
( cd "$OUT" && aapt add unsigned.apk classes.dex >/dev/null )
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "6/6 sign"
if [ ! -f "$KEYSTORE" ]; then
  echo "   no key at $KEYSTORE, making a new one"
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -noprompt -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Three Feed, O=Personal" >/dev/null
fi
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --ks-key-alias "$ALIAS" \
  --min-sdk-version 24 --out "$DIST/three-feed.apk" "$OUT/aligned.apk"
apksigner verify "$DIST/three-feed.apk"

echo
echo "Built $DIST/three-feed.apk ($(du -h "$DIST/three-feed.apk" | cut -f1))"
