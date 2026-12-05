#!/usr/bin/perl
# 起動画面の「えほんの オープニング」の 姉妹の 声を 作る（開発用。アプリ本体には 含まれない）。
#   使い方: perl tools/voice/make-opening.pl
# 前もって: VOICEVOX を 起動しておく（http://127.0.0.1:50021）。ffmpeg を 入れておく。
# 入力:  tools/voice/opening.tsv（見分け方<TAB>だれ<TAB>読ませる文）
#        だれ … imouto＝満別花丸 元気（70）、ane＝東北きりたん ノーマル（108）
# 出力:  voice/op/<見分け方>-<だれ>-<文と声から作った8けた>.ogg、shared/opening-voice.js（対応表）
#        文や 声を 変えると ファイル名が 変わる（タブレットに 保存した 古い声が 使われつづけないため）。
#        使わなくなった ファイルは 消さずに voice/_old/ へ 移す。
# 音声：VOICEVOX:満別花丸、VOICEVOX:東北きりたん（クレジット表記が 必要。親画面の「このアプリについて」に 出す）
use strict; use warnings; use utf8;
use Encode qw(encode_utf8 decode_utf8);
use Digest::MD5 qw(md5_hex);
use LWP::UserAgent; use URI; use JSON::PP;
use File::Path qw(make_path); use File::Copy qw(move);

my %SPEAKER = (imouto => 70, ane => 108);
my $ENGINE = 'http://127.0.0.1:50021';
my ($root) = ($0 =~ m{^(.*)/tools/voice/make-opening\.pl$}); $root = '.' unless defined $root && length $root;

my $ffmpeg = $ENV{FFMPEG} || '';
unless ($ffmpeg) {
  my @c = glob(($ENV{LOCALAPPDATA} // '') =~ s{\\}{/}gr . '/Microsoft/WinGet/Packages/Gyan.FFmpeg*/*/bin/ffmpeg.exe');
  $ffmpeg = $c[0] // 'ffmpeg';
}
my $ua = LWP::UserAgent->new(timeout => 120);
my $json = JSON::PP->new->utf8->canonical;

sub post { my ($path, %q) = @_; my $body = delete $q{_body};
  my $u = URI->new("$ENGINE$path"); $u->query_form(map { $_ => encode_utf8($q{$_}) } keys %q);
  my $res = $ua->post($u, ($body ? ('Content-Type' => 'application/json', Content => $body) : ()));
  die "VOICEVOX: $path " . $res->status_line . "\n" unless $res->is_success; $res->content }

my $r = $ua->get("$ENGINE/version"); die "VOICEVOX が起動していません（$ENGINE）\n" unless $r->is_success;

my @rows;
open my $in, '<:raw', "$root/tools/voice/opening.tsv" or die "tools/voice/opening.tsv がありません\n";
while (my $l = <$in>) {
  $l = decode_utf8($l); $l =~ s/\r?\n$//; next if $l eq '' || $l =~ /^#/;
  my ($id, $who, $text) = split /\t/, $l, -1;
  die "だれ が ちがいます: $who\n" unless $SPEAKER{$who // ''};
  push @rows, [$id, $who, $text];
}
close $in;

make_path("$root/voice/op");
my $tmp = ($ENV{TMP} // '/tmp') =~ s{\\}{/}gr . "/chiid-opening.wav";
my (%clips, %live); my ($n, $skip) = (0, 0);
for my $row (@rows) {
  my ($id, $who, $text) = @$row;
  my $sp = $SPEAKER{$who};
  my $synth = $text =~ s/[ 　]+//gr;   # 空白は「間」に なるので つめる
  my $file = "$id-$who-" . substr(md5_hex(encode_utf8("$sp\t$synth")), 0, 8);
  my $out = "$root/voice/op/$file.ogg";
  $clips{"$id-$who"} = $file; $live{$file} = 1;
  if (-f $out) { $skip++; next; }
  my $q = $json->decode(post('/audio_query', speaker => $sp, text => $synth));
  $q->{prePhonemeLength} = 0.05; $q->{postPhonemeLength} = 0.12;
  my $wav = post('/synthesis', speaker => $sp, _body => $json->encode($q));
  open my $w, '>:raw', $tmp or die "tmp"; print $w $wav; close $w;
  my $rc = system($ffmpeg, '-y', '-loglevel', 'error', '-i', $tmp, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '24000', '-ac', '1', '-c:a', 'libopus', '-b:a', '24k', $out);
  die "ffmpeg ($rc)\n" if $rc != 0;
  $n++;
}

# 使わなくなった 声は、消さずに voice/_old/ へ 移す
make_path("$root/voice/_old");
my $moved = 0;
for my $f (glob("$root/voice/op/*.ogg")) { my ($b) = $f =~ m{/([^/]+)\.ogg$}; next if !$b || $live{$b}; move($f, "$root/voice/_old/$b.ogg"); $moved++; }

open my $js, '>:raw', "$root/shared/opening-voice.js" or die;
print $js encode_utf8("/* 起動画面の オープニングの 姉妹の 声の 対応表（tools/voice/make-opening.pl が 作る。手で 直さない）。音声：VOICEVOX:満別花丸、VOICEVOX:東北きりたん */\n"
  . "self.CHIID_OPENING_VOICE = { dir: 'voice/op/', ext: '.ogg', clips: {\n"
  . join(",\n", map { "  \"$_\": \"$clips{$_}\"" } sort keys %clips) . "\n} };\n");
close $js;
print encode_utf8("作った: $n / そのまま: $skip / 古いのを移した: $moved / 対応表: " . scalar(keys %clips) . "本\n");
