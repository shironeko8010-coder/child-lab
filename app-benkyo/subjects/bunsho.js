/* 「文しょうだい」の出題・判定（画面には触らない）。Chiid.bunsho
   お話45種類（レベルごとに9）× 数5通り。式（ops と数の順）で答えが決まる。問題の id は 'b1-1:0'（お話:数の組）。記録は area='bunsho'。
   お話の <a> <b> <c> に 数が入る。{漢字|よみ} は ふりがな。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-bunsho-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var AREA = 'bunsho', MAX_LEVEL = 5, ROUND_SIZE = 10, STAR_EVERY = 5, MAX_DIGITS = 4;
  var TEXT = { choose: 'どれに する？', expr: 'しきは どれかな？', ans: 'こたえは いくつかな？', showExpr: 'この しきに なるよ。' };
  var LEVEL_SUB = { 1: 'あわせて・のこり', 2: 'ちがい', 3: 'かけ{算|ざん}も', 4: 'もとの{数|かず}', 5: '2{回|かい} {計算|けいさん}' };

  // ops：式（数は nums の順）。tape：図の形。u：答えの単位
  //   tape … sum（a と b で ?）／rest（a のうち b、のこり ?）／diff（a と b の ちがい）／times（a が b こ分）／two（2回）
  function S(id, art, ops, tape, u, lines, ask, nums) {
    return { id: id, lv: Number(id.charAt(1)), art: art, ops: ops, tape: tape, u: u, lines: lines, ask: ask,
      nums: nums.split(' ').map(function (s) { return s.split(',').map(Number); }) };
  }
  var NAN = '{何|なん}';
  var STORIES = [
    /* レベル1：あわせて・のこり（小さい数） */
    S('b1-1', 'ringo', '+', 'sum', 'こ', ['りんごが <a>こ あります。', '<b>こ もらいました。'], 'ぜんぶで ' + NAN + 'こに なりましたか？', '8,5 6,7 9,4 5,3 7,9'),
    S('b1-2', 'hana', '+', 'sum', '本', ['赤い花が <a>本、白い花が <b>本 さいています。'], 'あわせて ' + NAN + '本ですか？', '6,8 9,3 4,5 7,7 8,9'),
    S('b1-3', 'tori', '-', 'rest', 'わ', ['木に とりが <a>わ います。', '<b>わ とんで いきました。'], 'のこりは ' + NAN + 'わですか？', '12,5 9,4 15,8 11,3 14,6'),
    S('b1-4', 'ame', '-', 'rest', 'こ', ['あめが <a>こ あります。', '<b>こ {食|た}べました。'], 'のこりは ' + NAN + 'こですか？', '13,4 10,7 16,9 8,3 12,6'),
    S('b1-5', 'kouen', '+', 'sum', '人', ['こうえんで 子どもが <a>人 あそんでいます。', 'あとから <b>人 来ました。'], 'みんなで ' + NAN + '人ですか？', '9,6 5,8 7,4 6,3 8,8'),
    S('b1-6', 'kuruma', '-', 'rest', '台', ['ちゅう車じょうに 車が <a>台 あります。', '<b>台 出て いきました。'], 'のこりは ' + NAN + '台ですか？', '14,5 11,7 17,8 10,4 13,9'),
    S('b1-7', 'shiru', '+', 'sum', 'まい', ['シールを <a>まい もっています。', '{友|とも}だちから <b>まい もらいました。'], 'ぜんぶで ' + NAN + 'まいに なりましたか？', '7,6 8,4 9,9 5,6 3,8'),
    S('b1-8', 'kukkii', '-', 'rest', 'こ', ['クッキーを <a>こ やきました。', '<b>こ {食|た}べました。'], 'のこりは ' + NAN + 'こですか？', '15,6 12,8 18,9 11,5 9,2'),
    S('b1-9', 'donguri', '+', 'sum', 'こ', ['どんぐりを きのう <a>こ、きょう <b>こ ひろいました。'], 'あわせて ' + NAN + 'こ ひろいましたか？', '9,5 6,6 4,8 7,3 8,7'),
    /* レベル2：ちがい・2けたの数 */
    S('b2-1', 'hana', '-', 'diff', '本', ['赤い花が <a>本、白い花が <b>本 さいています。'], 'ちがいは ' + NAN + '本ですか？', '34,18 45,27 52,36 61,44 70,52'),
    S('b2-2', 'usagi', '-', 'diff', 'ひき', ['白い うさぎが <a>ひき、{黒|くろ}い うさぎが <b>ひき います。'], '白い うさぎは {黒|くろ}い うさぎより ' + NAN + 'びき おおいですか？', '32,15 41,24 26,18 53,37 60,45'),
    S('b2-3', 'okane', '-', 'diff', '円', ['ノートは <a>円、けしゴムは <b>円です。'], 'ちがいは ' + NAN + '円ですか？', '95,58 120,75 88,49 130,64 110,83'),
    S('b2-4', 'hon', '-', 'rest', 'さつ', ['本だなに 本が <a>さつ あります。', '<b>さつ かりて いきました。'], 'のこりは ' + NAN + 'さつですか？', '54,26 63,38 72,45 81,27 90,34'),
    S('b2-5', 'origami', '+', 'sum', 'まい', ['おり{紙|がみ}が <a>まい あります。', '<b>まい {買|か}って きました。'], 'ぜんぶで ' + NAN + 'まいに なりましたか？', '38,25 47,36 29,54 65,28 46,49'),
    S('b2-6', 'ichigo', '+', 'sum', 'こ', ['いちごを わたしは <a>こ、いもうとは <b>こ つみました。'], 'あわせて ' + NAN + 'こ つみましたか？', '27,18 34,29 45,38 56,27 48,36'),
    S('b2-7', 'bus', '+', 'sum', '人', ['バスに <a>人 のっています。', 'つぎの ていりゅうじょで <b>人 のって きました。'], 'みんなで ' + NAN + '人に なりましたか？', '26,15 18,24 37,16 29,13 35,27'),
    S('b2-8', 'kingyo', '-', 'rest', 'ひき', ['金ぎょが <a>ひき います。', '<b>ひき すくいました。'], 'のこりは ' + NAN + 'びきですか？', '50,23 42,17 65,28 71,36 83,45'),
    S('b2-9', 'kai', '-', 'diff', 'こ', ['貝がらを わたしは <a>こ、おとうとは <b>こ ひろいました。'], 'ちがいは ' + NAN + 'こですか？', '43,26 51,34 62,47 35,19 74,58'),
    /* レベル3：かけ算もまざる */
    S('b3-1', 'pan', '×', 'times', 'こ', ['1ふくろに パンが <a>こ 入っています。', '<b>ふくろ あります。'], 'パンは ぜんぶで ' + NAN + 'こですか？', '6,4 5,3 4,7 3,8 8,5'),
    S('b3-2', 'kuruma', '×', 'times', '人', ['1台の 車に <a>人ずつ のります。', '車は <b>台 あります。'], 'みんなで ' + NAN + '人 のれますか？', '4,6 5,7 4,9 5,5 6,3'),
    S('b3-3', 'hana', '×', 'times', '本', ['1つの {花|か}びんに 花を <a>本ずつ 入れます。', '{花|か}びんは <b>こ あります。'], '花は ぜんぶで ' + NAN + '本 いりますか？', '3,6 7,4 5,8 6,7 9,3'),
    S('b3-4', 'ame', '×', 'times', 'こ', ['1人に あめを <a>こずつ くばります。', '<b>人に くばります。'], 'あめは ぜんぶで ' + NAN + 'こ いりますか？', '3,7 4,8 2,9 5,6 6,8'),
    S('b3-5', 'ribbon', '×', 'times', 'cm', ['<a>cmの リボンを <b>本 つなぎます。'], 'ぜんぶで ' + NAN + 'cmに なりますか？', '7,3 8,6 9,4 6,5 5,9'),
    S('b3-6', 'mikan', '×', 'times', 'こ', ['みかんが 1はこに <a>こずつ 入っています。', '<b>はこ あります。'], 'みかんは ぜんぶで ' + NAN + 'こですか？', '9,5 8,4 7,7 6,9 8,8'),
    S('b3-7', 'fuusen', '+', 'sum', 'こ', ['赤い ふうせんが <a>こ、青い ふうせんが <b>こ あります。'], 'あわせて ' + NAN + 'こですか？', '8,6 9,7 14,5 12,9 7,8'),
    S('b3-8', 'tamago', '-', 'rest', 'こ', ['たまごが <a>こ あります。', 'ケーキを 作るのに <b>こ つかいました。'], 'のこりは ' + NAN + 'こですか？', '18,6 24,8 12,5 20,9 16,7'),
    S('b3-9', 'ohajiki', '-', 'diff', 'こ', ['おはじきを わたしは <a>こ、{妹|いもうと}は <b>こ もっています。'], 'ちがいは ' + NAN + 'こですか？', '9,4 15,7 21,8 32,9 17,6'),
    /* レベル4：もとの数を考える */
    S('b4-1', 'ringo', '+', 'sum', 'こ', ['りんごが ' + NAN + 'こか ありました。', '<b>こ {食|た}べたら、のこりが <a>こに なりました。'], 'りんごは はじめに ' + NAN + 'こ ありましたか？', '9,5 12,8 16,7 25,9 18,14'),
    S('b4-2', 'kouen', '+', 'sum', '人', ['子どもが ' + NAN + '人か あそんでいました。', '<b>人 かえったので、<a>人に なりました。'], 'はじめに ' + NAN + '人 いましたか？', '14,8 17,6 23,9 28,15 19,12'),
    S('b4-3', 'shiru', '-', 'rest', 'まい', ['シールを ' + NAN + 'まいか もっていました。', '<b>まい もらったので、ぜんぶで <a>まいに なりました。'], 'はじめに ' + NAN + 'まい もっていましたか？', '23,8 31,15 42,18 50,26 35,17'),
    S('b4-4', 'bus', '-', 'rest', '人', ['バスに ' + NAN + '人か のっていました。', '<b>人 のって きたので、<a>人に なりました。'], 'はじめに ' + NAN + '人 のっていましたか？', '21,7 30,12 34,16 43,15 26,9'),
    S('b4-5', 'okane', '+', 'sum', '円', ['お金を もって 買いものに 行きました。', '<b>円の おかしを {買|か}ったら、のこりが <a>円に なりました。'], 'はじめに ' + NAN + '円 もっていましたか？', '35,65 42,58 60,75 28,54 47,36'),
    S('b4-6', 'origami', '-', 'rest', 'まい', ['おり{紙|がみ}が <b>まい あります。', '<a>まいに したいです。'], 'あと ' + NAN + 'まい いりますか？', '40,26 35,18 50,34 62,45 71,38'),
    S('b4-7', 'donguri', '-', 'diff', 'こ', ['わたしは どんぐりを <a>こ ひろいました。', 'これは {妹|いもうと}より <b>こ おおいです。'], '{妹|いもうと}は ' + NAN + 'こ ひろいましたか？', '24,6 32,8 41,13 36,19 53,17'),
    S('b4-8', 'enpitsu', '+', 'sum', '本', ['わたしは えんぴつを <a>本 もっています。', 'これは {姉|あね}より <b>本 すくないです。'], '{姉|あね}は ' + NAN + '本 もっていますか？', '12,5 18,7 15,8 24,9 27,16'),
    S('b4-9', 'kingyo', '+', 'sum', 'ひき', ['金ぎょが およいで いました。', '<b>ひき すくったら、のこりが <a>ひきに なりました。'], 'はじめに ' + NAN + 'びき いましたか？', '24,8 35,17 46,25 29,14 38,27'),
    /* レベル5：2回計算する */
    S('b5-1', 'ame', '+-', 'two', 'こ', ['あめを <a>こ もっています。', '<b>こ もらって、<c>こ {食|た}べました。'], '今は ' + NAN + 'こですか？', '12,9,5 8,7,6 15,8,9 20,6,7 18,12,10'),
    S('b5-2', 'bus', '-+', 'two', '人', ['バスに <a>人 のっています。', '<b>人 おりて、<c>人 のって きました。'], '今は ' + NAN + '人ですか？', '23,8,5 30,12,9 18,6,10 25,9,7 34,15,11'),
    S('b5-3', 'hana', '++', 'two', '本', ['赤い花が <a>本、白い花が <b>本、{黄色|きいろ}い 花が <c>本 さいています。'], 'ぜんぶで ' + NAN + '本ですか？', '8,6,4 12,9,7 15,8,5 14,16,9 20,13,8'),
    S('b5-4', 'okane', '--', 'two', '円', ['<a>円 もっています。', '<b>円の ノートと <c>円の けしゴムを {買|か}いました。'], 'のこりは ' + NAN + '円ですか？', '100,50,30 90,45,25 150,80,40 120,60,35 180,95,50'),
    S('b5-5', 'pan', '×+', 'two', 'こ', ['1ふくろに <a>こ 入った パンが <b>ふくろと、ばらの パンが <c>こ あります。'], 'パンは ぜんぶで ' + NAN + 'こですか？', '4,3,5 6,4,3 5,6,4 3,8,6 7,5,9'),
    S('b5-6', 'ichigo', '×-', 'two', 'こ', ['いちごを <a>こずつ <b>まいの おさらに のせました。', 'そのうち <c>こ {食|た}べました。'], 'のこりは ' + NAN + 'こですか？', '5,4,6 6,3,7 4,7,9 8,4,5 7,6,8'),
    S('b5-7', 'kouen', '+-', 'two', '人', ['こうえんに 子どもが <a>人 います。', '<b>人 {来|き}て、<c>人 かえりました。'], '今は ' + NAN + '人ですか？', '14,7,9 16,8,5 21,12,8 25,9,16 19,15,6'),
    S('b5-8', 'origami', '--', 'two', 'まい', ['おり{紙|がみ}が <a>まい あります。', 'つるに <b>まい、ふねに <c>まい つかいました。'], 'のこりは ' + NAN + 'まいですか？', '30,12,8 45,18,9 50,24,16 62,25,17 38,14,15'),
    S('b5-9', 'kukkii', '×+', 'two', 'こ', ['クッキーを <a>こずつ <b>人に くばったら、<c>こ あまりました。'], 'クッキーは ぜんぶで ' + NAN + 'こ ありましたか？', '3,6,4 5,5,3 4,8,2 6,7,5 2,9,7')
  ];
  // 2年生の漢字には ふりがな（来る・行く・買う・今・台・作る）
  STORIES.forEach(function (s) {
    function r(t) {
      return t.replace(/^あとから <b>人 来ました/, 'あとから <b>人 {来|き}ました').replace('買いものに 行きました', '{買|か}いものに {行|い}きました')
        .replace(/^今は/, '{今|いま}は').replace('を 作る', 'を {作|つく}る').replace(/(<[ab]>|1|\{何\|なん\})台/g, '$1{台|だい}');
    }
    s.lines = s.lines.map(r); s.ask = r(s.ask);
  });

  function lvOf(l) { return Math.max(1, Math.min(MAX_LEVEL, Number(l) || 1)); }
  function storyOf(id) { return STORIES.filter(function (s) { return s.id === id; })[0] || null; }
  function idsFor(level) {
    var out = [];
    STORIES.forEach(function (s) { if (s.lv === lvOf(level)) s.nums.forEach(function (n, i) { out.push(s.id + ':' + i); }); });
    return out;
  }
  function calc(nums, ops) {
    return ops.split('').reduce(function (v, o, i) { var n = nums[i + 1]; return o === '+' ? v + n : o === '-' ? v - n : v * n; }, nums[0]);
  }
  // 「ひき」は 前の数で 読みが変わる（3びき・6ぴき）
  function hiki(t) { return t.replace(/([0-9])ひき/g, function (m, d) { return d + (d === '3' ? 'びき' : '1680'.indexOf(d) >= 0 ? 'ぴき' : 'ひき'); }); }
  function fill(t, nums) { return hiki(t.replace(/<([abc])>/g, function (m, k) { return nums['abc'.indexOf(k)]; })); }
  function makeQuestion(id) {
    var p = String(id).split(':'), s = storyOf(p[0]), nums = s.nums[Number(p[1])];
    return { id: String(id), level: s.lv, art: s.art, ops: s.ops, tape: s.tape, unit: s.u, nums: nums, answer: calc(nums, s.ops),
      lines: s.lines.map(function (t) { return fill(t, nums); }), ask: s.ask };
  }
  function pickQuestion(opts, rng) {
    opts = opts || {};
    var last = String(opts.lastId || '').split(':')[0];
    var used = opts.used || {};
    var ids = idsFor(opts.level).filter(function (id) { var k = id.split(':')[0]; return k !== last && !used[k]; });
    if (!ids.length) ids = idsFor(opts.level).filter(function (id) { return id.split(':')[0] !== last; });
    return makeQuestion(C.adaptive.pickWeighted(ids, opts.missCounts || {}, rng || Math.random) || ids[0]);
  }

  /* ---------- 式 ---------- */
  var OP = { '+': '＋', '-': '−', '×': '×' };
  function exprText(q) { return q.ops.split('').reduce(function (t, o, i) { return t + ' ' + OP[o] + ' ' + q.nums[i + 1]; }, String(q.nums[0])); }
  function choicesOf(q, rng) {
    var list = [{ text: exprText(q), ok: true }], n = q.nums, cands;
    if (q.ops.length === 1) cands = ['+', '-', '×'].map(function (o) { return { ops: o, nums: o === '-' && n[0] < n[1] ? [n[1], n[0]] : n }; });
    else cands = shuffle((q.ops.charAt(0) === '×' ? ['×+', '×-', '++'] : ['++', '+-', '-+', '--']).map(function (o) { return { ops: o, nums: n }; }), rng).concat({ ops: '×+', nums: n });   // 最後は、引けない数の組の ための予備
    cands.forEach(function (c) {
      if (list.length < 3 && c.ops !== q.ops && calc(c.nums, c.ops) >= 0 && calc(c.nums.slice(0, 2), c.ops.charAt(0)) >= 0) list.push({ text: exprText(c), ok: false });
    });
    return shuffle(list, rng);
  }
  function shuffle(a, rng) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor((rng || Math.random)() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------- テープの図：rows = [{ segs: [{ len, label, kind }], total }]（total は 全体の長さの かっこ） ---------- */
  function tapeOf(q, reveal) {
    var n = q.nums, ans = q.answer, x = reveal ? String(ans) : '?';
    function seg(len, label, kind) { return { len: len, label: String(label), kind: kind || 'a' }; }
    if (q.tape === 'sum') return [{ segs: [seg(n[0], n[0]), seg(n[1], n[1], 'b')], total: x }];
    if (q.tape === 'rest') return [{ segs: [seg(n[1], n[1], 'b'), seg(ans, x, 'q')], total: String(n[0]) }];
    if (q.tape === 'diff') return [{ segs: [seg(n[0], n[0])], total: '' }, { segs: [seg(n[1], n[1], 'b'), seg(ans, x, 'q')], total: '' }];
    var i, segs = [];
    if (q.tape === 'times') {
      for (i = 0; i < n[1]; i++) segs.push(seg(n[0], n[0]));
      return [{ segs: segs, total: x }];
    }
    if (q.ops === '++') return [{ segs: [seg(n[0], n[0]), seg(n[1], n[1], 'b'), seg(n[2], n[2], 'c')], total: x }];
    if (q.ops === '--') return [{ segs: [seg(n[1], n[1], 'b'), seg(n[2], n[2], 'c'), seg(ans, x, 'q')], total: String(n[0]) }];
    if (q.ops === '+-') return [{ segs: [seg(n[0], n[0]), seg(n[1], n[1], 'b')], total: '' }, { segs: [seg(n[2], n[2], 'c'), seg(ans, x, 'q')], total: '' }];
    if (q.ops === '-+') return [{ segs: [seg(n[0] - n[1], ' '), seg(n[1], n[1], 'b')], total: String(n[0]) }, { segs: [seg(n[0] - n[1], ' '), seg(n[2], n[2], 'c')], total: x }];
    for (i = 0; i < n[1]; i++) segs.push(seg(n[0], n[0]));
    if (q.ops === '×+') { segs.push(seg(n[2], n[2], 'c')); return [{ segs: segs, total: x }]; }
    return [{ segs: segs, total: '' }, { segs: [seg(n[2], n[2], 'c'), seg(ans, x, 'q')], total: '' }];
  }

  /* ---------- 判定 ---------- */
  function newAttempt() { return { tries: 0 }; }
  function submitExpr(a, ok) { if (ok) return 'correct'; a.tries++; return a.tries >= 2 ? 'reveal' : 'retry'; }
  function submitAns(a, q, input) {
    if (String(input) === '') return 'empty';
    return submitExpr(a, /^[0-9]{1,4}$/.test(String(input)) && Number(input) === q.answer);
  }

  /* ---------- 声 ---------- */
  function speakText(q) { return q.lines.concat([q.ask]).join('｜'); }
  function answerText(q) { return 'こたえは｜' + hiki(q.answer + q.unit) + '｜だよ。｜つぎは できるよ！'; }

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

  C.bunsho = {
    AREA: AREA, MAX_LEVEL: MAX_LEVEL, ROUND_SIZE: ROUND_SIZE, STAR_EVERY: STAR_EVERY, MAX_DIGITS: MAX_DIGITS,
    TEXT: TEXT, LEVEL_SUB: LEVEL_SUB, STORIES: STORIES,
    idsFor: idsFor, makeQuestion: makeQuestion, pickQuestion: pickQuestion, exprText: exprText, choicesOf: choicesOf, tapeOf: tapeOf,
    newAttempt: newAttempt, submitExpr: submitExpr, submitAns: submitAns, speakText: speakText, hiki: hiki, answerText: answerText, progressFromLogs: progressFromLogs
  };
})();
