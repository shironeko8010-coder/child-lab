/* ひっ算（べんきょう）のテスト。設計書：docs/superpowers/specs/2026-12-03-benkyo-hissan-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function H() { return C.hissan; }

  C.test('hissan: 定数', function () { C.assertEq([H().AREA, H().MAX_LEVEL, H().ROUND_SIZE, H().STAR_EVERY], ['hissan', 5, 10, 5]); });
  C.test('hissan: どのレベルの問題も 決まりどおり', function () {
    var zero = 0, plus5 = 0;
    for (var lv = 1; lv <= 5; lv++) {
      for (var i = 0; i < 400; i++) {
        var q = H().generate(lv, Math.random), a = q.a, b = q.b, oa = a % 10, ob = b % 10, ok = b >= 10 && b <= 99 && q.ans > 0;
        var up = q.op === '+' && oa + ob >= 10, down = q.op === '-' && oa < ob;
        if (lv <= 3) ok = ok && a >= 10 && a <= 99 && q.ans <= 99;
        if (lv === 1) ok = ok && !up && !down;
        if (lv === 2) ok = ok && q.op === '+' && up;
        if (lv === 3) ok = ok && q.op === '-' && down;
        if (lv === 4) ok = ok && (q.op === '+' ? a <= 99 && q.ans >= 100 : a >= 100 && a <= 199 && q.ans <= 99 && Math.floor(a / 10) % 10 > 0);
        if (lv === 5) {
          ok = ok && a >= 101 && a <= 299 && q.ans <= 398 && (up || down);
          if (q.op === '+') plus5++; else if (Math.floor(a / 10) % 10 === 0) zero++;
        }
        if (!ok) throw new Error('レベル' + lv + ' ' + q.id);
      }
    }
    C.assertEq(zero > 20 && plus5 > 50, true);
  });
  C.test('hissan: 式の id から もどせる', function () {
    C.assertEq(H().parseId('102-47').ans, 55); C.assertEq(H().parseId('38+47').ans, 85); C.assertEq(H().parseId('x'), null);
  });
  C.test('hissan: メモ（くり上がりの1、くり下げたあとの数。一のくらいから）', function () {
    function m(id) { return H().memoOf(H().parseId(id)); }
    C.assertEq(m('38+47'), ['', '1', '']);
    C.assertEq(m('67+58'), ['', '1', '1']);
    C.assertEq(m('72-38'), ['12', '6', '']);
    C.assertEq(m('134-68'), ['14', '12', '0']);
    C.assertEq(m('102-47'), ['12', '9', '0']);
    C.assertEq(m('68-25'), ['', '', '']);
    C.assertEq(m('234-51'), ['', '13', '1']);
  });
  C.test('hissan: 判定（左の空きは よい、すきまは 数えない、2回目で reveal）', function () {
    var q = H().parseId('72-38');
    C.assertEq(H().valueOf(['4', '3', '']), 34); C.assertEq(H().valueOf(['4', '', '3']), null); C.assertEq(H().valueOf(['', '3', '']), null); C.assertEq(H().valueOf(['', '', '']), null);
    var a = H().newAttempt();
    C.assertEq(H().submit(a, q, ['', '', '']), 'empty');
    C.assertEq(H().submit(a, q, ['5', '3', '']), 'retry'); C.assertEq(H().submit(a, q, ['5', '4', '']), 'reveal');
    C.assertEq(H().submit(H().newAttempt(), q, ['4', '3', '']), 'correct');
  });
  C.test('hissan: 答えのマスの数は、答えの けた数を もらさない', function () {
    C.assertEq([1, 2, 3, 4, 5].map(H().colsFor), [2, 2, 2, 3, 3]);
  });
  C.test('hissan: 声（計算と同じ部品）', function () {
    C.assertEq(H().speakText(H().parseId('38+47')), '38たす｜47は？');
    C.assertEq(H().answerText(H().parseId('102-47')), 'こたえは 55 だよ。 つぎは できるよ！');
  });
  C.test('hissan: pickItem は 同じ式を続けない、まちがえた式も出る', function () {
    var last = null, seen = 0;
    for (var i = 0; i < 200; i++) {
      var p = H().pickItem({ level: 2, lastId: last, misses: { '38+47': { level: 2, n: 1 }, '72-38': { level: 3, n: 1 } } }, Math.random);
      if (p.id === last || p.id === '72-38') throw new Error(p.id);
      if (p.id === '38+47') seen++;
      last = p.id;
    }
    C.assertEq(seen > 10, true);
  });
  C.test('hissan: progressFromLogs', function () {
    C.assertEq(H().progressFromLogs([]), { level: 1, recent: [], misses: {} });
    var up = []; for (var i = 0; i < 5; i++) up.push({ area: 'hissan', itemId: '23+45', correct: true, level: 1 });
    C.assertEq(H().progressFromLogs(up).level, 2);
    C.assertEq(H().progressFromLogs([{ area: 'hissan', itemId: '72-38', correct: false, level: 3 }]).misses, { '72-38': { level: 3, n: 1 } });
  });

  function S() { return C.benkyo.hissanScreen; }
  function open(ctx) {
    C.storage._forceMemory(true);
    return C.storage.init().then(function () { return C.storage.resetAll(); }).then(function () {
      var pid = C.storage.addProfile('はなこ', 'benkyo');
      C.storage.setActive(pid);
      ctx = ctx || {}; ctx.profileId = pid;
      return S().show(ctx).then(function () { return pid; });
    });
  }
  function type(n) { String(n).split('').reverse().forEach(function (d) { S()._press(d); }); }
  function answer(ok) { S()._flush(); var s = S()._state(); type(ok ? s.ans : (s.ans > 11 ? s.ans - 1 : s.ans + 1)); S()._press('ok'); }
  function nt(name, fn) {
    C.test('hissanScreen: ' + name, function () {
      function fin() { C.storage._forceMemory(false); }
      return Promise.resolve().then(fn).then(fin, function (e) { fin(); throw e; });
    });
  }
  nt('一のくらいから入り、左へ進む。けすで 1つもどる', function () {
    return open({ level: 4 }).then(function () {
      C.assertEq(S()._state().active, 'a0');
      S()._press('5'); C.assertEq([S()._state().active, S()._state().input[0]], ['a1', '5']);
      S()._press('6'); C.assertEq(S()._state().active, 'a2');
      S()._press('del'); C.assertEq([S()._state().active, S()._state().input[1]], ['a1', '']);
      S()._press('del'); C.assertEq([S()._state().active, S()._state().input[0]], ['a0', '']);
    });
  });
  nt('たし算のメモは 1けたで 答えのマスに もどる。書いても 書かなくても 正解', function () {
    return open({ level: 2 }).then(function () {
      S()._tap('m1'); S()._press('1');
      C.assertEq([S()._state().memo[1], S()._state().active], ['1', 'a0']);
      answer(true);
      C.assertEq([S()._state().phase, S()._state().message], ['feedback', '正かい！']);
    });
  });
  nt('ひき算のメモは 2けたまで', function () {
    return open({ level: 3 }).then(function () {
      S()._tap('m0'); S()._press('1'); S()._press('2');
      C.assertEq([S()._state().memo[0], S()._state().active], ['12', 'a0']);
    });
  });
  nt('1回目のまちがいは 答えだけ消える（メモは残る）。2回目は 答えとメモを見せて 記録 false', function () {
    return open({ level: 2 }).then(function (pid) {
      S()._tap('m1'); S()._press('1');
      answer(false);
      var s = S()._state();
      C.assertEq([s.phase, s.input.join(''), s.memo[1]], ['question', '', '1']);
      answer(false);
      s = S()._state();
      C.assertEq([s.phase, s.revealed, s.memo[1]], ['feedback', true, '1']);
      C.assertEq(Number(s.input.slice().reverse().join('')), s.ans);
      return C.storage.getLogs(pid).then(function (l) { C.assertEq(l.filter(function (e) { return e.area === 'hissan'; }).map(function (e) { return e.correct; }), [false]); });
    });
  });
  nt('レベルを えらべる・正答率で上がる・10問でごほうび', function () {
    return open({ level: 3 }).then(function () {
      for (var i = 0; i < 5; i++) answer(true);
      C.assertEq(S()._state().level, 4);
      for (i = 0; i < 5; i++) answer(true);
      S()._flush();
      C.assertEq([S()._state().phase, S()._state().stars], ['reward', 2]);
      S()._again();
      C.assertEq([S()._state().phase, S()._state().solved], ['question', 0]);
    });
  });
  C.test('hissan: 親画面の名前と、教科の一覧', function () {
    C.assertEq(C.benkyo.SUBJECTS.filter(function (s) { return s.id === 'hissan' && s.enabled; }).length, 1);
    return fetch('../shared/parent.js').then(function (r) { return r.text(); }).then(function (t) { C.assertEq(/hissan: 'ひっさん'/.test(t), true); });
  });
})();
