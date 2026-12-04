/* 「ずけい」の出題・判定（画面には触らない）。Chiid.zukei
   レベル：1 三角形と四角形／2 へんと ちょう{点|てん}／3 直角／4 長方形・正方形・直角三角形／5 方眼に かく／6 はこの形／7 3年生の さきどり（円と球・三角形）。
   形は 格子の 整数座標（1目盛り＝1cm）の表で持ち、答えは 表から 計算で出す。記録は area='zukei'。
   設計書：docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var AREA = 'zukei', MAX_LEVEL = 7, ROUND_SIZE = 10, STAR_EVERY = 5, MAX_DIGITS = 2;
  var TEXT = { choose: 'どれに する？', sqHint: 'よっつの へんの ながさが ぜんぶ おなじだから せいほうけいだよ。' };
  var LEVEL_SUB = {
    1: 'さんかくと しかく', 2: 'へんと ちょう{点|てん}', 3: '{直角|ちょっかく}', 4: '{長方形|ちょうほうけい}・{正方形|せいほうけい}',
    5: '{方眼|ほうがん}に かく', 6: 'はこの {形|かたち}', 7: '3年生の さきどり'
  };
  var KINDS = {
    1: ['line', 'sort', 'pick'], 2: ['part', 'count'], 3: ['kaku'], 4: ['name', 'pick'],
    5: ['draw'], 6: ['box', 'hige', 'net'], 7: ['en', 'tri3']
  };
  var W = {
    tri: '{三角形|さんかくけい}', quad: '{四角形|しかくけい}', none: 'どちらでもない',
    hen: 'へん', chouten: 'ちょう{点|てん}'
  };

  /* ---------- 形の表（レベル1・2） ----------
     pts：かどの座標（0〜10）。open：その番号の へん（pts[i]→pts[i+1]）に すきま。curve：その へんが まがった線。
     cross：線が 交わる形（pts の順に 結ぶと ×になる） */
  var SHAPES = [
    { id: 't01', pts: [[1, 8], [5, 1], [9, 8]] },
    { id: 't02', pts: [[1, 1], [9, 1], [5, 8]] },
    { id: 't03', pts: [[1, 8], [9, 8], [9, 2]] },
    { id: 't04', pts: [[2, 9], [4, 1], [8, 6]] },
    { id: 't05', pts: [[1, 6], [9, 4], [3, 9]] },
    { id: 't06', pts: [[4, 1], [6, 1], [5, 9]] },
    { id: 't07', pts: [[1, 3], [9, 1], [6, 8]] },
    { id: 't08', pts: [[1, 9], [2, 2], [9, 6]] },
    { id: 'q01', pts: [[1, 2], [9, 2], [9, 8], [1, 8]] },
    { id: 'q02', pts: [[2, 2], [8, 2], [8, 8], [2, 8]] },
    { id: 'q03', pts: [[3, 2], [7, 2], [9, 8], [1, 8]] },
    { id: 'q04', pts: [[1, 4], [5, 1], [9, 5], [4, 9]] },
    { id: 'q05', pts: [[2, 1], [9, 3], [7, 9], [1, 7]] },
    { id: 'q06', pts: [[3, 1], [9, 1], [7, 8], [1, 8]] },
    { id: 'q07', pts: [[5, 1], [9, 5], [5, 9], [1, 5]] },
    { id: 'q08', pts: [[1, 1], [8, 3], [9, 9], [3, 7]] },
    { id: 'n01', pts: [[1, 8], [5, 1], [9, 8]], open: 0 },
    { id: 'n02', pts: [[1, 2], [9, 2], [9, 8], [1, 8]], open: 2 },
    { id: 'n03', pts: [[1, 1], [9, 1], [5, 8]], open: 2 },
    { id: 'n04', pts: [[1, 8], [5, 1], [9, 8]], curve: 1 },
    { id: 'n05', pts: [[2, 2], [8, 2], [8, 8], [2, 8]], curve: 0 },
    { id: 'n06', pts: [[1, 3], [9, 1], [6, 8]], curve: 2 },
    { id: 'n07', pts: [[1, 1], [9, 1], [1, 9], [9, 9]], cross: true },
    { id: 'n08', pts: [[1, 2], [9, 8], [9, 2], [1, 8]], cross: true },
    { id: 'n09', pts: [[5, 1], [9, 4], [8, 9], [2, 9], [1, 4]] },
    { id: 'n10', pts: [[3, 1], [7, 1], [9, 5], [7, 9], [3, 9], [1, 5]] },
    { id: 'n11', pts: [[2, 2], [8, 1], [9, 6], [5, 9], [1, 7]] }
  ];
  var BY_ID = {};
  SHAPES.forEach(function (s) { BY_ID[s.id] = s; });
  function shape(id) { return BY_ID[id]; }
  // 三角形・四角形・どちらでもない
  function catOf(s) {
    if (s.open !== undefined || s.curve !== undefined || s.cross || s.pts.length >= 5) return 'none';
    return s.pts.length === 3 ? 'tri' : 'quad';
  }
  function plainShapes() { return SHAPES.filter(function (s) { return catOf(s) !== 'none'; }); }

  // 線（直線は どれ？）。1組に 直線は 1本だけ
  var LINE_SETS = [
    ['curve', 'straight', 'zigzag'],
    ['straight', 'curve', 'wave'],
    ['zigzag', 'wave', 'straight'],
    ['wave', 'straight', 'curve', 'zigzag'],
    ['curve', 'zigzag', 'wave', 'straight'],
    ['straight', 'wave', 'zigzag', 'curve']
  ];
  // さがす（レベル1）：6つの形
  var PICK1 = {
    tri: [['t01', 'q01', 'n01', 't04', 'q05', 'n09'], ['q02', 't02', 'n04', 'q06', 't06', 'n07'], ['t03', 't07', 'q03', 'n03', 'q07', 'n10'],
      ['n05', 't05', 'q04', 't08', 'n08', 'q08'], ['t06', 'n06', 'q01', 't01', 't02', 'n11']],
    quad: [['q01', 't01', 'n02', 'q04', 't05', 'n09'], ['t02', 'q02', 'n05', 'q07', 't03', 'n08'], ['q03', 'q06', 't04', 'n01', 't07', 'n10'],
      ['n07', 'q05', 't08', 'q08', 'n06', 't06'], ['q02', 'n11', 't01', 'q03', 'n02', 'q04']]
  };

  /* ---------- 形の表（レベル3・4） ----------
     座標は 0〜10。90度ずつ 回した形も 使う（id の 最後の 数＝回した回数）。直角は 内積0で 正確に 描ける */
  var KAKU = [
    { id: 'k01', pts: [[1, 2], [9, 2], [9, 7], [1, 7]] },
    { id: 'k02', pts: [[1, 8], [8, 8], [1, 2]] },
    { id: 'k03', pts: [[1, 2], [6, 2], [9, 8], [1, 8]] },
    { id: 'k04', pts: [[1, 8], [6, 8], [7, 3], [1, 3]] },
    { id: 'k05', pts: [[2, 5], [6, 1], [9, 4]] },
    { id: 'k06', pts: [[5, 1], [9, 5], [5, 9], [1, 5]] },
    { id: 'k07', pts: [[1, 4], [5, 1], [9, 4], [9, 9], [1, 9]] },
    { id: 'k08', pts: [[1, 3], [7, 3], [8, 8], [1, 8]] },
    { id: 'k09', pts: [[1, 2], [1, 8], [9, 8]] },
    { id: 'k10', pts: [[2, 2], [8, 2], [8, 8], [4, 8]] },
    { id: 'k11', pts: [[1, 2], [6, 2], [7, 7], [1, 7]] }
  ];
  // 方眼の上の形（名前を こたえる）
  var GRID = [
    { id: 'g01', pts: [[3, 3], [7, 3], [7, 7], [3, 7]] },
    { id: 'g02', pts: [[1, 2], [4, 2], [4, 5], [1, 5]] },
    { id: 'g03', pts: [[2, 2], [7, 2], [7, 7], [2, 7]] },
    { id: 'g04', pts: [[2, 3], [8, 3], [8, 6], [2, 6]] },
    { id: 'g05', pts: [[4, 2], [6, 2], [6, 7], [4, 7]] },
    { id: 'g06', pts: [[1, 3], [8, 3], [8, 7], [1, 7]] },
    { id: 'g07', pts: [[2, 2], [2, 8], [7, 8]] },
    { id: 'g08', pts: [[2, 7], [8, 7], [8, 3]] },
    { id: 'g09', pts: [[3, 2], [7, 2], [3, 5]] },
    { id: 'g10', pts: [[3, 3], [8, 3], [7, 7], [2, 7]] },
    { id: 'g11', pts: [[3, 3], [6, 3], [8, 7], [1, 7]] },
    { id: 'g12', pts: [[1, 8], [9, 8], [4, 2]] },
    { id: 'g13', pts: [[2, 2], [8, 4], [3, 8]] }
  ];
  var PICK4 = {
    sq: [['g01', 'g04', 'g10', 'g02', 'g07', 'g12'], ['g05', 'g03', 'g11', 'g06', 'g01', 'g13'], ['g09', 'g02', 'g04', 'g08', 'g03', 'g11']],
    rtri: [['g07', 'g12', 'g01', 'g09', 'g13', 'g04'], ['g02', 'g08', 'g13', 'g10', 'g07', 'g12'], ['g11', 'g09', 'g08', 'g05', 'g12', 'g03']]
  };
  var BY_ID2 = {};
  KAKU.concat(GRID).forEach(function (s) { BY_ID2[s.id] = s; });
  function rot(pts, r) {
    var out = pts;
    for (var i = 0; i < (r || 0); i++) out = out.map(function (p) { return [10 - p[1], p[0]]; });
    return out;
  }
  function turned(id, r) { return { id: id, pts: rot(BY_ID2[id].pts, r) }; }
  function vec(pts, i) {
    var n = pts.length, a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    return [[a[0] - b[0], a[1] - b[1]], [c[0] - b[0], c[1] - b[1]]];
  }
  function dotAt(pts, i) { var v = vec(pts, i); return v[0][0] * v[1][0] + v[0][1] * v[1][1]; }
  function angleAt(pts, i) {
    var v = vec(pts, i), d = dotAt(pts, i);
    return Math.acos(d / (Math.hypot(v[0][0], v[0][1]) * Math.hypot(v[1][0], v[1][1]))) * 180 / Math.PI;
  }
  function rightCorners(pts) { return range(pts.length).filter(function (i) { return dotAt(pts, i) === 0; }); }
  function len2(a, b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]); }
  function classify(pts) {
    var n = pts.length, r = rightCorners(pts).length;
    if (n === 3) return r ? 'rtri' : 'tri';
    if (n === 4) {
      if (r < 4) return 'quad';
      return len2(pts[0], pts[1]) === len2(pts[1], pts[2]) ? 'square' : 'rect';
    }
    return 'poly';
  }
  var NAMES = { square: '{正方形|せいほうけい}', rect: '{長方形|ちょうほうけい}', rtri: '{直角三角形|ちょっかくさんかくけい}', other: 'どれでもない' };

  /* ---------- はこ（レベル6） w：よこ、d：おく、h：たか さ（cm） ---------- */
  var BOXES = [
    { id: 'b1', w: 3, d: 3, h: 3 },
    { id: 'b2', w: 6, d: 4, h: 3 },
    { id: 'b3', w: 5, d: 5, h: 2 },
    { id: 'b4', w: 8, d: 4, h: 2 },
    { id: 'b5', w: 4, d: 4, h: 7 },
    { id: 'b6', w: 5, d: 5, h: 5 },
    { id: 'b7', w: 7, d: 5, h: 3 }
  ];
  var BOX_BY = {};
  BOXES.forEach(function (b) { BOX_BY[b.id] = b; });
  function faceKeys(b) {
    return [[b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h], [b.d, b.h], [b.d, b.h]]
      .map(function (f) { return f.slice().sort(function (x, y) { return x - y; }).join('x'); });
  }
  function uniq(a) { var o = []; a.forEach(function (v) { if (o.indexOf(v) < 0) o.push(v); }); return o; }
  function lengths(b) { return uniq([b.w, b.d, b.h]).sort(function (x, y) { return x - y; }); }

  /* ---------- 円と 三角形（レベル7） ---------- */
  var TRI3 = [
    { id: 's01', sides: [3, 3, 3] }, { id: 's02', sides: [4, 4, 4] }, { id: 's03', sides: [5, 5, 5] }, { id: 's04', sides: [6, 6, 6] },
    { id: 's05', sides: [4, 4, 6] }, { id: 's06', sides: [5, 3, 5] }, { id: 's07', sides: [4, 6, 6] }, { id: 's08', sides: [8, 5, 5] },
    { id: 's09', sides: [3, 4, 5] }, { id: 's10', sides: [4, 5, 6] }, { id: 's11', sides: [3, 5, 7] }, { id: 's12', sides: [5, 6, 8] }
  ];
  var W3 = { iso: '{二等辺三角形|にとうへんさんかくけい}', eq: '{正三角形|せいさんかくけい}', r: '{半|はん}けい', d: '{直|ちょっ}けい', kyuu: '{球|きゅう}', tsutsu: 'つつの {形|かたち}' };
  function tri3Kind(s) {
    var a = s.slice().sort(function (x, y) { return x - y; });
    if (a[0] === a[2]) return W3.eq;
    if (a[0] === a[1] || a[1] === a[2]) return W3.iso;
    return W.none;
  }

  /* ---------- 問題 ---------- */
  function lvOf(l) { return Math.max(1, Math.min(MAX_LEVEL, Number(l) || 1)); }
  function kindsFor(level) { return KINDS[lvOf(level)]; }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function idsFor(level, kind) {
    var lv = lvOf(level), out = [];
    if (kind === 'line') return LINE_SETS.map(function (s, i) { return 'line:' + (i + 1); });
    if (kind === 'sort') return SHAPES.map(function (s) { return 'sort:' + s.id; });
    if (kind === 'pick' && lv === 1) {
      ['tri', 'quad'].forEach(function (k) { PICK1[k].forEach(function (s, i) { out.push('pick:' + k + ':' + (i + 1)); }); });
      return out;
    }
    if (kind === 'kaku' || kind === 'name') {
      (kind === 'kaku' ? KAKU : GRID).forEach(function (s) { for (var r = 0; r < 4; r++) out.push(kind + ':' + s.id + ':' + r); });
      return out;
    }
    if (kind === 'pick' && lv === 4) {
      ['sq', 'rtri'].forEach(function (k) { PICK4[k].forEach(function (s, i) { out.push('pick:' + k + ':' + (i + 1)); }); });
      return out;
    }
    if (kind === 'draw') {
      var x, y;
      for (x = 2; x <= 6; x++) for (y = x + 1; y <= 6; y++) out.push('draw:rect:' + x + ':' + y);
      for (x = 2; x <= 6; x++) out.push('draw:sq:' + x);
      for (x = 2; x <= 6; x++) for (y = x; y <= 6; y++) out.push('draw:rtri:' + x + ':' + y);
      return out;
    }
    if (kind === 'box') {
      BOXES.forEach(function (b) {
        ['men', 'hen', 'chouten'].forEach(function (k) { out.push('box:' + b.id + ':' + k); });
        uniq(faceKeys(b)).forEach(function (k) { out.push('box:' + b.id + ':same:' + k); });
      });
      return out;
    }
    if (kind === 'hige') {
      BOXES.forEach(function (b) {
        lengths(b).forEach(function (L) { out.push('hige:' + b.id + ':' + L); });
        out.push('hige:' + b.id + ':tama');
      });
      return out;
    }
    if (kind === 'net') return BOXES.map(function (b) { return 'net:' + b.id; });
    if (kind === 'en') {
      for (var n = 1; n <= 10; n++) out.push('en:r:' + n);
      for (n = 2; n <= 20; n += 2) out.push('en:d:' + n);
      return out.concat(['en:part:r', 'en:part:d', 'en:kyuu']);
    }
    if (kind === 'tri3') return TRI3.map(function (t) { return 'tri3:' + t.id; });
    if (kind === 'part') {
      plainShapes().forEach(function (s) {
        s.pts.forEach(function (p, i) { out.push('part:' + s.id + ':v' + i); out.push('part:' + s.id + ':e' + i); });
      });
      return out;
    }
    if (kind === 'count') {
      plainShapes().forEach(function (s) { out.push('count:' + s.id + ':hen'); out.push('count:' + s.id + ':chouten'); });
      return out;
    }
    return out;
  }
  function base(id, kind, level) {
    return { id: id, kind: kind, level: lvOf(level), show: {}, choices: null, targets: 0, boxes: [], answer: [] };
  }
  function makeQuestion(id, level) {
    var p = String(id).split(':'), kind = p[0], q = base(id, kind, level), s, set;
    if (kind === 'line') {
      set = LINE_SETS[Number(p[1]) - 1];
      q.show.lines = set.map(function (t) { return { type: t }; });
      q.targets = set.length;
      q.answer = [set.indexOf('straight')];
    } else if (kind === 'sort') {
      s = shape(p[1]);
      q.show.shape = s;
      q.choices = [W.tri, W.quad, W.none];
      q.answer = [W[catOf(s)]];
    } else if (kind === 'pick' && (p[1] === 'tri' || p[1] === 'quad')) {
      set = PICK1[p[1]][Number(p[2]) - 1].map(shape);
      q.show.want = p[1];
      q.show.shapes = set;
      q.targets = set.length;
      q.answer = range(set.length).filter(function (i) { return catOf(set[i]) === p[1]; });
    } else if (kind === 'kaku') {
      s = turned(p[1], Number(p[2]));
      q.show.shape = s;
      q.targets = s.pts.length;
      q.answer = rightCorners(s.pts);
    } else if (kind === 'name') {
      s = turned(p[1], Number(p[2]));
      q.show.shape = s;
      q.show.grid = true;
      q.show.marks = rightCorners(s.pts);
      q.choices = [NAMES.rect, NAMES.square, NAMES.rtri, NAMES.other];
      q.answer = [NAMES[classify(s.pts)] || NAMES.other];
    } else if (kind === 'pick' && (p[1] === 'sq' || p[1] === 'rtri')) {
      var want = p[1] === 'sq' ? 'square' : 'rtri';
      set = PICK4[p[1]][Number(p[2]) - 1].map(function (gid) { return turned(gid, 0); });
      q.show.want = p[1];
      q.show.grid = true;
      q.show.shapes = set;
      q.targets = set.length;
      q.answer = range(set.length).filter(function (i) { return classify(set[i].pts) === want; });
    } else if (kind === 'draw') {
      q.show.cols = DOT_COLS; q.show.rows = DOT_ROWS;
      q.answer = [{ type: p[1], a: Number(p[2]), b: Number(p[1] === 'sq' ? p[2] : p[3]) }];
    } else if (kind === 'box') {
      var bx = BOX_BY[p[1]];
      q.show.box = bx; q.show.what = p[2];
      if (p[2] === 'same') q.show.face = p[3].split('x').map(Number);
      q.boxes = [p[2] === 'hen' ? '本' : p[2] === 'chouten' ? 'こ' : 'つ'];
      q.answer = [p[2] === 'men' ? 6 : p[2] === 'hen' ? 12 : p[2] === 'chouten' ? 8
        : faceKeys(bx).filter(function (k) { return k === p[3]; }).length];
    } else if (kind === 'hige') {
      var hb = BOX_BY[p[1]];
      q.show.box = hb; q.show.hige = true;
      if (p[2] === 'tama') { q.show.what = 'tama'; q.boxes = ['こ']; q.answer = [8]; }
      else {
        q.show.what = 'len'; q.show.len = Number(p[2]); q.boxes = ['本'];
        q.answer = [[hb.w, hb.d, hb.h].filter(function (x) { return x === Number(p[2]); }).length * 4];
      }
    } else if (kind === 'net') {
      var bi = BOXES.map(function (b) { return b.id; }).indexOf(p[1]), N = BOXES.length;
      var others = [BOXES[(bi + 1) % N].id, BOXES[(bi + 3) % N].id], at = bi % 3;
      others.splice(at, 0, p[1]);
      q.show.net = p[1];
      q.show.boxes = others;
      q.show.boxData = others.map(function (id2) { return BOX_BY[id2]; });
      q.targets = 3;
      q.answer = [at];
    } else if (kind === 'en') {
      if (p[1] === 'r') { q.show.r = Number(p[2]); q.show.ask = 'd'; q.boxes = ['cm']; q.answer = [2 * Number(p[2])]; }
      else if (p[1] === 'd') { q.show.d = Number(p[2]); q.show.ask = 'r'; q.boxes = ['cm']; q.answer = [Number(p[2]) / 2]; }
      else if (p[1] === 'part') { q.show.lit = p[2]; q.choices = [W3.r, W3.d]; q.answer = [p[2] === 'r' ? W3.r : W3.d]; }
      else { q.show.items = ['kyuu', 'tsutsu']; q.choices = [W3.kyuu, W3.tsutsu]; q.answer = [W3.kyuu]; }
    } else if (kind === 'tri3') {
      var t3 = TRI3.filter(function (t) { return t.id === p[1]; })[0];
      q.show.sides = t3.sides.slice();
      q.choices = [W3.iso, W3.eq, W.none];
      q.answer = [tri3Kind(t3.sides)];
    } else if (kind === 'part') {
      s = shape(p[1]);
      q.show.shape = s;
      q.show.part = { type: p[2].charAt(0), index: Number(p[2].slice(1)) };
      q.choices = [W.hen, W.chouten];
      q.answer = [p[2].charAt(0) === 'v' ? W.chouten : W.hen];
    } else if (kind === 'count') {
      s = shape(p[1]);
      q.show.shape = s;
      q.show.what = p[2];
      q.boxes = [p[2] === 'hen' ? '本' : 'こ'];
      q.answer = [s.pts.length];
    }
    return q;
  }
  function pickQuestion(opts, rng) {
    opts = opts || {};
    rng = rng || Math.random;
    var counts = opts.kindCounts || {}, kinds = kindsFor(opts.level);
    var min = Math.min.apply(null, kinds.map(function (k) { return counts[k] || 0; }));
    var few = kinds.filter(function (k) { return (counts[k] || 0) === min; });
    var kind = few[Math.floor(rng() * few.length)] || few[0];
    var ids = idsFor(opts.level, kind).filter(function (id) { return id !== opts.lastId; });
    return makeQuestion(C.adaptive.pickWeighted(ids, opts.missCounts || {}, rng) || ids[0], opts.level);
  }

  /* ---------- 判定 ---------- */
  var MULTI = { pick: 1, kaku: 1 }, TAP1 = { line: 1, net: 1 };
  function isNumKind(q) { return q.boxes.length > 0; }
  function isEmpty(q, input) {
    if (q.kind === 'draw') return !input || !input.closed;
    if (MULTI[q.kind]) return !input || !input.length;
    if (TAP1[q.kind]) return typeof input !== 'number';
    if (isNumKind(q)) return q.boxes.some(function (u, i) { return !input || input[i] == null || String(input[i]) === ''; });
    return !input;
  }
  function sortedNums(a) { return a.slice().map(Number).sort(function (x, y) { return x - y; }); }
  function check(q, input) {
    if (q.kind === 'draw') return judgeDraw(input.pts, q.answer[0]);
    if (MULTI[q.kind]) return JSON.stringify(sortedNums(input)) === JSON.stringify(sortedNums(q.answer));
    if (TAP1[q.kind]) return input === q.answer[0];
    if (isNumKind(q)) return q.answer.every(function (n, i) { return /^[0-9]{1,2}$/.test(String(input[i])) && Number(input[i]) === n; });
    return input === q.answer[0];
  }
  function newAttempt() { return { tries: 0 }; }
  function submit(attempt, q, input) {
    if (isEmpty(q, input)) return { kind: 'empty' };
    if (check(q, input)) return { kind: 'correct' };
    attempt.tries++;
    return { kind: attempt.tries >= 2 ? 'reveal' : 'retry' };
  }
  /* ---------- かく（レベル5） ---------- */
  var DOT_COLS = 9, DOT_ROWS = 7;   // 点の数（ます目は 8×6）
  function addDot(input, x, y) {
    input = input || { pts: [], closed: false };
    if (input.closed) return input;
    var pts = input.pts, last = pts[pts.length - 1];
    if (last && last[0] === x && last[1] === y) return input;
    if (pts.length >= 3 && pts[0][0] === x && pts[0][1] === y) return { pts: pts.slice(), closed: true };
    if (pts.some(function (p) { return p[0] === x && p[1] === y; })) return input;
    return { pts: pts.concat([[x, y]]), closed: false };
  }
  // 同じ直線の 途中の点を のぞく。来た道を もどる点が あれば null
  function corners(pts) {
    var a = pts.slice(), changed = true;
    while (changed && a.length >= 3) {
      changed = false;
      for (var i = 0; i < a.length; i++) {
        var v = vec(a, i), cr = v[0][0] * v[1][1] - v[0][1] * v[1][0];
        if (cr !== 0) continue;
        if (v[0][0] * v[1][0] + v[0][1] * v[1][1] >= 0) return null;
        a.splice(i, 1); changed = true; break;
      }
    }
    return a;
  }
  function axis(p, q2) { return p[0] === q2[0] || p[1] === q2[1]; }
  function judgeDraw(pts, ans) {
    var a = corners(pts || []);
    if (!a || !ans) return false;
    var L = a.map(function (p, i) { return Math.sqrt(len2(p, a[(i + 1) % a.length])); });
    var want = [ans.a, ans.b].sort(function (x, y) { return x - y; }).join(',');
    if (ans.type === 'rect' || ans.type === 'sq') {
      if (a.length !== 4) return false;
      if (!a.every(function (p, i) { return axis(p, a[(i + 1) % 4]); })) return false;
      if (rightCorners(a).length !== 4) return false;
      return [L[0], L[1]].sort(function (x, y) { return x - y; }).join(',') === want;
    }
    if (ans.type === 'rtri') {
      if (a.length !== 3) return false;
      return range(3).some(function (i) {
        var p = a[i], b = a[(i + 1) % 3], c = a[(i + 2) % 3];
        if (dotAt(a, i) !== 0 || !axis(p, b) || !axis(p, c)) return false;
        return [Math.sqrt(len2(p, b)), Math.sqrt(len2(p, c))].sort(function (x, y) { return x - y; }).join(',') === want;
      });
    }
    return false;
  }

  /* ---------- 文（画面はふりがなつき、声はひらがな。声の部品は「｜」でつなぐ） ---------- */
  var NUM = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  function numYomi(n) {
    var t = Math.floor(n / 10), o = n % 10;
    return (t ? (t > 1 ? NUM[t] : '') + 'じゅう' : '') + NUM[o];
  }
  var HON = ['', 'いっぽん', 'にほん', 'さんぼん', 'よんほん', 'ごほん', 'ろっぽん', 'ななほん', 'はっぽん', 'きゅうほん'];
  var KO = ['', 'いっこ', 'にこ', 'さんこ', 'よんこ', 'ごこ', 'ろっこ', 'ななこ', 'はっこ', 'きゅうこ'];
  var TSU = ['', 'ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ', 'むっつ', 'ななつ', 'やっつ', 'ここのつ'];
  function counted(n, unit) {
    var t = Math.floor(n / 10), o = n % 10, head = t ? (t > 1 ? NUM[t] : '') + 'じゅう' : '';
    if (unit === 'cm') return numYomi(n) + 'せんちめーとる';
    if (unit === 'つ' && n < 10) return TSU[n];
    if (unit === '本') return o ? head + HON[o] : head.replace(/う$/, '') + 'っぽん';
    if (unit === 'こ') return o ? head + KO[o] : head.replace(/う$/, '') + 'っこ';
    return numYomi(n) + unit;
  }
  function cm(n) { return numYomi(n) + 'せんちめーとる'; }
  function yomi(t) { return String(t).replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '$2'); }
  var WANT = { tri: W.tri, quad: W.quad, sq: NAMES.square, rtri: NAMES.rtri };
  function faceText(f, speech) {
    if (f[0] === f[1]) return speech ? '1つの へんが ' + cm(f[0]) + 'の せいほうけいの' : '1つの へんが ' + f[0] + 'cmの {正方形|せいほうけい}の';
    return speech ? 'たて ' + cm(f[0]) + '、よこ ' + cm(f[1]) + 'の' : 'たて' + f[0] + 'cm、よこ' + f[1] + 'cmの';
  }
  function drawText(a, speech) {
    if (a.type === 'rect') return speech ? 'たて ' + cm(a.a) + '、よこ ' + cm(a.b) + 'の ちょうほうけいを かこう。'
      : 'たて' + a.a + 'cm、よこ' + a.b + 'cmの {長方形|ちょうほうけい}を かこう';
    if (a.type === 'sq') return speech ? '1つの へんが ' + cm(a.a) + 'の せいほうけいを かこう。'
      : '1つの へんが ' + a.a + 'cmの {正方形|せいほうけい}を かこう';
    return speech ? 'ちょっかくを はさむ へんが ' + cm(a.a) + 'と ' + cm(a.b) + 'の ちょっかくさんかくけいを かこう。'
      : '{直角|ちょっかく}を はさむ へんが ' + a.a + 'cmと ' + a.b + 'cmの {直角三角形|ちょっかくさんかくけい}を かこう';
  }
  function promptText(q) {
    var s = q.show;
    switch (q.kind) {
      case 'line': return '{直線|ちょくせん}は どれ？';
      case 'sort': return 'この {形|かたち}は なに？';
      case 'pick': return WANT[s.want] + 'を ぜんぶ タッチしよう';
      case 'part': return '{光|ひか}っている ところは なに？';
      case 'count': return s.what === 'hen' ? 'へんは {何本|なんぼん}？' : 'ちょう{点|てん}は {何|なん}こ？';
      case 'kaku': return '{直角|ちょっかく}の かどを ぜんぶ タッチしよう';
      case 'name': return 'この {形|かたち}の {名前|なまえ}は？';
      case 'draw': return drawText(q.answer[0], false);
      case 'box':
        if (s.what === 'men') return 'この はこの めんは いくつ？';
        if (s.what === 'hen') return 'この はこの へんは {何本|なんぼん}？';
        if (s.what === 'chouten') return 'この はこの ちょう{点|てん}は {何|なん}こ？';
        return faceText(s.face, false) + ' めんは いくつ？';
      case 'hige': return s.what === 'tama' ? 'ねんど玉は {何|なん}こ？' : s.len + 'cmの ひごは {何本|なんぼん}？';
      case 'net': return '{組|く}み立てると どの はこに なる？';
      case 'en':
        if (s.ask === 'd') return 'この {円|えん}の {半|はん}けいは ' + s.r + 'cm。{直|ちょっ}けいは {何|なん}cm？';
        if (s.ask === 'r') return 'この {円|えん}の {直|ちょっ}けいは ' + s.d + 'cm。{半|はん}けいは {何|なん}cm？';
        if (s.lit) return '{光|ひか}っている {線|せん}は なに？';
        return 'どこから {見|み}ても {円|えん}に {見|み}える {形|かたち}は どっち？';
      case 'tri3': return 'この {三角形|さんかくけい}の {名前|なまえ}は？';
    }
    return '';
  }
  function speakText(q) {
    var s = q.show;
    switch (q.kind) {
      case 'line': return 'ちょくせんは どれ？';
      case 'sort': return 'この かたちは なに？';
      case 'pick': return yomi(WANT[s.want]) + 'を ぜんぶ タッチしよう。';
      case 'part': return 'ひかっている ところは なに？';
      case 'count': return s.what === 'hen' ? 'へんは なんぼん？' : 'ちょうてんは なんこ？';
      case 'kaku': return 'ちょっかくの かどを ぜんぶ タッチしよう。';
      case 'name': return 'この かたちの なまえは？';
      case 'draw': return drawText(q.answer[0], true);
      case 'box':
        if (s.what === 'men') return 'この はこの めんは いくつ？';
        if (s.what === 'hen') return 'この はこの へんは なんぼん？';
        if (s.what === 'chouten') return 'この はこの ちょうてんは なんこ？';
        return faceText(s.face, true) + ' めんは いくつ？';
      case 'hige': return s.what === 'tama' ? 'ねんどだまは なんこ？' : cm(s.len) + 'の ひごは なんぼん？';
      case 'net': return 'くみたてると どの はこに なる？';
      case 'en':
        if (s.ask === 'd') return 'この えんの はんけいは ' + cm(s.r) + '。ちょっけいは なんせんちめーとる？';
        if (s.ask === 'r') return 'この えんの ちょっけいは ' + cm(s.d) + '。この えんの はんけいは なんせんちめーとる？';
        if (s.lit) return 'ひかっている せんは なに？';
        return 'どこから みても えんに みえる かたちは どっち？';
      case 'tri3': return 'この さんかくけいの なまえは？';
    }
    return '';
  }
  var LIT = { line: 1, net: 1, pick: 1, kaku: 1 };
  function answerText(q) {
    var body;
    if (q.kind === 'draw') return 'こたえの れいを かいたよ。｜つぎは できるよ！';
    if (q.kind === 'kaku') body = 'さんかくじょうぎを あてた かど';
    else if (LIT[q.kind]) body = 'ひかっている ところ';
    else if (q.boxes.length) body = counted(q.answer[0], q.boxes[0]);
    else body = yomi(q.answer[0]);
    return 'こたえは｜' + body + '｜だよ。｜つぎは できるよ！';
  }
  function answerShown(q) {
    if (q.kind === 'draw') return 'この {形|かたち}';
    if (q.kind === 'kaku') return '{三角|さんかく}じょうぎを {当|あ}てた かど';
    if (LIT[q.kind]) return '{光|ひか}っている ところ';
    if (q.boxes.length) return q.answer[0] + q.boxes[0];
    return q.answer[0];
  }
  // 答えを見せるときの 理由の 一言
  function hintText(q) {
    var s = q.show, a = q.answer[0];
    if (q.kind === 'name') {
      if (a === NAMES.square) return '4つの へんの {長|なが}さが ぜんぶ {同|おな}じだから {正方形|せいほうけい}だよ。';
      if (a === NAMES.rect) return '4つの かどが ぜんぶ {直角|ちょっかく}だから {長方形|ちょうほうけい}だよ。';
      if (a === NAMES.rtri) return '{直角|ちょっかく}の かどが ある {三角形|さんかくけい}だよ。';
      return s.shape.pts.length === 3 ? '{直角|ちょっかく}の かどが ないよ。' : '{直角|ちょっかく}では ない かどが あるよ。';
    }
    if (q.kind === 'sort') {
      var sh = s.shape;
      if (sh.open !== undefined) return '{線|せん}が あいているよ。';
      if (sh.curve !== undefined) return 'まがった {線|せん}が あるよ。';
      if (sh.cross) return '{線|せん}が {交|まじ}わっているよ。';
      if (sh.pts.length >= 5) return 'へんが 5本 いじょう あるよ。';
      return sh.pts.length + '本の {直線|ちょくせん}で かこまれているよ。';
    }
    if (q.kind === 'kaku') return '{三角|さんかく}じょうぎの かどと ぴったり あう かどが {直角|ちょっかく}だよ。';
    if (q.kind === 'tri3') {
      if (a === W3.eq) return '3つの へんの {長|なが}さが ぜんぶ {同|おな}じだよ。';
      if (a === W3.iso) return '2つの へんの {長|なが}さが {同|おな}じだよ。';
      return 'へんの {長|なが}さが ぜんぶ ちがうよ。';
    }
    if (q.kind === 'en' && s.ask) return '{直|ちょっ}けいは {半|はん}けいの 2ばいだよ。';
    return '';
  }

  // 記録から、レベル・直近の正誤・苦手を組み立てる（ほかの教科と同じ）
  function progressFromLogs(logs) {
    var res = { level: 1, recent: [], missCounts: {} };
    var mine = (logs || []).filter(function (e) { return e && e.area === AREA; });
    mine.forEach(function (e) { if (!e.correct) res.missCounts[e.itemId] = (res.missCounts[e.itemId] || 0) + 1; });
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

  C.zukei = {
    AREA: AREA, MAX_LEVEL: MAX_LEVEL, ROUND_SIZE: ROUND_SIZE, STAR_EVERY: STAR_EVERY, MAX_DIGITS: MAX_DIGITS,
    TEXT: TEXT, LEVEL_SUB: LEVEL_SUB, WORDS: W, SHAPES: SHAPES,
    kindsFor: kindsFor, idsFor: idsFor, makeQuestion: makeQuestion, pickQuestion: pickQuestion,
    isEmpty: isEmpty, check: check, newAttempt: newAttempt, submit: submit,
    catOf: catOf, classify: classify, angleAt: angleAt, rightCorners: rightCorners, NAMES: NAMES, BOXES: BOXES, TRI3: TRI3, W3: W3, addDot: addDot, judgeDraw: judgeDraw,
    promptText: promptText, speakText: speakText, answerText: answerText, answerShown: answerShown, hintText: hintText,
    numYomi: numYomi, counted: counted, progressFromLogs: progressFromLogs
  };
})();
