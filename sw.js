/* Service Worker：ネットワーク優先＋オフライン用の保存。外部への通信はしない。 */
'use strict';
var CACHE_NAME = 'chiid-v82'; // ファイルを変えたら番号を上げる（声の 保存は べつなので、上げても 声は ダウンロードし直さない）
// 読み上げの音声ファイル（VOICEVOX:ずんだもん）の対応表と、声の 保存（shared/sw-voice.js）。音声ファイルも保存して、オフラインで鳴らす
try { importScripts('shared/voice-clips.js'); } catch (e) { /* なくても動く */ }
try { importScripts('shared/sw-voice.js'); } catch (e) { /* なくても動く */ }
// 起動画面の オープニングの 姉妹の 声（VOICEVOX:猫使ビィ・VOICEVOX:四国めたん）。10本と 少ないので、本体と いっしょに インストールで 保存する
try { importScripts('shared/opening-voice.js'); } catch (e) { /* なくても動く */ }
function openingVoiceUrls() {
  var g = self.CHIID_OPENING_VOICE, out = [];
  if (!g || !g.clips) return out;
  Object.keys(g.clips).forEach(function (k) { out.push(new URL(g.dir + g.clips[k] + g.ext, self.location).href); });
  return out;
}
function voiceUrls() {
  var g = self.CHIID_VOICE, seen = {}, out = [];
  if (!g || !g.clips) return out;
  Object.keys(g.clips).forEach(function (k) { var id = g.clips[k]; if (!seen[id]) { seen[id] = 1; out.push(new URL(g.dir + id + g.ext, self.location).href); } });
  return out;
}
var PRECACHE = [
  './',
  'opening.js',
  'shared/opening-voice.js',
  'img/opening/scene1.jpg',
  'img/opening/scene2.jpg',
  'img/opening/scene3.jpg',
  'img/opening/scene4.jpg',
  'img/top/imouto.jpg',   // えらぶ画面の 窓の 姉妹
  'img/top/ane.jpg',
  'index.html',
  'top.js',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'shared/ui.css',
  'shared/core.js',
  'shared/storage.js',
  'shared/sfx.js',
  'shared/bgm/home-chiiku.mp3',
  'shared/bgm/home-benkyo.mp3',
  'shared/voice-clips.js',
  'shared/voice.js',
  'shared/voice-en.js',
  'shared/gate.js',
  'shared/timer.js',
  'shared/adaptive.js',
  'shared/parent.js',
  'app-chiiku/index.html',
  'app-chiiku/app.css',
  'app-chiiku/data.js',
  'app-chiiku/glyphs.js',
  'app-chiiku/trace.js',
  'app-chiiku/game.js',
  'app-chiiku/kazu.js',
  'app-chiiku/tokei.js',
  'app-chiiku/iro.js',
  'app-chiiku/machigai.js',
  'app-chiiku/img/machigai/park.jpg',
  'app-chiiku/img/machigai/beach.jpg',
  'app-chiiku/img/machigai/forest.jpg',
  'app-chiiku/img/machigai/snow.jpg',
  'app-chiiku/img/machigai/flower.jpg',
  'app-chiiku/img/machigai/sunset.jpg',
  'app-chiiku/doutoku.js',
  'app-chiiku/okaimono.js',
  'app-chiiku/shiritori.js',
  'app-chiiku/meiro.js',
  'app-chiiku/kioku.js',
  'app-chiiku/kage.js',
  'app-chiiku/tentsunagi.js',
  'app-chiiku/img/tentsunagi/umi.jpg',
  'app-chiiku/img/tentsunagi/sora.jpg',
  'app-chiiku/img/tentsunagi/nohara.jpg',
  'app-chiiku/nakama.js',
  'app-chiiku/nurie-data.js',
  'app-chiiku/nurie.js',
  'app-chiiku/maneko.js',
  'app-chiiku/img/maneko/zou.jpg',
  'app-chiiku/img/maneko/inu.jpg',
  'app-chiiku/img/maneko/neko.jpg',
  'app-chiiku/img/maneko/usagi.jpg',
  'app-chiiku/img/maneko/kaeru.jpg',
  'app-chiiku/img/maneko/girl.jpg',
  'app-chiiku/img/maneko/girl-wave.jpg',
  'app-chiiku/img/nakama/kago.png',
  'app-chiiku/img/nakama/bg.jpg',
  'app-chiiku/img/nakama/ringo.jpg',
  'app-chiiku/img/nakama/ichigo.jpg',
  'app-chiiku/img/nakama/banana.jpg',
  'app-chiiku/img/nakama/remon.jpg',
  'app-chiiku/img/nakama/budou.jpg',
  'app-chiiku/img/nakama/mikan.jpg',
  'app-chiiku/img/nakama/suika.jpg',
  'app-chiiku/img/nakama/tomato.jpg',
  'app-chiiku/img/nakama/ninjin.jpg',
  'app-chiiku/img/nakama/toumorokoshi.jpg',
  'app-chiiku/img/nakama/nasu.jpg',
  'app-chiiku/img/nakama/kyuuri.jpg',
  'app-chiiku/img/nakama/kyabetsu.jpg',
  'app-chiiku/img/nakama/kabocha.jpg',
  'app-chiiku/img/nakama/zou.jpg',
  'app-chiiku/img/nakama/kirin.jpg',
  'app-chiiku/img/nakama/kaba.jpg',
  'app-chiiku/img/nakama/raion.jpg',
  'app-chiiku/img/nakama/usagi.jpg',
  'app-chiiku/img/nakama/inu.jpg',
  'app-chiiku/img/nakama/neko.jpg',
  'app-chiiku/img/nakama/kotori.jpg',
  'app-chiiku/img/nakama/nezumi.jpg',
  'app-chiiku/img/nakama/kujira.jpg',
  'app-chiiku/img/nakama/iruka.jpg',
  'app-chiiku/img/nakama/tako.jpg',
  'app-chiiku/img/nakama/kani.jpg',
  'app-chiiku/img/nakama/kurage.jpg',
  'app-chiiku/img/nakama/kame.jpg',
  'app-chiiku/img/nakama/hitode.jpg',
  'app-chiiku/img/nakama/shoubousha.jpg',
  'app-chiiku/img/nakama/kuruma.jpg',
  'app-chiiku/img/nakama/basu.jpg',
  'app-chiiku/img/nakama/hikouki.jpg',
  'app-chiiku/img/nakama/heri.jpg',
  'app-chiiku/img/nakama/fune.jpg',
  'app-chiiku/img/nakama/densha.jpg',
  'app-chiiku/img/nakama/kikyuu.jpg',
  'app-chiiku/img/nakama/ari.jpg',
  'app-chiiku/img/nakama/tentoumushi.jpg',
  'app-chiiku/img/nakama/chouchou.jpg',
  'app-chiiku/img/nakama/hachi.jpg',
  'app-chiiku/img/nakama/tonbo.jpg',
  'app-chiiku/img/nakama/kabutomushi.jpg',
  'app-chiiku/img/nakama/semi.jpg',
  'app-benkyo/index.html',
  'app-benkyo/app.css',
  'app-benkyo/main.js',
  'app-benkyo/kuku-screen.js',
  'app-benkyo/subjects/kuku.js',
  'app-benkyo/keisan-screen.js',
  'app-benkyo/subjects/keisan.js',
  'app-benkyo/kanji-screen.js',
  'app-benkyo/subjects/kanji-data.js',
  'app-benkyo/subjects/kanji.js',
  'app-benkyo/kana-pad.js',
  'app-benkyo/subjects/japan-data.js',
  'app-benkyo/subjects/japan.js',
  'app-benkyo/japan-screen.js',
  'app-benkyo/subjects/doutoku.js',
  'app-benkyo/subjects/world-data.js',
  'app-benkyo/subjects/world.js',
  'app-benkyo/world-screen.js',
  'app-benkyo/subjects/nagasa.js',
  'app-benkyo/nagasa-screen.js',
  'app-benkyo/subjects/hantai.js',
  'app-benkyo/hantai-screen.js',
  'app-benkyo/subjects/zukan-data.js',
  'app-benkyo/subjects/zukan-pages-1.js',
  'app-benkyo/subjects/zukan-pages-2.js',
  'app-benkyo/subjects/zukan-pages-3.js',
  'app-benkyo/subjects/zukan-pages-4.js',
  'app-benkyo/subjects/zukan-pages-5.js',
  'app-benkyo/subjects/zukan-pages-6.js',
  'app-benkyo/subjects/zukan-pages-7.js',
  'app-benkyo/subjects/zukan.js',
  'app-benkyo/zukan-art.js',
  'app-benkyo/zukan-screen.js',
  'app-benkyo/subjects/eigo-data.js',
  'app-benkyo/subjects/eigo.js',
  'app-benkyo/eigo-screen.js',
  'app-benkyo/subjects/program.js',
  'app-benkyo/program-screen.js',
  'app-benkyo/subjects/sudoku.js',
  'app-benkyo/sudoku-screen.js',
  'app-benkyo/subjects/logic.js',
  'app-benkyo/logic-screen.js',
  'app-benkyo/subjects/jikan.js',
  'app-benkyo/jikan-screen.js',
  'app-benkyo/subjects/bunsho.js',
  'app-benkyo/bunsho-screen.js',
  'app-benkyo/subjects/hissan.js',
  'app-benkyo/hissan-screen.js',
  'app-benkyo/subjects/zukei.js',
  'app-benkyo/zukei-art.js',
  'app-benkyo/zukei-screen.js',
  'app-benkyo/img/bunsho/ame.jpg',
  'app-benkyo/img/bunsho/bus.jpg',
  'app-benkyo/img/bunsho/donguri.jpg',
  'app-benkyo/img/bunsho/enpitsu.jpg',
  'app-benkyo/img/bunsho/fuusen.jpg',
  'app-benkyo/img/bunsho/hana.jpg',
  'app-benkyo/img/bunsho/hon.jpg',
  'app-benkyo/img/bunsho/ichigo.jpg',
  'app-benkyo/img/bunsho/kai.jpg',
  'app-benkyo/img/bunsho/kingyo.jpg',
  'app-benkyo/img/bunsho/kouen.jpg',
  'app-benkyo/img/bunsho/kukkii.jpg',
  'app-benkyo/img/bunsho/kuruma.jpg',
  'app-benkyo/img/bunsho/mikan.jpg',
  'app-benkyo/img/bunsho/ohajiki.jpg',
  'app-benkyo/img/bunsho/okane.jpg',
  'app-benkyo/img/bunsho/origami.jpg',
  'app-benkyo/img/bunsho/pan.jpg',
  'app-benkyo/img/bunsho/ribbon.jpg',
  'app-benkyo/img/bunsho/ringo.jpg',
  'app-benkyo/img/bunsho/shiru.jpg',
  'app-benkyo/img/bunsho/tamago.jpg',
  'app-benkyo/img/bunsho/tori.jpg',
  'app-benkyo/img/bunsho/usagi.jpg',
  'app-benkyo/img/jikan/hinode.jpg',
  'app-benkyo/img/jikan/okiru.jpg',
  'app-benkyo/img/jikan/asagohan.jpg',
  'app-benkyo/img/jikan/taisou.jpg',
  'app-benkyo/img/jikan/gakkou.jpg',
  'app-benkyo/img/jikan/jugyou.jpg',
  'app-benkyo/img/jikan/oyatsu.jpg',
  'app-benkyo/img/jikan/kaeru.jpg',
  'app-benkyo/img/jikan/yuuyake.jpg',
  'app-benkyo/img/jikan/yuugohan.jpg',
  'app-benkyo/img/jikan/hanabi.jpg',
  'app-benkyo/img/jikan/neru.jpg',
  'app-benkyo/doutoku-screen.js'
];

