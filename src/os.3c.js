
  /* ---------- eBank (hidden: opens only from the terminal with `ebank`) ----------
     Budget tracker: accounts and cards (last 4 digits only), balances, a
     monthly budget, and a calendar of expected income. Stored in this
     browser only (localStorage key ksan.ebank). */
  function ebankLoad() { return Object.assign({ accounts: [], budget: [], spend: [], income: [] }, store('ksan.ebank') || {}); }
  function ebankSave(B) { store('ksan.ebank', B); emit('ebank'); }
  function cad(v) { v = +v || 0; return (v < 0 ? '-' : '') + 'CA$' + Math.abs(v).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function lastDay(y, m) { return new Date(y, m + 1, 0).getDate(); }
  /* expand recurring income into dated occurrences from today through `days` ahead */
  window.KSANEbankSchedule = function (income, days, fromDate) {
    var start0 = fromDate ? parseDay(fromDate) : new Date(new Date().setHours(0, 0, 0, 0)), end = addDays(start0, days), out = [];
    (income || []).forEach(function (it) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(it.start || '')) return;
      var d = parseDay(it.start), amt = +it.amount || 0, guard = 0;
      function push(x) { if (x >= start0 && x <= end) out.push({ date: ymd(x), label: it.label, amount: amt, id: it.id }); }
      if (it.repeat === 'once') { push(d); return; }
      if (it.repeat === 'semimonthly') {   /* 15th and last day of each month */
        var c = new Date(Math.max(start0, d)); c.setDate(1);
        while (c <= end && guard++ < 60) {
          [15, lastDay(c.getFullYear(), c.getMonth())].forEach(function (day) { var x = new Date(c.getFullYear(), c.getMonth(), day); if (x >= d) push(x); });
          c.setMonth(c.getMonth() + 1);
        }
        return;
      }
      if (it.repeat === 'monthly') {
        var dom = d.getDate(), m = new Date(d.getFullYear(), d.getMonth(), 1);
        while (m <= end && guard++ < 400) { var x = new Date(m.getFullYear(), m.getMonth(), Math.min(dom, lastDay(m.getFullYear(), m.getMonth()))); if (x >= d) push(x); m.setMonth(m.getMonth() + 1); }
        return;
      }
      var step = it.repeat === 'weekly' ? 7 : 14;
      while (d < start0 && guard++ < 2000) d = addDays(d, step);
      while (d <= end && guard++ < 4000) { push(d); d = addDays(d, step); }
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  var ACCT_TYPES = [['chequing', 'Chequing'], ['savings', 'Savings'], ['credit', 'Credit card'], ['cash', 'Cash'], ['investment', 'Investment']];
  var CARD_TONES = ['#1d1f24', '#2f4a7a', '#7a2f3b', '#2f6b4f', '#6b5a2f', '#4b2f7a'];
  app({ id: 'ebank', hidden: true, title: 'eBank', file: 'ebank.secure', icon: 'bank', w: 780, h: 600, flush: true,
    render: function (body) {
      var B = ebankLoad(), tab = 0, calView = new Date(); calView.setDate(1);
      var calSel = ymd(new Date());
      body.innerHTML = '<div class="eb"><header class="eb-head"><div><span class="eb-lock">' + icon('lock') + '</span><b>eBank</b><span class="eb-sub">terminal access · stored in this browser only</span></div>' +
        '<div class="seg" role="tablist" aria-label="eBank sections">' + ['Overview', 'Accounts', 'Budget', 'Calendar'].map(function (t, i) { return '<button type="button" role="tab" data-et="' + i + '" aria-selected="' + (i === 0) + '">' + t + '</button>'; }).join('') + '</div></header>' +
        '<div class="eb-body" data-eb></div><footer class="eb-foot">Never enter full card numbers, PINs or passwords. Only the last 4 digits are stored.</footer></div>';
      var host = $('[data-eb]', body);
      $$('[data-et]', body).forEach(function (b) { b.addEventListener('click', function () { tab = +b.dataset.et; $$('[data-et]', body).forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); draw(); }); });
      function totals() {
        var cash = 0, owing = 0, limit = 0;
        B.accounts.forEach(function (a) { var v = +a.balance || 0; if (a.type === 'credit') { owing += v; limit += +a.limit || 0; } else cash += v; });
        return { cash: cash, owing: owing, net: cash - owing, util: limit ? owing / limit : 0, limit: limit };
      }
      function monthKey(d) { return d.slice(0, 7); }
      function spentThisMonth(cat) { var mk = ymd(new Date()).slice(0, 7); return B.spend.filter(function (s) { return monthKey(s.date) === mk && (!cat || s.cat === cat); }).reduce(function (t, s) { return t + (+s.amount || 0); }, 0); }
      function cardHTML(a, i) {
        return '<div class="eb-card" style="--tone:' + esc(a.color || CARD_TONES[i % CARD_TONES.length]) + '"><span class="eb-chip"></span><span class="eb-type">' + esc((ACCT_TYPES.filter(function (t) { return t[0] === a.type; })[0] || ['', a.type])[1]) + '</span>' +
          '<b class="eb-bal">' + cad(a.balance) + '</b>' + (a.type === 'credit' && +a.limit ? '<span class="eb-lim">of ' + cad(a.limit) + ' limit</span>' : '') +
          '<span class="eb-name">' + esc(a.name) + '</span><span class="eb-num">' + (a.last4 ? '•••• ' + esc(a.last4) : '') + '</span></div>';
      }
      function draw() {
        var T = totals(), nextIn = window.KSANEbankSchedule(B.income, 60);
        if (tab === 0) {
          var bud = B.budget.reduce(function (t, b) { return t + (+b.limit || 0); }, 0), sp = spentThisMonth();
          host.innerHTML = '<div class="eb-tiles"><div><span>Cash &amp; savings</span><b>' + cad(T.cash) + '</b></div><div><span>Credit owing</span><b class="neg">' + cad(T.owing) + '</b>' + (T.limit ? '<small>' + Math.round(T.util * 100) + '% of limits used</small>' : '') + '</div>' +
            '<div><span>Net position</span><b class="' + (T.net < 0 ? 'neg' : 'pos') + '">' + cad(T.net) + '</b></div><div><span>Next money in</span><b>' + (nextIn[0] ? cad(nextIn[0].amount) : '—') + '</b><small>' + (nextIn[0] ? esc(nextIn[0].label) + ' · ' + esc(parseDay(nextIn[0].date).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })) : 'add income in Calendar') + '</small></div></div>' +
            '<span class="label">Cards &amp; accounts</span><div class="eb-cards">' + (B.accounts.map(cardHTML).join('') || '<button type="button" class="eb-card add" data-goto="1">+ Add your first account</button>') + '</div>' +
            '<div class="eb-2"><section><span class="label">This month · budget</span>' + (B.budget.length ? '<div class="eb-meter"><div class="progress"><i style="--p:' + Math.min(100, bud ? sp / bud * 100 : 0) + '%"></i></div><b>' + cad(sp) + '</b><span>of ' + cad(bud) + '</span></div>' : '<p class="empty-note">No budget set.</p>') + '</section>' +
            '<section><span class="label">Coming in · 30 days</span><ul class="eb-list">' + (window.KSANEbankSchedule(B.income, 30).map(function (x) { return '<li><time>' + esc(parseDay(x.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) + '</time><span>' + esc(x.label) + '</span><b class="pos">' + cad(x.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing expected.</li>') + '</ul></section></div>';
          var g = $('[data-goto]', host); if (g) g.addEventListener('click', function () { $('[data-et="1"]', body).click(); });
        } else if (tab === 1) {
          host.innerHTML = '<div class="eb-cards">' + (B.accounts.map(function (a, i) { return '<div class="eb-wrap">' + cardHTML(a, i) + '<div class="eb-acts"><button type="button" class="btn small" data-ed="' + i + '">Edit</button><button type="button" class="btn small" data-rm="' + i + '">Remove</button></div></div>'; }).join('') || '<p class="empty-note">No accounts yet.</p>') + '</div>' +
            '<form class="eb-form" data-af novalidate><span class="label" data-af-t>Add an account or card</span><div class="eb-grid">' +
            '<label>Name<input class="input" name="name" maxlength="40" placeholder="e.g. Everyday chequing" required></label>' +
            '<label>Type<select class="input" name="type">' + ACCT_TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select></label>' +
            '<label>Last 4 digits <small>(optional)</small><input class="input" name="last4" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="1234"></label>' +
            '<label>Balance (CA$)<input class="input" name="balance" type="number" step="0.01" placeholder="0.00" required></label>' +
            '<label data-lim>Credit limit (CA$)<input class="input" name="limit" type="number" step="0.01" min="0" placeholder="0.00"></label>' +
            '<label>Card colour<select class="input" name="color">' + CARD_TONES.map(function (c, i) { return '<option value="' + c + '">' + ['Graphite', 'Navy', 'Burgundy', 'Forest', 'Bronze', 'Plum'][i] + '</option>'; }).join('') + '</select></label>' +
            '</div><p class="g-msg" data-am aria-live="polite"></p><div class="row"><button class="btn primary" type="submit">Save account</button><button class="btn" type="reset" data-cancel>Clear</button></div></form>';
          var F = $('[data-af]', host), editing = -1;
          function syncLim() { $('[data-lim]', host).style.display = F.type.value === 'credit' ? '' : 'none'; }
          F.type.addEventListener('change', syncLim); syncLim();
          F.addEventListener('reset', function () { editing = -1; $('[data-af-t]', host).textContent = 'Add an account or card'; setTimeout(syncLim); });
          $$('[data-ed]', host).forEach(function (b) { b.addEventListener('click', function () {
            var a = B.accounts[+b.dataset.ed]; editing = +b.dataset.ed;
            F.name.value = a.name; F.type.value = a.type; F.last4.value = a.last4 || ''; F.balance.value = a.balance; F.limit.value = a.limit || ''; F.color.value = a.color || CARD_TONES[0];
            $('[data-af-t]', host).textContent = 'Edit ' + a.name; syncLim(); F.name.focus();
          }); });
          $$('[data-rm]', host).forEach(function (b) { b.addEventListener('click', function () {
            if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Confirm'; return; }
            B.accounts.splice(+b.dataset.rm, 1); ebankSave(B); draw();
          }); });
          F.addEventListener('submit', function (e) {
            e.preventDefault(); var m = $('[data-am]', host), name = clean(F.name.value, 40), last4 = F.last4.value.trim(), bal = parseFloat(F.balance.value), lim = parseFloat(F.limit.value);
            if (!name) { m.textContent = 'Give it a name.'; F.name.focus(); return; }
            if (last4 && !/^\d{4}$/.test(last4)) { m.textContent = 'Last 4 digits only: exactly four numbers.'; F.last4.focus(); return; }
            if (!isFinite(bal) || Math.abs(bal) > 1e9) { m.textContent = 'Enter a balance.'; F.balance.focus(); return; }
            var acct = { id: editing > -1 ? B.accounts[editing].id : uid(), name: name, type: ACCT_TYPES.some(function (t) { return t[0] === F.type.value; }) ? F.type.value : 'chequing', last4: last4, balance: Math.round(bal * 100) / 100, limit: F.type.value === 'credit' && isFinite(lim) ? Math.max(0, Math.round(lim * 100) / 100) : 0, color: CARD_TONES.indexOf(F.color.value) > -1 ? F.color.value : CARD_TONES[0] };
            if (editing > -1) B.accounts[editing] = acct; else B.accounts.push(acct);
            ebankSave(B); draw();
          });
        } else if (tab === 2) {
          var mk = ymd(new Date()).slice(0, 7), mspend = B.spend.filter(function (s) { return monthKey(s.date) === mk; });
          host.innerHTML = '<div class="eb-2"><section><span class="label">Monthly budget · ' + esc(new Date().toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })) + '</span><ul class="eb-bud">' +
            (B.budget.map(function (b, i) { var s = spentThisMonth(b.cat), p = b.limit ? s / b.limit * 100 : 0; return '<li><div><b>' + esc(b.cat) + '</b><span class="' + (p > 100 ? 'neg' : '') + '">' + cad(s) + ' / ' + cad(b.limit) + '</span></div><div class="progress' + (p > 100 ? ' over' : '') + '"><i style="--p:' + Math.min(100, p) + '%"></i></div><button type="button" class="icon-btn" data-brm="' + i + '" aria-label="Remove ' + esc(b.cat) + '">' + icon('trash') + '</button></li>'; }).join('') || '<li class="empty-note">Add categories like Fuel, Groceries, Car parts.</li>') + '</ul>' +
            '<form class="addform" data-bf novalidate><input class="input" name="cat" maxlength="30" placeholder="Category" aria-label="Category"><input class="input" name="lim" type="number" step="1" min="0" placeholder="Monthly limit" aria-label="Monthly limit"><button class="btn primary" type="submit" aria-label="Add category">' + icon('plus') + '</button></form></section>' +
            '<section><span class="label">Log spending</span><form class="eb-form tight" data-sf novalidate><div class="eb-grid">' +
            '<label>Amount (CA$)<input class="input" name="amt" type="number" step="0.01" min="0" required></label><label>Category<select class="input" name="cat">' + (B.budget.map(function (b) { return '<option>' + esc(b.cat) + '</option>'; }).join('') || '<option>Other</option>') + '</select></label>' +
            '<label>Date<input class="input" name="date" type="date" value="' + ymd(new Date()) + '"></label><label>Note<input class="input" name="note" maxlength="60" placeholder="optional"></label></div>' +
            '<label class="switch"><input type="checkbox" name="deduct"' + (B.accounts.length ? '' : ' disabled') + '><span></span>Deduct from an account</label><select class="input" name="acct" aria-label="Account">' + B.accounts.map(function (a, i) { return '<option value="' + i + '">' + esc(a.name) + (a.last4 ? ' ••' + esc(a.last4) : '') + '</option>'; }).join('') + '</select>' +
            '<p class="g-msg" data-sm aria-live="polite"></p><button class="btn primary" type="submit">Log it</button></form>' +
            '<span class="label">This month</span><ul class="eb-list">' + (mspend.slice().reverse().slice(0, 12).map(function (s) { return '<li><time>' + esc(s.date.slice(5)) + '</time><span>' + esc(s.cat) + (s.note ? ' · ' + esc(s.note) : '') + '</span><b class="neg">−' + cad(s.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing logged.</li>') + '</ul></section></div>';
          $$('[data-brm]', host).forEach(function (b) { b.addEventListener('click', function () { B.budget.splice(+b.dataset.brm, 1); ebankSave(B); draw(); }); });
          $('[data-bf]', host).addEventListener('submit', function (e) { e.preventDefault(); var c = clean(this.cat.value, 30), l = parseFloat(this.lim.value); if (!c || !(l >= 0)) { this.cat.focus(); return; } B.budget.push({ id: uid(), cat: c, limit: Math.round(l) }); ebankSave(B); draw(); });
          $('[data-sf]', host).addEventListener('submit', function (e) {
            e.preventDefault(); var a = parseFloat(this.amt.value), m = $('[data-sm]', host);
            if (!(a > 0) || a > 1e7) { m.textContent = 'Enter an amount.'; this.amt.focus(); return; }
            var d = /^\d{4}-\d{2}-\d{2}$/.test(this.date.value) ? this.date.value : ymd(new Date());
            B.spend.push({ id: uid(), date: d, cat: clean(this.cat.value, 30) || 'Other', amount: Math.round(a * 100) / 100, note: clean(this.note.value, 60) });
            if (this.deduct.checked && B.accounts[+this.acct.value]) { var ac = B.accounts[+this.acct.value]; ac.balance = Math.round(((+ac.balance || 0) + (ac.type === 'credit' ? a : -a)) * 100) / 100; }
            B.spend = B.spend.slice(-600); ebankSave(B); draw();
          });
        } else {
          var y = calView.getFullYear(), mo = calView.getMonth(), first = (new Date(y, mo, 1).getDay() + 6) % 7, days = lastDay(y, mo);
          var occ = window.KSANEbankSchedule(B.income, 400, y + '-' + pad(mo + 1) + '-01').filter(function (x) { return x.date.slice(0, 7) === y + '-' + pad(mo + 1); });
          var monthTotal = occ.reduce(function (t, x) { return t + x.amount; }, 0), cells = '';
          for (var k = 0; k < first; k++) cells += '<span class="cal-pad"></span>';
          for (var d = 1; d <= days; d++) {
            var key = y + '-' + pad(mo + 1) + '-' + pad(d), hits = occ.filter(function (x) { return x.date === key; }), sum = hits.reduce(function (t, x) { return t + x.amount; }, 0);
            cells += '<button type="button" class="cal-day eb-day' + (key === ymd(new Date()) ? ' today' : '') + (key === calSel ? ' sel' : '') + (hits.length ? ' pay' : '') + '" data-day="' + key + '" aria-label="' + d + (hits.length ? ', ' + cad(sum) + ' expected' : '') + '">' + d + (hits.length ? '<small>+' + Math.round(sum).toLocaleString('en-CA') + '</small>' : '') + '</button>';
          }
          var selHits = occ.filter(function (x) { return x.date === calSel; });
          host.innerHTML = '<div class="eb-2 wide"><section><div class="cal-head"><button type="button" class="icon-btn" data-cn="-1" aria-label="Previous month">' + icon('left') + '</button><b>' + MONTHS[mo] + ' ' + y + '</b><button type="button" class="icon-btn" data-cn="1" aria-label="Next month">' + icon('right') + '</button></div>' +
            '<div class="cal-dow">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="cal-grid">' + cells + '</div>' +
            '<p class="eb-month">Expected this month: <b class="pos">' + cad(monthTotal) + '</b></p></section>' +
            '<section><span class="label">' + esc(parseDay(calSel).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })) + '</span><ul class="eb-list">' + (selHits.map(function (x) { return '<li><span>' + esc(x.label) + '</span><b class="pos">' + cad(x.amount) + '</b></li>'; }).join('') || '<li class="empty-note">Nothing expected.</li>') + '</ul>' +
            '<span class="label">Expected income</span><ul class="eb-list">' + (B.income.map(function (it, i) { return '<li><span>' + esc(it.label) + '<small>' + esc({ once: 'one-time', weekly: 'weekly', biweekly: 'every 2 weeks', semimonthly: '15th & month-end', monthly: 'monthly' }[it.repeat] || it.repeat) + ' · from ' + esc(it.start) + '</small></span><b class="pos">' + cad(it.amount) + '</b><button type="button" class="icon-btn" data-irm="' + i + '" aria-label="Remove ' + esc(it.label) + '">' + icon('trash') + '</button></li>'; }).join('') || '<li class="empty-note">Add paydays and other deposits below.</li>') + '</ul>' +
            '<form class="eb-form tight" data-if novalidate><span class="label">Add expected money</span><div class="eb-grid">' +
            '<label>Label<input class="input" name="label" maxlength="30" placeholder="e.g. Paycheque" required></label><label>Amount (CA$)<input class="input" name="amt" type="number" step="0.01" min="0" required></label>' +
            '<label>Next date<input class="input" name="start" type="date" value="' + calSel + '"></label><label>Repeats<select class="input" name="rep"><option value="biweekly">Every 2 weeks</option><option value="weekly">Weekly</option><option value="semimonthly">15th &amp; month-end</option><option value="monthly">Monthly</option><option value="once">One time</option></select></label>' +
            '</div><p class="g-msg" data-im aria-live="polite"></p><button class="btn primary" type="submit">Add to calendar</button></form></section></div>';
          $$('[data-cn]', host).forEach(function (b) { b.addEventListener('click', function () { calView.setMonth(calView.getMonth() + +b.dataset.cn); draw(); }); });
          $$('[data-day]', host).forEach(function (b) { b.addEventListener('click', function () { calSel = b.dataset.day; draw(); var f = $('[data-day="' + calSel + '"]', host); if (f) f.focus(); }); });
          $$('[data-irm]', host).forEach(function (b) { b.addEventListener('click', function () { B.income.splice(+b.dataset.irm, 1); ebankSave(B); draw(); }); });
          $('[data-if]', host).addEventListener('submit', function (e) {
            e.preventDefault(); var l = clean(this.label.value, 30), a = parseFloat(this.amt.value), s = this.start.value, m = $('[data-im]', host);
            if (!l) { m.textContent = 'Add a label.'; this.label.focus(); return; }
            if (!(a > 0) || a > 1e8) { m.textContent = 'Enter an amount.'; this.amt.focus(); return; }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) { m.textContent = 'Pick a date.'; return; }
            B.income.push({ id: uid(), label: l, amount: Math.round(a * 100) / 100, start: s, repeat: ['once', 'weekly', 'biweekly', 'semimonthly', 'monthly'].indexOf(this.rep.value) > -1 ? this.rep.value : 'once' });
            ebankSave(B); draw();
          });
        }
      }
      draw();
    } });
