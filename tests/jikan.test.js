/* 時こくと時間（べんきょう）のテスト。設計書：docs/superpowers/specs/2026-12-03-benkyo-jikan-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function J() { return C.jikan; }
  function kinds(lv) { return J().kindsFor(lv).join(','); }

  C.test('jikan: 定数と、レベルごとの問題の種類', function () {
    C.assertEq([J().AREA, J().MAX_LEVEL, J().ROUND_SIZE, J().STAR_EVERY], ['jikan', 4, 10, 5]);
    C.assertEq(kinds(1), 'read,set');
    C.assertEq(kinds(2), 'read,set,after,before');
    C.assertEq(kinds(3), 'read,set,span,ampm');
    C.assertEq(kinds(4), 'read,set,after,before,span,hm,mh');
  });
  C.test('jikan: 読む・合わせるの きざみ（レベル1は5分、2は 読む1分・合わせる5分、3から1分）', function () {
    function ids(lv, k) { return J().idsFor(lv, k); }
    function only5(list) { return list.every(function (id) { return Number(id.split(':')[2]) % 5 === 0; }); }
    C.assertEq([only5(ids(1, 'read')), only5(ids(1, 'set'))], [true, true]);
    C.assertEq([only5(ids(2, 'read')), only5(ids(2, 'set'))], [false, true]);
    C.assertEq([only5(ids(3, 'read')), only5(ids(3, 'set'))], [false, false]);
    C.assertEq(ids(1, 'read').indexOf('read:7:0') >= 0, true);
    C.assertEq(ids(1, 'set').some(function (id) { return /:0$/.test(id); }), false);
    C.assertEq([J().setStep(1), J().setStep(2), J().setStep(3), J().setStep(4)], [5, 5, 1, 1]);
  });
  C.test('jikan: 後・前・何分間は、レベル2・3は「○時」の中、レベル4は かならず またぐ。答えは ちょうどに ならない', function () {
    [[2, 'after', false], [2, 'before', false], [3, 'span', false], [4, 'after', true], [4, 'before', true], [4, 'span', true]].forEach(function (c) {
      var list = J().idsFor(c[0], c[1]);
      if (!list.length) throw new Error(c.join());
      list.forEach(function (id) {
        var p = id.split(':'), m = Number(p[2]), n = Number(p[3]);
        var end = c[1] === 'before' ? m - n : m + n;
        if ((end < 0 || end >= 60) !== c[2]) throw new Error(id);
        if (c[1] !== 'span' && ((end % 60) + 60) % 60 === 0) throw new Error('ちょうど ' + id);
      });
    });
  });
  C.test('jikan: 答え（12時をまたぐ ものも）', function () {
    function a(id) { return J().makeQuestion(id, 4).answer; }
    C.assertEq(a('read:7:25'), [7, 25]);
    C.assertEq(J().makeQuestion('read:7:0', 1).boxes, ['時']); C.assertEq(a('read:7:0'), [7]);
    C.assertEq(a('after:7:40:30'), [8, 10]); C.assertEq(a('after:12:50:20'), [1, 10]); C.assertEq(a('after:11:50:20'), [12, 10]);
    C.assertEq(a('before:1:10:20'), [12, 50]); C.assertEq(a('before:12:10:20'), [11, 50]);
    C.assertEq(a('span:7:40:35'), [35]);
    C.assertEq(J().makeQuestion('span:12:40:35', 4).show.end, { h: 1, m: 15 });
    C.assertEq(a('hm:80'), [80]); C.assertEq(a('mh:80'), [1, 20]); C.assertEq(J().makeQuestion('mh:80').boxes, ['時間', '分']);
    C.assertEq(J().makeQuestion('ampm:neru').answer, ['午後']); C.assertEq(J().makeQuestion('ampm:asagohan').answer, ['午前']);
  });
  C.test('jikan: 針を回す（近い方へ動く、12をこえると 時も変わる、きざみに そろう）', function () {
    C.assertEq(J().turnTo(7 * 60, 92, 5), 7 * 60 + 15);
    C.assertEq(J().turnTo(7 * 60 + 55, 6, 5), 8 * 60);
    C.assertEq(J().turnTo(8 * 60, 330, 5), 7 * 60 + 55);
    C.assertEq(J().turnTo(7 * 60, 62, 1), 7 * 60 + 10);
    C.assertEq(J().turnTo(0, 354, 1), 719);
    C.assertEq(J().turnTo(715, 12, 1), 2);
    C.assertEq(J().timeOf(0), { h: 12, m: 0 }); C.assertEq(J().timeOf(445), { h: 7, m: 25 });
  });
  C.test('jikan: 針を合わせる始まりは ちょうどで、答えと同じにならない', function () {
    [0, 0.4, 0.99].forEach(function (r) {
      var s = J().startOf(J().makeQuestion('set:12:25', 1), function () { return r; });
      C.assertEq(s % 60, 0); C.assertEq(s >= 0 && s < 720, true);
    });
  });
  C.test('jikan: 判定（合わせるは 動かさないと数えない、2回目で reveal）', function () {
    var q = J().makeQuestion('set:7:25', 1), a = J().newAttempt();
    C.assertEq(J().submit(a, q, { total: 420, moved: false }).kind, 'empty');
    C.assertEq(J().submit(a, q, { total: 430, moved: true }).kind, 'retry');
    C.assertEq(J().submit(a, q, { total: 430, moved: true }).kind, 'reveal');
    C.assertEq(J().submit(J().newAttempt(), q, { total: 445, moved: true }).kind, 'correct');
    var r = J().makeQuestion('read:7:5', 1);
    C.assertEq(J().submit(J().newAttempt(), r, ['7', '']).kind, 'empty');
    C.assertEq(J().submit(J().newAttempt(), r, ['7', '05']).kind, 'correct');
    C.assertEq(J().submit(J().newAttempt(), J().makeQuestion('ampm:neru'), '午後').kind, 'correct');
  });
  C.test('jikan: 読みがな（分・時・時間）', function () {
    C.assertEq([1, 3, 4, 6, 8, 10, 15, 30, 59, 80, 100, 110].map(J().minYomi).join(' '),
      'いっぷん さんぷん よんぷん ろっぷん はっぷん じゅっぷん じゅうごふん さんじゅっぷん ごじゅうきゅうふん はちじゅっぷん ひゃっぷん ひゃくじゅっぷん');
    C.assertEq([4, 7, 9, 12].map(J().hourYomi).join(' '), 'よじ しちじ くじ じゅうにじ');
  });
  C.test('jikan: 声の文（「は」で始まる部品や、空の部品がない）', function () {
    C.assertEq(J().speakText(J().makeQuestion('set:7:25', 1)), 'しちじ｜にじゅうごふん｜に あわせよう。');
    C.assertEq(J().answerText(J().makeQuestion('read:7:0', 1)), 'こたえは｜しちじ｜だよ。｜つぎは できるよ！');
    [1, 2, 3, 4].forEach(function (lv) {
      J().kindsFor(lv).forEach(function (k) {
        J().idsFor(lv, k).forEach(function (id) {
          var q = J().makeQuestion(id, lv);
          (J().speakText(q) + '｜' + J().answerText(q)).split('｜').forEach(function (p) {
            if (!p || /^\s*は(?!っぷん|ち|なび)/.test(p) || /undefined|NaN/.test(p)) throw new Error(id + ': ' + p);
          });
          if (/undefined|NaN/.test(J().promptText(q))) throw new Error(id);
        });
      });
    });
  });
  C.test('jikan: 午前・午後の場面は12こ（6こずつ）、絵がある', function () {
    var S = J().SCENES;
    C.assertEq(S.length, 12);
    C.assertEq(S.filter(function (s) { return s.ap === '午前'; }).length, 6);
    if (!/^https?:$/.test(location.protocol)) return;
    return Promise.all(S.map(function (s) {
      return fetch('../app-benkyo/img/jikan/' + s.id + '.jpg').then(function (r) { if (!r.ok) throw new Error(s.id); });
    }));
  });
  C.test('jikan: pickQuestion は少ない種類から、同じ問題を続けない', function () {
    C.assertEq(J().pickQuestion({ level: 4, kindCounts: { read: 1, set: 1, after: 1, before: 1, span: 1, hm: 0, mh: 1 } }, Math.random).kind, 'hm');
    var last = null;
    for (var i = 0; i < 40; i++) { var p = J().pickQuestion({ level: 3, lastId: last }, Math.random); if (p.id === last) throw new Error(p.id); last = p.id; }
  });
  C.test('jikan: progressFromLogs', function () {
    C.assertEq(J().progressFromLogs([]), { level: 1, recent: [], missCounts: {} });
    var up = []; for (var i = 0; i < 5; i++) up.push({ area: 'jikan', itemId: 'read:7:5', correct: true, level: 1 });
    C.assertEq(J().progressFromLogs(up).level, 2);
    C.assertEq(J().progressFromLogs([{ area: 'jikan', itemId: 'read:7:5', correct: false, level: 3 }]).missCounts, { 'read:7:5': 1 });
  });

  /* ---------- 画面（#app が無いので、状態だけ） ---------- */
  function S() { return C.benkyo.jikanScreen; }
  function open(ctx) {
    C.storage._forceMemory(true);
    return C.storage.init().then(function () { return C.storage.resetAll(); }).then(function () {
      var pid = C.storage.addProfile('はなこ', 'benkyo');
      C.storage.setActive(pid);
      ctx = ctx || {}; ctx.profileId = pid;
      return S().show(ctx).then(function () { return pid; });
    });
  }
  function answer(ok) {
    S()._flush();
    var s = S()._state();
    if (s.kind === 'ampm') S()._pick(ok ? s.answer[0] : (s.answer[0] === '午前' ? '午後' : '午前'));
    else if (s.kind === 'set') { S()._turn(ok ? s.target : s.target + 10); S()._press('ok'); }
    else {
      s.answer.forEach(function (n, i) { S()._tap(i); String(ok ? n : n + 1).split('').forEach(function (d) { S()._press(d); }); });
      S()._press('ok');
    }
  }
  function nt(name, fn) {
    C.test('jikanScreen: ' + name, function () {
      function fin() { C.storage._forceMemory(false); }
      return Promise.resolve().then(fn).then(fin, function (e) { fin(); throw e; });
    });
  }
  nt('正解で記録 true が1件。2回まちがえると答えを見せて false', function () {
    return open().then(function (pid) {
      C.assertEq(S()._state().level, 1);
      answer(true);
      C.assertEq(S()._state().phase, 'feedback');
      S()._flush();
      answer(false);
      C.assertEq(S()._state().phase, 'question');
      answer(false);
      C.assertEq([S()._state().phase, S()._state().revealed], ['feedback', true]);
      return C.storage.getLogs(pid).then(function (l) {
        C.assertEq(l.filter(function (e) { return e.area === 'jikan'; }).map(function (e) { return e.correct; }), [true, false]);
      });
    });
  });
  nt('レベルを えらべる（わたした レベルで始まり、そのあと 正答率で 上がる）', function () {
    return open({ level: 3 }).then(function () {
      C.assertEq(S()._state().level, 3);
      for (var i = 0; i < 5; i++) answer(true);
      C.assertEq(S()._state().level, 4);
    });
  });
  nt('10問でごほうび（星2）、もう一回で0から', function () {
    return open({ level: 4 }).then(function () {
      for (var i = 0; i < 10; i++) answer(true);
      S()._flush();
      C.assertEq([S()._state().phase, S()._state().stars], ['reward', 2]);
      S()._again();
      C.assertEq([S()._state().phase, S()._state().solved], ['question', 0]);
    });
  });
  C.test('jikan: 親画面の名前と、教科の一覧', function () {
    C.assertEq(C.benkyo.SUBJECTS.filter(function (s) { return s.id === 'jikan' && s.enabled; }).length, 1);
    return fetch('../shared/parent.js').then(function (r) { return r.text(); }).then(function (t) { C.assertEq(/jikan: 'じこくと じかん'/.test(t), true); });
  });
})();
