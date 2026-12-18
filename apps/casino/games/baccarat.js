/* 1337© Lounge — EZ Baccarat (no commission) with Dragon 7 and Panda 8.
   8 decks, standard third-card rules. Player 1:1, Banker 1:1 except a
   winning three-card Banker 7 ("Dragon 7") which pushes, Tie 8:1 (Player
   and Banker push on a tie), Dragon 7 side bet 40:1, Panda 8 side bet 25:1
   (a winning three-card Player 8). Returns are calculated exactly below.  */
(function () {
  'use strict';
  var KC = window.KC;
  var DECKS = 8, MIN = 10, MAX = 25000;
  function pv(c) { return c.r >= 10 ? 0 : c.r; }
  function pts(h) { return h.reduce(function (a, c) { return a + pv(c); }, 0) % 10; }
  /* the tableau: returns { p:[cards], b:[cards] } drawing from next() */
  function coup(next) {
    var p = [next(), null, null], b = [null, null], P = [], B = [];
    P.push(p[0]); B.push(next()); P.push(next()); B.push(next());
    var pt = pts(P), bt = pts(B), p3 = null;
    if (pt >= 8 || bt >= 8) return { P: P, B: B };
    if (pt <= 5) { p3 = next(); P.push(p3); }
    if (!p3) { if (bt <= 5) B.push(next()); }
    else { var t = pv(p3); if (bt <= 2 || (bt === 3 && t !== 8) || (bt === 4 && t >= 2 && t <= 7) || (bt === 5 && t >= 4 && t <= 7) || (bt === 6 && (t === 6 || t === 7))) B.push(next()); }
    return { P: P, B: B };
  }
  function outcome(r) {
    var p = pts(r.P), b = pts(r.B);
    return { p: p, b: b, win: p > b ? 'player' : b > p ? 'banker' : 'tie', dragon: b === 7 && r.B.length === 3 && b > p, panda: p === 8 && r.P.length === 3 && p > b };
  }
  var PAY = { player: function (o) { return o.win === 'player' ? 2 : o.win === 'tie' ? 1 : 0; }, banker: function (o) { return o.win === 'banker' ? (o.dragon ? 1 : 2) : o.win === 'tie' ? 1 : 0; }, tie: function (o) { return o.win === 'tie' ? 9 : 0; }, dragon: function (o) { return o.dragon ? 41 : 0; }, panda: function (o) { return o.panda ? 26 : 0; } };
  /* exact returns: every sequence of up to six card values from an 8-deck shoe */
  function returns() {
    var cnt = [0, 4, 4, 4, 4, 4, 4, 4, 4, 4].map(function (x, i) { return i === 0 ? 16 * DECKS : 4 * DECKS; }), N = 52 * DECKS, R = { player: 0, banker: 0, tie: 0, dragon: 0, panda: 0 };
    var seq = [], prob = 1;
    function rec(depth) {
      /* we play the coup on a virtual stream, branching each time a card is drawn */
      var i = 0, need = false, P, idx = 0;
      try { var r = coup(function () { if (idx < seq.length) { var v = seq[idx++]; return { r: v === 0 ? 10 : v }; } throw 'more'; }); var o = outcome(r); Object.keys(R).forEach(function (k) { R[k] += prob * PAY[k](o); }); }
      catch (e) { if (e !== 'more') throw e; for (var v = 0; v < 10; v++) { var left = cnt[v], tot = N - seq.length; if (!left) continue; var pr = left / tot; cnt[v]--; seq.push(v); prob *= pr; rec(depth + 1); prob /= pr; seq.pop(); cnt[v]++; } }
    }
    rec(0); return R;
  }
  KC.fair.verifiers['baccarat-shoe'] = function (rng) { var s = KC.cards.shuffle(KC.cards.shoe(DECKS), rng); return 'shoe begins: ' + s.slice(0, 14).map(KC.cards.name).join(' '); };

  KC.register('baccarat', { title: 'EZ Baccarat', mount: function (host) {
    var shoe = null, pos = 0, cut = 0, busy = false, alive = true, book = KC.bet.Book('baccarat', MAX), road = [], R = null;
    var SPOTS = [['panda', 'PANDA 8', '25 to 1'], ['tie', 'TIE', '8 to 1'], ['dragon', 'DRAGON 7', '40 to 1'], ['player', 'PLAYER', '1 to 1'], ['banker', 'BANKER', '1 to 1 · Dragon 7 pushes']];
    host.innerHTML = '<div class="bac kc-felt">' +
      '<div class="bac-top"><div class="kc-shoe" data-shoe><i></i><span data-left></span></div><div class="bac-hands"><div class="bac-side p"><small>PLAYER</small><div class="kc-hand" data-ph></div><b class="bac-pt" data-pp></b></div><div class="bac-vs">vs</div><div class="bac-side b"><small>BANKER</small><div class="kc-hand" data-bh></div><b class="bac-pt" data-bp></b></div></div><div class="kc-discard"><span data-used></span></div></div>' +
      '<div class="bac-spots">' + SPOTS.map(function (s) { return '<button type="button" class="kc-spot bac-' + s[0] + '" data-b="' + s[0] + '"><span><b>' + s[1] + '</b><small>' + s[2] + '</small></span><i data-st="' + s[0] + '"></i></button>'; }).join('') + '</div>' +
      '<div class="kc-msg" data-msg></div><div class="kc-bar"><div data-rack></div><div class="kc-acts"><button type="button" class="kc-btn" data-a="clear">Clear</button><button type="button" class="kc-btn" data-a="undo">Undo</button><button type="button" class="kc-btn" data-a="rebet">Rebet</button><button type="button" class="kc-btn gold big" data-a="deal">Deal</button></div></div>' +
      '<div class="bac-roads"><div><h4>Bead plate</h4><div class="bac-bead" data-bead></div></div><div><h4>Big road</h4><div class="bac-big" data-big></div></div><div class="bac-count" data-count></div></div>' +
      '<details class="kc-info"><summary>Rules, returns &amp; stats</summary><div class="kc-infogrid"><div><h4>How it plays</h4><ul class="kc-fine"><li>Bet Player, Banker or Tie. Closest to 9 wins; tens and faces count 0.</li><li>No commission. A Banker win with a three-card 7 is a <b>Dragon 7</b>: Banker bets push.</li><li><b>Dragon 7</b> side bet pays 40 to 1. <b>Panda 8</b> (a winning three-card Player 8) pays 25 to 1.</li><li>Tie pays 8 to 1; Player and Banker push on a tie.</li><li>8 decks, standard drawing rules, shuffled from the committed seed.</li></ul></div><div><h4>Exact returns</h4><table class="kc-pay" data-rtp><tr><td colspan="2">Calculating…</td></tr></table></div><div data-stats></div></div></details></div>';
    var $ = function (s) { return host.querySelector(s); };
    KC.bet.rack($('[data-rack]'), { min: 5 });
    setTimeout(function () { if (!alive) return; R = returns(); $('[data-rtp]').innerHTML = [['Player', 'player'], ['Banker', 'banker'], ['Tie', 'tie'], ['Dragon 7', 'dragon'], ['Panda 8', 'panda']].map(function (x) { return '<tr><td>' + x[0] + '</td><td>' + KC.stats.pct(R[x[1]]) + '</td></tr>'; }).join(''); KC.stats.theory.baccarat = 'Banker ' + KC.stats.pct(R.banker) + ' · Player ' + KC.stats.pct(R.player); }, 300);
    function spots() { SPOTS.forEach(function (s) { $('[data-st="' + s[0] + '"]').innerHTML = KC.bet.stack(book.get(s[0])); }); }
    function msg(t) { $('[data-msg]').innerHTML = t; }
    function drawShoe() { $('[data-left]').textContent = shoe ? (shoe.length - pos) + ' cards' : 'new shoe'; $('[data-used]').textContent = shoe ? pos + ' used' : ''; }
    function roads() {
      $('[data-bead]').innerHTML = road.slice(-60).map(function (r) { return '<i class="' + r.w[0] + (r.dragon ? ' dr' : '') + (r.panda ? ' pa' : '') + '" title="' + r.w + ' ' + r.p + '–' + r.b + '">' + (r.w === 'tie' ? 'T' : r.w === 'player' ? 'P' : 'B') + '</i>'; }).join('');
      /* big road: a new column whenever the winner changes; ties mark the last cell */
      var cols = [], last = null; road.forEach(function (r) { if (r.w === 'tie') { if (cols.length) cols[cols.length - 1][cols[cols.length - 1].length - 1].t = (cols[cols.length - 1][cols[cols.length - 1].length - 1].t || 0) + 1; return; } if (r.w !== last) { cols.push([]); last = r.w; } cols[cols.length - 1].push({ w: r.w }); });
      $('[data-big]').innerHTML = cols.slice(-24).map(function (c) { return '<div>' + c.slice(0, 6).map(function (x) { return '<i class="' + x.w[0] + '">' + (x.t ? '<b>' + x.t + '</b>' : '') + '</i>'; }).join('') + (c.length > 6 ? '<em>+' + (c.length - 6) + '</em>' : '') + '</div>'; }).join('');
      var n = { player: 0, banker: 0, tie: 0, dr: 0, pa: 0 }; road.forEach(function (r) { n[r.w]++; if (r.dragon) n.dr++; if (r.panda) n.pa++; });
      $('[data-count]').innerHTML = '<span class="p">P ' + n.player + '</span><span class="b">B ' + n.banker + '</span><span class="t">T ' + n.tie + '</span><span>Dragon ' + n.dr + '</span><span>Panda ' + n.pa + '</span><span>' + road.length + ' hands this shoe</span>';
    }
    host.querySelectorAll('[data-b]').forEach(function (b) { b.addEventListener('click', function () { if (busy) return; if (book.add(b.dataset.b)) { spots(); KC.fx.chip($('[data-st="' + b.dataset.b + '"] .kc-stack')); } }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!busy) { delete book.bets[b.dataset.b]; spots(); } }); });
    host.querySelectorAll('[data-a]').forEach(function (b) { b.addEventListener('click', function () { var a = b.dataset.a; if (busy) return; if (a === 'clear') book.clear(); if (a === 'undo') book.undo(); if (a === 'rebet') book.rebet(); spots(); if (a === 'deal') deal(); }); });
    function deal() {
      var t = book.total(); if (!t) return KC.toast('Place a bet first'); if ((book.get('dragon') || book.get('panda')) && !book.get('player') && !book.get('banker') && !book.get('tie')) { /* side bets alone are allowed here */ }
      if (!KC.wallet.take(t, 'baccarat')) return KC.toast('Not enough chips');
      book.remember(); busy = true; msg('');
      var need = !shoe || pos >= cut;
      (need ? KC.fair.round('baccarat-shoe', KC.cards.shoeBlocks(DECKS)).then(function (rng) { shoe = KC.cards.shuffle(KC.cards.shoe(DECKS), rng); pos = 0; road = []; var burn = shoe[pos++], n = burn.r >= 10 ? 10 : burn.r; pos += n; cut = shoe.length - 16; KC.toast('New shoe · burned ' + KC.cards.name(burn) + ' + ' + n); }) : Promise.resolve()).then(function () {
        var r = coup(function () { return shoe[pos++]; }), o = outcome(r), ph = $('[data-ph]'), bh = $('[data-bh]');
        ph.innerHTML = ''; bh.innerHTML = ''; $('[data-pp]').textContent = ''; $('[data-bp]').textContent = ''; drawShoe();
        var steps = [[ph, r.P[0]], [bh, r.B[0]], [ph, r.P[1]], [bh, r.B[1]]]; if (r.P[2]) steps.push([ph, r.P[2]]); if (r.B[2]) steps.push([bh, r.B[2]]);
        var k = 0;
        (function step() {
          if (!alive) return;
          if (k === 4) { $('[data-pp]').textContent = pts(r.P.slice(0, 2)); $('[data-bp]').textContent = pts(r.B.slice(0, 2)); }
          if (k >= steps.length) return finish(r, o);
          var s = steps[k++]; s[0].insertAdjacentHTML('beforeend', KC.cards.html(s[1], false, s[1] === r.P[2] || s[1] === r.B[2] ? 'side' : '')); KC.fx.deal(s[0].lastElementChild, $('[data-shoe]')); KC.sfx('card');
          setTimeout(step, KC.still ? 0 : (k > 4 ? 800 : 420));
        })();
      });
    }
    function finish(r, o) {
      $('[data-pp]').textContent = o.p; $('[data-bp]').textContent = o.b;
      var ret = 0; Object.keys(book.bets).forEach(function (k) { ret += book.bets[k] * PAY[k](o); });
      var staked = book.total(); if (ret) KC.wallet.give(ret, 'baccarat', null, o.win, staked);
      KC.stats.record('baccarat', staked, ret, o.win + (o.dragon ? '+dragon' : '') + (o.panda ? '+panda' : ''));
      road.push({ w: o.win, p: o.p, b: o.b, dragon: o.dragon, panda: o.panda }); roads();
      host.querySelector('.bac-side.p').classList.toggle('won', o.win === 'player'); host.querySelector('.bac-side.b').classList.toggle('won', o.win === 'banker');
      var net = ret - staked;
      msg('<b class="bac-w ' + o.win + '">' + (o.dragon ? 'Dragon 7! Banker wins with a three-card 7' : o.panda ? 'Panda 8! Player wins with a three-card 8' : o.win === 'tie' ? 'Tie ' + o.p + '–' + o.b : (o.win === 'player' ? 'Player' : 'Banker') + ' wins ' + Math.max(o.p, o.b) + ' to ' + Math.min(o.p, o.b)) + '</b> · ' + (net > 0 ? '<b class="win">You win ' + KC.wallet.fmt(net) + '</b>' : net < 0 ? 'You lose ' + KC.wallet.fmt(-net) : 'Push'));
      if (net > 0) { KC.sfx(net >= 1000 || o.dragon || o.panda ? 'big' : 'win'); KC.fx.burst(host.querySelector('.bac'), o.dragon || o.panda); }
      book.clear(); spots(); busy = false;
      $('[data-stats]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('baccarat');
    }
    spots(); drawShoe(); roads(); msg('Place chips on <b>Player</b>, <b>Banker</b>, <b>Tie</b>, <b>Dragon 7</b> or <b>Panda 8</b>, then <b>Deal</b>. Right-click a spot to clear it.');
    $('[data-stats]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('baccarat');
    function key(e) { if (e.key === ' ' && !busy && host.isConnected && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); deal(); } }
    document.addEventListener('keydown', key);
    return { unmount: function () { alive = false; document.removeEventListener('keydown', key); } };
  } });
})();
