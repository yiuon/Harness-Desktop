#!/bin/bash
set -euo pipefail

script_dir="$(cd "$(dirname "$0")" && pwd)"
project_root="$(cd "$script_dir/.." && pwd)"
cache_root="$project_root/.cache"
source_png="$project_root/resources/icon.png"
output_icns="$project_root/resources/icon.icns"

mkdir -p "$cache_root"
temp_root="$(mktemp -d "$cache_root/mac-icon.XXXXXX")"
iconset="$temp_root/HarnessDesktop.iconset"
mkdir -p "$iconset"
trap 'rm -rf -- "$temp_root"' EXIT

sips -z 16 16 "$source_png" --out "$iconset/icon_16x16.png" >/dev/null
sips -z 32 32 "$source_png" --out "$iconset/icon_16x16@2x.png" >/dev/null
sips -z 32 32 "$source_png" --out "$iconset/icon_32x32.png" >/dev/null
sips -z 64 64 "$source_png" --out "$iconset/icon_32x32@2x.png" >/dev/null
sips -z 128 128 "$source_png" --out "$iconset/icon_128x128.png" >/dev/null
sips -z 256 256 "$source_png" --out "$iconset/icon_128x128@2x.png" >/dev/null
sips -z 256 256 "$source_png" --out "$iconset/icon_256x256.png" >/dev/null
sips -z 512 512 "$source_png" --out "$iconset/icon_256x256@2x.png" >/dev/null
sips -z 512 512 "$source_png" --out "$iconset/icon_512x512.png" >/dev/null
cp "$source_png" "$iconset/icon_512x512@2x.png"

iconutil -c icns "$iconset" -o "$output_icns"
echo "Created $output_icns"
