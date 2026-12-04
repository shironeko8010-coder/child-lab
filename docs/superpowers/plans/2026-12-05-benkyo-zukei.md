# べんきょう「ずけい」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 勉強アプリに、2年生の図形（三角形と四角形・はこの形）と3年生のさきどり（円と球・二等辺三角形と正三角形）を、レベル1〜7で練習する項目「ずけい」を足す。

**Architecture:** 「時こくと時間」と同じ3つに分ける。出題・判定・文は `app-benkyo/subjects/zukei.js`（`C.zukei`、画面なしでテスト）、形のSVGは `app-benkyo/zukei-art.js`（`C.zukeiArt`、文字列を返すだけ）、画面は `app-benkyo/zukei-screen.js`（`B.zukeiScreen`、jikan-screen.js と同じ流れ：どれにする？→10問→ごほうび）。形は格子の整数座標（1目盛り＝1cm）の表で持ち、答えは表から計算で出してテストで確かめる。

**Tech Stack:** 素の HTML/JS/CSS（通常の `<script>`、ES Modules なし）、SVG、`C.adaptive`・`C.storage`・`B.ui`（main.js）・ずんだもん音声（`C.voice`、無い文は speechSynthesis）。テストは `tests/index.html`（`perl tools/serve.pl . 8765` を動かし、`http://localhost:8765/tests/index.html` の `#summary` が `PASS n / FAIL 0`）。

**Spec:** `docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md`

## Global Constraints

- 通信なし。外部ライブラリ・CDN・外部フォント・画像ファイルは使わない（図はすべてSVG）。
- 日本語の文：1年生の漢字はそのまま、2年生の漢字は `{漢字|よみ}`、3年生以上の漢字は使わない。ただし設計書7章の決め：「へん」「ちょう点」「めん」「半けい」「直けい」はかなまじり、二等辺三角形・正三角形・球はふりがなつき（`{二等辺三角形|にとうへんさんかくけい}` など）。
- 叱らない。まちがい1回目「もう{一回|いっかい} やってみよう！」、2回目は答えを見せて次へ。
- 正方形を「長方形ではない」と言わない。答えが2つ考えられる問題は出さない。正解が0この `pick`・`kaku` は出さない。
- 字：主な字18px以上・補足16px以上。ボタン56px以上（高さ340px以下の横向きは48px）。タッチする形・かど・点は見た目より大きい当たり（44px以上）。
- スクロールなし：スマホ 667×375・740×360・812×375・375×667・360×740・390×844、タブレット 1280×800・1024×600。
- 記録：`area:'zukei'`・`itemId`＝問題の id・`correct`（1回目で正解なら true）・`level`。親画面の名前「ずけい」。
- 1回10問、5問ごとに星。レベル7へも正答率で自動に上がる（`C.adaptive.nextLevel(recent, level, 7)` をそのまま使う）。
- ファイルを変えたら `sw.js` の `CACHE_NAME` を1つ上げ、新しいファイルは PRECACHE に入れる。版（`top.js` の VERSION）は +0.01。
- ファイルは削除しない。コミットは、やまとさんに頼まれたときだけ（このプランにコミットの手順は置かない）。PowerShell は使わない。

## Review Focus

1. 正解の直後に「こたえる」やボタンを連打：記録が1回だけ・次の問題が1回だけ進む（Task 6 のテスト `zukeiScreen: 正解のあとの連打は 記録1回`）。
2. `draw` で同じ点を2回続けて押す・点が2つのときに始めの点を押す・直線の途中に点を置く：形がこわれず、とじるのは3点以上のときだけ、途中の点があっても正解（Task 3 のテスト `zukei: draw 途中の点・同じ点・早すぎる とじ`）。
3. `draw` を右回り・左回り・どの点から始めても、たて・よこが入れかわっても正解（Task 3 のテスト `zukei: draw 向きと 始めの点に よらない`）。
4. `pick`・`kaku` で何も選ばずに「こたえる」：まちがいに数えない（`empty`）（Task 1 のテスト `zukei: 何も選ばない こたえは 数えない`）。
5. レベル6でよくできたら7へ上がり、7でまちがいが続けば6へもどる。記録を開き直しても同じ（Task 1 のテスト `zukei: レベル7へも 自動で 上がり下がり`）。

