#!/bin/sh
# 使い方: sh archive/proto-src/jikan/cut.sh [シート.png]（リポジトリの一番上で）。4×3の絵を切り、400×400 の jpg にする（白いすきまは 内側へ切る）
# 2026-12-08 から 姉の 絵（sheet-ane.png）。前の 女の子は sheet.png
src=${1:-archive/proto-src/jikan/sheet-ane.png}
W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$src" | tr -d '\r')
c=$((W/4)); m=$((c*6/100)); s=$((c-2*m)); i=0
for name in hinode okiru asagohan taisou gakkou jugyou oyatsu kaeru yuuyake yuugohan hanabi neru; do
  ffmpeg -loglevel error -y -i "$src" -vf "crop=$s:$s:$(((i%4)*c+m)):$(((i/4)*c+m)),scale=400:400" -q:v 4 "app-benkyo/img/jikan/$name.jpg"
  i=$((i+1))
done
