/* 1337© Lounge — chips and bet spots shared by every table.
   KC.bet.rack(el)            draws the chip tray, returns { value() }
   KC.bet.Book(game)          a set of bets: add/undo/clear/double/rebet/total
   KC.bet.stack(amount)       chip-stack HTML for an amount                  */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  var CHIPS = [[5, '#e8e4da', '#1d1d1d'], [25, '#1f8a4c', '#fff'], [100, '#151515', '#fff'], [500, '#6b2fa3', '#fff'], [1000, '#e6b422', '#1d1d1d'], [5000, '#c0392b', '#fff'], [25000, '#2a6fd6', '#fff']];
  var sel = 25, listeners = [];
  function label(v) { return v >= 1000 ? (v / 1000) + 'K' : String(v); }
  function chip(v, small) { var c = CHIPS.filter(function (x) { return x[0] === v; })[0] || CHIPS[0]; return '<span class="kc-chip' + (small ? ' sm' : '') + '" style="--c:' + c[1] + ';--t:' + c[2] + '"><b>' + label(v) + '</b></span>'; }
  function split(amount) { var out = []; for (var i = CHIPS.length - 1; i >= 0 && out.length < 12; i--) { while (amount >= CHIPS[i][0] - 1e-9 && out.length < 12) { out.push(CHIPS[i][0]); amount -= CHIPS[i][0]; } } if (amount > .009 && out.length < 12) out.push(CHIPS[0][0]); return out.reverse(); }
  KC.bet = {
    CHIPS: CHIPS.map(function (c) { return c[0]; }),
    chip: chip,
    value: function () { return sel; },
    onChange: function (f) { listeners.push(f); },
    stack: function (amount) {
      if (!(amount > 0)) return '';
      var cs = split(amount);
      return '<span class="kc-stack">' + cs.map(function (v, i) { return '<i style="--i:' + i + '">' + chip(v, true) + '</i>'; }).join('') + '<em>' + KC.wallet.fmt(amount).replace('◆ ', '') + '</em></span>';
    },
    rack: function (el, opt) {
      opt = opt || {};
      var vals = KC.bet.CHIPS.filter(function (v) { return v >= (opt.min || 5); });
      if (vals.indexOf(sel) < 0) sel = vals[0];
      el.classList.add('kc-rack');
      el.innerHTML = vals.map(function (v) { return '<button type="button" data-chip="' + v + '" aria-label="Chip ' + v + '"' + (v === sel ? ' aria-pressed="true"' : '') + '>' + chip(v) + '</button>'; }).join('');
      el.querySelectorAll('[data-chip]').forEach(function (b) { b.addEventListener('click', function () { sel = +b.dataset.chip; el.querySelectorAll('[data-chip]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); KC.sfx && KC.sfx('chip'); listeners.forEach(function (f) { f(sel); }); }); });
      return { value: function () { return sel; } };
    },
    /* a book of bets on named spots */
    Book: function (game, max) {
      var bets = {}, hist = [], last = null;
      var B = {
        bets: bets,
        total: function () { return Object.keys(bets).reduce(function (a, k) { return a + bets[k]; }, 0); },
        get: function (k) { return bets[k] || 0; },
        add: function (k, v) { v = v || sel; if (max && (bets[k] || 0) + v > max) { KC.toast && KC.toast('Table maximum on one spot is ' + KC.wallet.fmt(max)); return false; } if (B.total() + v > KC.wallet.balance(B.pid) + 1e-9) { KC.toast && KC.toast('Not enough chips for that bet'); return false; } bets[k] = (bets[k] || 0) + v; hist.push([k, v]); KC.sfx && KC.sfx('chip'); return true; },
        undo: function () { var h = hist.pop(); if (!h) return; bets[h[0]] -= h[1]; if (bets[h[0]] <= 0) delete bets[h[0]]; },
        clear: function () { Object.keys(bets).forEach(function (k) { delete bets[k]; }); hist.length = 0; },
        double: function () { var t = B.total(); if (!t) return; if (t * 2 > KC.wallet.balance(B.pid) + 1e-9) { KC.toast && KC.toast('Not enough chips to double'); return; } Object.keys(bets).forEach(function (k) { hist.push([k, bets[k]]); bets[k] *= 2; }); },
        remember: function () { last = JSON.parse(JSON.stringify(bets)); },
        rebet: function () { if (!last) return false; var t = Object.keys(last).reduce(function (a, k) { return a + last[k]; }, 0); if (t > KC.wallet.balance(B.pid) + 1e-9) { KC.toast && KC.toast('Not enough chips to repeat that bet'); return false; } B.clear(); Object.keys(last).forEach(function (k) { bets[k] = last[k]; hist.push([k, last[k]]); }); return true; },
        hasLast: function () { return !!last; },
        pid: null,
      };
      return B;
    },
  };
})();