---

### Task 1: 出題の土台と レベル1・2（`subjects/zukei.js`）

**Files:**
- Create: `app-benkyo/subjects/zukei.js`、`tests/zukei.test.js`
- Modify: `tests/index.html`（本体の一覧で `'../app-benkyo/hissan-screen.js'` のあとに `'../app-benkyo/subjects/zukei.js'`、テスト一覧の最後に `'zukei'`）

**Interfaces:**
- Produces: `C.zukei = { AREA:'zukei', MAX_LEVEL:7, ROUND_SIZE:10, STAR_EVERY:5, MAX_DIGITS:2, TEXT:{ choose:'どれに する？' }, LEVEL_SUB:{1..7: 文}, kindsFor(level) -> string[], idsFor(level, kind) -> string[], makeQuestion(id, level) -> Q, pickQuestion({level, missCounts, lastId, kindCounts}, rng) -> Q, isEmpty(q, input) -> bool, check(q, input) -> bool, newAttempt() -> {tries:0}, submit(attempt, q, input) -> {kind:'empty'|'correct'|'retry'|'reveal'}, progressFromLogs(logs) -> {level, recent, missCounts}, classify(pts) -> string, SHAPES }`
- `Q = { id, kind, level, show:{…種類ごと}, choices: string[]|null（ボタンの字。ふりがなつき）, targets: number（タッチする物の数。無ければ0）, boxes: string[]（数字の答えの単位。'本'・'こ'・'cm'・'つ'。無ければ []）, answer: any[] }`
- 答え（input）の形（以後のTaskも同じ）：

| 種類 | input | answer |
|---|---|---|
| ボタン（sort・part・name・tri3・en の 2択） | 選んだ字（choices の1つ） | `[字]` |
| 1つタッチ（line・net） | 番号 number | `[番号]` |
| ぜんぶタッチ（pick・kaku） | 番号の配列 | 番号の配列（小さい順） |
| 数字（count・box・hige・en の数） | `['12']` のような文字の配列 | `[12]` |
| かく（draw） | `{ pts:[[x,y]…], closed:bool }` | `[形の決め]` |

- `KINDS = {1:['line','sort','pick'], 2:['part','count'], 3:['kaku'], 4:['name','pick'], 5:['draw'], 6:['box','hige','net'], 7:['en','tri3']}`
- レベル1の `pick` の id は `pick:tri:<n>`（三角形をぜんぶ）・`pick:quad:<n>`（四角形をぜんぶ）。`idsFor` は レベルで中身が変わる（レベル4の pick は Task 2）。
- `LEVEL_SUB = {1:'さんかくと しかく', 2:'へんと ちょう点', 3:'{直角|ちょっかく}', 4:'{長方形|ちょうほうけい}・{正方形|せいほうけい}', 5:'{方眼|ほうがん}に かく', 6:'はこの {形|かたち}', 7:'3年生の さきどり'}`
- 形の表 `SHAPES`：`{ id, pts:[[x,y]…]（格子の整数）, open:辺の番号|undefined（その辺にすきま）, curve:辺の番号|undefined（その辺がまがった線）, cross:bool（線が交わる形） }`。`classify(pts)`：直線だけの閉じた形について `'square'|'rect'|'rtri'|'tri'|'quad'|'poly'` を返す（直角は内積0、長さは2乗で比べる）。`open`・`curve`・`cross` のある形は分類しない（どちらでもない）。

