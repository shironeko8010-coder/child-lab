/* 起動画面の「えほんの オープニング」。Chiid.opening
   夜の おうちで 姉妹が「はてなの きっぷ」を 見つけ、汽車に 乗って 旅に 出る 4まいの 紙芝居。
   2026-12-08 から 声は 使わない（やまとさん決定：合成の 声の 不自然さが 消えないため）。絵と 語りの 文だけ。
   さわると 次の 絵へ、さわらなくても PAGE_MS で めくれる。
   「とばす」は 今回だけ、「きょうは もう みない」は その日は もう 出さない（日付を 端末に 1つ 保存）。
   おわると onEnd で 渡した 関数を よぶ（トップでは 駅の ホームから はじめる）。通信は しない。
   画面（[data-opening]）が ない ページ（テスト）では、しくみだけ 動く。 */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var KEY = 'chiid-opening-off';
  var SEEN_KEY = 'chiid-opening-seen';   // このタブで もう 見た（ゲームから 戻ったときは 出さない。sessionStorage）
  var MUSIC_FILE = '';   // オープニングの 曲の ファイル（例：'audio/opening.mp3'）。空なら 合成の 曲。足すときは sw.js の PRECACHE にも 足す
  var PAGE_MS = 8000;        // 1まいを 見せる 時間（さわらなかったとき）
  var TAP_GUARD_MS = 600;    // めくった 直後の 2度おしは むし
  var FADE_MS = 700;         // 絵の 切りかえ（紙芝居を ぬく 動き）
  var FLASH_MS = 800;        // 4まいめの あとの 白い 光

  // 語りの 文（ひらがな。セリフは 入れない）
  var PAGES = [
    { n: 1, text: 'よるの おうち。まどの むこうで、なにかが ぴかっと ひかりました。' },
    { n: 2, text: 'そらから ふわりと おちてきたのは、「はてなの きっぷ」。' },
    { n: 3, whistle: true, text: 'ぽっぽー！ ひかる せんろを とおって、きしゃが おうちに やってきました。' },
    { n: 4, title: true, text: 'ふたりを のせて、きしゃは よぞらへ しゅっぱつ！' }
  ];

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

  /* ---------- 進め方 ---------- */
  var realDeps = {
    later: function (fn, ms) { return setTimeout(fn, ms); },
    clear: function (t) { clearTimeout(t); }
  };
  var deps = realDeps;
  var st = null, token = 0, timers = [], endFn = null, view = null;

  function fresh() { return { phase: 'idle', page: 0, guard: false }; }
  function later(fn, ms) {
    var my = token;
    var t = deps.later(function () { if (my === token) fn(); }, ms);
    timers.push(t);
    return t;
  }
  function clearAll() { timers.forEach(function (t) { try { deps.clear(t); } catch (e) { /* 無視 */ } }); timers = []; }
  function paint(what) { if (view) { try { view(what, st); } catch (e) { /* 画面の まちがいで お話を 止めない */ } } }

  function showPage(n) {
    token++;            // 前の 絵の タイマーは 何も しない
    clearAll();
    var pg = PAGES[n - 1];
    st.phase = 'page'; st.page = n; st.guard = true;
    paint('page');
    if (pg.whistle) { try { C.sfx.play('whistle'); } catch (e) { /* 無視 */ } paint('whistle'); }
    later(function () { st.guard = false; }, TAP_GUARD_MS);
    later(next, PAGE_MS);
  }
  // 次の 絵へ（さわったとき・時間が たったとき）。4まいめの 次は 白く 光って おわる
  function next() {
    if (!st || st.phase !== 'page' || st.guard) return;
    if (st.page < PAGES.length) { showPage(st.page + 1); return; }
    token++;
    clearAll();
    st.phase = 'flash';
    paint('flash');
    later(end, FLASH_MS);
  }
  function end() {
    if (!st || st.phase === 'done' || st.phase === 'idle') return;
    token++;
    clearAll();
    st.phase = 'done';
    paint('end');
    if (endFn) { try { endFn(); } catch (e) { /* 無視 */ } }
  }

  function play() {
    markSeen();
    st = fresh();
    showPage(1);
  }
  function skip() { end(); }
  function notToday() {
    try { window.localStorage.setItem(KEY, todayStr(new Date())); } catch (e) { /* 保存できなくても とばす */ }
    end();
  }

  st = fresh();

  C.opening = {
    KEY: KEY, SEEN_KEY: SEEN_KEY, MUSIC_FILE: MUSIC_FILE, PAGES: PAGES,
    PAGE_MS: PAGE_MS, TAP_GUARD_MS: TAP_GUARD_MS, FADE_MS: FADE_MS, FLASH_MS: FLASH_MS,
    todayStr: todayStr, shouldShow: shouldShow, isOffToday: isOffToday, shouldAutoShow: shouldAutoShow,
    play: play, next: next, skip: skip, notToday: notToday,
    onEnd: function (fn) { endFn = fn || null; },
    // 画面を かく 関数（what: 'page' | 'whistle' | 'flash' | 'end'）。トップの index.html が 渡す
    setView: function (fn) { view = fn || null; },
    // ---- テスト用 ----
    _state: function () { return { phase: st.phase, page: st.page }; },
    _setDeps: function (d) {
      if (!d) { deps = realDeps; return; }
      deps = { later: d.later || realDeps.later, clear: d.clear || realDeps.clear };
    },
    _reset: function () { token++; clearAll(); st = fresh(); }
  };
})();
