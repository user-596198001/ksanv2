/* 1337© Lounge — Roulette, single-zero (European) or double-zero (American).
   Every inside and outside bet: straight 35, split 17, street 11, corner 8,
   six line 5, top line (0-00-1-2-3, American) 6, dozens/columns 2, even
   money 1. The winning pocket is one fair draw from the committed seed.   */
(function () {
  'use strict';
  var KC = window.KC;
  var EU = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  var US = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];   /* 37 stands for 00 */
  var RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  var MAX = 25000;
  function color(n) { return n === 0 || n === 37 ? 'g' : RED.indexOf(n) > -1 ? 'r' : 'k'; }
  function label(n) { return n === 37 ? '00' : String(n); }
  /* bet key → { nums, pay } */
  function bet(k) {
    var p = k.split(':'), a = p[1] ? p[1].split('-').map(Number) : [];
    var T = { n: 35, sp: 17, st: 11, co: 8, sl: 5, tl: 6 };
    if (T[p[0]] != null) return { nums: a, pay: T[p[0]] };
    var all = []; for (var i = 1; i <= 36; i++) all.push(i);
    var O = { red: RED, black: all.filter(function (n) { return RED.indexOf(n) < 0; }), odd: all.filter(function (n) { return n % 2; }), even: all.filter(function (n) { return !(n % 2); }), low: all.slice(0, 18), high: all.slice(18), d1: all.slice(0, 12), d2: all.slice(12, 24), d3: all.slice(24), c1: all.filter(function (n) { return n % 3 === 1; }), c2: all.filter(function (n) { return n % 3 === 2; }), c3: all.filter(function (n) { return n % 3 === 0; }) };
    return { nums: O[p[0]], pay: /^[dc]\d$/.test(p[0]) ? 2 : 1 };
  }
  KC.fair.verifiers['roulette-eu'] = function (rng) { return 'winning number ' + label(rng.int(37)); };
  KC.fair.verifiers['roulette-us'] = function (rng) { var n = rng.int(38); return 'winning number ' + label(n === 0 ? 0 : n === 37 ? 37 : n); };

  KC.register('roulette', { title: 'Roulette', mount: function (host) {
    var us = false; try { us = localStorage.getItem('ksan.casino.rou') === 'us'; } catch (e) {}
    var book = KC.bet.Book('roulette', MAX), busy = false, alive = true, hist = [], angle = 0;
    host.innerHTML = '<div class="rou kc-felt"><div class="rou-top"><div class="rou-wheel" data-wheel><svg viewBox="-110 -110 220 220" data-svg></svg><div class="rou-ball" data-ball></div><div class="rou-win" data-win></div></div>' +
      '<div class="rou-side"><div class="kc-seg" role="group" aria-label="Wheel"><button type="button" data-w="eu">European · 0</button><button type="button" data-w="us">American · 0 / 00</button></div><div class="rou-hist" data-hist></div><div class="rou-hot" data-hot></div></div></div>' +
      '<div class="rou-board" data-board></div><div class="kc-msg" data-msg></div>' +
      '<div class="kc-bar"><div data-rack></div><div class="kc-acts"><button type="button" class="kc-btn" data-a="clear">Clear</button><button type="button" class="kc-btn" data-a="undo">Undo</button><button type="button" class="kc-btn" data-a="double">Double</button><button type="button" class="kc-btn" data-a="rebet">Rebet</button><button type="button" class="kc-btn gold big" data-a="spin">Spin</button></div></div>' +
      '<details class="kc-info"><summary>Payouts, odds &amp; stats</summary><div class="kc-infogrid"><div><table class="kc-pay"><tr><td>Straight (1 number)</td><td>35 to 1</td></tr><tr><td>Split (2)</td><td>17 to 1</td></tr><tr><td>Street (3)</td><td>11 to 1</td></tr><tr><td>Corner (4)</td><td>8 to 1</td></tr><tr><td>Top line 0-00-1-2-3 (American)</td><td>6 to 1</td></tr><tr><td>Six line (6)</td><td>5 to 1</td></tr><tr><td>Dozen / column</td><td>2 to 1</td></tr><tr><td>Red, black, odd, even, 1–18, 19–36</td><td>1 to 1</td></tr></table></div><div><p class="kc-fine">Every bet on a single-zero wheel returns 97.30% (house edge 2.70%). On the double-zero wheel every bet returns 94.74%, except the top line, 92.11%. Zero loses all outside bets; there is no partage.</p><p class="kc-fine">Click a number for a straight bet, the line between two numbers for a split, the bottom edge of a column for a street, a corner where four numbers meet, and the bottom corner between two columns for a six line. Right-click removes.</p></div><div data-stats></div></div></details></div>';
    var $ = function (s) { return host.querySelector(s); };
    KC.bet.rack($('[data-rack]'), { min: 5 });

    function wheel() {
      var W = us ? US : EU, n = W.length, s = '';
      for (var i = 0; i < n; i++) {
        var a0 = (i - .5) / n * 2 * Math.PI - Math.PI / 2, a1 = (i + .5) / n * 2 * Math.PI - Math.PI / 2, R = 100, r = 70, c = color(W[i]);
        s += '<path class="pk ' + c + '" d="M' + (R * Math.cos(a0)).toFixed(2) + ' ' + (R * Math.sin(a0)).toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 ' + (R * Math.cos(a1)).toFixed(2) + ' ' + (R * Math.sin(a1)).toFixed(2) + ' L' + (r * Math.cos(a1)).toFixed(2) + ' ' + (r * Math.sin(a1)).toFixed(2) + ' A' + r + ' ' + r + ' 0 0 0 ' + (r * Math.cos(a0)).toFixed(2) + ' ' + (r * Math.sin(a0)).toFixed(2) + 'Z"/>';
        var am = i / n * 2 * Math.PI - Math.PI / 2; s += '<text x="' + (88 * Math.cos(am)).toFixed(2) + '" y="' + (88 * Math.sin(am)).toFixed(2) + '" transform="rotate(' + (i / n * 360) + ' ' + (88 * Math.cos(am)).toFixed(2) + ' ' + (88 * Math.sin(am)).toFixed(2) + ')">' + label(W[i]) + '</text>';
      }
      s = '<g data-rot style="transform:rotate(' + angle + 'deg)"><circle r="104" class="rim"/>' + s + '<circle r="70" class="cone"/><circle r="40" class="hub"/>' + [0, 1, 2, 3].map(function (k) { return '<path class="spk" d="M0 0 L' + (38 * Math.cos(k * Math.PI / 2)).toFixed(1) + ' ' + (38 * Math.sin(k * Math.PI / 2)).toFixed(1) + '"/>'; }).join('') + '<circle r="8" class="cap"/></g>';
      $('[data-svg]').innerHTML = s;
      host.querySelectorAll('[data-w]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.w === 'us') === us); });
    }
    function board() {
      /* 12 columns × 3 rows; row 0 = top (3,6,…,36) */
      var h = '<div class="rb-zero' + (us ? ' two' : '') + '">' + (us ? '<button type="button" data-k="n:0" class="g">0</button><button type="button" data-k="n:37" class="g">00</button>' : '<button type="button" data-k="n:0" class="g">0</button>') + '</div><div class="rb-grid">';
      for (var row = 0; row < 3; row++) for (var col = 0; col < 12; col++) { var n = col * 3 + (3 - row); h += '<button type="button" class="rb-n ' + color(n) + '" style="grid-row:' + (row + 1) + ';grid-column:' + (col + 1) + '" data-k="n:' + n + '"><span>' + n + '</span></button>'; }
      /* hit zones for splits, corners, streets, six lines */
      var z = '';
      for (row = 0; row < 3; row++) for (col = 0; col < 12; col++) {
        var m = col * 3 + (3 - row), x = (col + 1) / 12 * 100, y = (row + 1) / 3 * 100;
        if (col < 11) z += '<i class="rz v" style="left:' + x + '%;top:' + (row / 3 * 100) + '%" data-k="sp:' + m + '-' + (m + 3) + '"></i>';
        if (row < 2) z += '<i class="rz h" style="left:' + (col / 12 * 100) + '%;top:' + y + '%" data-k="sp:' + (m - 1) + '-' + m + '"></i>';
        if (row < 2 && col < 11) z += '<i class="rz c" style="left:' + x + '%;top:' + y + '%" data-k="co:' + [m - 1, m, m + 2, m + 3].sort(function (a, b) { return a - b; }).join('-') + '"></i>';
      }
      for (col = 0; col < 12; col++) { var b0 = col * 3 + 1; z += '<i class="rz st" style="left:' + (col / 12 * 100) + '%" data-k="st:' + b0 + '-' + (b0 + 1) + '-' + (b0 + 2) + '"></i>'; if (col < 11) z += '<i class="rz sl" style="left:' + ((col + 1) / 12 * 100) + '%" data-k="sl:' + [0, 1, 2, 3, 4, 5].map(function (d) { return b0 + d; }).join('-') + '"></i>'; }
      h += z + '</div><div class="rb-cols"><button type="button" data-k="c3">2 to 1</button><button type="button" data-k="c2">2 to 1</button><button type="button" data-k="c1">2 to 1</button></div>' +
        '<div class="rb-doz"><button type="button" data-k="d1">1st 12</button><button type="button" data-k="d2">2nd 12</button><button type="button" data-k="d3">3rd 12</button></div>' +
        '<div class="rb-even"><button type="button" data-k="low">1–18</button><button type="button" data-k="even">Even</button><button type="button" data-k="red" class="r"><i></i></button><button type="button" data-k="black" class="k"><i></i></button><button type="button" data-k="odd">Odd</button><button type="button" data-k="high">19–36</button></div>' +
        (us ? '<button type="button" class="rb-top" data-k="tl:0-37-1-2-3" title="Top line 0, 00, 1, 2, 3 · 6 to 1">Top line</button>' : '');
      $('[data-board]').innerHTML = h;
      $('[data-board]').classList.toggle('us', us);
      host.querySelectorAll('[data-board] [data-k]').forEach(function (el) {
        el.addEventListener('click', function (e) { e.stopPropagation(); if (busy) return; if (book.add(el.dataset.k)) chips(); });
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); if (!busy) { delete book.bets[el.dataset.k]; chips(); } });
        el.addEventListener('mouseenter', function () { var b = bet(el.dataset.k); host.querySelectorAll('.rb-n').forEach(function (n) { n.classList.toggle('lit', b.nums.indexOf(+n.dataset.k.slice(2)) > -1); }); host.querySelectorAll('.rb-zero [data-k]').forEach(function (n) { n.classList.toggle('lit', b.nums.indexOf(+n.dataset.k.slice(2)) > -1); }); });
        el.addEventListener('mouseleave', function () { host.querySelectorAll('.lit').forEach(function (n) { n.classList.remove('lit'); }); });
      });
      chips();
    }
    function chips() {
      host.querySelectorAll('[data-board] [data-k]').forEach(function (el) { var v = book.get(el.dataset.k), c = el.querySelector(':scope > .kc-stack'); if (c) c.remove(); if (v) el.insertAdjacentHTML('beforeend', KC.bet.stack(v)); el.classList.toggle('has', !!v); });
      $('[data-msg]').innerHTML = book.total() ? 'On the table: <b>' + KC.wallet.fmt(book.total()) + '</b>' : 'Place your bets.';
    }
    function hot() {
      $('[data-hist]').innerHTML = hist.slice(0, 18).map(function (n, i) { return '<i class="' + color(n) + (i ? '' : ' last') + '">' + label(n) + '</i>'; }).join('') || '<span class="kc-fine">No spins yet</span>';
      var st = KC.stats.get(us ? 'roulette-us' : 'roulette-eu'), out = st.outcomes, N = us ? 38 : 37, total = Object.keys(out).reduce(function (a, k) { return a + out[k]; }, 0);
      if (!total) { $('[data-hot]').innerHTML = ''; return; }
      var arr = []; for (var i = 0; i <= 37; i++) { if (!us && i === 37) continue; arr.push([i, out[label(i)] || 0]); }
      arr.sort(function (a, b) { return b[1] - a[1]; });
      $('[data-hot]').innerHTML = '<small>Hot</small>' + arr.slice(0, 4).map(function (x) { return '<i class="' + color(x[0]) + '">' + label(x[0]) + '<b>' + x[1] + '</b></i>'; }).join('') + '<small>Cold</small>' + arr.slice(-4).map(function (x) { return '<i class="' + color(x[0]) + '">' + label(x[0]) + '<b>' + x[1] + '</b></i>'; }).join('') + '<p class="kc-fine">Over ' + total + ' spin' + (total === 1 ? '' : 's') + '. Each spin is independent: hot numbers are no likelier next time.</p>';
    }
    function spin() {
      var t = book.total(); if (!t) return KC.toast('Place a bet first');
      if (!KC.wallet.take(t, 'roulette')) return KC.toast('Not enough chips');
      book.remember(); busy = true; $('[data-win]').classList.remove('on');
      KC.fair.round(us ? 'roulette-us' : 'roulette-eu', 2).then(function (rng) {
        var W = us ? US : EU, n = rng.int(W.length), num = us ? (n === 0 ? 0 : n === 37 ? 37 : n) : n;
        /* map the result to its pocket on the wheel and spin to it */
        var idx = W.indexOf(num), turns = 5 + Math.floor(Math.random() * 2), target = -(idx / W.length * 360);
        angle = angle - (angle % 360) - turns * 360 + target - 360;
        var rot = host.querySelector('[data-rot]'), ball = $('[data-ball]'); $('[data-wheel]').classList.add('spun');
        KC.sfx('spin');
        var half = $('[data-wheel]').offsetWidth / 2, rOut = -(half * 100 / 110), rIn = -(half * 82 / 110);
        if (!KC.still) { rot.style.transition = 'transform 5.2s cubic-bezier(.12,.6,.12,1)'; ball.style.transition = 'none'; ball.style.transform = 'rotate(0deg) translateY(' + rOut + 'px)'; ball.offsetWidth; ball.style.transition = 'transform 5.2s cubic-bezier(.2,.7,.25,1)'; ball.style.transform = 'rotate(' + (360 * 3) + 'deg) translateY(' + rIn + 'px)'; }
        else ball.style.transform = 'translateY(' + rIn + 'px)';
        rot.style.transform = 'rotate(' + angle + 'deg)';
        var ticks = setInterval(function () { KC.sfx('tick'); }, 180);
        setTimeout(function () {
          clearInterval(ticks); if (!alive) return;
          var ret = 0; Object.keys(book.bets).forEach(function (k) { var b = bet(k); if (b.nums.indexOf(num) > -1) ret += book.bets[k] * (b.pay + 1); });
          if (ret) KC.wallet.give(ret, 'roulette', null, label(num), t);
          KC.stats.record('roulette', t, ret, null); KC.stats.record(us ? 'roulette-us' : 'roulette-eu', 0, 0, label(num));
          hist.unshift(num); hot();
          var w = $('[data-win]'); w.className = 'rou-win on ' + color(num); w.innerHTML = '<b>' + label(num) + '</b><small>' + (num === 0 || num === 37 ? 'green' : color(num) === 'r' ? 'red' : 'black') + (num && num !== 37 ? ' · ' + (num % 2 ? 'odd' : 'even') : '') + '</small>';
          host.querySelectorAll('.rb-n, .rb-zero [data-k]').forEach(function (b) { b.classList.toggle('winner', +b.dataset.k.slice(2) === num); });
          var net = ret - t;
          $('[data-msg]').innerHTML = '<b>' + label(num) + '</b> · ' + (net > 0 ? '<b class="win">You win ' + KC.wallet.fmt(net) + '</b>' : net < 0 ? 'You lose ' + KC.wallet.fmt(-net) : 'Break even');
          if (net > 0) { KC.sfx(net >= 1000 ? 'big' : 'win'); KC.fx.burst(host.querySelector('.rou'), net >= 5000); }
          book.clear(); setTimeout(function () { if (alive) { busy = false; host.querySelectorAll('[data-board] [data-k]').forEach(function (el) { var c = el.querySelector(':scope > .kc-stack'); if (c) c.remove(); el.classList.remove('has'); }); } }, 900);
          $('[data-stats]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('roulette');
        }, KC.still ? 200 : 5300);
      });
    }
    host.querySelectorAll('[data-w]').forEach(function (b) { b.addEventListener('click', function () { if (busy) return; us = b.dataset.w === 'us'; try { localStorage.setItem('ksan.casino.rou', us ? 'us' : 'eu'); } catch (e) {} book.clear(); KC.stats.theory.roulette = us ? '94.74% (top line 92.11%)' : '97.30%'; wheel(); board(); hot(); }); });
    host.querySelectorAll('[data-a]').forEach(function (b) { b.addEventListener('click', function () { if (busy) return; var a = b.dataset.a; if (a === 'spin') return spin(); if (a === 'clear') book.clear(); if (a === 'undo') book.undo(); if (a === 'double') book.double(); if (a === 'rebet') book.rebet(); chips(); }); });
    function key(e) { if (e.key === ' ' && !busy && host.isConnected && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); spin(); } }
    document.addEventListener('keydown', key);
    KC.stats.theory.roulette = us ? '94.74% (top line 92.11%)' : '97.30%';
    wheel(); board(); hot(); $('[data-stats]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('roulette');
    return { unmount: function () { alive = false; document.removeEventListener('keydown', key); } };
  } });
})();