- [ ] **Step 1: テストを書く**（`tests/zukei.test.js`。書き方は `tests/jikan.test.js` と同じ `C.test`・`C.assertEq`）
  - `zukei: 定数と、レベルごとの問題の種類`：`[AREA, MAX_LEVEL, ROUND_SIZE, STAR_EVERY]` が `['zukei',7,10,5]`、`kindsFor(1..7).join(',')` が上の KINDS と同じ。
  - `zukei: どのレベルも 30問以上 ちがう問題`：レベル1〜7それぞれ、`kindsFor(lv)` の `idsFor` を合わせた数が30以上、重複なし（この Task ではレベル1・2だけ確かめ、3〜7は各Taskで足す）。
  - `zukei: sort の答えは 形から決まる`：レベル1の `sort` の全 id で、`open`/`curve`/`cross` か5角以上なら `'どちらでもない'`、3角なら `'{三角形|さんかくけい}'`、4角なら `'{四角形|しかくけい}'`。どちらでもないの形は open・curve・cross・5角以上が それぞれ2つ以上ある。
  - `zukei: pick は 正解が1つ以上、6つの形`：レベル1の全 `pick` id で `show.shapes.length===6`、`answer.length>=1`、答えの番号の形はすべて その なかま。
  - `zukei: line は 直線が ちょうど1本`：全 `line` id で `answer.length===1`、`show.lines` の中で `type==='straight'` は1本だけ。
  - `zukei: part と count`：`part:<形>:v<i>` の答えは `'ちょう点'`、`part:<形>:e<i>` は `'へん'`。`count:<形>:hen` の答えは辺の数・`boxes` は `['本']`、`count:<形>:chouten` は頂点の数・`['こ']`（三角形3・四角形4）。
  - `zukei: 何も選ばない こたえは 数えない`：pick の q に `submit(att, q, [])` → `{kind:'empty'}`、`att.tries===0`。数字の q に `['']` → empty。
  - `zukei: まちがい1回目は retry、2回目は reveal、正解は correct`。
  - `zukei: 選ぶ順が ちがっても 正解`：pick の答えを逆順にして `check===true`。
  - `zukei: pickQuestion は 種類を ならし、同じ問題を 続けない`：レベル1で20回、kindCounts を足しながら出す → 各種類の差が1以内、連続する id が同じにならない。
  - `zukei: レベル7へも 自動で 上がり下がり`：`progressFromLogs` に レベル6の正解5件 → `level===7`。レベル7の不正解5件 → `level===6`。
- [ ] **Step 2: テストを開いて、失敗を見る**（`perl tools/serve.pl . 8765` を後ろで動かし、`http://localhost:8765/tests/index.html`。Expected：`zukei:` のテストが FAIL（`C.zukei` が無い））
- [ ] **Step 3: `subjects/zukei.js` を書く**。`pickQuestion`・`submit`・`progressFromLogs` は `subjects/jikan.js` と同じ形（`C.adaptive.pickWeighted` を使う）。形の表は「三角形8つ以上（細長い・さかさ・かたむき）、四角形8つ以上（台形・ふつうの四角形・かたむき）、どちらでもない8つ以上」。
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 2: レベル3・4（直角・長方形・正方形・直角三角形）

**Files:** Modify: `app-benkyo/subjects/zukei.js`、`tests/zukei.test.js`

**Interfaces:**
- Consumes: Task 1 の `SHAPES`・`classify`・Q の形。
- Produces: `kaku` の Q：`show:{ shape, corners:[[x,y]…] }`、`targets`＝かどの数、`answer`＝直角のかどの番号。`name` の Q：`choices = ['{長方形|ちょうほうけい}','{正方形|せいほうけい}','{直角三角形|ちょっかくさんかくけい}','どれでもない']`、`show:{ shape, grid:true, marks:[直角のかどの番号] }`。レベル4の `pick`：id は `pick:sq:<n>`（正方形をぜんぶ）か `pick:rtri:<n>`（直角三角形をぜんぶ）だけ（長方形は正方形も入るかどうかで答えが2つになるので さがさせない）。`angleAt(pts, i) -> 度`（Task 4・5 でも使う）。

