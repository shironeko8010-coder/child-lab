/* トップ画面（top.js）のテスト。テストのページには汽車の画面が無いので、行き先と「画面が無いときは何もしない」を確かめる */
(function () {
  'use strict';
  var C = window.Chiid;

  C.test('top: 車両の行き先は ちいく・べんきょう の画面', function () {
    C.assertEq(C.top.TARGET.chiiku, 'app-chiiku/index.html');
    C.assertEq(C.top.TARGET.benkyo, 'app-benkyo/index.html');
  });

  C.test('top: アプリの名前は「はてなの きっぷ」、バージョンは 1.57.1', function () {
    C.assertEq(C.top.APP_NAME, 'はてなの きっぷ');
    C.assertEq(C.top.VERSION, '1.57.1');
  });

  C.test('top: 画面が無いときは start / go をよんでも 何もしない（音も鳴らさない）', function () {
    C.sfx._reset();
    C.top.start();
    C.top.go('chiiku', null);
    C.assertEq(C.top._state().started, false);
    C.assertEq(C.top._state().going, false);
    C.assertEq(C.sfx.isBgmPlaying(), false);
    C.sfx._reset();
  });
  // ホーム画面に出る名前（manifest.json）と、トップの看板・title が アプリの名前と そろっている
  C.test('top: manifest と トップの看板・title が アプリの名前と同じ', function () {
    if (!/^https?:$/.test(location.protocol)) return;
    return Promise.all([
      fetch('../manifest.json').then(function (r) { return r.json(); }),
      fetch('../index.html').then(function (r) { return r.text(); })
    ]).then(function (res) {
      var m = res[0], doc = new DOMParser().parseFromString(res[1], 'text/html');
      C.assertEq(m.name, C.top.APP_NAME);
      C.assertEq(m.short_name, C.top.APP_NAME);
      C.assertEq(doc.title, C.top.APP_NAME);
      var sign = doc.querySelector('.sign');
      C.assertEq(sign ? sign.textContent.replace(/\s/g, '') : '', C.top.APP_NAME.replace(/\s/g, ''));
    });
  });

  C.test('top: startAtHome は 画面が 無いとき 何も しない', function () {
    C.sfx._reset();
    C.top.startAtHome();
    C.assertEq(C.top._state().started, false);
    C.assertEq(C.sfx.isBgmPlaying(), false);
    C.sfx._reset();
  });

  /* ---------- えらぶ画面：ちいく号に 妹、べんきょう号に 姉（2026-12-07） ---------- */
  C.test('top: ちいく号の 窓に 妹、べんきょう号の 窓に 姉の 絵', function () {
    if (!/^https?:$/.test(location.protocol)) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html');
      var a = doc.querySelector('.car[data-kind="chiiku"] .win img'), b = doc.querySelector('.car[data-kind="benkyo"] .win img');
      C.assertEq(a ? a.getAttribute('src') : '', 'img/top/imouto.jpg');
      C.assertEq(b ? b.getAttribute('src') : '', 'img/top/ane.jpg');
      C.assertEq(a.getAttribute('alt'), '');   // 名前は 車両の aria-label で 読む
    });
  });

  C.test('top: ひよこと 本は 機関車の 前の 飾り（ヘッドマーク）に うつす', function () {
    if (!/^https?:$/.test(location.protocol)) return;
    return fetch('../index.html', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html');
      var rows = doc.querySelectorAll('.row');
      C.assertEq(!!rows[0].querySelector('.eng .hm.hm-chick'), true);
      C.assertEq(!!rows[1].querySelector('.eng .hm.hm-book'), true);
      C.assertEq(doc.querySelectorAll('.win svg').length, 0);
    });
  });

  C.test('top: 姉妹の 絵は インストールで 保存する（sw.js）・ファイルが ある', function () {
    if (!/^https?:$/.test(location.protocol)) return;
    return Promise.all([
      fetch('../sw.js', { cache: 'reload' }).then(function (r) { return r.text(); }),
      fetch('../img/top/imouto.jpg', { cache: 'reload' }), fetch('../img/top/ane.jpg', { cache: 'reload' })
    ]).then(function (res) {
      C.assertEq(res[0].indexOf("'img/top/imouto.jpg'") >= 0 && res[0].indexOf("'img/top/ane.jpg'") >= 0, true);
      C.assertEq(res[1].status, 200); C.assertEq(res[2].status, 200);
    });
  });
})();
