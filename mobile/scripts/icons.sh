#!/usr/bin/env bash
# App icon and splash, drawn from the project's own SVGs.
# Needs a Chromium for the SVG → PNG step, then ImageMagick for the sizes:
#   CHROMIUM_PATH=/path/to/chromium bash scripts/icons.sh
# The PNGs are committed, so a normal build never runs this.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RES="$ROOT/android/app/src/main/res"
# The square icon (site favicon) for the legacy launcher icon, and the same mark
# without the square for the adaptive foreground, whose background is the yellow.
SRC="$ROOT/../src/app/icon.svg"
MARK="$ROOT/assets/mark.svg"
WORK="$(mktemp -d)"
# Node resolves `playwright-core` from the repository root, so the helper lives there too.
HELPER="$ROOT/../.icon-svg2png.mjs"
BG="#ffc501"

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

render() { ( cd "$ROOT/.." && CHROMIUM_PATH="$CHROMIUM_PATH" node "$HELPER" "$1" "$2" ); }
render "$SRC" "$WORK/icon.png"
render "$MARK" "$WORK/mark.png"

# 1) Launcher icons, square and round, for every density.
for entry in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d="${entry%%:*}"; s="${entry##*:}"
  convert "$WORK/icon.png" -resize "${s}x${s}" -depth 8 "$RES/mipmap-$d/ic_launcher.png"
  convert "$WORK/icon.png" -resize "${s}x${s}" \
    \( -size "${s}x${s}" xc:black -fill white -draw "circle $((s / 2)),$((s / 2)) $((s / 2)),0" \) \
    -alpha off -compose CopyOpacity -composite -depth 8 "$RES/mipmap-$d/ic_launcher_round.png"
done

# 2) Adaptive foreground: the mark sits inside the safe zone of a 108dp canvas.
for entry in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  d="${entry%%:*}"; s="${entry##*:}"
  inner=$((s * 72 / 100))
  convert -size "${s}x${s}" xc:none \
    \( "$WORK/mark.png" -resize "${inner}x${inner}" \) -gravity center -composite -depth 8 \
    "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# 3) Splash screens: the brand colour with the mark in the middle, same sizes as the template.
for file in "$RES"/drawable*/splash.png; do
  read -r w h < <(identify -format "%w %h\n" "$file")
  size=$((w < h ? w : h))
  mark=$((size * 34 / 100))
  convert -size "${w}x${h}" "xc:$BG" \
    \( "$WORK/mark.png" -resize "${mark}x${mark}" \) -gravity center -composite -depth 8 \
    "$file"
done

rm -rf "$WORK" "$HELPER"
echo "icons and splash written to $RES"