- [ ] **Step 1: テストを書く**
  - `zukei: kaku の 直角は ちょうど90度、ほかは 10度以上 ちがう`：全 `kaku` id で、answer のかどは内積0、そうでないかどは `|angleAt-90|>=10`。正解が1つ以上。直角が1つもない形・80〜100度に近い（10度以上ちがう）かどを持つ形が それぞれ3つ以上。
  - `zukei: name の答えは classify と 同じ`：`square→正方形`・`rect→長方形`・`rtri→直角三角形`・それ以外→`どれでもない`。`どれでもない` の形は 直角のない四角形・直角のない三角形を含む。
  - `zukei: name の 直角の印は 直角の かどだけ`：`show.marks` が内積0のかどと一致。
  - `zukei: レベル4の pick は 正方形か 直角三角形だけ`：id が `pick:sq:` か `pick:rtri:` で始まり、答えの形の classify が `square`／`rtri`、答えでない形は そうでない。
  - `zukei: どのレベルも 30問以上`：レベル3・4を足す。
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：新しい `zukei:` テストが FAIL）
- [ ] **Step 3: 書く**（形の表を足し、`kaku`・`name`・`pick:sq`・`pick:rtri` の idsFor・makeQuestion を作る）
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 3: レベル5（方眼にかく `draw`）

**Files:** Modify: `app-benkyo/subjects/zukei.js`、`tests/zukei.test.js`

**Interfaces:**
- Produces: id は `draw:rect:<a>:<b>`（a<b、2〜6）・`draw:sq:<n>`（2〜6）・`draw:rtri:<a>:<b>`（a≦b、2〜6）。`show:{ cols:9, rows:7 }`（点の数。ます目は 8×6）。`answer = [{ type:'rect'|'sq'|'rtri', a, b }]`。
- `addDot(input, x, y) -> input`（新しい input を返す。input は `{ pts, closed }`）：とじていたら何もしない。前の点と同じなら何もしない。3点以上あって始めの点を押したら `closed:true`。それ以外で、もう使った点なら何もしない。それ以外は点を足す。
- `judgeDraw(pts, ans) -> bool`：同じ直線上の途中の点をのぞいてから判定。rect／sq：4点、すべての辺がたてかよこ、長さが {a,b}（向きは問わない）。rtri：3点、直角をはさむ2辺がたてとよこで長さ {a,b}。
- `isEmpty` は `draw` で `!input.closed` のとき true。

- [ ] **Step 1: テストを書く**
  - `zukei: draw の id と 答え`：`draw:rect:3:5` → `answer[0]` が `{type:'rect',a:3,b:5}`。全 id で a,b が 2〜6、ます目 8×6 に入る。
  - `zukei: draw 向きと 始めの点に よらない`：`[[1,1],[6,1],[6,4],[1,4]]` とその逆順・始めの点をずらしたもの・たて5よこ3の `[[1,1],[4,1],[4,6],[1,6]]` が `draw:rect:3:5` で true。
  - `zukei: draw 途中の点・同じ点・早すぎる とじ`：`addDot` で (1,1)→(1,1) は点1つのまま。(1,1)→(3,1)→(1,1) は とじない。(1,1)→(3,1)→(6,1)→(6,4)→(1,4)→(1,1) は closed で、`draw:rect:3:5` に正解（(3,1) は途中の点）。
  - `zukei: draw まちがいの形`：たて3よこ4 は `draw:rect:3:5` で false。ななめの辺がある四角形は false。正方形 3×3 は `draw:sq:3` で true、`draw:rect:3:5` で false。`draw:rtri:3:4` に `[[1,1],[5,1],[1,4]]` は true、`[[1,1],[4,1],[1,4]]` は false。
  - `zukei: どのレベルも 30問以上`：レベル5を足す。
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：新しい `zukei:` テストが FAIL）
- [ ] **Step 3: 書く**
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 4: レベル6・7（はこ・円と球・三角形）

**Files:** Modify: `app-benkyo/subjects/zukei.js`、`tests/zukei.test.js`

