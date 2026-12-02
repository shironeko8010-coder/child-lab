/* ひっ算の画面。Chiid.benkyo.hissanScreen
   どれに する？（つづき・レベル1〜5）→ たての式に 一のくらいから 1けたずつ入れる → 10問で ごほうび。
   メモ（くり上がり・くり下がり）は 書いても 書かなくても よい。
   出題・判定は Chiid.hissan（subjects/hissan.js）、部品は Chiid.benkyo.ui（main.js）。数字ボタンは九九と同じ（kk-pad）。
   記録は1問1件：1回目で正解なら true。#app が無いとき（テスト）は描画せず、状態だけを動かす。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-hissan-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});
  var B = (C.benkyo = C.benkyo || {});

  var WAIT_CORRECT = 1300, WAIT_REVEAL = 4000;
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  var MSG_START = '一のくらいから 入れよう';
  var MSG_RETRY = 'もう{一回|いっかい} やってみよう！';
  var PLACE = ['一のくらい', '十のくらい', '百のくらい'];

  var st = null, view = null, pendingFn = null, pendSeq = 0;

  function H() { return C.hissan; }
  function U() { return B.ui; }
  function drawing() { return !!(B.ui && B.ui.hasApp && B.ui.hasApp()); }
  function play(name) { if (drawing()) U().play(name); }
  function speak(text) { if (drawing()) U().speak(text); }

  /* ---------- 開く ---------- */
  // ctx.level を わたすと そのレベルで すぐ始める。わたさないときは 画面では「どれに する？」、テストでは 記録の レベル
  function show(ctx) {
    ctx = ctx || {};
    var pid = ctx.profileId || (B.ui && B.ui.profileId && B.ui.profileId());
    var run = st = {
      profileId: pid, level: 1, autoLevel: 1, recent: [], misses: {},
      q: null, cols: 2, memoOn: false, attempt: null, input: [], memo: [], active: 'a0', revealed: false, lastId: null,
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
        var p = H().progressFromLogs(logs);
        st.level = st.autoLevel = p.level; st.recent = p.recent; st.misses = p.misses;
        if (ask) { showChoose(); return; }
        if (ctx.level !== undefined) setLevel(ctx.level);
        startRound();
      });
  }
  function setLevel(level) {
    if (level === 'auto') return;
    st.level = Math.max(1, Math.min(H().MAX_LEVEL, Number(level) || 1));
    st.recent = [];
  }
  function choose(level) {
    if (!st || st.phase !== 'choose') return;
    setLevel(level);
    startRound();
  }
  function startRound() {
    st.solved = 0; st.stars = 0;
    pendingFn = null;
    if (restNow()) return;
    buildScreen();
    nextQuestion();
  }
  function nextQuestion() { setQuestion(H().pickItem({ level: st.level, misses: st.misses, lastId: st.lastId }, st.rng), st.level); }
  function setQuestion(q, level) {
    st.q = q;
    st.lastId = q.id;
    st.cols = H().colsFor(level);
    st.memoOn = level >= 2;
    st.attempt = H().newAttempt();
    st.input = blank(); st.memo = blank();
    st.active = 'a0'; st.revealed = false;
    st.phase = 'question'; st.message = MSG_START;
    paint();
    speak(H().speakText(q));
  }
  function blank() { var o = []; for (var i = 0; i < st.cols; i++) o.push(''); return o; }

  /* ---------- 入力（active は 'a0'〜 答えのマス、'm0'〜 メモのマス） ---------- */
  function asking() { return !!st && st.phase === 'question'; }
  function nextEmpty() {
    for (var i = 0; i < st.cols; i++) if (st.input[i] === '') return 'a' + i;
    return 'a' + (st.cols - 1);
  }
  function tap(id) {
    if (!asking()) return;
    var i = Number(id.charAt(1));
    if (!(i >= 0 && i < st.cols) || (id.charAt(0) === 'm' && !canMemo(i))) return;
    st.active = id;
    play('tap'); paint();
  }
  // メモのマスが あるけた：たし算は 十のくらいから、ひき算は ぜんぶ
  function canMemo(i) { return st.memoOn && (st.q.op === '-' || i >= 1); }
  function press(key) {
    if (!asking()) return;
    if (key === 'ok') { judge(); return; }
    var kind = st.active.charAt(0), i = Number(st.active.charAt(1));
    if (/^[0-9]$/.test(key)) {
      if (kind === 'm') {
        var v = st.q.op === '-' && st.memo[i] === '1' ? '1' + key : key;
        st.memo[i] = v;
        if (st.q.op === '+' || v !== '1') st.active = nextEmpty();
      } else {
        st.input[i] = key;
        if (i < st.cols - 1) st.active = 'a' + (i + 1);
      }
    } else if (key === 'del') {
      if (kind === 'm') st.memo[i] = st.memo[i].slice(0, -1);
      else if (st.input[i] !== '') st.input[i] = '';
      else if (i > 0) { st.active = 'a' + (i - 1); st.input[i - 1] = ''; }
      else return;
    } else return;
    play('tap'); paint();
  }
  function judge() {
    var q = st.q, r = H().submit(st.attempt, q, st.input);
    if (r === 'empty') { st.active = nextEmpty(); play('tap'); paint(); return; }
    if (r === 'retry') {
      st.input = blank(); st.active = 'a0';
      st.message = MSG_RETRY;
      play('oops'); paint();
      speak('もういっかい、やってみよう！');
      return;
    }
    if (r === 'correct') {
      st.message = '正かい！';
      play('correct');
      finish(st.attempt.tries === 0);
      speak('せいかい！');
      wait(WAIT_CORRECT);
      return;
    }
    st.revealed = true;
    var s = String(q.ans), memo = H().memoOf(q);
    st.input = blank().map(function (x, k) { return s.charAt(s.length - 1 - k); });
    if (st.memoOn) st.memo = blank().map(function (x, k) { return memo[k]; });
    st.message = '{答|こた}えは ' + q.ans + ' だよ。つぎは できるよ！';
    play('oops');
    finish(false);
    speak(H().answerText(q));
    wait(WAIT_REVEAL);
  }
  function finish(correct) {
    var q = st.q;
    try {
      var p = C.storage.logAnswer({ profileId: st.profileId, area: H().AREA, itemId: q.id, correct: correct, level: st.level });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 保存できなくても続ける */ }
    if (!correct) { var m = st.misses[q.id] = st.misses[q.id] || { level: st.level, n: 0 }; m.n++; }
    st.recent.push(correct);
    var nl = C.adaptive.nextLevel(st.recent, st.level, H().MAX_LEVEL);
    if (nl !== st.level) { st.level = nl; st.recent = []; }
    st.solved++;
    st.phase = 'feedback';
    if (st.solved % H().STAR_EVERY === 0) {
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
    if (st.solved >= H().ROUND_SIZE) { showReward(); return; }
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
    var app = ui.newScreen('hissan-choose');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'pg-ch-body');
    body.appendChild(ui.el('p', 'pg-ch-title', H().TEXT.choose));
    var row = ui.el('div', 'pg-ch-row');
    function btn(main, sub, cls, level) {
      var b = ui.button('pg-ch ' + cls, function () { if (st.phase !== 'choose') return; ui.play('tap'); choose(level); });
      b.setAttribute('aria-label', main);
      b.appendChild(ui.el('span', 'pg-ch-main', main));
      b.appendChild(ui.elR('span', 'pg-ch-sub', sub));
      row.appendChild(b);
    }
    btn('つづき', '▶', 'pg-ch-auto', 'auto');
    [1, 2, 3, 4, 5].forEach(function (n) { btn('レベル ' + n, H().LEVEL_SUB[n], 'pg-ch-lv' + (n === st.autoLevel ? ' now' : ''), n); });
    body.appendChild(row);
    app.appendChild(body);
    ui.speak(H().TEXT.choose);
  }

  /* ---------- 描画 ---------- */
  function buildScreen() {
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('hissan'), v = { starsShown: -1, dots: [] };
    var bar = ui.topBar({ home: true }), right = bar.querySelector('.tb-right');
    var sp = ui.button('icon-btn', function () { if (st && st.q) { ui.play('tap'); ui.speak(H().speakText(st.q)); } });
    sp.setAttribute('aria-label', 'もういちど きく');
    sp.appendChild(ui.svg(ui.ICO.speaker));
    if (right) right.insertBefore(sp, right.firstChild);
    var talk = ui.el('div', 'jk-talk');
    v.bub = ui.bubble(''); v.bub.classList.add('jk-bub');
    v.bub.setAttribute('aria-live', 'polite');
    talk.appendChild(v.bub);
    bar.insertBefore(talk, bar.lastChild);
    app.appendChild(bar);

    var body = ui.el('div', 'jk-body hs-body'), left = ui.el('div', 'jk-left'), side = ui.el('div', 'jk-side');
    v.pic = ui.el('div', 'jk-pic');
    var prog = ui.el('div', 'kk-prog'), dots = ui.el('div', 'kk-dots');
    for (var i = 0; i < H().ROUND_SIZE; i++) { var d = ui.el('span', 'kk-dot'); v.dots.push(d); dots.appendChild(d); }
    v.stars = ui.el('div', 'kk-stars');
    prog.appendChild(dots); prog.appendChild(v.stars);
    left.appendChild(v.pic); left.appendChild(prog);
    v.pad = ui.el('div', 'kk-pad');
    KEYS.forEach(function (k) {
      var b = ui.button('kk-key' + (k === 'del' ? ' del' : k === 'ok' ? ' ok' : ''), function () { onKey(k); });
      ui.fillR(b, k === 'del' ? 'けす' : k === 'ok' ? '{答|こた}える' : k);
      v.pad.appendChild(b);
    });
    side.appendChild(v.pad);
    body.appendChild(left); body.appendChild(side);
    app.appendChild(body);
    v.body = body;
    view = v;
  }
  function onKey(k) {
    if (pendingFn) { if (k === 'ok') flush(); return; }
    press(k);
  }
  function paint() {
    if (!view || !st || !st.q || !drawing()) return;
    var ui = U(), v = view, q = st.q, i;
    var grid = ui.el('div', 'hs-grid cols' + st.cols);
    grid.setAttribute('aria-label', q.a + (q.op === '+' ? ' たす ' : ' ひく ') + q.b);
    function cell(cls, text) { var e = ui.el('span', 'hs-cell ' + cls, text); grid.appendChild(e); return e; }
    function tapCell(id, cls, text, label) {
      var b = ui.button('hs-cell ' + cls + (st.active === id && asking() ? ' on' : '') + (text === '' ? ' empty' : ''), function () { tap(id); });
      b.textContent = text;
      b.setAttribute('aria-label', label);
      grid.appendChild(b);
    }
    function digits(n, cls, strike) {
      var s = String(n);
      for (i = st.cols - 1; i >= 0; i--) cell(cls + (strike && st.memo[i] !== '' && i < s.length ? ' cut' : ''), s.charAt(s.length - 1 - i));
    }
    if (st.memoOn) {
      cell('hs-op', '');
      for (i = st.cols - 1; i >= 0; i--) { if (canMemo(i)) tapCell('m' + i, 'hs-memo', st.memo[i], PLACE[i] + 'の メモ'); else cell('hs-memo-none', ''); }
    }
    cell('hs-op', ''); digits(q.a, 'hs-num', st.revealed && q.op === '-');
    cell('hs-op', q.op === '+' ? '＋' : '−'); digits(q.b, 'hs-num');
    grid.appendChild(ui.el('span', 'hs-line'));
    cell('hs-op', '');
    for (i = st.cols - 1; i >= 0; i--) tapCell('a' + i, 'hs-ans' + (st.revealed ? ' reveal' : st.phase === 'feedback' ? ' right' : ''), st.input[i], PLACE[i]);
    v.pic.innerHTML = '';
    v.pic.appendChild(grid);

    ui.fillR(v.bub, st.message);
    v.bub.classList.toggle('good', st.phase === 'feedback' && !st.revealed);
    for (i = 0; i < v.dots.length; i++) v.dots[i].classList.toggle('on', i < st.solved);
    if (v.starsShown !== st.stars) {
      v.stars.innerHTML = '';
      for (var s = 0; s < st.stars; s++) v.stars.appendChild(ui.svg(ui.STAR, 'kk-star' + (s === st.stars - 1 && v.starsShown >= 0 ? ' pop' : '')));
      v.starsShown = st.stars;
    }
    v.body.classList.toggle('is-wait', st.phase !== 'question');
  }

  /* ---------- ごほうび ---------- */
  function showReward() {
    st.phase = 'reward';
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('hissan-reward');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'kk-reward'), stars = ui.el('div', 'kk-r-stars');
    for (var i = 0; i < st.stars; i++) stars.appendChild(ui.svg(ui.STAR, 'kk-r-star s' + i));
    body.appendChild(stars);
    var row = ui.el('div', 'kk-r-row');
    row.appendChild(ui.chara('happy'));
    var info = ui.el('div', 'kk-r-info');
    info.appendChild(ui.el('p', 'kk-r-msg', 'よく がんばったね！'));
    info.appendChild(ui.el('p', 'kk-r-sub', H().ROUND_SIZE + 'もん できたよ'));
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
    var q = st.q;
    return { phase: st.phase, level: st.level, id: q ? q.id : null, ans: q ? q.ans : null, input: st.input.slice(), memo: st.memo.slice(), active: st.active,
      revealed: st.revealed, message: st.message, solved: st.solved, stars: st.stars };
  }
  B.hissanScreen = {
    show: show, _choose: choose, _press: press, _tap: tap, _flush: flush, _again: againRound, _state: state,
    _force: function (id, level) { pendingFn = null; pendSeq++; setQuestion(H().parseId(id), level); }   // 見た目の確認用
  };
})();
