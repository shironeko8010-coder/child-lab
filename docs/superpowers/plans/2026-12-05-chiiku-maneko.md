# ちいく「まねっこ」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ちいくに、どうぶつの お手本（跳ねて 音を 鳴らす）を 同じ順に 押す あそび「まねっこ」を 足す。

**Architecture:** `app-chiiku/maneko.js` 1本に しくみ（`C.maneko`：レベル表・順番づくり・判定・記録）と 画面を 置く（きおく `kioku.js` と 同じ形）。音は `shared/sfx.js` に `C.sfx.note(i, sec)` を 足す。絵は Figma で 作った jpg（`app-chiiku/img/maneko/`）。

**Tech Stack:** 素の HTML/JS/CSS、`<script>` 読み込み、WebAudio、テストは `tests/index.html`（ブラウザで 開き `#summary` を 見る。サーバーは `perl tools/serve.pl . 8765`）。

**Spec:** `docs/superpowers/specs/2026-12-05-chiiku-maneko-design.md`

## Global Constraints
- 通信なし・外部ライブラリなし・ES Modules なし（`(function(){ ... })()` に `var C = window.Chiid`）。
- 園児の 画面と 声は ひらがな・数字だけ。叱らない。
- クラス名の 頭は `mn-`（今は 未使用を 確認ずみ）。画面クラスは `scr-maneko`、ホームの 色は `.hc-maneko`。
- 記録：`area: 'maneko'`、`itemId: 'lv' + レベル`、`level`。correct は その1回の まちがい合計 ≤ 1。
- レベル表（そのまま）：
  `[{n:3,start:1,goal:3,ms:900},{n:4,start:2,goal:4,ms:900},{n:4,start:2,goal:5,ms:750},{n:5,start:3,goal:6,ms:750},{n:5,start:3,goal:7,ms:600}]`
- どうぶつ（左＝低い音）：`ぞう C4・いぬ D4・ねこ E4・うさぎ G4・かえる A4`。レベルの n ひきは 前から n ひき。
- 文（TEXT、そのまま）：`choose 'どれに する？'`、`listen 'よく きいてね'`、`go 'どうぞ'`、`ok 'せいかい！'`、`retry 'もういっかい きいてね'`、`reward 'すごい！ ぜんぶ まねできたね'`。
- 版を 1.54、`sw.js` の CACHE_NAME を `chiid-v80` に。ファイルは 削除しない。コミットは 頼まれたときだけ。
- 8つの 画面の 大きさで スクロールなし。どうぶつボタン 96px 以上（とても 低い よこ向きスマホは 64px 以上）。

## Review Focus
1. お手本の 途中・「せいかい！」の 待ちの 途中に 押した → 何も おきない（まちがいに 数えない・順番も 進まない）。
2. 最後の 1つを すばやく 2回 押す → 進むのも 記録も 1回だけ。
3. 「もういちど きく」を 子どもの番の 途中で 押す → 押した ところは 0 に もどり、まちがいに 数えない。
4. お手本の 途中で ホームに もどる → あとから 音・声・画面の 書きかえが 起きない（`onScreen()` で 止める）。
5. 同じ ながさで 2回 まちがえて ヒント → ながさが のびたら ヒントは 消え、数は 0 から。

---

### Task 1: しくみ（`C.maneko` の 純粋な 部分）

**Files:**
- Create: `app-chiiku/maneko.js`
- Create: `tests/maneko.test.js`
- Modify: `tests/index.html`（ちいくの 読み込みに `'maneko'`、テストに `'maneko'` を 足す）

**Interfaces:**
- Produces: `C.maneko.{AREA:'maneko', MAX_LEVEL:5, LEVELS, ANIMALS:[{id,name,note}], TEXT, makeSeq(level, rng) -> number[] (長さ=goal), isCorrect(misses) -> bool, progressFromLogs(logs) -> {level, recent}}`
- ANIMALS の id：`zou, inu, neko, usagi, kaeru`（絵の ファイル名にも 使う）。

