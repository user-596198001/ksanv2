/* 1337© Lounge — Mahjong (simplified Hong Kong rules, no flowers).
   136 tiles. 13 in hand; draw, then discard. Claim a discard to make a
   Pung (3 alike), Kong (4 alike) or, from the player before you, a Chow
   (3 in a row). Win with 4 sets + a pair, from the wall or a discard.
   Fan: win 1 · self-drawn +1 · concealed +1 · all pungs +3 · half flush +3 ·
   full flush +6 · each dragon pung +1 · seat-wind pung +1 (max 8).
   You + 3 bots, or two humans pass-and-play with 2 bots. The wall order
   comes from the committed seed.                                            */
(function () {
  'use strict';
  var KC = window.KC, esc = KC.esc;
  var SUITS = ['m', 'p', 's'], HON = ['E', 'S', 'W', 'N', 'C', 'F', 'P'];
  function wall() { var a = []; SUITS.forEach(function (s) { for (var n = 1; n <= 9; n++) for (var k = 0; k < 4; k++) a.push(s + n); }); HON.forEach(function (h) { for (var k = 0; k < 4; k++) a.push('z' + h); }); return a; }
  KC.fair.verifiers.mahjong = function (rng) { var w = KC.cards.shuffle(wall(), rng); return 'first tiles: ' + w.slice(0, 13).join(' '); };
  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'], HZ = { E: '東', S: '南', W: '西', N: '北', C: '中', F: '發', P: '白' };
  var ORDER = { m: 0, p: 1, s: 2, z: 3 };
  function sortT(h) { return h.sort(function (a, b) { return ORDER[a[0]] - ORDER[b[0]] || (a[0] === 'z' ? HON.indexOf(a[1]) - HON.indexOf(b[1]) : +a[1] - +b[1]); }); }
  function face(t, cls, attr) {
    var s = t[0], v = t.slice(1), inner;
    if (s === 'm') inner = '<b class="mj-n">' + CN[v] + '</b><i class="mj-s m">萬</i>';
    else if (s === 'p') inner = '<b class="mj-n p">' + v + '</b><i class="mj-dots d' + v + '">' + new Array(+v + 1).join('<u></u>') + '</i>';
    else if (s === 's') inner = '<b class="mj-n s">' + v + '</b><i class="mj-bam">' + new Array(Math.min(+v, 6) + 1).join('<u></u>') + '</i>';
    else inner = '<b class="mj-h h' + v + '">' + HZ[v] + '</b>';
    return '<span class="mjt t-' + s + ' ' + (cls || '') + '" ' + (attr || '') + ' title="' + tname(t) + '">' + inner + '</span>';
  }
  function tname(t) { var s = t[0], v = t.slice(1); return s === 'z' ? { E: 'East wind', S: 'South wind', W: 'West wind', N: 'North wind', C: 'Red dragon', F: 'Green dragon', P: 'White dragon' }[v] : v + ' ' + { m: 'characters', p: 'dots', s: 'bamboo' }[s]; }
  function count(h) { var c = {}; h.forEach(function (t) { c[t] = (c[t] || 0) + 1; }); return c; }
  /* can these tiles be split into sets (pungs/chows) plus exactly one pair? */
  function complete(tiles, needSets) {
    var c = count(tiles), keys = Object.keys(c);
    function sets(c, n) {
      if (n === 0) return Object.keys(c).every(function (k) { return !c[k]; });
      var k = sortT(Object.keys(c).filter(function (x) { return c[x]; }))[0]; if (!k) return false;
      if (c[k] >= 3) { c[k] -= 3; if (sets(c, n - 1)) { c[k] += 3; return true; } c[k] += 3; }
      if (k[0] !== 'z' && +k[1] <= 7) { var a = k[0] + (+k[1] + 1), b = k[0] + (+k[1] + 2); if (c[a] && c[b]) { c[k]--; c[a]--; c[b]--; var ok = sets(c, n - 1); c[k]++; c[a]++; c[b]++; if (ok) return true; } }
      return false;
    }
    for (var i = 0; i < keys.length; i++) { var k = keys[i]; if (c[k] >= 2) { c[k] -= 2; var ok = sets(c, needSets); c[k] += 2; if (ok) return true; } }
    return false;
  }
  function canWin(p, extra) { var h = S.hands[p].concat(extra ? [extra] : []); return h.length === 14 - 3 * S.melds[p].length && complete(h, 4 - S.melds[p].length); }
  function chows(h, t) { if (t[0] === 'z') return []; var s = t[0], n = +t[1], out = [], has = function (x) { return h.indexOf(s + x) > -1; };
    [[n - 2, n - 1], [n - 1, n + 1], [n + 1, n + 2]].forEach(function (o) { if (o[0] >= 1 && o[1] <= 9 && has(o[0]) && has(o[1])) out.push([s + o[0], s + o[1]]); }); return out; }

  var S, cfg;
  KC.register('mahjong', { title: 'Mahjong', mount: function (host) {
    var alive = true; cfg = { mode: 'bot', stake: 50, p2: 'Player 2' };
    try { Object.assign(cfg, JSON.parse(localStorage.getItem('ksan.lounge.mj') || '{}')); } catch (e) {}
    var WIND = ['E', 'S', 'W', 'N'];
    function human(p) { return p === 0 || (cfg.mode === 'hot2' && p === 2); }
    function name(p) { return p === 0 ? (cfg.mode === 'bot' ? 'You' : 'Player 1') : human(p) ? cfg.p2 : 'Bot ' + 'ABC'.charAt(p - 1); }
    function setup() {
      host.innerHTML = '<div class="vs-setup kc-felt mjx-felt"><h2>Mahjong</h2><p>Four players, 136 tiles. Build four sets and a pair. Claim discards for Pung, Kong, Chow or the win.</p>' +
        '<div class="kc-seg"><button type="button" data-m="bot">You + 3 bots</button><button type="button" data-m="hot2">2 players + 2 bots</button></div>' +
        '<label data-p2n>Player 2 name <input data-p2 maxlength="14" value="' + esc(cfg.p2) + '"></label><label data-stk>Base stake <input type="number" min="0" max="10000" step="10" data-stake value="' + cfg.stake + '"></label>' +
        '<p class="kc-fine">vs bots: you win stake × fan from each player; when a bot wins you pay stake, or stake × fan if your discard gave it the win.</p>' +
        '<details class="kc-info"><summary>Fan (points)</summary><div><p>Win 1 · self-drawn +1 · fully concealed +1 · all pungs +3 · half flush (one suit + honors) +3 · full flush +6 · each dragon pung +1 · your seat-wind pung +1. Capped at 8.</p></div></details>' +
        '<button type="button" class="kc-btn gold big" data-go>Build the wall</button></div>';
      function pick(m) { cfg.mode = m; host.querySelectorAll('[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === m); }); host.querySelector('[data-p2n]').hidden = m === 'bot'; host.querySelector('[data-stk]').hidden = m !== 'bot'; }
      host.querySelectorAll('[data-m]').forEach(function (b) { b.addEventListener('click', function () { pick(b.dataset.m); }); }); pick(cfg.mode);
      host.querySelector('[data-go]').addEventListener('click', function () { cfg.p2 = host.querySelector('[data-p2]').value.trim() || 'Player 2'; cfg.stake = cfg.mode === 'bot' ? Math.max(0, Math.min(10000, Math.round(+host.querySelector('[data-stake]').value || 0))) : 0; try { localStorage.setItem('ksan.lounge.mj', JSON.stringify(cfg)); } catch (e) {} deal(0); });
    }
    function deal(dealer) {
      KC.fair.round('mahjong', 26).then(function (rng) {
        var w = KC.cards.shuffle(wall(), rng);
        S = { wall: w, hands: [[], [], [], []], melds: [[], [], [], []], disc: [[], [], [], []], turn: dealer, dealer: dealer, phase: 'play', drawn: null, msg: '', last: null, claim: null, hidden: cfg.mode !== 'bot', concealed: [true, true, true, true] };
        for (var p = 0; p < 4; p++) S.hands[p] = sortT(w.splice(0, 13));
        S.wall = w; startTurn(dealer, true);
      });
    }
    function seat(p) { return WIND[(p - S.dealer + 4) % 4]; }
    function startTurn(p, draw1) {
      S.turn = p; S.claim = null;
      if (draw1) { if (S.wall.length <= 14) return drawGame(); S.drawn = S.wall.shift(); S.hands[p].push(S.drawn); }
      if (cfg.mode !== 'bot' && human(p)) S.hidden = true;
      render(); if (!human(p)) setTimeout(botTurn, 650 + Math.random() * 350);
    }
    function discard(p, t) {
      var i = S.hands[p].indexOf(t); if (i < 0) return; S.hands[p].splice(i, 1); sortT(S.hands[p]); S.disc[p].push(t); S.last = { p: p, t: t }; S.drawn = null; KC.sfx('card');
      S.msg = name(p) + ' discarded ' + tname(t) + '.';
      /* claims: win > pung/kong > chow (next player only) */
      var cl = [];
      for (var k = 1; k < 4; k++) { var q = (p + k) % 4, h = S.hands[q], n = h.filter(function (x) { return x === t; }).length;
        var c = { p: q, win: canWin(q, t), pung: n >= 2, kong: n >= 3, chow: k === 1 ? chows(h, t) : [] }; if (c.win || c.pung || c.chow.length) cl.push(c); }
      var hum = cl.filter(function (c) { return human(c.p); })[0];
      var botWin = cl.filter(function (c) { return !human(c.p) && c.win; })[0];
      if (botWin) return win(botWin.p, t, p);
      if (hum) { S.claim = hum; if (cfg.mode !== 'bot') S.hidden = S.claim.p !== S.turn; render(); return; }
      var botP = cl.filter(function (c) { return !human(c.p) && (c.kong || (c.pung && (t[0] === 'z' || Math.random() < .55))); })[0];
      if (botP) return claimSet(botP.p, t, botP.kong ? 'kong' : 'pung');
      var botC = cl.filter(function (c) { return !human(c.p) && c.chow.length && Math.random() < .35; })[0];
      if (botC) return claimSet(botC.p, t, 'chow', botC.chow[0]);
      setTimeout(function () { if (alive && S.phase === 'play') startTurn((p + 1) % 4, true); }, human((p + 1) % 4) ? 0 : 350);
    }
    function claimSet(q, t, kind, pair) {
      var h = S.hands[q], take = kind === 'chow' ? pair.slice() : (function () { var a = []; for (var i = 0; i < (kind === 'kong' ? 3 : 2); i++) a.push(t); return a; })();
      take.forEach(function (x) { h.splice(h.indexOf(x), 1); }); S.disc[S.last.p].pop();
      S.melds[q].push({ k: kind, t: sortT(take.concat([t])) }); S.concealed[q] = false; KC.sfx('chip');
      S.msg = name(q) + ' calls ' + kind.toUpperCase() + '!';
      S.turn = q; S.claim = null;
      if (kind === 'kong') { if (S.wall.length <= 14) return drawGame(); S.drawn = S.wall.pop(); h.push(S.drawn); }   /* replacement tile */
      if (cfg.mode !== 'bot' && human(q)) S.hidden = true;
      render(); if (!human(q)) setTimeout(botTurn, 600);
    }
    function concealedKong(p) { var c = count(S.hands[p]); return Object.keys(c).filter(function (k) { return c[k] === 4; }); }
    function doKong(p, t) { for (var i = 0; i < 4; i++) S.hands[p].splice(S.hands[p].indexOf(t), 1); S.melds[p].push({ k: 'kong', t: [t, t, t, t], hidden: true }); if (S.wall.length <= 14) return drawGame(); S.drawn = S.wall.pop(); S.hands[p].push(S.drawn); KC.sfx('chip'); render(); }
    function fan(p, self) {
      var all = S.hands[p].slice(); S.melds[p].forEach(function (m) { all = all.concat(m.t); });
      var f = 1, why = ['Win'];
      if (self) { f++; why.push('Self-drawn'); }
      if (S.concealed[p]) { f++; why.push('Concealed'); }
      var suits = {}; all.forEach(function (t) { suits[t[0]] = 1; }); var ns = Object.keys(suits).filter(function (s) { return s !== 'z'; });
      if (ns.length === 1 && !suits.z) { f += 6; why.push('Full flush'); } else if (ns.length === 1) { f += 3; why.push('Half flush'); }
      var c = count(all), pungs = Object.keys(c).filter(function (k) { return c[k] >= 3; });
      var exposedChow = S.melds[p].some(function (m) { return m.k === 'chow'; });
      if (!exposedChow && pungs.length >= 4) { f += 3; why.push('All pungs'); }
      pungs.forEach(function (k) { if (k === 'zC' || k === 'zF' || k === 'zP') { f++; why.push('Dragon pung'); } if (k === 'z' + seat(p)) { f++; why.push('Seat wind'); } });
      return { f: Math.min(8, f), why: why };
    }
    function win(p, t, from) {
      if (t != null && from != null) { S.disc[from].pop(); S.hands[p].push(t); }
      sortT(S.hands[p]); var self = from == null, F = fan(p, self);
      S.phase = 'over'; S.hidden = false; S.win = { p: p, fan: F, from: from };
      S.msg = '<b class="win">' + esc(name(p)) + ' MAHJONG!</b> ' + F.f + ' fan · ' + F.why.join(' · ') + (self ? ' (from the wall)' : ' (on ' + esc(name(from)) + '\'s discard)');
      if (cfg.stake) {
        if (p === 0) { KC.wallet.give(cfg.stake * F.f * 3, 'mahjong', null, F.f + ' fan'); KC.sfx('big'); KC.fx.burst(host.querySelector('.mjx'), F.f >= 4); }
        else { var owe = from === 0 ? cfg.stake * F.f : cfg.stake; KC.wallet.take(owe, 'mahjong', null, name(p) + ' won'); KC.sfx('lose'); }
      }
      KC.stats.record('mahjong', cfg.stake, p === 0 ? cfg.stake * F.f * 3 : 0, p === 0 ? 'win' : 'loss');
      render();
    }
    function drawGame() { S.phase = 'over'; S.hidden = false; S.win = null; S.msg = 'The wall is down to the last 14 tiles: a drawn hand. No payouts.'; render(); }
    /* ---- bot: win if possible, kong, then throw the least useful tile ---- */
    function useful(h, t) { if (t[0] === 'z') { var n = h.filter(function (x) { return x === t; }).length; return n >= 2 ? 6 : 0; }
      var s = t[0], v = +t[1], sc = 0; h.forEach(function (x) { if (x === t) sc += 3; else if (x[0] === s) { var d = Math.abs(+x[1] - v); if (d === 1) sc += 2; else if (d === 2) sc += 1; } }); return sc - (v === 1 || v === 9 ? .5 : 0) - 3; }
    function botTurn() {
      if (!alive || S.phase !== 'play' || human(S.turn)) return; var p = S.turn, h = S.hands[p];
      if (canWin(p)) return win(p);
      var ck = concealedKong(p); if (ck.length) { doKong(p, ck[0]); return setTimeout(botTurn, 400); }
      var worst = h.slice().sort(function (a, b) { return useful(h, a) - useful(h, b); })[0]; discard(p, worst);
    }
    /* ---- view ---- */
    function render() {
      if (!alive) return;
      var me = cfg.mode === 'bot' ? 0 : (S.claim && human(S.claim.p) ? S.claim.p : human(S.turn) ? S.turn : 0);
      var myTurn = S.phase === 'play' && S.turn === me && !S.claim && human(me), H = S.hands[me];
      var seatEl = function (p, pos) {
        return '<div class="mjx-seat ' + pos + (S.turn === p && S.phase === 'play' ? ' turn' : '') + '"><b>' + esc(name(p)) + ' <small>' + seat(p) + '</small></b>' +
          '<div class="mjx-concealed">' + (S.phase === 'over' ? S.hands[p].map(function (t) { return face(t, 'xs'); }).join('') : new Array(S.hands[p].length + 1).join('<span class="mjt back xs"></span>')) + '</div>' +
          '<div class="mjx-melds">' + S.melds[p].map(function (m) { return '<span class="mjx-m">' + m.t.map(function (t) { return m.hidden && S.phase !== 'over' ? '<span class="mjt back xs"></span>' : face(t, 'xs'); }).join('') + '</span>'; }).join('') + '</div></div>';
      };
      var others = [1, 2, 3].map(function (k) { return (me + k) % 4; });
      var h = '<div class="mjx kc-felt mjx-felt">' + seatEl(others[0], 'r') + seatEl(others[1], 't') + seatEl(others[2], 'l') +
        '<div class="mjx-table"><div class="mjx-wall"><b>' + Math.max(0, S.wall.length - 14) + '</b><small>tiles left</small></div><div class="mjx-pools">' + [0, 1, 2, 3].map(function (p) { return '<div class="mjx-pool"><small>' + esc(name(p)) + '</small>' + S.disc[p].map(function (t, i) { return face(t, 'xs' + (S.last && S.last.p === p && i === S.disc[p].length - 1 && S.phase === 'play' ? ' lastd' : '')); }).join('') + '</div>'; }).join('') + '</div></div>' +
        '<div class="kc-msg">' + (S.msg || '') + (S.phase === 'play' && !S.claim ? (myTurn ? ' <b>' + esc(name(me)) + '</b>, discard a tile.' : ' ' + esc(name(S.turn)) + ' is playing…') : '') + '</div>' +
        (S.claim && human(S.claim.p) ? '<div class="mjx-claim"><span>' + esc(name(S.claim.p)) + ': claim ' + face(S.last.t, 'sm') + '?</span>' + (S.claim.win ? '<button type="button" class="kc-btn gold" data-cl="win">Mahjong!</button>' : '') + (S.claim.kong ? '<button type="button" class="kc-btn" data-cl="kong">Kong</button>' : '') + (S.claim.pung ? '<button type="button" class="kc-btn" data-cl="pung">Pung</button>' : '') + S.claim.chow.map(function (c, i) { return '<button type="button" class="kc-btn" data-cl="chow" data-ci="' + i + '">Chow ' + c.map(function (t) { return t[1]; }).join('') + '</button>'; }).join('') + '<button type="button" class="kc-btn" data-cl="pass">Pass</button></div>' : '') +
        '<div class="mjx-me"><div class="mjx-melds">' + S.melds[me].map(function (m) { return '<span class="mjx-m">' + m.t.map(function (t) { return face(t, 'sm'); }).join('') + '</span>'; }).join('') + '</div>' +
        '<div class="mjx-hand">' + H.map(function (t, i) { return face(t, (S.drawn === t && i === H.lastIndexOf(t) && myTurn ? 'new ' : '') + (myTurn ? 'pick' : ''), 'data-t="' + t + '" role="button" tabindex="0"'); }).join('') + '</div></div>' +
        '<div class="kc-acts">' + (S.phase === 'over' ? '<button type="button" class="kc-btn gold" data-again>Next hand</button><button type="button" class="kc-btn" data-setup>Change players</button>' :
          (myTurn && canWin(me) ? '<button type="button" class="kc-btn gold" data-self>Mahjong! (self-drawn)</button>' : '') + (myTurn ? concealedKong(me).map(function (t) { return '<button type="button" class="kc-btn" data-kong="' + t + '">Kong ' + tname(t) + '</button>'; }).join('') : '') + '<button type="button" class="kc-btn" data-sort>Sort</button>') + '</div>' +
        (S.hidden && S.phase === 'play' ? '<div class="vs-cover"><b>Pass to ' + esc(name(S.claim ? S.claim.p : S.turn)) + '</b><span>Tiles are hidden until they\'re ready.</span><button type="button" class="kc-btn gold big" data-ready>Ready</button></div>' : '') + '</div>';
      host.innerHTML = h;
      var q = function (s) { return host.querySelector(s); }, on = function (s, f) { var e = q(s); if (e) e.addEventListener('click', f); };
      on('[data-ready]', function () { S.hidden = false; render(); });
      host.querySelectorAll('.mjx-hand [data-t]').forEach(function (el) { el.addEventListener('click', function () { if (myTurn) discard(me, el.dataset.t); }); });
      on('[data-self]', function () { win(me); });
      host.querySelectorAll('[data-kong]').forEach(function (b) { b.addEventListener('click', function () { doKong(me, b.dataset.kong); }); });
      on('[data-sort]', function () { sortT(S.hands[me]); render(); });
      host.querySelectorAll('[data-cl]').forEach(function (b) { b.addEventListener('click', function () {
        var c = S.claim, t = S.last.t, k = b.dataset.cl; S.claim = null;
        if (k === 'win') return win(c.p, t, S.last.p);
        if (k === 'pass') return startTurn((S.last.p + 1) % 4, true);
        claimSet(c.p, t, k, k === 'chow' ? c.chow[+b.dataset.ci] : null);
      }); });
      on('[data-again]', function () { deal((S.dealer + (S.win && S.win.p === S.dealer ? 0 : 1)) % 4); });
      on('[data-setup]', setup);
    }
    setup();
    return { unmount: function () { alive = false; } };
  } });
})();