**Interfaces:**
- Produces: `BOXES = [{ id:'b1'…, w, d, h }]`（cm。さいころ形1つ以上、長方形6つの箱、正方形2つと長方形4つの箱を含め5つ以上）。
  - `box:<b>:men|hen|chouten` → 6・12・8（`boxes` は `['つ']`・`['本']`・`['こ']`）。`box:<b>:same:<x>x<y>` → その形のめんの数（2・4・6）、`['つ']`。
  - `hige:<b>:<長さ>` → その長さのひごの本数（4・8・12）、`['本']`。`hige:<b>:tama` → 8、`['こ']`。
  - `net:<b>` → `show:{ net: b, boxes:[3つの箱id] }`、answer＝正しい箱の番号。ほかの2つは長さの組がちがう箱（同じ長さの組の箱は入れない）。
  - `en:r:<n>`（n 1〜10、答え 2n、`['cm']`）・`en:d:<n>`（n 2〜20の偶数、答え n/2、`['cm']`）・`en:part:r`／`en:part:d`（`choices=['半けい','直けい']`）・`en:kyuu`（`choices` は 球と つつの 2択。`show:{ items:['kyuu','tsutsu'] }` を出す順で、answer＝`['{球|きゅう}']`）。
  - `tri3:<id>` → `show:{ sides:[a,b,c] }`、`choices=['{二等辺三角形|にとうへんさんかくけい}','{正三角形|せいさんかくけい}','どちらでもない']`。

- [ ] **Step 1: テストを書く**
  - `zukei: はこの 数`：全 `box` の答えが箱の寸法から計算した値と同じ（めん6・へん12・ちょう点8、same はその形のめんの数）。
  - `zukei: ひごの 本数`：全 `hige:<b>:<長さ>` の答えが寸法から計算した値（3つの長さが ちがえば4本ずつ）と同じ。tama は8。
  - `zukei: ひらいた図の 選び肢は 1つだけ 正しい`：全 `net` で、3つの箱の長さの組（小さい順）が すべてちがい、正しいのは1つ。
  - `zukei: 円`：`en:r:3` → `[6]`、`en:d:8` → `[4]`。`en:part:r` → `['半けい']`。
  - `zukei: tri3 は 三角形が できて、答えは 1つ`：全 tri3 で三角不等式が成り立つ、3辺が等しい→正三角形、2辺だけ等しい→二等辺三角形、ほか→どちらでもない。3つの答えが それぞれ3問以上。
  - `zukei: どのレベルも 30問以上`：レベル6・7を足し、1〜7すべてを確かめる。
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：新しい `zukei:` テストが FAIL）
- [ ] **Step 3: 書く**
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 5: 文と声（`promptText`・`speakText`・`answerText`・`answerShown`）

**Files:** Modify: `app-benkyo/subjects/zukei.js`、`tests/zukei.test.js`、`tools/voice-lines.js`（`where = '時こくと時間'` のまとまりのあと、`where = '文しょうだい'` の前に `where = 'ずけい'`）

**Interfaces:**
- Produces: `promptText(q) -> 画面の文（ふりがなつき）`、`speakText(q) -> 声の文（ひらがな。部品は「｜」でつなぐ）`、`answerText(q) -> 'こたえは｜…｜だよ。｜つぎは できるよ！'`（jikan と同じ形）、`answerShown(q) -> 画面の答え（ふりがなつき）`、`hintText(q) -> 答えを見せるときの理由の一言（例：正方形は '4つの へんの {長|なが}さが ぜんぶ {同|おな}じだから {正方形|せいほうけい}だよ。'）`。
- 文の例（そのまま使う）：line `'{直線|ちょくせん}は どれ？'`、sort `'この {形|かたち}は なに？'`、pick（レベル1）`'{三角形|さんかくけい}を ぜんぶ タッチしよう'`、part `'{光|ひか}っている ところは なに？'`、count `'へんは {何本|なんぼん}？'`／`'ちょう点は {何|なん}こ？'`、kaku `'{直角|ちょっかく}の かどを ぜんぶ タッチしよう'`、name `'この {形|かたち}の {名前|なまえ}は？'`、draw `'たて3cm、よこ5cmの {長方形|ちょうほうけい}を かこう'`／`'1つの へんが 4cmの {正方形|せいほうけい}を かこう'`／`'{直角|ちょっかく}を はさむ へんが 3cmと 4cmの {直角三角形|ちょっかくさんかくけい}を かこう'`、net `'{組|く}み{立|た}てると どの はこに なる？'`、en `'半けいは 3cm。直けいは {何|なん}cm？'`、tri3 `'この {三角形|さんかくけい}の {名前|なまえ}は？'`。
- 声では「cm」を「せんちめーとる」と読む。「は」で始まる部品は作らない（jikan と同じ決まり）。

