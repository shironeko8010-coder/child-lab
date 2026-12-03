/* 読み上げの声の保存（Service Worker から importScripts で使う。テストからも読む）。self.ChiidSwVoice
   声のファイル（voice/z/<id>.ogg）は、中身が変わると 名前も変わる（tools/voice/make.pl）。
   そのため 版（CACHE_NAME）とは べつの 保存場所 'chiid-voice' に 入れ、版を 上げても 消さない。
   足りない声だけを 入れる。前の版の 保存に あれば、ダウンロードせずに うつす。 */
(function (g) {
  'use strict';
  var VOICE_CACHE = 'chiid-voice';
  var BATCH = 40;

  function isVoice(url) { return /\/voice\/z\/[^/]+\.ogg$/.test(String(url).split('?')[0]); }
  // 消してよい 保存場所（いまの版と 声の 保存場所 いがい）
  function staleCaches(keys, current) { return keys.filter(function (k) { return k !== current && k !== VOICE_CACHE; }); }

  // urls（声の ファイルの 絶対URL）を そろえる。{ had, copied, fetched, failed } を返す
  function sync(cs, urls) {
    var r = { had: 0, copied: 0, fetched: 0, failed: 0 }, i = 0;
    return cs.open(VOICE_CACHE).then(function (v) {
      function one(u) {
        return v.match(u).then(function (hit) {
          if (hit) { r.had++; return; }
          return cs.match(u).then(function (old) {
            if (old) { r.copied++; return v.put(u, old); }
            return v.add(u).then(function () { r.fetched++; }, function () { r.failed++; });
          });
        }).catch(function () { r.failed++; });
      }
      function batch() {
        if (i >= urls.length) return r;
        var part = urls.slice(i, i + BATCH); i += BATCH;
        return Promise.all(part.map(one)).then(batch);
      }
      return batch();
    });
  }
  // 前の版の 保存に ある 声を うつすだけ（ダウンロードは しない。インストールの 中で 使う）。うつした数を 返す
  function adopt(cs, urls) {
    var n = 0, i = 0;
    return cs.open(VOICE_CACHE).then(function (v) {
      function one(u) {
        return v.match(u).then(function (hit) {
          if (hit) return;
          return cs.match(u).then(function (old) { if (old) { n++; return v.put(u, old); } });
        }).catch(function () {});
      }
      function batch() {
        if (i >= urls.length) return n;
        var part = urls.slice(i, i + BATCH); i += BATCH;
        return Promise.all(part.map(one)).then(batch);
      }
      return batch();
    });
  }
  // 使わなくなった 声を 消す。消した数を 返す
  function prune(cs, urls) {
    var live = {}; urls.forEach(function (u) { live[u] = 1; });
    return cs.open(VOICE_CACHE).then(function (v) {
      return v.keys().then(function (reqs) {
        var gone = reqs.filter(function (q) { return !live[q.url]; });
        return Promise.all(gone.map(function (q) { return v['delete'](q); })).then(function () { return gone.length; });
      });
    });
  }

  g.ChiidSwVoice = { VOICE_CACHE: VOICE_CACHE, isVoice: isVoice, staleCaches: staleCaches, adopt: adopt, sync: sync, prune: prune };
})(self);
