/* 1337© Lounge — wallet.
   Play money only: chips can't be bought, sold or cashed out. Several
   local players (profiles) can share the room; each has a bankroll.
   Saved in this browser under ksan.casino.wallet. */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  var KEY = 'ksan.casino.wallet', START = 10000;
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  var W = load() || {};
  if (!W.players || !W.players.length) W = { players: [newPlayer('You')], current: null, ledger: [] };
  if (!W.current || !W.players.some(function (p) { return p.id === W.current; })) W.current = W.players[0].id;
  W.ledger = W.ledger || [];
  function newPlayer(name) { return { id: uid(), name: name, balance: START, peak: START, biggest: 0, wagered: 0, won: 0, rounds: 0, refills: 0, created: Date.now() }; }
  var subs = [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) {} subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  function find(id) { return W.players.filter(function (p) { return p.id === (id || W.current); })[0]; }
  function log(p, type, amount, game, note) { W.ledger.unshift({ t: Date.now(), p: p.id, type: type, amount: amount, game: game || '', note: note || '', bal: p.balance }); W.ledger = W.ledger.slice(0, 300); }

  KC.wallet = {
    START: START,
    on: function (f) { subs.push(f); },
    players: function () { return W.players; },
    current: function () { return find(); },
    get: find,
    use: function (id) { if (find(id)) { W.current = id; save(); } },
    add: function (name) { name = String(name || '').replace(/[<>]/g, '').trim().slice(0, 18); if (!name) return null; var p = newPlayer(name); W.players.push(p); save(); return p; },
    rename: function (id, name) { var p = find(id); name = String(name || '').replace(/[<>]/g, '').trim().slice(0, 18); if (p && name) { p.name = name; save(); } },
    remove: function (id) { if (W.players.length < 2) return false; W.players = W.players.filter(function (p) { return p.id !== id; }); if (W.current === id) W.current = W.players[0].id; save(); return true; },
    balance: function (id) { var p = find(id); return p ? p.balance : 0; },
    /* take a stake; returns false (and changes nothing) if the bankroll is short */
    take: function (amount, game, id, note) {
      var p = find(id); amount = Math.round(amount * 100) / 100;
      if (!p || !(amount > 0) || p.balance + 1e-9 < amount) return false;
      p.balance = Math.round((p.balance - amount) * 100) / 100; p.wagered += amount; log(p, 'bet', -amount, game, note); save(); return true;
    },
    /* return winnings (stake included) */
    give: function (amount, game, id, note, stake) {
      var p = find(id); amount = Math.round(amount * 100) / 100; if (!p || !(amount > 0)) return;
      p.balance = Math.round((p.balance + amount) * 100) / 100; p.won += amount;
      var net = amount - (stake || 0); if (net > p.biggest) p.biggest = net;
      if (p.balance > p.peak) p.peak = p.balance;
      log(p, 'win', amount, game, note); save();
    },
    round: function (id) { var p = find(id); if (p) { p.rounds++; save(); } },
    /* free top-up when a bankroll runs dry (counted on the leaderboard) */
    deposit: function (amount, id) { var p = find(id); amount = Math.round(+amount); if (!p || !(amount >= 1 && amount <= 10000000)) return false; p.balance += amount; p.deposits = (p.deposits || 0) + amount; if (p.balance > p.peak) p.peak = p.balance; log(p, 'deposit', amount, '', 'chips added'); save(); return true; },
    refill: function (id) { var p = find(id); if (!p) return; p.balance = START; p.refills++; log(p, 'refill', START, '', 'bankroll reset'); save(); },
    ledger: function (id) { return W.ledger.filter(function (l) { return !id || l.p === id; }); },
    fmt: function (n) { n = +n || 0; var s = Math.abs(n) >= 1e6 ? (Math.abs(n) / 1e6).toFixed(n % 1e6 ? 2 : 0) + 'M' : Math.abs(n).toLocaleString('en-CA', { maximumFractionDigits: n % 1 ? 2 : 0 }); return (n < 0 ? '−' : '') + '◆ ' + s; },
  };
})();
