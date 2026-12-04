/* ぬりえ（知育）のテスト。設計書：docs/superpowers/specs/2026-11-27-chiiku-nurie-design.md */
(function () {
  'use strict';
  var C = window.Chiid;
  function N() { return C.nurie; }
  var PID = 'p-nurie-test';
  function withLogs(logs, fn) {
    var S = C.storage, og = S.getLogs, ol = S.logAnswer, saved = [];
    S.getLogs = function () { return Promise.resolve(logs); };
    S.logAnswer = function (e) { saved.push(e); return Promise.resolve(); };
    return Promise.resolve().then(function () { return fn(saved); }).then(function (v) { S.getLogs = og; S.logAnswer = ol; return v; }, function (e) { S.getLogs = og; S.logAnswer = ol; throw e; });
  }
  function clearWorks(pid) { try { localStorage.removeItem(N().worksKey(pid)); } catch (e) {} }
  // w×h の 線（1）／すき間（0）を 文字で 書く
  function grid(rows) { var m = []; rows.forEach(function (r) { for (var i = 0; i < r.length; i++) m.push(r[i] === '#' ? 1 : 0); }); return Uint8Array.from(m); }
  function count(region) { var n = 0; for (var i = 0; i < region.length; i++) n += region[i]; return n; }

  C.test('nurie: 絵64まい（かんたん16・ふつう16・ちゅうくらい16・むずかしい16）・スタンプ40こ・色20（名前は ひらがな、絵は nurieData に ある）', function () {
    var n = N(), D = C.nurieData;
    C.assertEq(n.PICS.length, 64); C.assertEq(n.PICS.filter(function (p) { return p.scene; }).length, 48); C.assertEq(n.STAMPS.length, 40); C.assertEq(n.COLORS.length, 20);
    var bad = [];
    n.PICS.forEach(function (p) { if (!/^[ぁ-ゖー ]+$/.test(p.name)) bad.push(p.id + ' 名前'); if (!/^data:image\/png;base64,/.test(D.pics[p.id] || '')) bad.push(p.id + ' 絵'); });
    n.STAMPS.forEach(function (s) { if (!/^[ぁ-ゖー]+$/.test(s.name)) bad.push(s.id + ' 名前'); if (!/^data:image\/png;base64,/.test(D.stamps[s.id] || '')) bad.push(s.id + ' 絵'); });
    n.COLORS.forEach(function (c) { if (!/^[ぁ-ゖー]+$/.test(c.name)) bad.push(c.name); if (!/^#[0-9a-f]{6}$/.test(c.hex)) bad.push(c.hex); });
    if (bad.length) throw new Error(bad.slice(0, 5).join(' / '));
    C.assertEq(n.COLORS.map(function (c) { return c.name; }).indexOf('しろ') >= 0, true);
  });

  C.test('nurie: スタンプの 大きさは 5つ（とても ちいさい〜とても おおきい）、はじめは ふつう', function () {
    var n = N();
    C.assertEq(n.STAMP_SIZES.map(function (s) { return s.name; }), ['とても ちいさい', 'ちいさい', 'ふつう', 'おおきい', 'とても おおきい']);
    var px = n.STAMP_SIZES.map(function (s) { return s.px; });
    C.assertEq(px.every(function (v, i) { return i === 0 || v > px[i - 1]; }), true);
    C.assertEq([px[0] <= 32, px[4] <= n.SIZE / 2], [true, true]);
    return withLogs([], function () {
      return n.start(PID).then(function () {
        n._pick('inu');
        C.assertEq(n._state().stampSize, 'm');
        n._setStampSize('l');
        C.assertEq(n._state().stampSize, 'l');
        n._setStampSize('x');                     // ない 大きさは かえない
        C.assertEq(n._state().stampSize, 'l');
      });
    });
  });

  C.test('nurie: スタンプは 2ページに 20こずつ。うみの スタンプが 3こ いじょう、どうぶつは なし', function () {
    var n = N();
    C.assertEq(['neko', 'inu', 'usagi', 'kuma', 'kotori', 'kame'].filter(function (id) { return n.STAMPS.some(function (s) { return s.id === id; }); }), []);   // ぬりえに ある どうぶつは スタンプに しない
    C.assertEq(n.STAMP_PAGES, 2);
    C.assertEq([0, 1].map(function (t) { return n.STAMPS.filter(function (s) { return s.tab === t; }).length; }), [20, 20]);
    C.assertEq(['kai', 'makigai', 'hitode', 'sakana', 'tako', 'kurage'].filter(function (id) { return n.STAMPS.some(function (s) { return s.id === id; }); }).length, 6);
    var ids = {}; n.STAMPS.forEach(function (s) { if (ids[s.id]) throw new Error('おなじ id ' + s.id); ids[s.id] = 1; });
  });

  C.test('nurie: スタンプは なかまごとに ならぶ（1だん 5こ。1ページ：かざり・おいわい・そら・きせつ／2ページ：しょくぶつ・たべもの・うみ・むしと のりもの）', function () {
    var n = N();
    function page(t) { return n.STAMPS.filter(function (s) { return s.tab === t; }).map(function (s) { return s.id; }); }
    C.assertEq(page(0), ['hoshi', 'heart', 'kira', 'daiya', 'ribon',   // 1だんに 5こ。だんごとに なかま
      'kanmuri', 'yubiwa', 'onpu', 'fuusen', 'purezento',
      'taiyou', 'tsuki', 'kumo', 'niji', 'shizuku',
      'yuki', 'kasa', 'hanabi', 'tsurii', 'kyandi']);
    C.assertEq(page(1), ['hana', 'sakura', 'momiji', 'happa', 'kuroobaa',
      'ichigo', 'ringo', 'sakuranbo', 'keeki', 'aisu',
      'sakana', 'tako', 'kurage', 'kai', 'makigai',
      'hitode', 'chou', 'tentou', 'kuruma', 'densha']);
  });

  C.test('nurie: スタンプを えらぶと スタンプの道具に、色を えらぶと（スタンプの ときは）ぬる道具に もどる', function () {
    var n = N();
    return withLogs([], function () {
      return n.start(PID).then(function () {
        n._pick('inu');
        C.assertEq(n._state().tool, 'fill');
        n._chooseStamp('niji');
        C.assertEq([n._state().tool, n._state().stamp], ['stamp', 'niji']);
        n._chooseColor('#2f6fd6');
        C.assertEq([n._state().tool, n._state().color], ['fill', '#2f6fd6']);
        n._setTool('brush');
        n._chooseColor('#e2483d');
        C.assertEq([n._state().tool, n._state().color], ['brush', '#e2483d']);   // ふでの ときは ふでの まま
        n._chooseStamp('nai');                                                   // ない スタンプは えらばない
        C.assertEq(n._state().stamp, 'niji');
      });
    });
  });

  C.test('nurie: えらぶ画面の 矢印は ループする', function () {
    var n = N();
    C.assertEq(n.turnPage(0, -1, 4), 3); C.assertEq(n.turnPage(3, 1, 4), 0); C.assertEq(n.turnPage(1, 1, 4), 2);
    C.assertEq(n.pageCount(), 8);
  });

  C.test('nurie: スタンプは 1こずつ 覚え、タッチした スタンプ（上に あるもの）を 1こ 消せる', function () {
    var n = N();
    var list = [{ id: 'hoshi', x: 100, y: 100, px: 104 }, { id: 'heart', x: 130, y: 100, px: 104 }, { id: 'niji', x: 400, y: 400, px: 64 }];
    C.assertEq(n.hitStamp(list, 130, 100), 1);   // かさなって いたら 上（あとから 押した ほう）
    C.assertEq(n.hitStamp(list, 60, 100), 0);
    C.assertEq(n.hitStamp(list, 430, 400), -1);  // 小さい スタンプの 外
    C.assertEq(n.hitStamp(list, 250, 250), -1);
  });

  C.test('nurie: 拡大は 1〜4ばい、絵の そとが 見えない ように 動きを おさえる', function () {
    var n = N(), v;
    v = n.clampView({ scale: 6, x: 0, y: 0 }, 400, 400, 400); C.assertEq(v.scale, 4);
    v = n.clampView({ scale: 0.5, x: -50, y: 30 }, 400, 400, 400); C.assertEq([v.scale, v.x, v.y], [1, 0, 0]);
    v = n.clampView({ scale: 2, x: 100, y: -900 }, 400, 400, 400); C.assertEq([v.x, v.y], [0, -400]);
    v = n.clampView({ scale: 2, x: -150, y: -50 }, 400, 400, 400); C.assertEq([v.x, v.y], [-150, -50]);
    // 横向き（見える はば 500・高さ 400、紙 500×500 の 上下は かくれている）
    v = n.clampView({ scale: 2, x: 100, y: 100 }, 500, 400, 500); C.assertEq([v.x, v.y], [0, 50]);
    v = n.clampView({ scale: 2, x: -900, y: -900 }, 500, 400, 500); C.assertEq([v.x, v.y], [-500, -550]);
  });

  C.test('nurie: 余白は なし。紙は 絵と おなじ 512（正方形）。作品は 紙 ぜんぶ', function () {
    var n = N();
    C.assertEq([n.SIZE, n.PAD, n.CANVAS], [512, 0, 512]);
    C.assertEq(n.visibleRect(400, 400, 400), { x: 0, y: 0, w: 512, h: 512 });
  });

  C.test('nurie: 前の とちゅう保存（余白 つきの 640）は まん中の 絵の ところだけ 使う。スタンプも ずらし、余白に あった ものは すてる', function () {
    var n = N();
    // size が ない＝前の 640
    var old = { paint: 'x', stamps: [{ id: 'hoshi', x: 100, y: 200, px: 72 }, { id: 'heart', x: 20, y: 300, px: 72 }, { id: 'kira', x: 600, y: 300, px: 72 }] };
    var f = n.fitDraft(old);
    C.assertEq(f.off, 64);
    C.assertEq(f.stamps, [{ id: 'hoshi', x: 36, y: 136, px: 72 }]);
    var now = n.fitDraft({ paint: 'x', size: 512, stamps: [{ id: 'hoshi', x: 10, y: 20, px: 72 }] });
    C.assertEq([now.off, now.stamps], [0, [{ id: 'hoshi', x: 10, y: 20, px: 72 }]]);
    C.assertEq(n.fitDraft(null), { off: 0, stamps: [] });
  });

  C.test('nurie: できた！は 一度 聞く（はい で 保存、まだ で もどる）', function () {
    var n = N();
    clearWorks(PID);
    return withLogs([], function (saved) {
      return n.start(PID).then(function () {
        n._pick('inu');
        n._askDone();
        C.assertEq([n._state().phase, n._state().confirming], ['paint', true]);
        n._cancelDone();
        C.assertEq([n._state().phase, n._state().confirming, n.loadWorks(PID).length], ['paint', false, 0]);
        n._askDone(); n._confirmDone();
        C.assertEq([n._state().phase, n.loadWorks(PID).length, saved.length], ['done', 1, 1]);
        clearWorks(PID);
      });
    });
  });

  C.test('nurie: 作成日は「11がつ28にち」の形', function () {
    C.assertEq(N().dateText(new Date(2026, 10, 28, 9, 0).getTime()), '11がつ28にち');
    C.assertEq(N().dateText(new Date(2027, 0, 5).getTime()), '1がつ5にち');
  });

  C.test('nurie: 作品を 1まいだけ 消せる', function () {
    var n = N();
    clearWorks(PID);
    [1, 2, 3].forEach(function (i) { n.saveWork(PID, { pic: 'inu', at: i, img: 'data:image/jpeg;base64,AA' }); });
    n.deleteWork(PID, 2);
    C.assertEq(n.loadWorks(PID).map(function (w) { return w.at; }), [3, 1]);
    n.deleteWork(PID, 99);
    C.assertEq(n.loadWorks(PID).length, 2);
    clearWorks(PID);
  });

  C.test('nurie: けすを えらべる', function () {
    var n = N();
    return withLogs([], function () {
      return n.start(PID).then(function () {
        n._pick('inu');
        n._setTool('erase');
        C.assertEq(n._state().tool, 'erase');
        n._chooseColor('#e2483d');
        C.assertEq(n._state().tool, 'fill');    // けすの ときに 色を えらんだら ぬる に もどる
      });
    });
  });

  C.test('nurie: makeMask は 白に近い点（200以上）だけ すき間、それより こい点は 線', function () {
    var img = { width: 4, height: 1, data: Uint8ClampedArray.from([0, 0, 0, 255, 85, 85, 85, 255, 170, 170, 170, 255, 255, 255, 255, 255]) };
    C.assertEq(Array.from(N().makeMask(img)), [1, 1, 1, 0]);
  });

  C.test('nurie: fillRegion は 線で かこまれた 所だけ（線の下も 少し）。線の上は 近い所、ぬれない所は null', function () {
    var n = N();
    var m = grid([
      '..........',
      '..........',
      '..######..',
      '..#....#..',
      '..#....#..',
      '..#....#..',
      '..######..',
      '..........',
      '..........',
      '..........']);
    var inner = n.fillRegion(m, 10, 10, 5, 4, 0);
    C.assertEq(count(inner), 12);                 // 中の 4×3
    C.assertEq(inner[3 * 10 + 3], 1); C.assertEq(inner[0], 0);
    var withEdge = n.fillRegion(m, 10, 10, 5, 4, 1);
    C.assertEq(withEdge[2 * 10 + 4], 1);          // 線の下も ぬる
    C.assertEq(withEdge[1 * 10 + 4], 0);          // 線の むこうは ぬらない
    var outer = n.fillRegion(m, 10, 10, 0, 0, 0);
    C.assertEq(outer[4 * 10 + 4], 0); C.assertEq(count(outer), 100 - 12 - 18);
    C.assertEq(n.fillRegion(m, 10, 10, 2, 2, 0) !== null, true);   // 線の上 → 近い所
    C.assertEq(n.fillRegion(Uint8Array.from([1, 1, 1, 1]), 2, 2, 0, 0, 0), null);
  });

  C.test('nurie: paintRegion は ぬる所だけ 色を かえる', function () {
    var rgba = new Uint8ClampedArray(3 * 4).fill(255);
    N().paintRegion(rgba, Uint8Array.from([0, 1, 0]), '#e2483d');
    C.assertEq(Array.from(rgba.slice(4, 8)), [226, 72, 61, 255]);
    C.assertEq(Array.from(rgba.slice(0, 4)), [255, 255, 255, 255]);
  });

  C.test('nurie: どの 線の絵も、ぬれる所が いくつも ある（線が つながって いる）', function () {
    var n = N();
    return Promise.all(n.PICS.map(function (p) {
      return n.loadImage(C.nurieData.pics[p.id]).then(function (img) {
        var cv = document.createElement('canvas'); cv.width = n.SIZE; cv.height = n.SIZE;
        var g = cv.getContext('2d'); g.drawImage(img, 0, 0, n.SIZE, n.SIZE);
        var mask = n.makeMask(g.getImageData(0, 0, n.SIZE, n.SIZE));
        var outer = n.fillRegion(mask, n.SIZE, n.SIZE, 2, 2, 0);
        var free = 0; for (var i = 0; i < mask.length; i++) if (!mask[i]) free++;
        // 外がわだけで ぬれる所の ほとんどを しめるなら、線に すき間が あって 中まで もれている
        if (count(outer) > free * 0.9) throw new Error(p.id + ' は 外から 中まで もれる');
      });
    }));
  });

  function maskOf(id) {
    var n = N();
    return n.loadImage(C.nurieData.pics[id]).then(function (img) {
      var cv = document.createElement('canvas'); cv.width = n.SIZE; cv.height = n.SIZE;
      var g = cv.getContext('2d'); g.drawImage(img, 0, 0, n.SIZE, n.SIZE);
      return n.makeMask(g.getImageData(0, 0, n.SIZE, n.SIZE));
    });
  }
  C.test('nurie: かんたんな 絵は はしに 線が ない（見切れ・となりの 絵の 入りこみが ない）', function () {
    var n = N(), S = n.SIZE, bad = [];
    return Promise.all(n.PICS.filter(function (p) { return !p.scene; }).map(function (p) {
      return maskOf(p.id).then(function (m) {
        var hit = 0;
        for (var i = 0; i < S; i++) {
          for (var k = 0; k < 2; k++) hit += m[k * S + i] + m[(S - 1 - k) * S + i] + m[i * S + k] + m[i * S + S - 1 - k];
        }
        if (hit > 0) bad.push(p.id + '(' + hit + ')');
      });
    })).then(function () { if (bad.length) throw new Error('はしに 線: ' + bad.join(' ')); });
  });

  C.test('nurie: addFrame は 絵の まわりに 見えない 線を 引く（景色の 絵の 空と 地面を 余白で つなげない）', function () {
    var n = N(), w = 8, m = new Uint8Array(w * w);
    n.addFrame(m, w, 2, 2, 4);   // 絵は (2,2) から 4×4。まわり（1 と 6 の 行・列）に 線
    C.assertEq(m[1 * w + 1], 1); C.assertEq(m[1 * w + 6], 1); C.assertEq(m[6 * w + 3], 1); C.assertEq(m[4 * w + 1], 1);
    C.assertEq(m[3 * w + 3], 0); C.assertEq(m[0], 0);
    // 左上の 空と 左下の 地面は、絵の 中を 線が よこぎっていれば 余白を 通っても つながらない
    var m2 = new Uint8Array(w * w); for (var x = 2; x < 6; x++) m2[4 * w + x] = 1;
    n.addFrame(m2, w, 2, 2, 4);
    C.assertEq(n.fillRegion(m2, w, w, 3, 3, 0)[5 * w + 3], 0);
  });

  C.test('nurie: 景色の 絵（17まいめ から）は、上（空）と 下（地面・海）が べつの 場所', function () {
    var n = N(), S = n.SIZE, bad = [];
    var SKY_ONLY = ['fukurou'];   // 夜空に えだが のびる 絵。地面が ないので 上も 下も 同じ 空
    return Promise.all(n.PICS.filter(function (p) { return p.scene; }).filter(function (p) { return SKY_ONLY.indexOf(p.id) < 0; }).map(function (p) {
      return maskOf(p.id).then(function (m) {
        var top = n.fillRegion(m, S, S, S / 2, 40, 0), y = S - 4;   // 下は 絵の いちばん下の 近く（地面・海）
        if (!top) { bad.push(p.id + ' 上が ぬれない'); return; }
        var bottomIdx = -1;
        for (var dy = 0; dy < 12 && bottomIdx < 0; dy++) for (var dx = -60; dx <= 60; dx += 4) { var q = (y - dy) * S + S / 2 + dx; if (!m[q]) { bottomIdx = q; break; } }
        if (bottomIdx >= 0 && top[bottomIdx]) bad.push(p.id);
      });
    })).then(function () { if (bad.length) throw new Error('上と 下が つながっている: ' + bad.join(' ')); });
  });

  var PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
  C.test('nurie: とちゅう保存（保存・一覧・読みこみ・消す）。プロフィールと 絵ごとに 1つ', function () {
    var n = N(), P = PID + '-d';
    return n.deleteDraft(P, 'neko').then(function () { return n.deleteDraft(P, 'inu'); }).then(function () {
      return n.saveDraft(P, 'neko', { paint: PNG1, stamps: [{ id: 'hoshi', x: 10, y: 20, px: 64 }], thumb: PNG1 });
    }).then(function () {
      return n.saveDraft(P, 'neko', { paint: PNG1, stamps: [], thumb: PNG1 });   // 同じ絵は うわがき
    }).then(function () { return n.listDrafts(P); }).then(function (list) {
      C.assertEq(Object.keys(list), ['neko']);
      C.assertEq(list.neko.thumb, PNG1);
      C.assertEq(typeof list.neko.at, 'number');
      return n.listDrafts(PID + '-other');
    }).then(function (other) {
      C.assertEq(Object.keys(other), []);
      return n.loadDraft(P, 'neko');
    }).then(function (d) {
      C.assertEq([d.paint, d.stamps.length], [PNG1, 0]);
      C.assertEq(d.size, 512);   // 紙の 大きさも 保存（前の 640 と 見分ける）
      return n.deleteDraft(P, 'neko');
    }).then(function () { return n.loadDraft(P, 'neko'); }).then(function (d) { C.assertEq(d, null); });
  });

  C.test('nurie: とちゅうの 絵を えらぶと「つづき／はじめから」。はじめからは とちゅう保存を 消す。できた！でも 消す', function () {
    var n = N(), P = PID + '-r';
    clearWorks(P);
    return withLogs([], function () {
      return n.saveDraft(P, 'neko', { paint: PNG1, stamps: [], thumb: PNG1 }).then(function () {
        return n.start(P);
      }).then(function () {
        C.assertEq(n._state().drafts.indexOf('neko') >= 0, true);
        n._pick('neko');
        C.assertEq([n._state().phase, n._state().askPic], ['resume', 'neko']);
        return n._resume(false);
      }).then(function () {
        C.assertEq(n._state().phase, 'paint');
        return n.loadDraft(P, 'neko');
      }).then(function (d) {
        C.assertEq(d, null);
        return n.saveDraft(P, 'inu', { paint: PNG1, stamps: [], thumb: PNG1 });
      }).then(function () { return n.start(P); }).then(function () {
        n._pick('inu');
        return n._resume(true);
      }).then(function () {
        C.assertEq([n._state().phase, n._state().pic], ['paint', 'inu']);
        n._askDone(); n._confirmDone();
        return n.flushDraftOps();
      }).then(function () { return n.loadDraft(P, 'inu'); }).then(function (d) {
        C.assertEq(d, null);
        clearWorks(P);
      });
    });
  });

  C.test('nurie: 作品は 新しい順に 20まいまで。プロフィールごとに 分かれる', function () {
    var n = N();
    clearWorks(PID); clearWorks(PID + '2');
    for (var i = 0; i < 22; i++) n.saveWork(PID, { pic: 'inu', at: i, img: 'data:image/jpeg;base64,AA' + i });
    var w = n.loadWorks(PID);
    C.assertEq(w.length, n.MAX_WORKS); C.assertEq(n.MAX_WORKS, 20);
    C.assertEq(w[0].at, 21); C.assertEq(w[19].at, 2);
    C.assertEq(n.loadWorks(PID + '2').length, 0);
    clearWorks(PID);
  });

  C.test('nurie: えらぶ → ぬる → できた で 作品が 1まい ふえ、記録は true', function () {
    var n = N();
    clearWorks(PID);
    return withLogs([], function (saved) {
      return n.start(PID).then(function () {
        C.assertEq(n._state().phase, 'select');
        n._pick('neko');
        C.assertEq(n._state().phase, 'paint'); C.assertEq(n._state().pic, 'neko');
        n._done();
        C.assertEq(n._state().phase, 'done');
        C.assertEq(n.loadWorks(PID).length, 1); C.assertEq(n.loadWorks(PID)[0].pic, 'neko');
        C.assertEq(JSON.stringify([saved[0].area, saved[0].itemId, saved[0].correct]), JSON.stringify(['nurie', 'neko', true]));
        clearWorks(PID);
      });
    });
  });

  C.test('nurie: ホーム・親画面・カードの色・PRECACHE', function () {
    C.assertEq(C.chiikuHome.ORDER.indexOf('nurie') >= 0, true);
    return fetch('../shared/parent.js').then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/nurie: 'ぬりえ'/.test(t), true);
      return fetch('../app-chiiku/app.css');
    }).then(function (r) { return r.text(); }).then(function (t) {
      C.assertEq(/\.hc-nurie \{ background:/.test(t), true);
      return fetch('../sw.js');
    }).then(function (r) { return r.text(); }).then(function (t) {
      ['app-chiiku/nurie.js', 'app-chiiku/nurie-data.js'].forEach(function (f) { if (t.indexOf("'" + f + "'") < 0) throw new Error(f + ' が PRECACHE にない'); });
    });
  });
})();
