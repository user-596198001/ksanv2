/* 1337© Lounge — statistics. Every settled round is recorded so you can
   compare what actually came back with what the maths says should.
   KC.stats.record(game, wager, returned, outcome)
   KC.stats.panel(game, extraHTML) → HTML                                   */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  var KEY = 'ksan.casino.stats';
  var S; try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} S = S || {};
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function g(game) { return S[game] = S[game] || { rounds: 0, wagered: 0, returned: 0, wins: 0, best: 0, outcomes: {}, recent: [] }; }
  KC.stats = {
    /* theoretical return to player of each bet (fraction), filled in by the games */
    theory: {},
    record: function (game, wager, returned, outcome) {
      var x = g(game); x.rounds++; x.wagered += wager; x.returned += returned; if (returned > wager) x.wins++; if (returned - wager > x.best) x.best = returned - wager;
      if (outcome != null) { var k = String(outcome); x.outcomes[k] = (x.outcomes[k] || 0) + 1; x.recent.unshift(outcome); x.recent = x.recent.slice(0, 120); }
      save();
      var p = KC.wallet.current(); if (p && wager > 0) KC.wallet.round(p.id);
    },
    get: g,
    reset: function (game) { if (game) delete S[game]; else S = {}; save(); },
    pct: function (v) { return v == null || !isFinite(v) ? '—' : (v * 100).toFixed(2) + '%'; },
    panel: function (game, extra) {
      var x = g(game), rtp = x.wagered ? x.returned / x.wagered : null, th = KC.stats.theory[game];
      return '<div class="kc-statgrid"><div><small>Rounds</small><b>' + x.rounds.toLocaleString() + '</b></div><div><small>Wagered</small><b>' + KC.wallet.fmt(x.wagered) + '</b></div><div><small>Returned</small><b>' + KC.wallet.fmt(x.returned) + '</b></div>' +
        '<div><small>Your return so far</small><b>' + KC.stats.pct(rtp) + '</b></div><div><small>Theoretical return</small><b>' + (th ? th : '—') + '</b></div><div><small>Biggest win</small><b>' + KC.wallet.fmt(x.best) + '</b></div></div>' +
        '<p class="kc-fine">Short runs swing a lot. Over thousands of rounds your return drifts toward the theoretical figure; it never depends on how much you bet.</p>' + (extra || '');
    },
    /* simple bar histogram: observed vs expected counts */
    hist: function (labels, observed, expected) {
      var max = Math.max.apply(null, observed.concat(expected).concat([1]));
      return '<div class="kc-hist">' + labels.map(function (l, i) { return '<div title="' + l + ': ' + observed[i] + ' seen, ' + expected[i].toFixed(1) + ' expected"><i style="height:' + (100 * observed[i] / max) + '%"></i><em style="bottom:' + (100 * expected[i] / max) + '%"></em><span>' + l + '</span></div>'; }).join('') + '</div><p class="kc-fine">Bars: what happened. Lines: what fair odds predict for this many rounds.</p>';
    },
  };
})();