- [ ] **Step 1: テストを書く**
  - `zukei: 全部の問題に 文と声が ある`：レベル1〜7の全 id で `promptText`・`speakText`・`answerText`・`answerShown` が空でない。`speakText`・`answerText` に漢字が無い（`/[一-龯]/` に当たらない）。`speakText` の部品（｜で分けたもの）が「は」で始まらない。
  - `zukei: 正方形の 理由は 長方形と 言わない`：name の正方形の q で `hintText` に `'長方形'` が入らない（`yomi` にした文にも `'ちょうほうけい'` が入らない）。
  - `zukei: 画面の文の 3年生以上の漢字には ふりがな`：全 id の `promptText`・`answerShown`・`choices` から `{…|…}` を取りのぞいた文に、`辺・頂・面・径・球・等` が残らない。
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：新しい `zukei:` テストが FAIL）
- [ ] **Step 3: 書く**（`tools/voice-lines.js` には、`TEXT.choose`・全レベル全 id の `speakText`・`answerText`・`hintText` を `add` する）
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`。`tools/voice-lines.html` を開いて、エラーなく文の一覧が出ること）

### Task 6: 形の絵（`zukei-art.js`）と 画面（`zukei-screen.js`）

**Files:**
- Create: `app-benkyo/zukei-art.js`、`app-benkyo/zukei-screen.js`
- Modify: `tests/zukei.test.js`、`tests/index.html`（本体の一覧で `subjects/zukei.js` のあとに `'../app-benkyo/zukei-art.js'`, `'../app-benkyo/zukei-screen.js'`）、`app-benkyo/app.css`（`zk-` で始まるクラス）

**Interfaces:**
- Consumes: Task 1〜5 の `C.zukei` すべて。`B.ui`（main.js：`newScreen`・`el`・`button`・`play`・`speak`・`later`・`hasApp`・`screenId`・`profileId`）、九九の数字ボタン `kk-pad`。
- Produces: `C.zukeiArt.svg(q, view) -> string`。`view = { selected:number[], lit:number|null, input:{pts,closed}|null, revealed:bool }`。タッチする物には `data-i="<番号>"`、draw の点には `data-dot="x,y"`。答えを見せるとき（`revealed`）：kaku は直角のかどに `class="zk-ruler"`（三角じょうぎ）、name・count・part は へん・ちょう点の色の印、draw は正しい形の一例に `class="zk-model"`、pick・line・net は正解に `class="zk-ok"`。ちょう点は丸、直角の印は小さな四角。
- Produces: `B.zukeiScreen = { show(ctx) -> Promise, _choose(level), _press(key), _pick(choice), _tap(i), _dot(x,y), _undo(), _ok(), _flush(), _state() }`。流れ・待ち時間・記録・星は `jikan-screen.js` と同じ（`WAIT_CORRECT=1300`, `WAIT_REVEAL=3500`）。
  - `_tap(i)`：pick・kaku は選ぶ／はずす（くり返し押せる）、line・net は1つ選んで すぐ判定。
  - `_dot`・`_undo` は draw だけ（`addDot` を使う）。`_ok` は pick・kaku・draw・数字の判定（`empty` なら何もしない）。
  - 「どれに する？」：つづき と レベル1〜7 の8つのボタン（レベル7のボタンに `LEVEL_SUB[7]`）。

- [ ] **Step 1: テストを書く**（画面は `#app` が無いと描かずに状態だけ動く。jikan のテストと同じやり方）
  - `zukeiArt: タッチする物の 数`：pick の q で `data-i` が6つ、kaku で かどの数、line で線の数。draw で `data-dot` が 9×7＝63。
  - `zukeiArt: 答えを見せると 印が出る`：kaku で `revealed:true` → `zk-ruler` の数＝直角の数。draw → `zk-model` が1つ。
  - `zukeiScreen: 10問で ごほうび、5問ごとに 星`：`show({level:1, rng})` のあと、毎回 `_state().q.answer` で正解を入れて `_flush` → 10問で `phase==='done'`、`stars===2`。
  - `zukeiScreen: 記録は 1問1件、1回目で正解なら true`：`C.storage.logAnswer` を差しかえて数える。まちがい1回のあと正解 → `correct:false`、`area:'zukei'`、`itemId===q.id`。
  - `zukeiScreen: 正解のあとの連打は 記録1回`：正解の直後に `_ok()`・`_pick()`・`_tap(0)` を続けて呼ぶ → 記録1件、`solved===1`。
  - `zukeiScreen: draw の やりなおし`：レベル5で `_dot` を3つ → `_undo()` → `input.pts.length===0`、`closed===false`。
  - `zukeiScreen: まちがい2回で 答えを見せる`：`revealed===true`、`message` に `answerShown(q)` が入る。
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：新しいテストが FAIL）
- [ ] **Step 3: 書く**（画面の配置は jikan と同じ：左（たては上）に図とふきだし、右（たては下）にボタン。図は短い辺に合わせる）
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 7: つなぎこみ（メニュー・親画面・オフライン・版・設計書）