- [ ] **Step 1: テストを 書く**（`tests/maneko.test.js`、書き方は `tests/kioku.test.js` と 同じ。`seeded(n)` も 同じものを 使う）
  - `maneko: 定数` — AREA・MAX_LEVEL 5・LEVELS が Global Constraints の 表と JSON で 同じ・ANIMALS の id 順と note 順・TEXT 6つが そのまま。
  - `maneko: makeSeq は 長さ goal、0〜n-1、同じ どうぶつが 3回 続かない` — レベル1〜5 × seed 1〜50 で。
  - `maneko: makeSeq は 1レベルの 中で どの どうぶつも 出うる` — レベル5、seed 1〜50 を あわせて 0〜4 が ぜんぶ 出る。
  - `maneko: isCorrect` — 0→true、1→true、2→false。
  - `maneko: progressFromLogs` — 記録 なし → level 1。きおくの テストと 同じ形で、maneko の 記録だけ 見る（ほかの area は 無視）。
- [ ] **Step 2: テストページで 失敗を 見る** — Expected: `C.maneko` が ない ため FAIL。
- [ ] **Step 3: 実装** — `lv()`・`progressFromLogs` は kioku.js と 同じ 書き方（`C.adaptive.nextLevel(recent, level, MAX_LEVEL)`）。makeSeq は 1つずつ ランダムに 選び、前2つと 同じなら 選びなおす。
- [ ] **Step 4: テストページで 全部 PASS を 見る**（ほかの テストも 0 FAIL）。

### Task 2: どうぶつの 音（`C.sfx.note`）

**Files:**
- Modify: `shared/sfx.js`（`C.sfx` に `note` を 足す）
- Test: `tests/sfx.test.js`

**Interfaces:**
- Produces: `C.sfx.note(i: 0..4, sec: number) -> void`。`sfxOn` を 見ない（効果音 OFF でも 鳴る）。`sfxBus` に 出す。音の 高さは `['C4','D4','E4','G4','A4']`（既存の `midi()` で 周波数に）。音色は どうぶつごとに `['triangle','sine','triangle','sine','triangle']`〔作る人の判断で 変えてよい〕。AudioContext が 作れない／例外 → 何もしない。
- テスト用に `C.sfx._noteFreq(i) -> number` を 出す。

- [ ] **Step 1: テスト** — `sfx: note の 高さ` — `_noteFreq(0)` ≈ 261.63、`_noteFreq(4)` ≈ 440（小数1けたで 比べる）。`sfx: note は 効果音 OFF でも 例外なく 呼べる` — `setSfxOn(false)` のあと `note(2, 0.3)` が 例外を 出さない（最後に `setSfxOn(true)` に もどす）。
- [ ] **Step 2: 失敗を 見る** → **Step 3: 実装** → **Step 4: PASS を 見る**。

### Task 3: 画面と 流れ（仮の 絵で）

**Files:**
- Modify: `app-chiiku/maneko.js`（画面・状態）
- Modify: `app-chiiku/app.css`（`mn-` の 見た目、`.scr-maneko`、`.hc-maneko`）
- Test: `tests/maneko.test.js`

**Interfaces:**
- Consumes: Task 1 の すべて、Task 2 の `C.sfx.note`。画面部品は `C.chiikuUi`（kioku.js と 同じ：`newScreen, topBar, button, el, svg, chara, speak, play, later, screenId, ICO, STAR`）。
- Produces: `C.maneko.start(profileId, level?)`（kioku と 同じ：記録を 読んで「どれに する？」へ）と テスト用 `_state() -> {phase, level, seq, len, pos, misses, lenMisses, hint}`、`_choose(level)`、`_press(i)`、`_replay()`、`_flush()`（いま 待っている 次の 段へ すぐ 進める）、`_again()`。
- phase：`'choose' | 'demo' | 'input' | 'wait' | 'reward'`。`hint` は ヒントで 光らせる どうぶつ番号（なし は -1）。
- 絵は この Task では 仮（どうぶつは 色つきの 丸＋ひらがな名、女の子は `ui.chara()`）。Task 4 で 差しかえる。どうぶつの 絵は `animalNode(i)` 1か所で 作る。

