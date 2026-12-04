/* 声の保存（shared/sw-voice.js）のテスト。にせの caches で、版を上げても 声を ダウンロードし直さないことを確かめる */
(function () {
  'use strict';
  var C = window.Chiid;
  function V() { return window.ChiidSwVoice; }
  // にせの CacheStorage。add は「ダウンロード」として 数える
  function fakeCaches(start) {
    var store = {}, fetched = [], matchOpts = [];
    function cache(name) {
      var m = store[name] = store[name] || {};
      return {
        match: function (u, o) { matchOpts.push(o); return Promise.resolve(m[(u && u.url) || u]); },
        put: function (u, r) { m[u] = r; return Promise.resolve(); },
        add: function (u) { fetched.push(u); if (/bad/.test(u)) return Promise.reject(new Error('404')); m[u] = 'net:' + u; return Promise.resolve(); },
        keys: function () { return Promise.resolve(Object.keys(m).map(function (u) { return { url: u }; })); },
        'delete': function (u) { var had = u in m; delete m[(u && u.url) || u]; return Promise.resolve(had); }
      };
    }
    Object.keys(start || {}).forEach(function (n) { store[n] = start[n]; });
    return {
      store: store, fetched: fetched, matchOpts: matchOpts,
      open: function (n) { return Promise.resolve(cache(n)); },
      match: function (u, o) { matchOpts.push(o); u = (u && u.url) || u; for (var n in store) if (store[n][u]) return Promise.resolve(store[n][u]); return Promise.resolve(undefined); },
      keys: function () { return Promise.resolve(Object.keys(store)); },
      'delete': function (n) { delete store[n]; return Promise.resolve(true); }
    };
  }
  var U = ['https://x/voice/z/a.ogg', 'https://x/voice/z/b.ogg', 'https://x/voice/z/c.ogg'];

  C.test('sw-voice: 声は 版と べつの 保存場所（版を 上げても 消さない）', function () {
    C.assertEq(V().VOICE_CACHE, 'chiid-voice');
    C.assertEq(V().staleCaches(['chiid-v72', 'chiid-v73', 'chiid-voice', 'other'], 'chiid-v73'), ['chiid-v72', 'other']);
  });
  C.test('sw-voice: はじめては ぜんぶ ダウンロード、2回めは 足りない分だけ', function () {
    var cs = fakeCaches();
    return V().sync(cs, U).then(function (r) {
      C.assertEq([r.fetched, r.copied, r.had], [3, 0, 0]);
      return V().sync(cs, U.concat(['https://x/voice/z/d.ogg']));
    }).then(function (r) {
      C.assertEq([r.fetched, r.copied, r.had], [1, 0, 3]);
      C.assertEq(cs.fetched.slice(-1), ['https://x/voice/z/d.ogg']);
    });
  });
  C.test('sw-voice: 前の版の 保存に ある声は ダウンロードせずに うつす', function () {
    var old = {}; U.forEach(function (u) { old[u] = 'old:' + u; });
    var cs = fakeCaches({ 'chiid-v73': old });
    return V().sync(cs, U).then(function (r) {
      C.assertEq([r.fetched, r.copied], [0, 3]);
      C.assertEq(cs.store['chiid-voice'][U[0]], 'old:' + U[0]);
    });
  });
  C.test('sw-voice: adopt は 前の版の 保存から うつすだけで、ダウンロードは しない', function () {
    var old = {}; old[U[0]] = 'old0'; old[U[1]] = 'old1';
    var cs = fakeCaches({ 'chiid-v73': old });
    return V().adopt(cs, U).then(function (n) {
      C.assertEq([n, cs.fetched.length], [2, 0]);
      C.assertEq(Object.keys(cs.store['chiid-voice']).sort(), U.slice(0, 2));
    });
  });
  C.test('sw-voice: とれない声が あっても ほかは 保存する。使わなくなった声は 消す', function () {
    var cs = fakeCaches();
    return V().sync(cs, U.concat(['https://x/voice/z/bad.ogg'])).then(function (r) {
      C.assertEq([r.fetched, r.failed], [3, 1]);
      return V().prune(cs, U.slice(1));
    }).then(function (n) {
      C.assertEq(n, 1);
      C.assertEq(Object.keys(cs.store['chiid-voice']).sort(), U.slice(1));
    });
  });
  C.test('sw-voice: 3つの ページの 中の script が 正しく 読める（オフラインの 登録が こわれて いない）', function () {
    if (!/^https?:$/.test(location.protocol)) return;
    return Promise.all(['../index.html', '../app-chiiku/index.html', '../app-benkyo/index.html'].map(function (p) {
      return fetch(p).then(function (r) { return r.text(); }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html'), n = 0;
        doc.querySelectorAll('script:not([src])').forEach(function (s) { new Function(s.textContent); if (/chiid-sync-voices/.test(s.textContent)) n++; });
        if (n !== 1) throw new Error(p + ' に 声の 知らせが ない');
      });
    }));
  });
  // 声は 9千こ以上 あるので、ignoreSearch（ぜんぶを 1つずつ 見比べる 探し方）を 使うと タブレットで 数百ミリ秒〜 かかる（ver 1.48〜1.49 の 声の おくれ）
  C.test('sw-voice: 保存した 声は ファイル名ぴったりで 探して すぐ 返す（ネットに 行かない）', function () {
    var st = {}; st[U[0]] = 'saved0';
    var cs = fakeCaches({ 'chiid-voice': st }), net = [];
    return V().respond(cs, { url: U[0] }, function (q) { net.push(q); return Promise.resolve('net'); }).then(function (r) {
      C.assertEq([r, net.length], ['saved0', 0]);
      cs.matchOpts.forEach(function (o) { if (o && o.ignoreSearch) throw new Error('ignoreSearch で 探している'); });
    });
  });
  C.test('sw-voice: 保存して いない 声は ネットから とって 保存する', function () {
    var cs = fakeCaches();
    var res = { ok: true, status: 200, clone: function () { return 'copy'; } };
    return V().respond(cs, { url: U[1] }, function () { return Promise.resolve(res); }).then(function (r) {
      C.assertEq(r, res);
      C.assertEq(cs.store['chiid-voice'][U[1]], 'copy');
    });
  });
  // 声を 鳴らす 部品は「一部分ください（Range）」と 頼むので、返事は 206（一部分）。206 は 保存できないので、ぜんぶの 形で 取りなおして 保存する
  C.test('sw-voice: 押したときに 取った 声は、ぜんぶの 形（200）で 取りなおして 保存する', function () {
    var cs = fakeCaches(), asked = [];
    var full = { ok: true, status: 200, clone: function () { return 'full-copy'; } };
    var range = { url: U[2], headers: { Range: 'bytes=0-' } };
    return V().respond(cs, range, function (q) { asked.push(q); return Promise.resolve(typeof q === 'string' ? full : { ok: true, status: 206 }); }).then(function (r) {
      C.assertEq(asked, [U[2]]);
      C.assertEq(r, full);
      C.assertEq(cs.store['chiid-voice'][U[2]], 'full-copy');
    });
  });
  C.test('sw-voice: アプリ本体の 予備は いまの版の 保存だけを 探す（声の 保存は 見ない）', function () {
    var app = {}; app['https://x/a.js'] = 'appA';
    var cs = fakeCaches({ 'chiid-voice': {}, 'chiid-v76': app });
    cs.match = function () { throw new Error('ぜんぶの 保存を 探している'); };
    return V().appMatch(cs, 'chiid-v76', { url: 'https://x/a.js' }).then(function (r) { C.assertEq(r, 'appA'); });
  });
  C.test('sw-voice: 親画面の「保存した声」の数（使っている声のうち 保存場所に ある数）', function () {
    var st = {}; st['https://x/voice/z/a1.ogg'] = 1; st['https://x/voice/z/b2.ogg'] = 1; st['https://x/voice/z/old.ogg'] = 1;
    var cs = fakeCaches({ 'chiid-voice': st });
    var g = { dir: 'voice/z/', ext: '.ogg', clips: { 'あ': 'a1', 'い': 'b2', 'う': 'c3', 'え': 'a1' } };
    return C.parent.voiceCount(cs, g).then(function (r) { C.assertEq(r, { saved: 2, total: 3 }); });
  });
  C.test('sw-voice: 声の ファイルかどうか', function () {
    C.assertEq([V().isVoice('https://x/child-lab/voice/z/a.ogg'), V().isVoice('https://x/voice/z/a.ogg'), V().isVoice('https://x/app-chiiku/a.js')], [true, true, false]);
  });
})();
