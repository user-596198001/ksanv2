/* 1337© Lounge — Plinko. Each peg sends the ball left or right with a
   fair 50/50 draw from the committed seed, so the landing slot follows the
   binomial distribution exactly. Multipliers are fixed per board; the
   return shown is calculated from those odds.                              */
(function () {
  'use strict';
  var KC = window.KC;
  var RISK = { low: { edge: 6, floor: .5, curve: 1.6 }, medium: { edge: 40, floor: .4, curve: 3.4 }, high: { edge: 400, floor: .2, curve: 5.5 } };
  var cache = {};
  function binom(n) { var c = [1]; for (var i = 1; i <= n; i++) c[i] = c[i - 1] * (n - i + 1) / i; var t = Math.pow(2, n); return c.map(function (x) { return x / t; }); }
  /* symmetric multipliers: small in the middle, large at the edges, scaled to a 99% target and rounded */
  function table(rows, risk) {
    var key = rows + risk; if (cache[key]) return cache[key];
    var R = RISK[risk], p = binom(rows), mid = rows / 2, shape = p.map(function (_, k) { var d = Math.abs(k - mid) / mid; return Math.pow(d, R.curve); });
    function build(scale) { return shape.map(function (s) { var m = R.floor + (R.edge * Math.pow(rows / 16, 1.2) - R.floor) * s * scale; return m < 1 ? Math.round(m * 10) / 10 : m < 10 ? Math.round(m * 10) / 10 : Math.round(m); }); }
    function ev(m) { return m.reduce(function (a, x, k) { return a + x * p[k]; }, 0); }
    var lo = 0, hi = 10, m;
    for (var it = 0; it < 50; it++) { var mid2 = (lo + hi) / 2; m = build(mid2); if (ev(m) > .99) hi = mid2; else lo = mid2; }
    m = build(lo); return (cache[key] = { m: m, p: p, rtp: ev(m) });
  }
  [8, 12, 16].forEach(function (n) { KC.fair.verifiers['plinko-' + n] = function (rng) { var path = '', k = 0; for (var i = 0; i < n; i++) { var r = rng.float() >= .5; path += r ? 'R' : 'L'; if (r) k++; } return path + ' → slot ' + (k + 1) + ' of ' + (n + 1); }; });

  KC.register('plinko', { title: 'Plinko', mount: function (host) {
    var rows = 12, risk = 'medium', bet = 25, alive = true, balls = [], raf = 0, auto = 0, hits = {};
    host.innerHTML = '<div class="pli"><div class="pli-side"><label>Bet<div class="pli-bet"><button type="button" data-bd="-">½</button><input data-bet type="number" min="1" max="5000" value="25" aria-label="Bet per ball"><button type="button" data-bd="+">2×</button></div></label>' +
      '<label>Risk<div class="kc-seg" data-risk>' + ['low', 'medium', 'high'].map(function (r) { return '<button type="button" data-r="' + r + '">' + r + '</button>'; }).join('') + '</div></label>' +
      '<label>Rows<div class="kc-seg" data-rows>' + [8, 12, 16].map(function (r) { return '<button type="button" data-n="' + r + '">' + r + '</button>'; }).join('') + '</div></label>' +
      '<button type="button" class="kc-btn gold big" data-drop>Drop ball</button><div class="kc-seg pli-auto">' + [10, 50].map(function (n) { return '<button type="button" data-auto="' + n + '">Auto ' + n + '</button>'; }).join('') + '</div>' +
      '<p class="kc-fine" data-rtp></p><div data-last class="pli-last"></div></div>' +
      '<div class="pli-board"><canvas data-cv></canvas><div class="pli-slots" data-slots></div></div>' +
      '<details class="kc-info pli-info"><summary>Odds &amp; stats</summary><div data-odds></div><div data-stats></div></details></div>';
    var $ = function (s) { return host.querySelector(s); }, cv = $('[data-cv]'), g = cv.getContext('2d'), W = 0, H = 0;
    function T() { return table(rows, risk); }
    function layout() {
      var r = cv.parentNode.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = Math.min(r.width * .82, innerHeight * .62);
      cv.width = W * d; cv.height = H * d; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); slots(); draw();
    }
    function peg(row, k) { var gap = W / (rows + 3), y = 28 + row * (H - 60) / rows; return { x: W / 2 + (k - row / 2) * gap, y: y, gap: gap }; }
    function slots() {
      var t = T(), gap = W / (rows + 3);
      $('[data-slots]').innerHTML = t.m.map(function (m, k) { var hot = Math.abs(k - rows / 2) / (rows / 2); return '<span style="--h:' + hot + ';width:' + (gap - 3) + 'px" data-sl="' + k + '" title="' + m + '× · ' + (t.p[k] * 100).toFixed(t.p[k] < .01 ? 3 : 1) + '% chance">' + m + '×</span>'; }).join('');
      $('[data-slots]').style.width = (gap * (rows + 1)) + 'px';
      $('[data-rtp]').textContent = 'Return on this board: ' + KC.stats.pct(t.rtp) + ' (calculated). Top prize ' + t.m[0] + '× with a ' + (t.p[0] * 100).toPrecision(2) + '% chance.';
      KC.stats.theory.plinko = KC.stats.pct(t.rtp) + ' on ' + rows + ' rows, ' + risk + ' risk';
      host.querySelectorAll('[data-r]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.r === risk); });
      host.querySelectorAll('[data-n]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.n === rows); });
      odds();
    }
    function odds() {
      var t = T(), key = rows + risk, h = hits[key] || [], n = h.reduce(function (a, x) { return a + (x || 0); }, 0);
      $('[data-odds]').innerHTML = n ? KC.stats.hist(t.m.map(function (m) { return m + '×'; }), t.m.map(function (_, k) { return h[k] || 0; }), t.p.map(function (p) { return p * n; })) : '<p class="kc-fine">Drop some balls to compare where they land with the binomial odds.</p>';
      $('[data-stats]').innerHTML = KC.stats.panel('plinko');
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      for (var r = 0; r < rows; r++) for (var k = 0; k <= r + 2; k++) { var p = peg(r, k - 1); g.beginPath(); g.arc(p.x, p.y, Math.max(2, p.gap * .09), 0, 7); g.fillStyle = 'rgba(244,227,161,.85)'; g.fill(); }
      balls.forEach(function (b) { g.beginPath(); g.arc(b.x, b.y, Math.max(4, b.gap * .22), 0, 7); var gr = g.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, b.gap * .22); gr.addColorStop(0, '#fff6cf'); gr.addColorStop(1, '#e6b422'); g.fillStyle = gr; g.shadowColor = 'rgba(230,180,34,.8)'; g.shadowBlur = 10; g.fill(); g.shadowBlur = 0; });
    }
    function tick(t) {
      raf = 0; var now = t || performance.now();
      balls = balls.filter(function (b) {
        var dur = 150, el = Math.max(0, now - b.t0), step = Math.floor(el / dur), f = (el % dur) / dur;
        if (step >= rows) { land(b); return false; }
        var row = step, k = b.ks[row], a = peg(row, k), nk = b.ks[row + 1], bpos = peg(row + 1 >= rows ? rows - 1 : row + 1, nk), endY = row + 1 >= rows ? H - 20 : bpos.y;
        var x0 = a.x, x1 = row + 1 >= rows ? W / 2 + (nk - rows / 2) * a.gap : bpos.x;
        b.gap = a.gap; b.x = x0 + (x1 - x0) * f; b.y = a.y - a.gap * .3 + (endY - a.y + a.gap * .3) * f - Math.sin(f * Math.PI) * a.gap * .35;
        if (f < .12 && b.last !== step) { b.last = step; if (Math.random() < .35) KC.sfx('tick'); }
        return true;
      });
      draw(); if (balls.length && alive) raf = requestAnimationFrame(tick);
    }
    function land(b) {
      var t = b.table, m = t.m[b.slot], ret = Math.round(b.bet * m * 100) / 100;
      if (ret) KC.wallet.give(ret, 'plinko', null, m + '×', b.bet);
      KC.stats.record('plinko', b.bet, ret, m + 'x');
      var key = b.rows + b.risk; hits[key] = hits[key] || []; hits[key][b.slot] = (hits[key][b.slot] || 0) + 1;
      var s = host.querySelector('[data-sl="' + b.slot + '"]'); if (s && b.rows === rows && b.risk === risk) { s.classList.remove('bump'); s.offsetWidth; s.classList.add('bump'); }
      $('[data-last]').insertAdjacentHTML('afterbegin', '<i class="' + (m >= 1 ? 'up' : 'dn') + '">' + m + '×</i>'); var l = $('[data-last]'); while (l.children.length > 12) l.lastChild.remove();
      if (m >= 10) { KC.sfx(m >= 50 ? 'big' : 'win'); KC.fx.burst(host.querySelector('.pli-board'), m >= 50); } else KC.sfx(m >= 1 ? 'chip' : 'tick');
      odds();
    }
    function drop() {
      bet = Math.max(1, Math.min(5000, Math.round(+$('[data-bet]').value || 1))); $('[data-bet]').value = bet;
      if (!KC.wallet.take(bet, 'plinko')) { auto = 0; return KC.toast('Not enough chips'); }
      var R = rows, rk = risk, t = T();
      KC.fair.round('plinko-' + R, 1).then(function (rng) {
        var ks = [0], k = 0; for (var i = 0; i < R; i++) { if (rng.float() >= .5) k++; ks.push(k); }
        /* ks[i] counts rights so far; peg index in row i is ks[i] (rows start with 3 pegs, offset 1) */
        var b = { ks: ks, slot: k, bet: bet, table: t, rows: R, risk: rk, t0: performance.now(), x: W / 2, y: 0, gap: W / (R + 3) };
        if (R !== rows) return land(b);
        if (KC.still) return land(b);
        balls.push(b); if (!raf) raf = requestAnimationFrame(tick);
      });
    }
    host.querySelectorAll('[data-r]').forEach(function (b) { b.addEventListener('click', function () { risk = b.dataset.r; slots(); }); });
    host.querySelectorAll('[data-n]').forEach(function (b) { b.addEventListener('click', function () { rows = +b.dataset.n; layout(); }); });
    host.querySelectorAll('[data-bd]').forEach(function (b) { b.addEventListener('click', function () { var i = $('[data-bet]'); i.value = Math.max(1, Math.min(5000, Math.round((+i.value || 1) * (b.dataset.bd === '+' ? 2 : .5)))); }); });
    $('[data-drop]').addEventListener('click', drop);
    host.querySelectorAll('[data-auto]').forEach(function (b) { b.addEventListener('click', function () { if (auto) { auto = 0; return; } auto = +b.dataset.auto; (function go() { if (!auto || !alive) return; auto--; drop(); setTimeout(go, KC.still ? 50 : 260); })(); }); });
    function key(e) { if (e.key === ' ' && host.isConnected && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); drop(); } }
    document.addEventListener('keydown', key); addEventListener('resize', layout);
    slots(); requestAnimationFrame(layout);
    return { unmount: function () { alive = false; auto = 0; cancelAnimationFrame(raf); document.removeEventListener('keydown', key); removeEventListener('resize', layout); } };
  } });
})();
