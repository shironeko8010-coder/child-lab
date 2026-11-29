#!/bin/sh
# わく付きで 作った 絵から、わくの 内がわだけを 切りだして 512×512 に する（開発用）。
# 地面や 海の 線は わくに つながって いるので、切りだすと 絵の はしまで とどく（アプリでは 絵の はしに 見えない 線を 引いて 区切る）。
#   sh frame-strip.sh シート.png 列 段 名前1 名前2 …（名前「-」は とばす）
#   → archive/proto-src/nurie/png/○○.png（512×512、4だんかいの 灰色）
src=$1; cols=$2; rows=$3; shift 3
W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$src")
H=$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$src")
cw=$((W/cols)); ch=$((H/rows)); i=0
for name in "$@"; do
  x=$(( (i%cols)*cw )); y=$(( (i/cols)*ch ))
  if [ "$name" != "-" ]; then
    box=$(ffmpeg -loglevel error -i "$src" -vf "crop=$cw:$ch:$x:$y,format=gray" -f rawvideo -pix_fmt gray - | perl -e '
      my $w = shift; local $/; my $d = <STDIN>; my $h = length($d) / $w;
      sub px { my ($xx,$yy) = @_; return ord(substr($d, $yy*$w+$xx, 1)) < 128; }
      my (@rc, @cc);
      for my $yy (0..$h-1) { for my $xx (0..$w-1) { if (px($xx,$yy)) { $rc[$yy]++; $cc[$xx]++; } } }
      # わくの 外がわ（たくさん 黒い 点が ならぶ 行・列）
      my $lim = int(($w < $h ? $w : $h) * 0.5);
      my ($x0,$y0,$x1,$y1) = (0,0,$w-1,$h-1);
      $y0++ while $y0 < $h-1 && ($rc[$y0]||0) < $lim; $y1-- while $y1 > 0 && ($rc[$y1]||0) < $lim;
      $x0++ while $x0 < $w-1 && ($cc[$x0]||0) < $lim; $x1-- while $x1 > 0 && ($cc[$x1]||0) < $lim;
      # わくの 太さ：3か所で 内がわへ たどり、いちばん 細い ところ
      my ($tl,$tr,$tt,$tb) = (99,99,99,99);
      for my $f (0.3, 0.5, 0.7) {
        my $yy = int($y0 + ($y1-$y0)*$f); my $xx = int($x0 + ($x1-$x0)*$f); my $k;
        $k=0; $k++ while $k < 60 && px($x0+$k,$yy); $tl=$k if $k<$tl;
        $k=0; $k++ while $k < 60 && px($x1-$k,$yy); $tr=$k if $k<$tr;
        $k=0; $k++ while $k < 60 && px($xx,$y0+$k); $tt=$k if $k<$tt;
        $k=0; $k++ while $k < 60 && px($xx,$y1-$k); $tb=$k if $k<$tb;
      }
      my $ix0=$x0+$tl+6; my $iy0=$y0+$tt+6; my $ix1=$x1-$tr-6; my $iy1=$y1-$tb-6;   # わくが 少し かたむいて いても のこらない よう 6点 内がわ
      print join(" ", $ix0, $iy0, $ix1-$ix0+1, $iy1-$iy0+1);' $cw)
    set -- $box "$@"; bx=$1; by=$2; bw=$3; bh=$4; shift 4
    ffmpeg -loglevel error -y -i "$src" -vf "crop=$cw:$ch:$x:$y,crop=$bw:$bh:$bx:$by,scale=512:512,format=gray,lutyuv=y='if(gt(val,200),255,if(gt(val,140),170,if(gt(val,70),85,0)))'" "archive/proto-src/nurie/png/$name.png"
  fi
  i=$((i+1))
done
