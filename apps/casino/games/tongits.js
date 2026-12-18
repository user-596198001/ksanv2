/* 1337© Lounge — Tongits, the Filipino three-player rummy.
   52 cards; the dealer gets 13, the others 12. On your turn: draw from the
   stock, or take the top discard if it completes a meld right away. Expose
   melds (3–4 of a kind, or 3+ in a row of one suit, ace low), "sapaw" cards
   onto any exposed meld, then discard. Empty your hand: TONGITS. Before
   drawing you may call DRAW if you have an exposed meld: lowest hand wins.
   When the stock runs out, the lowest hand among players with a meld wins.
   You + 2 bots, or pass-and-play. Deals come from the committed seed.   */
(function () {
  'use strict';
  var KC = window.KC, esc = KC.esc;
  KC.fair.verifiers.tongits = function (rng) { var d = KC.cards.shuffle(KC.cards.shoe(1), rng); return 'first cards: ' + d.slice(0, 13).map(KC.cards.name).join(' '); };
  function val(c) { return c.r >= 10 ? 10 : c.r; }
  function pts(h) { return h.reduce(function (a, c) { return a + val(c); }, 0); }
  function isSet(cs) { return cs.length >= 3 && cs.length <= 4 && cs.every(function (c) { return c.r === cs[0].r; }); }
  function isRun(cs) { if (cs.length < 3 || !cs.every(function (c) { return c.s === cs[0].s; })) return false; var r = cs.map(function (c) { return c.r; }).sort(function (a, b) { return a - b; }); for (var i = 1; i < r.length; i++) if (r[i] !== r[i - 1] + 1) return false; return true; }
  function isMeld(cs) { return isSet(cs) || isRun(cs); }
  function sortHand(h) { return h.sort(function (a, b) { return a.s - b.s || a.r - b.r; }); }
  /* find one meld in a hand (largest first), optionally forced to include card x */
  function findMeld(h, x) {
    var best = null;
    var byR = {}; h.forEach(function (c) { (byR[c.r] = byR[c.r] || []).push(c); });
    Object.keys(byR).forEach(function (r) { var g = byR[r]; if (g.length >= 3) { var m = g.slice(0, 4); if ((!x || m.indexOf(x) > -1) && (!best || m.length > best.length)) best = m; } });
    for (var s = 0; s < 4; s++) {
      var su = h.filter(function (c) { return c.s === s; }).sort(function (a, b) { return a.r - b.r; }), run = [];
      for (var i = 0; i <= su.length; i++) {
        if (i < su.length && (!run.length || su[i].r === run[run.length - 1].r + 1)) { run.push(su[i]); continue; }
        if (run.length >= 3) { for (var a = 0; a < run.length; a++) for (var b = a + 3; b <= run.length; b++) { var m2 = run.slice(a, b); if ((!x || m2.indexOf(x) > -1) && (!best || m2.length > best.length)) best = m2; } }
        run = i < su.length ? [su[i]] : [];
      }
    }
    return best;
  }

  KC.register('tongits', { title: 'Tongits', mount: function (host) {
    var alive = true, cfg = { mode: 'bot', stake: 100, names: ['You', 'Player 2', 'Player 3'] }, S;
    try { Object.assign(cfg, JSON.parse(localStorage.getItem('ksan.lounge.tg') || '{}')); } catch (e) {}
    function human(p) { return p === 0 || (cfg.mode === 'hot2' && p === 1) || cfg.mode === 'hot3'; }
    function setup() {
      host.innerHTML = '<div class="vs-setup kc-felt tg-felt"><h2>Tongits</h2><p>Three-player rummy from the Philippines. Meld, sapaw, discard, and empty your hand to call TONGITS.</p>' +
        '<div class="kc-seg" data-mode><button type="button" data-m="bot">You + 2 bots</button><button type="button" data-m="hot2">2 players + bot</button><button type="button" data-m="hot3">3 players</button></div>' +
        '<div class="vs-names" data-nm><label>Player 2 <input data-n="1" maxlength="14" value="' + esc(cfg.names[1]) + '"></label><label data-n3>Player 3 <input data-n="2" maxlength="14" value="' + esc(cfg.names[2]) + '"></label></div>' +
        '<label data-stk>Stake per opponent <input type="number" min="0" max="100000" step="25" data-stake value="' + cfg.stake + '"></label>' +
        '<details class="kc-info"><summary>How to play</summary><div><ul><li><b>Draw</b> from the stock, or <b>take</b> the top discard if you can meld it right away (select the cards it goes with first).</li><li><b>Meld</b>: 3–4 of a kind, or 3+ in a row of one suit. Ace is low.</li><li><b>Sapaw</b>: select cards, then tap any exposed meld to add to it.</li><li><b>Discard</b> one card to end your turn. Empty hand = <b>Tongits</b>, double payout.</li><li><b>Call Draw</b> at the start of your turn if you have a meld down: lowest points wins. A=1, J/Q/K=10.</li></ul></div></details>' +
        '<button type="button" class="kc-btn gold big" data-go>Deal</button></div>';
      function pick(m) { cfg.mode = m; host.querySelectorAll('[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === m); }); host.querySelector('[data-nm]').hidden = m === 'bot'; host.querySelector('[data-n3]').hidden = m !== 'hot3'; host.querySelector('[data-stk]').hidden = m !== 'bot'; }
      host.querySelectorAll('[data-m]').forEach(function (b) { b.addEventListener('click', function () { pick(b.dataset.m); }); }); pick(cfg.mode);
      host.querySelector('[data-go]').addEventListener('click', function () {
        host.querySelectorAll('[data-n]').forEach(function (i) { cfg.names[+i.dataset.n] = i.value.trim() || 'Player ' + (+i.dataset.n + 1); });
        cfg.stake = cfg.mode === 'bot' ? Math.max(0, Math.min(100000, Math.round(+host.querySelector('[data-stake]').value || 0))) : 0;
        try { localStorage.setItem('ksan.lounge.tg', JSON.stringify(cfg)); } catch (e) {}
        if (cfg.stake * 2 > KC.wallet.balance()) return KC.toast('You need ' + KC.wallet.fmt(cfg.stake * 2) + ' to cover two opponents');
        deal(0);
      });
    }
    function name(p) { if (p === 0) return cfg.mode === 'bot' ? 'You' : 'Player 1'; return human(p) ? cfg.names[p] : (cfg.mode === 'hot2' ? 'Bot' : ['', 'Bot A', 'Bot B'][p]); }
    function deal(dealer) {
      KC.fair.round('tongits', 10).then(function (rng) {
        var d = KC.cards.shuffle(KC.cards.shoe(1), rng);
        S = { hands: [[], [], []], melds: [[], [], []], stock: d, pile: [], turn: dealer, dealer: dealer, phase: 'play', sel: [], msg: '', drew: true, hidden: cfg.mode !== 'bot', saps: [0, 0, 0] };
        for (var p = 0; p < 3; p++) S.hands[p] = sortHand(d.splice(0, p === dealer ? 13 : 12));
        S.stock = d; draw(); if (!human(S.turn)) setTimeout(bot, 800);
      });
    }
    function cur() { return S.hands[S.turn]; }
    function selCards() { return S.sel.map(function (i) { return cur()[i]; }); }
    function remove(h, cs) { cs.forEach(function (c) { var i = h.indexOf(c); if (i > -1) h.splice(i, 1); }); }
    function checkTongits(p) { if (!S.hands[p].length) { finish(p, 'tongits'); return true; } return false; }
    /* ---- actions ---- */
    function drawStock() { if (!S.stock.length) return endStock(); cur().push(S.stock.shift()); sortHand(cur()); S.drew = true; S.msg = name(S.turn) + ' drew from the stock.'; KC.sfx('card'); }
    function takePile(withSel) {
      var top = S.pile[S.pile.length - 1]; if (!top) return false;
      var m = withSel.concat([top]);
      if (!isMeld(m)) { var f = findMeld(cur().concat([top]), top); if (!f || withSel.length) return false; m = f; }
      S.pile.pop(); remove(cur(), m.filter(function (c) { return c !== top; })); S.melds[S.turn].push(sortHand(m.slice())); S.drew = true; S.msg = name(S.turn) + ' took ' + KC.cards.name(top) + ' and melded.'; KC.sfx('chip'); return true;
    }
    function meld(cs) { if (!isMeld(cs)) return false; remove(cur(), cs); S.melds[S.turn].push(sortHand(cs.slice())); KC.sfx('chip'); return true; }
    function sapaw(cs, owner, mi) { var m = S.melds[owner][mi], t = m.concat(cs); if (!isMeld(t)) return false; remove(cur(), cs); S.melds[owner][mi] = sortHand(t); if (owner !== S.turn) S.saps[owner]++; KC.sfx('chip'); return true; }
    function discard(c) { remove(cur(), [c]); S.pile.push(c); S.msg = name(S.turn) + ' discarded ' + KC.cards.name(c) + '.'; KC.sfx('card'); if (checkTongits(S.turn)) return; nextTurn(); }
    function nextTurn() {
      S.turn = (S.turn + 1) % 3; S.sel = []; S.drew = false;
      if (!S.stock.length) return endStock();
      if (cfg.mode !== 'bot' && human(S.turn)) S.hidden = true;
      S.saps[S.turn] = S.saps[S.turn] || 0;
      draw(); if (!human(S.turn)) setTimeout(bot, 700 + Math.random() * 400);
    }
    function canCall(p) { return !S.drew && S.melds[p].length > 0 && !S.saps[p]; }
    function callDraw(p) {
      var others = [0, 1, 2].filter(function (x) { return x !== p; }), pc = pts(S.hands[p]), win = p, low = pc, lines = [name(p) + ' calls DRAW with ' + pc];
      others.forEach(function (o) { var po = pts(S.hands[o]), fights = S.melds[o].length > 0 && po < pc; lines.push(name(o) + (fights ? ' fights with ' + po : ' folds')); if (fights && po < low) { low = po; win = o; } });
      finish(win, 'draw', lines.join(' · '));
    }
    function endStock() {
      var cand = [0, 1, 2].filter(function (p) { return S.melds[p].length; }); if (!cand.length) cand = [0, 1, 2];
      cand.sort(function (a, b) { return pts(S.hands[a]) - pts(S.hands[b]); });
      finish(cand[0], 'stock', 'Stock is out. ' + [0, 1, 2].map(function (p) { return name(p) + ' ' + pts(S.hands[p]) + (S.melds[p].length ? '' : ' (burned)'); }).join(' · '));
    }
    function finish(w, how, detail) {
      S.phase = 'over'; S.hidden = false; S.win = w;
      S.msg = (detail ? detail + ' · ' : '') + '<b class="win">' + esc(name(w)) + (name(w) === 'You' ? ' win' : ' wins') + (how === 'tongits' ? ' with TONGITS!' : how === 'draw' ? ' the draw.' : '.') + '</b>';
      if (cfg.stake) { var mult = how === 'tongits' ? 2 : 1; if (w === 0) { KC.wallet.give(cfg.stake * 2 * mult, 'tongits', null, how); KC.sfx('big'); KC.fx.burst(host.querySelector('.tg'), how === 'tongits'); } else { KC.wallet.take(cfg.stake * mult, 'tongits', null, 'lost to ' + name(w)); KC.sfx('lose'); } }
      KC.stats.record('tongits', cfg.stake, w === 0 ? cfg.stake * 2 : 0, w === 0 ? 'win' : 'loss');
      draw();
    }
    /* ---- bot: take the discard if it melds, expose everything, sapaw, shed the heaviest loose card ---- */
    function bot() {
      if (!alive || S.phase !== 'play' || human(S.turn)) return;
      var h = cur();
      if (canCall(S.turn) && pts(h) <= 8) return callDraw(S.turn);
      if (!(S.pile.length && takePile([]))) drawStock();
      if (S.phase !== 'play') return;
      var m; while ((m = findMeld(cur()))) meld(m);
      for (var again = true; again;) { again = false; for (var i = 0; i < cur().length && !again; i++) for (var o = 0; o < 3 && !again; o++) for (var k = 0; k < S.melds[o].length && !again; k++) if (sapaw([cur()[i]], o, k)) again = true; }
      if (checkTongits(S.turn)) return;
      var loose = cur().slice().sort(function (a, b) {
        var ka = cur().filter(function (c) { return c !== a && (c.r === a.r || (c.s === a.s && Math.abs(c.r - a.r) <= 2)); }).length, kb = cur().filter(function (c) { return c !== b && (c.r === b.r || (c.s === b.s && Math.abs(c.r - b.r) <= 2)); }).length;
        return ka - kb || val(b) - val(a);
      });
      discard(loose[0]);
    }
    /* ---- view ---- */
    function meldsHTML(p) { return S.melds[p].map(function (m, i) { return '<span class="tg-meld" data-meld="' + p + ',' + i + '">' + m.map(function (c) { return KC.cards.html(c, false, 'sm'); }).join('') + '</span>'; }).join('') || '<span class="kc-fine">no melds</span>'; }
    function draw() {
      if (!alive) return;
      var me = cfg.mode === 'bot' ? 0 : (human(S.turn) ? S.turn : 0), myTurn = S.turn === me && S.phase === 'play', o1 = (me + 1) % 3, o2 = (me + 2) % 3, top = S.pile[S.pile.length - 1];
      var opp = function (p) { return '<div class="tg-opp' + (S.turn === p && S.phase === 'play' ? ' turn' : '') + '"><b>' + esc(name(p)) + '</b><span>' + S.hands[p].length + ' cards' + (S.phase === 'over' ? ' · ' + pts(S.hands[p]) + ' pts' : '') + '</span><div class="tg-back">' + (S.phase === 'over' ? S.hands[p].map(function (c) { return KC.cards.html(c, false, 'sm'); }).join('') : S.hands[p].map(function () { return '<span class="kc-c down sm"><i></i></span>'; }).join('')) + '</div><div class="tg-melds">' + meldsHTML(p) + '</div></div>'; };
      var h = '<div class="tg kc-felt tg-felt"><div class="tg-opps">' + opp(o1) + opp(o2) + '</div>' +
        '<div class="tg-mid"><button type="button" class="tg-stock" data-stock' + (myTurn && !S.drew ? '' : ' disabled') + '><span class="kc-c down"><i></i></span><small>Stock ' + S.stock.length + '</small></button>' +
        '<button type="button" class="tg-pile" data-pile' + (myTurn && !S.drew && top ? '' : ' disabled') + '>' + (top ? KC.cards.html(top) : '<span class="tg-empty">discard</span>') + '<small>' + (top ? 'Take' : '') + '</small></button></div>' +
        '<div class="kc-msg">' + (S.msg || '') + (S.phase === 'play' ? (myTurn ? ' <b>' + esc(name(me)) + '</b>: ' + (S.drew ? 'meld, sapaw, then discard.' : 'draw or take the discard' + (canCall(me) ? ', or call Draw.' : '.')) : ' ' + esc(name(S.turn)) + ' is playing…') : '') + '</div>' +
        '<div class="tg-mine"><div class="tg-melds">' + meldsHTML(me) + '</div><span class="tg-pts">' + pts(S.hands[me]) + ' pts in hand</span></div>' +
        '<div class="tg-hand">' + S.hands[me].map(function (c, i) { return '<button type="button" class="tg-card' + (S.sel.indexOf(i) > -1 ? ' sel' : '') + '" data-c="' + i + '">' + KC.cards.html(c) + '</button>'; }).join('') + '</div>' +
        '<div class="kc-acts">' + (S.phase === 'over' ? '<button type="button" class="kc-btn gold" data-again>Next deal</button><button type="button" class="kc-btn" data-setup>Change players</button>' :
          '<button type="button" class="kc-btn" data-mk' + (myTurn && S.drew && isMeld(selCards()) ? '' : ' disabled') + '>Meld</button><button type="button" class="kc-btn gold" data-discard' + (myTurn && S.drew && S.sel.length === 1 ? '' : ' disabled') + '>Discard</button><button type="button" class="kc-btn" data-call' + (myTurn && canCall(me) ? '' : ' disabled') + '>Call Draw</button><button type="button" class="kc-btn" data-auto' + (myTurn && S.drew ? '' : ' disabled') + '>Auto-meld</button>') + '</div>' +
        '<p class="kc-fine">Tip: select cards, then tap an exposed meld (yours or theirs) to sapaw onto it. To take the discard, select the cards it melds with first, or just tap it.</p>' +
        (S.hidden && S.phase === 'play' ? '<div class="vs-cover"><b>Pass to ' + esc(name(S.turn)) + '</b><span>Hands are hidden until they\'re ready.</span><button type="button" class="kc-btn gold big" data-ready>I\'m ' + esc(name(S.turn)) + '</button></div>' : '') + '</div>';
      host.innerHTML = h;
      var q = function (s) { return host.querySelector(s); }, on = function (s, f) { var e = q(s); if (e) e.addEventListener('click', f); };
      on('[data-ready]', function () { S.hidden = false; draw(); });
      host.querySelectorAll('[data-c]').forEach(function (b) { b.addEventListener('click', function () { if (!myTurn) return; var i = +b.dataset.c, k = S.sel.indexOf(i); if (k > -1) S.sel.splice(k, 1); else S.sel.push(i); draw(); }); });
      on('[data-stock]', function () { drawStock(); S.sel = []; draw(); });
      on('[data-pile]', function () { if (takePile(selCards())) { S.sel = []; if (!checkTongits(S.turn)) draw(); } else KC.toast('That discard doesn\'t make a meld with ' + (S.sel.length ? 'those cards' : 'your hand')); });
      on('[data-mk]', function () { if (meld(selCards())) { S.sel = []; if (!checkTongits(S.turn)) draw(); } });
      on('[data-discard]', function () { var c = selCards()[0]; S.sel = []; discard(c); });
      on('[data-call]', function () { callDraw(me); });
      on('[data-auto]', function () { var m; while ((m = findMeld(cur()))) meld(m); S.sel = []; if (!checkTongits(S.turn)) draw(); });
      on('[data-again]', function () { if (cfg.stake && cfg.stake * 2 > KC.wallet.balance()) return KC.toast('Not enough chips for the stake'); deal((S.dealer + 1) % 3); });
      on('[data-setup]', setup);
      host.querySelectorAll('.tg-meld').forEach(function (el) { el.addEventListener('click', function () { if (!myTurn || !S.drew || !S.sel.length) return; var a = el.dataset.meld.split(','); if (sapaw(selCards(), +a[0], +a[1])) { S.sel = []; if (!checkTongits(S.turn)) draw(); } else KC.toast('Those cards don\'t extend that meld'); }); });
    }
    setup();
    return { unmount: function () { alive = false; } };
  } });
})();
