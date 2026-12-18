/* 1337© Lounge — Blackjack with the Lucky Lucky (777) side bet.
   House rules (posted on the felt): six decks, blackjack pays 3 to 2,
   dealer takes one card face up and draws the second after the players
   (no hole card), dealer hits soft 17, double on any two cards, double
   after split, split to four hands (aces get one card), surrender on the
   first two cards. If the dealer makes blackjack only original bets lose.
   Five seats: sit yourself, other players on this device, or bots.        */
(function () {
  'use strict';
  var KC = window.KC, esc = function (s) { return KC.esc(s); };
  var DECKS = 6, MIN = 25, MAX = 25000, SIDE_MAX = 1000;
  var LUCKY = [['Suited 7-7-7', 200], ['Suited 6-7-8', 100], ['7-7-7', 50], ['6-7-8', 25], ['Suited 21', 15], ['21', 3], ['20', 2], ['19', 2]];
  var BOTS = ['Gus', 'Mara', 'Lou', 'Priya', 'Dex', 'Nell'];

  function val(c) { return c.r > 10 ? 10 : c.r; }
  function total(cards) { var t = 0, a = 0; cards.forEach(function (c) { t += val(c); if (c.r === 1) a++; }); var soft = a > 0 && t + 10 <= 21; return { t: soft ? t + 10 : t, soft: soft }; }
  function isBJ(h) { return h.cards.length === 2 && total(h.cards).t === 21 && !h.fromSplit; }
  function lucky(c1, c2, up) {
    var cs = [c1, c2, up], rs = cs.map(function (c) { return c.r; }).sort(function (a, b) { return a - b; }), suited = cs[0].s === cs[1].s && cs[1].s === cs[2].s, t = total(cs).t;
    if (rs.join() === '7,7,7') return suited ? 0 : 2;
    if (rs.join() === '6,7,8') return suited ? 1 : 3;
    if (t === 21) return suited ? 4 : 5;
    if (t === 20) return 6; if (t === 19) return 7;
    return -1;
  }
  /* exact return of the Lucky Lucky paytable from a full six-deck shoe */
  function luckyReturn() {
    var n = DECKS * 52, cnt = {}, cards = [], k = 0, ret = 0;
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) cards.push({ r: r, s: s });
    for (var i = 0; i < 52; i++) for (var j = 0; j < 52; j++) for (var l = 0; l < 52; l++) {
      var a = cards[i], b = cards[j], c = cards[l], p = DECKS / n * ((i === j ? DECKS - 1 : DECKS) / (n - 1)) * (((l === i) + (l === j) ? DECKS - ((l === i) + (l === j)) : DECKS) / (n - 2));
      var w = lucky(a, b, c); if (w >= 0) ret += p * (LUCKY[w][1] + 1);
    }
    return ret;
  }
  /* basic strategy for these rules (H17, no hole card, DAS, surrender) */
  function strategy(h, up, canDouble, canSplit, canSurr) {
    var d = up.r === 1 ? 11 : val(up), T = total(h.cards), t = T.t, c = h.cards;
    if (canSplit && val(c[0]) === val(c[1])) {
      var p = val(c[0]);
      if (p === 11 || c[0].r === 1 || p === 8) return d === 11 && p === 8 ? 'hit' : 'split';
      if (p === 9 && [7, 10, 11].indexOf(d) < 0) return 'split';
      if ((p === 7 || p === 3 || p === 2) && d <= 7) return 'split';
      if (p === 6 && d <= 6) return 'split';
      if (p === 4 && (d === 5 || d === 6)) return 'split';
    }
    if (canSurr && !T.soft && ((t === 16 && d >= 9) || (t === 15 && d >= 10))) return 'surrender';
    if (T.soft) {
      if (t >= 19) return t === 19 && d === 6 && canDouble ? 'double' : 'stand';
      if (t === 18) return d <= 6 && canDouble && d >= 2 ? 'double' : d <= 8 ? 'stand' : 'hit';
      if (canDouble && ((t >= 15 && d >= 4 && d <= 6) || (t >= 13 && d >= 5 && d <= 6))) return 'double';
      return 'hit';
    }
    if (t >= 17) return 'stand';
    if (t >= 13) return d <= 6 ? 'stand' : 'hit';
    if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
    if (t === 11) return canDouble ? 'double' : 'hit';
    if (t === 10) return canDouble && d <= 9 ? 'double' : 'hit';
    if (t === 9) return canDouble && d >= 3 && d <= 6 ? 'double' : 'hit';
    return 'hit';
  }

  KC.stats.theory.blackjack = '≈99.4% (main bet, perfect basic strategy)';
  KC.fair.verifiers['blackjack-shoe'] = function (rng) { var s = KC.cards.shuffle(KC.cards.shoe(DECKS), rng); return 'shoe begins (first card burned): ' + s.slice(0, 14).map(KC.cards.name).join(' '); };

  KC.register('blackjack', { title: 'Blackjack', mount: function (host) {
    var shoe = null, pos = 0, cut = 0, phase = 'bet', dealer = [], act = null, alive = true, history = [], shoeNonce = null, luckyRTP = null;
    var seats = [0, 1, 2, 3, 4].map(function (i) { return { i: i, who: i === 2 ? KC.wallet.current().id : null, bot: null, book: KC.bet.Book('blackjack', MAX), hands: [], msg: '' }; });
    seats.forEach(function (s) { s.book.pid = s.who; });
    host.innerHTML = '<div class="bj kc-felt">' +
      '<div class="bj-top"><div class="kc-shoe" data-shoe title="Shoe"><i></i><span data-left></span></div><div class="bj-dealer"><small>Dealer</small><div class="kc-hand" data-dealer></div><b class="kc-total" data-dt></b></div><div class="kc-discard" data-discard><span data-used></span></div></div>' +
      '<p class="bj-rules">Blackjack pays 3 to 2 · Dealer draws to 16 and on soft 17 · <span>Lucky Lucky pays up to 200 to 1</span></p>' +
      '<div class="bj-seats" data-seats></div>' +
      '<div class="kc-msg" data-msg aria-live="polite"></div>' +
      '<div class="kc-bar"><div data-rack></div><div class="kc-acts" data-acts></div></div>' +
      '<details class="kc-info"><summary>Rules, paytable &amp; stats</summary><div class="kc-infogrid"><div><h4>Lucky Lucky</h4><p class="kc-fine">Your first two cards plus the dealer\'s up card.</p><table class="kc-pay">' + LUCKY.map(function (l) { return '<tr><td>' + l[0] + '</td><td>' + l[1] + ' to 1</td></tr>'; }).join('') + '</table><p class="kc-fine" data-lrtp>Calculating return…</p></div><div><h4>House rules</h4><ul class="kc-fine"><li>6 decks, shuffled from the committed seed; reshuffle at the cut card (about 75%).</li><li>No hole card: the dealer\'s second card comes after all players act. If it makes blackjack, only original bets lose; doubles and splits are refunded.</li><li>Dealer hits soft 17. Double any two cards, double after split, split to 4 hands, split aces get one card.</li><li>Surrender your first two cards for half your bet back.</li><li>Table limits ' + KC.wallet.fmt(MIN) + ' – ' + KC.wallet.fmt(MAX) + ' · side bet up to ' + KC.wallet.fmt(SIDE_MAX) + '.</li></ul><p class="kc-fine">Keys: <kbd>H</kbd> hit · <kbd>S</kbd> stand · <kbd>D</kbd> double · <kbd>P</kbd> split · <kbd>R</kbd> surrender · <kbd>Space</kbd> deal</p></div><div data-st></div></div></details></div>';
    var $ = function (s) { return host.querySelector(s); };
    KC.bet.rack($('[data-rack]'), { min: MIN });
    setTimeout(function () { if (!alive) return; luckyRTP = luckyReturn(); $('[data-lrtp]').textContent = 'Return on this paytable with six decks: ' + KC.stats.pct(luckyRTP) + ' (house edge ' + KC.stats.pct(1 - luckyRTP) + '), calculated exactly.'; }, 400);

    function seatName(s) { if (s.bot) return s.bot + ' (bot)'; var p = s.who && KC.wallet.get(s.who); return p ? p.name : ''; }
    function drawSeats() {
      $('[data-seats]').innerHTML = seats.map(function (s) {
        var taken = s.who || s.bot, p = s.who && KC.wallet.get(s.who), actHand = act && act.s === s ? act.h : -1;
        var hands = s.hands.map(function (h, hi) { var T = total(h.cards); return '<div class="bj-hand' + (hi === actHand ? ' act' : '') + (h.res ? ' r-' + h.res : '') + '"><div class="kc-hand">' + h.cards.map(function (c) { return KC.cards.html(c); }).join('') + '</div>' + (h.cards.length ? '<b class="kc-total">' + (isBJ(h) ? 'BJ' : (T.soft && T.t < 21 && !h.res && phase === 'play' ? (T.t - 10) + '/' : '') + T.t) + '</b>' : '') + (h.bet ? '<div class="bj-hbet">' + KC.bet.stack(h.bet) + '</div>' : '') + (h.res ? '<span class="bj-res">' + h.resText + '</span>' : '') + '</div>'; }).join('');
        return '<div class="bj-seat' + (taken ? '' : ' empty') + (act && act.s === s ? ' turn' : '') + '" data-seat="' + s.i + '">' +
          '<div class="bj-hands">' + hands + '</div>' +
          '<div class="bj-spots"><button type="button" class="kc-spot side" data-side="' + s.i + '" title="Lucky Lucky side bet"' + (taken && !s.bot && phase === 'bet' ? '' : ' disabled') + '><span>LUCKY<br>LUCKY</span>' + KC.bet.stack(s.book.get('lucky')) + '</button>' +
          '<button type="button" class="kc-spot main" data-main="' + s.i + '"' + (taken && !s.bot && phase === 'bet' ? '' : ' disabled') + '>' + (s.book.get('main') || (s.bot && s.hands[0]) ? KC.bet.stack(s.book.get('main') || (s.hands[0] && s.hands[0].bet) || 0) : '<span>BET</span>') + '</button></div>' +
          '<button type="button" class="bj-name" data-sit="' + s.i + '"' + (phase !== 'bet' ? ' disabled' : '') + '>' + (taken ? '<b>' + esc(seatName(s)) + '</b>' + (p ? '<small>' + KC.wallet.fmt(p.balance) + '</small>' : '') : '<span>Take seat</span>') + '</button>' +
          (s.msg ? '<span class="bj-smsg">' + esc(s.msg) + '</span>' : '') + '</div>';
      }).join('');
      host.querySelectorAll('[data-main]').forEach(function (b) { b.addEventListener('click', function () { var s = seats[+b.dataset.main]; if (s.book.add('main')) { drawSeats(); KC.fx.chip(host.querySelector('[data-main="' + s.i + '"] .kc-stack')); } }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); var s = seats[+b.dataset.main]; delete s.book.bets.main; drawSeats(); }); });
      host.querySelectorAll('[data-side]').forEach(function (b) { b.addEventListener('click', function () { var s = seats[+b.dataset.side]; if (s.book.get('lucky') + KC.bet.value() > SIDE_MAX) return KC.toast('Side bet maximum is ' + KC.wallet.fmt(SIDE_MAX)); if (s.book.add('lucky')) drawSeats(); }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); delete seats[+b.dataset.side].book.bets.lucky; drawSeats(); }); });
      host.querySelectorAll('[data-sit]').forEach(function (b) { b.addEventListener('click', function () { sitMenu(seats[+b.dataset.sit], b); }); });
    }
    function sitMenu(s, anchor) {
      var opts = KC.wallet.players().filter(function (p) { return !seats.some(function (x) { return x.who === p.id && x !== s; }); }).map(function (p) { return ['p:' + p.id, 'Seat ' + p.name]; });
      opts.push(['bot', 'Seat a bot']); if (s.who || s.bot) opts.push(['leave', 'Leave seat']);
      var m = document.createElement('div'); m.className = 'kc-pop'; m.innerHTML = opts.map(function (o) { return '<button type="button" data-o="' + o[0] + '">' + esc(o[1]) + '</button>'; }).join('');
      anchor.parentNode.appendChild(m);
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-o]'); if (!b) return; var o = b.dataset.o; s.book.clear(); s.hands = []; if (o === 'leave') { s.who = null; s.bot = null; } else if (o === 'bot') { s.who = null; s.bot = BOTS.filter(function (n) { return !seats.some(function (x) { return x.bot === n; }); })[0] || 'Bot'; } else { s.bot = null; s.who = o.slice(2); } s.book.pid = s.who; m.remove(); drawSeats(); });
      setTimeout(function () { document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }); }, 0);
    }
    function msg(t) { $('[data-msg]').innerHTML = t || ''; }
    function drawDealer() { $('[data-dealer]').innerHTML = dealer.map(function (c) { return KC.cards.html(c); }).join(''); var T = total(dealer); $('[data-dt]').textContent = dealer.length ? (dealer.length === 2 && T.t === 21 ? 'Blackjack' : (T.soft && T.t < 21 ? (T.t - 10) + '/' : '') + T.t) : ''; drawShoe(); }
    function drawShoe() { $('[data-left]').textContent = shoe ? (shoe.length - pos) + ' cards' : 'new shoe'; $('[data-used]').textContent = shoe ? pos + ' used' : ''; }
    function acts() {
      var el = $('[data-acts]');
      if (phase === 'bet') { el.innerHTML = '<button type="button" class="kc-btn" data-a="clear">Clear</button><button type="button" class="kc-btn" data-a="rebet">Rebet</button><button type="button" class="kc-btn gold big" data-a="deal">Deal</button>'; }
      else if (phase === 'play' && act && !act.s.bot) { var h = act.s.hands[act.h], o = options(act.s, h); el.innerHTML = [['hit', 'Hit', 1], ['stand', 'Stand', 1], ['double', 'Double', o.d], ['split', 'Split', o.p], ['surrender', 'Surrender', o.r]].map(function (b) { return '<button type="button" class="kc-btn' + (b[0] === 'hit' || b[0] === 'stand' ? ' gold' : '') + '" data-a="' + b[0] + '"' + (b[2] ? '' : ' disabled') + '>' + b[1] + '</button>'; }).join('') + (o.hint ? '<span class="kc-hint">Basic strategy: <b>' + o.hint + '</b></span>' : ''); }
      else el.innerHTML = '';
      el.querySelectorAll('[data-a]').forEach(function (b) { b.addEventListener('click', function () { action(b.dataset.a); }); });
    }
    function options(s, h) {
      var p = s.who && KC.wallet.get(s.who), first = h.cards.length === 2 && !h.done, cash = p ? p.balance : 1e12;
      var d = first && !h.splitAces && cash >= h.bet, sp = first && s.hands.length < 4 && val(h.cards[0]) === val(h.cards[1]) && !h.splitAces && cash >= h.bet, r = first && !h.fromSplit && s.hands.length === 1;
      return { d: d, p: sp, r: r, hint: dealer[0] ? strategy(h, dealer[0], d, sp, r) : '' };
    }
    function draw() { var c = shoe[pos++]; return c; }
    function addCard(arr, sel, i) { var c = draw(); arr.push(c); return c; }

    function action(a) {
      if (a === 'clear') { seats.forEach(function (s) { s.book.clear(); }); drawSeats(); return; }
      if (a === 'rebet') { seats.forEach(function (s) { if (s.who) s.book.rebet(); }); drawSeats(); return; }
      if (a === 'deal') return deal();
      if (phase !== 'play' || !act) return;
      var s = act.s, h = s.hands[act.h], o = options(s, h);
      if (a === 'double' && !o.d || a === 'split' && !o.p || a === 'surrender' && !o.r) return;
      play(s, h, a);
    }
    function play(s, h, a) {
      KC.sfx('card');
      if (a === 'hit') { h.cards.push(draw()); var t = total(h.cards).t; if (t >= 21) h.done = true; }
      else if (a === 'stand') h.done = true;
      else if (a === 'double') { if (s.who && !KC.wallet.take(h.bet, 'blackjack', s.who, 'double')) return; h.extra = (h.extra || 0) + h.bet; h.bet *= 2; h.doubled = true; h.cards.push(draw()); h.done = true; }
      else if (a === 'split') {
        if (s.who && !KC.wallet.take(h.bet, 'blackjack', s.who, 'split')) return;
        var aces = h.cards[0].r === 1, nh = { cards: [h.cards.pop()], bet: h.bet, fromSplit: true, splitAces: aces, extra: h.bet };
        h.fromSplit = true; h.splitAces = aces; s.hands.splice(act.h + 1, 0, nh);
        h.cards.push(draw()); nh.cards.push(draw());
        if (aces) { h.done = true; nh.done = true; }
      } else if (a === 'surrender') { h.surrendered = true; h.done = true; }
      drawSeats(); setTimeout(next, KC.still ? 0 : 260);
    }
    function next() {
      if (!alive) return;
      /* find the next hand that still needs a decision */
      for (var si = 0; si < seats.length; si++) {
        var s = seats[si]; for (var hi = 0; hi < s.hands.length; hi++) { var h = s.hands[hi]; if (!h.done && total(h.cards).t < 21) { act = { s: s, h: hi }; drawSeats(); acts(); msg(s.bot ? esc(s.bot) + ' is thinking…' : esc(seatName(s)) + (s.hands.length > 1 ? ' · hand ' + (hi + 1) : '') + ', your move'); if (s.bot) setTimeout(function () { if (!alive || !act) return; var o = options(act.s, act.s.hands[act.h]); play(act.s, act.s.hands[act.h], strategy(act.s.hands[act.h], dealer[0], o.d, o.p, o.r)); }, KC.still ? 0 : 650); return; } if (!h.done) h.done = true; } }
      act = null; dealerPlay();
    }
    function dealerPlay() {
      phase = 'dealer'; acts(); drawSeats();
      var live = seats.some(function (s) { return s.hands.some(function (h) { return !h.surrendered && total(h.cards).t <= 21 && !isBJ(h); }); });
      (function step() {
        if (!alive) return;
        var T = total(dealer);
        var must = dealer.length < 2 || (live && (T.t < 17 || (T.t === 17 && T.soft)));
        if (must) { dealer.push(draw()); KC.sfx('card'); drawDealer(); var cs = host.querySelectorAll('[data-dealer] .kc-c'); KC.fx.deal(cs[cs.length - 1], $('[data-shoe]')); setTimeout(step, KC.still ? 0 : 520); }
        else settle();
      })();
    }
    function settle() {
      var D = total(dealer), dBJ = dealer.length === 2 && D.t === 21, bust = D.t > 21;
      var summary = {};
      seats.forEach(function (s) {
        if (!s.hands.length) return;
        var paid = 0, staked = 0, p = s.who;
        s.hands.forEach(function (h) {
          staked += h.bet; var T = total(h.cards), ret = 0;
          if (h.surrendered) { ret = h.bet / 2; h.res = 'lose'; h.resText = 'Surrender'; }
          else if (dBJ) { if (isBJ(h)) { ret = h.bet; h.res = 'push'; h.resText = 'Push'; } else { ret = h.extra || 0; h.res = 'lose'; h.resText = 'Dealer BJ'; } }
          else if (isBJ(h)) { ret = h.bet * 2.5; h.res = 'win'; h.resText = 'Blackjack 3:2'; }
          else if (T.t > 21) { h.res = 'lose'; h.resText = 'Bust'; }
          else if (bust || T.t > D.t) { ret = h.bet * 2; h.res = 'win'; h.resText = 'Win'; }
          else if (T.t === D.t) { ret = h.bet; h.res = 'push'; h.resText = 'Push'; }
          else { h.res = 'lose'; h.resText = 'Lose'; }
          paid += ret;
        });
        if (p && paid) KC.wallet.give(paid, 'blackjack', p, 'blackjack', staked);
        if (p) { KC.stats.record('blackjack', staked, paid, dBJ ? 'dealer BJ' : bust ? 'dealer bust' : 'dealer ' + D.t); summary[p] = (summary[p] || 0) + paid - staked; }
      });
      history.unshift(dBJ ? 'BJ' : bust ? 'Bust' : D.t); history = history.slice(0, 16);
      phase = 'bet'; seats.forEach(function (s) { s.book.clear(); }); drawSeats(); drawDealer();
      var me = KC.wallet.current().id, net = summary[me];
      msg((bust ? 'Dealer busts. ' : dBJ ? 'Dealer blackjack. ' : 'Dealer ' + D.t + '. ') + (net != null ? (net > 0 ? '<b class="win">You win ' + KC.wallet.fmt(net) + '</b>' : net < 0 ? 'You lose ' + KC.wallet.fmt(-net) : 'Push') : '') + ' · <span class="kc-dim">Place bets for the next hand.</span>');
      if (net > 0) { KC.sfx(net >= 1000 ? 'big' : 'win'); KC.fx.burst(host.querySelector('.bj'), net >= 2500); }
      acts(); $('[data-st]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('blackjack', '<p class="kc-fine">Dealer results: ' + history.join(' · ') + '</p>');
    }
    function deal() {
      if (phase !== 'bet') return;
      var playing = seats.filter(function (s) { return (s.who && s.book.get('main') >= MIN) || s.bot; });
      var shortSeat = seats.filter(function (s) { return s.who && s.book.get('lucky') && !s.book.get('main'); })[0];
      if (shortSeat) return KC.toast('Lucky Lucky needs a main bet too');
      if (!playing.some(function (s) { return s.who; })) return KC.toast('Place a bet of at least ' + KC.wallet.fmt(MIN) + ' (click a BET circle)');
      /* take stakes up front */
      for (var i = 0; i < playing.length; i++) { var s = playing[i]; if (!s.who) continue; var t = s.book.total(); if (KC.wallet.balance(s.who) < t) return KC.toast(seatName(s) + ' is short of chips'); }
      phase = 'deal'; acts();
      playing.forEach(function (s) { s.msg = ''; if (s.who) { KC.wallet.take(s.book.total(), 'blackjack', s.who, 'bet'); s.book.remember(); } });
      var needShoe = !shoe || pos >= cut;
      (needShoe ? KC.fair.round('blackjack-shoe', KC.cards.shoeBlocks(DECKS)).then(function (rng) { shoe = KC.cards.shuffle(KC.cards.shoe(DECKS), rng); pos = 1; cut = Math.floor(shoe.length * (.72 + .06 * rng.float())); shoeNonce = rng.nonce; KC.toast('New shoe shuffled · round #' + rng.nonce + ' on the committed seed'); }) : Promise.resolve()).then(function () {
        if (!alive) return;
        dealer = []; seats.forEach(function (s) { s.hands = []; });
        playing.forEach(function (s) { var bet = s.who ? s.book.get('main') : [25, 50, 100, 200][Math.floor(Math.random() * 4)]; s.hands = [{ cards: [], bet: bet }]; s.side = s.who ? s.book.get('lucky') : 0; });
        /* first card to each seat, dealer up card, second card to each seat */
        var order = []; playing.forEach(function (s) { order.push(s); }); order.push('D'); playing.forEach(function (s) { order.push(s); });
        var k = 0;
        (function step() {
          if (!alive) return;
          if (k >= order.length) return afterDeal();
          var o = order[k++]; if (o === 'D') { dealer.push(draw()); drawDealer(); KC.fx.deal(host.querySelector('[data-dealer] .kc-c:last-child'), $('[data-shoe]')); }
          else { o.hands[0].cards.push(draw()); drawSeats(); var cs = host.querySelectorAll('[data-seat="' + o.i + '"] .kc-c'); KC.fx.deal(cs[cs.length - 1], $('[data-shoe]')); }
          KC.sfx('card'); setTimeout(step, KC.still ? 0 : 240);
        })();
      });
    }
    function afterDeal() {
      /* Lucky Lucky settles now */
      seats.forEach(function (s) {
        if (!s.side || !s.hands[0]) return;
        var w = lucky(s.hands[0].cards[0], s.hands[0].cards[1], dealer[0]), ret = w >= 0 ? s.side * (LUCKY[w][1] + 1) : 0;
        if (ret) { KC.wallet.give(ret, 'blackjack', s.who, 'Lucky Lucky ' + LUCKY[w][0], s.side); s.msg = 'Lucky Lucky: ' + LUCKY[w][0] + ' pays ' + LUCKY[w][1] + ' to 1'; KC.sfx(LUCKY[w][1] >= 25 ? 'big' : 'win'); if (LUCKY[w][1] >= 25) KC.fx.burst(host.querySelector('.bj'), true); }
        else s.msg = 'Lucky Lucky lost';
        KC.stats.record('blackjack-lucky', s.side, ret, w >= 0 ? LUCKY[w][0] : 'none');
      });
      seats.forEach(function (s) { s.hands.forEach(function (h) { if (isBJ(h)) h.done = true; }); });
      phase = 'play'; next();
    }
    function key(e) {
      if (/input|textarea|select/i.test(e.target.tagName) || !host.isConnected) return;
      var k = e.key.toLowerCase(), m = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' }[k];
      if (m && phase === 'play') { e.preventDefault(); action(m); } else if (e.key === ' ' && phase === 'bet') { e.preventDefault(); deal(); }
    }
    document.addEventListener('keydown', key);
    drawSeats(); drawDealer(); acts(); msg('Click <b>BET</b> to place chips (right-click to remove), add <b>Lucky Lucky</b> if you like, then <b>Deal</b>. Click a seat\'s name to seat other players or bots.');
    $('[data-st]').innerHTML = '<h4>Session</h4>' + KC.stats.panel('blackjack');
    return { unmount: function () { alive = false; document.removeEventListener('keydown', key); } };
  } });
})();
