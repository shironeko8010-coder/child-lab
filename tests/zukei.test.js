/* ずけい（べんきょう）のテスト。設計書：docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function Z() { return C.zukei; }
  function q(id, lv) { return Z().makeQuestion(id, lv); }
  function allIds(lv) {
    var out = [];
    Z().kindsFor(lv).forEach(function (k) { out = out.concat(Z().idsFor(lv, k)); });
    return out;
  }
  function shapeOf(id) { return Z().SHAPES.filter(function (s) { return s.id === id; })[0]; }
  var TRI = '{三角形|さんかくけい}', QUAD = '{四角形|しかくけい}', NONE = 'どちらでもない';
  function catOf(s) {
    if (s.open !== undefined || s.curve !== undefined || s.cross || s.pts.length >= 5) return 'none';
    return s.pts.length === 3 ? 'tri' : 'quad';
  }

  C.test('zukei: 定数と、レベルごとの問題の種類', function () {
    C.assertEq([Z().AREA, Z().MAX_LEVEL, Z().ROUND_SIZE, Z().STAR_EVERY], ['zukei', 7, 10, 5]);
    C.assertEq([1, 2, 3, 4, 5, 6, 7].map(function (l) { return Z().kindsFor(l).join(','); }),
      ['line,sort,pick', 'part,count', 'kaku', 'name,pick', 'draw', 'box,hige,net', 'en,tri3']);
  });
  C.test('zukei: どのレベルも 30問以上 ちがう問題', function () {
    var DONE = [1, 2, 3, 4, 5, 6, 7];   // 作り終えた レベル（Task ごとに ふやす）
    DONE.forEach(function (lv) {
      var ids = allIds(lv), seen = {};
      if (ids.length < 30) throw new Error('レベル' + lv + ' が ' + ids.length + '問');
      ids.forEach(function (id) { if (seen[id]) throw new Error('重複 ' + id); seen[id] = 1; });
      ids.forEach(function (id) { if (q(id, lv).id !== id) throw new Error('id ' + id); });
    });
  });
  C.test('zukei: sort の答えは 形から決まる', function () {
    var n = { open: 0, curve: 0, cross: 0, many: 0 };
    Z().idsFor(1, 'sort').forEach(function (id) {
      var Q = q(id, 1), s = Q.show.shape, c = catOf(s);
      C.assertEq(Q.answer, [c === 'tri' ? TRI : c === 'quad' ? QUAD : NONE]);
      C.assertEq(Q.choices, [TRI, QUAD, NONE]);
      if (s.open !== undefined) n.open++;
      if (s.curve !== undefined) n.curve++;
      if (s.cross) n.cross++;
      if (s.open === undefined && s.curve === undefined && !s.cross && s.pts.length >= 5) n.many++;
    });
    if (n.open < 2 || n.curve < 2 || n.cross < 2 || n.many < 2) throw new Error(JSON.stringify(n));
  });
  C.test('zukei: pick は 正解が1つ以上、6つの形', function () {
    Z().idsFor(1, 'pick').forEach(function (id) {
      var Q = q(id, 1), want = id.split(':')[1];
      C.assertEq([Q.show.shapes.length, Q.targets], [6, 6]);
      if (Q.answer.length < 1) throw new Error('正解なし ' + id);
      Q.show.shapes.forEach(function (s, i) {
        if ((catOf(s) === want) !== (Q.answer.indexOf(i) >= 0)) throw new Error(id + ' の ' + i);
      });
    });
  });
  C.test('zukei: line は 直線が ちょうど1本', function () {
    Z().idsFor(1, 'line').forEach(function (id) {
      var Q = q(id, 1), st = [];
      Q.show.lines.forEach(function (l, i) { if (l.type === 'straight') st.push(i); });
      C.assertEq(Q.answer, st);
      C.assertEq(Q.targets, Q.show.lines.length);
    });
  });
  C.test('zukei: part と count', function () {
    Z().idsFor(2, 'part').forEach(function (id) {
      var Q = q(id, 2), p = id.split(':')[2];
      C.assertEq(Q.answer, [p.charAt(0) === 'v' ? 'ちょう{点|てん}' : 'へん']);
      C.assertEq(Q.choices, ['へん', 'ちょう{点|てん}']);
    });
    Z().idsFor(2, 'count').forEach(function (id) {
      var Q = q(id, 2), n = shapeOf(id.split(':')[1]).pts.length;
      C.assertEq(Q.answer, [n]);
      C.assertEq(Q.boxes, [id.split(':')[2] === 'hen' ? '本' : 'こ']);
      if (n !== 3 && n !== 4) throw new Error(id);
    });
  });
  C.test('zukei: 何も選ばない こたえは 数えない', function () {
    var P = q(Z().idsFor(1, 'pick')[0], 1), att = Z().newAttempt();
    C.assertEq(Z().submit(att, P, []), { kind: 'empty' });
    C.assertEq(att.tries, 0);
    var N = q(Z().idsFor(2, 'count')[0], 2);
    C.assertEq(Z().submit(att, N, ['']), { kind: 'empty' });
    C.assertEq(att.tries, 0);
  });
  C.test('zukei: まちがい1回目は retry、2回目は reveal、正解は correct', function () {
    var N = q(Z().idsFor(2, 'count')[0], 2), att = Z().newAttempt();
    C.assertEq(Z().submit(att, N, ['9']).kind, 'retry');
    C.assertEq(Z().submit(att, N, ['9']).kind, 'reveal');
    C.assertEq(Z().submit(Z().newAttempt(), N, [String(N.answer[0])]).kind, 'correct');
    var S = q(Z().idsFor(1, 'sort')[0], 1);
    C.assertEq(Z().submit(Z().newAttempt(), S, S.answer[0]).kind, 'correct');
    var L = q(Z().idsFor(1, 'line')[0], 1);
    C.assertEq(Z().submit(Z().newAttempt(), L, L.answer[0]).kind, 'correct');
  });
  C.test('zukei: 選ぶ順が ちがっても 正解', function () {
    Z().idsFor(1, 'pick').forEach(function (id) {
      var Q = q(id, 1);
      C.assertEq(Z().check(Q, Q.answer.slice().reverse()), true);
      if (Q.answer.length < 6) C.assertEq(Z().check(Q, Q.answer.concat([Q.answer.length === 6 ? 0 : [0, 1, 2, 3, 4, 5].filter(function (i) { return Q.answer.indexOf(i) < 0; })[0]])), false);
    });
  });
  C.test('zukei: pickQuestion は 種類を ならし、同じ問題を 続けない', function () {
    var counts = {}, last = null, seed = 7;
    function rng() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 21; i++) {
      var Q = Z().pickQuestion({ level: 1, missCounts: {}, lastId: last, kindCounts: counts }, rng);
      if (Q.id === last) throw new Error('続いた ' + Q.id);
      last = Q.id; counts[Q.kind] = (counts[Q.kind] || 0) + 1;
    }
    C.assertEq([counts.line, counts.sort, counts.pick], [7, 7, 7]);
  });
  function dot(pts, i) {
    var n = pts.length, a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    return (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]);
  }
  function rights(pts) { return pts.map(function (p, i) { return i; }).filter(function (i) { return dot(pts, i) === 0; }); }
  C.test('zukei: kaku の 直角は ちょうど90度、ほかは 10度以上 ちがう', function () {
    var near = {};
    Z().idsFor(3, 'kaku').forEach(function (id) {
      var Q = q(id, 3), pts = Q.show.shape.pts;
      C.assertEq(Q.answer, rights(pts));
      C.assertEq(Q.targets, pts.length);
      if (!Q.answer.length) throw new Error('直角なし ' + id);
      pts.forEach(function (p, i) {
        if (Q.answer.indexOf(i) >= 0) return;
        var d = Math.abs(Z().angleAt(pts, i) - 90);
        if (d < 10) throw new Error(id + ' の かど' + i + ' が ' + Z().angleAt(pts, i));
        if (d <= 15) near[id.split(':')[1]] = 1;
      });
      pts.forEach(function (p) { if (p[0] < 0 || p[0] > 10 || p[1] < 0 || p[1] > 10) throw new Error('はみ出し ' + id); });
    });
    if (Object.keys(near).length < 3) throw new Error('直角に近い かどの 形が ' + Object.keys(near).length);
  });
  C.test('zukei: classify', function () {
    C.assertEq(Z().classify([[0, 0], [3, 0], [3, 3], [0, 3]]), 'square');
    C.assertEq(Z().classify([[0, 0], [5, 0], [5, 3], [0, 3]]), 'rect');
    C.assertEq(Z().classify([[0, 0], [4, 0], [0, 3]]), 'rtri');
    C.assertEq(Z().classify([[0, 0], [4, 0], [1, 3]]), 'tri');
    C.assertEq(Z().classify([[1, 0], [5, 0], [4, 3], [0, 3]]), 'quad');
    C.assertEq(Z().classify([[0, 0], [2, 0], [3, 2], [1, 3], [0, 2]]), 'poly');
    C.assertEq(Math.round(Z().angleAt([[0, 0], [4, 0], [0, 4]], 0)), 90);
  });
  var NAME = { square: '{正方形|せいほうけい}', rect: '{長方形|ちょうほうけい}', rtri: '{直角三角形|ちょっかくさんかくけい}' };
  C.test('zukei: name の答えは classify と 同じ、直角の印は 直角の かどだけ', function () {
    var kinds = {};
    Z().idsFor(4, 'name').forEach(function (id) {
      var Q = q(id, 4), c = Z().classify(Q.show.shape.pts);
      C.assertEq(Q.answer, [NAME[c] || 'どれでもない']);
      C.assertEq(Q.choices, [NAME.rect, NAME.square, NAME.rtri, 'どれでもない']);
      C.assertEq(Q.show.marks, rights(Q.show.shape.pts));
      C.assertEq(Q.show.grid, true);
      kinds[c] = 1;
    });
    C.assertEq(Object.keys(kinds).sort(), ['quad', 'rect', 'rtri', 'square', 'tri']);
  });
  C.test('zukei: レベル4の pick は 正方形か 直角三角形だけ', function () {
    var ids = Z().idsFor(4, 'pick');
    if (!ids.length) throw new Error('なし');
    ids.forEach(function (id) {
      var Q = q(id, 4), want = id.split(':')[1] === 'sq' ? 'square' : 'rtri';
      if (!/^pick:(sq|rtri):/.test(id)) throw new Error(id);
      C.assertEq(Q.show.shapes.length, 6);
      if (!Q.answer.length) throw new Error('正解なし ' + id);
      Q.show.shapes.forEach(function (s, i) {
        if ((Z().classify(s.pts) === want) !== (Q.answer.indexOf(i) >= 0)) throw new Error(id + ' の ' + i);
      });
    });
  });
  C.test('zukei: レベル7へも 自動で 上がり下がり', function () {
    function logs(lv, ok) { var a = []; for (var i = 0; i < 5; i++) a.push({ area: 'zukei', itemId: 'x' + i, correct: ok, level: lv }); return a; }
    C.assertEq(Z().progressFromLogs(logs(6, true)).level, 7);
    C.assertEq(Z().progressFromLogs(logs(7, false)).level, 6);
    C.assertEq(Z().progressFromLogs(logs(7, true)).level, 7);
    C.assertEq(Z().progressFromLogs([]).level, 1);
  });

  /* ---------- レベル5 かく ---------- */
  function dots(list) { var inp = { pts: [], closed: false }; list.forEach(function (p) { inp = Z().addDot(inp, p[0], p[1]); }); return inp; }
  C.test('zukei: draw の id と 答え', function () {
    C.assertEq(q('draw:rect:3:5', 5).answer, [{ type: 'rect', a: 3, b: 5 }]);
    C.assertEq(q('draw:sq:4', 5).answer, [{ type: 'sq', a: 4, b: 4 }]);
    C.assertEq(q('draw:rtri:3:4', 5).answer, [{ type: 'rtri', a: 3, b: 4 }]);
    var Q = q('draw:rect:3:5', 5);
    C.assertEq([Q.show.cols, Q.show.rows], [9, 7]);
    Z().idsFor(5, 'draw').forEach(function (id) {
      var a = q(id, 5).answer[0];
      if (a.a < 2 || a.b > 6 || a.a > a.b) throw new Error(id);
      if (a.type === 'rect' && a.a === a.b) throw new Error(id);
    });
  });
  C.test('zukei: draw 向きと 始めの点に よらない', function () {
    var A = q('draw:rect:3:5', 5).answer[0];
    var r = [[1, 1], [6, 1], [6, 4], [1, 4]];
    C.assertEq(Z().judgeDraw(r, A), true);
    C.assertEq(Z().judgeDraw(r.slice().reverse(), A), true);
    C.assertEq(Z().judgeDraw(r.slice(2).concat(r.slice(0, 2)), A), true);
    C.assertEq(Z().judgeDraw([[1, 1], [4, 1], [4, 6], [1, 6]], A), true);
    var T = q('draw:rtri:3:4', 5).answer[0];
    C.assertEq(Z().judgeDraw([[5, 1], [1, 4], [1, 1]], T), true);
    C.assertEq(Z().judgeDraw([[1, 1], [1, 5], [4, 1]], T), true);
  });
  C.test('zukei: draw 途中の点・同じ点・早すぎる とじ', function () {
    C.assertEq(dots([[1, 1], [1, 1]]).pts.length, 1);
    var two = dots([[1, 1], [3, 1], [1, 1]]);
    C.assertEq([two.pts.length, two.closed], [2, false]);
    var r = dots([[1, 1], [3, 1], [6, 1], [6, 4], [1, 4], [1, 1]]);
    C.assertEq(r.closed, true);
    C.assertEq(Z().judgeDraw(r.pts, q('draw:rect:3:5', 5).answer[0]), true);
    C.assertEq(Z().addDot(r, 2, 2), r);
    var used = dots([[1, 1], [3, 1], [3, 3], [3, 1]]);
    C.assertEq(used.pts.length, 3);
    var Q = q('draw:rect:3:5', 5);
    C.assertEq(Z().submit(Z().newAttempt(), Q, dots([[1, 1], [6, 1], [6, 4]])).kind, 'empty');
    C.assertEq(Z().submit(Z().newAttempt(), Q, r).kind, 'correct');
  });
  C.test('zukei: draw まちがいの形', function () {
    var A = q('draw:rect:3:5', 5).answer[0];
    C.assertEq(Z().judgeDraw([[1, 1], [5, 1], [5, 4], [1, 4]], A), false);
    C.assertEq(Z().judgeDraw([[1, 1], [6, 1], [7, 4], [2, 4]], A), false);
    C.assertEq(Z().judgeDraw([[1, 1], [4, 1], [4, 4], [1, 4]], q('draw:sq:3', 5).answer[0]), true);
    C.assertEq(Z().judgeDraw([[1, 1], [4, 1], [4, 4], [1, 4]], A), false);
    C.assertEq(Z().judgeDraw([[1, 1], [5, 1], [1, 4]], q('draw:rtri:3:4', 5).answer[0]), true);
    C.assertEq(Z().judgeDraw([[1, 1], [4, 1], [1, 4]], q('draw:rtri:3:4', 5).answer[0]), false);
    C.assertEq(Z().judgeDraw([[1, 1], [6, 1], [6, 4], [3, 4], [3, 3], [1, 3]], A), false);
    C.assertEq(Z().judgeDraw([[1, 1], [6, 1], [6, 4], [1, 4], [1, 3]], A), true);
  });

  /* ---------- レベル6・7 ---------- */
  function boxOf(id) { return Z().BOXES.filter(function (b) { return b.id === id; })[0]; }
  function faces(b) { return [[b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h], [b.d, b.h], [b.d, b.h]].map(function (f) { return f.slice().sort(function (x, y) { return x - y; }).join('x'); }); }
  C.test('zukei: はこの 数', function () {
    var kinds = {};
    Z().BOXES.forEach(function (b) {
      var f = faces(b), n = {};
      f.forEach(function (k) { n[k] = (n[k] || 0) + 1; });
      kinds[Object.keys(n).length] = 1;
    });
    C.assertEq(Object.keys(kinds).sort(), ['1', '2', '3']);
    if (Z().BOXES.length < 5) throw new Error('はこが少ない');
    Z().idsFor(6, 'box').forEach(function (id) {
      var p = id.split(':'), Q = q(id, 6), b = boxOf(p[1]);
      var want = p[2] === 'men' ? 6 : p[2] === 'hen' ? 12 : p[2] === 'chouten' ? 8 : faces(b).filter(function (k) { return k === p[3]; }).length;
      C.assertEq(Q.answer, [want]);
      C.assertEq(Q.boxes, [p[2] === 'hen' ? '本' : p[2] === 'chouten' ? 'こ' : 'つ']);
      if (p[2] === 'same' && want < 2) throw new Error(id);
    });
  });
  C.test('zukei: ひごの 本数', function () {
    Z().idsFor(6, 'hige').forEach(function (id) {
      var p = id.split(':'), Q = q(id, 6), b = boxOf(p[1]);
      if (p[2] === 'tama') { C.assertEq([Q.answer, Q.boxes], [[8], ['こ']]); return; }
      var L = Number(p[2]), n = [b.w, b.d, b.h].filter(function (x) { return x === L; }).length * 4;
      C.assertEq([Q.answer, Q.boxes], [[n], ['本']]);
      if (!n) throw new Error(id);
    });
  });
  C.test('zukei: ひらいた図の 選び肢は 1つだけ 正しい', function () {
    var ids = Z().idsFor(6, 'net');
    if (ids.length < 5) throw new Error('少ない');
    ids.forEach(function (id) {
      var Q = q(id, 6), key = function (bid) { var b = boxOf(bid); return [b.w, b.d, b.h].sort(function (x, y) { return x - y; }).join(','); };
      var keys = Q.show.boxes.map(key), seen = {};
      C.assertEq(Q.show.boxes.length, 3);
      keys.forEach(function (k) { if (seen[k]) throw new Error('同じ大きさ ' + id); seen[k] = 1; });
      C.assertEq(keys[Q.answer[0]], key(Q.show.net));
      C.assertEq(Q.show.net, id.split(':')[1]);
    });
  });
  C.test('zukei: 円', function () {
    C.assertEq([q('en:r:3', 7).answer, q('en:r:3', 7).boxes], [[6], ['cm']]);
    C.assertEq(q('en:d:8', 7).answer, [4]);
    C.assertEq([q('en:part:r', 7).answer, q('en:part:r', 7).choices], [['{半|はん}けい'], ['{半|はん}けい', '{直|ちょっ}けい']]);
    C.assertEq(q('en:part:d', 7).answer, ['{直|ちょっ}けい']);
    var K = q('en:kyuu', 7);
    C.assertEq(K.answer, ['{球|きゅう}']);
    C.assertEq(K.choices.length, 2);
    Z().idsFor(7, 'en').forEach(function (id) { if (q(id, 7).answer[0] === undefined) throw new Error(id); });
  });
  C.test('zukei: tri3 は 三角形が できて、答えは 1つ', function () {
    var EQ = '{正三角形|せいさんかくけい}', ISO = '{二等辺三角形|にとうへんさんかくけい}', n = {};
    Z().idsFor(7, 'tri3').forEach(function (id) {
      var Q = q(id, 7), s = Q.show.sides.slice().sort(function (x, y) { return x - y; });
      if (s[0] + s[1] <= s[2]) throw new Error('三角形に ならない ' + id);
      var want = s[0] === s[2] ? EQ : (s[0] === s[1] || s[1] === s[2]) ? ISO : 'どちらでもない';
      C.assertEq(Q.answer, [want]);
      C.assertEq(Q.choices, [ISO, EQ, 'どちらでもない']);
      n[want] = (n[want] || 0) + 1;
    });
    [EQ, ISO, 'どちらでもない'].forEach(function (k) { if ((n[k] || 0) < 3) throw new Error(k + ' が ' + (n[k] || 0)); });
  });

  /* ---------- 文と声 ---------- */
  function yomi(t) { return String(t).replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '$2'); }
  function plain(t) { return String(t).replace(/\{([^|{}]+)\|([^|{}]+)\}/g, ''); }
  function everyQ(fn) { [1, 2, 3, 4, 5, 6, 7].forEach(function (lv) { allIds(lv).forEach(function (id) { fn(q(id, lv), lv); }); }); }
  C.test('zukei: 全部の問題に 文と声が ある', function () {
    everyQ(function (Q) {
      ['promptText', 'speakText', 'answerText', 'answerShown'].forEach(function (f) { if (!Z()[f](Q)) throw new Error(f + ' が 空 ' + Q.id); });
      [Z().speakText(Q), Z().answerText(Q)].forEach(function (t) {
        if (/[一-龯]/.test(t)) throw new Error('漢字 ' + Q.id + ' ' + t);
        t.split(/[｜。！？]/).forEach(function (p) { if (/^\s*は(\s|$)/.test(p)) throw new Error('「は」で始まる ' + Q.id + ' ' + t); });
      });
    });
  });
  C.test('zukei: 正方形の 理由は 長方形と 言わない', function () {
    var n = 0;
    Z().idsFor(4, 'name').forEach(function (id) {
      var Q = q(id, 4);
      if (Q.answer[0] !== '{正方形|せいほうけい}') return;
      n++;
      var h = Z().hintText(Q);
      if (!h || h.indexOf('長方形') >= 0 || yomi(h).indexOf('ちょうほうけい') >= 0) throw new Error(h);
    });
    if (!n) throw new Error('正方形の問題なし');
  });
  C.test('zukei: 画面の文の 3年生以上の漢字には ふりがな', function () {
    everyQ(function (Q) {
      var t = [Z().promptText(Q), Z().answerShown(Q), Z().hintText(Q)].concat(Q.choices || []).map(plain).join(' ');
      if (/[辺頂面径球等倍重]/.test(t)) throw new Error(Q.id + ' ' + t);
    });
  });
  C.test('zukei: 数の 読み', function () {
    C.assertEq(Z().answerText(q('count:t01:hen', 2)), 'こたえは｜さんぼん｜だよ。｜つぎは できるよ！');
    C.assertEq(Z().answerText(q('box:b2:hen', 6)), 'こたえは｜じゅうにほん｜だよ。｜つぎは できるよ！');
    C.assertEq(Z().answerText(q('box:b2:chouten', 6)), 'こたえは｜はっこ｜だよ。｜つぎは できるよ！');
    C.assertEq(Z().answerText(q('box:b2:men', 6)), 'こたえは｜むっつ｜だよ。｜つぎは できるよ！');
    C.assertEq(Z().answerText(q('en:r:3', 7)), 'こたえは｜ろくせんちめーとる｜だよ。｜つぎは できるよ！');
    C.assertEq(Z().answerShown(q('box:b2:hen', 6)), '12本');
    C.assertEq(Z().answerShown(q('kaku:k01:0', 3)), '{三角|さんかく}じょうぎを {当|あ}てた かど');
    C.assertEq(Z().promptText(q('draw:rect:3:5', 5)), 'たて3cm、よこ5cmの {長方形|ちょうほうけい}を かこう');
  });

  /* ---------- 形の絵 ---------- */
  function A() { return C.zukeiArt; }
  function count(s, re) { return (s.match(re) || []).length; }
  var V0 = { selected: [], input: null, revealed: false };
  C.test('zukeiArt: タッチする物の 数', function () {
    var P = q(Z().idsFor(1, 'pick')[0], 1);
    C.assertEq(count(A().svg(P, V0), /data-i="/g), 6);
    var K = q('kaku:k07:0', 3);
    C.assertEq(count(A().svg(K, V0), /data-i="/g), 5);
    var L = q('line:4', 1);
    C.assertEq(count(A().svg(L, V0), /data-i="/g), 4);
    var N = q('net:b2', 6);
    C.assertEq(count(A().svg(N, V0), /data-i="/g), 3);
    var D = q('draw:rect:3:5', 5);
    C.assertEq(count(A().svg(D, V0), /data-dot="/g), 63);
    C.assertEq(count(A().svg(q('sort:t01', 1), V0), /data-i="/g), 0);
  });
  C.test('zukeiArt: 選んだ物と 答えの 印', function () {
    var K = q('kaku:k03:0', 3);
    C.assertEq(count(A().svg(K, { selected: [1], input: null, revealed: false }), /zkei-sel/g), 1);
    C.assertEq(count(A().svg(K, { selected: [], input: null, revealed: true }), /class="zkei-ruler"/g), K.answer.length);
    var D = q('draw:rect:3:5', 5);
    C.assertEq(count(A().svg(D, { selected: [], input: null, revealed: true }), /class="zkei-model"/g), 1);
    var P = q(Z().idsFor(1, 'pick')[0], 1);
    C.assertEq(count(A().svg(P, { selected: [], input: null, revealed: true }), /zkei-ok/g), P.answer.length);
    var Nm = q('name:g01:0', 4);
    C.assertEq(count(A().svg(Nm, V0), /class="zkei-mark"/g), 4);
  });
  C.test('zukeiArt: どの問題も 絵が かける', function () {
    everyQ(function (Q) {
      var s = A().svg(Q, V0), r = A().svg(Q, { selected: [], input: null, revealed: true });
      if (!/^<svg/.test(s) || /NaN|undefined/.test(s + r)) throw new Error(Q.id);
    });
  });
  C.test('zukeiArt: 答えの れいは 正解の 形', function () {
    Z().idsFor(5, 'draw').forEach(function (id) {
      var Q = q(id, 5), pts = A().modelPts(Q.answer[0]);
      C.assertEq(Z().judgeDraw(pts, Q.answer[0]), true);
      pts.forEach(function (p) { if (p[0] < 0 || p[0] > 8 || p[1] < 0 || p[1] > 6) throw new Error('はみ出し ' + id); });
    });
  });

  /* ---------- 画面 ---------- */
  function S() { return C.benkyo.zukeiScreen; }
  function open(ctx) {
    C.storage._forceMemory(true);
    return C.storage.init().then(function () { return C.storage.resetAll(); }).then(function () {
      var pid = C.storage.addProfile('はなこ', 'benkyo');
      C.storage.setActive(pid);
      ctx = ctx || {}; ctx.profileId = pid;
      return S().show(ctx).then(function () { return pid; });
    });
  }
  function wrongOf(Q) {
    if (Q.kind === 'draw') return null;
    if (Q.choices) { var tr = S()._state().tried; return Q.choices.filter(function (c) { return c !== Q.answer[0] && tr.indexOf(c) < 0; })[0]; }
    if (Q.kind === 'line' || Q.kind === 'net') return (Q.answer[0] + 1) % Q.targets;
    if (Q.kind === 'pick' || Q.kind === 'kaku') return null;
    return Q.answer[0] + 1;
  }
  function answer(ok) {
    S()._flush();
    var Q = S()._state().q;
    if (Q.kind === 'draw') {
      var pts = ok ? A().modelPts(Q.answer[0]) : [[0, 0], [1, 0], [1, 1], [0, 1]];
      pts.forEach(function (p) { S()._dot(p[0], p[1]); });
      S()._dot(pts[0][0], pts[0][1]);
      S()._ok();
    } else if (Q.choices) S()._pick(ok ? Q.answer[0] : wrongOf(Q));
    else if (Q.kind === 'line' || Q.kind === 'net') S()._tap(ok ? Q.answer[0] : wrongOf(Q));
    else if (Q.kind === 'pick' || Q.kind === 'kaku') {
      var pick = ok ? Q.answer : [0, 1, 2, 3, 4, 5].slice(0, Q.targets).filter(function (i) { return Q.answer.indexOf(i) < 0; });
      if (!pick.length) pick = Q.answer.concat([Q.answer[0] === 0 ? 1 : 0]).filter(function (v, i, a) { return a.indexOf(v) === i; });
      pick.forEach(function (i) { S()._tap(i); });
      S()._ok();
    } else {
      String(ok ? Q.answer[0] : Q.answer[0] + 1).split('').forEach(function (d) { S()._press(d); });
      S()._press('ok');
    }
  }
  function nt(name, fn) {
    C.test('zukeiScreen: ' + name, function () {
      function fin() { C.storage._forceMemory(false); }
      return Promise.resolve().then(fn).then(fin, function (e) { fin(); throw e; });
    });
  }
  function logsOf(pid) { return C.storage.getLogs(pid).then(function (l) { return (l || []).filter(function (e) { return e.area === 'zukei'; }); }); }
  nt('10問で ごほうび、5問ごとに 星（どのレベルでも）', function () {
    var chain = Promise.resolve();
    [1, 2, 3, 4, 5, 6, 7].forEach(function (lv) {
      chain = chain.then(function () { return open({ level: lv, rng: function () { return 0.3; } }); }).then(function () {
        for (var i = 0; i < 10; i++) answer(true);
        S()._flush();
        var s = S()._state();
        C.assertEq([lv, s.phase, s.solved, s.stars], [lv, 'reward', 10, 2]);
      });
    });
    return chain;
  });
  nt('記録は 1問1件、1回目で正解なら true', function () {
    return open({ level: 2 }).then(function (pid) {
      var id1 = S()._state().q.id;
      answer(true);
      S()._flush();
      var id2 = S()._state().q.id;
      answer(false);
      C.assertEq(S()._state().phase, 'question');
      answer(true);
      return logsOf(pid).then(function (l) {
        C.assertEq(l.map(function (e) { return [e.itemId, e.correct, e.level]; }), [[id1, true, 2], [id2, false, 2]]);
      });
    });
  });
  nt('正解のあとの連打は 記録1回', function () {
    return open({ level: 1 }).then(function (pid) {
      var Q = S()._state().q;
      answer(true);
      S()._ok(); S()._pick(Q.choices ? Q.choices[0] : 'x'); S()._tap(0); S()._press('ok');
      C.assertEq(S()._state().solved, 1);
      return logsOf(pid).then(function (l) { C.assertEq(l.length, 1); });
    });
  });
  nt('draw の やりなおし', function () {
    return open({ level: 5 }).then(function () {
      S()._dot(1, 1); S()._dot(3, 1); S()._dot(3, 3);
      C.assertEq(S()._state().input.pts.length, 3);
      S()._undo();
      C.assertEq([S()._state().input.pts.length, S()._state().input.closed], [0, false]);
    });
  });
  nt('まちがい2回で 答えを見せる', function () {
    return open({ level: 4 }).then(function (pid) {
      var Q = S()._state().q;
      answer(false); answer(false);
      var s = S()._state();
      C.assertEq([s.revealed, s.phase], [true, 'feedback']);
      if (s.message.indexOf(Z().answerShown(Q)) < 0) throw new Error(s.message);
      return logsOf(pid).then(function (l) { C.assertEq([l.length, l[0].correct], [1, false]); });
    });
  });
  nt('何も選ばずに こたえる は 何も起きない', function () {
    return open({ level: 3 }).then(function () {
      S()._ok();
      var s = S()._state();
      C.assertEq([s.phase, s.message], ['question', '']);
    });
  });

  /* ---------- 全体レビューの 指摘 ---------- */
  function litLines(svg) {
    var out = [], re = /<line class="[^"]*zkei-lit[^"]*" x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/g, m;
    while ((m = re.exec(svg))) out.push(m.slice(1).map(Number));
    return out;
  }
  function onLine(L, x, y) { return Math.abs((L[2] - L[0]) * (y - L[1]) - (L[3] - L[1]) * (x - L[0])) < 0.01; }
  C.test('zukeiArt: 円の 答えは 中心を 通る 直けい / 中心からの 半けい', function () {
    var d = litLines(A().svg(q('en:r:4', 7), { selected: [], input: null, revealed: true }));
    C.assertEq(d.length, 1);
    if (!onLine(d[0], 0, 0)) throw new Error('直けいが 中心を 通らない ' + d[0]);
    C.assertEq(Math.round(Math.hypot(d[0][2] - d[0][0], d[0][3] - d[0][1]) * 10) / 10, 10);
    var r = litLines(A().svg(q('en:d:4', 7), { selected: [], input: null, revealed: true }));
    C.assertEq(r.length, 1);
    C.assertEq([r[0][0], r[0][1]], [0, 0]);
    C.assertEq(Math.round(Math.hypot(r[0][2], r[0][3]) * 10) / 10, 5);
  });
  C.test('zukei: ずかん（zk-）と クラス名が ぶつからない', function () {
    everyQ(function (Q) {
      [false, true].forEach(function (rv) {
        var svg = A().svg(Q, { selected: [], input: null, revealed: rv });
        if (/(class|id)="([^"]* )?zk-/.test(svg)) throw new Error('zk- が のこっている ' + Q.id);
      });
    });
  });
  nt('line / net で 同じ まちがいを 2回 押しても 1回分', function () {
    return open({ level: 1 }).then(function () {
      S()._force('line:1', 1);
      var Q = S()._state().q, w = (Q.answer[0] + 1) % Q.targets;
      S()._tap(w); S()._tap(w);
      var s = S()._state();
      C.assertEq([s.revealed, s.phase], [false, 'question']);
    });
  });
  nt('正方形を 長方形と 答えたら 1回目で わけを 言う', function () {
    return open({ level: 4 }).then(function () {
      var id = Z().idsFor(4, 'name').filter(function (i) { return q(i, 4).answer[0] === Z().NAMES.square; })[0];
      S()._force(id, 4);
      S()._pick(Z().NAMES.rect);
      var s = S()._state();
      C.assertEq(s.revealed, false);
      if (s.message.indexOf(Z().hintText(q(id, 4))) < 0) throw new Error(s.message);
    });
  });
})();
