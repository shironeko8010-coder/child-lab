/* 声の保存（shared/sw-voice.js）のテスト。にせの caches で、版を上げても 声を ダウンロードし直さないことを確かめる */
(function () {
  'use strict';
  var C = window.Chiid;
  function V() { return window.ChiidSwVoice; }
  // にせの CacheStorage。add は「ダウンロード」として 数える
  function fakeCaches(start) {
    var store = {}, fetched = [];
    function cache(name) {
      var m = store[name] = store[name] || {};
      return {
        match: function (u) { return Promise.resolve(m[u]); },
        put: function (u, r) { m[u] = r; return Promise.resolve(); },
        add: function (u) { fetched.push(u); if (/bad/.test(u)) return Promise.reject(new Error('404')); m[u] = 'net:' + u; return Promise.resolve(); },
        keys: function () { return Promise.resolve(Object.keys(m).map(function (u) { return { url: u }; })); },
        'delete': function (u) { var had = u in m; delete m[(u && u.url) || u]; return Promise.resolve(had); }
      };
    }
    Object.keys(start || {}).forEach(function (n) { store[n] = start[n]; });
    return {
      store: store, fetched: fetched,
      open: function (n) { return Promise.resolve(cache(n)); },
      match: function (u) { for (var n in store) if (store[n][u]) return Promise.resolve(store[n][u]); return Promise.resolve(undefined); },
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
  C.test('sw-voice: 声の ファイルかどうか', function () {
    C.assertEq([V().isVoice('https://x/child-lab/voice/z/a.ogg'), V().isVoice('https://x/voice/z/a.ogg'), V().isVoice('https://x/app-chiiku/a.js')], [true, true, false]);
  });
})();
