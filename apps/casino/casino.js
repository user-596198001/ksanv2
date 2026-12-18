/* =====================================================================
   1337© Lounge — the shell.
   - Provably fair randomness: every result comes from
     HMAC-SHA256(serverSeed, clientSeed:nonce:cursor). The SHA-256 hash of
     the server seed is shown BEFORE you bet; revealing the seed later lets
     anyone recompute every result. Bets never feed into the randomness.
   - Lobby, routing (#blackjack, #baccarat, #roulette, #slots, #plinko),
     player switcher, fairness drawer, stats and leaderboard.
   Play money only. Nothing can be bought or cashed out.
   ===================================================================== */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  var $ = function (s, el) { return (el || document).querySelector(s); }, $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  KC.esc = esc;

  /* ------------------------------------------------------------ provably fair RNG */
  var FK = 'ksan.casino.fair', enc = new TextEncoder(), subtle = window.crypto && crypto.subtle;
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function randHex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a); }
  function sha256(s) { return subtle.digest('SHA-256', enc.encode(s)).then(hex); }
  var keyCache = {};
  function hmac(keyHex, msg) {
    var k = keyCache[keyHex] || (keyCache[keyHex] = subtle.importKey('raw', enc.encode(keyHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']));
    return k.then(function (key) { return subtle.sign('HMAC', key, enc.encode(msg)); }).then(function (b) { return new Uint8Array(b); });
  }
  var F; try { F = JSON.parse(localStorage.getItem(FK) || 'null'); } catch (e) {}
  function saveF() { try { localStorage.setItem(FK, JSON.stringify(F)); } catch (e) {} }
  var ready = (function init() {
    if (!subtle) return Promise.resolve(false);
    if (F && F.server && F.hash) return Promise.resolve(true);
    F = { server: randHex(32), client: randHex(8), nonce: 0, revealed: [], log: [] };
    return sha256(F.server).then(function (h) { F.hash = h; saveF(); return true; });
  })();
  /* a deterministic stream of uniform numbers for one round */
  function makeStream(server, client, nonce, blocks) {
    var jobs = []; for (var i = 0; i < blocks; i++) jobs.push(hmac(server, client + ':' + nonce + ':' + i));
    return Promise.all(jobs).then(function (bs) {
      var words = []; bs.forEach(function (b) { for (var j = 0; j < 32; j += 4) words.push(((b[j] << 24) >>> 0) + (b[j + 1] << 16) + (b[j + 2] << 8) + b[j + 3]); });
      var p = 0;
      function u32() { if (p >= words.length) { /* extend deterministically */ var x = words[p % words.length] ^ (p * 2654435761 >>> 0); p++; return x >>> 0; } return words[p++]; }
      return {
        float: function () { return u32() / 4294967296; },
        /* unbiased integer in [0, n) by rejection sampling */
        int: function (n) { var lim = Math.floor(4294967296 / n) * n, x; do { x = u32(); } while (x >= lim); return x % n; },
        used: function () { return p; },
      };
    });
  }
  KC.fair = {
    ready: ready,
    state: function () { return F; },
    /* next round's numbers: blocks × 8 values are precomputed */
    round: function (game, blocks) {
      return ready.then(function (ok) {
        if (!ok) { return { float: function () { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }, int: function (n) { var a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do { crypto.getRandomValues(a); } while (a[0] >= lim); return a[0] % n; }, unverified: true }; }
        var nonce = ++F.nonce; F.log.unshift({ n: nonce, g: game, t: Date.now(), h: F.hash, b: blocks || 4 }); F.log = F.log.slice(0, 400); saveF(); drawFair();
        return makeStream(F.server, F.client, nonce, blocks || 4).then(function (s) { s.nonce = nonce; return s; });
      });
    },
    stream: makeStream,
    /* reveal the current seed, start a new one */
    rotate: function (client) {
      return ready.then(function () {
        F.revealed.unshift({ server: F.server, hash: F.hash, client: F.client, last: F.nonce, t: Date.now() }); F.revealed = F.revealed.slice(0, 30);
        F.server = randHex(32); F.client = client ? String(client).slice(0, 32) : F.client; F.nonce = 0;
        return sha256(F.server).then(function (h) { F.hash = h; saveF(); drawFair(); });
      });
    },
    sha256: sha256,
    verifiers: {},
  };

  /* ------------------------------------------------------------ cards */
  var SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  KC.cards = {
    shoe: function (decks) { var a = []; for (var d = 0; d < decks; d++) for (var s = 0; s < 4; s++) for (var r = 0; r < 13; r++) a.push({ r: r + 1, s: s }); return a; },
    /* Fisher–Yates with the fair stream: the order is fixed by the committed seed */
    shuffle: function (a, rng) { for (var i = a.length - 1; i > 0; i--) { var j = rng.int(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    name: function (c) { return RANKS[c.r - 1] + SUITS[c.s]; },
    html: function (c, down, cls) {
      if (down || !c) return '<span class="kc-c down ' + (cls || '') + '"><i></i></span>';
      var red = c.s === 1 || c.s === 2, R = RANKS[c.r - 1], S = SUITS[c.s];
      return '<span class="kc-c ' + (red ? 'red ' : '') + (cls || '') + '" aria-label="' + R + ' of ' + ['spades', 'hearts', 'diamonds', 'clubs'][c.s] + '"><b>' + R + '<i>' + S + '</i></b><em>' + (c.r > 10 ? '<u>' + R + '</u>' : S) + '</em><b class="bt">' + R + '<i>' + S + '</i></b></span>';
    },
    shoeBlocks: function (decks) { return Math.ceil(decks * 52 * 1.2 / 8) + 4; },
  };

  /* ------------------------------------------------------------ shell */
  var GAMES = {}, ORDER = [];
  KC.register = function (id, def) { GAMES[id] = def; ORDER.push(id); };
  KC.toast = function (t, kind) { var n = document.createElement('div'); n.className = 'kc-toast ' + (kind || ''); n.textContent = t; $('[data-toasts]').appendChild(n); setTimeout(function () { n.classList.add('out'); setTimeout(function () { n.remove(); }, 300); }, 2400); };
  var stage, cur = null, curId = '';

  function header() {
    var p = KC.wallet.current();
    $('[data-who]').innerHTML = '<span class="kc-av">' + esc(p.name.charAt(0).toUpperCase()) + '</span><b>' + esc(p.name) + '</b>';
    var bal = $('[data-bal]'), old = +bal.dataset.v || p.balance; KC.fx.count(bal, old, p.balance); bal.dataset.v = p.balance;
    $('[data-low]').hidden = p.balance >= 25;
    $('[data-mute]').textContent = KC.sfx.muted() ? '🔇' : '🔊';
  }
  KC.wallet.on(header);

  var cards, card;
  function lobby() {
    cards = [
      ['blackjack', 'Blackjack', 'Lucky Lucky 777 side bet · five seats · 3 to 2', 'bj'],
      ['baccarat', 'EZ Baccarat', 'No commission · Dragon 7 & Panda 8', 'bac'],
      ['roulette', 'Roulette', 'Single-zero European or double-zero American', 'rou'],
      ['slots', 'Flight Deck Slots', '3 reels · 5 lines · 96.5% return, computed', 'slo'],
      ['plinko', 'Plinko', '8–16 rows · three risk levels', 'pli'],
      ['tongits', 'Tongits', 'Filipino 3-player rummy · vs bots or pass & play', 'tg', 'h2h'],
      ['mahjong', 'Mahjong', 'Pung, Chow, Kong, Mahjong · 4 seats', 'mjx', 'h2h'],
      ['dominoes', 'Dominoes', 'Double-six draw game · first to 100', 'dm', 'h2h'],
      ['pet', 'Byte', 'Hatch it, feed it, raise it. Real-time pocket pet', 'pet', 'room'],
    ];
    card = function (c, i) { var s = KC.stats.get(c[0]); return '<a class="kc-card g-' + c[3] + '" href="#' + c[0] + '" style="--i:' + i + '"><span class="kc-art" aria-hidden="true"></span><b>' + c[1] + '</b><small>' + c[2] + '</small><em>' + (s.rounds ? s.rounds.toLocaleString() + ' played' : 'Play') + ' →</em></a>'; }
    stage.innerHTML = '<section class="kc-lobby"><header class="kc-hero"><span class="kc-k">members only · est. 2026</span><h1><span class="wm"><b>1337</b><sup><b>©</b></sup>&thinsp;Lounge</span></h1><p>Casino tables, head-to-head card and tile games, and a pet to look after. One bankroll, and no house tricks: every shuffle, deal, spin and drop is committed before you play and can be checked afterwards.</p></header>' +
      bladesHtml() +
      '<div class="kc-strip"><div><b>Provably fair</b><span>Seed hash shown before every bet, seed revealed on request.</span></div><div><b>Real odds</b><span>Standard rules and paytables; return figures are calculated, not claimed.</span></div><div><b>Play money</b><span>Chips have no cash value and can\'t be bought or cashed out.</span></div></div></section>';
  }
  /* Blade lobby: three category blades that slide sideways, like a console dashboard.
     Switch with the tabs, ← / → (or Q / E), or a swipe. Only transform/opacity animate. */
  var BLADES = [['floor', 'Casino floor', 'Tables and machines', function (c) { return !c[4]; }], ['h2h', 'Head to head', 'vs bots, or pass & play on one device', function (c) { return c[4] === 'h2h'; }], ['room', 'Gaming room', 'Something to look after', function (c) { return c[4] === 'room'; }]];
  function bladeIdx() { var v = 0; try { v = +sessionStorage.getItem('kc.blade') || 0; } catch (e) {} return Math.max(0, Math.min(BLADES.length - 1, v)); }
  function bladesHtml() {
    var k = bladeIdx();
    return '<nav class="kc-blades" role="tablist" aria-label="Lounge sections">' + BLADES.map(function (b, i) { return '<button type="button" role="tab" data-blade="' + i + '" aria-selected="' + (i === k) + '" style="--b:' + i + '"><span>' + b[1] + '</span></button>'; }).join('') + '<i class="kc-bl-hint" aria-hidden="true">◀ Q · E ▶</i></nav>' +
      '<div class="kc-bladeview" data-bview><div class="kc-bladetrack" data-btrack style="--k:' + k + '">' + BLADES.map(function (b, i) { return '<section class="kc-blade" role="tabpanel" aria-label="' + b[1] + '"' + (i === k ? '' : ' aria-hidden="true"') + '><p class="kc-bl-sub">' + b[2] + '</p><div class="kc-games">' + cards.filter(b[3]).map(card).join('') + '</div></section>'; }).join('') + '</div></div>';
  }
  function bladeGo(i) {
    var t = $('[data-btrack]'); if (!t) return; i = (i + BLADES.length) % BLADES.length;
    t.style.setProperty('--k', i); try { sessionStorage.setItem('kc.blade', i); } catch (e) {}
    $$('[data-blade]').forEach(function (b) { b.setAttribute('aria-selected', String(+b.dataset.blade === i)); });
    $$('.kc-blade').forEach(function (p, j) { if (j === i) p.removeAttribute('aria-hidden'); else p.setAttribute('aria-hidden', 'true'); });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-blade]'); if (b) bladeGo(+b.dataset.blade); });
  document.addEventListener('keydown', function (e) {
    if (!$('[data-btrack]') || e.target.closest('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.kc-drawer.open, dialog[open]')) return;
    var k = e.key.toLowerCase(), cur = +getComputedStyle($('[data-btrack]')).getPropertyValue('--k') || 0;
    if (k === 'arrowright' || k === 'e') { bladeGo(cur + 1); e.preventDefault(); } else if (k === 'arrowleft' || k === 'q') { bladeGo(cur - 1); e.preventDefault(); }
  });
  (function () { var sx = null; document.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('[data-bview]') && e.pointerType !== 'mouse') sx = e.clientX; }, { passive: true }); document.addEventListener('pointerup', function (e) { if (sx == null) return; var dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 60) { var cur = +getComputedStyle($('[data-btrack]')).getPropertyValue('--k') || 0; bladeGo(cur + (dx < 0 ? 1 : -1)); } }, { passive: true }); })();
  function route() {
    var id = location.hash.slice(1).split('?')[0];
    if (cur && cur.unmount) try { cur.unmount(); } catch (e) {}
    cur = null; curId = id;
    $$('[data-nav]').forEach(function (a) { a.classList.toggle('on', a.dataset.nav === (GAMES[id] ? id : 'lobby')); });
    if (!GAMES[id]) { lobby(); document.title = '1337© Lounge — KSAN'; return; }
    stage.innerHTML = '<div class="kc-table-wrap" data-game="' + id + '"></div>';
    document.title = GAMES[id].title + ' — 1337© Lounge';
    cur = GAMES[id].mount($('.kc-table-wrap', stage)) || {};
    scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ drawers */
  function drawer(title, html, wire) {
    var d = $('[data-drawer]'); d.hidden = false;
    $('[data-dtitle]', d).textContent = title; $('[data-dbody]', d).innerHTML = html; if (wire) wire($('[data-dbody]', d));
    $('[data-dclose]', d).focus();
  }
  function drawFair() {
    var b = $('[data-dbody]'); if (!b || !b.querySelector('[data-fairbox]')) return; fairBody(b);
  }
  function fairBody(b) {
    var f = F || {};
    b.innerHTML = '<div data-fairbox><p>Each result is <code>HMAC-SHA256(server seed, client seed : nonce : n)</code> turned into numbers. The hash below locks in the server seed <b>before</b> you bet, so results can\'t be changed after seeing your wager. Reveal the seed whenever you like and check any past round.</p>' +
      (subtle ? '' : '<p class="kc-warn">This browser has no Web Crypto (it needs https), so results use plain secure randomness and can\'t be verified.</p>') +
      '<dl class="kc-kv"><dt>Server seed hash</dt><dd><code>' + esc(f.hash || '…') + '</code></dd><dt>Client seed</dt><dd><input data-cs value="' + esc(f.client || '') + '" maxlength="32" spellcheck="false"></dd><dt>Rounds on this seed</dt><dd>' + (f.nonce || 0) + '</dd></dl>' +
      '<button type="button" class="kc-btn gold" data-rot>Reveal seed &amp; start a new one</button>' +
      '<h3>Revealed seeds</h3>' + ((f.revealed || []).length ? '<ul class="kc-seeds">' + f.revealed.map(function (r, i) { return '<li><code>' + esc(r.server) + '</code><small>hash ' + esc(r.hash.slice(0, 16)) + '… · client ' + esc(r.client) + ' · rounds 1–' + r.last + '</small><button type="button" class="kc-btn sm" data-ver="' + i + '">Verify</button></li>'; }).join('') + '</ul>' : '<p class="kc-fine">None yet. Reveal the current seed to check the rounds you played with it.</p>') +
      '<div data-vout></div><h3>Recent rounds</h3><ol class="kc-rounds">' + (f.log || []).slice(0, 12).map(function (l) { return '<li>#' + l.n + ' · ' + esc(l.g) + '</li>'; }).join('') + '</ol></div>';
    $('[data-rot]', b).addEventListener('click', function () { KC.fair.rotate($('[data-cs]', b).value.trim()).then(function () { KC.toast('Seed revealed. New seed committed.'); fairBody(b); }); });
    $$('[data-ver]', b).forEach(function (btn) { btn.addEventListener('click', function () { verify(F.revealed[+btn.dataset.ver], $('[data-vout]', b)); }); });
  }
  function verify(r, out) {
    out.innerHTML = '<p class="kc-fine">Checking…</p>';
    sha256(r.server).then(function (h) {
      var ok = h === r.hash, rows = F.log.filter(function (l) { return l.h === r.hash; }).slice(0, 15);
      return Promise.all(rows.map(function (l) { return makeStream(r.server, r.client, l.n, l.b || 4).then(function (s) { var v = KC.fair.verifiers[l.g]; return '<li><b>#' + l.n + ' ' + esc(l.g) + '</b> → ' + (v ? esc(v(s)) : 'numbers ' + [s.float(), s.float()].map(function (x) { return x.toFixed(4); }).join(', ')) + '</li>'; }); })).then(function (lis) {
        out.innerHTML = '<div class="kc-verify ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✓ The revealed seed matches the hash you were shown.' : '✗ Hash mismatch.') + '</b><ol>' + lis.join('') + '</ol><p class="kc-fine">These are recomputed from the seed alone. Compare them with what happened at the table (the history strips in each game).</p></div>';
      });
    });
  }

  /* ------------------------------------------------------------ boot */
  document.addEventListener('DOMContentLoaded', function () {
    stage = $('[data-stage]');
    $$('[data-nav]').forEach(function (a) { a.addEventListener('click', function () { if (a.getAttribute('href') === location.hash) route(); }); });
    $('[data-fair]').addEventListener('click', function () { drawer('Fairness', '', function (b) { b.innerHTML = '<div data-fairbox></div>'; fairBody(b); }); });
    $('[data-lbtn]').addEventListener('click', function () { drawer('Leaderboard', '', function (b) { KC.leaderboard.mount(b); }); });
    $('[data-stats]').addEventListener('click', function () {
      var ids = ORDER;
      drawer('Statistics', ids.map(function (id) { return '<section class="kc-statsec"><h3>' + esc(GAMES[id].title) + '</h3>' + KC.stats.panel(id) + '</section>'; }).join('') + '<button type="button" class="kc-btn sm" data-sreset>Reset statistics</button>', function (b) { $('[data-sreset]', b).addEventListener('click', function () { if (confirm('Reset all game statistics?')) { KC.stats.reset(); $('[data-stats]').click(); } }); });
    });
    $('[data-who]').addEventListener('click', function () {
      var list = function () { return KC.wallet.players().map(function (p) { return '<li><button type="button" data-use="' + p.id + '" class="' + (p.id === KC.wallet.current().id ? 'on' : '') + '"><span class="kc-av">' + esc(p.name.charAt(0).toUpperCase()) + '</span><b>' + esc(p.name) + '</b><em>' + KC.wallet.fmt(p.balance) + '</em></button></li>'; }).join(''); };
      drawer('Players', '<ul class="kc-players" data-pl>' + list() + '</ul><form class="kc-addp" data-addp><input name="n" maxlength="18" placeholder="New player name" aria-label="New player name"><button class="kc-btn gold">Add player</button></form><p class="kc-fine">Each player gets ' + KC.wallet.fmt(KC.wallet.START) + ' in play chips. At blackjack, players can take different seats at the same table.</p>', function (b) {
        function wire() { $$('[data-use]', b).forEach(function (x) { x.addEventListener('click', function () { KC.wallet.use(x.dataset.use); $('[data-pl]', b).innerHTML = list(); wire(); }); }); }
        wire(); $('[data-addp]', b).addEventListener('submit', function (e) { e.preventDefault(); var p = KC.wallet.add(e.target.n.value); if (p) { KC.wallet.use(p.id); e.target.n.value = ''; $('[data-pl]', b).innerHTML = list(); wire(); } });
      });
    });
    $('[data-refill]').addEventListener('click', function () { KC.wallet.refill(); KC.toast('Bankroll reset to ' + KC.wallet.fmt(KC.wallet.START)); });
    /* wallet: click the balance to open it and add chips any time */
    function walletDrawer() {
      var p = KC.wallet.current(), led = KC.wallet.ledger(p.id).slice(0, 12);
      drawer('Wallet', '<div class="kc-wal"><small>' + esc(p.name) + '\'s bankroll</small><b data-wbal>' + KC.wallet.fmt(p.balance) + '</b><span>Peak ' + KC.wallet.fmt(p.peak) + ' · added ' + KC.wallet.fmt(p.deposits || 0) + '</span></div>' +
        '<h3>Add chips</h3><div class="kc-quick">' + [1000, 5000, 10000, 25000, 100000].map(function (v) { return '<button type="button" class="kc-btn" data-dep="' + v + '">+ ' + KC.wallet.fmt(v) + '</button>'; }).join('') + '</div>' +
        '<form class="kc-addp" data-depf><input name="v" type="number" min="1" max="10000000" step="1" placeholder="Custom amount" aria-label="Custom amount"><button class="kc-btn gold">Add</button></form>' +
        '<p class="kc-fine">Play chips only. They have no cash value. Added chips are tracked separately, so the leaderboard\'s Net stays honest.</p>' +
        '<h3>Recent activity</h3><ul class="kc-led">' + (led.length ? led.map(function (l) { return '<li><span>' + esc(l.type === 'deposit' ? 'Chips added' : l.type === 'refill' ? 'Bankroll reset' : (l.game || l.type)) + (l.note && l.type !== 'deposit' ? ' · ' + esc(l.note) : '') + '</span><b class="' + (l.type === 'take' ? 'dn' : 'up') + '">' + (l.type === 'take' ? '−' : '+') + KC.wallet.fmt(Math.abs(l.amount)).replace('◆ ', '') + '</b></li>'; }).join('') : '<li class="kc-fine">Nothing yet.</li>') + '</ul>' +
        '<button type="button" class="kc-btn sm" data-wreset>Reset bankroll to ' + KC.wallet.fmt(KC.wallet.START) + '</button>', function (b) {
          function add(v) { if (KC.wallet.deposit(v)) { KC.sfx('chip'); KC.toast(KC.wallet.fmt(v) + ' added'); walletDrawer(); } }
          $$('[data-dep]', b).forEach(function (x) { x.addEventListener('click', function () { add(+x.dataset.dep); }); });
          $('[data-depf]', b).addEventListener('submit', function (e) { e.preventDefault(); add(+e.target.v.value); });
          $('[data-wreset]', b).addEventListener('click', function () { if (confirm('Reset this bankroll to ' + KC.wallet.fmt(KC.wallet.START) + '?')) { KC.wallet.refill(); walletDrawer(); } });
        });
    }
    var balEl = $('[data-bal]'); balEl.setAttribute('role', 'button'); balEl.tabIndex = 0; balEl.title = 'Open wallet · add chips';
    balEl.addEventListener('click', walletDrawer); balEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); walletDrawer(); } });
    $('[data-mute]').addEventListener('click', function () { KC.sfx.muted(!KC.sfx.muted()); header(); });
    $$('[data-dclose]').forEach(function (b) { b.addEventListener('click', function () { $('[data-drawer]').hidden = true; }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('[data-drawer]').hidden = true; });
    $('[data-drawer]').addEventListener('click', function (e) { if (e.target === e.currentTarget) e.currentTarget.hidden = true; });
    if (/[?&]embed=1/.test(location.search)) document.body.classList.add('embed');
    header(); route(); addEventListener('hashchange', route);
  });
})();
