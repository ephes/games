#!/bin/bash
# small.sh NAME [ORDNER [SEKUNDE für das Startbild]]
# Kleine Fassung für die Webseite: 720 x 1280 oder 1280 x 800, 30 Bilder/s, H.264 + AAC, moov vorn, höchstens 9 MB, alle Filme gleich laut (-16 LUFS).
set -euo pipefail
s=$1; cd "${2:-$(dirname "$0")/../out}"; q=$s.mp4; z=$s-web.mp4; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
i=$(ffmpeg -hide_banner -nostats -i "$q" -vn -af ebur128 -f null - 2>&1 | awk '/^ +I:/{v=$2} END{print v}')
g=$(awk -v i="$i" 'BEGIN{print -16-i}')
m=720:1280; [ "$(ffprobe -v error -select_streams v -show_entries stream=width -of csv=p=0 "$q")" -gt 1200 ] && m=1280:800
v=(-vf "fps=30,scale=$m:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -profile:v high -level 4.0 -g 60 -color_primaries bt709 -color_trc bt709 -colorspace bt709)
a=(-af "volume=${g}dB,alimiter=limit=0.8:level=false,aresample=48000" -c:a aac -b:a 128k -ac 2 -movflags +faststart -map_metadata -1)
ffmpeg -v error -y -i "$q" "${v[@]}" -crf 22 "${a[@]}" "$z"
if [ "$(stat -f %z "$z")" -gt 8700000 ]; then
  k=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$q" | awk '{print int(8500000*8/$1/1000-132)}')
  ffmpeg -v error -y -i "$q" "${v[@]}" -b:v "${k}k" -pass 1 -passlogfile "$t/p" -an -f null -
  ffmpeg -v error -y -i "$q" "${v[@]}" -b:v "${k}k" -pass 2 -passlogfile "$t/p" "${a[@]}" "$z"
fi
[ -n "${3:-}" ] && ffmpeg -v error -y -ss "$3" -i "$q" -frames:v 1 -update 1 "$s.png"
[ -f "$s.png" ] && ffmpeg -v error -y -i "$s.png" -vf scale=$m:flags=lanczos -frames:v 1 -update 1 -q:v 3 "$s-web.jpg"
echo "$z $(ffprobe -v error -show_entries format=duration,size -of csv=p=0 "$z")"
