/* 1337© Lounge — Flight Deck Slots. 3 reels × 3 rows, 5 paylines.
   Each reel stops at a uniformly random position on its strip, drawn from
   the committed seed. The return is calculated by checking every possible
   stop combination (25 × 25 × 25 = 15,625), so the figure on screen is
   exact, not a claim.                                                       */
(function () {
  'use strict';
  var KC = window.KC;
  var STRIPS = [
    'LEMON,BELL,PLANE,CHERRY,BAR,LEMON,STAR,7,LEMON,BELL,PLANE,CHERRY,LEMON,BAR,BELL,PLANE,LEMON,CHERRY,STAR,LEMON,BAR,BELL,PLANE,CHERRY,LEMON',
    'LEMON,PLANE,BELL,BAR,CHERRY,LEMON,STAR,PLANE,LEMON,BELL,7,BAR,LEMON,PLANE,CHERRY,BELL,LEMON,PLANE,STAR,LEMON,BAR,CHERRY,BELL,PLANE,LEMON',
    'LEMON,BELL,PLANE,BAR,CHERRY,STAR,LEMON,BELL,PLANE,7,LEMON,BAR,BELL,PLANE,CHERRY,LEMON,BELL,PLANE,LEMON,STAR,BAR,CHERRY,BELL,PLANE,LEMON'
  ].map(function (s) { return s.split(','); });
  var PAY = { '7': 500, STAR: 100, BAR: 40, CHERRY: 30, BELL: 18, PLANE: 15, LEMON: 7, CH2: 5, CH1: 2, ANYBAR: 5 };
  var LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];
  var GLYPH = {
    '7': '<svg viewBox="0 0 60 60"><path d="M14 12h32l-15 38" fill="none" stroke="#e23b2e" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 12h32l-15 38" fill="none" stroke="#ffd36b" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    STAR: '<svg viewBox="0 0 60 60"><path d="m30 6 7 15 16 2-12 11 3 16-14-8-14 8 3-16L7 23l16-2z" fill="#f5c542" stroke="#a87b00" stroke-width="2" stroke-linejoin="round"/></svg>',
    BAR: '<svg viewBox="0 0 60 60"><rect x="6" y="20" width="48" height="20" rx="4" fill="#1d1d1d" stroke="#e6b422" stroke-width="2.5"/><text x="30" y="35.5" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="13" fill="#e6b422">BAR</text></svg>',
    CHERRY: '<svg viewBox="0 0 60 60"><path d="M30 10c-4 10-10 16-14 22M30 10c2 10 6 16 12 22" fill="none" stroke="#2e7d32" stroke-width="3.5" stroke-linecap="round"/><path d="M30 10c6-4 12-3 16 0-6 3-11 3-16 0z" fill="#43a047"/><circle cx="17" cy="40" r="10" fill="#d32f2f"/><circle cx="42" cy="40" r="10" fill="#c62828"/><circle cx="14" cy="36" r="3" fill="#fff" opacity=".5"/><circle cx="39" cy="36" r="3" fill="#fff" opacity=".5"/></svg>',
    BELL: '<svg viewBox="0 0 60 60"><path d="M30 8c-10 0-15 8-15 18 0 9-5 13-7 16h44c-2-3-7-7-7-16 0-10-5-18-15-18z" fill="#f2c14e" stroke="#a87b00" stroke-width="2"/><circle cx="30" cy="47" r="5" fill="#a87b00"/></svg>',
    PLANE: '<svg viewBox="0 0 60 60"><path d="M30 6c3 0 4 4 4 9v9l20 10v6l-20-5v11l6 5v4l-10-3-10 3v-4l6-5V35L6 40v-6l20-10v-9c0-5 1-9 4-9z" fill="#5aa9e6" stroke="#1d5c8f" stroke-width="2" stroke-linejoin="round"/></svg>',
    LEMON: '<svg viewBox="0 0 60 60"><ellipse cx="30" cy="31" rx="20" ry="15" fill="#f9e04b" stroke="#c9a400" stroke-width="2"/><path d="M10 31c-3-2-3-5 0-6M50 31c3-2 3-5 0-6" stroke="#c9a400" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
  };
  function linePay(s) {
    if (s[0] === s[1] && s[1] === s[2]) return PAY[s[0]];
    if (s[0] === 'CHERRY' && s[1] === 'CHERRY') return PAY.CH2;
    if (s[0] === 'CHERRY') return PAY.CH1;
    if (s.every(function (x) { return x === '7' || x === 'BAR' || x === 'STAR'; })) return PAY.ANYBAR;
    return 0;
  }
  function windowAt(stops) { return [0, 1, 2].map(function (i) { var L = STRIPS[i].length; return [0, 1, 2].map(function (r) { return STRIPS[i][(stops[i] + r - 1 + L) % L]; }); }); }
  function evaluate(stops) { var cols = windowAt(stops), wins = []; LINES.forEach(function (l, li) { var s = l.map(function (r, i) { return cols[i][r]; }), p = linePay(s); if (p) wins.push({ line: li, pay: p, syms: s }); }); return wins; }
  function rtp() { var L = STRIPS.map(function (s) { return s.length; }), ret = 0, hit = 0, n = 0; for (var a = 0; a < L[0]; a++) for (var b = 0; b < L[1]; b++) for (var c = 0; c < L[2]; c++) { var w = evaluate([a, b, c]).reduce(function (x, y) { return x + y.pay; }, 0); ret += w; if (w) hit++; n++; } return { rtp: ret / (n * LINES.length), hit: hit / n }; }
  var R = rtp();
  KC.stats.theory.slots = KC.stats.pct(R.rtp);
  KC.fair.verifiers.slots = function (rng) { var st = STRIPS.map(function (s) { return rng.int(s.length); }); return 'stops ' + st.join(', ') + ' · middle row ' + windowAt(st).map(function (c) { return c[1]; }).join(' '); };

  KC.register('slots', { title: 'Flight Deck Slots', mount: function (host) {
    var lineBet = 5, busy = false, alive = true, auto = 0, stops = [0, 8, 16];
    var BETS = [1, 5, 25, 100, 500];
    host.innerHTML = '<div class="slo"><div class="slo-cab"><div class="slo-top"><b>FLIGHT DECK</b><span>5 lines · return ' + KC.stats.pct(R.rtp) + '</span></div>' +
      '<div class="slo-win" data-win><span>Win</span><b data-wv>—</b></div><div class="slo-reels" data-reels>' + [0, 1, 2].map(function (i) { return '<div class="slo-reel" data-reel="' + i + '"><div class="slo-strip"></div></div>'; }).join('') + '<svg class="slo-lines" viewBox="0 0 300 300" preserveAspectRatio="none" data-lines></svg></div>' +
      '<div class="slo-ctl"><div class="slo-bet"><small>Bet per line</small><div class="kc-seg" data-lb>' + BETS.map(function (b) { return '<button type="button" data-lbv="' + b + '">' + b + '</button>'; }).join('') + '</div><span>Total <b data-tot></b></span></div><button type="button" class="slo-spin" data-spin aria-label="Spin">SPIN</button><div class="slo-auto"><small>Auto</small><div class="kc-seg">' + [10, 25, 50].map(function (n) { return '<button type="button" data-auto="' + n + '">' + n + '</button>'; }).join('') + '</div></div></div></div>' +
      '<div class="slo-pay"><h4>Paytable <small>(× line bet)</small></h4><table class="kc-pay">' + [['7', 500], ['STAR', 100], ['BAR', 40], ['CHERRY', 30], ['BELL', 18], ['PLANE', 15], ['LEMON', 7]].map(function (r) { return '<tr><td>' + [0, 1, 2].map(function () { return '<i class="slo-mini">' + GLYPH[r[0]] + '</i>'; }).join('') + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '<tr><td>Any mix of 7 · ★ · BAR</td><td>5</td></tr><tr><td><i class="slo-mini">' + GLYPH.CHERRY + '</i><i class="slo-mini">' + GLYPH.CHERRY + '</i> from the left</td><td>5</td></tr><tr><td><i class="slo-mini">' + GLYPH.CHERRY + '</i> on reel 1</td><td>2</td></tr></table>' +
      '<p class="kc-fine">A line pays on ' + KC.stats.pct(R.hit) + ' of spins. Lines: middle, top, bottom and the two diagonals. Return ' + KC.stats.pct(R.rtp) + ', checked over all ' + (25 * 25 * 25).toLocaleString() + ' stop combinations. Each reel stop comes from the committed seed.</p><div data-stats></div></div></div>';
    var $ = function (s) { return host.querySelector(s); };
    function fill(i, center, extra) {
      var S = STRIPS[i], L = S.length, strip = host.querySelector('[data-reel="' + i + '"] .slo-strip'), h = '';
      for (var k = -1 - extra; k <= 1; k++) h += '<div class="slo-sym">' + GLYPH[S[(center + k + L * 10) % L]] + '</div>';
      strip.innerHTML = h; return strip;
    }
    function setBet(v) { lineBet = v; host.querySelectorAll('[data-lbv]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.lbv === v); }); $('[data-tot]').textContent = KC.wallet.fmt(v * LINES.length); }
    function lines(wins) {
      var y = [50, 150, 250], cols = [50, 150, 250];
      $('[data-lines]').innerHTML = wins.map(function (w) { var l = LINES[w.line]; return '<polyline points="' + l.map(function (r, i) { return cols[i] + ',' + y[r]; }).join(' ') + '"/>'; }).join('');
      host.querySelectorAll('.slo-reel').forEach(function (reel, i) { var syms = reel.querySelectorAll('.slo-sym'), n = syms.length; [0, 1, 2].forEach(function (r) { var on = wins.some(function (w) { return LINES[w.line][i] === r; }); syms[n - 3 + r].classList.toggle('hit', on); }); });
    }
    function spin() {
      if (busy) return; var cost = lineBet * LINES.length;
      if (!KC.wallet.take(cost, 'slots')) { auto = 0; return KC.toast('Not enough chips'); }
      busy = true; lines([]); $('[data-wv]').textContent = '—'; host.querySelector('.slo-cab').classList.remove('won', 'jackpot');
      KC.fair.round('slots', 2).then(function (rng) {
        var next = STRIPS.map(function (s) { return rng.int(s.length); });
        var done = 0;
        next.forEach(function (stop, i) {
          var extra = 14 + i * 6, strip = fill(i, stop, extra), h = strip.firstElementChild.getBoundingClientRect().height || 90;
          if (KC.still) { strip.style.transform = 'translateY(' + (-extra * h) + 'px)'; return land(); }
          strip.style.transform = 'translateY(0)'; strip.offsetWidth;
          strip.style.transition = 'transform ' + (1 + i * .35) + 's cubic-bezier(.25,.1,.2,1.08)'; strip.style.transform = 'translateY(' + (-extra * h) + 'px)';
          setTimeout(function () { KC.sfx('tick'); land(); }, (1 + i * .35) * 1000);
        });
        function land() {
          if (++done < 3 || !alive) return;
          stops = next; next.forEach(function (s, i) { var st = fill(i, s, 0); st.style.transition = 'none'; st.style.transform = 'translateY(0)'; });
          var wins = evaluate(stops), mult = wins.reduce(function (a, w) { return a + w.pay; }, 0), ret = mult * lineBet;
          if (ret) KC.wallet.give(ret, 'slots', null, mult + '× line', cost);
          KC.stats.record('slots', cost, ret, mult ? mult + 'x' : '0');
          lines(wins); $('[data-wv]').textContent = ret ? KC.wallet.fmt(ret) : '—';
          if (ret) { var big = mult >= 40; host.querySelector('.slo-cab').classList.add(big ? 'jackpot' : 'won'); KC.sfx(big ? 'big' : 'win'); if (mult >= 15) KC.fx.burst(host.querySelector('.slo-cab'), big); }
          $('[data-stats]').innerHTML = KC.stats.panel('slots');
          busy = false;
          if (auto > 0) { auto--; host.querySelectorAll('[data-auto]').forEach(function (b) { b.textContent = auto && b.getAttribute('aria-pressed') === 'true' ? auto : b.dataset.auto; }); if (auto) setTimeout(spin, KC.still ? 100 : 700); else host.querySelectorAll('[data-auto]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = b.dataset.auto; }); }
        }
      });
    }
    host.querySelectorAll('[data-lbv]').forEach(function (b) { b.addEventListener('click', function () { if (!busy) setBet(+b.dataset.lbv); }); });
    host.querySelectorAll('[data-auto]').forEach(function (b) { b.addEventListener('click', function () { if (auto) { auto = 0; host.querySelectorAll('[data-auto]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); x.textContent = x.dataset.auto; }); return; } auto = +b.dataset.auto; b.setAttribute('aria-pressed', 'true'); spin(); }); });
    $('[data-spin]').addEventListener('click', spin);
    function key(e) { if (e.key === ' ' && host.isConnected && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); spin(); } }
    document.addEventListener('keydown', key);
    [0, 1, 2].forEach(function (i) { fill(i, stops[i], 0); });
    setBet(5); $('[data-stats]').innerHTML = KC.stats.panel('slots');
    return { unmount: function () { alive = false; auto = 0; document.removeEventListener('keydown', key); } };
  } });
})();
