
  /* ================================================================ apps */
  function tabs(body, names, onSel) {
    var bar = '<div class="seg" role="tablist">' + names.map(function (n, i) { return '<button type="button" role="tab" aria-selected="' + (i ? 'false' : 'true') + '" data-tab="' + i + '">' + esc(n) + '</button>'; }).join('') + '</div>';
    return { html: bar, bind: function () {
      var bs = $$('.seg [role=tab]', body);
      bs.forEach(function (b, i) {
        b.addEventListener('click', function () { bs.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); onSel(i); });
        b.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          var j = (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length; bs[j].focus(); bs[j].click();
        });
      });
      onSel(0);
    } };
  }
  function empty(t) { return '<p class="empty-note">' + esc(t) + '</p>'; }
  function lifetime(body, ev, fn) { on(ev, function () { if (body.isConnected) fn(); }); }

  /* ---------- Command Center ---------- */
  app({ id: 'command', title: 'Command Center', file: 'command.app', icon: 'command', w: 620, dock: true, desk: true, keys: 'dashboard home overview widgets',
    render: function (body) {
      function draw() {
        var h = new Date().getHours(), greet = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
        var open = tasks.filter(function (t) { return !t.done; }).length, nc = nextCount();
        var pins = ['planner', 'projects', 'library', 'aviation', 'terminal', 'notes'];
        var order = widgetOrder();
        body.innerHTML =
          '<div class="cc-head"><div><span class="label">' + esc(new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })) + '</span><h2>' + greet + '.</h2></div>' +
          '<button class="btn" type="button" data-pal>' + icon('search') + 'Search <span class="kbd">Ctrl K</span></button></div>' +
          '<div class="tiles">' +
            '<button type="button" class="tile" data-go="planner"><span class="label">Open tasks</span><b>' + open + '</b><span>' + (tasks.length - open) + ' done</span></button>' +
            '<button type="button" class="tile" data-go="planner"><span class="label">Next countdown</span><b>' + (nc ? esc(dhm(nc.ms - Date.now())) : '—') + '</b><span>' + (nc ? esc(nc.title) : 'none set') + '</span></button>' +
            '<button type="button" class="tile" data-go="projects"><span class="label">Active projects</span><b>' + (D.projects || []).filter(function (p) { return p.status === 'active'; }).length + '</b><span>' + (D.projects || []).length + ' total</span></button>' +
            '<button type="button" class="tile" data-go="goals"><span class="label">Achievements</span><b>' + Object.keys(got).length + '/' + ACH.length + '</b><span>' + unread() + ' unread alerts</span></button>' +
          '</div>' +
          '<div class="cc-grid"><section><span class="label">Quick launch</span><div class="pins">' + pins.map(function (id) { return '<button type="button" data-go="' + id + '">' + icon(APPS[id].icon) + '<span>' + esc(APPS[id].title) + '</span></button>'; }).join('') + '</div>' +
          '<span class="label" style="margin-top:18px">Recently opened</span><ul class="rlist">' + (recent.filter(function (r) { return APPS[r.id] && r.id !== 'command'; }).slice(0, 5).map(function (r) {
            return '<li><button type="button" data-go="' + r.id + '">' + icon(APPS[r.id].icon) + '<span>' + esc(APPS[r.id].title) + '</span><time>' + ago(r.t) + '</time></button></li>';
          }).join('') || '<li class="empty-note">Nothing yet.</li>') + '</ul></section>' +
          '<section><span class="label">Desktop widgets</span><ul class="warrange">' + order.map(function (o, i) {
            var wd = WIDGETS[o.id]; if (!wd) return '';
            return '<li><label><input type="checkbox" data-wtoggle="' + o.id + '"' + (o.on ? ' checked' : '') + '> ' + icon(wd.icon) + esc(wd.title) + '</label>' +
              '<span><button type="button" class="icon-btn" data-wmove="' + i + ',-1" aria-label="Move ' + esc(wd.title) + ' up"' + (i ? '' : ' disabled') + '>' + icon('up') + '</button>' +
              '<button type="button" class="icon-btn" data-wmove="' + i + ',1" aria-label="Move ' + esc(wd.title) + ' down"' + (i < order.length - 1 ? '' : ' disabled') + '>' + icon('down') + '</button></span></li>';
          }).join('') + '</ul></section></div>';
        $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
        $('[data-pal]', body).addEventListener('click', openPalette);
        $$('[data-wtoggle]', body).forEach(function (c) { c.addEventListener('change', function () { setWidget(c.dataset.wtoggle, c.checked); }); });
        $$('[data-wmove]', body).forEach(function (b) { b.addEventListener('click', function () { var p = b.dataset.wmove.split(','); moveWidget(+p[0], +p[1]); var f = $('[data-wmove="' + (+p[0] + +p[1]) + ',' + p[1] + '"]', body); if (f && !f.disabled) f.focus(); }); });
      }
      draw();
      ['tasks', 'recent', 'widgets', 'notifs', 'counts', 'ach'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Planner ---------- */
  app({ id: 'planner', title: 'Planner', file: 'planner.app', icon: 'planner', w: 700, dock: true, desk: true, keys: 'calendar events tasks schedule countdown milestones',
    render: function (body) {
      var view = new Date(); view.setDate(1);
      var sel = ymd(new Date());
      function draw() {
        var y = view.getFullYear(), m = view.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
        var evs = allEvents(), today = ymd(new Date());
        var cells = '';
        for (var i = 0; i < first; i++) cells += '<span class="cal-pad"></span>';
        for (var d = 1; d <= days; d++) {
          var key = y + '-' + pad(m + 1) + '-' + pad(d), list = evs.filter(function (e) { return e.date === key; });
          cells += '<button type="button" class="cal-day' + (key === today ? ' today' : '') + (key === sel ? ' sel' : '') + '" data-day="' + key + '" aria-label="' + d + ' ' + MONTHS[m] + (list.length ? ', ' + list.length + ' events' : '') + '"' + (key === sel ? ' aria-pressed="true"' : '') + '>' +
            d + (list.length ? '<i>' + list.slice(0, 3).map(function (e) { return '<em class="t-' + esc(e.type) + '"></em>'; }).join('') + '</i>' : '') + '</button>';
        }
        var selList = evs.filter(function (e) { return e.date === sel; });
        var up = evs.filter(function (e) { return e.date >= today; }).slice(0, 6);
        var counts = allCounts().filter(function (c) { return c.ms > Date.now(); });
        body.innerHTML = '<div class="planner"><div class="cal">' +
          '<div class="cal-head"><button type="button" class="icon-btn" data-nav="-1" aria-label="Previous month">' + icon('left') + '</button><b>' + MONTHS[m] + ' ' + y + '</b><button type="button" class="icon-btn" data-nav="1" aria-label="Next month">' + icon('right') + '</button><button type="button" class="btn small" data-today>Today</button></div>' +
          '<div class="cal-dow">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
          '<div class="cal-grid">' + cells + '</div>' +
          '<div class="legend"><span><em class="t-event"></em>event</span><span><em class="t-task"></em>task</span><span><em class="t-milestone"></em>milestone</span></div></div>' +
          '<div class="plan-side"><section><span class="label">' + esc(parseDay(sel).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })) + '</span><ul class="evlist">' +
            (selList.map(function (e) { return '<li><em class="t-' + esc(e.type) + '"></em><span>' + esc(e.title) + (e.example ? ' <small class="ex">example</small>' : '') + '</span>' +
              '<button type="button" class="icon-btn" data-cd="' + esc(e.date) + '|' + esc(e.title) + '" aria-label="Add countdown to ' + esc(e.title) + '">' + icon('clock') + '</button>' +
              (e.builtin ? '' : '<button type="button" class="icon-btn" data-del="' + esc(e.id) + '" aria-label="Delete ' + esc(e.title) + '">' + icon('trash') + '</button>') + '</li>'; }).join('') || '<li class="empty-note">Nothing scheduled.</li>') + '</ul>' +
            '<form class="addform" data-add novalidate><input class="input" name="t" maxlength="60" placeholder="Add to this day…" aria-label="New item title" required><select class="input" name="k" aria-label="Type"><option value="event">Event</option><option value="task">Task</option><option value="milestone">Milestone</option></select><button class="btn primary" type="submit" aria-label="Add">' + icon('plus') + '</button></form></section>' +
          '<section><span class="label">Upcoming</span><ul class="evlist compact">' + (up.map(function (e) { return '<li><em class="t-' + esc(e.type) + '"></em><span>' + esc(e.title) + '</span><time>' + esc(parseDay(e.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) + '</time></li>'; }).join('') || '<li class="empty-note">Clear skies.</li>') + '</ul></section>' +
          '<section><span class="label">Countdowns</span><ul class="evlist compact">' + (counts.map(function (c) { return '<li>' + icon('clock') + '<span>' + esc(c.title) + '</span><time>' + esc(dhm(c.ms - Date.now())) + '</time>' + (c.builtin ? '' : '<button type="button" class="icon-btn" data-delc="' + esc(c.id) + '" aria-label="Delete countdown">' + icon('trash') + '</button>') + '</li>'; }).join('') || '<li class="empty-note">None yet.</li>') + '</ul></section></div></div>';
        $$('[data-nav]', body).forEach(function (b) { b.addEventListener('click', function () { view.setMonth(view.getMonth() + +b.dataset.nav); draw(); }); });
        $('[data-today]', body).addEventListener('click', function () { view = new Date(); view.setDate(1); sel = ymd(new Date()); draw(); });
        $$('[data-day]', body).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.day; draw(); var f = $('[data-day="' + sel + '"]', body); if (f) f.focus(); }); });
        $$('[data-del]', body).forEach(function (b) { b.addEventListener('click', function () { myEvents = myEvents.filter(function (e) { return e.id !== b.dataset.del; }); store('ksan.events', myEvents); emit('events'); }); });
        $$('[data-delc]', body).forEach(function (b) { b.addEventListener('click', function () { myCounts = myCounts.filter(function (c) { return c.id !== b.dataset.delc; }); store('ksan.countdowns', myCounts); emit('counts'); }); });
        $$('[data-cd]', body).forEach(function (b) { b.addEventListener('click', function () { var p = b.dataset.cd.split('|'); addCountdown(p[1], p[0] + 'T09:00'); notify('Countdown added', p[1], 'clock'); }); });
        $('[data-add]', body).addEventListener('submit', function (e) {
          e.preventDefault(); var t = clean(this.t.value, 60);
          if (!t) { this.t.focus(); return; }
          myEvents.push({ id: uid(), date: sel, title: t, type: ['event', 'task', 'milestone'].indexOf(this.k.value) > -1 ? this.k.value : 'event' });
          store('ksan.events', myEvents); award('planner'); emit('events');
          var inp = $('[data-add] [name=t]', body); if (inp) inp.focus();
        });
      }
      draw();
      ['events', 'counts'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Projects Hub ---------- */
  function projectWindow(p) {
    var id = 'prj-' + p.id;
    if (!APPS[id]) app({ id: id, hidden: true, title: p.name, file: p.id + '.prj', icon: 'projects', w: 560,
      render: function (body) {
        var pc = phasePct(p);
        body.innerHTML = '<div class="prj"><div class="prj-head"><span class="label">' + esc(p.code) + '</span><h2>' + esc(p.name) + '</h2><p class="muted">' + fmt(p.summary) + '</p>' +
          '<div class="prj-meter"><span class="pill ' + (p.status === 'active' ? 'active' : p.status === 'paused' ? 'paused' : 'done') + '">' + esc(p.status) + '</span><div class="progress"><i style="--p:' + pc + '%"></i></div><b>' + pc + '%</b></div></div>' +
          '<ol class="phases">' + p.phases.map(function (x) { return '<li class="' + esc(x[1]) + '">' + esc(x[0]) + '</li>'; }).join('') + '</ol>' +
          '<dl class="docs">' + (p.docs || []).map(function (d) { return '<dt>' + esc(d[0]) + '</dt><dd>' + fmt(d[1]) + '</dd>'; }).join('') + '</dl>' +
          '<span class="label">Gallery</span><div class="ph-row">' + (p.gallery || []).map(function (g, i) { return placeholder(g, i); }).join('') + '</div>' +
          '<div class="actions"><a class="btn primary" href="' + esc(p.page) + '">Open full write-up →</a><div class="stack">' + p.tags.map(function (t) { return '<span class="tag plain">' + esc(t) + '</span>'; }).join('') + '</div></div></div>';
      } });
    openApp(id);
  }
  function placeholder(label, i) {
    var pats = ['<path d="M0 30h120M0 60h120M30 0v90M60 0v90M90 0v90" stroke-dasharray="2 4"/><circle cx="60" cy="45" r="16"/><path d="M44 45h32M60 29v32"/>',
      '<rect x="22" y="22" width="76" height="46" rx="4"/><path d="M22 52l20-14 16 12 12-8 28 18"/>',
      '<path d="M10 70 40 30l22 22 16-14 32 32"/><circle cx="88" cy="24" r="7"/>'];
    return '<figure class="ph"><svg viewBox="0 0 120 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1">' + pats[i % pats.length] + '</svg><figcaption>' + esc(label) + '<span>photo pending</span></figcaption></figure>';
  }
  app({ id: 'projects', title: 'Projects Hub', file: 'projects.hub', icon: 'projects', w: 640, dock: true, desk: true, keys: 'builds work progress gear civic ac',
    render: function (body) {
      body.innerHTML = '<div class="hub">' + (D.projects || []).map(function (p, i) {
        var pc = phasePct(p), now = (p.phases.filter(function (x) { return x[1] === 'now'; })[0] || ['Complete'])[0];
        return '<button type="button" class="hub-card" data-p="' + i + '"><span class="hub-top"><span class="label">' + esc(p.code) + '</span><span class="pill ' + (p.status === 'active' ? 'active' : p.status === 'paused' ? 'paused' : 'done') + '">' + esc(p.status) + '</span></span>' +
          '<b>' + esc(p.name) + '</b><span class="muted">' + fmt(p.summary) + '</span>' +
          '<span class="ring" style="--p:' + pc + '"><span>' + pc + '%</span></span><span class="hub-now">' + icon('pulse') + esc(now) + '</span></button>';
      }).join('') + '</div><p class="fine">Progress = phases complete. Open a card for docs and gallery.</p>';
      $$('[data-p]', body).forEach(function (b) { b.addEventListener('click', function () { projectWindow(D.projects[+b.dataset.p]); }); });
    } });

  /* ---------- Knowledge Library ---------- */
  app({ id: 'library', title: 'Knowledge Library', file: 'library.app', icon: 'library', w: 720, h: 470, dock: true, desk: true, flush: true, keys: 'notes reference search knowledge boolean arinc',
    render: function (body, arg) {
      var cats = ['All'].concat((D.library || []).map(function (n) { return n.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; })).concat(['Resources']);
      var cat = 'All', q = '', cur = 0;
      body.innerHTML = '<div class="lib"><nav class="lib-cats" aria-label="Collections">' + cats.map(function (c) { return '<button type="button" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</nav>' +
        '<div class="lib-list"><input class="input" type="search" placeholder="Search the library…" aria-label="Search the library" data-q maxlength="60"><ul data-list></ul></div><article class="lib-read" data-read aria-live="polite"></article></div>';
      function items() {
        return (D.library || []).filter(function (n) { return (cat === 'All' || n.cat === cat) && (!q || (n.title + ' ' + n.body + ' ' + n.cat).toLowerCase().indexOf(q) > -1); });
      }
      function draw() {
        $$('[data-c]', body).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === cat ? 'true' : 'false'); });
        var L = $('[data-list]', body), R = $('[data-read]', body);
        if (cat === 'Resources') {
          L.innerHTML = (D.resources || []).map(function (r) { return '<li><a href="' + esc(r[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(r[0]) + '<span>' + esc(r[1].replace(/^https?:\/\//, '').split('/')[0]) + ' ↗</span></a></li>'; }).join('');
          R.innerHTML = '<span class="label">Resources</span><h3>Saved references</h3><p class="muted">Official sources worth keeping close. Links open in a new tab.</p>';
          return;
        }
        var it = items(); cur = clamp(cur, 0, Math.max(0, it.length - 1));
        L.innerHTML = it.map(function (n, i) { return '<li><button type="button" data-n="' + i + '"' + (i === cur ? ' aria-current="true"' : '') + '><b>' + esc(n.title) + '</b><span>' + esc(n.cat) + '</span></button></li>'; }).join('') || '<li class="empty-note">No matches.</li>';
        var n = it[cur];
        R.innerHTML = n ? '<span class="label">' + esc(n.cat) + '</span><h3>' + esc(n.title) + '</h3><p>' + fmt(n.body) + '</p>' : '';
        $$('[data-n]', L).forEach(function (b) { b.addEventListener('click', function () { cur = +b.dataset.n; draw(); var f = $('[data-n="' + cur + '"]', body); if (f) f.focus(); }); });
      }
      $$('[data-c]', body).forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.c; cur = 0; draw(); }); });
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 60).toLowerCase(); cur = 0; draw(); });
      if (arg) { q = String(arg).toLowerCase(); $('[data-q]', body).value = arg; }
      draw();
    } });

  /* ---------- Analytics ---------- */
  app({ id: 'analytics', title: 'Analytics', file: 'analytics.app', icon: 'analytics', w: 660, dock: true, keys: 'stats charts graphs progress usage',
    render: function (body) {
      function draw() {
        var P = D.projects || [], done = tasks.filter(function (t) { return t.done; }).length, tp = tasks.length ? Math.round(done / tasks.length * 100) : 0;
        var M = D.milestones || [], md = M.filter(function (m) { return m.state === 'done'; }).length;
        var usage = Object.keys(stats.apps).filter(function (k) { return APPS[k] && !APPS[k].hidden; }).map(function (k) { return [k, stats.apps[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
        var umax = usage.length ? usage[0][1] : 1;
        var C = 2 * Math.PI * 34;
        body.innerHTML = '<div class="an">' +
          '<div class="tiles">' +
            '<div class="tile"><span class="label">Projects</span><b>' + P.length + '</b><span>' + P.filter(function (p) { return p.status === 'active'; }).length + ' active</span></div>' +
            '<div class="tile"><span class="label">Milestones</span><b>' + md + '/' + M.length + '</b><span>completed</span></div>' +
            '<div class="tile"><span class="label">Notes</span><b>' + notes.length + '</b><span>in this browser</span></div>' +
            '<div class="tile"><span class="label">Achievements</span><b>' + Object.keys(got).length + '</b><span>of ' + ACH.length + '</span></div>' +
          '</div><div class="an-grid">' +
          '<section><span class="label">Project progress · phases complete</span>' + P.map(function (p) { var pc = phasePct(p); return '<div class="hbar"><span>' + esc(p.name) + '</span><div class="progress"><i style="--p:' + pc + '%"></i></div><b>' + pc + '%</b></div>'; }).join('') + '</section>' +
          '<section class="donut-wrap"><span class="label">Task completion</span><svg viewBox="0 0 80 80" class="donut" role="img" aria-label="' + tp + '% of tasks complete"><circle cx="40" cy="40" r="34"/><circle cx="40" cy="40" r="34" class="fg" stroke-dasharray="' + (C * tp / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/><text x="40" y="44">' + tp + '%</text></svg><span class="muted">' + done + ' of ' + tasks.length + ' tasks</span></section>' +
          '<section class="wide"><span class="label">App usage · opens in this browser</span>' + (usage.length ? '<div class="vbars">' + usage.map(function (u) { return '<div><i style="height:' + Math.max(6, u[1] / umax * 100) + '%"></i><b>' + u[1] + '</b><span>' + esc(APPS[u[0]].title.split(' ')[0]) + '</span></div>'; }).join('') + '</div>' : empty('Open a few apps to see usage.')) + '</section>' +
          '<section class="wide"><span class="label">Goal track</span><div class="goal-track">' + M.map(function (m) { return '<span class="gt st-' + esc(m.state) + '" title="' + esc(m.title) + '"></span>'; }).join('') + '</div><p class="fine">Each segment is a milestone from Goals: done, in progress, or locked.</p></section>' +
          '</div><p class="fine">All figures come from os-data.js and from activity in this browser. Nothing is sent anywhere.</p></div>';
      }
      draw();
      ['tasks', 'notes', 'ach', 'recent'].forEach(function (ev) { lifetime(body, ev, draw); });
    } });

  /* ---------- Aviation Center ---------- */
  var PHON = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];
  app({ id: 'aviation', title: 'Aviation Center', file: 'aviation.app', icon: 'aviation', w: 680, h: 520, dock: true, desk: true, keys: 'aircraft ata systems isa atmosphere phonetic gear avionics',
    render: function (body) {
      var t = tabs(body, ['Systems', 'Tools', 'Phonetic', 'Gear project'], function (i) {
        var p = $('[data-pane]', body);
        if (i === 0) {
          p.innerHTML = '<p class="muted">ATA 100 chapter numbers organize every maintenance manual. A quick reference to the chapters closest to avionics work:</p><table class="ata"><thead><tr><th>ATA</th><th>System</th><th>Covers</th></tr></thead><tbody>' +
            (D.ata || []).map(function (r) { return '<tr><td class="mono">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="muted">' + esc(r[2]) + '</td></tr>'; }).join('') + '</tbody></table>';
        } else if (i === 1) {
          p.innerHTML = '<div class="tools"><form class="tool" data-isa><span class="label">ISA calculator</span><label>Pressure altitude (ft)<input class="input" name="alt" type="number" min="-2000" max="36000" step="100" value="5000"></label><output data-isa-out></output><p class="fine">Troposphere model, valid up to 36,089 ft.</p></form>' +
            '<form class="tool" data-conv><span class="label">Converter</span><label>Value<input class="input" name="v" type="number" step="any" value="100"></label><label>Convert<select class="input" name="k">' +
            [['kt-kmh', 'knots → km/h'], ['kmh-kt', 'km/h → knots'], ['ft-m', 'feet → metres'], ['m-ft', 'metres → feet'], ['inhg-hpa', 'inHg → hPa'], ['hpa-inhg', 'hPa → inHg'], ['nm-km', 'NM → km'], ['lb-kg', 'lb → kg']].map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') +
            '</select></label><output data-conv-out></output></form></div>';
          var isa = $('[data-isa]', p), conv = $('[data-conv]', p);
          function calcIsa() {
            var h = clamp(parseFloat(isa.alt.value) || 0, -2000, 36089);
            var T = 15 - 0.0019812 * h, P = 1013.25 * Math.pow(1 - 6.8756e-6 * h, 5.2559);
            $('[data-isa-out]', p).innerHTML = '<span><b>' + T.toFixed(1) + ' °C</b>temperature</span><span><b>' + P.toFixed(1) + ' hPa</b>pressure</span><span><b>' + (P / 33.8639).toFixed(2) + ' inHg</b>pressure</span><span><b>' + (P / 1013.25 * 288.15 / (T + 273.15) * 100).toFixed(1) + ' %</b>density vs sea level</span>';
          }
          var F = { 'kt-kmh': [1.852, 'km/h'], 'kmh-kt': [1 / 1.852, 'kt'], 'ft-m': [0.3048, 'm'], 'm-ft': [1 / 0.3048, 'ft'], 'inhg-hpa': [33.8639, 'hPa'], 'hpa-inhg': [1 / 33.8639, 'inHg'], 'nm-km': [1.852, 'km'], 'lb-kg': [0.45359237, 'kg'] };
          function calcConv() {
            var v = parseFloat(conv.v.value), f = F[conv.k.value];
            $('[data-conv-out]', p).innerHTML = isFinite(v) && f ? '<span><b>' + (v * f[0]).toLocaleString('en-CA', { maximumFractionDigits: 3 }) + ' ' + f[1] + '</b>result</span>' : '<span class="muted">Enter a number.</span>';
          }
          isa.addEventListener('input', calcIsa); conv.addEventListener('input', calcConv);
          isa.addEventListener('submit', function (e) { e.preventDefault(); }); conv.addEventListener('submit', function (e) { e.preventDefault(); });
          calcIsa(); calcConv();
        } else if (i === 2) {
          p.innerHTML = '<label class="spell"><span class="label">Spell it out</span><input class="input" data-spell maxlength="24" placeholder="Type a callsign or registration" aria-label="Text to spell phonetically"></label><p class="spell-out" data-spell-out aria-live="polite"></p><div class="phon">' +
            PHON.map(function (w) { return '<span><b>' + w[0] + '</b>' + w + '</span>'; }).join('') + '</div>';
          $('[data-spell]', p).addEventListener('input', function () {
            var NUM = ['Zero', 'One', 'Two', 'Tree', 'Four', 'Fife', 'Six', 'Seven', 'Eight', 'Niner'];
            $('[data-spell-out]', p).textContent = this.value.toUpperCase().split('').map(function (c) {
              if (c >= 'A' && c <= 'Z') return PHON[c.charCodeAt(0) - 65];
              if (c >= '0' && c <= '9') return NUM[+c];
              return c === '-' ? 'dash' : '';
            }).filter(Boolean).join(' · ');
          });
        } else {
          var gp = (D.projects || []).filter(function (x) { return x.id === 'majin-cb'; })[0];
          p.innerHTML = '<div class="gear-demo"><div><span class="label">Indication panel · live logic</span><p class="muted">Flip the selector and the position switch to see the same logic the firmware runs: GEAR_UNSAFE = S · <span class="ov">N</span>.</p>' +
            '<div class="gear-ctl"><label><input type="checkbox" data-s> Selector DOWN (S)</label><label><input type="checkbox" data-n> Position confirmed (N)</label></div></div>' +
            '<div class="lamps" aria-live="polite"><span class="lamp blue" data-l="up">UP</span><span class="lamp yellow" data-l="cmd">DN CMD</span><span class="lamp green" data-l="ok">DOWN</span><span class="lamp red" data-l="bad">UNSAFE</span></div></div>' +
            (gp ? '<div class="actions"><button type="button" class="btn" data-openprj>Open project</button><a class="btn" href="' + esc(gp.page) + '">Full write-up →</a></div>' : '');
          var s = $('[data-s]', p), n = $('[data-n]', p);
          function lamps() {
            var S1 = s.checked, N1 = n.checked;
            $('[data-l=up]', p).classList.toggle('on', !S1);
            $('[data-l=cmd]', p).classList.toggle('on', S1);
            $('[data-l=ok]', p).classList.toggle('on', N1);
            $('[data-l=bad]', p).classList.toggle('on', S1 && !N1);
          }
          s.addEventListener('change', lamps); n.addEventListener('change', lamps); lamps();
          var op = $('[data-openprj]', p); if (op) op.addEventListener('click', function () { projectWindow(gp); });
        }
      });
      body.innerHTML = t.html + '<div class="pane" data-pane></div>';
      t.bind();
    } });

  /* ---------- Terminal (engine lives in terminal.js) — with tabs ---------- */
  app({ id: 'terminal', title: 'Terminal', file: 'ksh — tty1', icon: 'terminal', w: 880, h: 560, dock: true, desk: true, flush: true, keys: 'shell console cli commands ksh bash',
    render: function (body) {
      if (!window.KSANTerminal) { body.innerHTML = '<p class="empty-note" style="padding:20px">terminal.js failed to load.</p>'; return; }
      body.innerHTML = '<div class="tt"><nav class="tt-bar" data-ttbar role="tablist" aria-label="Terminal tabs"></nav><div class="tt-panes" data-ttp></div></div>';
      var bar = $('[data-ttbar]', body), panes = $('[data-ttp]', body), tabsL = [], cur = 0, seq = 0;
      var ctl = {
        add: function () {
          if (tabsL.length >= 8) { notify('Terminal', 'Up to 8 tabs.', 'terminal'); return; }
          seq++; var pane = document.createElement('div'); pane.className = 'tt-pane'; panes.appendChild(pane);
          tabsL.push({ pane: pane, n: seq });
          window.KSANTerminal(pane, KSANOS, { tabs: ctl, host: 'tty' + seq, primary: tabsL.length === 1 });
          ctl.go(tabsL.length - 1);
        },
        close: function () {
          if (tabsL.length <= 1) { closeWin('terminal'); return; }
          var t = tabsL.splice(cur, 1)[0]; t.pane.remove(); ctl.go(Math.min(cur, tabsL.length - 1));
        },
        next: function () { ctl.go((cur + 1) % tabsL.length); },
        go: function (i) {
          if (!tabsL[i]) return; cur = i;
          tabsL.forEach(function (t, k) { t.pane.hidden = k !== i; });
          draw(); var inp = tabsL[i].pane.querySelector('.term-in input'); if (inp) setTimeout(function () { inp.focus(); }, 0);
          var f = W.terminal && $('.win-title', W.terminal.el); if (f) f.textContent = 'ksh — tty' + tabsL[i].n;
        }
      };
      function draw() {
        bar.innerHTML = tabsL.map(function (t, k) { return '<button type="button" role="tab" aria-selected="' + (k === cur) + '" data-tk="' + k + '">tty' + t.n + (tabsL.length > 1 ? '<span data-tx="' + k + '" aria-label="Close tab" title="Close (Alt+W)">×</span>' : '') + '</button>'; }).join('') +
          '<button type="button" class="tt-add" data-tadd title="New tab (Alt+T)" aria-label="New tab">+</button>';
        $$('[data-tk]', bar).forEach(function (b) { b.addEventListener('click', function (e) { if (e.target.dataset.tx) { cur = +e.target.dataset.tx; ctl.close(); return; } ctl.go(+b.dataset.tk); }); });
        $('[data-tadd]', bar).addEventListener('click', ctl.add);
      }
      ctl.add();
    } });

  /* ---------- Media Gallery ---------- */
  app({ id: 'gallery', title: 'Media Gallery', file: 'media.app', icon: 'gallery', w: 640, h: 480, dock: true, desk: true, keys: 'photos images pictures renders vehicles',
    render: function (body) {
      var M = D.media || [], cats = ['All'].concat(M.map(function (m) { return m.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; })), cat = 'All', shown = [], cur = 0;
      body.innerHTML = '<div class="gal"><div class="chips-row" role="toolbar" aria-label="Collections">' + cats.map(function (c) { return '<button type="button" class="filter" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div><div class="gal-grid" data-grid></div>' +
        '<div class="lightbox" data-lb hidden><button type="button" class="icon-btn lb-x" data-lbx aria-label="Close viewer">✕</button><button type="button" class="icon-btn lb-p" data-lbp aria-label="Previous">' + icon('left') + '</button><div class="lb-view" data-lbv></div><button type="button" class="icon-btn lb-n" data-lbn aria-label="Next">' + icon('right') + '</button></div></div>';
      function tile(m, i) {
        return m.src ? '<figure class="gal-ph"><img src="' + esc(m.src) + '" alt="' + esc(m.title) + '" loading="lazy" decoding="async"><figcaption>' + esc(m.title) + '</figcaption></figure>' : placeholder(m.title, i);
      }
      function draw() {
        shown = M.filter(function (m) { return cat === 'All' || m.cat === cat; });
        $$('[data-c]', body).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === cat ? 'true' : 'false'); });
        $('[data-grid]', body).innerHTML = shown.map(function (m, i) { return '<button type="button" class="gal-item" data-i="' + i + '" aria-label="View ' + esc(m.title) + '">' + tile(m, i) + '<span class="gal-cat">' + esc(m.cat) + '</span></button>'; }).join('');
        $$('[data-i]', body).forEach(function (b) { b.addEventListener('click', function () { cur = +b.dataset.i; lb(true); }); });
      }
      function lb(show) {
        var L = $('[data-lb]', body); L.hidden = !show;
        if (show) { var m = shown[cur]; $('[data-lbv]', body).innerHTML = tile(m, cur) + '<p><b>' + esc(m.title) + '</b> · ' + esc(m.cat) + ' · ' + (cur + 1) + '/' + shown.length + '</p>'; $('[data-lbx]', body).focus(); }
      }
      $$('[data-c]', body).forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.c; draw(); }); });
      $('[data-lbx]', body).addEventListener('click', function () { lb(false); });
      $('[data-lbp]', body).addEventListener('click', function () { cur = (cur - 1 + shown.length) % shown.length; lb(true); });
      $('[data-lbn]', body).addEventListener('click', function () { cur = (cur + 1) % shown.length; lb(true); });
      $('[data-lb]', body).addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); lb(false); }
        if (e.key === 'ArrowRight') $('[data-lbn]', body).click();
        if (e.key === 'ArrowLeft') $('[data-lbp]', body).click();
      });
      draw();
    } });

  /* ---------- Goals & Achievements ---------- */
  app({ id: 'goals', title: 'Goals & Achievements', file: 'goals.app', icon: 'goals', w: 620, h: 520, dock: true, keys: 'milestones badges achievements career licence',
    render: function (body) {
      function draw() {
        var M = D.milestones || [], done = M.filter(function (m) { return m.state === 'done'; }).length, pc = M.length ? Math.round(done / M.length * 100) : 0;
        body.innerHTML = '<div class="goals"><div class="g-over"><span class="ring big" style="--p:' + pc + '"><span>' + pc + '%</span></span><div><span class="label">Milestones</span><h3>' + done + ' of ' + M.length + ' complete</h3><p class="muted">Career milestones from os-data.js. Achievements below unlock as you use KSAN.</p></div></div>' +
          '<ol class="timeline">' + M.map(function (m) { return '<li class="st-' + esc(m.state) + '"><span class="tl-dot">' + (m.state === 'done' ? icon('check') : m.state === 'locked' ? icon('lock') : '') + '</span><div><b>' + esc(m.title) + '</b><span>' + esc(m.note || '') + '</span></div><small>' + (m.state === 'done' ? 'complete' : m.state === 'progress' ? 'in progress' : 'locked') + '</small></li>'; }).join('') + '</ol>' +
          '<span class="label">Achievements · ' + Object.keys(got).length + '/' + ACH.length + '</span><div class="badges">' + ACH.map(function (a) {
            var g = got[a[0]];
            return '<div class="badge' + (g ? ' got' : '') + '" title="' + esc(a[2]) + '"><span class="b-ic">' + icon(g ? a[3] : 'lock') + '</span><b>' + esc(a[1]) + '</b><span>' + esc(g ? 'Unlocked ' + ago(g) : a[2]) + '</span></div>';
          }).join('') + '</div></div>';
      }
      draw(); lifetime(body, 'ach', draw);
    } });

  /* ---------- System Settings ---------- */
  app({ id: 'settings', title: 'System Settings', file: 'settings.app', icon: 'settings', w: 640, h: 540, dock: true, desk: true, keys: 'preferences theme wallpaper accent widgets weather location reset',
    onArg: function (body, arg) { var s = $('[data-sec="' + arg + '"]', body); if (s) s.scrollIntoView({ block: 'start' }); },
    render: function (body, arg) {
      function draw() {
        var order = widgetOrder();
        body.innerHTML = '<div class="set">' +
          '<section data-sec="appearance"><h3>Appearance</h3><div class="row"><span>Theme</span><div class="seg" role="radiogroup" aria-label="Theme">' + ['auto', 'light', 'dark'].map(function (t) {
            var cur = html.dataset.theme || 'auto'; return '<button type="button" role="radio" aria-checked="' + (cur === t) + '" data-theme-set="' + t + '">' + t + '</button>'; }).join('') + '</div></div>' +
          '<div class="row"><span>Accent</span><div class="swatches" role="radiogroup" aria-label="Accent colour">' + ACCENTS.map(function (a) { return '<button type="button" role="radio" aria-checked="' + (S.accent === a[0]) + '" data-accent-set="' + a[0] + '" style="--sw:' + a[1] + '" aria-label="' + a[2] + '" title="' + a[2] + '"></button>'; }).join('') + '</div></div>' +
          '<div class="row col"><span>Wallpaper</span><div class="walls" role="radiogroup" aria-label="Wallpaper">' + WALLS.map(function (w) { return '<button type="button" role="radio" aria-checked="' + (S.wallpaper === w[0]) + '" data-wall-set="' + w[0] + '"><span class="wall-thumb" data-wall="' + w[0] + '"></span>' + w[1] + '</button>'; }).join('') + '</div></div></section>' +
          '<section data-sec="desktop"><h3>Desktop</h3>' +
            sw('bigClock', 'Large desktop clock') + sw('icons', 'Desktop icons') + sw('plane', 'Paper plane follows the cursor') + sw('clock24', '24-hour clock') + sw('idleLock', 'Lock after 10 minutes idle') + '</section>' +
          '<section data-sec="widgets"><h3>Widgets</h3><div class="wtoggles">' + order.map(function (o) { var wd = WIDGETS[o.id]; return wd ? '<label class="switch"><input type="checkbox" data-wtoggle="' + o.id + '"' + (o.on ? ' checked' : '') + '><span></span>' + esc(wd.title) + '</label>' : ''; }).join('') + '</div><p class="fine">Reorder widgets in Command Center, or drag them by their header on the desktop.</p></section>' +
          '<section data-sec="weather"><h3>Weather</h3><p class="muted">' + (S.weather ? 'Showing weather for <b>' + esc(S.weather.name) + '</b>.' : 'No location set. Weather is fetched from Open-Meteo; nothing else is shared.') + '</p>' +
            '<form class="addform" data-geo novalidate><input class="input" name="q" maxlength="60" placeholder="Search a city" aria-label="City"><button class="btn" type="submit">Search</button><button class="btn" type="button" data-loc>Use my location</button></form><ul class="geo" data-geo-list></ul>' +
            '<div class="row"><span>Units</span><div class="seg" role="radiogroup" aria-label="Units">' + ['metric', 'imperial'].map(function (u) { return '<button type="button" role="radio" aria-checked="' + (S.units === u) + '" data-units="' + u + '">' + u + '</button>'; }).join('') + '</div></div>' +
            (S.weather ? '<button class="btn small" type="button" data-wx-clear>Remove location</button>' : '') + '</section>' +
          '<section data-sec="access"><h3>Accessibility</h3><div class="row"><span>Motion</span><div class="seg" role="radiogroup" aria-label="Motion">' + [['auto', 'follow system'], ['reduce', 'reduce']].map(function (m) { return '<button type="button" role="radio" aria-checked="' + (S.motion === m[0]) + '" data-motion="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div></section>' +
          '<section data-sec="data"><h3>Data</h3><p class="muted">Tasks, notes, events, settings and achievements are stored only in this browser.</p><div class="actions"><button class="btn" type="button" data-export>Export my data</button><button class="btn danger" type="button" data-reset>Reset KSAN OS</button></div></section></div>';
        function sw(k, label) { return '<label class="switch"><input type="checkbox" data-set="' + k + '"' + (S[k] ? ' checked' : '') + '><span></span>' + esc(label) + '</label>'; }
        $$('[data-theme-set]', body).forEach(function (b) { b.addEventListener('click', function () { setTheme(b.dataset.themeSet); draw(); }); });
        $$('[data-accent-set]', body).forEach(function (b) { b.addEventListener('click', function () { S.accent = b.dataset.accentSet; saveSettings(); draw(); }); });
        $$('[data-wall-set]', body).forEach(function (b) { b.addEventListener('click', function () { S.wallpaper = b.dataset.wallSet; saveSettings(); award('decor'); draw(); }); });
        $$('[data-set]', body).forEach(function (c) { c.addEventListener('change', function () { S[c.dataset.set] = c.checked; saveSettings(); }); });
        $$('[data-wtoggle]', body).forEach(function (c) { c.addEventListener('change', function () { setWidget(c.dataset.wtoggle, c.checked); }); });
        $$('[data-units]', body).forEach(function (b) { b.addEventListener('click', function () { S.units = b.dataset.units; saveSettings(); fetchWeather(true); draw(); }); });
        $$('[data-motion]', body).forEach(function (b) { b.addEventListener('click', function () { S.motion = b.dataset.motion; saveSettings(); draw(); }); });
        var geo = $('[data-geo]', body), gl = $('[data-geo-list]', body);
        geo.addEventListener('submit', function (e) {
          e.preventDefault(); var q = clean(geo.q.value, 60); if (q.length < 2) { gl.innerHTML = '<li class="empty-note">Type at least two letters.</li>'; return; }
          gl.innerHTML = '<li class="empty-note">Searching…</li>';
          geocode(q).then(function (rs) {
            gl.innerHTML = rs.map(function (r, i) { return '<li><button type="button" class="btn small" data-g="' + i + '">' + esc(r.name) + '</button></li>'; }).join('') || '<li class="empty-note">No matches.</li>';
            $$('[data-g]', gl).forEach(function (b) { b.addEventListener('click', function () { S.weather = rs[+b.dataset.g]; saveSettings(); fetchWeather(true); draw(); }); });
          }).catch(function () { gl.innerHTML = '<li class="empty-note">Weather service unreachable right now.</li>'; });
        });
        $('[data-loc]', body).addEventListener('click', function () { useMyLocation(function (err) { if (err) gl.innerHTML = '<li class="empty-note">' + esc(err) + '</li>'; else draw(); }); });
        var wc = $('[data-wx-clear]', body); if (wc) wc.addEventListener('click', function () { S.weather = null; store('ksan.wx', null); wx.data = null; saveSettings(); fetchWeather(); draw(); });
        $('[data-export]', body).addEventListener('click', function () {
          var dump = {}; ['settings', 'tasks', 'notes', 'events', 'countdowns', 'ach', 'stats', 'garage.saved'].forEach(function (k) { dump[k] = store('ksan.' + k); });
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' }));
          a.download = 'ksan-data.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
        $('[data-reset]', body).addEventListener('click', function () {
          var b = this;
          if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Click again to erase everything'; return; }
          try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) localStorage.removeItem(k); }); } catch (e) {}
          location.reload();
        });
      }
      draw(); lifetime(body, 'settings', draw);
      if (arg) setTimeout(function () { var s = $('[data-sec="' + arg + '"]', body); if (s) s.scrollIntoView({ block: 'start' }); }, 30);
    } });

  /* ---------- Files ---------- */
  var FS = {
    'Home': [['desktop.html', 'page', 'Desktop'], ['journal.html', 'page', 'Journal'], ['projects.html', 'page', 'Projects'], ['garage.html', 'garage', 'Garage']],
    'Projects': (D.projects || []).map(function (p) { return [p.page, 'page', p.name]; }),
    'Garage': [['garage.html#owned', 'garage', 'Owned'], ['garage.html#target', 'garage', 'Targets'], ['garage.html#dream', 'garage', 'Dream collection']],
    'Applications': null,
  };
  app({ id: 'files', title: 'Files', file: 'files.app', icon: 'files', w: 600, h: 400, dock: true, desk: true, flush: true, keys: 'explorer finder archive pages folders',
    render: function (body) {
      var place = 'Home';
      body.innerHTML = '<div class="fx"><nav class="fx-side" aria-label="Places">' + Object.keys(FS).map(function (k) { return '<button type="button" data-pl="' + k + '">' + icon(k === 'Applications' ? 'command' : k === 'Garage' ? 'garage' : 'files') + k + '</button>'; }).join('') + '</nav>' +
        '<div class="fx-main"><div class="fx-crumb" data-crumb></div><ul class="fx-list" data-fl role="list"></ul></div></div>';
      function items() {
        if (place === 'Applications') return Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).map(function (k) { return ['app:' + k, APPS[k].icon, APPS[k].title]; });
        return FS[place];
      }
      function draw() {
        $$('[data-pl]', body).forEach(function (b) { b.setAttribute('aria-current', b.dataset.pl === place ? 'true' : 'false'); });
        $('[data-crumb]', body).innerHTML = '<span>ksan</span> / <b>' + esc(place.toLowerCase()) + '</b><span class="muted">' + items().length + ' items</span>';
        $('[data-fl]', body).innerHTML = items().map(function (f) {
          var isApp = f[0].indexOf('app:') === 0;
          return '<li>' + (isApp ? '<button type="button" data-app="' + esc(f[0].slice(4)) + '">' : '<a href="' + esc(f[0]) + '">') + icon(f[1]) + '<span>' + esc(f[2]) + '</span><small>' + (isApp ? 'application' : esc(f[0].split('#')[0])) + '</small>' + (isApp ? '</button>' : '</a>') + '</li>';
        }).join('');
        $$('[data-app]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.app); }); });
      }
      $$('[data-pl]', body).forEach(function (b) { b.addEventListener('click', function () { place = b.dataset.pl; draw(); }); });
      draw();
    } });

  /* ---------- Quick Notes ---------- */
  app({ id: 'notes', title: 'Quick Notes', file: 'notes.app', icon: 'notes', w: 560, h: 380, dock: true, desk: true, flush: true, keys: 'notes write memo scratch',
    render: function (body, arg) {
      var cur = notes[0] ? notes[0].id : null, timer = null;
      body.innerHTML = '<div class="qn"><div class="qn-side"><button type="button" class="btn small" data-new>' + icon('plus') + 'New note</button><ul data-nl></ul></div>' +
        '<div class="qn-edit" data-ed></div></div>';
      function list() {
        $('[data-nl]', body).innerHTML = notes.map(function (n) { return '<li><button type="button" data-id="' + n.id + '"' + (n.id === cur ? ' aria-current="true"' : '') + '><b>' + esc(n.title || 'Untitled') + '</b><span>' + ago(n.t) + '</span></button></li>'; }).join('') || '<li class="empty-note">No notes.</li>';
        $$('[data-id]', body).forEach(function (b) { b.addEventListener('click', function () { cur = b.dataset.id; list(); edit(); }); });
      }
      function edit() {
        var n = notes.filter(function (x) { return x.id === cur; })[0], ed = $('[data-ed]', body);
        if (!n) { ed.innerHTML = empty('Create a note to start writing.'); return; }
        ed.innerHTML = '<input class="qn-title" maxlength="60" aria-label="Note title" value="' + esc(n.title) + '"><textarea class="qn-body" maxlength="5000" aria-label="Note text" placeholder="Write here…">' + esc(n.body) + '</textarea><div class="qn-foot"><span data-saved>saved</span><button type="button" class="btn small" data-del>' + icon('trash') + 'Delete</button></div>';
        var ti = $('.qn-title', ed), tb = $('.qn-body', ed), sv = $('[data-saved]', ed);
        function save() { sv.textContent = 'saving…'; clearTimeout(timer); timer = setTimeout(function () { n.title = clean(ti.value, 60); n.body = String(tb.value).slice(0, 5000); n.t = Date.now(); notes.sort(function (a, b) { return b.t - a.t; }); saveNotes(); award('scribe'); sv.textContent = 'saved'; list(); }, 450); }
        ti.addEventListener('input', save); tb.addEventListener('input', save);
        $('[data-del]', ed).addEventListener('click', function () { notes = notes.filter(function (x) { return x.id !== cur; }); cur = notes[0] ? notes[0].id : null; saveNotes(); list(); edit(); });
      }
      $('[data-new]', body).addEventListener('click', function () { newNote(); });
      function newNote(text) { var n = { id: uid(), title: 'New note', body: text || '', t: Date.now() }; notes.unshift(n); cur = n.id; saveNotes(); list(); edit(); var t = $('.qn-body', body); if (t) t.focus(); }
      list(); edit();
      if (arg === 'new') newNote();
    },
    onArg: function (body, arg) { if (arg === 'new') { var b = $('[data-new]', body); if (b) b.click(); } } });

  /* ---------- Music ---------- */
  app({ id: 'music', title: 'Music', file: 'music.app', icon: 'music', w: 360, dock: true, keys: 'audio player ambient sound',
    render: function (body) {
      body.innerHTML = '<div class="player" data-player><div class="viz" data-viz aria-hidden="true">' + new Array(16).join('<i></i>') + '<i></i></div>' +
        '<div class="np"><span class="label">Now playing · generated live</span><b data-tt></b><span class="muted" data-ts></span></div>' +
        '<div class="controls"><button class="icon-btn" type="button" data-pv aria-label="Previous track">' + icon('prev') + '</button><button class="play" type="button" data-pp aria-label="Play">' + icon('play') + '</button><button class="icon-btn" type="button" data-nx aria-label="Next track">' + icon('next') + '</button></div>' +
        '<label class="vol"><span class="label">Volume</span><input type="range" min="0" max="1" step="0.05" value="' + Music.state.vol + '" data-vol aria-label="Volume"></label>' +
        '<ol class="tracks">' + Music.tracks.map(function (t, i) { return '<li><button type="button" data-t="' + i + '"><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></button></li>'; }).join('') + '</ol>' +
        '<p class="fine">Original ambient tracks synthesized in your browser with Web Audio. No recordings are used.</p></div>';
      function sync() {
        var st = Music.state, t = Music.tracks[st.i];
        $('[data-tt]', body).textContent = t.title; $('[data-ts]', body).textContent = t.sub;
        var pp = $('[data-pp]', body); pp.innerHTML = icon(st.playing ? 'pause' : 'play'); pp.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
        $('[data-player]', body).classList.toggle('playing', st.playing);
        $$('[data-t]', body).forEach(function (b, i) { b.setAttribute('aria-current', i === st.i ? 'true' : 'false'); });
      }
      $('[data-pp]', body).addEventListener('click', Music.toggle);
      $('[data-pv]', body).addEventListener('click', function () { Music.go(-1); });
      $('[data-nx]', body).addEventListener('click', function () { Music.go(1); });
      $('[data-vol]', body).addEventListener('input', function () { Music.volume(+this.value); });
      $$('[data-t]', body).forEach(function (b) { b.addEventListener('click', function () { Music.pick(+b.dataset.t); }); });
      var bars = $$('[data-viz] i', body);
      (function loop() {
        if (!body.isConnected) return;
        var lv = Music.levels();
        bars.forEach(function (b, i) { b.style.transform = 'scaleY(' + (lv ? Math.max(.06, lv[i + 2] / 255) : .06) + ')'; });
        requestAnimationFrame(loop);
      })();
      sync(); lifetime(body, 'music', sync);
    } });

  /* ---------- About / Resume / Contact / Readme ---------- */
  app({ id: 'about', title: 'About', file: 'about.app', icon: 'about', w: 440, desk: false, dock: false, keys: 'profile bio who',
    render: function (body) {
      var P = D.profile || {};
      body.innerHTML = '<div class="about-head"><div class="avatar" aria-hidden="true"><span class="brand-mark"></span></div><div><h2>KSAN</h2><p class="muted">' + esc(P.tagline) + '</p></div></div>' +
        '<p class="lede about-bio">' + esc(P.bio) + '</p><dl class="kv">' + (P.facts || []).map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('') + '</dl>' +
        '<div class="actions"><button type="button" class="btn" data-go="resume">Resume</button>' + (P.email ? '<button type="button" class="btn" data-go="contact">Contact</button>' : '') + '</div>';
      $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
    } });
  app({ id: 'resume', title: 'Resume', file: 'resume.app', icon: 'resume', w: 480, keys: 'cv experience education',
    render: function (body) {
      body.innerHTML = '<div class="cv">' + (D.resume || []).map(function (sec) {
        return '<span class="label">' + esc(sec[0]) + '</span>' + sec[1].map(function (r) { return '<div class="cv-row"><time>' + esc(r[0]) + '</time><div><b>' + esc(r[1]) + '</b><p>' + esc(r[2]) + '</p></div></div>'; }).join('');
      }).join('') + '</div>';
    } });
  if (D.profile && D.profile.email) app({ id: 'contact', title: 'Contact', file: 'contact.app', icon: 'contact', w: 400, keys: 'email message mail',
    render: function (body) {
      body.innerHTML = '<form class="contact" data-cf novalidate><label><span class="label">Name</span><input class="input" name="n" maxlength="60" required autocomplete="name"></label><label><span class="label">Message</span><textarea class="input" name="m" rows="5" maxlength="2000" required></textarea></label><p class="g-msg" data-cm aria-live="polite"></p><button class="btn primary" type="submit">Open in email →</button></form>';
      $('[data-cf]', body).addEventListener('submit', function (e) {
        e.preventDefault(); var n = clean(this.n.value, 60), m = String(this.m.value).trim().slice(0, 2000);
        if (!n || m.length < 5) { $('[data-cm]', body).textContent = 'Add your name and a message (5+ characters).'; return; }
        location.href = 'mailto:' + encodeURIComponent(D.profile.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Hello from ' + n) + '&body=' + encodeURIComponent(m);
      });
    } });
  app({ id: 'readme', title: 'Readme', file: 'readme.txt', icon: 'readme', w: 380, desk: true, keys: 'help welcome shortcuts keyboard',
    render: function (body) {
      body.innerHTML = '<p class="prompt"><b>operator@ksan</b>:~$ cat readme.txt</p><p class="note-lede">Welcome to KSAN OS.</p>' +
        '<p class="muted">Open apps from the dock, the desktop or the command palette. Windows drag, resize from the corner, and park in the taskbar.</p>' +
        '<ul class="note-list">' + [['Ctrl K', 'command palette'], ['/', 'palette (when not typing)'], ['Esc', 'close the front window'], ['Right-click', 'desktop menu'], ['Dbl-click', 'title bar to maximize'], ['Alt ⇧ N', 'new quick note']].map(function (k) { return '<li><span class="kbd-k">' + esc(k[0]) + '</span>' + esc(k[1]) + '</li>'; }).join('') + '</ul>' +
        '<div class="actions"><button type="button" class="btn" data-go="about">About KSAN</button><button type="button" class="btn" data-go="command">Command Center</button></div>';
      $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.go); }); });
    } });
