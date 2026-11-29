#!/bin/sh
# 線の絵を ます目から 切り、線の ある はんいを 調べて まん中に そろえ、まわりに 白い 余白を つける（開発用）。
#   sh line-center.sh シート.png 列 段 名前1 名前2 …（名前「-」は とばす）
#   → archive/proto-src/nurie/png/○○.png（512×512、4だんかいの 灰色。線が はしに つかない）
src=$1; cols=$2; rows=$3; shift 3
W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$src")
H=$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$src")
cw=$((W/cols)); ch=$((H/rows)); i=0
for name in "$@"; do
  x=$(( (i%cols)*cw )); y=$(( (i/cols)*ch ))
  if [ "$name" != "-" ]; then
    box=$(ffmpeg -loglevel error -i "$src" -vf "crop=$cw:$ch:$x:$y,format=gray" -f rawvideo -pix_fmt gray - | perl -e '
      my $w = shift; local $/; my $d = <STDIN>; my $h = length($d) / $w; my (@rc, @cc);
      for my $yy (0..$h-1) { for my $xx (0..$w-1) { if (ord(substr($d, $yy*$w+$xx, 1)) < 128) { $rc[$yy]++; $cc[$xx]++; } } }
      my ($x0,$y0,$x1,$y1) = (0,0,$w-1,$h-1); my $n = 3;
      $y0++ while $y0 < $h-1 && ($rc[$y0]||0) < $n; $y1-- while $y1 > 0 && ($rc[$y1]||0) < $n;
      $x0++ while $x0 < $w-1 && ($cc[$x0]||0) < $n; $x1-- while $x1 > 0 && ($cc[$x1]||0) < $n;
      my $bw=$x1-$x0+1; my $bh=$y1-$y0+1; my $side=int(($bw>$bh?$bw:$bh)*1.06);
      print join(" ", $x0, $y0, $bw, $bh, $side);' $cw)
    set -- $box "$@"; bx=$1; by=$2; bw=$3; bh=$4; side=$5; shift 5
    ffmpeg -loglevel error -y -i "$src" -vf "crop=$cw:$ch:$x:$y,crop=$bw:$bh:$bx:$by,pad=$side:$side:(ow-iw)/2:(oh-ih)/2:color=white,scale=512:512,format=gray,lutyuv=y='if(gt(val,200),255,if(gt(val,140),170,if(gt(val,70),85,0)))'" "archive/proto-src/nurie/png/$name.png"
  fi
  i=$((i+1))
done
