/* 文しょうだい（べんきょう）のテスト。設計書：docs/superpowers/specs/2026-12-03-benkyo-bunsho-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function M() { return C.bunsho; }
  function all() { var o = []; [1, 2, 3, 4, 5].forEach(function (l) { M().idsFor(l).forEach(function (id) { o.push(M().makeQuestion(id)); }); }); return o; }

  C.test('bunsho: 定数と、お話 9種類×5レベル、225問', function () {
    C.assertEq([M().AREA, M().MAX_LEVEL, M().ROUND_SIZE, M().STAR_EVERY], ['bunsho', 5, 10, 5]);
    C.assertEq(M().STORIES.length, 45);
    [1, 2, 3, 4, 5].forEach(function (l) { C.assertEq(M().idsFor(l).length, 45); });
    var seen = {};
    all().forEach(function (q) { var k = q.lines.join(''); if (seen[k]) throw new Error('同じ問題 ' + q.id + ' ' + seen[k]); seen[k] = q.id; });
  });
  C.test('bunsho: 数の決まり（レベルごと。途中の答えも 0より大きい）', function () {
    all().forEach(function (q) {
      var n = q.nums, ok = true;
      if (q.level === 1) ok = q.answer <= 18 && n.every(function (x) { return x <= 18; });
      if (q.level === 2) ok = n.every(function (x) { return x >= 10; }) && q.answer < 1000;
      if (q.level === 3 && q.ops === '×') ok = n.every(function (x) { return x >= 2 && x <= 9; }) && !(n[0] === 2 && n[1] === 2);
      if (q.level === 5) ok = n.length === 3 && q.ops.length === 2;
      if (q.level < 5) ok = ok && n.length === 2;
      var v = n[0];
      q.ops.split('').forEach(function (o, i) { v = o === '+' ? v + n[i + 1] : o === '-' ? v - n[i + 1] : v * n[i + 1]; if (v <= 0) ok = false; });
      if (!ok || v !== q.answer) throw new Error(q.id + ' ' + n + ' ' + q.ops + ' ' + q.answer);
      if (/[<>]|undefined/.test(q.lines.join('') + q.ask)) throw new Error('うめ残し ' + q.id);
    });
    C.assertEq([1, 2, 3, 4, 5].map(function (l) {
      var s = {}; M().STORIES.forEach(function (x) { if (x.lv === l) s[x.ops] = 1; }); return Object.keys(s).sort().join(' ');
    }), ['+ -', '+ -', '+ - ×', '+ -', '++ +- -+ -- ×+ ×-']);
  });
  C.test('bunsho: 式は3つで 正しい式が1つ、どれも 違う', function () {
    all().forEach(function (q) {
      var c = M().choicesOf(q, Math.random), s = c.map(function (x) { return x.text; });
      if (c.length !== 3 || c.filter(function (x) { return x.ok; }).length !== 1 || s[0] === s[1] || s[1] === s[2] || s[0] === s[2]) throw new Error(q.id + ' ' + s);
      c.forEach(function (x) { if (x.ok && x.text !== M().exprText(q)) throw new Error(q.id); });
    });
    C.assertEq(M().exprText({ nums: [34, 18], ops: '-' }), '34 − 18');
    C.assertEq(M().exprText({ nums: [4, 3, 5], ops: '×+' }), '4 × 3 ＋ 5');
  });
  C.test('bunsho: テープの図は どの問題でも作れて、答えは「?」、数は そのまま', function () {
    all().forEach(function (q) {
      var t = JSON.stringify(M().tapeOf(q, false)), r = JSON.stringify(M().tapeOf(q, true));
      if (t.indexOf('?') < 0 || r.indexOf('?') >= 0) throw new Error(q.id + t);
      if (/NaN|null|undefined/.test(t)) throw new Error(q.id + t);
      M().tapeOf(q, false).forEach(function (row) { row.segs.forEach(function (s) { if (!(s.len > 0)) throw new Error(q.id + ' 長さ ' + t); }); });
    });
  });
  C.test('bunsho: 判定（式も答えも 2回目で reveal、空は数えない）', function () {
    var q = M().makeQuestion('b1-1:0'), a = M().newAttempt();
    C.assertEq(M().submitExpr(a, false), 'retry'); C.assertEq(M().submitExpr(a, false), 'reveal');
    C.assertEq(M().submitExpr(M().newAttempt(), true), 'correct');
    var b = M().newAttempt();
    C.assertEq(M().submitAns(b, q, ''), 'empty');
    C.assertEq(M().submitAns(b, q, String(q.answer + 1)), 'retry'); C.assertEq(M().submitAns(b, q, '0'), 'reveal');
    C.assertEq(M().submitAns(M().newAttempt(), q, String(q.answer)), 'correct');
  });
  C.test('bunsho: 声の文（部品が空でない、「は」だけの部品がない）', function () {
    all().forEach(function (q) {
      (M().speakText(q) + '｜' + M().answerText(q)).split('｜').forEach(function (p) { if (!p || /^は($|[？、 ])/.test(p) || /undefined|NaN/.test(p)) throw new Error(q.id + ': ' + p); });
    });
    C.assertEq(/^こたえは｜[0-9]+/.test(M().answerText(M().makeQuestion('b1-1:0'))), true);
  });
  C.test('bunsho: 「ひき」の読みの変わり方', function () {
    C.assertEq(['23ひき', '16ひき', '71ひき', '38ひき', '50ひき', '24ひき'].map(M().hiki), ['23びき', '16ぴき', '71ぴき', '38ぴき', '50ぴき', '24ひき']);
  });
  C.test('bunsho: さし絵がある', function () {
    var s = {}; M().STORIES.forEach(function (x) { s[x.art] = 1; });
    C.assertEq(Object.keys(s).length, 24);
    if (!/^https?:$/.test(location.protocol)) return;
    return Promise.all(Object.keys(s).map(function (id) { return fetch('../app-benkyo/img/bunsho/' + id + '.jpg').then(function (r) { if (!r.ok) throw new Error(id); }); }));
  });
  C.test('bunsho: pickQuestion は 同じお話を続けない', function () {
    var last = null;
    for (var i = 0; i < 60; i++) { var p = M().pickQuestion({ level: 3, lastId: last }, Math.random); if (last && p.id.split(':')[0] === last.split(':')[0]) throw new Error(p.id); last = p.id; }
  });
  C.test('bunsho: progressFromLogs', function () {
    C.assertEq(M().progressFromLogs([]), { level: 1, recent: [], missCounts: {} });
    var up = []; for (var i = 0; i < 5; i++) up.push({ area: 'bunsho', itemId: 'b1-1:0', correct: true, level: 1 });
    C.assertEq(M().progressFromLogs(up).level, 2);
  });

  function S() { return C.benkyo.bunshoScreen; }
  function open(ctx) {
    C.storage._forceMemory(true);
    return C.storage.init().then(function () { return C.storage.resetAll(); }).then(function () {
      var pid = C.storage.addProfile('はなこ', 'benkyo');
      C.storage.setActive(pid);
      ctx = ctx || {}; ctx.profileId = pid;
      return S().show(ctx).then(function () { return pid; });
    });
  }
  function expr(ok) { S()._pick(S()._state().choices.filter(function (c) { return c.ok === ok; })[0].text); }
  function ans(n) { String(n).split('').forEach(function (d) { S()._press(d); }); S()._press('ok'); }
  function right() { S()._flush(); expr(true); ans(S()._state().answer); }
  function logs(pid) { return C.storage.getLogs(pid).then(function (l) { return l.filter(function (e) { return e.area === 'bunsho'; }).map(function (e) { return e.correct; }); }); }
  function nt(name, fn) {
    C.test('bunshoScreen: ' + name, function () {
      function fin() { C.storage._forceMemory(false); }
      return Promise.resolve().then(fn).then(fin, function (e) { fin(); throw e; });
    });
  }
  nt('式→答えの順。両方1回目で 記録 true', function () {
    return open().then(function (pid) {
      C.assertEq(S()._state().phase, 'expr');
      ans(5); C.assertEq(S()._state().phase, 'expr');   // 式の前は 数字は効かない
      expr(true); C.assertEq(S()._state().phase, 'ans');
      ans(S()._state().answer);
      C.assertEq(S()._state().phase, 'feedback');
      return logs(pid).then(function (l) { C.assertEq(l, [true]); });
    });
  });
  nt('式を2回まちがえると 正しい式を見せて 答えへ。記録は false が1件', function () {
    return open().then(function (pid) {
      expr(false); C.assertEq(S()._state().phase, 'expr');
      S()._pick(S()._state().choices.filter(function (c) { return !c.ok; })[1].text);
      C.assertEq([S()._state().phase, S()._state().solved], ['ans', 0]);
      ans(S()._state().answer);
      return logs(pid).then(function (l) { C.assertEq(l, [false]); });
    });
  });
  nt('答えを2回まちがえると 見せて 次へ', function () {
    return open().then(function () {
      expr(true); var a = S()._state().answer;
      ans(a + 1); C.assertEq(S()._state().phase, 'ans');
      ans(a + 1); C.assertEq([S()._state().phase, S()._state().revealed], ['feedback', true]);
    });
  });
  nt('レベルを えらべる・正答率で上がる・10問でごほうび', function () {
    return open({ level: 4 }).then(function () {
      C.assertEq(S()._state().level, 4);
      for (var i = 0; i < 5; i++) right();
      C.assertEq(S()._state().level, 5);
      for (i = 0; i < 5; i++) right();
      S()._flush();
      C.assertEq([S()._state().phase, S()._state().stars], ['reward', 2]);
      S()._again();
      C.assertEq([S()._state().phase, S()._state().solved], ['expr', 0]);
    });
  });
  nt('ヒントは 押すたびに 出る・しまう', function () {
    return open().then(function () {
      S()._hint(); C.assertEq(S()._state().hint, true);
      S()._hint(); C.assertEq(S()._state().hint, false);
    });
  });
  C.test('bunsho: 親画面の名前と、教科の一覧', function () {
    C.assertEq(C.benkyo.SUBJECTS.filter(function (s) { return s.id === 'bunsho' && s.enabled; }).length, 1);
    return fetch('../shared/parent.js').then(function (r) { return r.text(); }).then(function (t) { C.assertEq(/bunsho: 'ぶんしょうだい'/.test(t), true); });
  });
})();