// 声は インストールを 待たせない（9千文・約80MBを 待つと、スマホの インストールが いつまでも 終わらない）。
// 本体だけ 保存して すぐ 使えるように し、声は あとから 裏で 少しずつ 保存する（アプリを 開くたびに 続きから）。
var voiceJob = null;
function syncVoices() {
  if (!self.ChiidSwVoice) return Promise.resolve();
  if (!voiceJob) voiceJob = self.ChiidSwVoice.sync(caches, voiceUrls()).then(function () { voiceJob = null; }, function () { voiceJob = null; });
  return voiceJob;
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (c) { return c.addAll(PRECACHE.concat(openingVoiceUrls())); })
      .then(function () { return self.ChiidSwVoice ? self.ChiidSwVoice.adopt(caches, voiceUrls()) : null; })   // 前の版の 声を うつす（ダウンロードなし。前の版を 消す 前に）
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  var V = self.ChiidSwVoice;
  e.waitUntil(
    caches.keys().then(function (keys) {
      var old = V ? V.staleCaches(keys, CACHE_NAME) : keys.filter(function (k) { return k !== CACHE_NAME; });
      return Promise.all(old.map(function (k) { return caches.delete(k); }));
    }).then(function () { return V ? V.prune(caches, voiceUrls()) : null; })   // 使わなくなった 声を 消す
      .then(function () { return self.clients.claim(); })
      .then(function () { syncVoices(); })   // 待たない
  );
});

