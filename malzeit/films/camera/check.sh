#!/bin/bash
# Bilderbogen (2 Bilder je Sekunde), Eckdaten, Lautheit, schwarze oder stehende Stellen, gehörter Text
s=$1; cd "$(dirname "$0")/../out"; z=$s-web.mp4
ffmpeg -v error -y -i $z -vf "fps=2,scale=150:-1,tile=14x8" -frames:v 1 $s-sheet.jpg
ffprobe -v error -show_entries stream=codec_name,profile,width,height,r_frame_rate,pix_fmt:format=duration,size -of compact $z
echo "Kopf: $(head -c 60000 $z | LC_ALL=C grep -aoE 'ftyp|moov|mdat' | tr '\n' ' ')"
ffmpeg -hide_banner -nostats -i $z -af ebur128=peak=true -vf blackdetect=d=0.05,freezedetect=n=-60dB:d=1.5 -f null - 2>&1 | grep -E "^ +(I|Peak|LRA):|black_start|freeze_(start|dur)"
t=$(mktemp -d); ffmpeg -v error -y -i $z -ar 16000 -ac 1 "$t/a.wav"
whisper-cli -m "${WHISPER_MODEL:?Pfad zu einem ggml-Modell von whisper.cpp}" -l de -np -f "$t/a.wav" 2>/dev/null; rm -rf "$t"
