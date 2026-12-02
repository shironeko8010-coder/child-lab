/* 文しょうだいの画面。Chiid.benkyo.bunshoScreen
   どれに する？（つづき・レベル1〜5）→ お話を読む → 式を えらぶ → 答えを入れる → 10問で ごほうび。
   出題・判定は Chiid.bunsho（subjects/bunsho.js）、部品は Chiid.benkyo.ui（main.js）。数字ボタンは九九と同じ（kk-pad）。
   記録は1問1件：式も答えも 1回目で正解なら true。#app が無いとき（テスト）は描画せず、状態だけを動かす。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-bunsho-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});
  var B = (C.benkyo = C.benkyo || {});

  var WAIT_CORRECT = 1500, WAIT_REVEAL = 4000;
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  var MSG_RETRY = 'もう{一回|いっかい} やってみよう！';
  var MSG_EXPR = '{式|しき}は どれかな？';
  var MSG_ANS = '{答|こた}えは いくつかな？';
  var MSG_SHOW = 'この {式|しき}に なるよ。' + MSG_ANS;

  var st = null, view = null, pendingFn = null, pendSeq = 0;

  function M() { return C.bunsho; }
  function U() { return B.ui; }
  function drawing() { return !!(B.ui && B.ui.hasApp && B.ui.hasApp()); }
  function play(name) { if (drawing()) U().play(name); }
  function speak(text) { if (drawing()) U().speak(text); }
  function unitShown(u) { return u === '台' ? '{台|だい}' : u; }

  /* ---------- 開く ---------- */
  // ctx.level を わたすと そのレベルで すぐ始める。わたさないときは 画面では「どれに する？」、テストでは 記録の レベル
  function show(ctx) {
    ctx = ctx || {};
    var pid = ctx.profileId || (B.ui && B.ui.profileId && B.ui.profileId());
    var run = st = {
      profileId: pid, level: 1, autoLevel: 1, recent: [], missCounts: {}, used: {},
      q: null, choices: [], attempt: null, input: '', tried: '', missed: false, revealed: false, hint: false, lastId: null,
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
        var p = M().progressFromLogs(logs);
        st.level = st.autoLevel = p.level; st.recent = p.recent; st.missCounts = p.missCounts;
        if (ask) { showChoose(); return; }
        if (ctx.level !== undefined) setLevel(ctx.level);
        startRound();
      });
  }
  function setLevel(level) {
    if (level === 'auto') return;
    st.level = Math.max(1, Math.min(M().MAX_LEVEL, Number(level) || 1));
    st.recent = [];
  }
  function choose(level) {
    if (!st || st.phase !== 'choose') return;
    setLevel(level);
    startRound();
  }
  function startRound() {
    st.solved = 0; st.stars = 0; st.used = {};
    pendingFn = null;
    if (restNow()) return;
    buildScreen();
    nextQuestion();
  }
  function nextQuestion() { setQuestion(M().pickQuestion({ level: st.level, missCounts: st.missCounts, lastId: st.lastId, used: st.used }, st.rng)); }
  function setQuestion(q) {
    st.q = q;
    st.lastId = q.id;
    st.used[q.id.split(':')[0]] = true;
    st.choices = M().choicesOf(q, st.rng);
    st.attempt = M().newAttempt();
    st.input = ''; st.tried = ''; st.missed = false; st.revealed = false; st.hint = false;
    st.phase = 'expr'; st.message = MSG_EXPR;
    paint();
    speak(M().speakText(q) + '｜' + M().TEXT.expr);
  }

  /* ---------- 式 ---------- */
  function pick(text) {
    if (!st || st.phase !== 'expr') return;
    var c = st.choices.filter(function (x) { return x.text === text; })[0];
    if (!c || st.tried === text) return;
    var r = M().submitExpr(st.attempt, c.ok);
    if (r === 'retry') {
      st.missed = true; st.tried = text; st.message = MSG_RETRY;
      play('oops'); paint();
      speak('もういっかい、やってみよう！');
      return;
    }
    st.attempt = M().newAttempt();
    st.phase = 'ans';
    if (r === 'correct') {
      st.message = MSG_ANS;
      play('correct'); paint();
      speak('せいかい！｜' + M().TEXT.ans);
    } else {
      st.missed = true; st.message = MSG_SHOW;
      play('oops'); paint();
      speak(M().TEXT.showExpr + '｜' + M().TEXT.ans);
    }
  }

  /* ---------- 答え ---------- */
  function press(key) {
    if (!st || st.phase !== 'ans') return;
    if (/^[0-9]$/.test(key)) {
      if (st.input.length >= M().MAX_DIGITS) return;
      st.input += key;
      play('tap'); paint();
    } else if (key === 'del') {
      if (st.input === '') return;
      st.input = st.input.slice(0, -1);
      play('tap'); paint();
    } else if (key === 'ok') judge();
  }
  function judge() {
    var r = M().submitAns(st.attempt, st.q, st.input);
    if (r === 'empty') return;
    if (r === 'retry') {
      st.missed = true; st.input = ''; st.message = MSG_RETRY;
      play('oops'); paint();
      speak('もういっかい、やってみよう！');
      return;
    }
    if (r === 'correct') {
      st.message = '正かい！';
      play('correct');
      finish();
      speak('せいかい！');
      wait(WAIT_CORRECT);
      return;
    }
    st.missed = true; st.revealed = true; st.hint = true;
    st.input = String(st.q.answer);
    st.message = '{答|こた}えは ' + M().hiki(st.q.answer + unitShown(st.q.unit)) + ' だよ。つぎは できるよ！';
    play('oops');
    finish();
    speak(M().answerText(st.q));
    wait(WAIT_REVEAL);
  }
  function hint() {
    if (!st || (st.phase !== 'expr' && st.phase !== 'ans')) return;
    st.hint = !st.hint;
    play('tap'); paint();
  }
  function finish() {
    var q = st.q, correct = !st.missed;
    try {
      var p = C.storage.logAnswer({ profileId: st.profileId, area: M().AREA, itemId: q.id, correct: correct, level: st.level });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 保存できなくても続ける */ }
    if (!correct) st.missCounts[q.id] = (st.missCounts[q.id] || 0) + 1;
    st.recent.push(correct);
    var nl = C.adaptive.nextLevel(st.recent, st.level, M().MAX_LEVEL);
    if (nl !== st.level) { st.level = nl; st.recent = []; }
    st.solved++;
    st.phase = 'feedback';
    if (st.solved % M().STAR_EVERY === 0) {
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
    if (st.solved >= M().ROUND_SIZE) { showReward(); return; }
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
    var app = ui.newScreen('bunsho-choose');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'pg-ch-body');
    body.appendChild(ui.el('p', 'pg-ch-title', M().TEXT.choose));
    var row = ui.el('div', 'pg-ch-row');
    function btn(main, sub, cls, level) {
      var b = ui.button('pg-ch ' + cls, function () { if (st.phase !== 'choose') return; ui.play('tap'); choose(level); });
      b.setAttribute('aria-label', main);
      b.appendChild(ui.el('span', 'pg-ch-main', main));
      b.appendChild(ui.elR('span', 'pg-ch-sub', sub));
      row.appendChild(b);
    }
    btn('つづき', '▶', 'pg-ch-auto', 'auto');
    [1, 2, 3, 4, 5].forEach(function (n) { btn('レベル ' + n, M().LEVEL_SUB[n], 'pg-ch-lv' + (n === st.autoLevel ? ' now' : ''), n); });
    body.appendChild(row);
    app.appendChild(body);
    ui.speak(M().TEXT.choose);
  }

  /* ---------- テープの図（SVG） ---------- */
  var TAPE_COL = { a: '#ffd9a8', b: '#bfe3f7', c: '#cdeec4', q: '#fff' };
  function tapeSvg(rows) {
    var W = 600, H = 0, max = 0, s = '';
    rows.forEach(function (r) { max = Math.max(max, r.segs.reduce(function (v, x) { return v + x.len; }, 0)); });
    var k = (W - 20) / max;
    rows.forEach(function (r) {
      var y = H + (r.total ? 38 : 4), x = 10, w = r.segs.reduce(function (v, g) { return v + g.len; }, 0) * k;
      if (r.total) {
        s += '<path d="M10 ' + (y - 4) + ' q0 -14 14 -14 H' + (w - 4) + ' q14 0 14 14" fill="none" stroke="#56616d" stroke-width="2.5"/>';
        s += '<text x="' + (10 + w / 2) + '" y="' + (y - 17) + '" text-anchor="middle" font-size="26" font-weight="bold" class="bs-t" fill="' + (r.total === '?' ? '#e2483d' : '#3a3a3a') + '">' + r.total + '</text>';
      }
      r.segs.forEach(function (g) {
        var gw = g.len * k, fs = Math.max(18, Math.min(28, gw * 0.55));
        s += '<rect x="' + x + '" y="' + y + '" width="' + gw + '" height="46" fill="' + TAPE_COL[g.kind] + '" stroke="#56616d" stroke-width="2.5"' + (g.kind === 'q' ? ' stroke-dasharray="7 5"' : '') + '/>';
        s += '<text x="' + (x + gw / 2) + '" y="' + (y + 24) + '" text-anchor="middle" dominant-baseline="central" font-size="' + fs + '" font-weight="bold" fill="' + (g.label === '?' ? '#e2483d' : '#3a3a3a') + '">' + g.label + '</text>';
        x += gw;
      });
      H = y + 54;
    });
    return '<svg class="bs-tape" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }

  /* ---------- 描画 ---------- */
  function buildScreen() {
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('bunsho'), v = { qid: null, picKey: null, starsShown: -1, dots: [] };
    var bar = ui.topBar({ home: true }), right = bar.querySelector('.tb-right');
    v.hint = ui.button('bs-hint', function () { hint(); });
    v.hint.textContent = 'ヒント';
    var sp = ui.button('icon-btn', function () { if (st && st.q) { ui.play('tap'); ui.speak(M().speakText(st.q)); } });
    sp.setAttribute('aria-label', 'もういちど きく');
    sp.appendChild(ui.svg(ui.ICO.speaker));
    if (right) { right.insertBefore(sp, right.firstChild); right.insertBefore(v.hint, sp); }
    app.appendChild(bar);

    var body = ui.el('div', 'jk-body bs-body'), left = ui.el('div', 'jk-left bs-left'), side = ui.el('div', 'jk-side bs-side');
    v.story = ui.el('div', 'bs-story');
    v.pic = ui.el('div', 'jk-pic bs-pic');
    v.eq = ui.el('div', 'bs-eq');
    v.msg = ui.el('p', 'jk-msg');
    v.msg.setAttribute('aria-live', 'polite');
    var prog = ui.el('div', 'kk-prog'), dots = ui.el('div', 'kk-dots');
    for (var i = 0; i < M().ROUND_SIZE; i++) { var d = ui.el('span', 'kk-dot'); v.dots.push(d); dots.appendChild(d); }
    v.stars = ui.el('div', 'kk-stars');
    prog.appendChild(dots); prog.appendChild(v.stars);
    [v.story, v.pic, v.eq, v.msg, prog].forEach(function (e) { left.appendChild(e); });

    v.exprs = ui.el('div', 'bs-exprs');
    v.pad = ui.el('div', 'kk-pad');
    KEYS.forEach(function (k) {
      var b = ui.button('kk-key' + (k === 'del' ? ' del' : k === 'ok' ? ' ok' : ''), function () { onKey(k); });
      ui.fillR(b, k === 'del' ? 'けす' : k === 'ok' ? '{答|こた}える' : k);
      v.pad.appendChild(b);
    });
    side.appendChild(v.exprs); side.appendChild(v.pad);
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
    var ui = U(), v = view, q = st.q;
    if (v.qid !== q.id) {
      v.qid = q.id;
      v.story.innerHTML = '';
      q.lines.forEach(function (t) { v.story.appendChild(ui.elR('p', 'bs-line', t)); });
      v.story.appendChild(ui.elR('p', 'bs-line bs-ask', q.ask));
    }
    var key = q.id + (st.hint ? ':h' : '') + (st.revealed ? ':r' : '');
    if (v.picKey !== key) {
      v.picKey = key;
      v.pic.innerHTML = '';
      if (st.hint) v.pic.innerHTML = tapeSvg(M().tapeOf(q, st.revealed));
      else {
        var img = ui.el('img', 'jk-img');
        img.src = 'img/bunsho/' + q.art + '.jpg';
        img.alt = '';
        v.pic.appendChild(img);
      }
    }
    v.hint.classList.toggle('on', st.hint);
    v.exprs.innerHTML = '';
    if (st.phase === 'expr') {
      st.choices.forEach(function (c) {
        var b = ui.button('bs-expr' + (st.tried === c.text ? ' tried' : ''), function () { pick(c.text); });
        b.textContent = c.text;
        v.exprs.appendChild(b);
      });
    }
    v.eq.innerHTML = '';
    if (st.phase !== 'expr') {
      v.eq.appendChild(ui.el('span', null, M().exprText(q) + ' ＝ '));
      v.eq.appendChild(ui.el('span', 'bs-ans' + (st.input === '' ? ' empty' : '') + (st.revealed ? ' reveal' : st.phase === 'feedback' ? ' right' : ''), st.input === '' ? '?' : st.input));
      v.eq.appendChild(ui.elR('span', 'bs-unit', unitShown(q.unit)));
    }
    ui.fillR(v.msg, st.message);
    v.msg.classList.toggle('good', st.phase === 'feedback' && !st.revealed);
    for (var i = 0; i < v.dots.length; i++) v.dots[i].classList.toggle('on', i < st.solved);
    if (v.starsShown !== st.stars) {
      v.stars.innerHTML = '';
      for (var s = 0; s < st.stars; s++) v.stars.appendChild(ui.svg(ui.STAR, 'kk-star' + (s === st.stars - 1 && v.starsShown >= 0 ? ' pop' : '')));
      v.starsShown = st.stars;
    }
    v.body.classList.toggle('is-ans', st.phase === 'ans');
    v.msg.classList.toggle('is-plain', st.message === MSG_ANS);
    v.body.classList.toggle('is-expr', st.phase === 'expr');
    v.body.classList.toggle('is-wait', st.phase === 'feedback');
  }

  /* ---------- ごほうび ---------- */
  function showReward() {
    st.phase = 'reward';
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('bunsho-reward');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'kk-reward'), stars = ui.el('div', 'kk-r-stars');
    for (var i = 0; i < st.stars; i++) stars.appendChild(ui.svg(ui.STAR, 'kk-r-star s' + i));
    body.appendChild(stars);
    var row = ui.el('div', 'kk-r-row');
    row.appendChild(ui.chara('happy'));
    var info = ui.el('div', 'kk-r-info');
    info.appendChild(ui.el('p', 'kk-r-msg', 'よく がんばったね！'));
    info.appendChild(ui.el('p', 'kk-r-sub', M().ROUND_SIZE + 'もん できたよ'));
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
    return { phase: st.phase, level: st.level, id: q ? q.id : null, answer: q ? q.answer : null, choices: st.choices.slice(), input: st.input,
      revealed: st.revealed, hint: st.hint, message: st.message, solved: st.solved, stars: st.stars };
  }
  B.bunshoScreen = {
    show: show, _choose: choose, _pick: pick, _press: press, _hint: hint, _flush: flush, _again: againRound, _state: state,
    _force: function (id) { pendingFn = null; pendSeq++; setQuestion(M().makeQuestion(id)); }   // 見た目の確認用
  };
})();
