/* =====================================================================
   KSAN counter lab — an interactive ripple counter built the way it is
   wired on the breadboard: two 74LS112 dual JK flip-flops (falling-edge,
   J = K = 1 so every stage toggles) and a 74LS20 4-input NAND that
   decodes the reset state. Up mode: Q drives the next clock, decode N →
   CLR̅. Down mode: Q̅ drives the next clock, decode 1111 → load N−1.
   window.KSANCounter(host) mounts it.
   ===================================================================== */
(function () {
  'use strict';
  var NAMES = ['A', 'B', 'C', 'D'];
  function ov(s) { return '<span class="ov">' + s + '</span>'; }
  function bin(n) { return [3, 2, 1, 0].map(function (i) { return (n >> i) & 1; }).join(''); }
  /* 7-segment patterns, segments a b c d e f g */
  var SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', 10: 'abcefg', 11: 'cdefg', 12: 'adef', 13: 'bcdeg', 14: 'adefg', 15: 'aefg' };
  var SEGP = { a: 'M8 4h24l-4 4H12z', b: 'M33 5v24l-4-3V9z', c: 'M33 33v24l-4-4V36z', d: 'M8 58h24l-4-4H12z', e: 'M7 33v24l4-4V36z', f: 'M7 5v24l4-3V9z', g: 'M9 31l3-3h16l3 3-3 3H12z' };
  function seven(n) { var on = SEG[n] || ''; return '<svg class="cl-7" viewBox="0 0 40 62" aria-hidden="true">' + Object.keys(SEGP).map(function (k) { return '<path d="' + SEGP[k] + '" class="' + (on.indexOf(k) > -1 ? 'on' : '') + '"/>'; }).join('') + '</svg>'; }

  window.KSANCounter = function (host) {
    var st = { q: 0, mode: 'up', N: 10, hz: 2, run: false, slow: true, hist: [], pulses: 0, busy: false, log: [] };
    var timer = null;
    host.innerHTML =
      '<div class="cl">' +
      '<div class="cl-head"><div class="cl-disp">' + '<div class="cl-7w" data-seven></div><div class="cl-leds" data-leds></div><div class="cl-read"><small>count</small><b data-dec>0</b><span data-bin>0000</span></div></div>' +
      '<div class="cl-ctl">' +
      '<button type="button" class="cl-btn pri" data-pulse title="Space">CLK ⎍</button>' +
      '<button type="button" class="cl-btn" data-run aria-pressed="false">Auto clock</button>' +
      '<label class="cl-hz">rate <input type="range" min="0.5" max="10" step="0.5" value="2" data-hz><output data-hzo>2 Hz</output></label>' +
      '<button type="button" class="cl-btn" data-clr>' + ov('CLR') + ' reset</button>' +
      '<label class="cl-sel">mode <select data-mode><option value="up">Up (0 → N−1)</option><option value="down">Down (N−1 → 0)</option></select></label>' +
      '<label class="cl-sel">MOD <select data-n>' + [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map(function (n) { return '<option' + (n === 10 ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' +
      '<label class="cl-chk"><input type="checkbox" data-slow checked> show the ripple</label>' +
      '</div></div>' +
      '<div class="cl-grid"><figure class="cl-card cl-sch"><figcaption>Schematic <span data-schcap></span></figcaption><div data-sch></div></figure>' +
      '<figure class="cl-card cl-tim"><figcaption>Timing diagram <span>falling-edge triggered</span></figcaption><div data-tim></div></figure>' +
      '<figure class="cl-card cl-tab"><figcaption>State table</figcaption><div data-tab></div></figure>' +
      '<figure class="cl-card cl-log"><figcaption>What just happened</figcaption><ol data-log></ol></figure>' +
      '<figure class="cl-card cl-wire"><figcaption>Breadboard wiring <span>check pins against your datasheet</span></figcaption><div data-wire></div></figure>' +
      '<figure class="cl-card cl-pins"><figcaption>Pinouts</figcaption><div data-pins></div></figure></div>' +
      '</div>';
    var $ = function (s) { return host.querySelector(s); };

    function decodeBits() { return st.mode === 'up' ? st.N : 15; }   /* the state the NAND looks for */
    function loadVal() { return st.mode === 'up' ? 0 : st.N - 1; }
    function bit(n, i) { return (n >> i) & 1; }

    /* ------------------------------------------------ one falling clock edge, rippling through */
    function pulse() {
      if (st.busy) return;
      var prev = st.q, cur = st.q, steps = [];
      st.hist.push({ clk: 1, q: prev });
      for (var i = 0; i < 4; i++) {
        var before = bit(cur, i); cur ^= (1 << i); steps.push(cur);
        var after = bit(cur, i);
        var nextClkFalls = st.mode === 'up' ? (before === 1 && after === 0) : (before === 0 && after === 1);   /* Q falls (up) or Q̅ falls (down) */
        if (!nextClkFalls) break;
      }
      var glitch = null;
      if (st.N < 16 && cur === decodeBits()) { glitch = cur; cur = loadVal(); steps.push(cur); }
      st.pulses++;
      var msg = 'Edge ' + st.pulses + ': ' + bin(prev) + ' → ' + (glitch != null ? bin(glitch) + ' (decoded by the NAND, output goes LOW) → ' : '') + bin(cur) + (glitch != null ? (st.mode === 'up' ? ' · all ' + ov('CLR') + ' pulled LOW' : ' · ' + ov('PRE') + '/' + ov('CLR') + ' load ' + bin(cur)) : '');
      st.log.unshift(msg); st.log = st.log.slice(0, 6);
      function done() { st.q = cur; st.hist.push({ clk: 0, q: cur }); st.hist = st.hist.slice(-40); st.busy = false; draw(); }
      if (st.slow && !(st.run && st.hz > 4) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        st.busy = true; var k = 0;
        (function stepper() { if (!host.isConnected) return; if (k < steps.length) { st.q = steps[k]; st.glitch = glitch != null && steps[k] === glitch; k++; drawLive(); setTimeout(stepper, 70); } else { st.glitch = false; done(); } })();
      } else done();
    }

    function setRun(on) {
      st.run = on; clearInterval(timer); timer = null;
      $('[data-run]').setAttribute('aria-pressed', on); $('[data-run]').textContent = on ? 'Stop clock' : 'Auto clock';
      if (on) timer = setInterval(function () { if (!host.isConnected) return clearInterval(timer); pulse(); }, 1000 / st.hz);
    }

    /* ------------------------------------------------ drawing */
    function drawLive() {
      $('[data-seven]').innerHTML = seven(st.q);
      $('[data-leds]').innerHTML = [3, 2, 1, 0].map(function (i) { return '<span class="cl-led' + (bit(st.q, i) ? ' on' : '') + (st.glitch ? ' gl' : '') + '"><i></i><small>Q' + NAMES[i] + '</small></span>'; }).join('');
      $('[data-dec]').textContent = st.q; $('[data-bin]').textContent = bin(st.q);
      $('[data-sch]').innerHTML = schematic();
    }
    function draw() {
      drawLive();
      $('[data-schcap]').textContent = 'MOD-' + st.N + ' ' + (st.mode === 'up' ? 'up' : 'down');
      $('[data-tim]').innerHTML = timing();
      var rows = []; for (var n = 0; n < st.N; n++) rows.push(n);
      $('[data-tab]').innerHTML = '<table><thead><tr><th>#</th><th>Q<sub>D</sub></th><th>Q<sub>C</sub></th><th>Q<sub>B</sub></th><th>Q<sub>A</sub></th></tr></thead><tbody>' +
        (st.mode === 'up' ? rows : rows.slice().reverse()).map(function (n) { return '<tr class="' + (n === st.q ? 'cur' : '') + '"><td>' + n + '</td>' + [3, 2, 1, 0].map(function (i) { return '<td>' + bit(n, i) + '</td>'; }).join('') + '</tr>'; }).join('') +
        (st.N < 16 ? '<tr class="gl"><td>' + decodeBits() + '</td>' + [3, 2, 1, 0].map(function (i) { return '<td>' + bit(decodeBits(), i) + '</td>'; }).join('') + '</tr>' : '') + '</tbody></table>' +
        (st.N < 16 ? '<p>The last row only exists for a few nanoseconds: the NAND sees it and ' + (st.mode === 'up' ? 'clears the counter to 0000.' : 'loads ' + bin(st.N - 1) + '.') + '</p>' : '<p>MOD-16 needs no decoding: it rolls over on its own.</p>');
      $('[data-log]').innerHTML = st.log.length ? st.log.map(function (l) { return '<li>' + l + '</li>'; }).join('') : '<li>Press CLK (or Space) to send one falling edge into Q<sub>A</sub>\'s clock.</li>';
      $('[data-wire]').innerHTML = wiring(); $('[data-pins]').innerHTML = pins();
    }

    function schematic() {
      var W = 760, H = 300, out = [], q = st.q, X = function (i) { return 52 + i * 150; }, FW = 96, FY = 62, FH = 108;
      var hi = function (v) { return v ? 'w hi' : 'w'; };
      var dec = decodeBits(), useNand = st.N < 16, decIn = [0, 1, 2, 3].filter(function (i) { return bit(dec, i); });
      var nandOut = useNand ? (q === dec ? 0 : 1) : 1;
      out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" class="cl-svg" role="img" aria-label="Ripple counter schematic">');
      /* clock source */
      out.push('<text x="6" y="' + (FY + 52) + '" class="lb">CLK</text><path class="w" d="M30 ' + (FY + 55) + 'H' + X(0) + '"/>');
      for (var i = 0; i < 4; i++) {
        var x = X(i), qv = bit(q, i), qy = FY + 30, nqy = FY + 80, chip = i < 2 ? 'U1' : 'U2', half = i % 2 ? 'B' : 'A';
        out.push('<rect x="' + x + '" y="' + FY + '" width="' + FW + '" height="' + FH + '" rx="6" class="ff' + (qv ? ' on' : '') + '"/>');
        out.push('<text x="' + (x + FW / 2) + '" y="' + (FY + 58) + '" class="ffn">FF ' + NAMES[i] + '</text><text x="' + (x + FW / 2) + '" y="' + (FY + 72) + '" class="ffc">' + chip + half + ' 74LS112</text>');
        out.push('<text x="' + (x + 6) + '" y="' + (FY + 25) + '" class="pn">J</text><text x="' + (x + 6) + '" y="' + (FY + 95) + '" class="pn">K</text>');
        out.push('<path d="M' + x + ' ' + (FY + 49) + 'l8 6-8 6" class="tri"/><circle cx="' + (x - 3) + '" cy="' + (FY + 55) + '" r="3" class="bub"/>');
        out.push('<text x="' + (x + FW - 6) + '" y="' + (qy + 4) + '" class="pn r">Q</text><text x="' + (x + FW - 6) + '" y="' + (nqy + 4) + '" class="pn r ovl">Q</text>');
        out.push('<text x="' + (x + FW / 2) + '" y="' + (FY + 14) + '" class="pn m ovl">PRE</text><text x="' + (x + FW / 2) + '" y="' + (FY + FH - 6) + '" class="pn m ovl">CLR</text>');
        /* J,K tied high */
        out.push('<path class="w hi" d="M' + (x - 14) + ' ' + (FY + 22) + 'H' + x + 'M' + (x - 14) + ' ' + (FY + 90) + 'H' + x + '"/><text x="' + (x - 22) + '" y="' + (FY + 25) + '" class="h">1</text><text x="' + (x - 22) + '" y="' + (FY + 93) + '" class="h">1</text>');
        /* outputs */
        out.push('<path class="' + hi(qv) + '" d="M' + (x + FW) + ' ' + qy + 'H' + (x + FW + 14) + '"/><path class="' + hi(!qv) + '" d="M' + (x + FW) + ' ' + nqy + 'H' + (x + FW + 8) + '"/>');
        out.push('<circle cx="' + (x + FW + 14) + '" cy="' + (qy - 14) + '" r="6" class="led' + (qv ? ' on' : '') + '"/><text x="' + (x + FW + 24) + '" y="' + (qy - 11) + '" class="lb">Q' + NAMES[i] + '</text><path class="' + hi(qv) + '" d="M' + (x + FW + 14) + ' ' + qy + 'V' + (qy - 8) + '"/>');
        /* ripple to the next stage's clock */
        if (i < 3) {
          var fromY = st.mode === 'up' ? qy : nqy, sig = st.mode === 'up' ? qv : !qv, nx = X(i + 1);
          out.push('<path class="' + hi(sig) + '" d="M' + (x + FW) + ' ' + fromY + 'H' + (x + FW + 26) + 'V' + (FY + 55) + 'H' + nx + '"/>');
        }
        /* decode taps */
        if (useNand && (st.mode === 'up' ? bit(dec, i) : 1)) {
          var tx = x + FW + 8, slot = decIn.indexOf(i);
          out.push('<path class="' + hi(qv) + '" d="M' + (x + FW + 14) + ' ' + qy + 'H' + (x + FW + 34 + 0) + 'V' + (FY + FH + 40 + slot * 10) + 'H682"/>');
          out.push('<circle cx="' + (x + FW + 14) + '" cy="' + qy + '" r="2.5" class="dot"/>');
        }
        /* preset / clear lines */
        var cy = FY + FH, py = FY;
        var clrDriven = useNand && (st.mode === 'up' || !bit(loadVal(), i)), preDriven = useNand && st.mode === 'down' && bit(loadVal(), i);
        out.push('<path class="' + (clrDriven ? hi(nandOut) : 'w hi') + '" d="M' + (x + FW / 2) + ' ' + cy + 'V' + (cy + 18) + '"/>' + (clrDriven ? '' : '<text x="' + (x + FW / 2 + 4) + '" y="' + (cy + 16) + '" class="h">1</text>'));
        out.push('<path class="' + (preDriven ? hi(nandOut) : 'w hi') + '" d="M' + (x + FW / 2) + ' ' + py + 'V' + (py - 18) + '"/>' + (preDriven ? '' : '<text x="' + (x + FW / 2 + 4) + '" y="' + (py - 8) + '" class="h">1</text>'));
      }
      if (useNand) {
        var gy = FY + FH + 34, gx = 682;
        out.push('<path d="M' + gx + ' ' + gy + 'h20a22 22 0 0 1 0 44h-20z" class="gate' + (nandOut ? '' : ' fire') + '"/><circle cx="' + (gx + 46) + '" cy="' + (gy + 22) + '" r="4" class="bub"/>');
        out.push('<text x="' + (gx + 18) + '" y="' + (gy + 60) + '" class="ffc">U3A 74LS20</text>');
        decIn.forEach(function (bi, s) { out.push('<text x="' + (gx - 4) + '" y="' + (gy + 9 + s * 10) + '" class="pn r sm">Q' + NAMES[bi] + '</text>'); });
        if (decIn.length < 4) out.push('<text x="' + (gx + 18) + '" y="' + (gy + 72) + '" class="h" text-anchor="middle">spare inputs → 1</text>');
        var oy = gy + 22, ox = gx + 50;
        var clrX = [0, 1, 2, 3].filter(function (i) { return st.mode === 'up' || !bit(loadVal(), i); }).map(function (i) { return X(i) + FW / 2; });
        var preX = st.mode === 'down' ? [0, 1, 2, 3].filter(function (i) { return bit(loadVal(), i); }).map(function (i) { return X(i) + FW / 2; }) : [];
        if (clrX.length) out.push('<path class="' + hi(nandOut) + '" d="M' + ox + ' ' + oy + 'H' + (ox + 14) + 'V' + (FY + FH + 18) + 'H' + Math.min.apply(null, clrX) + '"/>');
        if (preX.length) out.push('<path class="' + hi(nandOut) + '" d="M' + (ox + 14) + ' ' + oy + 'V' + (FY - 18) + 'H' + Math.min.apply(null, preX) + '"/>');
        out.push('<text x="' + (ox + 10) + '" y="' + (FY + FH + 13) + '" class="lb ovl" text-anchor="end">CLR</text>' + (preX.length ? '<text x="' + (ox + 10) + '" y="' + (FY - 22) + '" class="lb ovl" text-anchor="end">PRE</text>' : ''));
      }
      out.push('</svg>');
      return out.join('');
    }

    function timing() {
      var H = st.hist.slice(-32), sw = 18, rowH = 26, names = ['CLK', 'QA', 'QB', 'QC', 'QD'], W = 60 + Math.max(32, H.length) * sw;
      var s = '<svg viewBox="0 0 ' + W + ' ' + (names.length * rowH + 8) + '" class="cl-svg tim" preserveAspectRatio="xMinYMin meet" aria-hidden="true">';
      names.forEach(function (n, r) {
        var y0 = 8 + r * rowH, hiY = y0 + 4, loY = y0 + 18, d = '', prev = null;
        s += '<text x="4" y="' + (y0 + 15) + '" class="lb">' + n + '</text>';
        H.forEach(function (h, k) { var v = r === 0 ? h.clk : bit(h.q, r - 1), y = v ? hiY : loY, x = 44 + k * sw; d += (prev == null ? 'M' + x + ' ' + y : (prev !== y ? 'V' + y : '')) + 'H' + (x + sw); prev = y; });
        if (d) s += '<path d="' + d + '" class="wave' + (r === 0 ? ' clk' : '') + '"/>';
      });
      if (!H.length) s += '<text x="44" y="70" class="lb">Clock it to draw the waveforms.</text>';
      return s + '</svg>';
    }

    function wiring() {
      var up = st.mode === 'up', dec = decodeBits(), L = loadVal(), N = st.N;
      var Q = { A: 'U1 pin 5', B: 'U1 pin 9', C: 'U2 pin 5', D: 'U2 pin 9' }, NQ = { A: 'U1 pin 6', B: 'U1 pin 7', C: 'U2 pin 6', D: 'U2 pin 7' };
      var CLK = { A: 'U1 pin 1', B: 'U1 pin 13', C: 'U2 pin 1', D: 'U2 pin 13' }, CLR = { A: 'U1 pin 15', B: 'U1 pin 14', C: 'U2 pin 15', D: 'U2 pin 14' }, PRE = { A: 'U1 pin 4', B: 'U1 pin 10', C: 'U2 pin 4', D: 'U2 pin 10' };
      var rows = [
        ['Power', 'U1, U2 pin 16 → +5 V, pin 8 → GND · U3 pin 14 → +5 V, pin 7 → GND'],
        ['J = K = 1', 'U1 & U2 pins 2, 3, 11, 12 → +5 V (every stage toggles)'],
        ['Clock in', 'pulse source → ' + CLK.A + ' (1CLK)'],
      ];
      ['A', 'B', 'C'].forEach(function (n, i) { var nx = NAMES[i + 1]; rows.push(['Ripple ' + n + '→' + nx, (up ? 'Q' + n + ' ' + Q[n] : ov('Q') + n + ' ' + NQ[n]) + ' → ' + CLK[nx]]); });
      rows.push(['LEDs', 'each Q (' + NAMES.map(function (n) { return Q[n].replace(' pin ', '-'); }).join(', ') + ') → 330 Ω → LED → GND']);
      if (N < 16) {
        var ins = [0, 1, 2, 3].filter(function (i) { return bit(dec, i); }).map(function (i) { return 'Q' + NAMES[i]; });
        rows.push(['Decode ' + bin(dec), 'U3A inputs (pins 1, 2, 4, 5) ← ' + ins.join(', ') + (ins.length < 4 ? '; spare inputs → +5 V' : '')]);
        var clr = [], pre = [];
        NAMES.forEach(function (n, i) { if (up || !bit(L, i)) clr.push(CLR[n]); else pre.push(PRE[n]); });
        rows.push(['Reset line', 'U3A out (pin 6) → ' + ov('CLR') + ' ' + clr.join(', ') + (pre.length ? ' and ' + ov('PRE') + ' ' + pre.join(', ') : '')]);
        var spare = []; NAMES.forEach(function (n, i) { if (up || !bit(L, i)) spare.push(PRE[n]); else spare.push(CLR[n]); });
        rows.push(['Tie high', 'unused ' + ov('PRE') + '/' + ov('CLR') + ': ' + spare.join(', ') + ' → +5 V']);
      } else rows.push(['No decoder', 'all ' + ov('CLR') + ' and ' + ov('PRE') + ' pins → +5 V; it counts 0–15 and rolls over']);
      return '<table class="cl-wt"><tbody>' + rows.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>';
    }

    function pins() {
      var a = ['1CLK', '1K', '1J', ov('1PRE'), '1Q', ov('1Q'), ov('2Q'), 'GND'], b = ['V<sub>CC</sub>', ov('1CLR'), ov('2CLR'), '2CLK', '2K', '2J', ov('2PRE'), '2Q'];
      var c = ['1A', '1B', 'NC', '1C', '1D', '1Y', 'GND'], d = ['V<sub>CC</sub>', '2D', '2C', 'NC', '2B', '2A', '2Y'];
      function chip(name, L, R, n) { return '<div class="cl-chip"><b>' + name + '</b><div class="cl-dip">' + L.map(function (p, i) { return '<span class="l"><i>' + (i + 1) + '</i>' + p + '</span><span class="r">' + R[i] + '<i>' + (n - i) + '</i></span>'; }).join('') + '</div></div>'; }
      return '<div class="cl-chips">' + chip('74LS112 · dual JK, falling edge', a, b, 16) + chip('74LS20 · dual 4-input NAND', c, d, 14) + '</div>';
    }

    $('[data-pulse]').addEventListener('click', pulse);
    $('[data-run]').addEventListener('click', function () { setRun(!st.run); });
    $('[data-hz]').addEventListener('input', function () { st.hz = +this.value; $('[data-hzo]').textContent = st.hz + ' Hz'; if (st.run) setRun(true); });
    $('[data-clr]').addEventListener('click', function () { st.q = loadVal(); st.hist = []; st.pulses = 0; st.log = ['Reset: counter loaded with ' + bin(st.q)]; draw(); });
    $('[data-mode]').addEventListener('change', function () { st.mode = this.value; st.q = loadVal(); st.hist = []; st.log = []; st.pulses = 0; draw(); });
    $('[data-n]').addEventListener('change', function () { st.N = +this.value; st.q = loadVal(); st.hist = []; st.log = []; st.pulses = 0; draw(); });
    $('[data-slow]').addEventListener('change', function () { st.slow = this.checked; });
    host.addEventListener('keydown', function (e) { if (e.code === 'Space' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); pulse(); } });
    host.tabIndex = -1;
    draw();
    return { pulse: pulse, state: function () { return st.q; }, set: function (o) { if (o.mode) { st.mode = o.mode; $('[data-mode]').value = o.mode; } if (o.N) { st.N = o.N; $('[data-n]').value = o.N; } st.q = loadVal(); draw(); } };
  };
})();