流れ（設計書 §4・§13）：
- `_choose(level)` → `newRound()`：`seq = makeSeq(level)`、`len = start`、`misses = 0`、`lenMisses = 0` → `demo()`。
- `demo()`：phase `'demo'`、`say(TEXT.listen)` のあと `seq[0..len-1]` を `ms` ごとに 跳ねて `C.sfx.note(i, ms/1000*0.8)`。終わったら phase `'input'`、`pos = 0`、`say(TEXT.go)`、`lenMisses >= 2` なら `hint = seq[0]`。
- `_press(i)`（phase `'input'` だけ）：押した どうぶつを 跳ねて `note(i)`。
  - 正しい：`pos++`、ヒント中は `hint = seq[pos]`。`pos === len` なら phase `'wait'`、`play('correct')`、`say(TEXT.ok)`。`len === goal` なら 記録して（kioku の `clear()` と 同じ：logAnswer → recent → nextLevel）ごほうびへ。そうでなければ `len++`、`lenMisses = 0`、`hint = -1`、少し 待って `demo()`。
  - まちがい：phase `'wait'`、`misses++`、`lenMisses++`、0.3びょう後 `play('oops')`、`say(TEXT.retry)`、待って `demo()`（同じ len）。
- `_replay()`（phase `'input'` だけ）：まちがいに 数えず `demo()`。
- 待ちは kioku と 同じ `later(fn, ms)`／`flush()`。`onScreen()` で ない ときは 何もしない。
- 画面に 入ったら `C.sfx.duck(true, true)`、ホームへ／画面を 出たら `duck(false)`。
- ●の 列：goal この ●、len まで 色つき、子どもの番で 正しく 押した ぶんが 光る。
- 「どれに する？」：「つづき」＋ レベル 1〜5（どうぶつの 数を 小さな 丸で）。

- [ ] **Step 1: テスト**（`withLogs` で 記録を 差しかえ、kioku.test.js と 同じ）
  - `maneko画面: えらんだ レベルで はじまり、お手本 → どうぞ` — `_choose(2)` で phase `'demo'`、len 2、`_flush()` で `'input'`。
  - `maneko画面: 正しく 押すと 1つ のびる` — レベル2 で seq の 前2つを 押す → `'wait'`、`_flush()` → `'demo'` で len 3。
  - `maneko画面: goal まで 押すと ごほうびと 記録1件（まちがい 0 → correct true）`。
  - `maneko画面: まちがい 2回 で correct false`（ちがう ながさで 1回ずつ でも 合計で 数える）。
  - `maneko画面: まちがえると 同じ ながさを もう一度、2回目で ヒント、のびたら 消える`（Review Focus 5）— `lenMisses` と `hint` を 見る。
  - `maneko画面: お手本中・待ち中の 押しは 無視`（Review Focus 1）— `'demo'` と `'wait'` で `_press` しても misses・pos が 変わらない。
  - `maneko画面: 最後の 1つの 2回押しで 記録1件`（Review Focus 2）。
  - `maneko画面: もういちど きく は 数えず pos 0`（Review Focus 3）— 1つ 押してから `_replay()` → misses 0、`_flush()` 後 pos 0。
  - `maneko画面: 記録なしの つづきは レベル1、ごほうびの あと _again で 新しい 順番`。
  - `maneko画面: 時間を こえていたら つぎへ で お休み` — kioku の 同じ テストに ならう（`C.timer.isOver` を 差しかえ）。
- [ ] **Step 2: 失敗を 見る** → **Step 3: 実装** → **Step 4: PASS を 見る**。
- [ ] **Step 5: アプリで 1回 遊んで 確かめる**（`app-chiiku/index.html`。Task 5 の ホーム登録の 前は コンソールで `Chiid.maneko.start(pid)`）。Review Focus 4：お手本中に ホームへ もどり、2秒 待って 音・声・画面が 動かないことを 見る。

### Task 4: 絵（Figma）

