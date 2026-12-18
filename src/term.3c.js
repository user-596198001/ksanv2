
    /* ============================================================ KSAN OS 3 integration
       These commands talk to the shared system layer (api.K). They only
       exist inside KSAN OS, not in the demo sandbox. */
    if (api.K) (function (K) {
      var money = K.money;
      function dateArg(a, key) { var i = a.indexOf(key); if (i < 0) return ''; var v = a[i + 1] || ''; a.splice(i, 2); if (v === 'today') v = fmtDate(new Date()); else if (v === 'tomorrow') v = fmtDate(new Date(Date.now() + 864e5)); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(key + ' needs YYYY-MM-DD, today or tomorrow'); return v; }
      function optArg(a, key) { var i = a.indexOf(key); if (i < 0) return ''; var v = a[i + 1] || ''; a.splice(i, 2); return v; }

      def('task', 'productivity', 'task [list|due|add <text> [--due DATE] [--high|--low] [--project ID]|done <n>|rm <n>]', 'Tasks shared with the Tasks app, calendar, projects and dashboard.', function (a) {
        a = a.slice(); var sub = a[0] || 'list', open = K.tasks.open();
        if (sub === 'add') {
          a.shift(); var due = dateArg(a, '--due'), proj = optArg(a, '--project'), prio = a.indexOf('--high') > -1 ? 'high' : a.indexOf('--low') > -1 ? 'low' : 'normal';
          a = a.filter(function (x) { return x !== '--high' && x !== '--low'; }); need(a, 1, 'task add <text>');
          var t = K.tasks.add({ text: a.join(' '), due: due, prio: prio, project: proj }); return t ? C.ok('added: ' + t.text) + (due ? C.dim(' · due ' + due) : '') : C.err('nothing added');
        }
        if (sub === 'done' || sub === 'rm') { var i = parseInt(a[1], 10) - 1; if (!open[i]) fail('task: no open task #' + a[1] + ' (see `task list`)'); if (sub === 'done') { K.tasks.update(open[i].id, { done: true }); return C.ok('done: ' + open[i].text); } K.tasks.remove(open[i].id); return C.warn('removed: ' + open[i].text); }
        var list = sub === 'due' ? K.tasks.dueSoon(0) : open;
        if (!list.length) return C.dim(sub === 'due' ? 'nothing due today' : 'no open tasks · `task add <text>`');
        return list.map(function (t) { var n = open.indexOf(t) + 1, late = t.due && t.due < fmtDate(new Date()); return C.dim(lpad(n, 3) + '  ') + (t.prio === 'high' ? C.err('! ') : '  ') + esc(t.text) + (t.due ? ' ' + (late ? C.err('(' + t.due + ')') : C.dim('(' + t.due + ')')) : ''); }).join('\n');
      });

      def('remind', 'productivity', 'remind <minutes> <text> | remind at <YYYY-MM-DD HH:MM> <text> | remind list', 'Reminders that survive a reload (shared with Tasks & Reminders).', function (a) {
        if (!a[0] || a[0] === 'list') { var r = K.rem.upcoming(); return r.length ? table(r.map(function (x) { return [x.at.replace('T', ' '), x.repeat !== 'none' ? x.repeat : '', x.text]; }), ['WHEN', 'REPEAT', 'TEXT']) : C.dim('no upcoming reminders'); }
        var at;
        if (a[0] === 'at') { need(a, 4, 'remind at <YYYY-MM-DD> <HH:MM> <text>'); at = a[1] + 'T' + a[2]; a = a.slice(3); }
        else { var m = num(a[0], 'minutes'); if (m <= 0 || m > 525600) fail('remind: 1 minute to 1 year'); var d = new Date(Date.now() + m * 6e4); at = fmtDate(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); a = a.slice(1); }
        need(a, 1, 'remind <minutes> <text>');
        var x = K.rem.add(a.join(' '), at, 'none'); if (!x) fail('remind: check the date and time');
        return C.ok('reminder set for ' + at.replace('T', ' '));
      });

      def('fin', 'productivity', 'fin [summary|list [YYYY-MM]|add <amount> <category> [note…] [--car ID]|budget|bills]', 'Money: spending, budgets and bills (same ledger as the Finance app).', function (a) {
        a = a.slice(); var sub = a[0] || 'summary', B = K.fin.load(), ym = fmtDate(new Date()).slice(0, 7);
        if (sub === 'add') {
          a.shift(); var car = optArg(a, '--car'); need(a, 2, 'fin add <amount> <category> [note]');
          var cat = K.fin.CATS.filter(function (c) { return c.toLowerCase() === a[1].toLowerCase(); })[0] || 'Other';
          var e = K.fin.addExpense({ amount: num(a[0], 'amount'), cat: cat, note: a.slice(cat === 'Other' && a[1].toLowerCase() !== 'other' ? 1 : 2).join(' '), vehicle: car });
          return e ? C.ok('recorded ' + money(e.amount) + ' · ' + e.cat) + (e.note ? C.dim(' · ' + e.note) : '') : C.err('amount must be above zero');
        }
        if (sub === 'list') { var m = a[1] && /^\d{4}-\d{2}$/.test(a[1]) ? a[1] : ym, l = K.fin.month(m, B).sort(function (x, y) { return x.date < y.date ? -1 : 1; }); return l.length ? table(l.map(function (s) { return [s.date, s.cat, money(s.amount), s.note || '']; }), ['DATE', 'CATEGORY', 'AMOUNT', 'NOTE']) + '\n' + C.dim('total ' + money(K.fin.spentIn(m, '', B))) : C.dim('no spending in ' + m); }
        if (sub === 'budget') return B.budget.length ? B.budget.map(function (b) { var u = K.fin.spentIn(ym, b.cat, B), pc = b.limit ? Math.min(100, Math.round(100 * u / b.limit)) : 0, n = Math.round(pc / 5); return pad(b.cat, 14) + '[' + (u > b.limit ? C.err('■'.repeat(n)) : C.acc('■'.repeat(n))) + C.dim('·'.repeat(20 - n)) + '] ' + money(u) + C.dim(' / ' + money(b.limit)); }).join('\n') : C.dim('no budgets · set them in the Finance app');
        if (sub === 'bills') return B.recurring.length ? table(B.recurring.map(function (r) { return [r.label, money(r.amount), r.repeat, r.cat]; }), ['BILL', 'AMOUNT', 'REPEATS', 'CATEGORY']) : C.dim('no bills');
        var spent = K.fin.spentIn(ym, '', B), bud = B.budget.reduce(function (s, b) { return s + (+b.limit || 0); }, 0), nx = window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, 45)[0] : null;
        return table([['spent this month', money(spent)], ['budget', bud ? money(bud) + ' (' + money(bud - spent) + ' left)' : '—'], ['transactions', String(K.fin.month(ym, B).length)], ['next money in', nx ? nx.date + ' · ' + nx.label + ' · ' + money(nx.amount) : '—']]);
      });

      def('maint', 'data', 'maint [due|<vehicle-id> [log <job> [km] [cost]]]', 'Vehicle maintenance: what is due and service history.', function (a) {
        var due = K.garage.dueList();
        if (!a[0] || a[0] === 'due') return due.length ? due.map(function (x) { return (x.st.state === 'due' ? C.err('DUE ') : C.warn('SOON')) + '  ' + pad(x.car.model, 12) + pad(x.plan.item, 22) + C.dim(x.st.left); }).join('\n') : C.ok('nothing due') + C.dim(' · add schedules in the Garage app');
        var c = K.garage.get(a[0]); if (!c) fail('maint: no vehicle "' + a[0] + '" (try: ' + K.garage.owned().map(function (x) { return x.id; }).join(', ') + ')');
        if (a[1] === 'log') { need(a, 3, 'maint <id> log <job> [km] [cost]'); var nums = a.slice(3).map(parseFloat); var s = K.garage.logService(c.id, { item: a[2].replace(/-/g, ' '), odo: nums[0] || '', parts: nums[1] || 0 }); return C.ok('logged ' + s.item + ' on the ' + c.model) + (s.parts ? C.dim(' · ' + money(s.parts) + ' added to Finance') : ''); }
        var r = c.rec;
        return C.b(c.year + ' ' + c.make + ' ' + c.model) + C.dim(' · ' + (K.garage.odometer(c.id) ? K.garage.odometer(c.id).toLocaleString('en-CA') + ' km' : 'odometer not set')) + '\n' +
          (r.plans.length ? r.plans.map(function (p) { var st = K.garage.planStatus(c, p); return '  ' + (st.state === 'due' ? C.err('●') : st.state === 'soon' ? C.warn('●') : st.state === 'ok' ? C.ok('●') : C.dim('○')) + ' ' + pad(p.item, 22) + C.dim(st.left); }).join('\n') : C.dim('  no schedules')) +
          (r.services.length ? '\n' + C.dim('history') + '\n' + r.services.slice(0, 8).map(function (s) { return '  ' + C.dim(s.date) + '  ' + esc(s.item) + (s.odo ? C.dim(' @ ' + s.odo + ' km') : ''); }).join('\n') : '');
      });

      def('proj', 'data', 'proj [<id>|<id> add <task>|<id> board]', 'Project workspaces: progress, tasks and boards.', function (a) {
        var ps = K.proj.list();
        if (!a[0]) return ps.map(function (p) { var pc = K.proj.progress(p), n = Math.round(pc / 5); return C.dim(pad(p.code, 9)) + C.link(pad(p.name, 26), 'proj ' + p.id) + '[' + C.acc('■'.repeat(n)) + C.dim('·'.repeat(20 - n)) + '] ' + lpad(pc, 3) + '%  ' + C.dim(p.status); }).join('\n');
        var p = ps.filter(function (x) { return x.id === a[0] || x.code.toLowerCase() === a[0].toLowerCase(); })[0]; if (!p) fail('proj: no project "' + a[0] + '"');
        if (a[1] === 'add') { need(a, 3, 'proj <id> add <task>'); p.m.tasks.push({ id: Date.now().toString(36), text: clean(a.slice(2).join(' '), 120), status: 'todo', prio: 'normal', due: '', deps: [] }); K.proj.note(p.id, 'Task added from ksh'); K.proj.save(); return C.ok('added to ' + p.name); }
        if (a[1] === 'board') { api.openApp('projects', p.id); return C.ok('opening ' + p.name); }
        var cols = { todo: [], doing: [], done: [] }; p.m.tasks.forEach(function (t) { (cols[t.status] || cols.todo).push(t.text); });
        var rows = Math.max(cols.todo.length, cols.doing.length, cols.done.length, 1), out = [pad('TO DO', 26) + pad('DOING', 26) + 'DONE'];
        for (var i = 0; i < rows; i++) out.push(pad((cols.todo[i] || '').slice(0, 24), 26) + pad((cols.doing[i] || '').slice(0, 24), 26) + (cols.done[i] || '').slice(0, 24));
        return C.b(p.name) + C.dim(' · ' + K.proj.progress(p) + '% · ' + (K.proj.CATS[p.cat] || '')) + '\n' + C.dim(out[0]) + '\n' + esc(out.slice(1).join('\n'));
      });

      def('contacts', 'productivity', 'contacts [search]', 'Search the Contacts app.', function (a) {
        var q = a.join(' ').toLowerCase(), l = K.contacts.all().filter(function (c) { return !q || [c.name, c.org, c.role, c.tags, c.email].join(' ').toLowerCase().indexOf(q) > -1; });
        return l.length ? table(l.map(function (c) { return [c.name, c.role || '', c.phone || '', c.email || '']; }), ['NAME', 'ROLE', 'PHONE', 'EMAIL']) : C.dim(q ? 'no matches' : 'no contacts yet · open the Contacts app');
      });

      def('habit', 'productivity', 'habit [list|done <n>]', 'Tick off today\'s habits.', function (a) {
        var hs = K.habits.all(), t0 = fmtDate(new Date());
        if (a[0] === 'done') { var h = hs[parseInt(a[1], 10) - 1]; if (!h) fail('habit: no habit #' + a[1]); var dd = Object.assign({}, h.days); dd[t0] = 1; K.habits.update(h.id, { days: dd }); return C.ok('✓ ' + h.name); }
        return hs.length ? hs.map(function (h, i) { return C.dim(lpad(i + 1, 3) + '  ') + (h.days[t0] ? C.ok('✓ ') : C.dim('· ')) + esc(h.name); }).join('\n') : C.dim('no habits · open the Habit Tracker');
      });

      def('journal', 'productivity', 'journal [new <title>|list]', 'Your private journal (Journal app).', function (a) {
        if (a[0] === 'new') { var j = K.journal.add({ date: fmtDate(new Date()), title: clean(a.slice(1).join(' '), 80) || fmtDate(new Date()), body: '', mood: '', tags: '' }); api.openApp('journal', j.id); return C.ok('new entry: ' + j.title); }
        var l = K.journal.all().slice().sort(function (x, y) { return x.date < y.date ? 1 : -1; }).slice(0, 10);
        return l.length ? l.map(function (j) { return C.dim(j.date) + '  ' + C.link(j.title || 'untitled', 'open journal'); }).join('\n') : C.dim('no entries · `journal new <title>`');
      });

      def('lookup', 'system', 'lookup <text>', 'Search everything in KSAN: tasks, notes, files, contacts, expenses, services, projects.', function (a) {
        need(a, 1, 'lookup <text>'); var r = K.search(a.join(' '));
        return r.length ? r.slice(0, 20).map(function (x) { return C.dim(pad(x.kind, 13)) + esc(x.label); }).join('\n') : C.dim('nothing found');
      });

      def('backup', 'system', 'backup [now|list|export]', 'Snapshots of all KSAN data (kept in this browser).', function (a) {
        if (a[0] === 'now') return K.data.snapshot('Backup from ksh').then(function (s) { return C.ok('snapshot saved') + C.dim(' · ' + K.bytes(s.bytes)); });
        if (a[0] === 'export') { K.data.exportAll(false); return C.ok('downloading ksan-backup.json'); }
        return K.data.snapshots().then(function (l) { return l.length ? table(l.map(function (s) { return [new Date(s.t).toLocaleString('en-CA'), K.bytes(s.bytes || 0), s.reason]; }), ['WHEN', 'SIZE', 'REASON']) : C.dim('no snapshots yet · `backup now`'); });
      });

      def('activity', 'system', 'activity [n]', 'Recent activity across every app.', function (a) {
        var n = Math.min(100, parseInt(a[0], 10) || 15), l = K.activity().slice(0, n);
        return l.length ? l.map(function (x) { var d = new Date(x.t); return C.dim(fmtDate(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')) + '  ' + C.dim(pad(x.app, 9)) + esc(x.text); }).join('\n') : C.dim('no activity yet');
      });

      def('clip', 'system', 'clip [n]', 'Clipboard history from inside KSAN; `clip 2` copies entry 2 again.', function (a) {
        var l = K.clip.list();
        if (a[0]) { var x = l[parseInt(a[0], 10) - 1]; if (!x) fail('clip: no entry #' + a[0]); return K.clip.copy(x.text).then(function () { return C.ok('copied entry ' + a[0]); }); }
        return l.length ? l.slice(0, 15).map(function (x, i) { return C.dim(lpad(i + 1, 3) + '  ') + esc(x.text.replace(/\s+/g, ' ').slice(0, 70)); }).join('\n') : C.dim('nothing copied yet');
      });

      def('xdg-open', 'files', 'xdg-open <file>', 'Open a file in the app that handles it (Editor, Viewer, Photos, Archive…).', function (a) {
        need(a, 1, 'xdg-open <file>'); var p = norm(a[0]); if (!K.fs.exists(p)) fail('xdg-open: ' + a[0] + ': no such file'); K.fs.open(p); return C.ok('opening ' + p.replace(HOME, '~'));
      });
      var oldOpen = CMD.open.fn;
      CMD.open.fn = function (a) { if (a[0] && /[\/.]/.test(a[0]) && !/\.html(#.*)?$/.test(a[0]) && K.fs.exists(norm(a[0]))) { var st = K.fs.stat(norm(a[0])); if (st.type === 'dir') { api.openApp('files', st.path); return C.ok('opening ' + st.path.replace(HOME, '~')); } K.fs.open(st.path); return C.ok('opening ' + st.path.replace(HOME, '~')); } return oldOpen.apply(this, arguments); };
    })(api.K);
