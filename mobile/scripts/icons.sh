#!/usr/bin/env bash
# App icon and splash, drawn from the site's own icon (src/app/icon.svg).
# Needs a Chromium for the SVG → PNG step, then ImageMagick for the sizes:
#   CHROMIUM_PATH=/path/to/chromium bash scripts/icons.sh
# The PNGs are committed, so a normal build never runs this.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RES="$ROOT/android/app/src/main/res"
SRC="$ROOT/../src/app/icon.svg"
WORK="$(mktemp -d)"
# Node resolves `playwright-core` from the repository root, so the helper lives there too.
HELPER="$ROOT/../.icon-svg2png.mjs"
BG="#151835"

# 1) The SVG at 1024 px, through the same Chromium the e2e tests use.
cat > "$HELPER" <<'JS'
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const svg = readFileSync(process.argv[2], "utf8");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><body style="margin:0;background:transparent">${svg.replace("<svg", '<svg width="1024" height="1024"')}</body>`);
await page.screenshot({ path: process.argv[3], omitBackground: true });
await browser.close();
JS
if [ ! -x "${CHROMIUM_PATH:-}" ] && ! command -v playwright-core >/dev/null 2>&1; then
  echo "CHROMIUM_PATH (and the root node_modules) are needed for the SVG step" >&2
fi
( cd "$ROOT/.." && CHROMIUM_PATH="$CHROMIUM_PATH" node "$HELPER" "$SRC" "$WORK/icon.png" )

round() { convert "$WORK/icon.png" -resize "$1x$1" "$2"; }

# 2) Launcher icons (legacy and round) for every density.
for entry in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d="${entry%%:*}"; s="${entry##*:}"
  round "$s" "$RES/mipmap-$d/ic_launcher.png"
  convert "$WORK/icon.png" -resize "${s}x${s}" \
    \( -size "${s}x${s}" xc:black -fill white -draw "circle $((s/2)),$((s/2)) $((s/2)),0" \) \
    -alpha off -compose CopyOpacity -composite "$RES/mipmap-$d/ic_launcher_round.png"
done

# 3) Adaptive foreground: the icon sits inside the safe zone of a 108dp canvas.
for entry in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  d="${entry%%:*}"; s="${entry##*:}"
  inner=$((s * 62 / 100))
  convert -size "${s}x${s}" xc:none \
    \( "$WORK/icon.png" -resize "${inner}x${inner}" \) -gravity center -composite \
    "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# 4) Splash screens: the brand colour with the mark in the middle, same sizes as the template.
for file in "$RES"/drawable*/splash.png; do
  read -r w h < <(identify -format "%w %h" "$file")
  size=$((w < h ? w : h))
  mark=$((size * 34 / 100))
  convert -size "${w}x${h}" "xc:$BG" \
    \( "$WORK/icon.png" -resize "${mark}x${mark}" \) -gravity center -composite \
    "$file"
done

rm -rf "$WORK" "$HELPER"
echo "icons and splash written to $RES"
