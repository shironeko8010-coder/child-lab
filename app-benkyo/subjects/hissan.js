/* 「ひっ算」の出題・判定（画面には触らない）。Chiid.hissan
   レベル：1 くり上がり・くり下がりなし／2 くり上がり／3 くり下がり／4 100をこえる／5 3けた・0からのくり下がり。
   式の id は '38+47'・'72-38'。けたの並びは 一のくらいが 0番。記録は area='hissan'。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-hissan-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var AREA = 'hissan', MAX_LEVEL = 5, ROUND_SIZE = 10, STAR_EVERY = 5, MISS_RATE = 1 / 3;
  var TEXT = { choose: 'どれに する？' };
  var LEVEL_SUB = { 1: 'くり上がりなし', 2: 'くり上がり', 3: 'くり下がり', 4: '100を こえる', 5: '3けた' };

  function lvOf(l) { return Math.max(1, Math.min(MAX_LEVEL, Number(l) || 1)); }
  function colsFor(level) { return lvOf(level) <= 3 ? 2 : 3; }
  function make(a, op, b) { return { id: a + op + b, a: a, b: b, op: op, ans: op === '+' ? a + b : a - b }; }
  function parseId(id) {
    var m = /^([0-9]{2,3})([+-])([0-9]{2})$/.exec(String(id == null ? '' : id));
    return m ? make(Number(m[1]), m[2], Number(m[3])) : null;
  }
  function ri(rng, lo, hi) { return Math.min(hi, lo + Math.floor(rng() * (hi - lo + 1))); }

  function generate(level, rng) {
    rng = rng || Math.random;
    var t, o, u, p, a, b;
    switch (lvOf(level)) {
      case 1:
        if (rng() < 0.5) {
          t = ri(rng, 1, 8); u = ri(rng, 1, 9 - t); o = ri(rng, 0, 9); p = ri(rng, 0, 9 - o);
          return make(t * 10 + o, '+', u * 10 + p);
        }
        t = ri(rng, 2, 9); u = ri(rng, 1, t - 1); o = ri(rng, 0, 9); p = ri(rng, 0, o);
        return make(t * 10 + o, '-', u * 10 + p);
      case 2:
        t = ri(rng, 1, 7); u = ri(rng, 1, 8 - t); o = ri(rng, 1, 9); p = ri(rng, 10 - o, 9);
        return make(t * 10 + o, '+', u * 10 + p);
      case 3:
        t = ri(rng, 2, 9); u = ri(rng, 1, t - 1); o = ri(rng, 0, 8); p = ri(rng, o + 1, 9);
        return make(t * 10 + o, '-', u * 10 + p);
      case 4:
        if (rng() < 0.5) {
          a = ri(rng, 12, 99); b = ri(rng, Math.max(10, 100 - a), 99);
          return make(a, '+', b);
        }
        t = ri(rng, 1, 8); a = 100 + t * 10 + ri(rng, 0, 9);   // 十のくらいが 0 の数は レベル5
        return make(a, '-', ri(rng, Math.max(10, a - 99), 99));
      default:
        if (rng() < 0.5) {
          o = ri(rng, 1, 9); a = ri(rng, 10, 29) * 10 + o;
          return make(a, '+', ri(rng, 1, 9) * 10 + ri(rng, 10 - o, 9));
        }
        o = ri(rng, 1, 8); t = rng() < 0.5 ? 0 : ri(rng, 1, 9);
        a = ri(rng, 1, 2) * 100 + t * 10 + o;
        return make(a, '-', ri(rng, 1, 9) * 10 + ri(rng, o + 1, 9));
    }
  }
  // misses：まちがえた式 { id: { level, n } }。同じレベルのものを ときどき出しなおす
  function pickItem(opts, rng) {
    opts = opts || {};
    rng = rng || Math.random;
    var ms = opts.misses || {}, counts = {}, lv = lvOf(opts.level);
    var ids = Object.keys(ms).filter(function (id) { return ms[id].level === lv && id !== opts.lastId && parseId(id); });
    ids.forEach(function (id) { counts[id] = ms[id].n; });
    if (ids.length && rng() < MISS_RATE) return parseId(C.adaptive.pickWeighted(ids, counts, rng));
    var q, i = 0;
    do { q = generate(lv, rng); } while (q.id === opts.lastId && ++i < 20);
    return q;
  }

  function digit(n, i) { return Math.floor(n / Math.pow(10, i)) % 10; }
  // 一のくらいから3けた分のメモ。たし算は くり上がりの 1、ひき算は くり下げたあとの数（変わらない けたは 空）
  function memoOf(q) {
    var out = ['', '', ''], c = 0, i, v;
    if (q.op === '+') {
      for (i = 0; i < 2; i++) { c = digit(q.a, i) + digit(q.b, i) + c >= 10 ? 1 : 0; if (c) out[i + 1] = '1'; }
      return out;
    }
    for (i = 0; i < 3; i++) {
      v = digit(q.a, i) - c;
      var need = v < digit(q.b, i);
      if (need) v += 10;
      if (need || c) out[i] = String(v);
      c = need ? 1 : 0;
    }
    return out;
  }

  /* ---------- 判定 ---------- */
  // 一のくらいから すきまなく 入っていれば 数、そうでなければ null
  function valueOf(cells) {
    var s = '', i = 0;
    while (i < cells.length && cells[i] !== '') { s = cells[i] + s; i++; }
    if (!s) return null;
    for (; i < cells.length; i++) if (cells[i] !== '') return null;
    return Number(s);
  }
  function newAttempt() { return { tries: 0 }; }
  function submit(attempt, q, cells) {
    var v = valueOf(cells);
    if (v === null) return 'empty';
    if (v === q.ans) return 'correct';
    attempt.tries++;
    return attempt.tries >= 2 ? 'reveal' : 'retry';
  }

  function speakText(q) { return q.a + (q.op === '+' ? 'たす' : 'ひく') + '｜' + q.b + 'は？'; }
  function answerText(q) { return 'こたえは ' + q.ans + ' だよ。 つぎは できるよ！'; }

  function progressFromLogs(logs) {
    var res = { level: 1, recent: [], misses: {} };
    var mine = (logs || []).filter(function (e) { return e && e.area === AREA; });
    mine.forEach(function (e) {
      if (e.correct) return;
      var m = res.misses[e.itemId] = res.misses[e.itemId] || { level: lvOf(e.level), n: 0 };
      m.n++;
    });
    if (mine.length) {
      res.level = lvOf(mine[mine.length - 1].level);
      var run = [];
      for (var i = mine.length - 1; i >= 0 && Number(mine[i].level) === res.level; i--) run.unshift(!!mine[i].correct);
      res.recent = run.slice(-5);
      var nl = C.adaptive.nextLevel(res.recent, res.level, MAX_LEVEL);
      if (nl !== res.level) { res.level = nl; res.recent = []; }
    }
    return res;
  }

  C.hissan = {
    AREA: AREA, MAX_LEVEL: MAX_LEVEL, ROUND_SIZE: ROUND_SIZE, STAR_EVERY: STAR_EVERY, TEXT: TEXT, LEVEL_SUB: LEVEL_SUB,
    colsFor: colsFor, parseId: parseId, generate: generate, pickItem: pickItem, digit: digit, memoOf: memoOf, valueOf: valueOf,
    newAttempt: newAttempt, submit: submit, speakText: speakText, answerText: answerText, progressFromLogs: progressFromLogs
  };
})();
