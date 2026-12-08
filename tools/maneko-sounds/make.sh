#!/bin/sh
# まねっこの 楽器の 録音を 作りなおす。リポジトリの 一番上で：sh tools/maneko-sounds/make.sh 元のwavのフォルダ
# 2026-12-09 作成（5ひき）→ 同日 15ひきに（音の 高さ ごとに 3びき、遊ぶ たびに 入れかわる）。
# 元の 録音は どちらも CC0（自由に 使える）：
#   VCSL       https://github.com/sgossner/VCSL
#   VSCO-2-CE  https://github.com/sgossner/VSCO-2-CE
# 下の 表の「ファイル名」で フォルダに 置いてから 動かす（元の 場所は 表の 右）。ffmpeg（rubberband 入り）が 要る。
# 頭の 無音を 切り、モノラル・短く・音量を そろえ、ずれた 音は 高さだけ 直して mp3（64kbps）にし、shared/maneko-sounds.js に 埋めこむ。
set -e
D=$1
T=$(mktemp -d)

# id|ファイル|楽器|長さ(秒)|消える(秒)|半音(上げ下げ)|鳴らす時の 余韻(秒、0＝最後まで)|出どころ
TABLE='zou|(tom4+bdrum)|drum|0.8|0.3|0|0|VCSL Tom 1 TomH_HitM_v4_rr1_Mid + Bass Drum 1 BDrumNew_hit_v7_rr1_Sum
inu|trumpet-sus.wav|trumpet|1.0|0.2|0|0.12|VSCO-2-CE Brass/Trumpet/sus/Sum_SHTrumpet_sus_D4_v3_rr1
neko|chime.wav|bell|1.3|0.5|0|0.5|VCSL Hand Chimes sus_E4_r01_main
usagi|xylo.wav|xylophone|0.9|0.4|0|0|VCSL Xylophone/Medium Mallets/Xylo_Medium_G4_ff_01_far
kaeru|recorder.wav|recorder|1.0|0.2|-1|0.12|VCSL Baroque Soprano Recorder/Sustain/SopRecorder_Sus_A#4_rr1_Main
kuma|kuma.wav|bassdrum|0.9|0.4|0|0|VSCO-2-CE Percussion/BDrumNewhit_v7_rr1_Sum
kitsune|kitsune.wav|violin|1.0|0.2|-2|0.12|VSCO-2-CE Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_E4_f
risu|risu.wav|marimba|0.9|0.4|-3|0|VSCO-2-CE Percussion/Marimba/Marimba_hit_Outrigger_G4_loud_01
kotori|kotori.wav|flute|1.0|0.2|-2|0.12|VSCO-2-CE Woodwinds/Flute/expvib/LDFlute_expvib_A4_v1_1
fukurou|fukurou.wav|ocarina|1.0|0.2|0|0.12|VCSL Ocarina, Typical/Sustains/Sus/StdOcarina_Sus_A4
buta|buta.wav|tuba|1.0|0.2|-2|0.12|VSCO-2-CE Brass/Tuba/sus/Tuba3_sus_D2_v3_rr1_Mid
hitsuji|hitsuji.wav|harp|1.2|0.5|0|0|VSCO-2-CE Strings/Harp/KSHarp_D4_mf
pengin|pengin.wav|glockenspiel|1.2|0.5|-3|0|VCSL Glockenspiel/glock_loud_G5_01
azarashi|azarashi.wav|harmonica|1.0|0.2|0|0.12|VCSL Harmonica-Hohner-Special20-C/Sustains/Normal/Hohner-Special20_Normal_G4
iruka|iruka.wav|kalimba|1.2|0.5|0|0|VCSL Kalimba, Kenya/Mbira6_Normal_MainSpirit_A4_k1_vl3_rr2'

TAIL="aformat=channel_layouts=mono,loudnorm=I=-16:TP=-1.5,aresample=44100"
mk() { # id ファイル 長さ 消える 半音
  st=$(awk "BEGIN{print $3-$4}")
  sh=""; [ "$5" != 0 ] && sh="rubberband=pitch=$(awk "BEGIN{print 2^($5/12)}"),"
  # たたく 楽器で 頭だけ 大きい もの（大だいこ・グロッケン・カリンバ）は 圧縮して ほかと 同じくらいに 聞こえるように
  cp=""; case "$1" in kuma|pengin) cp="acompressor=threshold=-32dB:ratio=8:attack=2:release=200:makeup=2,volume=10dB,alimiter=limit=0.9," ;; iruka) cp="acompressor=threshold=-40dB:ratio=12:attack=1:release=300:makeup=2,volume=20dB,alimiter=limit=0.9," ;; esac
  ffmpeg -y -loglevel error -i "$D/$2" -af "${sh}silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:$3,afade=t=out:st=$st:d=$4,${cp}$TAIL" -ac 1 -b:a 64k "$T/$1.mp3"
}
echo "$TABLE" | while IFS='|' read id file inst dur fade semi ring src; do
  if [ "$id" = zou ]; then
    # ぞうの たいこ：タム＋大だいこを まぜ、圧縮して 大きく（やまとさん「たいこが 小さい」）
    ffmpeg -y -loglevel error -i "$D/tom4.wav" -i "$D/bdrum.wav" -filter_complex "[0]silenceremove=start_periods=1:start_threshold=-45dB[a];[1]silenceremove=start_periods=1:start_threshold=-45dB,volume=0.8[b];[a][b]amix=inputs=2:normalize=0,aformat=channel_layouts=mono,atrim=0:0.8,afade=t=out:st=0.5:d=0.3,acompressor=threshold=-30dB:ratio=8:attack=3:release=200:makeup=2,volume=14dB,alimiter=limit=0.9:attack=1:release=50,aresample=44100" -ac 1 -b:a 64k "$T/zou.mp3"
  elif [ "$id" = inu ]; then
    # いぬの ラッパ：強く ふいた 音、高い 音を 少し 強めて 明るく（やまとさん「トランペット感が 少ない」）
    ffmpeg -y -loglevel error -i "$D/$file" -af "treble=g=3:f=3000,silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:$dur,afade=t=out:st=0.8:d=$fade,$TAIL" -ac 1 -b:a 64k "$T/inu.mp3"
  else
    mk "$id" "$file" "$dur" "$fade" "$semi"
  fi
done

out=shared/maneko-sounds.js
{
  echo "/* まねっこの 楽器の 本物の 録音（どうぶつの id ごと）。shared/sfx.js の note() が 鳴らす。ring：鳴らす 長さの あと 消える 秒（0＝最後まで）。"
  echo "   file:// で 開いても 鳴るよう、mp3 を JS に 埋めこむ（通信は しない）。作り方：tools/maneko-sounds/make.sh"
  echo "   出どころ（どちらも CC0＝自由に 使える）：VCSL（github.com/sgossner/VCSL）・VSCO 2 CE（github.com/sgossner/VSCO-2-CE） */"
  echo "window.CHIID_MANEKO_SOUNDS = {"
  n=$(echo "$TABLE" | wc -l); i=0
  echo "$TABLE" | while IFS='|' read id file inst dur fade semi ring src; do
    i=$((i+1)); sep=","; [ $i -eq $n ] && sep=""
    printf "  %s: { inst: '%s', ring: %s, src: '%s', data: 'data:audio/mpeg;base64,%s' }%s\n" "$id" "$inst" "$ring" "$src" "$(base64 -w0 "$T/$id.mp3")" "$sep"
  done
  echo "};"
} > "$out"
echo "できた: $out"
