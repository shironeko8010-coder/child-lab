/* 効果音・BGM（WebAudioで合成）。ただし ちいく・べんきょうの トップ（ホーム）だけは、やまとさんが用意した曲（shared/bgm/*.mp3）を流す。
   AudioContext は最初に音を鳴らすとき（＝タップの中）に作る。 */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var ctx = null;
  var disabled = false;     // テスト用：AudioContext を使えない状態にする
  var sfxOn = true;
  var bgmOn = true;
  var bgmPlaying = false;
  var bgmTimer = null;
  var ducked = false;       // 読み上げ中は BGM を下げる
  var sfxBus = null, bgmBus = null, comp = null;
  var BGM_SCALE = 1;       // BGM 全体の音量（曲ごとの音量にかける）。前の単音BGMは 0.30 だった
  var SFX_BUS_GAIN = 1.2;   // 効果音は少しだけ上げる
  var DUCK_RATIO = 0.5;
  var DUCK_STRONG = 0.15;   // 英語の声（端末の声で 小さめ）のときは もっと下げる
  var duckStrong = false;
  // ホームの曲（MP3）。音量は 曲ファイルが大きめなので 下げて流す
  var HOME_VOL = 0.4;
  var homeTrack = null, homeAudio = null, homeSrc = null, homePlaying = false;

  function getCtx() {
    if (disabled) return null;
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        buildGraph(ctx);
      }
      if (ctx.state === 'suspended' && ctx.resume) {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return ctx;
    } catch (e) {
      return null;
    }
  }

  var held = false;   // まねっこ：遊んでいる 間は BGM を 強めに 下げたまま（読み上げの duck(false) でも とけない）
  function bgmGainTarget() { if (held) return DUCK_STRONG; return ducked ? (duckStrong ? DUCK_STRONG : DUCK_RATIO) : 1; }

  // 音の通り道：効果音/BGM -> コンプレッサー（音割れ防止）-> スピーカー
  function buildGraph(ac) {
    try {
      comp = ac.createDynamicsCompressor ? ac.createDynamicsCompressor() : null;
      sfxBus = ac.createGain();
      bgmBus = ac.createGain();
      sfxBus.gain.value = SFX_BUS_GAIN;
      bgmBus.gain.value = bgmGainTarget();
      sfxBus.connect(comp || ac.destination);
      bgmBus.connect(comp || ac.destination);
      if (comp) comp.connect(ac.destination);
    } catch (e) { sfxBus = null; bgmBus = null; comp = null; }
  }

  function applyDuck(ac) {
    if (!ac || !bgmBus) return;
    try {
      var t = ac.currentTime;
      bgmBus.gain.cancelScheduledValues(t);
      bgmBus.gain.setTargetAtTime(bgmGainTarget(), t, 0.08);
    } catch (e) { /* 無視 */ }
  }

  // 1音を鳴らす：周波数Hz、開始までの秒、長さ秒、音量、波形
  function tone(ac, freq, start, dur, vol, type, bus) {
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(bus || sfxBus || ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // 効果音の定義：[周波数, 開始, 長さ, 音量, 波形]
  var SOUNDS = {
    tap: [[660, 0, 0.08, 0.15, 'sine']],
    correct: [[523, 0, 0.15, 0.2, 'triangle'], [659, 0.12, 0.15, 0.2, 'triangle'], [784, 0.24, 0.3, 0.2, 'triangle']],
    // やわらかい2音（低く叱る音にしない）
    oops: [[440, 0, 0.2, 0.15, 'sine'], [392, 0.2, 0.3, 0.15, 'sine']],
    star: [[880, 0, 0.1, 0.15, 'sine'], [1175, 0.08, 0.1, 0.15, 'sine'], [1568, 0.16, 0.25, 0.15, 'sine']],
    // 汽笛「ぽっぽー」（トップ画面の汽車）
    whistle: [[880, 0, 0.3, 0.13, 'sine'], [1108, 0, 0.3, 0.1, 'sine'], [880, 0.4, 0.6, 0.13, 'sine'], [1108, 0.4, 0.6, 0.1, 'sine']]
  };

  function play(name) {
    try {
      if (!sfxOn) return;
      var def = SOUNDS[name];
      if (!def) return;
      var ac = getCtx();
      if (!ac) return;
      def.forEach(function (n) { tone(ac, n[0], n[1], n[2], n[3], n[4], sfxBus); });
    } catch (e) { /* 音が出なくても遊びは止めない */ }
  }

  /* ---------- BGM：3曲を順番に流す（ぽかぽか → わくわく → ふわふわ → …） ----------
     曲はこのアプリのために作ったもの。1曲は「メロディ → 飾りの音つきメロディ → 伴奏だけ4小節」で、
     終わると次の曲へ。音は先読み（0.2秒先まで）で予約して鳴らす。 */
  function midi(n) {   // 'C5' 'F#4' 'Bb3' → 周波数
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    var k = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, ((+m[3] + 1) * 12 + k - 69) / 12);
  }
  function env(g, t, vol, atk, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function osc(ac, type, f, t, dur, vol, atk) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    env(g, t, vol, atk, dur); o.connect(g); g.connect(bgmBus || ac.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  var noiseBuf = null;
  var INST = {
    bell: function (ac, f, t, d, v) {          // オルゴール
      osc(ac, 'sine', f, t, 1.2, v, 0.005); osc(ac, 'sine', f * 2, t, 0.5, v * 0.25, 0.005); osc(ac, 'sine', f * 3.01, t, 0.25, v * 0.08, 0.005);
    },
    lead: function (ac, f, t, d, v) {          // やわらかい笛
      var o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass'; lp.frequency.value = 2200;
      var len = Math.max(0.12, d * 0.9);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02);
      g.gain.setValueAtTime(v * 0.8, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
      o.connect(lp); lp.connect(g); g.connect(bgmBus || ac.destination); o.start(t); o.stop(t + len + 0.12);
    },
    pluck: function (ac, f, t, d, v) {         // はじく音
      var o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.25);
      env(g, t, v, 0.004, 0.35); o.connect(lp); lp.connect(g); g.connect(bgmBus || ac.destination); o.start(t); o.stop(t + 0.4);
    },
    marimba: function (ac, f, t, d, v) {       // 木琴
      osc(ac, 'sine', f, t, 0.7, v, 0.004); osc(ac, 'sine', f * 4, t, 0.08, v * 0.3, 0.002);
    },
    bass: function (ac, f, t, d, v) { osc(ac, 'triangle', f, t, Math.min(Math.max(d * 0.9, 0.2), 0.9), v, 0.01); },
    chug: function (ac, f, t, d, v) {          // がたん（低めのノイズ）。f は高さの目安（Hz）
      INST.shaker(ac, 0, t, d, v, f || 2500);
    },
    shaker: function (ac, f, t, d, v) {        // シャカシャカ（ノイズ）
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate);
        var ch = noiseBuf.getChannelData(0);
        for (var i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
      }
      var s = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; hp.type = 'highpass'; hp.frequency.value = arguments[5] || 6000; g.gain.value = v;
      s.connect(hp); hp.connect(g); g.connect(bgmBus || ac.destination); s.start(t);
    }
  };

  // メロディの書き方： '音名:拍' をスペースで区切る（r は休み）
  function mel(s) { return s.trim().split(/\s+/).map(function (x) { var p = x.split(':'); return [p[0], +p[1]]; }); }
  var CH = { C: ['C3', 'E4', 'G4'], Dm: ['D3', 'F4', 'A4'], Em: ['E3', 'G4', 'B4'], F: ['F3', 'A4', 'C5'], G: ['G2', 'B3', 'D4'],
    Am: ['A2', 'C4', 'E4'], Bb: ['Bb2', 'D4', 'F4'], Gm: ['G2', 'Bb3', 'D4'], D: ['D3', 'F#4', 'A4'] };
  var SONGS = [
    { name: 'poka', bpm: 112, bar: 3, inst: 'bell', vol: 0.20, acc: 'waltz',   // ぽかぽか（ワルツ）
      mel: mel('A4:2 C5:1 F5:2 E5:1 D5:1 C5:1 A4:1 C5:3 Bb4:2 D5:1 G5:2 F5:1 E5:1 D5:1 C5:1 C5:3 ' +
               'A4:2 C5:1 F5:2 A5:1 G5:1 F5:1 E5:1 D5:3 Bb4:1 D5:1 F5:1 E5:2 G5:1 G5:1 E5:1 C5:1 F5:3'),
      chords: ['F', 'Dm', 'Bb', 'C', 'Bb', 'Gm', 'C', 'C', 'F', 'Dm', 'C', 'Gm', 'Bb', 'C', 'C', 'F'] },
    { name: 'waku', bpm: 116, bar: 4, inst: 'lead', vol: 0.16, acc: 'pop',     // わくわく（おさんぽ）
      mel: mel('E5:.5 G5:.5 E5:.5 C5:.5 D5:1 E5:1 F5:.5 A5:.5 F5:.5 D5:.5 E5:1 C5:1 D5:.5 E5:.5 F5:.5 G5:.5 A5:1 G5:1 E5:1.5 D5:.5 C5:2 ' +
               'A4:.5 C5:.5 E5:.5 A5:.5 G5:1 E5:1 F5:.5 E5:.5 D5:.5 C5:.5 D5:1 F5:1 E5:.5 D5:.5 C5:.5 D5:.5 B4:1 G4:1 C5:2 r:2'),
      chords: ['C', 'F', 'G', 'C', 'Am', 'F', 'G', 'C'] },
    { name: 'fuwa', bpm: 84, bar: 4, inst: 'marimba', vol: 0.22, acc: 'arp',   // ふわふわ（マリンバ）
      mel: mel('B4:1 D5:1 G5:1.5 E5:.5 D5:1 B4:1 G4:2 A4:1 B4:1 D5:1 E5:1 D5:3 r:1 ' +
               'G5:1 E5:1 D5:1.5 B4:.5 E5:1 D5:1 B4:2 A4:1 B4:1 D5:1 A4:1 G4:3 r:1'),
      chords: ['G', 'Em', 'C', 'D', 'G', 'C', 'D', 'G'] }
  ];
  // トップ画面（どれで あそぶ？）だけで流す曲。汽車の「がたん ごとん」つき
  var TOP_SONG = { name: 'hajimari', bpm: 120, bar: 4, inst: 'lead', vol: 0.16, acc: 'train',   // はじまりの うた
    mel: mel('C5:.5 E5:.5 G5:.5 E5:.5 C6:1 G5:1 A5:.5 G5:.5 E5:.5 G5:.5 F5:1 D5:1 E5:.5 F5:.5 G5:.5 A5:.5 G5:.5 E5:.5 C5:.5 E5:.5 D5:1 G4:1 C5:2 ' +
             'E5:.5 G5:.5 C6:.5 G5:.5 A5:1 G5:1 F5:.5 A5:.5 G5:.5 F5:.5 E5:1 C5:1 D5:.5 E5:.5 F5:.5 G5:.5 A5:.5 G5:.5 F5:.5 D5:.5 G5:1 B4:1 C5:2'),
    chords: ['C', 'F', 'C', 'G', 'C', 'F', 'G', 'C'] };
  var TOP_LIST = [TOP_SONG];
  // 起動画面の オープニング（えほん）の 曲。はじめ 2小節は オルゴールのように しずかに、3小節めから 汽車の「がたん ごとん」
  var OPENING_SONG = { name: 'ehon', bpm: 96, bar: 4, inst: 'bell', vol: 0.16, acc: 'train', intro: 2,   // えほんの うた
    mel: mel('E5:1 G5:1 C6:1.5 B5:.5 A5:1 G5:1 F5:2 E5:1 G5:1 E5:1 C5:1 D5:2 G4:2 ' +
             'E5:1 G5:1 C6:1.5 D6:.5 C6:1 A5:1 F5:1 A5:1 G5:1 F5:1 D5:1 B4:1 C5:3 r:1'),
    chords: ['C', 'F', 'C', 'G', 'C', 'F', 'G', 'C'] };
  var OPENING_LIST = [OPENING_SONG];
  var list = SONGS;        // いま流している曲の並び（ふだんは3曲、トップは1曲）

  // 1曲分の音を、時刻（曲の始めからの秒）つきの一覧にする：[秒, 楽器, 周波数, 長さ, 音量]
  function buildSong(s) {
    var spb = 60 / s.bpm, ev = [], bars = s.chords.length;
    function addMel(start, sparkle) {
      var tt = start;
      s.mel.forEach(function (n) {
        if (n[0] !== 'r') {
          ev.push([tt, s.inst, midi(n[0]), n[1] * spb, s.vol]);
          if (sparkle && n[1] >= 1) ev.push([tt, 'bell', midi(n[0]) * 2, n[1] * spb, s.vol * 0.18]);
        }
        tt += n[1] * spb;
      });
    }
    function addAcc(start, nbars, skip) {
      for (var b = skip || 0; b < nbars; b++) {   // skip：はじめの 何小節を 伴奏なしに するか（オープニングの しずかな はじまり）
        var c = CH[s.chords[b % bars]], t0 = start + b * s.bar * spb, i;
        if (s.acc === 'waltz') {
          ev.push([t0, 'bass', midi(c[0]), spb, 0.20]);
          for (i = 1; i < 3; i++) { ev.push([t0 + i * spb, 'bell', midi(c[1]), spb, 0.06]); ev.push([t0 + i * spb, 'bell', midi(c[2]), spb, 0.06]); }
        } else if (s.acc === 'pop') {
          ev.push([t0, 'bass', midi(c[0]), spb, 0.24]);
          ev.push([t0 + 2 * spb, 'bass', midi(c[0]) * 1.5, spb, 0.20]);
          for (i = 1; i < 4; i += 2) { ev.push([t0 + i * spb, 'pluck', midi(c[1]), spb, 0.05]); ev.push([t0 + i * spb, 'pluck', midi(c[2]), spb, 0.05]); }
          for (i = 0; i < 8; i++) ev.push([t0 + i * spb / 2, 'shaker', 0, 0, i % 2 ? 0.05 : 0.025]);
        } else if (s.acc === 'train') {   // がたん ごとん
          ev.push([t0, 'bass', midi(c[0]), spb, 0.22]);
          ev.push([t0 + 2 * spb, 'bass', midi(c[0]) * 1.5, spb, 0.18]);
          for (i = 1; i < 4; i += 2) { ev.push([t0 + i * spb, 'pluck', midi(c[1]), spb, 0.045]); ev.push([t0 + i * spb, 'pluck', midi(c[2]), spb, 0.045]); }
          for (i = 0; i < 8; i++) ev.push([t0 + i * spb / 2, 'chug', i % 2 ? 6000 : 2500, 0, i % 2 ? 0.03 : 0.06]);
        } else {   // arp
          ev.push([t0, 'bass', midi(c[0]), s.bar * spb, 0.16]);
          var arp = [c[0], c[1], c[2], c[1]];
          for (i = 0; i < 8; i++) ev.push([t0 + i * spb / 2, 'marimba', midi(arp[i % 4]) * (i % 4 === 0 ? 2 : 1), spb, 0.07]);
        }
      }
    }
    var sec = bars * s.bar * spb;
    addMel(0, false); addAcc(0, bars, s.intro);
    addMel(sec, true); addAcc(sec, bars);
    addAcc(sec * 2, 4);
    ev.sort(function (a, b) { return a[0] - b[0]; });
    return { ev: ev, len: sec * 2 + 4 * s.bar * spb + spb };   // 最後に1拍あけて次の曲へ
  }

  var songIdx = 0, song = null, songBase = 0, evIdx = 0;
  var LOOKAHEAD = 0.2, TICK_MS = 40;
  function nextSong(ac, at) {
    song = buildSong(list[songIdx % list.length]);
    songBase = at; evIdx = 0;
  }
  function bgmTick() {
    try {
      if (!bgmPlaying || !bgmOn) return;
      var ac = getCtx();
      if (!ac) return;
      if (!song) nextSong(ac, ac.currentTime + 0.1);
      var until = ac.currentTime + LOOKAHEAD;
      for (var guard = 0; guard < 400; guard++) {
        if (evIdx >= song.ev.length) {          // 1曲おわり → 次の曲
          songIdx = (songIdx + 1) % list.length;
          nextSong(ac, songBase + song.len);
        }
        var e = song.ev[evIdx], at = songBase + e[0];
        if (at > until) break;
        if (at >= ac.currentTime - 0.02) INST[e[1]](ac, e[2], at, e[3], e[4] * BGM_SCALE);
        evIdx++;
      }
    } catch (e) { /* 無視 */ }
  }

  /* ---------- ホームの曲（MP3） ---------- */
  function homeVolume() { return HOME_VOL * bgmGainTarget(); }
  function playHome() {
    if (disabled) return;
    try {
      if (!homeAudio || homeSrc !== homeTrack) {
        stopHomeAudio();
        homeAudio = new window.Audio(homeTrack);
        homeSrc = homeTrack;
        homeAudio.loop = true;
        homeAudio.preload = 'auto';
      }
      homeAudio.volume = homeVolume();
      var p = homeAudio.play();
      if (p && p.catch) p.catch(function () { /* まだ 画面に さわっていない：さわったときに また startBgm が呼ばれる */ });
    } catch (e) { /* 無視 */ }
    homePlaying = true;
  }
  function stopHomeAudio() {
    homePlaying = false;
    try { if (homeAudio) homeAudio.pause(); } catch (e) { /* 無視 */ }
  }
  // ホーム（なにで あそぶ？／何を やる？）の曲を決める。null＝ホームでない（ふだんの曲）
  function setHomeTrack(src) {
    src = src || null;
    if (src === homeTrack) return;
    var was = bgmPlaying;
    homeTrack = src;
    if (was && list !== TOP_LIST) { stopBgm(); startBgm(); }
  }

  // ふだんの BGM（3曲を順番に）。ホームでは ホームの曲（MP3）。トップの曲が流れていたら、切りかえる
  function startBgm() {
    if (homeTrack) {
      if (!bgmOn || disabled) return;
      if (bgmPlaying && homePlaying && homeAudio && homeSrc === homeTrack) { playHome(); return; }
      stopBgm();
      bgmPlaying = true;
      playHome();
      return;
    }
    if (homePlaying) stopBgm();
    startList(SONGS);
  }

  // トップ画面の曲（1曲をくりかえす）
  function startTopBgm() { if (homePlaying) stopBgm(); startList(TOP_LIST); }
  function startList(l) {
    try {
      cancelOpFade();
      if (bgmPlaying && list !== l) stopBgm();
      if (list !== l) { list = l; songIdx = 0; }
      if (!bgmOn || bgmPlaying) return;
      if (disabled) return;
      bgmPlaying = true;
      song = null;                 // 止めたあとは、いまの曲の始めから
      bgmTick();
      bgmTimer = setInterval(bgmTick, TICK_MS);
    } catch (e) { bgmPlaying = false; }
  }

  function stopBgm() {
    bgmPlaying = false;
    stopOpAudio();
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    stopHomeAudio();
  }

  /* ---------- 起動画面の オープニングの 曲 ----------
     file が あれば その 曲（やまとさんが 用意した ファイル）、なければ 合成の「えほんの うた」。読めなければ 合成に もどす。 */
  var opAudio = null, opFadeTimer = null, opFadeStep = null;
  function stopOpAudio() {
    var a = opAudio;
    opAudio = null;
    if (opFadeStep) { clearInterval(opFadeStep); opFadeStep = null; }
    try { if (a) a.pause(); } catch (e) { /* 無視 */ }
  }
  function cancelOpFade() {
    if (!opFadeTimer) return;
    clearTimeout(opFadeTimer); opFadeTimer = null;
    stopOpAudio();
    applyDuck(ctx);   // 小さくした 音量を もどす
  }
  function startOpeningBgm(file) {
    if (!bgmOn || disabled) return;
    cancelOpFade();
    stopBgm();
    if (!file) { startList(OPENING_LIST); return; }
    try {
      var a = new window.Audio(file);
      a.loop = true;
      a.volume = HOME_VOL * bgmGainTarget();
      a.onerror = function () { if (opAudio === a) { stopOpAudio(); bgmPlaying = false; startList(OPENING_LIST); } };
      opAudio = a;
      bgmPlaying = true;
      var p = a.play();
      if (p && p.catch) p.catch(function () { if (opAudio === a) { stopOpAudio(); bgmPlaying = false; startList(OPENING_LIST); } });
    } catch (e) { stopOpAudio(); bgmPlaying = false; startList(OPENING_LIST); }
  }
  // オープニングの 曲を fadeMs かけて 小さくして 止める。ほかの 曲に 切りかわったら 何も しない
  function stopOpeningBgm(fadeMs) {
    if (!bgmPlaying || !(opAudio || list === OPENING_LIST)) return;
    var ms = Math.max(0, Number(fadeMs) || 0);
    if (!ms) { stopBgm(); applyDuck(ctx); return; }
    try {
      if (ctx && bgmBus) { var t = ctx.currentTime; bgmBus.gain.cancelScheduledValues(t); bgmBus.gain.setValueAtTime(bgmBus.gain.value, t); bgmBus.gain.linearRampToValueAtTime(0, t + ms / 1000); }
      if (opAudio) {
        var a = opAudio, v0 = a.volume, k = 0, n = Math.max(1, Math.round(ms / 50));
        opFadeStep = setInterval(function () { k++; try { a.volume = Math.max(0, v0 * (1 - k / n)); } catch (e) { /* 無視 */ } if (k >= n) { clearInterval(opFadeStep); opFadeStep = null; } }, 50);
      }
    } catch (e) { /* 無視 */ }
    if (opFadeTimer) clearTimeout(opFadeTimer);
    opFadeTimer = setTimeout(function () {
      opFadeTimer = null;
      if (opAudio || list === OPENING_LIST) stopBgm();
      applyDuck(ctx);
    }, ms);
  }

  /* まねっこの どうぶつの 音（左から ド・レ・ミ・ソ・ラ）。この あそびは 音が 中身なので 効果音 OFF でも 鳴らす */
  var NOTE_NAMES = ['C4', 'D4', 'E4', 'G4', 'A4'];
  var NOTE_WAVES = ['triangle', 'sine', 'triangle', 'sine', 'triangle'];
  function noteFreq(i) { return midi(NOTE_NAMES[i] || NOTE_NAMES[0]); }
  /* 2026-12-09：楽器の 本物の 録音（shared/maneko-sounds.js、CC0、どうぶつの id ごと）が あれば それを 鳴らす。
     読めない・まだ 用意が できていない ときは、これまでの 合成の 音。id を わたさないときは その 高さの はじめの どうぶつ */
  var NOTE_VOL = 0.9;
  var NOTE_DEFAULT = ['zou', 'inu', 'neko', 'usagi', 'kaeru'];
  var noteBufs = {}, noteLoading = null, noteOff = false, lastSource = [];
  function b64ToBuf(dataUrl) {
    var s = atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }
  function decode(ac, buf) {
    return new Promise(function (ok, ng) {
      try { var p = ac.decodeAudioData(buf, ok, ng); if (p && p.then) p.then(ok, ng); } catch (e) { ng(e); }
    });
  }
  // 録音を 音に する（1回だけ）。できた 数で 終わる
  function loadNoteSamples() {
    if (noteLoading) return noteLoading;
    var S = window.CHIID_MANEKO_SOUNDS, ac = getCtx();
    if (!S || !ac) return Promise.resolve(0);
    noteLoading = Promise.all(Object.keys(S).map(function (id) {
      return decode(ac, b64ToBuf(S[id].data)).then(function (b) { noteBufs[id] = b; return 1; }, function () { return 0; });
    })).then(function (r) { return r.reduce(function (a, b) { return a + b; }, 0); });
    return noteLoading;
  }
  // ring：鳴らす 長さの あと この 秒で 消す（0＝たたく 楽器、さいごまで 鳴らす）
  function playSample(ac, id, d) {
    var b = noteBufs[id], S = window.CHIID_MANEKO_SOUNDS;
    if (noteOff || !b || !S || !S[id]) return false;
    var src = ac.createBufferSource(), g = ac.createGain(), t0 = ac.currentTime, fade = Number(S[id].ring) || 0;
    src.buffer = b;
    g.gain.setValueAtTime(NOTE_VOL, t0);
    var end = t0 + b.duration;
    if (fade) {
      end = Math.min(end, t0 + d + fade);
      g.gain.setValueAtTime(NOTE_VOL, Math.max(t0, end - fade));
      g.gain.linearRampToValueAtTime(0.0001, end);
    }
    src.connect(g); g.connect(sfxBus || ac.destination);
    src.start(t0); src.stop(end + 0.02);
    return true;
  }
  // i：音の 高さ（0〜4、左から ド・レ・ミ・ソ・ラ）、sec：長さ、id：どうぶつ（録音を えらぶ）
  function note(i, sec, id) {
    try {
      var ac = getCtx();
      if (!ac) return;
      var d = Math.max(0.15, Number(sec) || 0.5);
      id = id || NOTE_DEFAULT[i];
      loadNoteSamples();
      if (playSample(ac, id, d)) { lastSource[i] = 'sample:' + id; return; }
      lastSource[i] = 'synth';
      tone(ac, noteFreq(i), 0, d, 0.28, NOTE_WAVES[i] || 'sine', sfxBus);
      tone(ac, noteFreq(i) * 2, 0, d * 0.6, 0.06, 'sine', sfxBus);
    } catch (e) { /* 音が出なくても 遊びは 止めない */ }
  }

  C.sfx = {
    play: play,
    note: note,
    holdDuck: function (on) { held = !!on; applyDuck(ctx); try { if (homeAudio) homeAudio.volume = homeVolume(); } catch (e) { /* 無視 */ } },
    _isHeld: function () { return held; },
    _noteFreq: noteFreq,
    preloadNotes: loadNoteSamples,   // まねっこを ひらいたとき 先に 用意する
    _loadNoteSamples: loadNoteSamples,
    _noteSource: function (i) { return lastSource[i] || null; },
    _dropNoteSamples: function (on) { noteOff = on !== false; },
    startBgm: startBgm,
    startTopBgm: startTopBgm,
    startOpeningBgm: startOpeningBgm,
    stopOpeningBgm: stopOpeningBgm,
    stopBgm: stopBgm,
    // on：読み上げ中。strong：英語の声（もっと下げる）
    duck: function (on, strong) {
      ducked = !!on;
      duckStrong = !!(on && strong);
      applyDuck(ctx);
      try { if (homeAudio) homeAudio.volume = homeVolume(); } catch (e) { /* 無視 */ }
    },
    setHomeTrack: setHomeTrack,
    setSfxOn: function (b) { sfxOn = !!b; },
    setBgmOn: function (b) {
      bgmOn = !!b;
      if (!bgmOn) stopBgm();
    },
    isSfxOn: function () { return sfxOn; },
    isBgmOn: function () { return bgmOn; },
    isBgmPlaying: function () { return bgmPlaying; },
    // ---- テスト用 ----
    _bgmGainTarget: bgmGainTarget,
    _songNames: function () { return SONGS.map(function (s) { return s.name; }); },
    _listNames: function () { return list.map(function (s) { return s.name; }); },
    _buildTopSong: function () { return buildSong(TOP_SONG); },
    _buildOpeningSong: function () { var s = buildSong(OPENING_SONG); s.bpm = OPENING_SONG.bpm; s.bar = OPENING_SONG.bar; return s; },
    _buildSong: function (i) { return buildSong(SONGS[i]); },
    _songIdx: function () { return songIdx; },
    _isDucked: function () { return ducked; },
    _bgmKind: function () { return !bgmPlaying ? '' : (opAudio || list === OPENING_LIST) ? 'opening' : homePlaying ? 'home' : 'songs'; },
    _homeSrc: function () { return homeAudio ? homeSrc : ''; },
    _ctxCreated: function () { return ctx !== null; },
    _disable: function () { disabled = true; },
    _reset: function () {
      stopBgm();
      if (ctx && ctx.close) { try { ctx.close(); } catch (e) {} }
      ctx = null;
      sfxBus = null; bgmBus = null; comp = null;
      songIdx = 0; song = null; list = SONGS;
      ducked = false; duckStrong = false;
      homeTrack = null; homeAudio = null; homeSrc = null;
      if (opFadeTimer) { clearTimeout(opFadeTimer); opFadeTimer = null; }
      disabled = false;
      sfxOn = true;
      bgmOn = true;
    }
  };
})();
