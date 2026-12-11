#!/usr/bin/env bash
# Encodes machine 2's promo videos, their posters and the drawer clip for /retr0bit.
#   tools/retr0bit/encode_media.sh ../retro-launcher        (the app's repo; reads demo/)
# Run tools/retr0bit/record_demo.mjs first: the drawer clip starts from its home.webp.
# Promos: 1280x720 and 720x1280, H.264 + AAC 96 kb/s, +faststart, at most 4 MB each (CRF 30, or a
# two-pass at the bitrate that fits when CRF 30 is too big). Posters: the title card at 8 s.
set -euo pipefail
APP=$(cd "${1:?usage: encode_media.sh <retro-launcher repo>}" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
OUT=$ROOT/retr0bit/media
BUILD=$HERE/build
mkdir -p "$OUT/demo" "$BUILD"
LIMIT=4000000

promo() {  # <source> <name> <w> <h>
  local src=$1 out=$OUT/$2.mp4 w=$3 h=$4
  local vf="scale=$w:$h:flags=lanczos"
  ffmpeg -v error -y -i "$src" -vf "$vf" -c:v libx264 -preset veryslow -crf 30 -pix_fmt yuv420p \
    -c:a aac -b:a 96k -movflags +faststart "$out"
  if [ "$(stat -c %s "$out")" -gt $LIMIT ]; then
    local dur kbps
    dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$src")
    kbps=$(python3 -c "print(int(($LIMIT * 8 * 0.96 / $dur - 96000) / 1000))")
    echo "$2: CRF 30 is over 4 MB; two-pass at ${kbps} kb/s"
    ffmpeg -v error -y -i "$src" -vf "$vf" -c:v libx264 -preset veryslow -b:v ${kbps}k -pass 1 \
      -passlogfile "$BUILD/$2" -an -f mp4 /dev/null
    ffmpeg -v error -y -i "$src" -vf "$vf" -c:v libx264 -preset veryslow -b:v ${kbps}k -pass 2 \
      -passlogfile "$BUILD/$2" -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart "$out"
  fi
  ffmpeg -v error -y -ss 8 -i "$src" -frames:v 1 -vf "$vf" -c:v libwebp -quality 82 "$OUT/$2.webp"
  echo "$2: $(stat -c %s "$out") bytes"
}
promo "$APP/demo/promo_16x9.mp4" promo-16x9 1280 720
promo "$APP/demo/promo_9x16.mp4" promo-9x16 720 1280

# the drawer: home, then the drawer sliding in from the right and its list scrolling a little
rm -rf "$BUILD/drawer"
python3 "$HERE/demo_frames.py" drawer "$OUT/demo/home.webp" "$APP/demo/source/assets/shot-drawer-v2.png" "$BUILD/drawer"
ffmpeg -v error -y -framerate 30 -i "$BUILD/drawer/%03d.png" -c:v libx264 -preset veryslow -crf 26 \
  -pix_fmt yuv420p -an -movflags +faststart "$OUT/demo/drawer.mp4"
echo "drawer: $(stat -c %s "$OUT/demo/drawer.mp4") bytes"
