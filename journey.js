/* The Journey: a 3D film of one sentence travelling through a language model.
   Scene state is a pure function of time T, so play, pause, step and scrub are all the same call: setTime(T). */
(function () {
  'use strict';

  var THREE_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  var C = { navy: 0x0B1220, surf: 0x17263D, surf2: 0x1D2E4A, line: 0x34496A, amber: 0xD8A657, amberHi: 0xF2C879, white: 0xE8EAF1, blue: 0x7FA8E0, dim: 0x9FB0C9 };

  /* ---------- story data ---------- */
  var TOK = ['The', '\u00B7general', '\u00B7crossed', '\u00B7the'];
  var TOK_ID = [464, 7524, 8399, 262];
  var TOK_X = [-5.4, -1.8, 1.8, 5.4];
  var CAND = ['river', 'bridge', 'Rhine', 'line', 'border', 'stream', 'road', 'city', 'army', 'the'];
  var LOGIT = [4.1, 3.3, 2.6, 2.1, 1.9, 1.6, 1.1, 0.6, 0.1, -0.4];
  var SCORE = [1.0, 2.6, 3.0, 1.9];
  var WEIGHT = (function () { var e = SCORE.map(Math.exp), s = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / s; }); })();
  var ZS = [0, -26, -48, -72, -100, -126, -178, -200, -222];
  var DUR = [7, 9, 7, 10, 12, 9, 8, 10, 12];
  var START = [], TOTAL = 0;
  DUR.forEach(function (d, i) { START[i] = TOTAL; TOTAL += d; });

  var STAGES = [
    { name: 'Tokens', title: 'Words become tokens', a: 1, b: 1,
      text: 'The model never sees letters or words. Your sentence is cut into pieces called tokens, and each piece is swapped for an ID number from a fixed list. The small dot marks a leading space, which travels with the word after it. These ID numbers are only examples.' },
    { name: 'Embedding', title: 'Each ID is looked up', a: 1, b: 2,
      text: 'Every ID points to one row of a huge table of learned numbers, the embedding table. The row that comes back is a vector: a list of numbers describing that token. Here each vector has 8 numbers; real models use thousands. Amber cells are positive, blue ones are negative.' },
    { name: 'Position', title: 'Order is added', a: 5, b: 5,
      text: 'Attention on its own cannot tell the first word from the last, so the model is also given each token\u2019s place in the sentence. The first transformers added a position pattern to each vector; most modern models instead turn the Query and Key vectors by an amount that depends on position (called RoPE). The film shows the simplest version of the idea: each vector is nudged according to its place, shown by the turning ring.' },
    { name: 'Q, K, V', title: 'Three vectors per token', a: 3, b: 3,
      text: 'Now the transformer block begins. Each vector is multiplied by three grids of learned numbers (weight matrices). That gives three new vectors per token: a Query (what am I looking for?), a Key (what do I offer?) and a Value (what will I pass on?).' },
    { name: 'Attention', title: 'Attention: who should I listen to?', a: 3, b: 3,
      text: 'Every word does this at the same time; the film follows just one. To update the last word, \u201Cthe\u201D, its Query is compared with every Key using a dot product, which gives a score for how well they match. Softmax turns the scores into weights that add up to 1. \u201Ccrossed\u201D and \u201Cgeneral\u201D get most of it. The Values are then blended using those weights, so \u201Cthe\u201D now carries what matters from the words around it. The score is a plain dot product; cosine similarity is not used here.' },
    { name: 'Layers', title: 'Think, then repeat', a: 3, b: 3,
      text: 'A feed-forward network then widens the vector, works on it, and narrows it again. Attention plus feed-forward make one layer. Real models stack dozens of layers (here six of 32 are drawn), and each one refines what the vectors know.' },
    { name: 'Logits', title: 'A score for every word', a: 4, b: 4,
      text: 'After the last layer, the final vector for the last position is multiplied by one more big grid, the unembedding matrix. That gives one raw score, called a logit, for every word in the vocabulary (50,000 or more). Only ten are drawn. They are not probabilities yet.' },
    { name: 'Probabilities', title: 'Scores become probabilities', a: 4, b: 4,
      text: 'Softmax turns the logits into probabilities that add up to 1. A setting called temperature changes how sharp they are: a low temperature makes the favourite stand out even more, a high one spreads the chances around. Watch the bars as the temperature changes.' },
    { name: 'Repeat', title: 'Pick one, then go round again', a: 4, b: 4,
      text: 'One token is picked at random, weighted by the probabilities. This time it is \u201Criver\u201D, but another run might pick \u201Cbridge\u201D. The pick is added to the sentence and the whole journey runs again for the next token. The model keeps the Keys and Values it has already worked out (the KV cache), so each new lap only does the new work.' }
  ];

  /* camera keys per stage: [fraction, [px,py,pz], [lx,ly,lz]] */
  var CAM = [
    [[0, [0, 3.6, 15], [0, 2.6, 0]], [1, [3, 4, 13], [0, 2.6, 0]]],
    [[0, [-6, 5, -10], [0, 3.2, -29]], [1, [4, 4.6, -11], [0, 3.2, -30]]],
    [[0, [0, 4, -31], [0, 2.4, -48]], [1, [3, 4.2, -32], [0, 2.4, -48]]],
    [[0, [0, 6.4, -56], [0, 3, -80]], [1, [0, 5.8, -60], [0, 3, -82]]],
    [[0, [1, 8.4, -82], [3, 4.2, -100]], [1, [5, 8.8, -83], [4, 4.2, -100]]],
    [[0, [0, 5, -110], [0, 3.4, -130]], [0.35, [0, 5, -118], [0, 3.4, -138]], [1, [0, 4.4, -140], [0, 3, -162]]],
    [[0, [0, 6.2, -163], [0, 3, -184]], [1, [3, 5.8, -164], [0, 3, -186]]],
    [[0, [0, 7.2, -184], [0, 4, -206]], [1, [3, 7.4, -185], [0, 4, -206]]],
    [[0, [3, 7.4, -185], [0, 4, -206]], [0.28, [3, 8.4, -187], [-3, 5, -207]], [0.58, [0, 7, -204], [0, 3.2, -222]], [0.68, [0, 7, -204], [0, 3.2, -222]], [1, [88, 58, 44], [0, 0, -108]]]
  ];

  /* ---------- helpers ---------- */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function c01(x) { return clamp(x, 0, 1); }
  function ease(x) { x = c01(x); return x * x * (3 - 2 * x); }
  function seg(p, a, b) { return ease((p - a) / (b - a)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) { var s = seed >>> 0; return function () { s += 0x6D2B79F5; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randVals(seed, n) { var r = rng(seed), a = []; for (var i = 0; i < n; i++) a.push(+(r() * 2 - 1).toFixed(2)); return a; }

  var THREE, S = null, active = false, ui = {};
  var T = 0, playing = false, speed = 1, stopAt = null, lastNow = 0, dirty = true, curStage = -1, raf = 0;

  /* ---------- three.js loading ---------- */
  function loadThree(cb, fail) {
    if (window.THREE) { cb(); return; }
    var s = document.createElement('script');
    s.src = THREE_SRC; s.onload = cb; s.onerror = fail;
    document.head.appendChild(s);
  }

  /* ---------- drawing helpers (need THREE) ---------- */
  function mBasic(color, op) { return new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op == null ? 1 : op }); }
  function mLine(color, op) { return new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: op == null ? 1 : op }); }

  function textPlane(text, o) {
    o = o || {};
    var lines = String(text).split('\n'), fs = o.size || 56, pad = 14;
    var font = (o.weight || '600') + ' ' + fs + 'px "Space Grotesk","Segoe UI",system-ui,sans-serif';
    var c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = font;
    var w = 0; lines.forEach(function (l) { w = Math.max(w, x.measureText(l).width); });
    var lh = fs * 1.25, W = Math.ceil(w) + pad * 2, H = Math.ceil(lh * lines.length) + pad * 2;
    c.width = W; c.height = H; x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (o.bg) { x.fillStyle = o.bg; x.beginPath(); var r = 18; x.moveTo(r, 0); x.arcTo(W, 0, W, H, r); x.arcTo(W, H, 0, H, r); x.arcTo(0, H, 0, 0, r); x.arcTo(0, 0, W, 0, r); x.fill(); }
    x.fillStyle = o.color || '#E8EAF1';
    lines.forEach(function (l, i) { x.fillText(l, W / 2, pad + lh * (i + 0.5) + 2); });
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter; tex.anisotropy = 4;
    var h = o.height || 1, m = new THREE.Mesh(new THREE.PlaneGeometry(h * W / H, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.userData.tex = tex; return m;
  }

  function cellColor(v) {
    var a = Math.min(1, Math.abs(v)), base = new THREE.Color(C.surf2), hi = new THREE.Color(v >= 0 ? C.amber : C.blue);
    return base.lerp(hi, 0.18 + 0.82 * a);
  }

  var CELLGEO = null;
  function VecCol(vals, frame) {
    this.g = new THREE.Group(); this.cells = []; this.mats = []; this.n = vals.length;
    if (!CELLGEO) CELLGEO = new THREE.BoxGeometry(0.86, 0.42, 0.86);
    for (var i = 0; i < this.n; i++) {
      var m = mBasic(0xffffff, 1), c = new THREE.Mesh(CELLGEO, m);
      c.position.y = i * 0.5; this.g.add(c); this.cells.push(c); this.mats.push(m);
    }
    var fg = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, this.n * 0.5 + 0.08, 1.0));
    this.fm = mLine(frame || C.line, 0.9);
    this.frame = new THREE.LineSegments(fg, this.fm); this.frame.position.y = (this.n - 1) * 0.25; this.g.add(this.frame);
    this.setVals(vals); this.reveal = 1; this.op = 1;
  }
  VecCol.prototype.setVals = function (v) { for (var i = 0; i < this.n; i++) this.mats[i].color.copy(cellColor(v[i])); this.vals = v; };
  VecCol.prototype.mix = function (a, b, t) { var out = []; for (var i = 0; i < this.n; i++) out.push(lerp(a[i], b[i], t)); this.setVals(out); };
  VecCol.prototype.set = function (reveal, op) {
    this.reveal = reveal; this.op = op; var vis = op > 0.01 && reveal > 0.001; this.g.visible = vis; if (!vis) return;
    for (var i = 0; i < this.n; i++) {
      var s = c01(reveal * (this.n + 1) - i); this.cells[i].scale.y = Math.max(s, 0.001); this.cells[i].visible = s > 0.001; this.mats[i].opacity = op;
    }
    this.fm.opacity = 0.9 * op * c01(reveal * 2);
  };

  function TokenBlock(label, color) {
    this.g = new THREE.Group();
    var box = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.3, 0.5), this.bm = mBasic(C.surf, 1));
    var eg = new THREE.EdgesGeometry(box.geometry); this.em = mLine(color || C.amber, 1);
    this.g.add(box); this.g.add(new THREE.LineSegments(eg, this.em));
    this.lab = textPlane(label, { height: 0.62 }); this.lab.position.z = 0.27; this.g.add(this.lab);
  }
  TokenBlock.prototype.set = function (op, sc) {
    this.g.visible = op > 0.01; this.bm.opacity = op; this.em.opacity = op; this.lab.material.opacity = op;
    this.g.scale.setScalar(Math.max(sc == null ? 1 : sc, 0.001));
  };

  function matTexture(rows, cols, seed, nums, cw, ch, fixed) {
    var r = rng(seed), c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
    var x = c.getContext('2d'); x.fillStyle = '#101B30'; x.fillRect(0, 0, c.width, c.height);
    for (var i = 0; i < rows; i++) for (var j = 0; j < cols; j++) {
      var v = (fixed && fixed[i] && fixed[i][j] != null) ? fixed[i][j] : r() * 2 - 1, a = Math.abs(v);
      x.fillStyle = (v >= 0 ? 'rgba(216,166,87,' : 'rgba(127,168,224,') + (0.12 + 0.55 * a) + ')';
      x.fillRect(j * cw + 3, i * ch + 3, cw - 6, ch - 6);
      if (nums) { x.fillStyle = 'rgba(232,234,241,0.85)'; x.font = '600 ' + Math.floor(ch * 0.42) + 'px "Space Grotesk",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v.toFixed(2).replace('-', '\u2212'), (j + 0.5) * cw, (i + 0.5) * ch + 1); }
    }
    var t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.anisotropy = 4; return t;
  }
  function panel(w, h, tex, edge) {
    var g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m));
    var em = mLine(edge || C.amber, 0.9); g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), em));
    g.userData.em = em; g.userData.pm = m; return g;
  }

  function setOp(obj, a) {
    obj.visible = a > 0.01;
    if (!obj.visible) return;
    obj.traverse(function (o) {
      var m = o.material; if (!m) return;
      if (m.userData.b == null) m.userData.b = m.opacity;
      m.opacity = m.userData.b * a;
    });
  }

  function beam(a, b, r, mat) {
    var d = new THREE.Vector3().subVectors(b, a), L = d.length();
    var m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    m.userData.L = L; m.scale.set(r, L, r); return m;
  }

  /* ---------- scene ---------- */
  function build(stage) {
    var scene = new THREE.Scene(); scene.background = new THREE.Color(C.navy); scene.fog = new THREE.Fog(C.navy, 140, 520);
    var cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900);
    var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); stage.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block'; renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';

    var grid = new THREE.GridHelper(700, 140, C.surf2, 0x101B30); grid.position.set(0, -1.2, -110);
    grid.material.transparent = true; grid.material.opacity = 0.55; scene.add(grid);

    var o = { scene: scene, cam: cam, renderer: renderer, decor: [], titles: [] };
    var VEC = [11, 12, 13, 14].map(function (s) { return randVals(s, 8); });
    var VEC2 = VEC.map(function (v, i) { return v.map(function (x, c) { return clamp(x + 0.45 * Math.sin(i * 1.3 + c * 0.9), -1, 1); }); });
    var QV = [0, 1, 2, 3].map(function (i) { return randVals(21 + i, 8); });
    var KV = [0, 1, 2, 3].map(function (i) { return randVals(31 + i, 8); });
    var VV = [0, 1, 2, 3].map(function (i) { return randVals(41 + i, 8); });
    var UPD = (function () { var u = []; for (var c = 0; c < 8; c++) { var s = 0.25 * VEC2[3][c]; for (var j = 0; j < 4; j++) s += WEIGHT[j] * VV[j][c]; u.push(clamp(s, -1, 1)); } return u; })();
    var LAY = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return randVals(61 + i, 8); });
    o.VEC = VEC;

    var stationTitles = ['1 \u00B7 Tokens', '2 \u00B7 Embedding', '3 \u00B7 Position', '4 \u00B7 Query, Key, Value', '5 \u00B7 Attention', '6 \u00B7 Layers', '7 \u00B7 Logits', '8 \u00B7 Probabilities', '9 \u00B7 Pick & repeat'];
    var titleY = [8.2, 13.2, 7, 11.6, 12.2, 10, 9.4, 14.2, 9];
    for (var k = 0; k < 9; k++) {
      var d = new THREE.Group(); scene.add(d); o.decor.push(d);
      var t = textPlane(stationTitles[k], { height: 1.25, color: '#9FB0C9' }); t.position.set(0, titleY[k], ZS[k] - 2); d.add(t); o.titles.push(t);
    }

    /* flow dots along the whole machine */
    var N = 48, pos = new Float32Array(N * 3), pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    o.dots = new THREE.Points(pg, new THREE.PointsMaterial({ color: C.amber, size: 0.6, transparent: true, opacity: 0.55, sizeAttenuation: true }));
    o.dots.frustumCulled = false; scene.add(o.dots);

    /* ---- S0: sentence and tokens ---- */
    var d0 = o.decor[0];
    o.sentence = textPlane('The general crossed the', { height: 1.3, size: 70 }); o.sentence.position.set(0, 4.8, 0); scene.add(o.sentence);
    o.tok = TOK.map(function (l, i) { var b = new TokenBlock(l); b.g.position.set(TOK_X[i], 1.4, 0); scene.add(b.g); return b; });
    o.tokId = TOK_ID.map(function (id, i) { var p = textPlane('ID ' + id, { height: 0.5, color: '#F2C879' }); p.position.set(TOK_X[i], 0.0, 0.3); scene.add(p); return p; });

    /* ---- S1: embedding table ---- */
    var rows = ['0', '1', '\u22EE', '262', '\u22EE', '464', '\u22EE', '7524', '\u22EE', '8399', '\u22EE', '50256'];
    var rowOf = [5, 7, 9, 3], fixed = {}; rowOf.forEach(function (r, i) { fixed[r] = VEC[i]; });
    var tcv = document.createElement('canvas'); tcv.width = 960; tcv.height = 12 * 44; var tx = tcv.getContext('2d');
    tx.fillStyle = '#101B30'; tx.fillRect(0, 0, 960, 528);
    var rr = rng(5);
    for (var r = 0; r < 12; r++) {
      tx.fillStyle = '#F2C879'; tx.font = '600 24px "Space Grotesk",system-ui,sans-serif'; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText(rows[r], 80, r * 44 + 23);
      for (var cc = 0; cc < 8; cc++) {
        var ell = rows[r] === '\u22EE', v = fixed[r] ? fixed[r][cc] : (rr() * 2 - 1), a = Math.abs(v);
        if (ell) { tx.fillStyle = '#647391'; tx.fillText('\u22EE', 160 + cc * 100 + 50, r * 44 + 23); continue; }
        tx.fillStyle = (v >= 0 ? 'rgba(216,166,87,' : 'rgba(127,168,224,') + (0.12 + 0.55 * a) + ')'; tx.fillRect(160 + cc * 100 + 3, r * 44 + 3, 94, 38);
        tx.fillStyle = 'rgba(232,234,241,0.85)'; tx.font = '600 20px "Space Grotesk",system-ui,sans-serif'; tx.fillText(v.toFixed(2).replace('-', '\u2212'), 160 + cc * 100 + 50, r * 44 + 23);
        tx.font = '600 24px "Space Grotesk",system-ui,sans-serif';
      }
    }
    var ttex = new THREE.CanvasTexture(tcv); ttex.minFilter = THREE.LinearFilter; ttex.anisotropy = 4;
    o.table = panel(16, 8.8, ttex, C.amber); o.table.position.set(0, 5.2, ZS[1] - 5); o.decor[1].add(o.table);
    var tl = textPlane('Embedding table', { height: 0.7, color: '#E8EAF1' }); tl.position.set(0, 10.1, ZS[1] - 4.9); o.decor[1].add(tl);
    o.rowY = rowOf.map(function (r) { return 9.6 - (r + 0.5) * (8.8 / 12); });
    o.hl = rowOf.map(function (r, i) { var m = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.7), mBasic(C.amberHi, 0)); m.position.set(0, o.rowY[i], ZS[1] - 4.85); scene.add(m); return m; });
    o.chips = TOK_ID.map(function (id, i) { var p = textPlane(String(id), { height: 0.55, bg: 'rgba(216,166,87,0.9)', color: '#1B1300' }); scene.add(p); return p; });
    o.emb = VEC.map(function (v, i) { var c = new VecCol(v, C.line); c.g.position.set(TOK_X[i], 0.5, ZS[1]); scene.add(c.g); return c; });
    o.hint1 = textPlane('8 numbers here; real models use thousands', { height: 0.6, color: '#9FB0C9' }); o.hint1.position.set(0, -1.2, ZS[1] + 0.5); scene.add(o.hint1);

    /* ---- S2: position rings ---- */
    o.car = VEC2.map(function (v, i) { var c = new THREE.Group(); return c; });
    o.pos = VEC.map(function (v, i) { var c = new VecCol(VEC[i], C.line); scene.add(c.g); return c; });
    o.rings = [0, 1, 2, 3].map(function (i) {
      var g = new THREE.Group(), tor = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 8, 48), mBasic(C.amberHi, 0.9)); tor.rotation.x = Math.PI / 2; g.add(tor);
      var mk = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mBasic(C.white, 1)); mk.position.set(1.05, 0, 0); g.userData.mk = mk; g.add(mk); scene.add(g); return g;
    });
    o.posLab = [0, 1, 2, 3].map(function (i) { var p = textPlane('position ' + i, { height: 0.5, color: '#9FB0C9' }); p.position.set(TOK_X[i], -0.9, ZS[2] + 0.6); scene.add(p); return p; });

    /* ---- S3: transformer block, three weight grids, Q K V ---- */
    var z3 = ZS[3], fr = new THREE.Mesh(new THREE.BoxGeometry(24, 9.6, 19), mBasic(C.amber, 0.05)); fr.material.depthWrite = false;
    fr.position.set(0, 4.4, z3 - 3); o.decor[3].add(fr);
    var fre = new THREE.LineSegments(new THREE.EdgesGeometry(fr.geometry), mLine(C.amber, 0.55)); fre.position.set(0, 4.4, z3 - 3); o.decor[3].add(fre);
    var fl = textPlane('One transformer block', { height: 0.7, color: '#F2C879' }); fl.position.set(0, 9.6, z3 + 6.6); o.decor[3].add(fl);
    var gx = [-9, 0, 9], gn = ['W_Q', 'W_K', 'W_V'], gs = ['what am I looking for?', 'what do I offer?', 'what will I pass on?'], gc = [C.amber, C.white, C.blue];
    o.wp = gx.map(function (x, i) {
      var p = panel(6.4, 4.6, matTexture(8, 8, 70 + i, false, 40, 40), gc[i]); p.position.set(x, 3.0, z3 - 4); o.decor[3].add(p);
      var l = textPlane(gn[i], { height: 0.8 }); l.position.set(x, 6.1, z3 - 3.9); o.decor[3].add(l);
      var s = textPlane(gs[i], { height: 0.42, color: '#9FB0C9' }); s.position.set(x, 5.45, z3 - 3.9); o.decor[3].add(s);
      return p;
    });
    var grp = [QV, KV, VV], fcol = [C.amber, C.white, C.blue], gl = ['Q', 'K', 'V'];
    o.qkv = [0, 1, 2].map(function (g) { return [0, 1, 2, 3].map(function (i) { var c = new VecCol(VEC2[i], fcol[g]); scene.add(c.g); return c; }); });
    o.qkvLab = [0, 1, 2].map(function (g) { var l = textPlane(['Queries', 'Keys', 'Values'][g], { height: 0.8, color: ['#F2C879', '#E8EAF1', '#9CC0F2'][g] }); l.position.set(gx[g], 6.3, z3 - 9); scene.add(l); return l; });

    /* ---- S4: attention ---- */
    var z4 = ZS[4];
    o.K = [0, 1, 2, 3].map(function (j) { var c = new VecCol(KV[j], C.white); scene.add(c.g); return c; });
    o.V = [0, 1, 2, 3].map(function (j) { var c = new VecCol(VV[j], C.blue); scene.add(c.g); return c; });
    o.Vcp = [0, 1, 2, 3].map(function (j) { var c = new VecCol(VV[j], C.blue); scene.add(c.g); return c; });
    o.Q = new VecCol(QV[3], C.amber); o.Q.g.position.set(5.4, 4.6, z4 + 2); scene.add(o.Q.g);
    o.Qlab = textPlane('Query of \u201Cthe\u201D', { height: 0.6, color: '#F2C879' }); o.Qlab.position.set(7.8, 9.2, z4 + 2.2); scene.add(o.Qlab);
    o.UPD = new VecCol(UPD, C.amberHi); o.UPD.g.position.set(10.4, 0.5, z4 + 2); scene.add(o.UPD.g);
    o.UPDlab = textPlane('updated \u201Cthe\u201D\nnow carries context', { height: 1.0, color: '#F2C879' }); o.UPDlab.position.set(10.4, 5.6, z4 + 2); scene.add(o.UPDlab);
    o.tokLab4 = TOK.map(function (l, j) { var p = textPlane(l, { height: 0.55, color: '#E8EAF1' }); p.position.set(TOK_X[j], -0.9, z4 + 1.4); scene.add(p); return p; });
    o.kvLab = textPlane('Keys', { height: 0.5, color: '#E8EAF1' }); o.kvLab.position.set(-8.6, 2.4, z4 + 1); scene.add(o.kvLab);
    o.vvLab = textPlane('Values', { height: 0.5, color: '#9CC0F2' }); o.vvLab.position.set(-8.6, 1.5, z4 + 1); scene.add(o.vvLab);
    o.beamMat = [0, 1, 2, 3].map(function () { return mBasic(C.amberHi, 0.8); });
    var org = new THREE.Vector3(5.4, 6.6, z4 + 2);
    o.beams = [0, 1, 2, 3].map(function (j) { var tip = new THREE.Vector3(TOK_X[j] - 0.75, 4.6, z4); var b = beam(org, tip, 0.05, o.beamMat[j]); b.userData.mid = org.clone().lerp(tip, 0.55); scene.add(b); return b; });
    o.scoreLab = SCORE.map(function (s, j) { var p = textPlane('score ' + s.toFixed(1), { height: 0.5, bg: 'rgba(11,18,32,0.78)', color: '#F2C879' }); p.position.copy(o.beams[j].userData.mid).add(new THREE.Vector3(0, 0.45, 0.4)); scene.add(p); return p; });
    o.wtLab = WEIGHT.map(function (w, j) { var p = textPlane(Math.round(w * 100) + '%', { height: 0.62, bg: 'rgba(11,18,32,0.78)', color: '#E8EAF1' }); p.position.copy(o.beams[j].userData.mid).add(new THREE.Vector3(0, 0.45, 0.4)); scene.add(p); return p; });
    o.sumLab = textPlane('weights add up to 1', { height: 0.55, color: '#9FB0C9' }); o.sumLab.position.set(0, 9.6, z4 + 2); scene.add(o.sumLab);

    /* ---- S5: feed-forward and layers ---- */
    var z5 = ZS[5];
    o.ffIn = new VecCol(UPD, C.amberHi); o.ffIn.g.position.set(-7.5, 0.5, z5); scene.add(o.ffIn.g);
    o.ffOut = new VecCol(LAY[0], C.amberHi); o.ffOut.g.position.set(7.5, 0.5, z5); scene.add(o.ffOut.g);
    o.hid = []; var hg = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    for (var hy = 0; hy < 8; hy++) for (var hx = 0; hx < 4; hx++) { var hm = mBasic(0xffffff, 1); hm.color.copy(cellColor(randVals(90 + hy * 4 + hx, 1)[0])); var hc = new THREE.Mesh(hg, hm); hc.position.set(-1.35 + hx * 0.9, 0.7 + hy * 0.55, z5); scene.add(hc); o.hid.push(hc); }
    var fan = []; for (var q = 0; q < 8; q += 1) { fan.push(-6.9, 0.7 + q * 0.5, z5, -1.9, 0.7 + (q * 1.0) * 0.55, z5); fan.push(2.0, 0.7 + (q * 1.0) * 0.55, z5, 6.9, 0.7 + q * 0.5, z5); }
    var fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fan, 3)); o.fan = new THREE.LineSegments(fg, mLine(C.amber, 0.28)); scene.add(o.fan);
    o.ffLab = textPlane('Feed-forward: widen, work, narrow', { height: 0.7, color: '#F2C879' }); o.ffLab.position.set(0, 6.4, z5); scene.add(o.ffLab);
    o.frames = []; var flab = ['layer 1', 'layer 2', 'layer 3', 'layer 4', 'layer 5', 'layer 32'];
    for (var fk = 0; fk < 6; fk++) {
      var fz = z5 - 11 - fk * 5, fb = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(12, 7.2, 0.3)), mLine(C.amber, 0.5)); fb.position.set(0, 3.2, fz); o.decor[5].add(fb);
      var fq = new THREE.Mesh(new THREE.BoxGeometry(12, 7.2, 0.3), mBasic(C.amber, 0.04)); fq.material.depthWrite = false; fq.position.copy(fb.position); o.decor[5].add(fq);
      var fl2 = textPlane(flab[fk], { height: 0.6, color: '#9FB0C9' }); fl2.position.set(-4.6, 7.4, fz); o.decor[5].add(fl2);
      if (fk === 4) { var dd = textPlane('\u22EF', { height: 1.2, color: '#9FB0C9' }); dd.position.set(0, 3.2, fz - 2.5); o.decor[5].add(dd); }
      o.frames.push(fz);
    }
    o.lay = new VecCol(LAY[0], C.amberHi); scene.add(o.lay.g);

    /* ---- S6: unembedding and logits ---- */
    var z6 = ZS[6];
    o.wu = panel(18, 4.4, matTexture(6, 24, 99, false, 32, 32), C.amber); o.wu.position.set(0, 3.0, z6); o.decor[6].add(o.wu);
    var wl = textPlane('Unembedding matrix: one column per word in the vocabulary', { height: 0.6, color: '#F2C879' }); wl.position.set(0, 5.9, z6 + 0.1); o.decor[6].add(wl);
    o.fin = new VecCol(LAY[6], C.amberHi); scene.add(o.fin.g);
    var BX = CAND.map(function (c, i) { return (i - 4.5) * 1.9; });
    function bars(z, opBase) {
      return CAND.map(function (c, i) {
        var m = mBasic(i === 0 ? C.amber : C.surf2, 1), b = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1, 1.15), m); b.position.set(BX[i], 0.5, z); scene.add(b);
        var e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), mLine(i === 0 ? C.amberHi : C.dim, 0.9)); b.add(e); b.userData.em = e.material; return b;
      });
    }
    o.b6 = bars(z6 - 7); o.b7 = bars(ZS[7] - 7);
    o.cl6 = CAND.map(function (c, i) { var p = textPlane('\u00B7' + c, { height: 0.46, color: '#E8EAF1' }); p.position.set(BX[i], -0.7, z6 - 6.2); scene.add(p); return p; });
    o.cl7 = CAND.map(function (c, i) { var p = textPlane('\u00B7' + c, { height: 0.46, color: '#E8EAF1' }); p.position.set(BX[i], -0.7, ZS[7] - 6.2); scene.add(p); return p; });
    o.ll6 = LOGIT.map(function (l, i) { var p = textPlane(l.toFixed(1), { height: 0.5, color: '#F2C879' }); scene.add(p); return p; });
    o.more6 = textPlane('\u2026and about 50,000 more words', { height: 0.5, color: '#9FB0C9' }); o.more6.position.set(0, -1.9, z6 - 6.2); scene.add(o.more6);
    o.lgLab = textPlane('raw scores (logits)', { height: 0.62, color: '#9FB0C9' }); o.lgLab.position.set(0, 8.2, z6 - 7); scene.add(o.lgLab);
    o.pbLab = textPlane('probabilities (add up to 1)', { height: 0.62, color: '#9FB0C9' }); o.pbLab.position.set(0, 12.2, ZS[7] - 7); scene.add(o.pbLab);

    /* ---- S8: pick, sentence, loop ---- */
    o.ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), mBasic(C.amberHi, 1)); scene.add(o.ball);
    var tx8 = [-7.2, -3.6, 0, 3.6, 7.2];
    o.tok8 = ['The', '\u00B7general', '\u00B7crossed', '\u00B7the', '\u00B7river'].map(function (l, i) { var b = new TokenBlock(l, i === 4 ? C.amberHi : C.amber); b.g.position.set(tx8[i], 1.4, ZS[8]); scene.add(b.g); return b; });
    o.rv = new TokenBlock('\u00B7river', C.amberHi); scene.add(o.rv.g);
    o.sent8 = textPlane('The general crossed the river\u2026', { height: 1.3, size: 70 }); o.sent8.position.set(0, 4.8, ZS[8]); scene.add(o.sent8);
    o.next8 = textPlane('\u2026and the journey starts again for the next word', { height: 0.62, color: '#F2C879' }); o.next8.position.set(0, 7.2, ZS[8]); scene.add(o.next8);
    var curve = new THREE.CatmullRomCurve3([new THREE.Vector3(7.2, 3.2, ZS[8]), new THREE.Vector3(18, 12, ZS[8] + 10), new THREE.Vector3(18, 26, -110), new THREE.Vector3(14, 12, 6), new THREE.Vector3(7.2, 3.4, 1.0)]);
    var tg = new THREE.TubeGeometry(curve, 160, 0.22, 8, false); o.loop = new THREE.Mesh(tg, mBasic(C.amberHi, 0.9)); o.loop.userData.count = tg.index.count; scene.add(o.loop);
    o.loopLab = textPlane('repeat', { height: 2.2, color: '#F2C879' }); o.loopLab.position.set(18, 30, -110); scene.add(o.loopLab);

    o.S = { VEC: VEC, VEC2: VEC2, QV: QV, KV: KV, VV: VV, UPD: UPD, LAY: LAY, BX: BX, ZS: ZS };
    return o;
  }

  /* ---------- the film: everything is a function of T ---------- */
  function softmaxT(tau) { var e = LOGIT.map(function (l) { return Math.exp(l / tau); }), s = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / s; }); }
  function tauAt(p) {
    if (p < 0.30) return 1; if (p < 0.50) return lerp(1, 0.4, ease((p - 0.30) / 0.20)); if (p < 0.55) return 0.4;
    if (p < 0.75) return lerp(0.4, 1.6, ease((p - 0.55) / 0.20)); if (p < 0.88) return lerp(1.6, 1, ease((p - 0.75) / 0.13)); return 1;
  }
  function P(k) { return c01((T - START[k]) / DUR[k]); }
  function stageAt(t) { for (var k = DUR.length - 1; k >= 0; k--) if (t >= START[k] - 1e-6) return k; return 0; }

  function camPose(k, p) {
    var keys = CAM[k], i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    var a = keys[i], b = keys[i + 1], t = ease((p - a[0]) / (b[0] - a[0]));
    return { pos: [0, 1, 2].map(function (n) { return lerp(a[1][n], b[1][n], t); }), look: [0, 1, 2].map(function (n) { return lerp(a[2][n], b[2][n], t); }) };
  }

  function update() {
    var o = S, V = o.S, k = stageAt(T), t = T - START[k], p = c01(t / DUR[k]);
    /* camera */
    var cp = camPose(k, p);
    if (k > 0 && t < 1.8) { var pv = camPose(k - 1, 1), bl = ease(t / 1.8); cp = { pos: cp.pos.map(function (v, n) { return lerp(pv.pos[n], v, bl); }), look: cp.look.map(function (v, n) { return lerp(pv.look[n], v, bl); }) }; }
    o.cam.position.set(cp.pos[0], cp.pos[1], cp.pos[2]); o.cam.lookAt(cp.look[0], cp.look[1], cp.look[2]);
    var tOn = !(k === 8 && P(8) > 0.58 && P(8) < 0.97);
    o.titles.forEach(function (tt) { tt.quaternion.copy(o.cam.quaternion); tt.visible = tOn; });
    /* stations fade in as the camera nears */
    for (var s = 0; s < 9; s++) setOp(o.decor[s], ease((T - (START[s] - 3)) / 2.5));
    /* flow dots */
    var arr = o.dots.geometry.attributes.position.array, dz = ZS[8] - 6;
    for (var d = 0; d < 48; d++) { var zz = -(((d * 4.7) + T * 5) % (-dz)); arr[d * 3] = 0; arr[d * 3 + 1] = -0.4; arr[d * 3 + 2] = zz; }
    o.dots.geometry.attributes.position.needsUpdate = true;
    o.dots.material.opacity = 0.55 * (k === 8 ? 1 - 0.5 * seg(p, 0.5, 1) : 1);

    var P0 = P(0), P1 = P(1), P2 = P(2), P3 = P(3), P4 = P(4), P5 = P(5), P6 = P(6), P7 = P(7), P8 = P(8), i, j;

    /* S0 */
    setOp(o.sentence, 1 - seg(P0, 0.28, 0.5)); o.sentence.visible = P0 < 0.5 || T < START[1];
    o.sentence.material.opacity = 1 - seg(P0, 0.28, 0.5);
    for (i = 0; i < 4; i++) {
      var ap = seg(P0, 0.26 + i * 0.05, 0.5 + i * 0.05); o.tok[i].set(ap, 0.4 + 0.6 * ap);
      var idp = seg(P0, 0.55 + i * 0.07, 0.72 + i * 0.07); o.tokId[i].visible = idp > 0.01; o.tokId[i].material.opacity = idp;
    }
    var tokFade = 1 - 0.55 * seg(P1, 0.0, 0.3);
    if (k >= 1) { for (i = 0; i < 4; i++) { o.tok[i].set(tokFade, 1); o.tokId[i].material.opacity = tokFade; } }

    /* S1 */
    for (i = 0; i < 4; i++) {
      var tp = seg(P1, 0.04 + i * 0.03, 0.42 + i * 0.03), chOp = (1 - seg(P1, 0.62, 0.8)) * (P1 > 0 || k > 1 ? 1 : 0);
      var ch = o.chips[i]; ch.visible = (k === 1 || (k === 0 && false)) && P1 > 0.001 && chOp > 0.01; if (k > 1) ch.visible = false;
      ch.position.set(TOK_X[i], lerp(0.2, o.rowY[i], tp), lerp(0.4, ZS[1] - 4.7, tp)); ch.material.opacity = chOp;
      o.hl[i].material.opacity = 0.35 * seg(P1, 0.40, 0.52) * (1 - 0.7 * seg(P1, 0.8, 1)) * (k > 1 ? 0.3 : 1);
      o.hl[i].visible = o.hl[i].material.opacity > 0.01;
      var rv = seg(P1, 0.52 + i * 0.06, 0.8 + i * 0.04);
      o.emb[i].set(rv, k >= 2 ? 0 : 1);
    }
    o.hint1.visible = k === 1 && P1 > 0.8; o.hint1.material.opacity = seg(P1, 0.8, 0.92);

    /* S2: vectors travel, then rings turn */
    var mv2 = seg(P2, 0.0, 0.3);
    for (i = 0; i < 4; i++) {
      var show = k >= 1 && P1 > 0.55 && k < 3 ? 1 : 0, reveal2 = k >= 2 ? 1 : 0;
      var c = o.pos[i];
      if (k === 1) { c.g.visible = false; }
      else if (k === 2) {
        c.g.position.set(TOK_X[i], 0.5, lerp(ZS[1], ZS[2], mv2)); c.mix(V.VEC[i], V.VEC2[i], seg(P2, 0.45, 0.9)); c.set(1, 1);
      } else if (k >= 3) {
        c.g.position.set(TOK_X[i], 0.5, lerp(ZS[2], ZS[3] + 6, seg(P3, 0.0, 0.22))); c.setVals(V.VEC2[i]);
        c.set(1, k === 3 ? 1 - 0.72 * seg(P3, 0.22, 0.34) : 0.0);
      } else { c.g.visible = false; }
      var rg = o.rings[i], ringOn = k === 2 ? seg(P2, 0.3, 0.5) : (k > 2 ? 1 - seg(P3, 0, 0.2) : 0);
      rg.visible = ringOn > 0.01; rg.position.set(TOK_X[i], 2.3, k === 2 ? lerp(ZS[1], ZS[2], mv2) : lerp(ZS[2], ZS[3] + 6, seg(P3, 0.0, 0.22)));
      rg.children[0].material.opacity = 0.9 * ringOn; rg.children[1].material.opacity = ringOn;
      var ang = (i * 0.8) * seg(P2, 0.45, 0.95) + 0.0; rg.children[1].position.set(Math.cos(ang) * 1.05, 0, Math.sin(ang) * 1.05);
      var pl = o.posLab[i]; pl.visible = k === 2 && P2 > 0.5; pl.material.opacity = seg(P2, 0.5, 0.7);
    }

    /* S3: three grids -> Q, K, V */
    var gx = [-9, 0, 9];
    for (var g = 0; g < 3; g++) for (i = 0; i < 4; i++) {
      var col = o.qkv[g][i], dest = gx[g] + (i - 1.5) * 1.3;
      var sx = TOK_X[i], sz = ZS[3] + 6, fx = dest, fz = ZS[3] - 1.2, ox = dest, oz = ZS[3] - 9;
      var a1 = seg(P3, 0.30, 0.52), a2 = seg(P3, 0.58, 0.82), vis = k === 3 ? seg(P3, 0.22, 0.3) : (k > 3 ? 1 : 0);
      var x = lerp(sx, fx, a1), z = lerp(sz, fz, a1); z = lerp(z, oz, a2); x = lerp(x, ox, a2);
      col.g.position.set(x, 0.5, z);
      var mixv = seg(P3, 0.66, 0.74);
      var outV = [V.QV, V.KV, V.VV][g][i]; col.mix(V.VEC2[i], outV, k > 3 ? 1 : mixv);
      col.set(1, vis);
      var lp = k === 3 ? seg(P3, 0.82, 0.95) : (k > 3 ? 1 : 0), ql = o.qkvLab[g]; ql.visible = lp > 0.01; ql.material.opacity = lp;
      if (k > 3) { col.g.visible = k === 3 || k === 4 ? false : true; }
    }
    var wpl = k === 3 ? Math.max(0, Math.sin(c01((P3 - 0.56) / 0.26) * Math.PI)) : 0;
    o.wp.forEach(function (w) { w.userData.em.opacity = 0.9 + 0.1 * wpl; w.userData.pm.opacity = 0.75 + 0.25 * wpl; });

    /* S4: attention */
    var z4 = ZS[4], arrive = seg(P4, 0.0, 0.2);
    for (j = 0; j < 4; j++) {
      var kp = k === 4 ? arrive : (k > 4 ? 1 : 0);
      var fromK = new THREE.Vector3(0 + (j - 1.5) * 1.3, 0.5, ZS[3] - 9), toK = new THREE.Vector3(TOK_X[j] - 0.75, 0.5, z4);
      var fromV = new THREE.Vector3(9 + (j - 1.5) * 1.3, 0.5, ZS[3] - 9), toV = new THREE.Vector3(TOK_X[j] + 0.75, 0.5, z4);
      o.K[j].g.position.lerpVectors(fromK, toK, kp); o.K[j].set(1, k >= 4 ? 1 : 0);
      o.V[j].g.position.lerpVectors(fromV, toV, kp); o.V[j].set(1, k >= 4 ? 1 : 0);
      var tl = o.tokLab4[j]; tl.visible = k >= 4 && P4 > 0.15 || k > 4; tl.material.opacity = k === 4 ? seg(P4, 0.15, 0.3) : (k > 4 ? 0.6 : 0);
    }
    var qIn = k === 4 ? seg(P4, 0.05, 0.22) : (k > 4 ? 1 : 0);
    o.Q.g.position.y = lerp(8.5, 4.6, qIn); o.Q.set(1, qIn); o.Qlab.visible = qIn > 0.5; o.Qlab.material.opacity = qIn;
    var kvl = k === 4 ? seg(P4, 0.15, 0.3) : (k > 4 ? 0.6 : 0); [o.kvLab, o.vvLab].forEach(function (l) { l.visible = kvl > 0.01; l.material.opacity = kvl; });
    var b1 = k === 4 ? seg(P4, 0.24, 0.4) : (k > 4 ? 1 : 0), b2 = seg(P4, 0.46, 0.6), bAll = k === 4 ? b1 : (k > 4 ? 1 : 0);
    var scoreOn = k === 4 ? b1 * (1 - b2) : 0, wOn = k === 4 ? b2 : (k > 4 ? 0.0 : 0);
    var smax = Math.max.apply(null, SCORE);
    for (j = 0; j < 4; j++) {
      var thick = lerp(0.03 + 0.07 * (SCORE[j] / smax), 0.03 + 0.17 * WEIGHT[j] / 0.47, b2);
      var bm = o.beams[j]; bm.visible = bAll > 0.01; bm.scale.set(thick * Math.max(bAll, 0.01), bm.userData.L * bAll, thick * Math.max(bAll, 0.01));
      bm.position.copy(new THREE.Vector3(5.4, 6.6, z4 + 2)).lerp(new THREE.Vector3(TOK_X[j] - 0.75, 4.6, z4), 0.5 * bAll);
      o.beamMat[j].opacity = (k > 4 ? 0.25 : 0.85) * Math.max(bAll, 0.01);
      o.scoreLab[j].visible = scoreOn > 0.02; o.scoreLab[j].material.opacity = scoreOn;
      o.wtLab[j].visible = wOn > 0.02 && k === 4; o.wtLab[j].material.opacity = wOn * (1 - seg(P4, 0.9, 1));
    }
    o.sumLab.visible = k === 4 && P4 > 0.55 && P4 < 0.82; o.sumLab.material.opacity = seg(P4, 0.55, 0.62) * (1 - seg(P4, 0.76, 0.82));
    /* values flow to Q and blend */
    var fl3 = seg(P4, 0.62, 0.84), fl4 = seg(P4, 0.86, 0.98), tgt = new THREE.Vector3(10.4, 0.5, z4 + 2);
    for (j = 0; j < 4; j++) {
      var vc = o.Vcp[j], s0 = new THREE.Vector3(TOK_X[j] + 0.75, 0.5, z4);
      vc.g.position.lerpVectors(s0, tgt, fl3); vc.g.scale.setScalar(lerp(1, 0.35 + 0.9 * WEIGHT[j], fl3));
      vc.set(1, k === 4 ? (fl3 > 0.01 ? 0.85 * (1 - fl4) : 0) : 0);
    }
    var updOp = k === 4 ? fl4 : (k > 4 ? 1 : 0); o.UPD.set(1, updOp); o.UPDlab.visible = updOp > 0.01; o.UPDlab.material.opacity = updOp;

    /* S5: feed-forward, then through the layers */
    var inp = k === 5 ? seg(P5, 0.02, 0.14) : (k > 5 ? 1 : 0), hot = k === 5 ? seg(P5, 0.16, 0.3) : (k > 5 ? 1 : 0), outp = k === 5 ? seg(P5, 0.32, 0.42) : (k > 5 ? 1 : 0);
    var dimK = k > 5 ? 0.35 : 1;
    o.ffIn.set(1, inp * dimK); o.ffOut.set(1, outp * dimK);
    o.hid.forEach(function (h) { h.visible = hot > 0.02; h.material.opacity = (0.15 + 0.85 * hot) * dimK; });
    o.fan.visible = hot > 0.02; o.fan.material.opacity = 0.3 * hot * dimK; o.ffLab.visible = inp > 0.02; o.ffLab.material.opacity = inp * dimK;
    var trav = seg(P5, 0.46, 0.56), run = seg(P5, 0.56, 0.98), lastZ = o.frames[5] - 6;
    var lz = k < 5 ? ZS[5] : (k === 5 ? lerp(lerp(ZS[5], ZS[5] - 4, trav), lastZ, run) : lastZ);
    var lx = k === 5 ? lerp(7.5, 0, trav) : 0;
    o.lay.g.position.set(lx, 0.5, lz);
    var passed = 0; o.frames.forEach(function (fz) { if (lz < fz) passed++; });
    var lvIdx = Math.min(passed, 6), lvFrac = 1 - c01((lz - (o.frames[Math.min(passed, 5)] - 1)) / 1.5);
    o.lay.setVals(V.LAY[lvIdx]);
    o.lay.set(1, k === 5 ? (P5 > 0.46 ? 1 : 0) : (k === 6 && P6 < 0.1 ? 1 : 0));
    if (k > 5) o.lay.set(1, k === 6 ? 1 - seg(P6, 0.0, 0.12) : 0);

    /* S6: unembedding and logits */
    var z6 = ZS[6], fin = k === 6 ? seg(P6, 0.02, 0.12) : (k > 6 ? 1 : 0), thru = k === 6 ? seg(P6, 0.12, 0.42) : (k > 6 ? 1 : 0);
    o.fin.g.position.set(0, 0.5, lerp(z6 + 7, z6 - 3.5, thru)); o.fin.set(1, k === 6 ? fin * (1 - seg(P6, 0.4, 0.5)) : 0);
    for (i = 0; i < 10; i++) {
      var gp = k === 6 ? seg(P6, 0.44 + i * 0.03, 0.72 + i * 0.03) : (k > 6 ? 1 : 0), h6 = Math.max((LOGIT[i] + 1) * 0.85, 0.05) * gp;
      var bb = o.b6[i]; bb.visible = gp > 0.01; bb.scale.y = Math.max(h6, 0.001); bb.position.y = h6 / 2; bb.material.opacity = k > 6 ? 0.4 : 1; bb.userData.em.opacity = k > 6 ? 0.3 : 0.9;
      var ll = o.ll6[i]; ll.position.set(V.BX[i], h6 + 0.7, z6 - 7); ll.visible = k === 6 && gp > 0.95 || (k > 6); ll.material.opacity = k > 6 ? 0.35 : seg(P6, 0.78 + i * 0.012, 0.9 + i * 0.012);
      var cl = o.cl6[i]; cl.visible = gp > 0.01; cl.material.opacity = k > 6 ? 0.4 : gp;
    }
    o.more6.visible = k >= 6 && P6 > 0.8 || k > 6; o.more6.material.opacity = k > 6 ? 0.4 : seg(P6, 0.8, 0.95);
    o.lgLab.visible = o.more6.visible; o.lgLab.material.opacity = o.more6.material.opacity;

    /* S7: softmax and temperature */
    var tau = k === 7 ? tauAt(P7) : (k > 7 ? 1 : 1), probs = softmax1(k, P7, tau), up = k === 7 ? seg(P7, 0.1, 0.3) : (k > 7 ? 1 : 0);
    for (i = 0; i < 10; i++) {
      var h7raw = Math.max((LOGIT[i] + 1) * 0.85, 0.05), h7 = lerp(h7raw, probs[i] * 10, up) * (k >= 7 ? (k === 7 ? seg(P7, 0.0, 0.1) : 1) : 0);
      var b7 = o.b7[i]; b7.visible = h7 > 0.01; b7.scale.y = Math.max(h7, 0.001); b7.position.y = h7 / 2; b7.material.opacity = 1;
      var c7 = o.cl7[i]; c7.visible = k >= 7 && (k > 7 || P7 > 0.05); c7.material.opacity = k === 7 ? seg(P7, 0.05, 0.15) : 1;
    }
    o.pbLab.visible = k > 7 || (k === 7 && P7 > 0.3); o.pbLab.material.opacity = k === 7 ? seg(P7, 0.3, 0.4) : 1;
    S.hud = { show: k === 7 && P7 > 0.08, tau: tau, probs: probs };

    /* S8: pick, extend the sentence, loop */
    var p3 = softmaxT(1), topTop = p3[0] * 10 + 0.6, bx = V.BX[0], bz = ZS[7] - 7;
    var drop = seg(P8, 0.04, 0.22), bounce = k === 8 ? Math.abs(Math.sin(drop * Math.PI * 3)) * (1 - drop) * 1.5 : 0;
    o.ball.visible = k === 8 && P8 > 0.03 && P8 < 0.3; o.ball.position.set(lerp(bx + 3, bx, drop), lerp(16, topTop, drop) + bounce, bz);
    var rvIn = seg(P8, 0.24, 0.34), rvGo = seg(P8, 0.36, 0.62);
    o.rv.g.visible = k === 8 && rvIn > 0.01 && rvGo < 0.999; o.rv.set(k === 8 ? rvIn : 0, 1);
    o.rv.g.position.set(lerp(bx, 7.2, rvGo), lerp(topTop + 1.4, 1.4, rvGo), lerp(bz, ZS[8], rvGo)); if (!o.rv.g.visible) o.rv.g.visible = false;
    for (i = 0; i < 5; i++) { var on = i < 4 ? seg(P8, 0.3 + i * 0.03, 0.42 + i * 0.03) : seg(P8, 0.6, 0.68); o.tok8[i].set(k === 8 ? on : 0, 1); }
    o.sent8.visible = k === 8 && P8 > 0.66; o.sent8.material.opacity = seg(P8, 0.66, 0.74); o.next8.visible = o.sent8.visible; o.next8.material.opacity = seg(P8, 0.72, 0.8);
    var lp8 = k === 8 ? seg(P8, 0.62, 0.95) : 0; o.loop.visible = lp8 > 0.005; o.loop.geometry.setDrawRange(0, Math.floor(o.loop.userData.count * lp8 / 3) * 3);
    o.loopLab.visible = lp8 > 0.9; o.loopLab.material.opacity = seg(P8, 0.93, 1); o.loopLab.quaternion.copy(o.cam.quaternion);
    o.tokLab4.forEach(function (l) { if (k > 4) l.material.opacity = 0.45; });
  }
  function softmax1(k, p, tau) { return softmaxT(k === 7 ? tau : 1); }


  /* ---------- sound: generated music and browser narration ---------- */
  var AU = { on: false, music: true, narr: true, vol: 0.8, ctx: null, nodes: null, chord: null, chordStage: -1, voice: null };
  var NR = { stage: -1, speaking: false, started: false, token: 0, scale: 1, deadline: 0, failed: false, wait: 0 };
  var CHORDS = [[45, 52, 59, 64], [41, 48, 55, 60, 64], [48, 55, 59, 62, 64], [43, 50, 57, 62], [45, 52, 57, 60, 64], [41, 48, 53, 57, 64], [50, 57, 60, 64, 67], [43, 50, 55, 59, 62], [45, 52, 57, 60, 64, 67]];
  var PLUCK_P = [0.25, 0.3, 0.3, 0.35, 0.55, 0.4, 0.35, 0.4, 0.5];
  var PSCALE = [69, 72, 74, 76, 79, 81];
  var haveSpeech = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function audioInit() {
    if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try {
      var ctx = new AC(), master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      var dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(master);
      var conv = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 2.8), buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var c = 0; c < 2; c++) { var d = buf.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      conv.buffer = buf; var wet = ctx.createGain(); wet.gain.value = 0.7; conv.connect(wet); wet.connect(master);
      var pad = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800; lp.Q.value = 0.5;
      pad.connect(lp); lp.connect(dry); lp.connect(conv);
      var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      AU.ctx = ctx; AU.nodes = { master: master, dry: dry, conv: conv, pad: pad };
      AU.timer = setInterval(pluckTick, 650);
      return true;
    } catch (e) { AU.ctx = null; return false; }
  }
  function setChord(k) {
    var ctx = AU.ctx; if (!ctx) return;
    var t = ctx.currentTime, old = AU.chord, g = ctx.createGain(), oscs = [];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 3); g.connect(AU.nodes.pad);
    CHORDS[k].forEach(function (m) {
      [['sine', 1, 0.07], ['triangle', 1.004, 0.03]].forEach(function (p) {
        var o = ctx.createOscillator(), og = ctx.createGain(); o.type = p[0]; o.frequency.value = mtof(m) * p[1]; og.gain.value = p[2];
        o.connect(og); og.connect(g); o.start(t); oscs.push(o);
      });
    });
    if (old) {
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 3);
      setTimeout(function () { old.oscs.forEach(function (o) { try { o.stop(); } catch (e) { } }); }, 3500);
    }
    AU.chord = { g: g, oscs: oscs }; AU.chordStage = k;
  }
  function pluckTick() {
    if (!AU.ctx || !AU.on || !AU.music || !playing || !active) return;
    if (Math.random() > PLUCK_P[Math.max(0, curStage)]) return;
    var ctx = AU.ctx, t = ctx.currentTime, m = PSCALE[Math.floor(Math.random() * PSCALE.length)]; if (Math.random() < 0.3) m -= 12;
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    [[1, 'sine', 1], [2, 'triangle', 0.25]].forEach(function (p) {
      var o = ctx.createOscillator(), og = ctx.createGain(); o.type = p[1]; o.frequency.value = mtof(m) * p[0]; og.gain.value = p[2];
      o.connect(og); og.connect(g); o.start(t); o.stop(t + 2.6);
    });
    var out = g;
    if (ctx.createStereoPanner) { var pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - 0.7; g.connect(pan); out = pan; }
    out.connect(AU.nodes.dry); out.connect(AU.nodes.conv);
  }

  function narrRate() { return speed < 1 ? 0.85 : (speed > 1 ? 1.15 : 0.95); }
  function narrText(k) {
    var st = STAGES[k], title = st.title + (/[?!.]$/.test(st.title) ? ' ' : '. ');
    return ('Part ' + (k + 1) + ', ' + title + st.text).replace(/KV cache/g, 'K V cache').replace(/RoPE/g, 'Rope').replace(/\s+/g, ' ');
  }
  function cancelSpeech() {
    NR.token++; clearTimeout(NR.wait); NR.speaking = false; NR.scale = 1;
    if (haveSpeech) { try { window.speechSynthesis.cancel(); } catch (e) { } }
  }
  function failSpeech(why) {
    cancelSpeech(); NR.failed = true;
    if (ui.astat) ui.astat.textContent = 'Narration is not available here, so the captions carry the story. Music still plays.';
    dirty = true; kick();
  }
  function speakChain(parts, i, tok, rate) {
    if (tok !== NR.token) return;
    if (i >= parts.length) { NR.speaking = false; NR.scale = 1; dirty = true; kick(); return; }
    var u = new window.SpeechSynthesisUtterance(parts[i].trim());
    u.lang = 'en-GB'; if (AU.voice) { u.voice = AU.voice; u.lang = AU.voice.lang; }
    u.rate = rate; u.volume = AU.vol; u.pitch = 1;
    u.onstart = function () { NR.started = true; };
    u.onend = function () { speakChain(parts, i + 1, tok, rate); };
    u.onerror = function (ev) { if (tok !== NR.token) return; if (ev && (ev.error === 'canceled' || ev.error === 'interrupted')) return; failSpeech(ev && ev.error); };
    try { window.speechSynthesis.resume(); window.speechSynthesis.speak(u); } catch (e) { failSpeech('speak'); return; }
    if (i === 0) setTimeout(function () { if (tok === NR.token && !NR.started) failSpeech('no-start'); }, 5000);
  }
  function startSpeech(k) {
    cancelSpeech(); NR.stage = k; NR.speaking = true; NR.started = false;
    var tok = NR.token, rate = narrRate(), text = narrText(k), words = text.split(' ').length, est = words / (2.5 * rate) + 1;
    NR.scale = clamp(DUR[k] / est, 0.2, 1); NR.deadline = performance.now() + (est * 1.8 + 8) * 1000;
    var parts = text.match(/[^.!?]+[.!?]+[\u201D"]?\s*|[^.!?]+$/g) || [text];
    NR.wait = setTimeout(function () { if (tok === NR.token) speakChain(parts, 0, tok, rate); }, 250);
  }
  function audioReset() { if (NR.speaking || NR.stage !== -1) cancelSpeech(); NR.stage = -1; }
  function audioSync() {
    var want = AU.on && playing && active;
    if (AU.ctx) {
      var target = want && AU.music ? AU.vol * 0.42 * (NR.speaking ? 0.5 : 1) : 0;
      AU.nodes.master.gain.setTargetAtTime(target, AU.ctx.currentTime, 0.5);
      if (want && AU.music && curStage >= 0 && AU.chordStage !== curStage) setChord(curStage);
    }
    if (!haveSpeech) return;
    if (!(want && AU.narr) || NR.failed) { if (NR.speaking || NR.stage !== -1) cancelSpeech(); NR.stage = -1; return; }
    if (NR.stage !== curStage && curStage >= 0) startSpeech(curStage);
  }
  function pickVoice(vs) {
    var good = /natural|online|google uk|daniel|serena|kate|libby|sonia|ryan|arthur|martha/i, i;
    for (i = 0; i < vs.length; i++) if (/^en-GB/i.test(vs[i].lang) && good.test(vs[i].name)) return vs[i];
    for (i = 0; i < vs.length; i++) if (/^en-GB/i.test(vs[i].lang)) return vs[i];
    for (i = 0; i < vs.length; i++) if (good.test(vs[i].name)) return vs[i];
    return vs[0];
  }
  function loadVoices() {
    if (!haveSpeech || !ui.voice) return;
    var vs = window.speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); });
    if (!vs.length) return;
    if (ui.voice.options.length !== vs.length) {
      ui.voice.innerHTML = '';
      vs.forEach(function (v, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = v.name + ' (' + v.lang + ')'; ui.voice.appendChild(o); });
    }
    if (!AU.voice || vs.indexOf(AU.voice) < 0) AU.voice = pickVoice(vs);
    ui.voice.selectedIndex = Math.max(0, vs.indexOf(AU.voice)); ui.voice.hidden = vs.length < 2; ui.voice._vs = vs;
  }
  function paintSound() {
    ui.snd.textContent = AU.on ? 'Sound: on' : 'Turn sound on'; ui.snd.setAttribute('aria-pressed', AU.on ? 'true' : 'false');
    ui.snd.classList.toggle('primary', !AU.on);
  }
  function buildAudioUI() {
    if (document.getElementById('jy-audio')) return;
    var st = document.createElement('style');
    st.textContent = '.jy-audio{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 0 14px;padding:10px 12px;border:1px solid var(--border,#26354F);border-radius:12px;background:var(--surface,#121D30);font:600 .85rem var(--font-ui)}' +
      '.jy-audio .jy-chk,.jy-audio .jy-vol{display:inline-flex;align-items:center;gap:6px;color:var(--text,#E8EAF1);min-height:44px}' +
      '.jy-audio input[type=checkbox]{width:20px;height:20px;accent-color:var(--brass,#D8A657)}' +
      '.jy-audio input[type=range]{accent-color:var(--brass,#D8A657);width:110px}' +
      '.jy-audio select{max-width:210px}' +
      '.jy-astat{flex:1 1 100%;font:.8rem var(--font-ui);color:var(--text-dim,#9FB0C9)}' +
      '@media (max-width:820px){.jy-audio .jy-btn{flex:1 1 100%}.jy-audio select{max-width:100%;flex:1 1 100%}}';
    document.head.appendChild(st);
    var bar = document.createElement('div'); bar.className = 'jy-audio'; bar.id = 'jy-audio'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Sound');
    bar.innerHTML = '<button type="button" class="jy-btn primary" id="jy-snd" aria-pressed="false">Turn sound on</button>' +
      '<label class="jy-chk"><input type="checkbox" id="jy-narr" checked> Narration</label>' +
      '<label class="jy-chk"><input type="checkbox" id="jy-mus" checked> Music</label>' +
      '<label class="jy-vol">Volume <input type="range" id="jy-vol" min="0" max="100" value="80" aria-label="Volume"></label>' +
      '<select id="jy-voice" class="jy-speed" aria-label="Narration voice" hidden></select>' +
      '<span class="jy-astat" id="jy-astat" aria-live="polite">Sound is off. Turn it on for narration and music; with narration on, each part waits for the voice to finish.</span>';
    var anchor = document.getElementById('jy-dots'); anchor.parentNode.insertBefore(bar, anchor.nextSibling);
  }
  function wireAudio() {
    ui.snd = document.getElementById('jy-snd'); ui.narrCb = document.getElementById('jy-narr'); ui.musCb = document.getElementById('jy-mus');
    ui.volR = document.getElementById('jy-vol'); ui.voice = document.getElementById('jy-voice'); ui.astat = document.getElementById('jy-astat');
    if (!haveSpeech) { ui.narrCb.checked = false; ui.narrCb.disabled = true; AU.narr = false; }
    else { loadVoices(); try { window.speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) { } }
    ui.snd.addEventListener('click', function () {
      AU.on = !AU.on;
      if (AU.on) {
        var ok = audioInit();
        ui.astat.textContent = ok ? (haveSpeech ? 'Sound is on. It plays while the film plays.' : 'Music is on. This browser has no built-in narration voice, so the captions tell the story.') : 'This browser could not start audio.';
        if (!ok) AU.music = false;
        NR.failed = false; audioReset(); if (!playing) togglePlay();
      } else { audioReset(); ui.astat.textContent = 'Sound is off.'; }
      paintSound(); dirty = true; kick(); audioSync();
    });
    ui.narrCb.addEventListener('change', function () { AU.narr = ui.narrCb.checked; audioReset(); NR.failed = false; dirty = true; kick(); audioSync(); });
    ui.musCb.addEventListener('change', function () { AU.music = ui.musCb.checked; dirty = true; kick(); audioSync(); });
    ui.volR.addEventListener('input', function () { AU.vol = Number(ui.volR.value) / 100; audioSync(); });
    ui.voice.addEventListener('change', function () { var vs = ui.voice._vs || []; AU.voice = vs[ui.voice.selectedIndex] || AU.voice; audioReset(); dirty = true; kick(); audioSync(); });
    paintSound();
  }

  /* ---------- UI ---------- */
  function setCaption(k) {
    if (k === curStage) return; curStage = k; var st = STAGES[k];
    ui.part.textContent = 'Part ' + (k + 1) + ' of ' + STAGES.length;
    ui.title.textContent = st.title; ui.text.textContent = st.text;
    ui.links.innerHTML = '<a href="#/a/' + st.a + '">Course A \u00B7 Session ' + st.a + '</a><a href="#/b/' + st.b + '">Course B \u00B7 Session ' + st.b + '</a>';
    ui.dots.forEach(function (d, i) { d.setAttribute('aria-current', i === k ? 'true' : 'false'); d.classList.toggle('done', i < k); });
  }
  function syncUI() {
    var k = stageAt(T); setCaption(k);
    ui.scrub.value = String(Math.round(T * 100));
    ui.play.setAttribute('aria-label', playing ? 'Pause' : (T >= TOTAL - 0.01 ? 'Replay' : 'Play'));
    ui.play.dataset.state = playing ? 'pause' : (T >= TOTAL - 0.01 ? 'replay' : 'play');
    var h = S && S.hud; if (h && h.show) {
      ui.hud.hidden = false;
      var order = h.probs.map(function (v, i) { return [v, i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3);
      ui.hud.innerHTML = '<b>temperature \u03C4 = ' + h.tau.toFixed(1) + '</b>' + order.map(function (e) { return '<span>\u00B7' + CAND[e[1]] + ' ' + Math.round(e[0] * 100) + '%</span>'; }).join('');
    } else ui.hud.hidden = true;
    audioSync();
  }

  function setTime(t) { audioReset(); stopAt = null; T = clamp(t, 0, TOTAL); dirty = true; if (S) { update(); S.renderer.render(S.scene, S.cam); } syncUI(); }
  function goStage(k, autoStop) { audioReset(); k = clamp(k, 0, DUR.length - 1); T = START[k] + 0.001; stopAt = autoStop === false ? null : START[k] + DUR[k] - 0.01; if (!playing) { playing = true; lastNow = 0; } dirty = true; kick(); }
  function togglePlay() {
    if (playing) { playing = false; stopAt = null; } else { if (T >= TOTAL - 0.01) T = 0; playing = true; lastNow = 0; stopAt = null; }
    dirty = true; kick(); syncUI();
  }

  function frame(now) {
    raf = 0; if (!active || !S) return;
    if (document.hidden) { lastNow = 0; kick(); return; }
    if (playing) {
      if (!lastNow) lastNow = now; var dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
      var k0 = stageAt(T), sc = (NR.speaking && NR.stage === k0) ? NR.scale : 1;
      T += dt * speed * sc;
      if (NR.speaking && now > NR.deadline) cancelSpeech();
      if (NR.speaking && NR.stage === k0) { var endK = (k0 < DUR.length - 1 ? START[k0] + DUR[k0] : TOTAL) - 0.02; if (T > endK) T = endK; }
      if (stopAt != null && T >= stopAt) { T = stopAt; playing = false; stopAt = null; }
      if (T >= TOTAL) { T = TOTAL; playing = false; }
      dirty = true;
    }
    if (dirty) { update(); S.renderer.render(S.scene, S.cam); syncUI(); dirty = false; }
    if (playing || dirty) kick(); else raf = 0;
  }
  function kick() { if (!raf && active) raf = requestAnimationFrame(frame); }

  function resize() {
    if (!S) return; var w = ui.stage.clientWidth || 640, h = ui.stage.clientHeight || 360;
    S.renderer.setSize(w, h, false); var asp = w / h; S.cam.aspect = asp;
    S.cam.fov = Math.max(46, 2 * Math.atan(Math.tan(32 * Math.PI / 180) / asp) * 180 / Math.PI); S.cam.updateProjectionMatrix(); dirty = true; kick();
  }

  var wired = false;
  function wire() {
    if (wired) return; wired = true;
    ui.play.addEventListener('click', togglePlay);
    ui.next.addEventListener('click', function () { goStage(Math.min(stageAt(T) + 1, DUR.length - 1)); });
    ui.prev.addEventListener('click', function () { var k = stageAt(T); goStage(T - START[k] > 1.5 ? k : Math.max(k - 1, 0)); });
    ui.restart.addEventListener('click', function () { audioReset(); T = 0; stopAt = null; playing = true; lastNow = 0; dirty = true; kick(); });
    ui.scrub.max = String(Math.round(TOTAL * 100));
    ui.scrub.addEventListener('input', function () { audioReset(); stopAt = null; T = Number(ui.scrub.value) / 100; lastLast(); dirty = true; kick(); });
    ui.speed.addEventListener('change', function () { speed = Number(ui.speed.value); });
    ui.dots.forEach(function (d, i) { d.addEventListener('click', function () { goStage(i); }); });
    document.addEventListener('keydown', function (e) {
      if (!active || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || ''))) return;
      if (e.key === ' ' && e.target === document.body) { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') { ui.next.click(); } else if (e.key === 'ArrowLeft') { ui.prev.click(); }
    });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(ui.stage); else window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { lastNow = 0; if (document.hidden && playing) { playing = false; stopAt = null; dirty = true; } kick(); });
  }
  function lastLast() { lastNow = 0; }

  function grab() {
    var g = function (id) { return document.getElementById(id); };
    ui.stage = g('jy-stage'); ui.play = g('jy-play'); ui.prev = g('jy-prev'); ui.next = g('jy-next'); ui.restart = g('jy-restart');
    ui.scrub = g('jy-scrub'); ui.speed = g('jy-speed'); ui.part = g('jy-part'); ui.title = g('jy-cap-title'); ui.text = g('jy-cap-text');
    ui.links = g('jy-cap-links'); ui.hud = g('jy-hud'); ui.msg = g('jy-msg');
    var dh = g('jy-dots'); if (!dh.children.length) STAGES.forEach(function (s, i) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Go to part ' + (i + 1) + ': ' + s.name); b.title = (i + 1) + ' \u00B7 ' + s.name; dh.appendChild(b); });
    ui.dots = [].slice.call(dh.children);
    if (!document.getElementById('jy-audio')) { buildAudioUI(); wireAudio(); }
    var tr = g('jy-transcript-list'); if (!tr.children.length) STAGES.forEach(function (s, i) { var li = document.createElement('li'); li.innerHTML = '<strong>' + (i + 1) + '. ' + s.title + '</strong> ' + s.text; tr.appendChild(li); });
  }

  function start() {
    grab(); wire(); active = true;
    if (S) { resize(); kick(); return; }
    ui.msg.textContent = 'Loading the 3D scene\u2026'; ui.msg.hidden = false;
    loadThree(function () {
      THREE = window.THREE;
      try { S = build(ui.stage); } catch (err) { ui.msg.textContent = 'This browser could not start 3D graphics. The captions below tell the same story in words.'; ui.msg.hidden = false; return; }
      ui.msg.hidden = true; resize();
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      T = 0; playing = !calm; lastNow = 0; dirty = true; kick();
    }, function () { ui.msg.textContent = 'The 3D library could not be loaded here. The captions below tell the same story in words.'; ui.msg.hidden = false; });
  }
  function stop() { active = false; audioReset(); playing = playing && false; if (raf) { cancelAnimationFrame(raf); raf = 0; } lastNow = 0; syncUiSafe(); }
  function syncUiSafe() { try { if (ui.play) syncUI(); } catch (e) { } }

  window.AtlasJourney = { debug: function () { return S ? { cam: S.cam.position.toArray(), look: S.cam.getWorldDirection(new THREE.Vector3()).toArray(), T: T, au: { on: AU.on, ctx: AU.ctx && AU.ctx.state, chord: AU.chordStage, gain: AU.nodes ? AU.nodes.master.gain.value : null, speaking: NR.speaking, nrStage: NR.stage, scale: NR.scale, failed: NR.failed } } : null; }, start: start, stop: stop, setTime: setTime, total: function () { return TOTAL; }, starts: START, durations: DUR };
})();
