/* 起動画面の「えほんの オープニング」（opening.js）のテスト。テストのページには オープニングの 画面が 無いので、しくみだけを 確かめる */
(function () {
  'use strict';
  var C = window.Chiid;
  var isHttp = /^https?:$/.test(location.protocol);

  /* ---------- 絵と 声の ファイル ---------- */
  C.test('opening: 声の 対応表に 12 本 ある（お話 10本＋ホームの 呼びかけ 2本）', function () {
    var g = self.CHIID_OPENING_VOICE;
    C.assertEq(!!(g && g.clips), true);
    var keys = Object.keys(g.clips);
    C.assertEq(keys.length, 12);
    keys.forEach(function (k) { C.assertEq(/^(op[1-4][ab]-(imouto|ane)|tp1-imouto|tp2-ane)$/.test(k), true, k); });
  });

  C.test('opening: 絵 4まいが 取れる', function () {
    if (!isHttp) return;
    return Promise.all([1, 2, 3, 4].map(function (n) {
      return fetch('../img/opening/scene' + n + '.jpg', { cache: 'reload' }).then(function (r) { C.assertEq(r.status, 200, 'scene' + n); });
    }));
  });

  C.test('opening: 声の ファイルが 取れる', function () {
    if (!isHttp) return;
    var g = self.CHIID_OPENING_VOICE || { clips: {} };
    return Promise.all(Object.keys(g.clips).map(function (k) {
      return fetch('../' + g.dir + g.clips[k] + g.ext, { cache: 'reload' }).then(function (r) { C.assertEq(r.status, 200, k); });
    }));
  });

  /* ---------- しくみ（にせものの 時計と 声で 動かす） ---------- */
  var O = function () { return C.opening; };
  // 画面が かくれていると setTimeout は 1秒に まびかれるので、まびかれない MessageChannel で まつ
  function flush() { return new Promise(function (r) { var ch = new MessageChannel(); ch.port1.onmessage = function () { r(); }; ch.port2.postMessage(0); }); }
  // later/clear を にせものの 時計に、say を テストが 手で 終わらせる 約束に かえる
  function rig(auto) {
    var q = [], now = 0, pend = [], said = [];
    O()._reset();
    O()._setDeps({
      later: function (fn, ms) { var t = { fn: fn, at: now + ms }; q.push(t); return t; },
      clear: function (t) { var i = q.indexOf(t); if (i >= 0) q.splice(i, 1); },
      say: function (line) {
        said.push(line.id);
        if (auto) return Promise.resolve();
        return new Promise(function (res) { pend.push(res); });
      }
    });
    return {
      said: said,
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
      // 鳴っている 声を 1つ 終わらせる
      done: function () { var r = pend.shift(); if (r) r(); return flush(); },
      pending: function () { return pend.length; }
    };
  }
  function clean() { O()._reset(); O()._setDeps(null); }
  // 自動で 声が すぐ 終わるとき、場面を 最後まで 進める
  function runAll(r) {
    var p = Promise.resolve();
    for (var i = 0; i < 40; i++) p = p.then(function () { r.tick(1000); return flush(); });
    return p;
  }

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

  C.test('opening: セリフは 8本、場面は 4つ', function () {
    C.assertEq(O().LINES.length, 8);
    C.assertEq(O().SCENES.length, 4);
    var ids = O().LINES.map(function (l) { return l.id; });
    O().SCENES.forEach(function (s) { s.lines.forEach(function (id) { C.assertEq(ids.indexOf(id) >= 0, true); }); });
    C.assertEq(O().SCENES[2].whistle, true);
    C.assertEq(O().SCENES[3].title, true);
  });

  C.test('opening: LINES・CALLS と opening.tsv が 同じ', function () {
    if (!isHttp) return;
    return fetch('../tools/voice/opening.tsv', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      // 4列めから あとは 読ませ方（カナ・強め・直し）。くらべるのは 見分け方・だれ・字幕の 文の 3列
      var rows = t.split(/\r?\n/).filter(function (l) { return l && l[0] !== '#'; })
        .map(function (l) { return l.split('\t').slice(0, 3).join('\t'); }).sort();
      var mine = [];
      O().LINES.concat(O().CALLS).forEach(function (l) {
        (l.who === 'both' ? ['imouto', 'ane'] : [l.who]).forEach(function (w) { mine.push(l.id + '\t' + w + '\t' + l.text); });
      });
      C.assertEq(JSON.stringify(mine.sort()), JSON.stringify(rows));
    });
  });

  C.test('opening: 声が 終わるまで 次の 場面へ 行かない', function () {
    var r = rig(false);
    O().play();
    r.tick(20000);
    C.assertEq(O()._state().scene, 1);
    C.assertEq(r.pending(), 1);
    return r.done().then(function () {
      r.tick(O().LINE_GAP_MS);
      C.assertEq(r.said.join(','), 'op1a,op1b');
      return r.done();
    }).then(function () {
      r.tick(O().TAIL_MS);
      C.assertEq(O()._state().scene, 2);
      clean();
    });
  });

  C.test('opening: 声が 早く 終わっても MIN_SCENE_MS（8.5びょう）は その 場面', function () {
    var r = rig(true);
    O().play();
    var p = Promise.resolve();
    for (var i = 0; i < 8; i++) p = p.then(function () { r.tick(1000); return flush(); });
    return p.then(function () {
      C.assertEq(O()._state().scene, 1);
      C.assertEq(O().MIN_SCENE_MS, 8500);
      r.tick(O().MIN_SCENE_MS - 8000);
      return flush();
    }).then(function () {
      C.assertEq(O()._state().scene, 2);
      clean();
    });
  });

  C.test('opening: 4まいめの あと end が 1回 よばれる', function () {
    var r = rig(true), calls = 0;
    O().onEnd(function () { calls++; });
    O().play();
    return runAll(r).then(function () {
      C.assertEq(r.said.join(','), 'op1a,op1b,op2a,op2b,op3a,op3b,op4a,op4b');
      C.assertEq(O()._state().ended, 1);
      C.assertEq(O()._state().phase, 'done');
      C.assertEq(calls, 1);
      O().onEnd(null);
      clean();
    });
  });

  C.test('opening: とばす と すぐ おわり、あとの タイマーは 何も しない', function () {
    var r = rig(false);
    O().play();
    r.tick(1000);
    return r.done().then(function () {
      r.tick(O().LINE_GAP_MS);
      return r.done();
    }).then(function () {
      r.tick(8000);
      C.assertEq(O()._state().scene, 2);
      C.assertEq(r.pending(), 1);
      O().skip();
      C.assertEq(O()._state().ended, 1);
      return r.done();
    }).then(function () {
      r.tick(60000);
      C.assertEq(O()._state().ended, 1);
      C.assertEq(O()._state().scene, 2);
      C.assertEq(r.said.length, 3);
      clean();
    });
  });

  var KEY_BACKUP;
  function saveKey() { try { KEY_BACKUP = localStorage.getItem(O().KEY); localStorage.removeItem(O().KEY); } catch (e) { /* 無視 */ } }
  function restoreKey() { try { if (KEY_BACKUP == null) localStorage.removeItem(O().KEY); else localStorage.setItem(O().KEY, KEY_BACKUP); } catch (e) { /* 無視 */ } }

  C.test('opening: きょうは もう みない は 今日の 日付を 保存して おわる', function () {
    saveKey();
    rig(true);
    O().play();
    O().notToday();
    C.assertEq(localStorage.getItem(O().KEY), O().todayStr(new Date()));
    C.assertEq(O()._state().ended, 1);
    C.assertEq(O().isOffToday(), true);
    clean();
    restoreKey();
  });

  C.test('opening: とばす・さいごまで では 日付を 保存しない', function () {
    saveKey();
    var r = rig(true);
    O().play();
    O().skip();
    C.assertEq(localStorage.getItem(O().KEY), null);
    O().play();
    return runAll(r).then(function () {
      C.assertEq(localStorage.getItem(O().KEY), null);
      C.assertEq(O().isOffToday(), false);
      clean();
      restoreKey();
    });
  });

  C.test('opening: 声の ファイルが 鳴らせなくても 端末の 声で 読んで 終わる', function () {
    var spoke = [], orig = C.voice.speak;
    C.voice.speak = function (t) { spoke.push(t); return Promise.resolve(); };
    O()._setClips({ dir: 'voice/op/', ext: '.ogg', clips: { 'op1a-imouto': 'nai-file' } });
    return O()._defaultSay(O().LINES[0]).then(function () {
      C.assertEq(spoke.join('/'), O().LINES[0].text);
      return O()._defaultSay(O().LINES[1]);   // 対応表に ない 声も 端末の 声で
    }).then(function () {
      C.assertEq(spoke.length, 2);
    }).then(function () {
      C.voice.speak = orig; O()._setClips(null);
    }, function (e) { C.voice.speak = orig; O()._setClips(null); throw e; });
  });

  C.test('opening: もう一度 play すると はじめから', function () {
    var r = rig(true);
    O().play();
    return runAll(r).then(function () {
      O().play();
      var s = O()._state();
      C.assertEq(s.scene, 1);
      C.assertEq(s.lineIdx, 0);
      C.assertEq(s.phase, 'scene');
      clean();
    });
  });

  /* ---------- トップの 画面（index.html） ---------- */
  C.test('opening: index.html に 入れ物と ボタンが ある', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html');
      function txt(sel) { var e = doc.querySelector(sel); return e ? e.textContent.replace(/\s/g, '') : null; }
      C.assertEq(!!doc.querySelector('[data-opening]'), true);
      C.assertEq(txt('[data-op-start]'), 'タッチしてね');
      C.assertEq((txt('[data-op-skip]') || '').indexOf('とばす') >= 0, true);
      C.assertEq(txt('[data-op-off]'), 'きょうはもうみない');
      C.assertEq(!!doc.querySelector('[data-op-replay]'), true);
      C.assertEq(txt('[data-op-title]'), 'はてなのきっぷ');
      C.assertEq(!!doc.querySelector('script[src="opening.js"]'), true);
      C.assertEq(!!doc.querySelector('script[src="shared/opening-voice.js"]'), true);
      C.assertEq(doc.querySelectorAll('[data-opening] img').length, 4);
    });
  });

  C.test('opening: sw.js が 姉妹の 声の ファイルも 保存する', function () {
    if (!isHttp) return;
    return fetch('../sw.js', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(t.indexOf("importScripts('shared/opening-voice.js')") >= 0, true);
      C.assertEq(/PRECACHE\.concat\(openingVoiceUrls\(\)\)/.test(t), true);
      ['opening.js', 'shared/opening-voice.js', 'img/opening/scene1.jpg', 'img/opening/scene4.jpg'].forEach(function (f) {
        C.assertEq(t.indexOf("'" + f + "'") >= 0, true);
      });
    });
  });

  C.test('opening: 姉妹の 声（voice/op）も GitHub Pages に 公開される', function () {
    if (!isHttp) return;
    return fetch('../.github/workflows/pages.yml', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/cp -r [^\n]*voice\/op[^\n]* _site\/voice\//.test(t), true);
    });
  });

  /* ---------- 全体レビューの 指摘 ---------- */
  C.test('opening: 声の とちゅうで とばしても、あとから 音量を 戻さない（曲の フェードを じゃましない）', function () {
    var OrigAudio = window.Audio, origDuck = C.sfx.duck, ducks = [];
    function FakeAudio(url) { this.src = url; }
    FakeAudio.prototype.play = function () { return Promise.resolve(); };   // 鳴り終わらない 声
    FakeAudio.prototype.pause = function () {};
    window.Audio = FakeAudio;
    C.sfx.duck = function (on) { ducks.push(on); };
    O()._setDeps(null);
    O()._setClips({ dir: 'voice/op/', ext: '.ogg', clips: { 'op1a-imouto': 'x' } });
    function restore() { window.Audio = OrigAudio; C.sfx.duck = origDuck; O()._setClips(null); O()._reset(); }
    O().play();
    var p = O()._defaultSay(O().LINES[0]);
    O().skip();
    var after = ducks.length;
    return p.then(flush).then(function () {
      C.assertEq(ducks.slice(after).join(','), '');
      restore();
    }, function (e) { restore(); throw e; });
  });

  C.test('opening: 動きを へらす 設定でも、タイトルは 4まいめ（.op.title）だけ 見える', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/(^|[{};])\s*\.op-title span\s*\{\s*opacity:\s*1/m.test(t), false);
      C.assertEq(/\.op\.title \.op-title span\s*\{[^}]*opacity:\s*1/.test(t), true);
    });
  });

  C.test('opening: たての 画面でも 3まいめは テラスと 汽車の 側（object-position 50〜65%）', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      var m = /\.op-pic\.p3\s*\{\s*object-position:\s*(\d+)%/.exec(t);
      C.assertEq(!!m && +m[1] >= 50 && +m[1] <= 65, true);
    });
  });

  C.test('opening: たての 画面の 3まいめは 汽車から 姉妹へ ゆっくり 動く（kb3p）', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/@media \(max-aspect-ratio: 1\/1\)\s*\{[^@]*\.p3\.go\s*\{\s*animation-name:\s*kb3p/.test(t), true);
      var m = /@keyframes kb3p\s*\{\s*from\s*\{[^}]*object-position:\s*(\d+)%[^}]*\}\s*to\s*\{[^}]*object-position:\s*(\d+)%/.exec(t);
      C.assertEq(!!m && +m[1] >= 55 && +m[2] <= 25, true);   // 汽車（右）→ 姉妹（左、絵の 18〜33%）
    });
  });

  /* ---------- ゲームから 戻ったときは 出さない（2026-12-06 やまとさん決定：開いた 最初の 1回だけ） ---------- */
  C.test('opening: 1回 見たら、同じ タブで トップに 戻っても 自動では 出さない', function () {
    var savedSeen = sessionStorage.getItem(O().SEEN_KEY), savedOff = localStorage.getItem(O().KEY);
    function restore() {
      if (savedSeen == null) sessionStorage.removeItem(O().SEEN_KEY); else sessionStorage.setItem(O().SEEN_KEY, savedSeen);
      if (savedOff == null) localStorage.removeItem(O().KEY); else localStorage.setItem(O().KEY, savedOff);
      O()._setDeps(null); O()._reset();
    }
    try {
      sessionStorage.removeItem(O().SEEN_KEY); localStorage.removeItem(O().KEY);
      C.assertEq(O().shouldAutoShow(), true);          // 開いた 最初
      rig(true); O().play(); O().skip();
      C.assertEq(O().shouldAutoShow(), false);         // ゲームから 戻った とき
      sessionStorage.removeItem(O().SEEN_KEY);
      localStorage.setItem(O().KEY, O().todayStr(new Date()));
      C.assertEq(O().shouldAutoShow(), false);         // 「きょうは もう みない」も これまでどおり
    } finally { restore(); }
  });

  C.test('opening: index.html は shouldAutoShow で 出すか きめる', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/if \(O\.shouldAutoShow\(\)\) root\.classList\.add\('op-show'\)/.test(t), true);
    });
  });

  C.test('opening: 4まいめ（作り直し）は 姉妹が まん中なので、たてでも まん中（object-position 40〜55%）', function () {
    if (!isHttp) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      var m = /\.op-pic\.p4\s*\{\s*object-position:\s*(\d+)%/.exec(t);
      C.assertEq(!!m && +m[1] >= 40 && +m[1] <= 55, true);
    });
  });

  /* ---------- ホームの 呼びかけ（汽車が 止まったら 姉妹が よぶ） ---------- */
  C.test('opening: CALLS は 妹→姉の 2本（ちいく号に 妹、べんきょう号に 姉）', function () {
    C.assertEq(O().CALLS.map(function (l) { return l.id + ':' + l.who; }).join(','), 'tp1:imouto,tp2:ane');
    O().CALLS.forEach(function (l) { C.assertEq(/^[ぁ-ゖー、。！？ ]+$/.test(l.text), true, l.text); });
  });

  C.test('opening: call() は 妹、姉の 順に 1本ずつ 鳴らす', function () {
    var r = rig(false);
    var p = O().call();
    return flush().then(function () {
      C.assertEq(r.said.join(','), 'tp1');
      return r.done();
    }).then(function () {
      r.tick(O().LINE_GAP_MS);
      return flush();
    }).then(function () {
      C.assertEq(r.said.join(','), 'tp1,tp2');
      return r.done();
    }).then(function () { return p; }).then(function () { clean(); }, function (e) { clean(); throw e; });
  });

  C.test('opening: hush() の あとは 呼びかけの つづきを 鳴らさない', function () {
    var r = rig(false);
    O().call();
    return flush().then(function () {
      O().hush();
      return r.done();
    }).then(function () {
      r.tick(5000);
      return flush();
    }).then(function () {
      C.assertEq(r.said.join(','), 'tp1');
      clean();
    }, function (e) { clean(); throw e; });
  });
})();