// ページが 開いた ときに「声を そろえて」と 知らせてくる（とちゅうで 止まっても、次に 開いた ときに 続きから）
self.addEventListener('message', function (e) {
  if (e.data === 'chiid-sync-voices') e.waitUntil(syncVoices());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { // 外部へは出さない
    e.respondWith(new Response('', { status: 404, statusText: 'blocked' }));
    return;
  }
  // 声の ファイルは 中身が 変わらない（変わると 名前が 変わる）ので、保存済みを 先に使う
  var V = self.ChiidSwVoice;
  if (V && V.isVoice(url.href)) {
    e.respondWith(V.respond(caches, req, function (q) { return fetch(q); }).catch(function () { return new Response('', { status: 504, statusText: 'offline' }); }));
    return;
  }
  // ネットワーク優先（4秒待っても来なければ保存済みを使う）。つながる時は常に最新が出て、
  // 機内モードなど通信できない時は保存済みのファイルで動く。
  e.respondWith(
    new Promise(function (resolve, reject) {
      var timer = setTimeout(reject, 4000);
      fetch(req).then(function (res) { clearTimeout(timer); resolve(res); },
                      function (err) { clearTimeout(timer); reject(err); });
    }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return (V ? V.appMatch(caches, CACHE_NAME, req) : caches.match(req, { ignoreSearch: true })).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return caches.match('index.html').then(function (r) {
            return r || new Response('offline', { status: 503 });
          });
        }
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
