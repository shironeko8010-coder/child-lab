/* 起動画面の「えほんの オープニング」（opening.js）のテスト。2026-12-08 から 紙芝居（声なし・語りの 文・絵は 全体を 見せる）。
   テストのページには オープニングの 画面が 無いので、しくみだけを 確かめる */
(function () {
  'use strict';
  var C = window.Chiid;
  var isHttp = /^https?:$/.test(location.protocol);
  var O = function () { return C.opening; };
  function getText(url) { return fetch(url, { cache: 'reload' }).then(function (r) { return r.text(); }); }

  /* ---------- 絵 ---------- */
  C.test('opening: 絵 4まいが 取れる', function () {
    if (!isHttp) return;
    return Promise.all([1, 2, 3, 4].map(function (n) {
      return fetch('../img/opening/scene' + n + '.jpg', { cache: 'reload' }).then(function (r) { C.assertEq(r.status, 200, 'scene' + n); });
    }));
  });

  /* ---------- にせものの 時計で 動かす ---------- */
  function rig() {
    var q = [], now = 0;
    O()._reset();
    O()._setDeps({
      later: function (fn, ms) { var t = { fn: fn, at: now + ms }; q.push(t); return t; },
      clear: function (t) { var i = q.indexOf(t); if (i >= 0) q.splice(i, 1); }
    });
    return {
      tick: function (ms) {
        var end = now + ms;
        for (;;) {
          q.sort(function (a, b) { return a.at - b.at; });
          var t = q[0];
          if (!t || t.at > end) break;
          q.shift(); now = t.at; t.fn();
        }
        now = end;
      },
      pending: function () { return q.length; }
    };
  }
  function clean() { O()._reset(); O()._setDeps(null); O().onEnd(null); }

  C.test('opening: todayStr は ゼロうめ', function () {
    C.assertEq(O().todayStr(new Date(2026, 0, 5)), '2026-01-05');
    C.assertEq(O().todayStr(new Date(2026, 11, 16)), '2026-12-16');
  });

  C.test('opening: shouldShow は 今日の 日付が 保存されている ときだけ false', function () {
    C.assertEq(O().shouldShow('2026-12-06', null), true);
    C.assertEq(O().shouldShow('2026-12-06', '2026-12-05'), true);
    C.assertEq(O().shouldShow('2026-12-06', '2026-12-06'), false);
    C.assertEq(O().shouldShow('2026-12-06', 'garbage'), true);
  });

  /* ---------- 紙芝居の 中身 ---------- */
  C.test('opening: 紙芝居は 4まい、語りの 文は ひらがな（セリフの かぎかっこで はじめない）', function () {
    var P = O().PAGES;
    C.assertEq(P.length, 4);
    P.forEach(function (p, i) {
      C.assertEq(p.n, i + 1);
      C.assertEq(/^[ぁ-ゖー、。！？…「」 ]+$/.test(p.text), true, p.text);
      C.assertEq(p.text.charAt(0) !== '「', true, p.text);
    });
    C.assertEq(P[2].whistle, true);
    C.assertEq(P[3].title, true);
  });

  C.test('opening: 声は もう 使わない（LINES・CALLS・call が ない）', function () {
    C.assertEq(O().LINES, undefined);
    C.assertEq(O().CALLS, undefined);
    C.assertEq(O().call, undefined);
  });

  C.test('opening: さわらなければ PAGE_MS ごとに めくれて、4まいめの あと 1回 おわる', function () {
    var r = rig(), ends = 0;
    O().onEnd(function () { ends++; });
    O().play();
    C.assertEq(O()._state().page, 1);
    r.tick(O().PAGE_MS - 1);
    C.assertEq(O()._state().page, 1);
    r.tick(1);
    C.assertEq(O()._state().page, 2);
    r.tick(O().PAGE_MS * 2);
    C.assertEq(O()._state().page, 4);
    r.tick(O().PAGE_MS);
    C.assertEq(O()._state().phase, 'flash');
    r.tick(O().FLASH_MS);
    C.assertEq(O()._state().phase, 'done');
    C.assertEq(ends, 1);
    r.tick(60000);
    C.assertEq(ends, 1);
    clean();
  });

  C.test('opening: さわると すぐ 次の 絵（めくった 直後の 2度おしは むし）', function () {
    var r = rig();
    O().play();
    r.tick(O().TAP_GUARD_MS);
    O().next();
    C.assertEq(O()._state().page, 2);
    O().next();                           // すぐの 2度おし
    C.assertEq(O()._state().page, 2);
    r.tick(O().TAP_GUARD_MS);
    O().next();
    C.assertEq(O()._state().page, 3);
    // めくったら 時計は 0 から：PAGE_MS たつまで 3まいめの まま
    r.tick(O().PAGE_MS - 1);
    C.assertEq(O()._state().page, 3);
    clean();
  });

  C.test('opening: 4まいめで さわると おわりへ（白く 光って おわる）', function () {
    var r = rig(), ends = 0;
    O().onEnd(function () { ends++; });
    O().play();
    for (var i = 0; i < 3; i++) { r.tick(O().TAP_GUARD_MS); O().next(); }
    C.assertEq(O()._state().page, 4);
    r.tick(O().TAP_GUARD_MS); O().next();
    C.assertEq(O()._state().phase, 'flash');
    r.tick(O().FLASH_MS);
    C.assertEq(ends, 1);
    clean();
  });

  C.test('opening: 3まいめで 汽笛、4まいめで タイトル（画面に 知らせる）', function () {
    var r = rig(), seen = [];
    O().setView(function (what, st) { seen.push(what + st.page); });
    O().play();
    r.tick(O().PAGE_MS * 3);
    C.assertEq(seen.join(','), 'page1,page2,page3,whistle3,page4');
    O().setView(null);
    clean();
  });

  C.test('opening: とばす と すぐ おわり、あとの タイマーは 何も しない', function () {
    var r = rig(), ends = 0;
    O().onEnd(function () { ends++; });
    O().play();
    r.tick(O().PAGE_MS);
    O().skip();
    C.assertEq(ends, 1);
    r.tick(60000);
    C.assertEq(ends, 1);
    C.assertEq(O()._state().page, 2);
    O().next();                            // おわった あとに さわっても 何も しない
    C.assertEq(ends, 1);
    clean();
  });

  var KEY_BACKUP;
  function saveKey() { try { KEY_BACKUP = localStorage.getItem(O().KEY); localStorage.removeItem(O().KEY); } catch (e) { /* 無視 */ } }
  function restoreKey() { try { if (KEY_BACKUP == null) localStorage.removeItem(O().KEY); else localStorage.setItem(O().KEY, KEY_BACKUP); } catch (e) { /* 無視 */ } }

  C.test('opening: きょうは もう みない は 今日の 日付を 保存して おわる', function () {
    saveKey();
    rig();
    O().play();
    O().notToday();
    C.assertEq(localStorage.getItem(O().KEY), O().todayStr(new Date()));
    C.assertEq(O()._state().phase, 'done');
    C.assertEq(O().isOffToday(), true);
    clean();
    restoreKey();
  });

  C.test('opening: とばす・さいごまで では 日付を 保存しない', function () {
    saveKey();
    var r = rig();
    O().play();
    O().skip();
    C.assertEq(localStorage.getItem(O().KEY), null);
    O().play();
    r.tick(60000);
    C.assertEq(localStorage.getItem(O().KEY), null);
    C.assertEq(O().isOffToday(), false);
    clean();
    restoreKey();
  });

  C.test('opening: もう一度 play すると はじめから', function () {
    var r = rig();
    O().play();
    r.tick(60000);
    O().play();
    C.assertEq(O()._state().page, 1);
    C.assertEq(O()._state().phase, 'page');
    clean();
  });

  /* ---------- ゲームから 戻ったときは 出さない（2026-12-06 やまとさん決定：開いた 最初の 1回だけ） ---------- */
  C.test('opening: 1回 見たら、同じ タブで トップに 戻っても 自動では 出さない', function () {
    var savedSeen = sessionStorage.getItem(O().SEEN_KEY), savedOff = localStorage.getItem(O().KEY);
    function restore() {
      if (savedSeen == null) sessionStorage.removeItem(O().SEEN_KEY); else sessionStorage.setItem(O().SEEN_KEY, savedSeen);
      if (savedOff == null) localStorage.removeItem(O().KEY); else localStorage.setItem(O().KEY, savedOff);
      clean();
    }
    try {
      sessionStorage.removeItem(O().SEEN_KEY); localStorage.removeItem(O().KEY);
      C.assertEq(O().shouldAutoShow(), true);          // 開いた 最初
      rig(); O().play(); O().skip();
      C.assertEq(O().shouldAutoShow(), false);         // ゲームから 戻った とき
      sessionStorage.removeItem(O().SEEN_KEY);
      localStorage.setItem(O().KEY, O().todayStr(new Date()));
      C.assertEq(O().shouldAutoShow(), false);         // 「きょうは もう みない」も これまでどおり
    } finally { restore(); }
  });

  /* ---------- トップの 画面（index.html）・sw.js・公開 ---------- */
  C.test('opening: index.html に 紙芝居の 入れ物（絵 4まい・語りの 文）と ボタンが ある', function () {
    if (!isHttp) return;
    return getText('../index.html').then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html');
      function txt(sel) { var e = doc.querySelector(sel); return e ? e.textContent.replace(/\s/g, '') : null; }
      C.assertEq(!!doc.querySelector('[data-opening]'), true);
      C.assertEq(txt('[data-op-start]'), 'タッチしてね');
      C.assertEq((txt('[data-op-skip]') || '').indexOf('とばす') >= 0, true);
      C.assertEq(txt('[data-op-off]'), 'きょうはもうみない');
      C.assertEq(!!doc.querySelector('[data-op-replay]'), true);
      C.assertEq(txt('[data-op-title]'), 'はてなのきっぷ');
      C.assertEq(!!doc.querySelector('[data-op-text]'), true);
      C.assertEq(!!doc.querySelector('script[src="opening.js"]'), true);
      C.assertEq(!!doc.querySelector('script[src="shared/opening-voice.js"]'), false);
      C.assertEq(doc.querySelectorAll('[data-opening] img').length, 4);
    });
  });

  C.test('opening: 絵は 切らずに 全体を 見せる（object-fit: contain、ゆっくり ズームしない）', function () {
    if (!isHttp) return;
    return getText('../index.html').then(function (t) {
      C.assertEq(/\.op-pic\s*\{[^}]*object-fit:\s*contain/.test(t), true);
      C.assertEq(/\.op-pic\s*\{[^}]*object-fit:\s*cover/.test(t), false);
      C.assertEq(/@keyframes kb[1-4]/.test(t), false);
    });
  });

  C.test('opening: 動きを へらす 設定でも、タイトルは 4まいめ（.op.title）だけ 見える', function () {
    if (!isHttp) return;
    return getText('../index.html').then(function (t) {
      C.assertEq(/(^|[{};])\s*\.op-title span\s*\{\s*opacity:\s*1/m.test(t), false);
      C.assertEq(/\.op\.title \.op-title span\s*\{[^}]*opacity:\s*1/.test(t), true);
    });
  });

  C.test('opening: index.html は shouldAutoShow で 出すか きめる', function () {
    if (!isHttp) return;
    return getText('../index.html').then(function (t) {
      C.assertEq(/if \(O\.shouldAutoShow\(\)\) root\.classList\.add\('op-show'\)/.test(t), true);
    });
  });

  C.test('opening: sw.js は 絵と opening.js を 保存し、声（opening-voice）は もう 読まない', function () {
    if (!isHttp) return;
    return getText('../sw.js').then(function (t) {
      C.assertEq(t.indexOf('opening-voice') < 0, true);
      ['opening.js', 'img/opening/scene1.jpg', 'img/opening/scene4.jpg'].forEach(function (f) {
        C.assertEq(t.indexOf("'" + f + "'") >= 0, true, f);
      });
    });
  });

  C.test('opening: GitHub Pages に voice/op を コピーしない（もう ないので）', function () {
    if (!isHttp) return;
    return getText('../.github/workflows/pages.yml').then(function (t) {
      C.assertEq(/voice\/op/.test(t), false);
      C.assertEq(/cp -r voice\/z _site\/voice\//.test(t), true);
    });
  });
})();
