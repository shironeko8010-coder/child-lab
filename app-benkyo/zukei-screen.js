/* ずけいの画面。Chiid.benkyo.zukeiScreen
   どれに する？（つづき・レベル1〜7）→ 10問 → ごほうび。流れは 時こくと時間（jikan-screen.js）と同じ。
   出題・判定・文は Chiid.zukei（subjects/zukei.js）、形の絵は Chiid.zukeiArt（zukei-art.js）、部品は Chiid.benkyo.ui（main.js）。
   答え方：ボタン（なかま・名前）／1つタッチ（直線・ひらいた図）／ぜんぶタッチ→こたえる（さがす・直角）／数字ボタン／点をつなぐ（かく）。
   記録は1問1件：1回目で正解なら true。2回目のまちがいで答えを見せる。#app が無いとき（テスト）は描画せず、状態だけを動かす。
   設計書：docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});
  var B = (C.benkyo = C.benkyo || {});

  var WAIT_CORRECT = 1300, WAIT_REVEAL = 4200;
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  var MSG_RETRY = 'もう{一回|いっかい} やってみよう！';
  var UNIT_SHOWN = { '本': '本', 'こ': 'こ', 'つ': 'つ', 'cm': 'cm' };

  var st = null, view = null, pendingFn = null, pendSeq = 0;

  function Z() { return C.zukei; }
  function U() { return B.ui; }
  function drawing() { return !!(B.ui && B.ui.hasApp && B.ui.hasApp()); }
  function play(name) { if (drawing()) U().play(name); }
  function speak(text) { if (drawing()) U().speak(text); }
  function isMulti(q) { return q.kind === 'pick' || q.kind === 'kaku'; }
  function isTap1(q) { return q.kind === 'line' || q.kind === 'net'; }
  function isNum(q) { return q.boxes.length > 0; }

  /* ---------- 開く ---------- */
  function show(ctx) {
    ctx = ctx || {};
    var pid = ctx.profileId || (B.ui && B.ui.profileId && B.ui.profileId());
    var run = st = {
      profileId: pid, level: 1, autoLevel: 1, recent: [], missCounts: {}, kindCounts: {},
      q: null, attempt: null, nums: [], selected: [], input: null, picked: '', tried: [], revealed: false, lastId: null,
      solved: 0, stars: 0, phase: 'loading', message: '', rng: ctx.rng || Math.random
    };
    pendingFn = null; view = null;
    var sid = B.ui && B.ui.screenId ? B.ui.screenId() : null;
    var ask = ctx.level === undefined && drawing();
    return Promise.resolve()
      .then(function () { return C.storage.getLogs(pid); })
      .then(function (logs) { return logs || []; }, function () { return []; })
      .then(function (logs) {
        if (st !== run) return;
        if (sid !== null && B.ui.screenId() !== sid) { st = null; return; }
        var p = Z().progressFromLogs(logs);
        st.level = st.autoLevel = p.level; st.recent = p.recent; st.missCounts = p.missCounts;
        if (ask) { showChoose(); return; }
        if (ctx.level !== undefined) setLevel(ctx.level);
        startRound();
      });
  }
  function setLevel(level) {
    if (level === 'auto') return;
    st.level = Math.max(1, Math.min(Z().MAX_LEVEL, Number(level) || 1));
    st.recent = [];
  }
  function choose(level) {
    if (!st || st.phase !== 'choose') return;
    setLevel(level);
    startRound();
  }
  function startRound() {
    st.solved = 0; st.stars = 0; st.kindCounts = {};
    pendingFn = null;
    if (restNow()) return;
    buildScreen();
    nextQuestion();
  }
  function clearAnswer() {
    var q = st.q;
    st.nums = q.boxes.map(function () { return ''; });
    st.selected = [];
    st.input = q.kind === 'draw' ? { pts: [], closed: false } : null;
    st.picked = '';
  }
  function nextQuestion() {
    var q = st.q = Z().pickQuestion({ level: st.level, missCounts: st.missCounts, lastId: st.lastId, kindCounts: st.kindCounts }, st.rng);
    st.lastId = q.id;
    st.kindCounts[q.kind] = (st.kindCounts[q.kind] || 0) + 1;
    st.attempt = Z().newAttempt();
    clearAnswer();
    st.tried = []; st.revealed = false;
    st.phase = 'question'; st.message = '';
    paint();
    speak(Z().speakText(q));
  }

  /* ---------- 入力 ---------- */
  function asking() { return !!st && st.phase === 'question'; }
  function press(key) {
    if (!asking() || !isNum(st.q)) return;
    if (key === 'ok') { judge(st.nums.slice()); return; }
    var cur = st.nums[0] || '';
    if (/^[0-9]$/.test(key)) {
      if (cur.length >= Z().MAX_DIGITS) return;
      st.nums[0] = cur + key;
    } else if (key === 'del') {
      if (cur === '') return;
      st.nums[0] = cur.slice(0, -1);
    } else return;
    play('tap'); paint();
  }
  function pick(v) {
    if (!asking() || !st.q.choices || st.q.choices.indexOf(v) < 0 || st.tried.indexOf(v) >= 0) return;
    st.picked = v;
    judge(v);
  }
  function tap(i) {
    if (!asking()) return;
    var q = st.q;
    i = Number(i);
    if (!(i >= 0 && i < q.targets)) return;
    if (isTap1(q)) { if (st.tried.indexOf(i) >= 0) return; st.selected = [i]; judge(i); return; }
    if (!isMulti(q)) return;
    var k = st.selected.indexOf(i);
    if (k >= 0) st.selected.splice(k, 1); else st.selected.push(i);
    play('tap'); paint();
  }
  function dot(x, y) {
    if (!asking() || st.q.kind !== 'draw') return;
    x = Number(x); y = Number(y);
    if (!(x >= 0 && x < st.q.show.cols && y >= 0 && y < st.q.show.rows)) return;
    var next = Z().addDot(st.input, x, y);
    if (next === st.input) return;
    st.input = next;
    play(next.closed ? 'pop' : 'tap'); paint();
  }
  function undo() {
    if (!asking() || st.q.kind !== 'draw') return;
    st.input = { pts: [], closed: false };
    play('tap'); paint();
  }
  function ok() {
    if (!asking()) return;
    var q = st.q;
    if (q.kind === 'draw') judge(st.input);
    else if (isMulti(q)) judge(st.selected.slice());
    else if (isNum(q)) judge(st.nums.slice());
  }

  function judge(input) {
    var q = st.q, r = Z().submit(st.attempt, q, input);
    if (r.kind === 'empty') { if (isTap1(q)) st.selected = []; play('tap'); paint(); return; }
    if (r.kind === 'correct') {
      st.message = '正かい！';
      play('correct');
      finish(st.attempt.tries === 0);
      speak('せいかい！');
      wait(WAIT_CORRECT);
    } else if (r.kind === 'retry') {
      if (q.choices) st.tried.push(st.picked);
      if (isTap1(q)) st.tried.push(input);
      var sqHint = q.kind === 'name' && q.answer[0] === Z().NAMES.square && st.picked === Z().NAMES.rect;
      clearAnswer();
      st.message = MSG_RETRY + (sqHint ? ' ' + Z().hintText(q) : '');
      play('oops'); paint();
      speak('もういっかい、やってみよう！' + (sqHint ? '｜' + Z().TEXT.sqHint : ''));
    } else {
      st.revealed = true;
      if (isNum(q)) st.nums = [String(q.answer[0])];
      if (isMulti(q)) st.selected = [];
      st.message = q.kind === 'draw' ? '{答|こた}えの れいを かいたよ。'
        : '{答|こた}えは ' + Z().answerShown(q) + ' だよ。' + (Z().hintText(q) ? ' ' + Z().hintText(q) : '');
      play('oops');
      finish(false);
      speak(Z().answerText(q));
      wait(WAIT_REVEAL);
    }
  }
  function finish(correct) {
    var q = st.q;
    try {
      var p = C.storage.logAnswer({ profileId: st.profileId, area: Z().AREA, itemId: q.id, correct: correct, level: st.level });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 保存できなくても続ける */ }
    if (!correct) st.missCounts[q.id] = (st.missCounts[q.id] || 0) + 1;
    st.recent.push(correct);
    var nl = C.adaptive.nextLevel(st.recent, st.level, Z().MAX_LEVEL);
    if (nl !== st.level) { st.level = nl; st.recent = []; }
    st.solved++;
    st.phase = 'feedback';
    if (st.solved % Z().STAR_EVERY === 0) {
      st.stars++;
      if (drawing()) U().later(function () { play('star'); }, 450);
    }
    paint();
  }

  /* ---------- 次へ ---------- */
  function wait(ms) {
    pendingFn = goNext;
    var my = ++pendSeq;
    if (drawing()) U().later(function () { if (my === pendSeq) flush(); }, ms);
  }
  function flush() { if (!pendingFn) return; var f = pendingFn; pendingFn = null; pendSeq++; f(); }
  function goNext() {
    if (st.solved >= Z().ROUND_SIZE) { showReward(); return; }
    if (restNow()) return;
    nextQuestion();
  }
  function restNow() {
    var over = false;
    try { over = typeof B.checkRest === 'function' && B.checkRest(); } catch (e) { over = false; }
    if (over) { st.phase = 'rest'; view = null; }
    return over;
  }

  /* ---------- どれに する？ ---------- */
  function showChoose() {
    st.phase = 'choose';
    var ui = U();
    var app = ui.newScreen('zukei-choose');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'pg-ch-body');
    body.appendChild(ui.el('p', 'pg-ch-title', Z().TEXT.choose));
    var row = ui.el('div', 'pg-ch-row');
    function btn(main, sub, cls, level) {
      var b = ui.button('pg-ch ' + cls, function () { if (st.phase !== 'choose') return; ui.play('tap'); choose(level); });
      b.setAttribute('aria-label', main);
      b.appendChild(ui.el('span', 'pg-ch-main', main));
      b.appendChild(ui.elR('span', 'pg-ch-sub', sub));
      row.appendChild(b);
    }
    btn('つづき', '▶', 'pg-ch-auto', 'auto');
    [1, 2, 3, 4, 5, 6, 7].forEach(function (n) { btn('レベル ' + n, Z().LEVEL_SUB[n], 'pg-ch-lv' + (n === 7 ? ' zkei-ch-3' : '') + (n === st.autoLevel ? ' now' : ''), n); });
    body.appendChild(row);
    app.appendChild(body);
    ui.speak(Z().TEXT.choose);
  }

  /* ---------- 描画 ---------- */
  function buildScreen() {
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('zukei'), v = { qid: null, starsShown: -1, dots: [] };
    var bar = ui.topBar({ home: true });
    var right = bar.querySelector('.tb-right');
    var sp = ui.button('icon-btn', function () { if (st && st.q) { ui.play('tap'); ui.speak(Z().speakText(st.q)); } });
    sp.setAttribute('aria-label', 'もういちど きく');
    sp.appendChild(ui.svg(ui.ICO.speaker));
    if (right) right.insertBefore(sp, right.firstChild);
    var talk = ui.el('div', 'jk-talk');
    v.bub = ui.bubble(''); v.bub.classList.add('jk-bub');
    talk.appendChild(v.bub);
    bar.insertBefore(talk, bar.lastChild);
    app.appendChild(bar);

    var body = ui.el('div', 'jk-body zkei-body'), left = ui.el('div', 'jk-left'), side = ui.el('div', 'jk-side');
    v.pic = ui.el('div', 'jk-pic zkei-pic');
    v.pic.addEventListener('click', onPicTap);
    v.boxes = ui.el('div', 'ng-boxes jk-boxes');
    v.msg = ui.el('p', 'jk-msg');
    v.msg.setAttribute('aria-live', 'polite');
    var prog = ui.el('div', 'kk-prog'), dots = ui.el('div', 'kk-dots');
    for (var i = 0; i < Z().ROUND_SIZE; i++) { var d = ui.el('span', 'kk-dot'); v.dots.push(d); dots.appendChild(d); }
    v.stars = ui.el('div', 'kk-stars');
    prog.appendChild(dots); prog.appendChild(v.stars);
    [v.pic, v.boxes, v.msg, prog].forEach(function (e) { left.appendChild(e); });

    v.pad = ui.el('div', 'kk-pad');
    KEYS.forEach(function (k) {
      var b = ui.button('kk-key' + (k === 'del' ? ' del' : k === 'ok' ? ' ok' : ''), function () { onKey(k); });
      ui.fillR(b, k === 'del' ? 'けす' : k === 'ok' ? '{答|こた}える' : k);
      v.pad.appendChild(b);
    });
    v.ctl = ui.el('div', 'jk-ctl zkei-ctl');
    [v.pad, v.ctl].forEach(function (e) { side.appendChild(e); });
    body.appendChild(left); body.appendChild(side);
    app.appendChild(body);
    v.body = body;
    view = v;
  }
  function onKey(k) {
    if (pendingFn) { if (k === 'ok') flush(); return; }
    press(k);
  }
  function onPicTap(ev) {
    if (pendingFn) return;
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-i],[data-dot]') : null;
    if (!t) return;
    if (t.hasAttribute('data-dot')) { var p = t.getAttribute('data-dot').split(','); dot(p[0], p[1]); }
    else tap(t.getAttribute('data-i'));
  }
  function paintCtl(q) {
    var ui = U(), v = view;
    v.ctl.innerHTML = '';
    if (q.choices) {
      q.choices.forEach(function (c) {
        var b = ui.button('jk-btn jk-ap', function () { if (!pendingFn) pick(c); });
        ui.fillR(b, c);
        b.setAttribute('data-ap', c);
        v.ctl.appendChild(b);
      });
    } else if (q.kind === 'draw' || isMulti(q)) {
      if (q.kind === 'draw') {
        var u = ui.button('jk-btn zkei-undo', function () { if (!pendingFn) undo(); });
        ui.fillR(u, 'やりなおし');
        v.ctl.appendChild(u);
      }
      var o = ui.button('jk-btn jk-ok', function () { if (pendingFn) flush(); else ok(); });
      ui.fillR(o, '{答|こた}える');
      v.ctl.appendChild(o);
    }
  }
  function paint() {
    if (!view || !st || !st.q || !drawing()) return;
    var ui = U(), v = view, q = st.q;
    if (v.qid !== q.id) {
      v.qid = q.id;
      var mode = q.choices ? 'choice' : isNum(q) ? 'num' : isTap1(q) ? 'tap1' : 'act';
      v.body.className = 'jk-body zkei-body k-' + q.kind + ' m-' + mode;
      ui.fillR(v.bub, Z().promptText(q));
      paintCtl(q);
    }
    v.pic.innerHTML = C.zukeiArt.svg(q, { selected: st.selected, input: st.input, revealed: st.revealed, tried: isTap1(q) ? st.tried : [] });
    v.boxes.innerHTML = '';
    q.boxes.forEach(function (u, i) {
      var b = ui.button('ng-box on' + (st.nums[i] === '' ? ' empty' : '') +
        (st.revealed ? ' reveal' : '') + (st.phase === 'feedback' && !st.revealed ? ' right' : ''), function () {});
      b.textContent = st.nums[i] !== '' ? st.nums[i] : '?';
      b.setAttribute('aria-label', u + 'の はこ');
      v.boxes.appendChild(b);
      v.boxes.appendChild(ui.elR('span', 'ng-u', UNIT_SHOWN[u] || u));
    });
    Array.prototype.forEach.call(v.ctl.querySelectorAll('.jk-ap'), function (b) {
      var c = b.getAttribute('data-ap');
      b.classList.toggle('right', st.phase === 'feedback' && c === q.answer[0]);
      b.classList.toggle('tried', st.tried.indexOf(c) >= 0);
    });
    var okb = v.ctl.querySelector('.jk-ok');
    if (okb) okb.classList.toggle('is-off', asking() && Z().isEmpty(q, q.kind === 'draw' ? st.input : st.selected));
    ui.fillR(v.msg, st.message);
    v.msg.classList.toggle('good', st.phase === 'feedback' && !st.revealed);
    for (var i = 0; i < v.dots.length; i++) v.dots[i].classList.toggle('on', i < st.solved);
    if (v.starsShown !== st.stars) {
      v.stars.innerHTML = '';
      for (var s = 0; s < st.stars; s++) v.stars.appendChild(ui.svg(ui.STAR, 'kk-star' + (s === st.stars - 1 && v.starsShown >= 0 ? ' pop' : '')));
      v.starsShown = st.stars;
    }
    v.body.classList.toggle('is-wait', st.phase !== 'question');
    v.body.classList.toggle('is-reveal', st.revealed);
  }

  /* ---------- ごほうび ---------- */
  function showReward() {
    st.phase = 'reward';
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('zukei-reward');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'kk-reward'), stars = ui.el('div', 'kk-r-stars');
    for (var i = 0; i < st.stars; i++) stars.appendChild(ui.svg(ui.STAR, 'kk-r-star s' + i));
    body.appendChild(stars);
    var row = ui.el('div', 'kk-r-row');
    row.appendChild(ui.chara('happy'));
    var info = ui.el('div', 'kk-r-info');
    info.appendChild(ui.el('p', 'kk-r-msg', 'よく がんばったね！'));
    info.appendChild(ui.el('p', 'kk-r-sub', Z().ROUND_SIZE + 'もん できたよ'));
    var btns = ui.el('div', 'kk-r-btns');
    var again = ui.button('btn-big', function () { if (again.disabled) return; again.disabled = true; ui.play('tap'); againRound(); });
    again.appendChild(ui.svg(ui.ICO.play));
    again.appendChild(ui.elR('span', null, 'もう{一回|いっかい}'));
    var end = ui.button('btn-big secondary', function () { if (end.disabled) return; end.disabled = true; ui.play('tap'); B.showHome(); });
    end.appendChild(ui.svg(ui.ICO.home));
    end.appendChild(ui.el('span', null, 'おわる'));
    btns.appendChild(again); btns.appendChild(end);
    info.appendChild(btns);
    row.appendChild(info);
    body.appendChild(row);
    app.appendChild(body);
    ui.play('star');
    ui.speak('よく がんばったね！ ほしが ' + st.stars + 'こ');
  }
  function againRound() {
    if (!st || st.phase !== 'reward') return;
    startRound();
  }

  /* ---------- テスト用 ---------- */
  function state() {
    if (!st) return null;
    return {
      phase: st.phase, level: st.level, q: st.q, id: st.q ? st.q.id : null, nums: st.nums.slice(), selected: st.selected.slice(),
      input: st.input ? { pts: st.input.pts.slice(), closed: st.input.closed } : null, revealed: st.revealed, tried: st.tried.slice(),
      message: st.message, solved: st.solved, stars: st.stars
    };
  }
  // 見た目の確認用：今の問題を差しかえる
  function force(id, level) {
    st.q = Z().makeQuestion(id, level || st.level);
    st.attempt = Z().newAttempt(); clearAnswer();
    st.tried = []; st.revealed = false; st.message = ''; st.phase = 'question'; pendingFn = null;
    if (view) view.qid = null;
    paint();
  }

  B.zukeiScreen = {
    show: show, _choose: choose, _press: press, _pick: pick, _tap: tap, _dot: dot, _undo: undo, _ok: ok,
    _flush: flush, _again: againRound, _state: state, _force: force
  };
})();
