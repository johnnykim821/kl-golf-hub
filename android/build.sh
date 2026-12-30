#!/bin/bash
# Requires JDK 17, Android SDK platform 36 and Build Tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")"
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
platform="$ANDROID_HOME/platforms/android-36/android.jar"
keys="${KL_SIGNING_DIR:-$HOME/.local/share/kl-fairway/android}"
test -f "$keys/release.p12" && test -f "$keys/release.pass" || {
  echo "Missing KL signing key. Restore the original signing directory before building." >&2
  exit 1
}
mkdir -p build
work=$(mktemp -d build/tmp.XXXXXXXX)
mkdir -p "$work/gen" "$work/classes"
"$tools/aapt2" compile --dir res -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --java "$work/gen" \
  -o "$work/app.apk" "$work/res.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform" \
  -classpath "$tools/core-lambda-stubs.jar" -d "$work/classes" src/*.java "$work"/gen/io/github/johnnykim821/klfairway/R.java
jar cf "$work/code.jar" -C "$work/classes" .
"$tools/d8" --release --min-api 26 --lib "$platform" --output "$work" "$work/code.jar"
(cd "$work" && zip -q -X app.apk classes.dex)
"$tools/zipalign" -f -p 4 "$work/app.apk" "$work/aligned.apk"
apk=build/KL-Fairway.apk
"$tools/apksigner" sign --ks "$keys/release.p12" --ks-pass "file:$keys/release.pass" \
  --ks-key-alias fairway --out "$apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/zipalign" -c 4 "$apk"
shasum -a 256 "$apk"
