/* 1337© Lounge — Dominoes (double-six, draw game), head to head.
   Two players, 7 tiles each, the rest is the boneyard. Match an open end;
   if you can't, draw until you can (or pass when the boneyard is empty).
   Domino out to win the hand and score the pips left in your opponent's
   hand; a blocked game goes to the lighter hand. First to 100 takes the
   match and the stake. vs the bot, or pass-and-play on one device.
   The boneyard order comes from the committed seed (verifiable).        */
(function () {
  'use strict';
  var KC = window.KC, esc = KC.esc;
  function set() { var a = []; for (var i = 0; i <= 6; i++) for (var j = i; j <= 6; j++) a.push([i, j]); return a; }
  KC.fair.verifiers.dominoes = function (rng) { var b = KC.cards.shuffle(set(), rng); return 'first tiles: ' + b.slice(0, 7).map(function (t) { return t[0] + '|' + t[1]; }).join(' '); };
  var PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function half(n) { return '<i class="dm-h">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (k) { return '<b' + (PIPS[n].indexOf(k) > -1 ? ' class="p"' : '') + '></b>'; }).join('') + '</i>'; }
  function tile(t, cls, attr) { return '<span class="dm-t ' + (t[0] === t[1] ? 'dbl ' : '') + (cls || '') + '" ' + (attr || '') + '>' + half(t[0]) + half(t[1]) + '</span>'; }
  function pips(h) { return h.reduce(function (a, t) { return a + t[0] + t[1]; }, 0); }

  KC.register('dominoes', { title: 'Dominoes', mount: function (host) {
    var S = null, alive = true, cfg = { mode: 'bot', stake: 100, names: ['You', 'Bot'] };
    try { Object.assign(cfg, JSON.parse(localStorage.getItem('ksan.lounge.dom') || '{}')); } catch (e) {}
    function setup() {
      host.innerHTML = '<div class="vs-setup kc-felt dm-felt"><h2>Dominoes</h2><p>Double-six draw game. Match an end, draw when stuck, first to 100.</p>' +
        '<div class="kc-seg" data-mode><button type="button" data-m="bot">vs Bot</button><button type="button" data-m="hot">Pass &amp; play</button></div>' +
        '<label class="vs-names" data-p2>Player 2 name <input data-n2 maxlength="14" value="' + esc(cfg.names[1] === 'Bot' ? 'Player 2' : cfg.names[1]) + '"></label>' +
        '<label>Stake (each) <input type="number" min="0" max="100000" step="25" data-stake value="' + cfg.stake + '"></label><p class="kc-fine">The match winner takes both stakes. vs Bot, you stake against the house bot at even money (no edge: it\'s skill).</p>' +
        '<button type="button" class="kc-btn gold big" data-go>Deal</button></div>';
      var seg = host.querySelectorAll('[data-m]');
      function pick(m) { cfg.mode = m; seg.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === m); }); host.querySelector('[data-p2]').hidden = m !== 'hot'; }
      seg.forEach(function (b) { b.addEventListener('click', function () { pick(b.dataset.m); }); }); pick(cfg.mode);
      host.querySelector('[data-go]').addEventListener('click', function () {
        cfg.stake = Math.max(0, Math.min(100000, Math.round(+host.querySelector('[data-stake]').value || 0)));
        cfg.names = ['You', cfg.mode === 'hot' ? (host.querySelector('[data-n2]').value.trim() || 'Player 2') : 'Bot'];
        try { localStorage.setItem('ksan.lounge.dom', JSON.stringify(cfg)); } catch (e) {}
        if (cfg.stake && !KC.wallet.take(cfg.stake, 'dominoes', null, 'stake')) return KC.toast('Not enough chips for that stake');
        S = { score: [0, 0], hand: 0 }; deal();
      });
    }
    function deal() {
      KC.fair.round('dominoes', 8).then(function (rng) {
        var b = KC.cards.shuffle(set(), rng);
        S.hands = [b.splice(0, 7), b.splice(0, 7)]; S.yard = b; S.chain = []; S.ends = null; S.passes = 0; S.msg = '';
        /* highest double leads; otherwise the heaviest tile */
        var best = null; S.hands.forEach(function (h, p) { h.forEach(function (t, i) { var v = (t[0] === t[1] ? 100 : 0) + t[0] + t[1]; if (!best || v > best.v) best = { v: v, p: p, i: i }; }); });
        S.turn = best.p; S.hand++; S.lead = best;
        S.hidden = cfg.mode === 'hot'; draw();
        if (cfg.mode === 'bot' && S.turn === 1) setTimeout(bot, 700);
      });
    }
    function fits(t) { if (!S.ends) return [true, true]; return [t[0] === S.ends[0] || t[1] === S.ends[0], t[0] === S.ends[1] || t[1] === S.ends[1]]; }
    function playable(p) { return S.hands[p].map(function (t, i) { var f = fits(t); return f[0] || f[1] ? i : -1; }).filter(function (i) { return i > -1; }); }
    function place(p, i, side) {
      var t = S.hands[p].splice(i, 1)[0];
      if (!S.ends) { S.chain.push({ t: t, a: t[0], b: t[1] }); S.ends = [t[0], t[1]]; }
      else if (side === 0) { var a = t[1] === S.ends[0] ? t[0] : t[1], bb = S.ends[0]; S.chain.unshift({ t: t, a: a, b: bb }); S.ends[0] = a; }
      else { var x = t[0] === S.ends[1] ? t[1] : t[0]; S.chain.push({ t: t, a: S.ends[1], b: x }); S.ends[1] = x; }
      S.passes = 0; KC.sfx('chip');
      if (!S.hands[p].length) return endHand(p, false);
      next();
    }
    function next() {
      S.turn = 1 - S.turn; S.sel = null;
      if (cfg.mode === 'hot') S.hidden = true;
      draw(); if (cfg.mode === 'bot' && S.turn === 1) setTimeout(bot, 650 + Math.random() * 300);
    }
    function drawTile(p) { if (!S.yard.length) return false; S.hands[p].push(S.yard.shift()); KC.sfx('card'); return true; }
    function pass(p) { S.passes++; S.msg = cfg.names[p] + ' passes.'; if (S.passes >= 2) return endHand(null, true); next(); }
    function bot() {
      if (!alive || !S || S.over || S.turn !== 1) return;
      var ok = playable(1);
      while (!ok.length && drawTile(1)) ok = playable(1);
      if (!ok.length) return pass(1);
      /* heaviest playable tile, doubles first, keep variety of suits */
      ok.sort(function (a, b) { var A = S.hands[1][a], B = S.hands[1][b]; return (B[0] + B[1] + (B[0] === B[1] ? 4 : 0)) - (A[0] + A[1] + (A[0] === A[1] ? 4 : 0)); });
      var i = ok[0], f = fits(S.hands[1][i]); place(1, i, f[1] ? 1 : 0);
    }
    function endHand(w, blocked) {
      var p0 = pips(S.hands[0]), p1 = pips(S.hands[1]);
      if (blocked) w = p0 === p1 ? null : p0 < p1 ? 0 : 1;
      var pts = w == null ? 0 : w === 0 ? p1 : p0; if (w != null) S.score[w] += pts;
      S.over = true; S.hidden = false;
      S.msg = (blocked ? 'Blocked. ' : '') + (w == null ? 'Tied hands, no score.' : esc(cfg.names[w]) + (cfg.names[w] === 'You' ? ' win' : ' wins') + ' the hand: +' + pts);
      var champ = S.score[0] >= 100 ? 0 : S.score[1] >= 100 ? 1 : -1;
      if (champ > -1) { S.match = champ; if (cfg.stake) { if (champ === 0) KC.wallet.give(cfg.stake * 2, 'dominoes', null, 'match won', cfg.stake); } KC.stats.record('dominoes', cfg.stake, champ === 0 ? cfg.stake * 2 : 0, champ === 0 ? 'win' : 'loss'); KC.sfx(champ === 0 ? 'big' : 'lose'); if (champ === 0) KC.fx.burst(host.querySelector('.dm'), true); }
      draw();
    }
    function draw() {
      if (!alive) return;
      var me = cfg.mode === 'hot' ? S.turn : 0, opp = 1 - me, ok = S.over ? [] : playable(me);
      var h = '<div class="dm kc-felt dm-felt"><div class="vs-top"><span class="vs-sc">' + esc(cfg.names[0]) + ' <b>' + S.score[0] + '</b></span><span class="vs-mid">Hand ' + S.hand + ' · to 100 · boneyard ' + S.yard.length + '</span><span class="vs-sc">' + esc(cfg.names[1]) + ' <b>' + S.score[1] + '</b></span></div>' +
        '<div class="dm-opp">' + S.hands[opp].map(function (t) { return S.over ? tile(t, 'sm') : '<span class="dm-t back sm"></span>'; }).join('') + '<small>' + esc(cfg.names[opp]) + ' · ' + S.hands[opp].length + '</small></div>' +
        '<div class="dm-chain" data-chain>' + (S.chain.length ? '' : '<p class="kc-fine">' + esc(cfg.names[S.turn]) + ' leads.</p>') + S.chain.map(function (c) { return tile([c.a, c.b], c.a === c.b ? 'ch' : 'ch hz'); }).join('') + '</div>' +
        '<div class="kc-msg">' + (S.msg ? S.msg + ' · ' : '') + (S.over ? (S.match != null ? '<b class="win">' + esc(cfg.names[S.match]) + (S.match === 0 ? ' win' : ' wins') + ' the match!</b>' : '') : (cfg.mode === 'bot' && S.turn === 1 ? 'Bot is thinking…' : '<b>' + esc(cfg.names[me]) + '</b>, your move' + (ok.length ? '' : (S.yard.length ? ': no match, draw' : ': no match, pass')))) + '</div>' +
        '<div class="dm-hand" data-hand>' + S.hands[me].map(function (t, i) { return tile(t, (ok.indexOf(i) > -1 ? 'ok' : 'no') + (S.sel === i ? ' sel' : ''), 'data-i="' + i + '" role="button" tabindex="0"'); }).join('') + '</div>' +
        '<div class="kc-acts">' + (S.over ? (S.match != null ? '<button type="button" class="kc-btn gold" data-new>New match</button>' : '<button type="button" class="kc-btn gold" data-next>Next hand</button>') : '<button type="button" class="kc-btn" data-draw' + (ok.length || !S.yard.length ? ' disabled' : '') + '>Draw</button><button type="button" class="kc-btn" data-pass' + (ok.length || S.yard.length ? ' disabled' : '') + '>Pass</button>') + '</div>' +
        (S.sel != null && S.ends ? '<div class="dm-side"><button type="button" class="kc-btn" data-side="0">◀ Left end (' + S.ends[0] + ')</button><button type="button" class="kc-btn" data-side="1">Right end (' + S.ends[1] + ') ▶</button></div>' : '') +
        (S.hidden && !S.over ? '<div class="vs-cover"><b>Pass to ' + esc(cfg.names[S.turn]) + '</b><span>Hands are hidden until they\'re ready.</span><button type="button" class="kc-btn gold big" data-ready>I\'m ' + esc(cfg.names[S.turn]) + '</button></div>' : '') + '</div>';
      host.innerHTML = h;
      var q = function (s) { return host.querySelector(s); };
      if (q('[data-ready]')) q('[data-ready]').addEventListener('click', function () { S.hidden = false; draw(); });
      host.querySelectorAll('[data-i]').forEach(function (el) { el.addEventListener('click', function () {
        if (S.over || (cfg.mode === 'bot' && S.turn === 1)) return; var i = +el.dataset.i; if (ok.indexOf(i) < 0) return;
        var f = fits(S.hands[me][i]); if (!S.ends || (f[0] !== f[1]) || S.ends[0] === S.ends[1]) return place(me, i, f[1] && !f[0] ? 1 : 0);
        S.sel = i; draw();
      }); });
      host.querySelectorAll('[data-side]').forEach(function (b) { b.addEventListener('click', function () { var i = S.sel; S.sel = null; place(me, i, +b.dataset.side); }); });
      if (q('[data-draw]')) q('[data-draw]').addEventListener('click', function () { drawTile(me); draw(); });
      if (q('[data-pass]')) q('[data-pass]').addEventListener('click', function () { pass(me); });
      if (q('[data-next]')) q('[data-next]').addEventListener('click', function () { S.over = false; deal(); });
      if (q('[data-new]')) q('[data-new]').addEventListener('click', setup);
      var ch = q('[data-chain]'); if (ch) ch.scrollLeft = ch.scrollWidth / 2 - ch.clientWidth / 2;
    }
    setup();
    return { unmount: function () { alive = false; } };
  } });
})();
