/* 1337© Lounge — leaderboard of the players on this device. */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  KC.leaderboard = {
    sorts: { balance: ['Bankroll', function (p) { return p.balance; }], peak: ['Peak', function (p) { return p.peak; }], biggest: ['Biggest win', function (p) { return p.biggest; }], net: ['Net', function (p) { return p.balance - KC.wallet.START * (1 + p.refills) - (p.deposits || 0); }] },
    html: function (by) {
      by = by || 'balance';
      var S = KC.leaderboard.sorts[by], list = KC.wallet.players().slice().sort(function (a, b) { return S[1](b) - S[1](a); }), cur = KC.wallet.current();
      return '<div class="kc-lbtabs">' + Object.keys(KC.leaderboard.sorts).map(function (k) { return '<button type="button" data-lb="' + k + '"' + (k === by ? ' aria-pressed="true"' : '') + '>' + KC.leaderboard.sorts[k][0] + '</button>'; }).join('') + '</div>' +
        '<ol class="kc-lb">' + list.map(function (p, i) { return '<li class="' + (cur && p.id === cur.id ? 'me' : '') + '"><span class="kc-rank r' + (i + 1) + '">' + (i + 1) + '</span><b>' + esc(p.name) + '</b><small>' + p.rounds.toLocaleString() + ' rounds' + (p.refills ? ' · ' + p.refills + ' refill' + (p.refills > 1 ? 's' : '') : '') + '</small><em>' + KC.wallet.fmt(S[1](p)) + '</em></li>'; }).join('') + '</ol>' +
        '<p class="kc-fine">Players on this device only. "Net" counts every refill as money you had to add.</p>';
    },
    mount: function (el, by) {
      el.innerHTML = KC.leaderboard.html(by);
      el.querySelectorAll('[data-lb]').forEach(function (b) { b.addEventListener('click', function () { KC.leaderboard.mount(el, b.dataset.lb); }); });
    },
  };
})();