**Files:** Modify: `app-benkyo/main.js`（SUBJECTS の最後に `{ id:'zukei', name:'{図形|ずけい}', sub:'さんかくと しかく', enabled:true }`、アイコンのSVG（三角じょうぎと四角）、`id === 'zukei'` で `B.zukeiScreen.show` を呼ぶ分かれ道（hissan と同じ形））、`app-benkyo/index.html`（hissan-screen.js のあとに3つの script）、`shared/parent.js`（AREA_NAMES に `zukei: 'ずけい'`）、`sw.js`（CACHE_NAME を1つ上げ、PRECACHE に3ファイル）、`top.js`（VERSION +0.01）、`tests/benkyo.test.js`（教科の並びの最後に `'zukei'`）、`tests/top.test.js`（版）、`docs/design-spec.md`（版・イラストの行はそのまま（SVGだけ）・機能の表に1行：`| 勉強 | ずけい（三角形と四角形・へんとちょう点・直角・長方形と正方形と直角三角形・方眼にかく・はこの形・3年生のさきどり（円と球・二等辺三角形と正三角形）。7レベル、始めに えらべて、正答率でも 上下。10問で ごほうび。図はすべてSVG） | docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md |`）

**Interfaces:** Consumes: `B.zukeiScreen.show({ profileId })`。

- [ ] **Step 1: テストを直す**（`tests/benkyo.test.js` の並び・`tests/top.test.js` の版。sw のテストがあれば PRECACHE に3ファイルが入ることを足す）
- [ ] **Step 2: テストを開いて、失敗を見る**（Expected：benkyo・top のテストが FAIL）
- [ ] **Step 3: 書く**
- [ ] **Step 4: テストを開いて、すべて通るのを見る**（Expected：`PASS n / FAIL 0`）

### Task 8: ブラウザで 動かして 確かめる

**Files:** 直すところが見つかったら、そのファイル（直したらテストを足す）。

- [ ] **Step 1:** `http://localhost:8765/app-benkyo/index.html` をブラウザで開き、トップ3ページ目に「ずけい」が出ること、押すと「どれに する？」が出ることを見る。
- [ ] **Step 2:** レベル1〜7を1つずつ選び、それぞれ数問ずつ答える（正解・まちがい1回・まちがい2回の答え見せ）。draw は点をタッチして形をとじ、やりなおしも試す。
- [ ] **Step 3:** Global Constraints の8つの大きさで、スクロールが出ないこと・ボタンが56px（低い横向き48px）以上・タッチする点やかどが押しやすい大きさであることを見る（`document.documentElement.scrollHeight <= innerHeight` など）。
- [ ] **Step 4:** 親画面（おとなゲートのあと）の記録に「ずけい」が出ることを見る。
- [ ] **Step 5:** テストをもう一度開いて `PASS n / FAIL 0` を見る。
