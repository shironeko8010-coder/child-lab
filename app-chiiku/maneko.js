/* まねっこ（どうぶつの がっきたい）。Chiid.maneko
   どうぶつが 順に 跳ねて 音を 鳴らす お手本を、同じ 順番で 押す。レベル1〜5。
   園児が見る文字は、ひらがなと数字だけ。通信は行わない。設計書：docs/superpowers/specs/2026-12-05-chiiku-maneko-design.md
   画面の部品は game.js が Chiid.chiikuUi として渡す（読み込み順：game.js のあと）。 */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var AREA = 'maneko';
  var MAX_LEVEL = 5;
  // n：どうぶつの数（前から n ひき）、start：はじめの ながさ、goal：目標の ながさ、ms：お手本の 1音の 間
  var LEVELS = [
    { n: 3, start: 1, goal: 3, ms: 900 }, { n: 4, start: 2, goal: 4, ms: 900 }, { n: 4, start: 2, goal: 5, ms: 750 },
    { n: 5, start: 3, goal: 6, ms: 750 }, { n: 5, start: 3, goal: 7, ms: 600 }
  ];
  // 左から 低い音 → 高い音（ペンタトニック）。音の 高さ ごとに 3びき、1回ごとに 1ぴきずつ えらぶ（2026-12-09）。
  // 音は どうぶつごとの 楽器（shared/maneko-sounds.js）
  function A(id, name, note) { return { id: id, name: name, note: note }; }
  var SLOTS = [
    [A('zou', 'ぞう', 'C4'), A('kuma', 'くま', 'C4'), A('buta', 'ぶた', 'C4')],
    [A('inu', 'いぬ', 'D4'), A('kitsune', 'きつね', 'D4'), A('hitsuji', 'ひつじ', 'D4')],
    [A('neko', 'ねこ', 'E4'), A('risu', 'りす', 'E4'), A('pengin', 'ぺんぎん', 'E4')],
    [A('usagi', 'うさぎ', 'G4'), A('kotori', 'ことり', 'G4'), A('azarashi', 'あざらし', 'G4')],
    [A('kaeru', 'かえる', 'A4'), A('fukurou', 'ふくろう', 'A4'), A('iruka', 'いるか', 'A4')]
  ];
  function pickAnimals(rng) {
    rng = rng || Math.random;
    return SLOTS.map(function (s) { return s[Math.min(s.length - 1, Math.floor(rng() * s.length))]; });
  }
  var TEXT = {
    choose: 'どれに する？', listen: 'よく きいてね', go: 'どうぞ', ok: 'せいかい！',
    retry: 'もういっかい きいてね', reward: 'すごい！ ぜんぶ まねできたね'
  };

  function lv(level) { return Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1)); }

  // 目標の ながさぶんの 順番。同じ どうぶつが 3回 続かない（はじめの ながさ〜は この 前から 使う）
  function makeSeq(level, rng) {
    rng = rng || Math.random;
    var L = LEVELS[lv(level) - 1], q = [];
    while (q.length < L.goal) {
      var v = Math.floor(rng() * L.n);
      var k = q.length;
      if (k >= 2 && q[k - 1] === v && q[k - 2] === v) continue;
      q.push(v);
    }
    return q;
  }
  function isCorrect(misses) { return misses <= 1; }

  // 記録から いまの レベル（きおく と 同じ 決め方）
  function progressFromLogs(logs) {
    var res = { level: 1, recent: [] };
    var mine = (logs || []).filter(function (e) { return e && e.area === AREA; });
    if (mine.length) {
      res.level = lv(mine[mine.length - 1].level);
      var run = [];
      for (var i = mine.length - 1; i >= 0 && Number(mine[i].level) === res.level; i--) run.unshift(!!mine[i].correct);
      res.recent = run.slice(-5);
      var nl = C.adaptive.nextLevel(res.recent, res.level, MAX_LEVEL);
      if (nl !== res.level) { res.level = nl; res.recent = []; }
    }
    return res;
  }

  /* ==================== 画面 ==================== */
  // 声の あとの あき（ms）。次へは 声が おわってから 進む（声が 途中で 切れないように）
  var GAP_OK = 300, GAP_GOAL = 400, GAP_MISS = 350, OOPS_AFTER = 300, GO_AFTER = 350, LISTEN_GAP = 350;
  var st = null;   // { profileId, level, recent, autoLevel, phase, seq, len, pos, misses, lenMisses, hint, pending, sid, dom }

  function U() { return C.chiikuUi; }
  function hasApp() { return !!document.getElementById('app'); }   // テストのページには無い：描かずに状態だけ動く
  function onScreen() { var ui = U(); return st && (!hasApp() || !ui.screenId || ui.screenId() === st.sid); }
  function say(text) { if (st && st.dom && st.dom.bub) st.dom.bub.textContent = text; try { if (hasApp()) U().speak(text); } catch (e) {} }
  function play(name) { try { if (hasApp()) U().play(name); } catch (e) {} }
  function note(i, ms) { try { if (hasApp()) C.sfx.note(i, ms / 1000, st.animals[i].id); } catch (e) {} }
  function isOver() { try { return C.timer.isOver(st.profileId); } catch (e) { return false; } }
  function flush() { if (!st || !st.pending) return; var f = st.pending; st.pending = null; f(); }
  function soon(fn, ms) { if (hasApp()) U().later(function () { if (onScreen()) fn(); }, ms); }   // 見た目・音だけ（状態は 変えない）
  function L() { return LEVELS[st.level - 1]; }
  function imgSrc(id) { return 'img/maneko/' + id + '.jpg'; }

  // level をわたすと そのレベルで すぐ始める。わたさないときは 画面では「どれに する？」、テスト（画面なし）では 記録の レベル
  function start(profileId, level) {
    st = { profileId: profileId, level: 1, recent: [], phase: 'loading' };
    var ui = U();
    var sid = (hasApp() && ui.screenId) ? ui.screenId() : null;
    var ask = level === undefined && hasApp();
    return Promise.resolve()
      .then(function () { return C.storage.getLogs(profileId); })
      .then(function (logs) { return logs || []; }, function () { return []; })
      .then(function (logs) {
        var p = progressFromLogs(logs);
        st.level = p.level; st.recent = p.recent; st.autoLevel = p.level;
        if (sid !== null && ui.screenId() !== sid) return;
        if (ask) { showChoose(); return; }
        if (level !== undefined && level !== 'auto') { st.level = lv(level); st.recent = []; }
        newRound();
      });
  }
  function choose(level) {
    if (!st || st.phase !== 'choose') return;
    if (level !== 'auto') { st.level = lv(level); st.recent = []; }
    newRound();
  }

  /* ---------- どれに する？ ---------- */
  function showChoose() {
    st.phase = 'choose';
    var ui = U();
    var app = ui.newScreen('maneko-choose');
    st.sid = ui.screenId ? ui.screenId() : null;
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'mn-ch-body');
    body.appendChild(ui.el('p', 'mn-ch-title', TEXT.choose));
    var row = ui.el('div', 'mn-ch-row');
    function btn(label, n, cls, level) {
      var b = ui.button('mn-ch ' + cls, function () { if (st.phase !== 'choose') return; ui.play('tap'); choose(level); });
      b.setAttribute('aria-label', label);
      b.appendChild(ui.el('span', 'mn-ch-main', label));
      var dots = ui.el('span', 'mn-ch-dots');
      if (n) for (var i = 0; i < n; i++) dots.appendChild(ui.el('span', 'mn-ch-dot a' + i));
      else dots.textContent = '▶';
      b.appendChild(dots);
      row.appendChild(b);
    }
    btn('つづき', 0, 'mn-ch-auto', 'auto');
    LEVELS.forEach(function (x, i) { btn(String(i + 1), x.n, 'mn-ch-lv' + (i + 1 === st.autoLevel ? ' now' : ''), i + 1); });
    body.appendChild(row);
    app.appendChild(body);
    ui.speak(TEXT.choose);
  }

  /* ---------- 1回（はじめの ながさ → 目標の ながさ） ---------- */
  function newRound() {
    if (isOver()) { st.phase = 'rest'; if (hasApp()) U().showRest(); return; }
    st.animals = pickAnimals(); st.seq = makeSeq(st.level); st.len = L().start; st.pos = 0; st.misses = 0; st.lenMisses = 0; st.hint = -1;
    st.pending = null; st.dom = null; st.logged = false;
    if (hasApp()) build();
    demo();
  }
  function build() {
    var ui = U();
    var app = ui.newScreen('maneko');
    st.sid = ui.screenId ? ui.screenId() : null;
    try { C.sfx.holdDuck(true); C.sfx.preloadNotes(); } catch (e) {}   // 楽器の 録音を 先に 用意する
    var bar = ui.topBar({ home: true });
    var rb = ui.button('icon-btn mn-replay', function () { replay(); });   // もういちど きく
    rb.setAttribute('aria-label', 'もういちど きく');
    rb.appendChild(ui.svg('<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M30 8c-8 0-14 6-14 14 0 4 2 6 4 8s3 4 3 7c0 3 2 5 5 5s5-2 5-5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M24 22a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'));
    if (bar.firstChild) bar.firstChild.appendChild(rb);
    app.appendChild(bar);
    var body = ui.el('div', 'mn-body lv' + st.level);
    var stage = ui.el('div', 'mn-stage');
    var girl = ui.el('div', 'mn-girl');
    girl.appendChild(girlNode(false));
    stage.appendChild(girl);
    var talk = ui.el('div', 'mn-talk');
    var bub = ui.el('div', 'bubble mn-bub', '');
    talk.appendChild(bub);
    var dots = ui.el('div', 'mn-dots');
    stage.appendChild(talk);
    talk.appendChild(dots);
    body.appendChild(stage);
    var row = ui.el('div', 'mn-row n' + L().n);
    var btns = [];
    for (var i = 0; i < L().n; i++) {
      (function (i) {
        var b = ui.button('mn-ani a' + i, function () { press(i); });
        b.setAttribute('aria-label', st.animals[i].name);
        b.appendChild(animalNode(i));
        row.appendChild(b);
        btns.push(b);
      })(i);
    }
    body.appendChild(row);
    app.appendChild(body);
    st.dom = { bub: bub, dots: dots, girl: girl, btns: btns, replay: rb };
  }
  // 絵（Figma で 作った jpg）
  function animalNode(i) {
    var w = U().el('span', 'mn-pic');
    var img = new Image(); img.alt = ''; img.src = imgSrc(st.animals[i].id); img.draggable = false;
    w.appendChild(img);
    return w;
  }
  function girlNode(wave) {
    var img = new Image(); img.alt = ''; img.draggable = false; img.className = 'mn-girl-img';
    img.src = 'img/maneko/' + (wave ? 'girl-wave' : 'girl') + '.jpg';
    return img;
  }
  function paint() {
    if (!st.dom) return;
    var d = st.dom, ui = U(), goal = L().goal;
    d.dots.innerHTML = '';
    for (var k = 0; k < goal; k++) {
      var cls = 'mn-dot' + (k < st.len ? ' on' : '') + (st.phase === 'input' && k < st.pos ? ' done' : '');
      d.dots.appendChild(ui.el('span', cls));
    }
    d.btns.forEach(function (b, i) { b.classList.toggle('hint', st.phase === 'input' && st.hint === i); });
    d.btns.forEach(function (b) { b.classList.toggle('wait', st.phase !== 'input'); });
    d.replay.disabled = st.phase !== 'input';
  }
  function hop(i) {
    if (!st.dom) return;
    var b = st.dom.btns[i];
    if (!b) return;
    b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
    soon(function () { b.classList.remove('hop'); }, 480);
  }
  function wave(on) {
    if (!st.dom) return;
    st.dom.girl.innerHTML = ''; st.dom.girl.appendChild(girlNode(on));
  }

  // 声を 出す（ふきだしにも）。おわると とける Promise
  function speakP(text) {
    if (st.dom && st.dom.bub) st.dom.bub.textContent = text;
    if (!hasApp()) return Promise.resolve();
    try { return Promise.resolve(U().speak(text)); } catch (e) { return Promise.resolve(); }
  }
  // startMs あとに 声を 出し、おわってから gapMs あけて fn。テスト（画面なし）では 待ちに 入れるだけで、_flush で 進む
  function afterVoice(text, startMs, gapMs, fn) {
    st.pending = fn;
    if (!hasApp()) return;
    soon(function () {
      speakP(text).then(function () {
        if (!onScreen() || st.pending !== fn) return;
        U().later(function () { if (st && st.pending === fn) flush(); }, gapMs);
      });
    }, startMs);
  }

  // お手本：「よく きいてね」が おわってから 1ぴきずつ 跳ねて 鳴る → 「どうぞ」
  function demo() {
    st.phase = 'demo'; st.pos = 0;
    var ms = L().ms, seq = st.seq.slice(0, st.len);
    var end = function () {
      st.phase = 'input'; st.pos = 0;
      st.hint = st.lenMisses >= 2 ? st.seq[0] : -1;
      wave(false);
      paint();
      soon(function () { if (st.phase === 'input') say(TEXT.go); }, GO_AFTER);
    };
    st.pending = end;
    wave(true);
    paint();
    if (!hasApp()) return;
    speakP(TEXT.listen).then(function () {
      if (!onScreen() || st.pending !== end) return;
      seq.forEach(function (a, k) {
        U().later(function () { if (st.pending === end) { hop(a); note(a, ms * 0.8); } }, LISTEN_GAP + k * ms);
      });
      U().later(function () { if (st.pending === end) flush(); }, LISTEN_GAP + seq.length * ms + 150);
    });
  }
  function press(i) {
    if (!st || st.phase !== 'input' || !onScreen()) return;
    hop(i); note(i, 450);
    if (i === st.seq[st.pos]) {
      st.pos++;
      if (st.hint >= 0) st.hint = st.pos < st.len ? st.seq[st.pos] : -1;
      if (st.pos < st.len) { paint(); return; }
      st.phase = 'wait'; st.hint = -1;
      paint();
      soon(function () { play('correct'); }, 250);
      if (st.len >= L().goal) { finish(); afterVoice(TEXT.ok, 650, GAP_GOAL, showReward); return; }
      afterVoice(TEXT.ok, 650, GAP_OK, function () { st.len++; st.lenMisses = 0; st.hint = -1; demo(); });
    } else {
      st.phase = 'wait'; st.misses++; st.lenMisses++; st.hint = -1;
      paint();
      soon(function () { play('oops'); }, OOPS_AFTER);
      afterVoice(TEXT.retry, OOPS_AFTER + 450, GAP_MISS, demo);
    }
  }
  function replay() {
    if (!st || st.phase !== 'input' || !onScreen()) return;
    play('tap');
    demo();
  }
  function finish() {
    if (st.logged) return;
    st.logged = true;
    var correct = isCorrect(st.misses);
    try {
      var p = C.storage.logAnswer({ profileId: st.profileId, area: AREA, itemId: 'lv' + st.level, correct: correct, level: st.level });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 保存できなくても続ける */ }
    st.recent.push(correct);
    var nl = C.adaptive.nextLevel(st.recent, st.level, MAX_LEVEL);
    if (nl !== st.level) { st.level = nl; st.recent = []; }
  }
  // ごほうびの「つぎへ」：新しい 1回（1日の 目安を こえていたら ここで お休み）
  function again() {
    if (!st || st.phase !== 'reward') return;
    newRound();
  }
  function showReward() {
    st.phase = 'reward';
    if (!hasApp()) return;
    var ui = U();
    var app = ui.newScreen('reward');
    st.sid = ui.screenId ? ui.screenId() : null;
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'reward-body');
    var stars = ui.el('div', 'stars');
    for (var i = 0; i < 3; i++) stars.appendChild(ui.svg(ui.STAR, 'reward-star s' + i));
    body.appendChild(stars);
    var row = ui.el('div', 'reward-row');
    row.appendChild(ui.chara('happy'));
    var info = ui.el('div', 'reward-info');
    info.appendChild(ui.el('p', 'reward-msg', 'すごい！'));
    var next = ui.button('btn-big btn-next', function () {
      if (next.disabled) return;
      next.disabled = true;
      ui.play('tap');
      again();
    });
    next.setAttribute('aria-label', 'つぎへ');
    next.appendChild(ui.svg(ui.ICO.next));
    next.appendChild(ui.el('span', null, 'つぎへ'));
    info.appendChild(next);
    row.appendChild(info);
    body.appendChild(row);
    app.appendChild(body);
    ui.play('star');
    ui.speak(TEXT.reward);
  }

  function state() {
    if (!st) return null;
    return { animals: (st.animals || []).map(function (a) { return a.id; }), phase: st.phase, level: st.level, seq: (st.seq || []).slice(), len: st.len, pos: st.pos, misses: st.misses, lenMisses: st.lenMisses, hint: st.hint };
  }

  C.maneko = {
    AREA: AREA, MAX_LEVEL: MAX_LEVEL, LEVELS: LEVELS, SLOTS: SLOTS, TEXT: TEXT,
    makeSeq: makeSeq, pickAnimals: pickAnimals, isCorrect: isCorrect, progressFromLogs: progressFromLogs, imgSrc: imgSrc,
    start: start,
    // テスト用
    _state: state, _choose: choose, _press: function (i) { press(i); }, _replay: function () { replay(); },
    _flush: flush, _again: again, _newRound: function () { newRound(); }
  };
})();
