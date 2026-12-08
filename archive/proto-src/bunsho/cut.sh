#!/bin/sh
# 使い方: sh archive/proto-src/bunsho/cut.sh（リポジトリの一番上で）。4×3の絵2まいを切り、400×400 の jpg にする（白いすきまは 内側へ切る）
cut() {
  src=archive/proto-src/bunsho/$1; shift
  W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$src" | tr -d '\r')
  c=$((W/4)); m=$((c*7/100)); s=$((c-2*m)); i=0
  for name in "$@"; do
    ffmpeg -loglevel error -y -i "$src" -vf "crop=$s:$s:$(((i%4)*c+m)):$(((i/4)*c+m)),scale=400:400" -q:v 4 "app-benkyo/img/bunsho/$name.jpg"
    i=$((i+1))
  done
}
cut sheet1-ane.png ringo hana tori ame kouen kuruma shiru kukkii donguri hon origami usagi
cut sheet2-ane.png ichigo kingyo okane ribbon bus enpitsu pan mikan fuusen ohajiki tamago kai
# 2026-12-08 から 姉の 絵（sheet1-ane.png・sheet2-ane.png）。前の 女の子は sheet1.png・sheet2.png
