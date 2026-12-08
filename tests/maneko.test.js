/* まねっこ（知育・どうぶつの がっきたい）のテスト。設計書：docs/superpowers/specs/2026-12-05-chiiku-maneko-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function M() { return C.maneko; }
  var PID = 'p-maneko';
  function seeded(n) { var s = n; return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
  function withLogs(logs, fn) {
    var S = C.storage, og = S.getLogs, ol = S.logAnswer, saved = [];
    S.getLogs = function () { return Promise.resolve(logs); };
    S.logAnswer = function (e) { saved.push(e); return Promise.resolve(); };
    return Promise.resolve().then(function () { return fn(saved); }).then(function (v) { S.getLogs = og; S.logAnswer = ol; return v; }, function (e) { S.getLogs = og; S.logAnswer = ol; throw e; });
  }

  /* ---------- しくみ ---------- */
  C.test('maneko: 定数（レベル表・どうぶつ・読み上げの文）', function () {
    var m = M();
    C.assertEq(m.AREA, 'maneko'); C.assertEq(m.MAX_LEVEL, 5);
    C.assertEq(m.LEVELS, [{ n: 3, start: 1, goal: 3, ms: 900 }, { n: 4, start: 2, goal: 4, ms: 900 }, { n: 4, start: 2, goal: 5, ms: 750 }, { n: 5, start: 3, goal: 6, ms: 750 }, { n: 5, start: 3, goal: 7, ms: 600 }]);
    // 音の 高さ（左から ド・レ・ミ・ソ・ラ）ごとに 3びき。1回ごとに 1ぴきずつ えらぶ（2026-12-09）
    C.assertEq(m.SLOTS.length, 5);
    C.assertEq(m.SLOTS.map(function (s) { return s.map(function (a) { return a.id; }); }), [
      ['zou', 'kuma', 'buta'], ['inu', 'kitsune', 'hitsuji'], ['neko', 'risu', 'pengin'], ['usagi', 'kotori', 'azarashi'], ['kaeru', 'fukurou', 'iruka']]);
    C.assertEq(m.SLOTS.map(function (s) { return s.map(function (a) { return a.name; }); }), [
      ['ぞう', 'くま', 'ぶた'], ['いぬ', 'きつね', 'ひつじ'], ['ねこ', 'りす', 'ぺんぎん'], ['うさぎ', 'ことり', 'あざらし'], ['かえる', 'ふくろう', 'いるか']]);
    var notes = ['C4', 'D4', 'E4', 'G4', 'A4'];
    m.SLOTS.forEach(function (s, i) { s.forEach(function (a) { C.assertEq(a.note, notes[i], a.id); }); });
    var T = m.TEXT;
    C.assertEq([T.choose, T.listen, T.go, T.ok, T.retry, T.reward], ['どれに する？', 'よく きいてね', 'どうぞ', 'せいかい！', 'もういっかい きいてね', 'すごい！ ぜんぶ まねできたね']);
  });
  C.test('maneko: makeSeq は 長さ goal、0〜n-1、同じ どうぶつが 3回 続かない', function () {
    var m = M();
    [1, 2, 3, 4, 5].forEach(function (lv) {
      var L = m.LEVELS[lv - 1];
      for (var s = 1; s <= 50; s++) {
        var q = m.makeSeq(lv, seeded(s * 7 + lv));
        C.assertEq(q.length, L.goal);
        q.forEach(function (v, i) {
          if (!(v >= 0 && v < L.n && v === Math.floor(v))) throw new Error('lv' + lv + ' はんい外 ' + q);
          if (i >= 2 && q[i - 1] === v && q[i - 2] === v) throw new Error('lv' + lv + ' 3回 ' + q);
        });
      }
    });
  });
  C.test('maneko: makeSeq は どの どうぶつも 出うる', function () {
    var seen = {};
    for (var s = 1; s <= 50; s++) M().makeSeq(5, seeded(s)).forEach(function (v) { seen[v] = 1; });
    C.assertEq(Object.keys(seen).sort(), ['0', '1', '2', '3', '4']);
  });
  C.test('maneko: pickAnimals は 音の 高さごとに 1ぴき（5ひき、左から ド・レ・ミ・ソ・ラ）', function () {
    var m = M();
    C.assertEq(m.pickAnimals(function () { return 0; }).map(function (a) { return a.id; }), ['zou', 'inu', 'neko', 'usagi', 'kaeru']);
    C.assertEq(m.pickAnimals(function () { return 0.99; }).map(function (a) { return a.id; }), ['buta', 'hitsuji', 'pengin', 'azarashi', 'iruka']);
    var p = m.pickAnimals();
    C.assertEq(p.map(function (a) { return a.note; }), ['C4', 'D4', 'E4', 'G4', 'A4']);
  });
  C.test('maneko: pickAnimals は 15ひき どれも 出うる', function () {
    var seen = {};
    for (var k = 0; k < 300; k++) M().pickAnimals().forEach(function (a) { seen[a.id] = 1; });
    C.assertEq(Object.keys(seen).length, 15);
  });
  C.test('maneko画面: 1回ごとに どうぶつを えらびなおす（_state().animals）', function () {
    return M().start(PID, 1).then(function () {
      var seen = {};
      for (var k = 0; k < 40; k++) {
        var a = S().animals;
        C.assertEq(a.length, 5);
        a.forEach(function (id) { seen[id] = 1; });
        M()._newRound();
      }
      C.assertEq(Object.keys(seen).length > 5, true);
    });
  });
  C.test('maneko: isCorrect は まちがい 1回 までなら true', function () {
    C.assertEq([M().isCorrect(0), M().isCorrect(1), M().isCorrect(2)], [true, true, false]);
  });
  C.test('maneko: progressFromLogs（記録なしは 1、ほかの あそびの 記録は 見ない）', function () {
    var m = M();
    C.assertEq(m.progressFromLogs([]).level, 1);
    var logs = [];
    for (var i = 0; i < 5; i++) logs.push({ area: 'maneko', level: 2, correct: true });
    C.assertEq(m.progressFromLogs(logs).level >= 2, true);
    C.assertEq(m.progressFromLogs([{ area: 'kioku', level: 4, correct: true }]).level, 1);
  });

  /* ---------- 画面と 流れ（テストの ページには #app が ないので 状態だけ 動く） ---------- */
  function S() { return M()._state(); }
  function pressRight() { var s = S(); M()._press(s.seq[s.pos]); }
  function pressWrong() { var s = S(), n = M().LEVELS[s.level - 1].n; M()._press((s.seq[s.pos] + 1) % n); }
  function playLen() { M()._flush(); var n = S().len; for (var i = 0; i < n; i++) pressRight(); }   // お手本を おわらせて 正しく ぜんぶ 押す
  function solveRound() { var goal = M().LEVELS[S().level - 1].goal; while (S().len < goal || S().phase !== 'wait') { if (S().phase === 'wait') M()._flush(); else playLen(); } M()._flush(); }

  C.test('maneko画面: start(PID, 2) は レベル2、お手本 → どうぞ', function () {
    return withLogs([], function () {
      return M().start(PID, 2).then(function () {
        C.assertEq([S().phase, S().level, S().len, S().seq.length], ['demo', 2, 2, 4]);
        M()._flush();
        C.assertEq([S().phase, S().pos], ['input', 0]);
      });
    });
  });
  C.test('maneko画面: 記録なしの start(PID) は レベル1', function () {
    return withLogs([], function () {
      return M().start(PID).then(function () { C.assertEq([S().level, S().len], [1, 1]); });
    });
  });
  C.test('maneko画面: 正しく ぜんぶ 押すと 1つ のびる', function () {
    return withLogs([], function () {
      return M().start(PID, 2).then(function () {
        playLen();
        C.assertEq(S().phase, 'wait');
        M()._flush();
        C.assertEq([S().phase, S().len], ['demo', 3]);
      });
    });
  });
  C.test('maneko画面: 目標まで 押すと ごほうびと 記録1件（まちがい 0 → true）', function () {
    return withLogs([], function (saved) {
      return M().start(PID, 1).then(function () {
        solveRound();
        C.assertEq(S().phase, 'reward');
        C.assertEq(saved.length, 1);
        C.assertEq([saved[0].area, saved[0].itemId, saved[0].correct, saved[0].level], ['maneko', 'lv1', true, 1]);
      });
    });
  });
  C.test('maneko画面: ちがう ながさで 1回ずつ まちがえても 合計2回で false', function () {
    return withLogs([], function (saved) {
      return M().start(PID, 2).then(function () {
        M()._flush(); pressWrong(); M()._flush();   // 2つの とき 1回
        playLen(); M()._flush();                     // 3つへ
        M()._flush(); pressWrong(); M()._flush();   // 3つの とき 1回
        solveRound();
        C.assertEq([saved.length, saved[0].correct], [1, false]);
      });
    });
  });
  C.test('maneko画面: まちがえると 同じ ながさを もう一度、2回目で ヒント、のびたら 消える', function () {
    return withLogs([], function () {
      return M().start(PID, 2).then(function () {
        var seq = S().seq.slice();
        M()._flush(); pressWrong();
        C.assertEq([S().phase, S().misses, S().lenMisses], ['wait', 1, 1]);
        M()._flush();
        C.assertEq([S().phase, S().len, S().hint], ['demo', 2, -1]);
        C.assertEq(S().seq, seq);
        M()._flush(); C.assertEq(S().hint, -1);
        pressWrong(); M()._flush(); M()._flush();
        C.assertEq([S().phase, S().lenMisses, S().hint], ['input', 2, seq[0]]);
        pressRight();
        C.assertEq(S().hint, seq[1]);
        pressRight(); M()._flush();
        C.assertEq([S().len, S().lenMisses, S().hint], [3, 0, -1]);
      });
    });
  });
  C.test('maneko画面: お手本中・待ち中の 押しは 無視', function () {
    return withLogs([], function () {
      return M().start(PID, 2).then(function () {
        M()._press(0); M()._press(1);
        C.assertEq([S().phase, S().misses, S().pos], ['demo', 0, 0]);
        M()._flush(); pressWrong();
        M()._press(0); M()._press(1); M()._press(2);
        C.assertEq([S().phase, S().misses, S().pos], ['wait', 1, 0]);
      });
    });
  });
  C.test('maneko画面: 最後の 1つの 2回押しで 進むのも 記録も 1回', function () {
    return withLogs([], function (saved) {
      return M().start(PID, 1).then(function () {
        while (!(S().len === 3 && S().phase === 'input')) { if (S().phase === 'input') { var n = S().len; for (var i = 0; i < n; i++) pressRight(); } else M()._flush(); }
        pressRight(); pressRight();
        var last = S().seq[2];
        M()._press(last); M()._press(last);
        C.assertEq(saved.length, 1);
        M()._flush();
        C.assertEq(S().phase, 'reward');
        M()._press(last);
        C.assertEq([saved.length, S().phase], [1, 'reward']);
      });
    });
  });
  C.test('maneko画面: もういちど きく は 数えず、押した ところは 0 から', function () {
    return withLogs([], function () {
      return M().start(PID, 2).then(function () {
        M()._flush(); pressRight();
        C.assertEq(S().pos, 1);
        M()._replay();
        C.assertEq([S().phase, S().misses], ['demo', 0]);
        M()._flush();
        C.assertEq([S().phase, S().pos, S().len], ['input', 0, 2]);
        M()._replay(); M()._replay();   // お手本中は 何も おきない
        C.assertEq(S().phase, 'demo');
      });
    });
  });
  C.test('maneko画面: ごほうびの あと _again で 新しい 1回', function () {
    return withLogs([], function () {
      return M().start(PID, 1).then(function () {
        solveRound();
        M()._again();
        C.assertEq([S().phase, S().len, S().misses], ['demo', 1, 0]);
      });
    });
  });
  C.test('maneko画面: 遊んでいる途中では 止めず、ごほうびの あと「つぎへ」で 時間を こえていたら お休み', function () {
    var T = C.timer, orig = T.isOver;
    return withLogs([], function () {
      return M().start(PID, 1).then(function () {
        T.isOver = function () { return true; };
        try { solveRound(); C.assertEq(S().phase, 'reward'); M()._again(); } finally { T.isOver = orig; }
        C.assertEq(S().phase, 'rest');
      });
    });
  });

  /* ---------- 絵（Figma） ---------- */
  C.test('maneko: どうぶつの 絵の ファイル名', function () {
    C.assertEq(['zou', 'inu', 'neko', 'usagi', 'kaeru'].map(M().imgSrc), ['img/maneko/zou.jpg', 'img/maneko/inu.jpg', 'img/maneko/neko.jpg', 'img/maneko/usagi.jpg', 'img/maneko/kaeru.jpg']);
  });
  C.test('maneko: 絵 17まいが ある', function () {
    return Promise.all(['zou', 'inu', 'neko', 'usagi', 'kaeru', 'kuma', 'kitsune', 'risu', 'kotori', 'fukurou', 'buta', 'hitsuji', 'pengin', 'azarashi', 'iruka', 'girl', 'girl-wave'].map(function (n) {
      return fetch('../app-chiiku/img/maneko/' + n + '.jpg', { method: 'HEAD' }).then(function (r) { if (!r.ok) throw new Error(n); });
    }));
  });

  /* ---------- 登録 ---------- */
  C.test('maneko: ホームの いちばん うしろ、親画面の 名前、ホームの カードの 色', function () {
    var O = C.chiikuHome.ORDER;
    C.assertEq(O[O.length - 1], 'maneko');
    return Promise.all([
      fetch('../shared/parent.js').then(function (r) { return r.text(); }).then(function (t) { C.assertEq(/maneko: 'まねっこ'/.test(t), true); }),
      fetch('../app-chiiku/app.css').then(function (r) { return r.text(); }).then(function (t) { C.assertEq(/\.hc-maneko \{ background:/.test(t), true); }),
      fetch('../sw.js').then(function (r) { return r.text(); }).then(function (t) {
        C.assertEq(/'app-chiiku\/maneko\.js'/.test(t), true);
        C.assertEq(/'app-chiiku\/img\/maneko\/girl-wave\.jpg'/.test(t), true);
      })
    ]);
  });

  /* ---------- 声が おわってから 次へ（全体レビューの 指摘） ----------
     画面の 部品を 仮の ものに かえ、時計と 声の おわりを テストが うごかす */
  function withFakeScreen(fn) {
    var origUi = C.chiikuUi, origNote = C.sfx.note, now = 0, q = [], token = 1, speaking = [], notes = [], ids = [];
    var app = document.createElement('div'); app.id = 'app'; app.style.display = 'none'; document.body.appendChild(app);
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    C.chiikuUi = {
      el: el, svg: function (m, c) { return el('span', c); },
      button: function (cls, on) { var b = el('button', cls); b.addEventListener('click', on); return b; },
      newScreen: function () { token++; q = []; app.innerHTML = ''; return app; },
      topBar: function () { var b = el('div'); b.appendChild(el('div')); return b; },
      later: function (f, ms) { var t = token; q.push({ at: now + ms, f: function () { if (t === token) f(); } }); },
      speak: function (text) { var r; var p = new Promise(function (res) { r = res; }); speaking.push({ text: text, end: r }); return p; },
      play: function () {}, chara: function () { return el('div'); }, showRest: function () {}, screenId: function () { return token; },
      ICO: { next: '' }, STAR: ''
    };
    C.sfx.note = function (i, sec, id) { notes.push(i); ids.push(id); };
    function run(ms) { var end = now + ms; for (;;) { q.sort(function (a, b) { return a.at - b.at; }); if (!q.length || q[0].at > end) break; var e = q.shift(); now = e.at; e.f(); } now = end; }
    function endVoice(text) { var hit = speaking.filter(function (s) { return s.text === text; }); hit.forEach(function (s) { s.end(); }); return Promise.resolve().then(function () {}).then(function () {}); }
    var T = { run: run, endVoice: endVoice, notes: notes, ids: ids, spoken: function () { return speaking.map(function (s) { return s.text; }); } };
    function restore() { C.chiikuUi = origUi; C.sfx.note = origNote; app.remove(); }
    return withLogs([], function () { return fn(T); }).then(function (v) { restore(); return v; }, function (e) { restore(); throw e; });
  }
  C.test('maneko画面: 「よく きいてね」が おわるまで 最初の 音は 鳴らない', function () {
    return withFakeScreen(function (T) {
      return M().start(PID, 2).then(function () {
        T.run(5000);
        C.assertEq([S().phase, T.notes.length], ['demo', 0]);
        return T.endVoice(M().TEXT.listen);
      }).then(function () {
        T.run(5000);
        C.assertEq(T.notes.length, 2);
        C.assertEq(S().phase, 'input');
      });
    });
  });
  C.test('maneko画面: 鳴らす 音には その回の どうぶつの id を わたす、絵も その どうぶつ', function () {
    return withFakeScreen(function (T) {
      return M().start(PID, 5).then(function () {
        var ids = S().animals;
        var imgs = Array.prototype.map.call(document.querySelectorAll('#app .mn-ani img'), function (im) { return im.getAttribute('src'); });
        C.assertEq(imgs, ids.map(function (id) { return 'img/maneko/' + id + '.jpg'; }));
        var labels = Array.prototype.map.call(document.querySelectorAll('#app .mn-ani'), function (b) { return b.getAttribute('aria-label'); });
        C.assertEq(labels.length, 5);
        return T.endVoice(M().TEXT.listen).then(function () {
          T.run(8000);
          C.assertEq(T.ids.length > 0, true);
          T.notes.forEach(function (i, k) { C.assertEq(T.ids[k], ids[i]); });
        });
      });
    });
  });
  C.test('maneko画面: 「もういっかい きいてね」が おわるまで 次の お手本に いかない', function () {
    return withFakeScreen(function (T) {
      return M().start(PID, 2).then(function () { return T.endVoice(M().TEXT.listen); }).then(function () {
        T.run(5000);
        var s = S(); M()._press((s.seq[0] + 1) % 4);
        T.run(6000);
        C.assertEq(S().phase, 'wait');
        return T.endVoice(M().TEXT.retry);
      }).then(function () {
        T.run(1000);
        C.assertEq(S().phase, 'demo');
      });
    });
  });
  C.test('maneko画面: 「せいかい！」が おわるまで 次の お手本に いかない', function () {
    return withFakeScreen(function (T) {
      return M().start(PID, 2).then(function () { return T.endVoice(M().TEXT.listen); }).then(function () {
        T.run(5000);
        var s = S(); M()._press(s.seq[0]); M()._press(s.seq[1]);
        T.run(6000);
        C.assertEq([S().phase, S().len], ['wait', 2]);
        return T.endVoice(M().TEXT.ok);
      }).then(function () {
        T.run(1000);
        C.assertEq([S().phase, S().len], ['demo', 3]);
      });
    });
  });
})();
