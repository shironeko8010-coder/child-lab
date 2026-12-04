/* 「ずけい」の 形の絵（SVG の文字列を返すだけ）。Chiid.zukeiArt
   svg(q, view)：view = { selected: 番号の配列, input: { pts, closed }（かく問題）, revealed: 答えを見せるとき }
   タッチする物には data-i="番号"、かく問題の点には data-dot="x,y" をつける（画面が これで 当たりを 調べる）。
   設計書：docs/superpowers/specs/2026-12-05-benkyo-zukei-design.md */
(function () {
  'use strict';
  var C = (window.Chiid = window.Chiid || {});

  function f(n) { return String(Math.round(n * 100) / 100); }
  function P(p) { return f(p[0]) + ',' + f(p[1]); }
  function has(a, i) { return (a || []).indexOf(i) >= 0; }
  function open(vb, cls) { return '<svg class="zkei-svg' + (cls ? ' ' + cls : '') + '" viewBox="' + vb + '" aria-hidden="true">'; }
  function unit(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
  function add(p, v, k) { return [p[0] + v[0] * k, p[1] + v[1] * k]; }
  function text(x, y, s, cls, fs) { return '<text class="' + (cls || 'zkei-len') + '"' + (fs ? ' style="font-size:' + f(fs) + 'px"' : '') + ' x="' + f(x) + '" y="' + f(y) + '" text-anchor="middle" dominant-baseline="central">' + s + '</text>'; }

  /* ---------- 形（へんごとに：直線・すきま・まがった線） ---------- */
  function edgePath(s, i) {
    var n = s.pts.length, a = s.pts[i], b = s.pts[(i + 1) % n];
    if (s.curve === i) {
      var m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = unit(a, b), nx = [-u[1], u[0]];
      var cx = [5, 5], out = (m[0] - cx[0]) * nx[0] + (m[1] - cx[1]) * nx[1] >= 0 ? 1 : -1;
      return 'M' + P(a) + ' Q' + P(add(m, nx, 2.2 * out)) + ' ' + P(b);
    }
    if (s.open === i) {
      return 'M' + P(a) + ' L' + P([a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35]) +
        ' M' + P([a[0] + (b[0] - a[0]) * 0.65, a[1] + (b[1] - a[1]) * 0.65]) + ' L' + P(b);
    }
    return 'M' + P(a) + ' L' + P(b);
  }
  function shapeSvg(s, opt) {
    opt = opt || {};
    var n = s.pts.length, out = '', i;
    if (!opt.noFill && s.open === undefined && s.curve === undefined && !s.cross) {
      out += '<polygon class="zkei-fill" points="' + s.pts.map(P).join(' ') + '"/>';
    }
    for (i = 0; i < n; i++) {
      var cls = 'zkei-edge';
      if (opt.litEdge === i) cls += ' zkei-lit';
      else if (opt.allEdges) cls += ' zkei-hen';
      out += '<path class="' + cls + '" d="' + edgePath(s, i) + '"/>';
    }
    if (opt.marks) opt.marks.forEach(function (k) { out += rightMark(s.pts, k, 0.7, 'zkei-mark'); });
    for (i = 0; i < n; i++) {
      if (opt.litVertex === i) out += '<circle class="zkei-vtx zkei-lit" cx="' + f(s.pts[i][0]) + '" cy="' + f(s.pts[i][1]) + '" r="0.45"/>';
      else if (opt.allVertices) out += '<circle class="zkei-vtx" cx="' + f(s.pts[i][0]) + '" cy="' + f(s.pts[i][1]) + '" r="0.35"/>';
    }
    return out;
  }
  // 直角の 印（小さな四角）と 三角じょうぎ
  function sides(pts, k) {
    var n = pts.length, b = pts[k];
    return [unit(b, pts[(k + n - 1) % n]), unit(b, pts[(k + 1) % n])];
  }
  function rightMark(pts, k, size, cls) {
    var u = sides(pts, k), b = pts[k];
    return '<polyline class="' + cls + '" points="' + [add(b, u[0], size), add(add(b, u[0], size), u[1], size), add(b, u[1], size)].map(P).join(' ') + '"/>';
  }
  function ruler(pts, k) {
    var u = sides(pts, k), b = pts[k];
    return '<polygon class="zkei-ruler" points="' + [b, add(b, u[0], 2.4), add(b, u[1], 1.6)].map(P).join(' ') + '"/>';
  }
  function grid(x0, y0, x1, y1) {
    var s = '', x, y;
    for (x = x0; x <= x1; x++) s += '<line class="zkei-grid" x1="' + x + '" y1="' + y0 + '" x2="' + x + '" y2="' + y1 + '"/>';
    for (y = y0; y <= y1; y++) s += '<line class="zkei-grid" x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '"/>';
    return s;
  }

  /* ---------- 種類ごと ---------- */
  function one(q, v) {
    var s = q.show.shape, r = v.revealed, o = {};
    if (q.kind === 'part') { if (q.show.part.type === 'v') o.litVertex = q.show.part.index; else o.litEdge = q.show.part.index; }
    if (q.kind === 'count' && r) { if (q.show.what === 'hen') o.allEdges = true; else o.allVertices = true; }
    if (q.kind === 'name') o.marks = q.show.marks;
    var out = open('-1 -1 12 12', 'k-' + q.kind) + (q.show.grid ? grid(0, 0, 10, 10) : '') + shapeSvg(s, o);
    if (q.kind === 'kaku') {
      if (r) q.answer.forEach(function (k) { out += ruler(s.pts, k); });
      s.pts.forEach(function (p, i) {
        out += '<g class="zkei-hit' + (has(v.selected, i) ? ' zkei-sel' : '') + '" data-i="' + i + '">' +
          '<circle class="zkei-pad" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="1.1"/>' +
          '<circle class="zkei-corner" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="0.55"/></g>';
      });
    }
    return out + '</svg>';
  }
  function pick(q, v) {
    var out = open('0 0 36 24', 'k-pick');
    q.show.shapes.forEach(function (s, i) {
      var x = (i % 3) * 12, y = Math.floor(i / 3) * 12;
      var cls = 'zkei-hit zkei-cell' + (has(v.selected, i) ? ' zkei-sel' : '') + (v.revealed && has(q.answer, i) ? ' zkei-ok' : '');
      out += '<g class="' + cls + '" data-i="' + i + '" transform="translate(' + x + ' ' + y + ')">' +
        '<rect class="zkei-cellbg" x="0.4" y="0.4" width="11.2" height="11.2" rx="1"/>' +
        '<g transform="translate(1.2 1.2) scale(0.96)">' + (q.show.grid ? grid(0, 0, 10, 10) : '') + shapeSvg(s) + '</g></g>';
    });
    return out + '</svg>';
  }
  function linePath(type, y) {
    if (type === 'straight') return 'M1 ' + y + ' L11 ' + y;
    if (type === 'curve') return 'M1 ' + f(y + 0.8) + ' Q6 ' + f(y - 1.8) + ' 11 ' + f(y + 0.8);
    if (type === 'wave') return 'M1 ' + y + ' C3 ' + f(y - 1.6) + ' 4 ' + f(y + 1.6) + ' 6 ' + y + ' S9 ' + f(y - 1.6) + ' 11 ' + y;
    var d = 'M1 ' + y, x, up = true;
    for (x = 2.25; x <= 11; x += 1.25) { d += ' L' + f(x) + ' ' + f(y + (up ? -0.8 : 0.8)); up = !up; }
    return d;
  }
  function lines(q, v) {
    var n = q.show.lines.length, out = open('0 0 12 ' + n * 3, 'k-line');
    q.show.lines.forEach(function (l, i) {
      var y = i * 3 + 1.5;
      var cls = 'zkei-hit zkei-row' + (has(v.selected, i) ? ' zkei-sel' : '') + (has(v.tried, i) ? ' zkei-tried' : '') + (v.revealed && q.answer[0] === i ? ' zkei-ok' : '');
      out += '<g class="' + cls + '" data-i="' + i + '"><rect class="zkei-cellbg" x="0.2" y="' + f(i * 3 + 0.2) + '" width="11.6" height="2.6" rx="0.6"/>' +
        '<path class="zkei-line" d="' + linePath(l.type, y) + '"/></g>';
    });
    return out + '</svg>';
  }
  function modelPts(a) {
    if (a.type === 'rtri') { var y0 = Math.floor((6 - a.a) / 2); return [[1, y0], [1, y0 + a.a], [1 + a.b, y0 + a.a]]; }
    var y = Math.floor((6 - a.a) / 2);
    return [[1, y], [1 + a.b, y], [1 + a.b, y + a.a], [1, y + a.a]];
  }
  function draw(q, v) {
    var cols = q.show.cols, rows = q.show.rows, out = open('-0.7 -0.7 ' + (cols + 0.4) + ' ' + (rows + 0.4), 'k-draw');
    out += grid(0, 0, cols - 1, rows - 1);
    if (v.revealed) out += '<polygon class="zkei-model" points="' + modelPts(q.answer[0]).map(P).join(' ') + '"/>';
    var inp = v.input;
    if (inp && inp.pts.length) {
      out += inp.closed ? '<polygon class="zkei-pen zkei-closed" points="' + inp.pts.map(P).join(' ') + '"/>'
        : '<polyline class="zkei-pen" points="' + inp.pts.map(P).join(' ') + '"/>';
    }
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      var on = inp && inp.pts.some(function (p) { return p[0] === x && p[1] === y; });
      var first = inp && inp.pts.length && inp.pts[0][0] === x && inp.pts[0][1] === y;
      out += '<g class="zkei-hit' + (on ? ' zkei-sel' : '') + (first ? ' zkei-first' : '') + '" data-dot="' + x + ',' + y + '">' +
        '<circle class="zkei-pad" cx="' + x + '" cy="' + y + '" r="0.48"/><circle class="zkei-dot" cx="' + x + '" cy="' + y + '" r="' + (on ? 0.22 : 0.14) + '"/></g>';
    }
    return out + '</svg>';
  }
  // はこ（ななめから見た図）。ox, oy：左下の前の かど
  function boxShape(b, ox, oy, k, hige, L) {
    L = L || 1;   // 文字の 大きさの 倍率（小さく ちぢめて 描くときに 文字だけ 大きく）
    var dx = b.d * 0.5 * k, dy = b.d * 0.4 * k, W = b.w * k, H = b.h * k;
    var A = [ox, oy], B = [ox + W, oy], Cc = [ox + W, oy - H], D = [ox, oy - H];
    var A2 = [ox + dx, oy - dy], B2 = [B[0] + dx, B[1] - dy], C2 = [Cc[0] + dx, Cc[1] - dy], D2 = [D[0] + dx, D[1] - dy];
    var edges = [[A, B], [B, Cc], [Cc, D], [D, A], [B, B2], [Cc, C2], [D, D2], [B2, C2], [C2, D2]], hidden = [[A, A2], [A2, B2], [A2, D2]];
    var cls = hige ? 'zkei-stick' : 'zkei-box', out = '';
    if (!hige) out += '<polygon class="zkei-face" points="' + [A, B, Cc, D].map(P).join(' ') + '"/><polygon class="zkei-face2" points="' + [D, Cc, C2, D2].map(P).join(' ') + '"/><polygon class="zkei-face3" points="' + [B, B2, C2, Cc].map(P).join(' ') + '"/>';
    hidden.forEach(function (e) { out += '<line class="' + cls + ' zkei-hidden" x1="' + f(e[0][0]) + '" y1="' + f(e[0][1]) + '" x2="' + f(e[1][0]) + '" y2="' + f(e[1][1]) + '"/>'; });
    edges.forEach(function (e) { out += '<line class="' + cls + '" x1="' + f(e[0][0]) + '" y1="' + f(e[0][1]) + '" x2="' + f(e[1][0]) + '" y2="' + f(e[1][1]) + '"/>'; });
    if (hige) [A, B, Cc, D, A2, B2, C2, D2].forEach(function (p) { out += '<circle class="zkei-tama" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + f(0.35 * k) + '"/>'; });
    out += text((A[0] + B[0]) / 2, oy + 0.7 * k * L, b.w + 'cm', 0, L !== 1 ? 0.9 * L : 0);
    out += text(ox - 1.1 * k * L, oy - H / 2, b.h + 'cm', 0, L !== 1 ? 0.9 * L : 0);
    out += text(B[0] + dx / 2 + 1.1 * k * L, oy - dy / 2 + 0.2 * k, b.d + 'cm', 0, L !== 1 ? 0.9 * L : 0);
    return { svg: out, w: W + dx, h: H + dy };
  }
  function boxSize(b) { return { w: b.w + b.d * 0.5, h: b.h + b.d * 0.4 }; }
  function box(q, v) {
    var b = q.show.box, sz = boxSize(b);
    var out = open(f(-2.6) + ' ' + f(-sz.h - 1) + ' ' + f(sz.w + 5.4) + ' ' + f(sz.h + 2.6), 'k-' + q.kind);
    return out + boxShape(b, 0, 0, 1, !!q.show.hige).svg + '</svg>';
  }
  // ひらいた図（十字の形）。よこ：おく｜よこ｜おく、たて：おく・たかさ・おく・たかさ
  function netSvg(b, ox, oy) {
    var w = b.w, d = b.d, h = b.h, out = '';
    var rects = [[d, 0, w, d], [d, d, w, h], [0, d, d, h], [d + w, d, d, h], [d, d + h, w, d], [d, d + h + d, w, h]];
    rects.forEach(function (r) { out += '<rect class="zkei-netface" x="' + f(ox + r[0]) + '" y="' + f(oy + r[1]) + '" width="' + r[2] + '" height="' + r[3] + '"/>'; });
    out += text(ox + d + w / 2, oy + d + h + d + h + 0.8, w + 'cm');
    out += text(ox + d + w + d + 1.3, oy + d + h / 2, h + 'cm');
    out += text(ox + d / 2, oy + d - 0.7, d + 'cm');
    return { svg: out, w: d + w + d, h: d + h + d + h };
  }
  function net(q, v) {
    // 左に ひらいた図、右に 3つの はこ（同じ大きさの わくに おさめる）
    var nb = q.show.boxData[q.answer[0]], n = netSvg(nb, 0, 0);
    var cellW = 16, cellH = 10, gap = 1, H = 3 * cellH + 2 * gap;
    var kn = Math.min((H - 2.5) / n.h, 18 / n.w), colX = n.w * kn + 5, parts = '';
    q.show.boxData.forEach(function (b, i) {
      // 文字の 見た目の 大きさを そろえる（L：ちぢめた分だけ 文字を 大きく）。文字が 大きいほど まわりを あける
      var sz = boxSize(b), y = i * (cellH + gap), L = 1, bw, bh, ks;
      for (var t = 0; t < 3; t++) {
        bw = sz.w + 4.8 * L; bh = sz.h + 2.4 * L;
        ks = Math.min((cellW - 1) / bw, (cellH - 1) / bh);
        L = Math.min(3, 1.6 / ks);
      }
      var tx = colX + (cellW - bw * ks) / 2 + 2.6 * L * ks, ty = y + (cellH - bh * ks) / 2 + (sz.h + 1.1 * L) * ks;
      var cls = 'zkei-hit zkei-cell' + (has(v.selected, i) ? ' zkei-sel' : '') + (has(v.tried, i) ? ' zkei-tried' : '') + (v.revealed && q.answer[0] === i ? ' zkei-ok' : '');
      parts += '<g class="' + cls + '" data-i="' + i + '"><rect class="zkei-cellbg" x="' + f(colX) + '" y="' + f(y) + '" width="' + cellW + '" height="' + cellH + '" rx="0.8"/>' +
        '<g transform="translate(' + f(tx) + ' ' + f(ty) + ') scale(' + f(ks) + ')">' + boxShape(b, 0, 0, 1, false, L).svg + '</g></g>';
    });
    return open('0 0 ' + f(colX + cellW + 0.5) + ' ' + f(H + 0.5), 'k-net') +
      '<g transform="translate(2 1.4) scale(' + f(kn) + ')">' + n.svg + '</g>' + parts + '</svg>';
  }
  function en(q, v) {
    var s = q.show, out = open('-6.5 -6.5 13 13', 'k-en');
    if (s.items) {
      out = open('0 0 24 12.6', 'k-en');
      out += '<defs><radialGradient id="zkei-ball" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#5b8fd9"/></radialGradient></defs>';
      out += '<circle cx="6" cy="6" r="4.5" fill="url(#zkei-ball)" stroke="#2f5fa8" stroke-width="0.15"/>';
      out += '<rect class="zkei-face" x="14" y="2.4" width="7" height="7.4"/><ellipse class="zkei-face2" cx="17.5" cy="2.4" rx="3.5" ry="1.1"/><path class="zkei-box" d="M14 9.8 A3.5 1.1 0 0 0 21 9.8"/>';
      return out + text(6, 11.5, 'きゅう', 'zkei-tag') + text(17.5, 11.5, 'つつ', 'zkei-tag') + '</svg>';
    }
    out += '<circle class="zkei-circle" cx="0" cy="0" r="5"/><circle class="zkei-center" cx="0" cy="0" r="0.22"/>';
    if (s.ask === 'd') out += '<line class="zkei-radius" x1="0" y1="0" x2="5" y2="0"/>' + text(2.5, -0.8, s.r + 'cm');
    else if (s.ask === 'r') out += '<line class="zkei-radius" x1="-5" y1="0" x2="5" y2="0"/>' + text(0, -0.8, s.d + 'cm');
    else if (s.lit === 'r') out += '<line class="zkei-radius zkei-lit" x1="0" y1="0" x2="3.54" y2="-3.54"/>';
    else out += '<line class="zkei-radius zkei-lit" x1="-3.54" y1="3.54" x2="3.54" y2="-3.54"/>';
    // 答え：直けいは 中心を 通る ななめの線、半けいは 中心から ななめ上への線
    if (v.revealed && s.ask === 'd') out += '<line class="zkei-radius zkei-lit" x1="-3.54" y1="3.54" x2="3.54" y2="-3.54"/>';
    else if (v.revealed && s.ask === 'r') out += '<line class="zkei-radius zkei-lit" x1="0" y1="0" x2="3.54" y2="-3.54"/>';
    return out + '</svg>';
  }
  function tri3(q, v) {
    var sd = q.show.sides, a = sd[0], b = sd[1], c = sd[2];
    // c を 下の へんに。A(0,0) B(c,0) C は 上
    var x = (b * b + c * c - a * a) / (2 * c), y = -Math.sqrt(Math.max(0, b * b - x * x));
    var A = [0, 0], B = [c, 0], Cc = [x, y];
    var minX = Math.min(0, x) - 2, maxX = Math.max(c, x) + 2, minY = y - 1.5;
    var out = open(f(minX) + ' ' + f(minY) + ' ' + f(maxX - minX) + ' ' + f(-minY + 1.6), 'k-tri3');
    out += '<polygon class="zkei-fill zkei-edge" points="' + [A, B, Cc].map(P).join(' ') + '"/>';
    function lab(p, q2, n) {
      var m = [(p[0] + q2[0]) / 2, (p[1] + q2[1]) / 2], u = unit(p, q2), nx = [u[1], -u[0]];
      var cx = (A[0] + B[0] + Cc[0]) / 3, cy = (A[1] + B[1] + Cc[1]) / 3;
      if ((m[0] - cx) * nx[0] + (m[1] - cy) * nx[1] < 0) nx = [-nx[0], -nx[1]];
      return text(m[0] + nx[0] * 0.9, m[1] + nx[1] * 0.9, n + 'cm');
    }
    out += lab(A, B, c) + lab(B, Cc, a) + lab(Cc, A, b);
    return out + '</svg>';
  }

  function svg(q, view) {
    var v = view || {};
    switch (q.kind) {
      case 'line': return lines(q, v);
      case 'pick': return pick(q, v);
      case 'draw': return draw(q, v);
      case 'box': case 'hige': return box(q, v);
      case 'net': return net(q, v);
      case 'en': return en(q, v);
      case 'tri3': return tri3(q, v);
    }
    return one(q, v);
  }

  C.zukeiArt = { svg: svg, modelPts: modelPts };
})();
