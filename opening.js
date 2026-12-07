/* 起動画面の「えほんの オープニング」。Chiid.opening
   夜の おうちで 姉妹が「はてなの きっぷ」を 見つけ、汽車に 乗って 旅に 出る 4まいの お話。
   声（妹＝VOICEVOX:猫使ビィ、姉＝VOICEVOX:四国めたん）が 鳴り終わってから 次の 絵へ 進む。
   「とばす」は 今回だけ、「きょうは もう みない」は その日は もう 出さない（日付を 端末に 1つ 保存）。
   おわると onEnd で 渡した 関数を よぶ（トップでは 駅の ホームから はじめる）。通信は しない。
   画面（[data-opening]）が ない ページ（テスト）では、しくみだけ 動く。 */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var KEY = 'chiid-opening-off';
  var SEEN_KEY = 'chiid-opening-seen';   // このタブで もう 見た（ゲームから 戻ったときは 出さない。sessionStorage）
  var MUSIC_FILE = '';   // オープニングの 曲の ファイル（例：'audio/opening.mp3'）。空なら 合成の 曲。足すときは sw.js の PRECACHE にも 足す
  var MIN_SCENE_MS = 8500;     // 1まいを 見せる いちばん 短い 時間
  var LEAD_MS = 600;           // 絵が かわってから 声が はじまるまで
  var LINE_GAP_MS = 400;       // セリフと セリフの 間
  var TAIL_MS = 900;           // 場面の 最後の セリフの あと
  var WHISTLE_LEAD_MS = 1500;  // 3まいめ：汽笛から 最初の セリフまで
  var FADE_MS = 1000;          // 絵の 切りかえ
  var FLASH_MS = 800;          // 4まいめの あとの 白い 光
  var SAY_LIMIT_MS = 8000;     // 声の ファイルが 終わらなくても、これで 先へ 進む

  var LINES = [
    { id: 'op1a', who: 'imouto', text: 'おねえちゃん、みて！ なにか ひかってる' },
    { id: 'op1b', who: 'ane', text: 'ほんとだ。なんだろ？' },
    { id: 'op2a', who: 'imouto', text: 'あっ、なにか おちてきた！' },
    { id: 'op2b', who: 'ane', text: 'これ……はてなの きっぷだ！' },
    { id: 'op3a', who: 'imouto', text: 'きしゃだ！ おうちに きた！' },
    { id: 'op3b', who: 'ane', text: 'いっしょに のろう！' },
    { id: 'op4a', who: 'both', text: 'しゅっぱーつ！' },
    { id: 'op4b', who: 'both', text: 'はてなの きっぷ！' }
  ];
  // ホームの 呼びかけ：汽車が 止まったら、ちいく号の 妹と べんきょう号の 姉が よぶ（トップの top.js が call() を よぶ）
  var CALLS = [
    { id: 'tp1', who: 'imouto', text: 'ちいくごうに のって！' },
    { id: 'tp2', who: 'ane', text: 'べんきょうごうは こっちだよ！' }
  ];
  var SCENES = [
    { n: 1, lines: ['op1a', 'op1b'] },
    { n: 2, lines: ['op2a', 'op2b'] },
    { n: 3, whistle: true, lines: ['op3a', 'op3b'] },
    { n: 4, title: true, lines: ['op4a', 'op4b'] }
  ];

  function lineById(id) { for (var i = 0; i < LINES.length; i++) if (LINES[i].id === id) return LINES[i]; return null; }

  /* ---------- 「きょうは もう みない」 ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shouldShow(today, saved) { return saved !== today; }
  function isOffToday() {
    try { return !shouldShow(todayStr(new Date()), window.localStorage.getItem(KEY)); } catch (e) { return false; }
  }
  function markSeen() { try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* 無視 */ } }
  function seenThisTab() { try { return window.sessionStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return false; } }
  // ページを 開いたとき 自動で 出すか：アプリを 開いた 最初の 1回だけ（「きょうは もう みない」の日は 出さない）
  function shouldAutoShow() { return !isOffToday() && !seenThisTab(); }

  /* ---------- 声 ---------- */
  var clipsOverride = null, baseDir = null, playing = [];
  function clipTable() { return clipsOverride || (typeof self !== 'undefined' && self.CHIID_OPENING_VOICE) || null; }
  // このスクリプトと 同じ 場所を 基準に する（トップは そのまま、テストの ページは ../）
  function base() {
    if (baseDir != null) return baseDir;
    baseDir = '';
    try {
      var ss = document.getElementsByTagName('script');
      for (var i = 0; i < ss.length; i++) {
        var src = ss[i].getAttribute('src') || '';
        if (/(^|\/)opening\.js(\?|$)/.test(src)) { baseDir = src.replace(/opening\.js.*$/, ''); break; }
      }
    } catch (e) { /* 無視 */ }
    return baseDir;
  }
  function playUrl(url) {
    return new Promise(function (resolve) {
      var fin = false, a;
      function end(ok) { if (fin) return; fin = true; clearTimeout(t); var i = playing.indexOf(a); if (i >= 0) playing.splice(i, 1); resolve(ok); }
      var t = setTimeout(function () { end(true); }, SAY_LIMIT_MS);
      try {
        a = new Audio(url);
        playing.push(a);
        a.onended = function () { end(true); };
        a.onerror = function () { end(false); };
        var p = a.play();
        if (p && p.catch) p.catch(function () { end(false); });
      } catch (e) { end(false); }
    });
  }
  function speakTts(line) {
    try { return Promise.resolve(C.voice.speak(line.text)).catch(function () {}); } catch (e) { return Promise.resolve(); }
  }
  function duck(on) { try { C.sfx.duck(on); } catch (e) { /* 無視 */ } }
  // 1つの セリフを 鳴らす。ふたりの セリフは 2つの 声を 同時に。鳴らせなければ 端末の 声で
  function defaultSay(line) {
    var g = clipTable();
    var whos = line.who === 'both' ? ['imouto', 'ane'] : [line.who];
    var urls = whos.map(function (w) {
      var f = g && g.clips && g.clips[line.id + '-' + w];
      return f ? base() + g.dir + f + (g.ext || '.ogg') : null;
    }).filter(Boolean);
    if (!urls.length) return speakTts(line);
    var my = token;   // とちゅうで とばしたら、あとから 音量を 戻さない（曲の フェードを じゃましない）
    duck(true);
    return Promise.all(urls.map(playUrl)).then(function (oks) {
      if (my !== token) return;
      duck(false);
      if (oks.some(Boolean)) return;
      return speakTts(line);
    });
  }
  function stopVoices() {
    playing.slice().forEach(function (a) { try { a.pause(); } catch (e) { /* 無視 */ } if (a.onended) a.onended(); });
    playing = [];
    try { C.voice.cancel(); } catch (e) { /* 無視 */ }
    duck(false);
  }

  /* ---------- 進め方 ---------- */
  var realDeps = {
    later: function (fn, ms) { return setTimeout(fn, ms); },
    clear: function (t) { clearTimeout(t); },
    say: defaultSay
  };
  var deps = realDeps;
  var st = null, token = 0, timers = [], endFn = null, view = null;

  function fresh() { return { phase: 'idle', scene: 0, lineIdx: 0, minDone: false, linesDone: false, ended: st ? st.ended : 0 }; }
  function later(fn, ms) {
    var my = token;
    var t = deps.later(function () { if (my === token) fn(); }, ms);
    timers.push(t);
    return t;
  }
  function clearAll() { timers.forEach(function (t) { try { deps.clear(t); } catch (e) { /* 無視 */ } }); timers = []; }
  function paint(what) { if (view) { try { view(what, st); } catch (e) { /* 画面の まちがいで お話を 止めない */ } } }

  function startScene(n) {
    var sc = SCENES[n - 1];
    st.phase = 'scene'; st.scene = n; st.lineIdx = 0; st.minDone = false; st.linesDone = false;
    paint('scene');
    later(function () { st.minDone = true; next(); }, MIN_SCENE_MS);
    if (sc.whistle) {
      later(function () { try { C.sfx.play('whistle'); } catch (e) { /* 無視 */ } paint('whistle'); }, LEAD_MS);
      later(function () { runLine(0); }, LEAD_MS + WHISTLE_LEAD_MS);
    } else {
      later(function () { runLine(0); }, LEAD_MS);
    }
  }
  function runLine(i) {
    var sc = SCENES[st.scene - 1], my = token;
    st.lineIdx = i;
    var line = lineById(sc.lines[i]);
    Promise.resolve(deps.say(line)).catch(function () {}).then(function () {
      if (my !== token) return;
      if (i + 1 < sc.lines.length) later(function () { runLine(i + 1); }, LINE_GAP_MS);
      else later(function () { st.linesDone = true; next(); }, TAIL_MS);
    });
  }
  function next() {
    if (!st.minDone || !st.linesDone) return;
    if (st.scene < SCENES.length) { startScene(st.scene + 1); return; }
    st.phase = 'flash';
    paint('flash');
    later(end, FLASH_MS);
  }
  function end() {
    if (!st || st.phase === 'done' || st.phase === 'idle') return;
    token++;
    clearAll();
    if (deps === realDeps) stopVoices();
    st.phase = 'done';
    st.ended++;
    paint('end');
    if (endFn) { try { endFn(); } catch (e) { /* 無視 */ } }
  }

  function play() {
    markSeen();
    token++;
    clearAll();
    if (deps === realDeps) stopVoices();
    st = fresh();
    startScene(1);
  }
  function skip() { end(); }
  function notToday() {
    try { window.localStorage.setItem(KEY, todayStr(new Date())); } catch (e) { /* 保存できなくても とばす */ }
    end();
  }

  /* ---------- ホームの 呼びかけ ---------- */
  var callToken = 0;
  function call() {
    var my = ++callToken;
    return CALLS.reduce(function (p, line, i) {
      return p.then(function () {
        if (my !== callToken) return;
        var wait = i ? new Promise(function (res) { deps.later(res, LINE_GAP_MS); }) : Promise.resolve();
        return wait.then(function () { if (my === callToken) return Promise.resolve(deps.say(line)).catch(function () {}); });
      });
    }, Promise.resolve());
  }
  // 車両を さわったら、呼びかけを 止める
  function hush() { callToken++; if (deps === realDeps) stopVoices(); }

  st = fresh();

  C.opening = {
    KEY: KEY, SEEN_KEY: SEEN_KEY, MUSIC_FILE: MUSIC_FILE, LINES: LINES, CALLS: CALLS, SCENES: SCENES,
    call: call, hush: hush,
    MIN_SCENE_MS: MIN_SCENE_MS, LEAD_MS: LEAD_MS, LINE_GAP_MS: LINE_GAP_MS, TAIL_MS: TAIL_MS,
    WHISTLE_LEAD_MS: WHISTLE_LEAD_MS, FADE_MS: FADE_MS, FLASH_MS: FLASH_MS,
    todayStr: todayStr, shouldShow: shouldShow, isOffToday: isOffToday, shouldAutoShow: shouldAutoShow,
    play: play, skip: skip, notToday: notToday,
    onEnd: function (fn) { endFn = fn || null; },
    // 画面を かく 関数（what: 'scene' | 'whistle' | 'flash' | 'end'）。トップの index.html が 渡す
    setView: function (fn) { view = fn || null; },
    // ---- テスト用 ----
    _state: function () { return { phase: st.phase, scene: st.scene, lineIdx: st.lineIdx, ended: st.ended }; },
    _setDeps: function (d) {
      if (!d) { deps = realDeps; return; }
      deps = { later: d.later || realDeps.later, clear: d.clear || realDeps.clear, say: d.say || realDeps.say };
    },
    _reset: function () { token++; clearAll(); st = null; st = fresh(); st.ended = 0; },
    _setClips: function (t) { clipsOverride = t || null; },
    _defaultSay: defaultSay
  };
})();