**Files:**
- Create: `archive/proto-src/maneko/sheet.png`（もとの 1まい。コミットしない）、`archive/proto-src/maneko/cut.sh`（nakama の cut.sh を 写して 名前だけ 変える）
- Create: `app-chiiku/img/maneko/{zou,inu,neko,usagi,kaeru,girl,girl-wave}.jpg`
- Modify: `app-chiiku/maneko.js`（`animalNode` と 女の子を `<img>` に）、`app-chiiku/app.css`

- [ ] **Step 1:** Figma の generate_image で 3×3 の 1まい（白い 背景、やさしい 水彩、ほかの ちいくの 絵と 同じ ふんいき）：ぞう・いぬ・ねこ・うさぎ・かえる（それぞれ 楽器を もつ 全身）、女の子（しきしゃ、タクト、ふつう）、女の子（タクトを ふる）、あまり2こ は なんでも。主役は 女の子。
- [ ] **Step 2:** cut.sh で 切り分け、各 jpg を 正方形 512px 以下に。絵を 目で 見て、5ひきが 見分けやすいか 確かめる。
- [ ] **Step 3:** テスト `maneko: どうぶつの 絵の ファイル名` — `C.maneko.imgSrc(i)` が `'img/maneko/' + ANIMALS[i].id + '.jpg'`。失敗を 見て → 実装 → PASS。
- [ ] **Step 4:** 仮の 絵を 差しかえ、アプリで 見る。

### Task 5: 登録（ホーム・親画面・オフライン・版）

**Files:**
- Modify: `app-chiiku/game.js`（`ICONS.maneko` の SVG：音符と どうぶつ、`HOME_ORDER` の 最後に `'maneko'`、`playCard('まねっこ', 'maneko', function () { C.maneko.start(p.id); })`）
- Modify: `app-chiiku/index.html`（`nurie.js` の あとに `<script src="maneko.js"></script>`）
- Modify: `sw.js`（CACHE_NAME `chiid-v80`、PRECACHE に `app-chiiku/maneko.js` と 絵 7まい）
- Modify: `shared/parent.js`（`AREA_NAMES` に `maneko: 'まねっこ'`）
- Modify: `top.js`（VERSION `'1.54'`）、`tests/top.test.js`（1.54）
- Modify: `docs/design-spec.md`（ver 1.54、ちいくの 一覧に まねっこ）
- Modify: `tests/meiro.test.js:261`（ホーム 3ページめ：`'nakama,nurie,maneko'`）
- Test: `tests/precache.test.js` は 既存の しくみで PRECACHE と 実ファイルを 見る

- [ ] **Step 1:** まず テストの 期待を 直す（top 1.54・meiro の 並び・parent に maneko）→ 失敗を 見る。
- [ ] **Step 2:** 登録を 入れる → 全部 PASS を 見る。

### Task 6: 読み上げの 声

**Files:**
- Modify: `tools/voice-lines.js`（きおく の 行の そばに `Object.keys(C.maneko.TEXT).forEach(function (k) { add(C.maneko.TEXT[k]); });`）
- Modify: `tools/voice-lines.html`（`maneko.js` を 読み込む）
- 生成：`tools/voice/lines.tsv`・`made.tsv`・`shared/voice-clips.js`・`voice/` の ogg

- [ ] **Step 1:** テストページの voice テストで、足りない 声が 出るのを 見る（Task 3 の あとなら すでに FAIL の はず）。
- [ ] **Step 2:** `http://localhost:8765/tools/voice-lines.html` を 開いて 保存 → `perl tools/voice/make.pl`（VOICEVOX が 動いていること）。Expected: `失敗: 0`。
- [ ] **Step 3:** テストページ 全部 PASS。

### Task 7: 画面の 大きさの 確認

- [ ] **Step 1:** 内蔵ブラウザで 8つの 大きさ（667×375・740×360・812×375・375×667・360×740・390×844・1280×800・1024×600）に して、「どれに する？」と レベル5の 遊び画面を 見る。スクロールなし、どうぶつボタンの 大きさ（`getBoundingClientRect`）が Global Constraints を 満たす。
- [ ] **Step 2:** 合わない ところを `app.css` で 直し、テストページを もう一度 全部 PASS。
