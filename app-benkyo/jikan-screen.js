/* 時こくと時間の画面。Chiid.benkyo.jikanScreen
   どれに する？（つづき・レベル1〜4）→ 10問 → ごほうび。
   出題・判定は Chiid.jikan（subjects/jikan.js）、部品は Chiid.benkyo.ui（main.js）。数字ボタンは九九と同じ（kk-pad）。
   記録は1問1件：1回目で正解なら true。2回目のまちがいで答えを見せる。#app が無いとき（テスト）は描画せず、状態だけを動かす。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-jikan-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});
  var B = (C.benkyo = C.benkyo || {});

  var WAIT_CORRECT = 1300, WAIT_REVEAL = 3500;
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  var MSG_RETRY = 'もう{一回|いっかい} やってみよう！';
  var UNIT_SHOWN = { '時': '{時|じ}', '分': '{分|ふん}', '分間': '{分間|ふんかん}', '時間': '{時間|じかん}' };

  var st = null, view = null, pendingFn = null, pendSeq = 0;

  function J() { return C.jikan; }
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
      profileId: pid, level: 1, autoLevel: 1, recent: [], missCounts: {}, kindCounts: {},
      q: null, attempt: null, input: [], active: 0, total: 0, moved: false, picked: '', revealed: false, lastId: null,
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
        var p = J().progressFromLogs(logs);
        st.level = st.autoLevel = p.level; st.recent = p.recent; st.missCounts = p.missCounts;
        if (ask) { showChoose(); return; }
        if (ctx.level !== undefined) setLevel(ctx.level);
        startRound();
      });
  }
  function setLevel(level) {
    if (level === 'auto') return;
    st.level = Math.max(1, Math.min(J().MAX_LEVEL, Number(level) || 1));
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
  function nextQuestion() {
    var q = st.q = J().pickQuestion({ level: st.level, missCounts: st.missCounts, lastId: st.lastId, kindCounts: st.kindCounts }, st.rng);
    st.lastId = q.id;
    st.kindCounts[q.kind] = (st.kindCounts[q.kind] || 0) + 1;
    st.attempt = J().newAttempt();
    st.input = q.boxes.map(function () { return ''; });
    st.active = 0; st.picked = ''; st.revealed = false; st.moved = false;
    st.total = q.kind === 'set' ? J().startOf(q, st.rng) : (q.show.total || 0);
    st.step = J().setStep(st.level);
    st.phase = 'question'; st.message = '';
    paint();
    speak(J().speakText(q));
  }

  /* ---------- 入力 ---------- */
  function asking() { return !!st && st.phase === 'question'; }
  function tapBox(i) {
    if (!asking() || i < 0 || i >= st.input.length) return;
    st.active = i;
    play('tap'); paint();
  }
  function press(key) {
    if (!asking()) return;
    if (key === 'ok') {
      if (st.q.kind === 'set') judge({ total: st.total, moved: st.moved });
      else if (st.q.kind !== 'ampm') judge(st.input.slice());
      return;
    }
    if (!st.input.length) return;
    var cur = st.input[st.active] || '';
    if (/^[0-9]$/.test(key)) {
      if (cur.length >= J().MAX_DIGITS) return;
      st.input[st.active] = cur + key;
    } else if (key === 'del') {
      if (cur === '') return;
      st.input[st.active] = cur.slice(0, -1);
    } else return;
    play('tap'); paint();
  }
  function pick(v) {
    if (!asking() || st.q.kind !== 'ampm') return;
    st.picked = v;
    judge(v);
  }
  function turn(total) {
    if (!asking() || st.q.kind !== 'set') return;
    total = ((total % 720) + 720) % 720;
    if (total === st.total) return;
    st.total = total; st.moved = true;
    paintHands();
  }

  function judge(input) {
    var q = st.q, r = J().submit(st.attempt, q, input);
    if (r.kind === 'empty') {
      for (var i = 0; i < st.input.length; i++) if (st.input[i] === '') { st.active = i; break; }
      play('tap'); paint();
      return;
    }
    if (r.kind === 'correct') {
      st.message = '正かい！';
      play('correct');
      finish(st.attempt.tries === 0);
      speak('せいかい！');
      wait(WAIT_CORRECT);
    } else if (r.kind === 'retry') {
      st.input = q.boxes.map(function () { return ''; });
      st.active = 0;
      st.message = MSG_RETRY;
      play('oops'); paint();
      speak('もういっかい、やってみよう！');
    } else {
      st.revealed = true;
      if (q.kind === 'set') st.total = q.show.total;
      else st.input = q.boxes.length ? q.answer.map(String) : [];
      st.message = '{答|こた}えは ' + J().answerShown(q) + ' だよ。つぎは できるよ！';
      play('oops');
      finish(false);
      speak(J().answerText(q));
      wait(WAIT_REVEAL);
    }
  }
  function finish(correct) {
    var q = st.q;
    try {
      var p = C.storage.logAnswer({ profileId: st.profileId, area: J().AREA, itemId: q.id, correct: correct, level: st.level });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 保存できなくても続ける */ }
    if (!correct) st.missCounts[q.id] = (st.missCounts[q.id] || 0) + 1;
    st.recent.push(correct);
    var nl = C.adaptive.nextLevel(st.recent, st.level, J().MAX_LEVEL);
    if (nl !== st.level) { st.level = nl; st.recent = []; }
    st.solved++;
    st.phase = 'feedback';
    if (st.solved % J().STAR_EVERY === 0) {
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
    if (st.solved >= J().ROUND_SIZE) { showReward(); return; }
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
    var app = ui.newScreen('jikan-choose');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'pg-ch-body');
    body.appendChild(ui.el('p', 'pg-ch-title', J().TEXT.choose));
    var row = ui.el('div', 'pg-ch-row');
    function btn(main, sub, cls, level) {
      var b = ui.button('pg-ch ' + cls, function () { if (st.phase !== 'choose') return; ui.play('tap'); choose(level); });
      b.setAttribute('aria-label', main);
      b.appendChild(ui.el('span', 'pg-ch-main', main));
      b.appendChild(ui.elR('span', 'pg-ch-sub', sub));
      row.appendChild(b);
    }
    btn('つづき', '▶', 'pg-ch-auto', 'auto');
    [1, 2, 3, 4].forEach(function (n) { btn('レベル ' + n, J().LEVEL_SUB[n], 'pg-ch-lv' + (n === st.autoLevel ? ' now' : ''), n); });
    body.appendChild(row);
    app.appendChild(body);
    ui.speak(J().TEXT.choose);
  }

  /* ---------- 時計（SVG） ---------- */
  function pt(deg, r) {
    var a = deg * Math.PI / 180;
    return { x: (100 + r * Math.sin(a)).toFixed(1), y: (100 - r * Math.cos(a)).toFixed(1) };
  }
  function clockSvg(total) {
    var s = '<svg class="jk-clock" viewBox="0 0 200 200" aria-hidden="true"><circle class="jk-face" cx="100" cy="100" r="95"/>';
    for (var k = 0; k < 60; k++) {
      var big = k % 5 === 0, p1 = pt(k * 6, 90), p2 = pt(k * 6, big ? 81 : 86);
      s += '<line class="' + (big ? 'jk-tick5' : 'jk-tick') + '" x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"/>';
    }
    var a = J().handAngles(total);
    s += '<line class="jk-hour" x1="100" y1="100" x2="100" y2="60" transform="rotate(' + a.hour + ' 100 100)"/>';
    s += '<line class="jk-min" x1="100" y1="100" x2="100" y2="20" transform="rotate(' + a.minute + ' 100 100)"/>';
    for (var n = 1; n <= 12; n++) {   // 数字は 針の上に かく（針に かくれないように）
      var q = pt(n * 30, 69);
      s += '<text class="jk-num" x="' + q.x + '" y="' + q.y + '" text-anchor="middle" dominant-baseline="central">' + n + '</text>';
    }
    return s + '<circle class="jk-pin" cx="100" cy="100" r="6"/></svg>';
  }
  function paintHands() {
    if (!view) return;
    var a = J().handAngles(st.total), h = view.pic.querySelector('.jk-hour'), m = view.pic.querySelector('.jk-min');
    if (h) h.setAttribute('transform', 'rotate(' + a.hour + ' 100 100)');
    if (m) m.setAttribute('transform', 'rotate(' + a.minute + ' 100 100)');
  }
  // 指の向き（12時が0度、時計回り）
  function dragTo(svg, ev) {
    var r = svg.getBoundingClientRect();
    var dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
    if (dx * dx + dy * dy < 100) return;   // まん中すぎて 向きが 決まらない
    var deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    turn(J().turnTo(st.total, deg, st.step));
  }
  function bindDrag(svg) {
    var on = null;
    svg.classList.add('is-drag');
    svg.addEventListener('pointerdown', function (ev) {
      if (!asking() || on !== null) return;
      on = ev.pointerId;
      try { svg.setPointerCapture(on); } catch (e) {}
      ev.preventDefault();
      dragTo(svg, ev);
    });
    svg.addEventListener('pointermove', function (ev) { if (on === ev.pointerId) dragTo(svg, ev); });
    function end(ev) { if (on === ev.pointerId) on = null; }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  }

  /* ---------- 描画 ---------- */
  function buildScreen() {
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('jikan'), v = { qid: null, picKey: null, starsShown: -1, dots: [] };
    var bar = ui.topBar({ home: true });
    var right = bar.querySelector('.tb-right');
    var sp = ui.button('icon-btn', function () { if (st && st.q) { ui.play('tap'); ui.speak(J().speakText(st.q)); } });
    sp.setAttribute('aria-label', 'もういちど きく');
    sp.appendChild(ui.svg(ui.ICO.speaker));
    if (right) right.insertBefore(sp, right.firstChild);
    var talk = ui.el('div', 'jk-talk');
    v.bub = ui.bubble(''); v.bub.classList.add('jk-bub');
    talk.appendChild(v.bub);
    bar.insertBefore(talk, bar.lastChild);
    app.appendChild(bar);

    var body = ui.el('div', 'jk-body'), left = ui.el('div', 'jk-left'), side = ui.el('div', 'jk-side');
    v.pic = ui.el('div', 'jk-pic');
    v.boxes = ui.el('div', 'ng-boxes jk-boxes');
    v.msg = ui.el('p', 'jk-msg');
    v.msg.setAttribute('aria-live', 'polite');
    var prog = ui.el('div', 'kk-prog'), dots = ui.el('div', 'kk-dots');
    for (var i = 0; i < J().ROUND_SIZE; i++) { var d = ui.el('span', 'kk-dot'); v.dots.push(d); dots.appendChild(d); }
    v.stars = ui.el('div', 'kk-stars');
    prog.appendChild(dots); prog.appendChild(v.stars);
    [v.pic, v.boxes, v.msg, prog].forEach(function (e) { left.appendChild(e); });

    v.pad = ui.el('div', 'kk-pad');
    KEYS.forEach(function (k) {
      var b = ui.button('kk-key' + (k === 'del' ? ' del' : k === 'ok' ? ' ok' : ''), function () { onKey(k); });
      ui.fillR(b, k === 'del' ? 'けす' : k === 'ok' ? '{答|こた}える' : k);
      v.pad.appendChild(b);
    });
    v.ctl = ui.el('div', 'jk-ctl');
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

  function paintPic(q) {
    var ui = U(), v = view;
    v.pic.className = 'jk-pic k-' + q.kind;
    v.pic.innerHTML = '';
    if (q.kind === 'ampm') {
      var img = ui.el('img', 'jk-img');
      img.src = 'img/jikan/' + q.show.scene.id + '.jpg';
      img.alt = '';
      v.pic.appendChild(img);
    } else if (q.kind === 'hm' || q.kind === 'mh') {
      var f = q.kind === 'hm' ? q.show.hh + '{時間|じかん}' + J().minShown(q.show.mm) : J().minShown(q.show.n);
      v.pic.appendChild(ui.elR('div', 'jk-from', f + ' ＝'));
    } else if (q.kind === 'span') {
      [[q.show.total, 'から'], [q.show.total + q.show.len, 'まで']].forEach(function (c) {
        var w = ui.el('div', 'jk-two');
        w.innerHTML = clockSvg(c[0]);
        w.appendChild(ui.el('span', 'jk-cap', c[1]));
        v.pic.appendChild(w);
      });
    } else {
      v.pic.innerHTML = clockSvg(st.total);
      if (q.kind === 'set') bindDrag(v.pic.firstChild);
    }
  }
  function paintCtl(q) {
    var ui = U(), v = view;
    v.ctl.innerHTML = '';
    if (q.kind === 'ampm') {
      q.choices.forEach(function (c) {
        var b = ui.button('jk-btn jk-ap', function () { if (!pendingFn) pick(c); });
        ui.fillR(b, c === '午前' ? '{午前|ごぜん}' : '{午後|ごご}');
        b.setAttribute('data-ap', c);
        v.ctl.appendChild(b);
      });
    } else if (q.kind === 'set') {
      [-1, 1].forEach(function (d) {
        var b = ui.button('jk-btn', function () { if (asking()) { ui.play('tap'); turn(st.total + d * st.step); } });
        ui.fillR(b, (d < 0 ? '−' : '＋') + st.step + (st.step === 1 ? '{分|ぷん}' : '{分|ふん}'));
        v.ctl.appendChild(b);
      });
      var ok = ui.button('jk-btn jk-ok', function () { onKey('ok'); });
      ui.fillR(ok, '{答|こた}える');
      v.ctl.appendChild(ok);
    }
  }
  function paint() {
    if (!view || !st || !st.q || !drawing()) return;
    var ui = U(), v = view, q = st.q;
    if (v.qid !== q.id) {
      v.qid = q.id;
      v.body.className = 'jk-body k-' + q.kind;
      ui.fillR(v.bub, J().promptText(q));
      paintPic(q);
      paintCtl(q);
    }
    paintHandsIfSet(q);
    v.boxes.innerHTML = '';
    q.boxes.forEach(function (u, i) {
      var b = ui.button('ng-box' + (i === st.active && asking() ? ' on' : '') + (st.input[i] === '' ? ' empty' : '') +
        (st.revealed ? ' reveal' : '') + (st.phase === 'feedback' && !st.revealed ? ' right' : ''), function () { tapBox(i); });
      b.textContent = st.input[i] !== '' ? st.input[i] : '?';
      b.setAttribute('aria-label', u + 'の はこ');
      v.boxes.appendChild(b);
      v.boxes.appendChild(ui.elR('span', 'ng-u', UNIT_SHOWN[u]));
    });
    Array.prototype.forEach.call(v.ctl.querySelectorAll('.jk-ap'), function (b) {
      var c = b.getAttribute('data-ap');
      b.classList.toggle('right', st.phase === 'feedback' && c === q.answer[0]);
      b.classList.toggle('tried', asking() && st.attempt.tries > 0 && c === st.picked);
    });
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
  function paintHandsIfSet(q) { if (q.kind === 'set') paintHands(); }

  /* ---------- ごほうび ---------- */
  function showReward() {
    st.phase = 'reward';
    view = null;
    if (!drawing()) return;
    var ui = U(), app = ui.newScreen('jikan-reward');
    app.appendChild(ui.topBar({ home: true }));
    var body = ui.el('div', 'kk-reward'), stars = ui.el('div', 'kk-r-stars');
    for (var i = 0; i < st.stars; i++) stars.appendChild(ui.svg(ui.STAR, 'kk-r-star s' + i));
    body.appendChild(stars);
    var row = ui.el('div', 'kk-r-row');
    row.appendChild(ui.chara('happy'));
    var info = ui.el('div', 'kk-r-info');
    info.appendChild(ui.el('p', 'kk-r-msg', 'よく がんばったね！'));
    info.appendChild(ui.el('p', 'kk-r-sub', J().ROUND_SIZE + 'もん できたよ'));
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
    return {
      phase: st.phase, level: st.level, id: q ? q.id : null, kind: q ? q.kind : null, answer: q ? q.answer.slice() : [],
      target: q ? q.show.total : null, total: st.total, input: st.input.slice(), revealed: st.revealed,
      message: st.message, solved: st.solved, stars: st.stars
    };
  }
  // 見た目の確認用：今の問題を差しかえる
  function force(id) {
    st.q = J().makeQuestion(id);
    st.attempt = J().newAttempt(); st.input = st.q.boxes.map(function () { return ''; });
    st.active = 0; st.revealed = false; st.moved = false; st.message = ''; st.phase = 'question'; pendingFn = null;
    st.total = st.q.kind === 'set' ? J().startOf(st.q, st.rng) : (st.q.show.total || 0);
    paint();
  }

  B.jikanScreen = {
    show: show, _choose: choose, _press: press, _tap: tapBox, _pick: pick, _turn: turn,
    _flush: flush, _again: againRound, _state: state, _force: force
  };
})();
