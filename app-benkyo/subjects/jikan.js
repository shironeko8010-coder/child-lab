/* 「時こくと時間」の出題・判定（画面には触らない）。Chiid.jikan
   問題の種類：read（読む）・set（針を合わせる）・after／before（何分後・何分前）・span（何分間）・
               hm／mh（1時間20分 ⇔ 80分）・ampm（午前・午後）。
   時刻は 12時を0とした分（0〜719）か { h: 1〜12, m: 0〜59 }。記録は area='jikan'。
   設計書：docs/superpowers/specs/2026-12-03-benkyo-jikan-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  var AREA = 'jikan', MAX_LEVEL = 4, ROUND_SIZE = 10, STAR_EVERY = 5, MAX_DIGITS = 3;
  var HALF = 720;
  var TEXT = { choose: 'どれに する？' };
  var LEVEL_SUB = { 1: '5{分|ふん}ずつ', 2: '1{分|ぷん}ずつ', 3: '{何分間|なんぷんかん}', 4: 'むずかしい' };
  var KINDS = {
    1: ['read', 'set'],
    2: ['read', 'set', 'after', 'before'],
    3: ['read', 'set', 'span', 'ampm'],
    4: ['read', 'set', 'after', 'before', 'span', 'hm', 'mh']
  };
  // 午前・午後の場面（絵は img/jikan/<id>.jpg）
  var SCENES = [
    { id: 'hinode', text: '日の出を 見る', h: 6, ap: '午前' },
    { id: 'okiru', text: '{朝|あさ}、おきる', h: 6, ap: '午前' },
    { id: 'asagohan', text: '{朝|あさ}ごはんを {食|た}べる', h: 7, ap: '午前' },
    { id: 'taisou', text: '{夏|なつ}{休|やす}みの ラジオたいそう', h: 7, ap: '午前' },
    { id: 'gakkou', text: '学校へ {行|い}く', h: 8, ap: '午前' },
    { id: 'jugyou', text: '{朝|あさ}の 2{時間目|じかんめ}の じゅぎょう', h: 10, ap: '午前' },
    { id: 'oyatsu', text: 'おやつを {食|た}べる', h: 3, ap: '午後' },
    { id: 'kaeru', text: '学校から {帰|かえ}る', h: 4, ap: '午後' },
    { id: 'yuuyake', text: '{夕|ゆう}やけを 見る', h: 5, ap: '午後' },
    { id: 'yuugohan', text: '{夕|ゆう}ごはんを {食|た}べる', h: 6, ap: '午後' },
    { id: 'hanabi', text: '{花火|はなび}を 見る', h: 8, ap: '午後' },
    { id: 'neru', text: 'よる、ねる', h: 9, ap: '午後' }
  ];

  function lvOf(l) { return Math.max(1, Math.min(MAX_LEVEL, Number(l) || 1)); }
  function pos(n) { return ((n % HALF) + HALF) % HALF; }
  function timeOf(total) { var t = pos(total); return { h: Math.floor(t / 60) || 12, m: t % 60 }; }
  function totalOf(h, m) { return pos((h % 12) * 60 + m); }
  function handAngles(total) { var t = pos(total); return { hour: t * 0.5, minute: (t % 60) * 6 }; }

  /* ---------- 針を回す ---------- */
  function setStep(level) { return lvOf(level) <= 2 ? 5 : 1; }
  // deg：指の向き（12時が0度、時計回り）。いまの分から 近い方へ動かす
  function turnTo(total, deg, step) {
    var m = Math.round(deg / 6 / step) * step % 60, d = m - pos(total) % 60;
    if (d >= 30) d -= 60;
    if (d < -30) d += 60;
    return pos(total + d);
  }
  function startOf(q, rng) {
    var off = Math.min(2, Math.floor((rng || Math.random)() * 3)) - 1;
    return pos((q.show.h % 12 + off) * 60);
  }

  /* ---------- 問題 ---------- */
  function kindsFor(level) { return KINDS[lvOf(level)]; }
  function idsFor(level, kind) {
    var lv = lvOf(level), out = [], h, m, i, n;
    if (kind === 'ampm') return SCENES.map(function (s) { return 'ampm:' + s.id; });
    if (kind === 'hm' || kind === 'mh') {
      for (n = 65; n <= 175; n += 5) if (n % 60) out.push(kind + ':' + n);
      return out;
    }
    var step = kind === 'read' ? (lv === 1 ? 5 : 1) : kind === 'set' ? setStep(lv) : 5;
    var cross = lv === 4;
    var lens = kind === 'span' ? [10, 15, 20, 25, 30, 35, 40, 45, 50] : cross ? [10, 15, 20, 30, 40] : [10, 20, 30];
    for (h = 1; h <= 12; h++) {
      for (m = 0; m < 60; m += step) {
        if (kind === 'read') { if (m || lv === 1) out.push('read:' + h + ':' + m); continue; }
        if (kind === 'set') { if (m) out.push('set:' + h + ':' + m); continue; }
        for (i = 0; i < lens.length; i++) {
          n = lens[i];
          var end = kind === 'before' ? m - n : m + n;
          if ((end < 0 || end >= 60) !== cross) continue;
          if (kind !== 'span' && end % 60 === 0) continue;
          out.push(kind + ':' + h + ':' + m + ':' + n);
        }
      }
    }
    return out;
  }
  function sceneOf(id) { return SCENES.filter(function (s) { return s.id === id; })[0] || null; }

  function makeQuestion(id) {
    var p = String(id).split(':'), k = p[0], q = { id: String(id), kind: k, boxes: [], answer: [], choices: null, show: {} };
    if (k === 'ampm') {
      q.show = { scene: sceneOf(p[1]) };
      q.choices = ['午前', '午後'];
      q.answer = [q.show.scene.ap];
      return q;
    }
    if (k === 'hm' || k === 'mh') {
      var n = Number(p[1]);
      q.show = { n: n, hh: Math.floor(n / 60), mm: n % 60 };
      q.boxes = k === 'hm' ? ['分'] : ['時間', '分'];
      q.answer = k === 'hm' ? [n] : [q.show.hh, q.show.mm];
      return q;
    }
    var h = Number(p[1]), m = Number(p[2]), len = Number(p[3]), t = totalOf(h, m);
    q.show = { h: h, m: m, total: t };
    if (k === 'read') {
      q.boxes = m ? ['時', '分'] : ['時'];
      q.answer = m ? [h, m] : [h];
    } else if (k === 'set') {
      q.answer = [h, m];
    } else if (k === 'span') {
      q.show.len = len;
      q.show.end = timeOf(t + len);
      q.boxes = ['分間'];
      q.answer = [len];
    } else {
      var r = timeOf(k === 'after' ? t + len : t - len);
      q.show.len = len;
      q.boxes = ['時', '分'];
      q.answer = [r.h, r.m];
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
    return makeQuestion(C.adaptive.pickWeighted(ids, opts.missCounts || {}, rng) || ids[0]);
  }

  /* ---------- 判定 ---------- */
  function isEmpty(q, input) {
    if (q.kind === 'ampm') return !input;
    if (q.kind === 'set') return !input || !input.moved;
    return q.boxes.some(function (u, i) { return !input || input[i] == null || String(input[i]) === ''; });
  }
  function check(q, input) {
    if (q.kind === 'ampm') return input === q.answer[0];
    if (q.kind === 'set') return pos(input.total) === q.show.total;
    return q.answer.every(function (n, i) { return /^[0-9]{1,3}$/.test(String(input[i])) && Number(input[i]) === n; });
  }
  function newAttempt() { return { tries: 0 }; }
  function submit(attempt, q, input) {
    if (isEmpty(q, input)) return { kind: 'empty' };
    if (check(q, input)) return { kind: 'correct' };
    attempt.tries++;
    return { kind: attempt.tries >= 2 ? 'reveal' : 'retry' };
  }

  /* ---------- 読みがな ---------- */
  var HOUR = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'しち', 'はち', 'く', 'じゅう', 'じゅういち', 'じゅうに'];
  var ONES = ['', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん'];
  var TENS = ['', '', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  function hourYomi(h) { return HOUR[h] + 'じ'; }
  function minYomi(n) {
    var s = n >= 100 ? 'ひゃく' : '', t = Math.floor(n / 10) % 10, o = n % 10;
    if (n === 100) return 'ひゃっぷん';
    if (o === 0) return s + TENS[t] + 'じゅっぷん';
    return s + (t ? TENS[t] + 'じゅう' : '') + ONES[o];
  }
  function timeParts(h, m, tail) {
    tail = tail || '';
    return m ? hourYomi(h) + '｜' + minYomi(m) + tail : hourYomi(h) + tail;
  }
  // 画面の文（ふりがなつき）
  function minShown(n) { return n + '{分|' + (/ぷん$/.test(minYomi(n)) ? 'ぷん' : 'ふん') + '}'; }
  function timeShown(h, m) { return h + '{時|じ}' + (m ? minShown(m) : ''); }
  function promptText(q) {
    var s = q.show;
    if (q.kind === 'read') return 'この とけいは {何時|なんじ}' + (s.m ? ' {何分|なんぷん}' : '') + '？';
    if (q.kind === 'set') return timeShown(s.h, s.m) + 'に {合|あ}わせよう';
    if (q.kind === 'after') return timeShown(s.h, s.m) + 'の ' + minShown(s.len) + '{後|ご}は？';
    if (q.kind === 'before') return timeShown(s.h, s.m) + 'の ' + minShown(s.len) + '{前|まえ}は？';
    if (q.kind === 'span') return timeShown(s.h, s.m) + 'から ' + timeShown(s.end.h, s.end.m) + 'まで {何分間|なんぷんかん}？';
    if (q.kind === 'hm') return s.hh + '{時間|じかん}' + minShown(s.mm) + 'は {何分|なんぷん}？';
    if (q.kind === 'mh') return minShown(s.n) + 'は {何時間|なんじかん} {何分|なんぷん}？';
    return s.scene.text + '。' + s.scene.h + '{時|じ}は どっち？';
  }
  function yomi(t) { return String(t).replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '$2'); }

  /* ---------- 声（「｜」で部品をつなぐ） ---------- */
  function speakText(q) {
    var s = q.show;
    if (q.kind === 'read') return s.m ? 'この とけいは なんじ なんぷん？' : 'この とけいは なんじ？';
    if (q.kind === 'set') return timeParts(s.h, s.m) + '｜に あわせよう。';
    if (q.kind === 'after' || q.kind === 'before') {
      return timeParts(s.h, s.m, 'の') + '｜' + minYomi(s.len) + (q.kind === 'after' ? 'ごは' : 'まえは') + ' なんじ なんぷん？';
    }
    if (q.kind === 'span') return timeParts(s.h, s.m, 'から') + '｜' + timeParts(s.end.h, s.end.m, 'まで') + '｜なんぷんかん？';
    if (q.kind === 'hm') return s.hh + 'じかん｜' + minYomi(s.mm) + 'は｜なんぷん？';
    if (q.kind === 'mh') return minYomi(s.n) + 'は｜なんじかん なんぷん？';
    return yomi(s.scene.text) + '。｜' + hourYomi(s.scene.h) + 'は｜ごぜん？ ごご？';
  }
  function answerText(q) {
    var a = q.answer, body;
    if (q.kind === 'ampm') body = a[0] === '午前' ? 'ごぜん' : 'ごご';
    else if (q.kind === 'span') body = minYomi(a[0]) + 'かん';
    else if (q.kind === 'hm') body = minYomi(a[0]);
    else if (q.kind === 'mh') body = a[0] + 'じかん｜' + minYomi(a[1]);
    else body = timeParts(a[0], a[1] || 0);
    return 'こたえは｜' + body + '｜だよ。｜つぎは できるよ！';
  }
  function answerShown(q) {
    var a = q.answer;
    if (q.kind === 'ampm') return a[0] === '午前' ? '{午前|ごぜん}' : '{午後|ごご}';
    if (q.kind === 'span') return minShown(a[0]) + '{間|かん}';
    if (q.kind === 'hm') return minShown(a[0]);
    if (q.kind === 'mh') return a[0] + '{時間|じかん}' + minShown(a[1]);
    return timeShown(a[0], a[1] || 0);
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

  C.jikan = {
    AREA: AREA, MAX_LEVEL: MAX_LEVEL, ROUND_SIZE: ROUND_SIZE, STAR_EVERY: STAR_EVERY, MAX_DIGITS: MAX_DIGITS,
    TEXT: TEXT, LEVEL_SUB: LEVEL_SUB, SCENES: SCENES,
    kindsFor: kindsFor, idsFor: idsFor, makeQuestion: makeQuestion, pickQuestion: pickQuestion,
    timeOf: timeOf, handAngles: handAngles, setStep: setStep, turnTo: turnTo, startOf: startOf,
    isEmpty: isEmpty, check: check, newAttempt: newAttempt, submit: submit,
    hourYomi: hourYomi, minYomi: minYomi, minShown: minShown, promptText: promptText,
    speakText: speakText, answerText: answerText, answerShown: answerShown, progressFromLogs: progressFromLogs
  };
})();
