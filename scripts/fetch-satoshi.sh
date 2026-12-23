#!/usr/bin/env bash
# Satoshi (the brand's heading font) is free to use in our app and website, but its licence (Fontshare FFL)
# forbids sharing it through a public repository, so it's git-ignored and fetched from Fontshare here.
# Run before building the app or website; does nothing if the files are already there.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
APP="$ROOT/app/assets/fonts" WEB="$ROOT/web/src/app/fonts"
[[ -f "$APP/Satoshi-Medium.ttf" && -f "$APP/Satoshi-Bold.ttf" && -f "$WEB/Satoshi-Variable.woff2" ]] && exit 0
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
curl -fsSL -o "$TMP/satoshi.zip" https://api.fontshare.com/v2/fonts/download/satoshi
unzip -q "$TMP/satoshi.zip" -d "$TMP"
F="$TMP/Satoshi_Complete/Fonts/WEB/fonts"
mkdir -p "$APP" "$WEB"
cp "$F/Satoshi-Medium.ttf" "$F/Satoshi-Bold.ttf" "$TMP/Satoshi_Complete/License/FFL.txt" "$APP/"
mv "$APP/FFL.txt" "$APP/Satoshi-FFL.txt"
cp "$F/Satoshi-Variable.woff2" "$WEB/"
echo "Satoshi fetched from Fontshare"
