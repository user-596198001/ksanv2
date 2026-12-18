  /* =====================================================================
     KSAN 3.2 — Academics, KSAN TV, the home-screen assistant, the Linux
     page, and links between them (os.html#app=<id>&arg=<x>).
     ===================================================================== */
  K.version = '3.4';
  Object.assign(I, {
    academics: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4V11"/><path d="M21.5 9v5.5"/>',
    tv: '<rect x="3" y="6.5" width="18" height="12.5" rx="2.5"/><path d="m8.5 3 3.5 3.5L15.5 3"/><path d="m10.5 10.2 4 2.3-4 2.3z" fill="currentColor"/>',
    spark: '<path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5z"/><path d="M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
    linux: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M12.5 15H17"/>',
    casino: '<path d="M12 2.8 20.5 12 12 21.2 3.5 12z"/><path d="M12 7.6 16 12l-4 4.4L8 12z" fill="currentColor"/>',
  });
  [['honor', 'Honour roll', 'Reach a 3.7 GPA in Academics.', 'academics'], ['broadcast', 'Broadcaster', 'Upload a video to KSAN TV.', 'tv'], ['copilot', 'Co-pilot', 'Ask the assistant 10 things.', 'spark']].forEach(function (a) { ACH.push(a); });

  function acadCtx(view) { return { store: store, view: view, openApp: function (id, arg) { openApp(id, arg); }, counterSrc: 'counter.js', changed: function () { emit('academics'); K.refreshBadges && K.refreshBadges(); var S = window.KSANAcademics.summary(store); if (S && S.gpa >= 3.7) award('honor'); } }; }
  function lazy(body, files, mount, label) {
    body.innerHTML = '<div class="kempty">' + icon('grid') + '<b>Loading ' + esc(label || '') + '…</b></div>';
    Promise.all(files.map(K.load)).then(function () { if (body.isConnected) mount(); }).catch(function (e) { body.innerHTML = '<div class="kempty"><b>Couldn\'t load ' + esc(label || 'the app') + '</b><p>' + esc(e.message) + '. Open KSAN once while online so it can be cached.</p></div>'; });
  }
  app({ id: 'academics', title: 'Academics', file: 'academics.app', icon: 'academics', w: 980, h: 700, desk: true, cat: 'School', keys: 'school sait avionics grades gpa courses semester term year deadlines exams quiz counter study',
    onArg: function (body, arg) { if (body._ac && arg) body._ac.go(arg); },
    render: function (body, arg) { lazy(body, ['academics.css', 'academics.js'], function () { body._ac = window.KSANAcademics(body, acadCtx(arg || 'overview')); K.log('academics', 'Opened Academics', 'academics'); }, 'Academics'); } });
  app({ id: 'tv', title: 'KSAN TV', file: 'ksan.tv', icon: 'tv', w: 960, h: 700, flush: true, desk: true, cat: 'Media', keys: 'video videos player upload channel watch tv broadcast movie clip',
    onArg: function (body, arg) { if (body._tv && arg) { var p = String(arg).split('='); body._tv.go(p[0], p[1]); } },
    render: function (body, arg) { lazy(body, ['tv.css', 'tv.js'], function () { body._tv = window.KSANTV(body, { start: arg || '', onUpload: function (m) { award('broadcast'); K.log('tv', 'Uploaded video: ' + m.title, 'tv'); notify('KSAN TV', 'Uploaded "' + m.title + '"', 'tv', 'tv'); } }); }, 'KSAN TV'); } });
  app({ id: 'casino', title: '1337© Lounge', file: 'casino.app', icon: 'casino', w: 1180, h: 760, flush: true, desk: true, cat: 'Games', keys: 'casino lounge 1337 blackjack baccarat roulette slots plinko tongits mahjong dominoes pet byte cards chips lucky 777 dragon panda fair',
    onArg: function (body, arg) { var f = body.querySelector('iframe'); if (f && arg) f.src = 'apps/casino/index.html?embed=1#' + arg; },
    render: function (body, arg) { body.innerHTML = '<iframe class="os-frame" src="apps/casino/index.html?embed=1' + (arg ? '#' + String(arg).replace(/[^a-z]/g, '') : '') + '" title="1337© Lounge" style="border:0;width:100%;height:100%;display:block;background:#0c0b0d"></iframe>'; K.log('casino', 'Opened the 1337© Lounge', 'casino'); } });
  var asCount = store('ksan.assistant.n') || 0;
  app({ id: 'assistant', title: 'Assistant', file: 'assistant.app', icon: 'spark', w: 460, h: 620, flush: true, cat: 'Productivity', keys: 'ai agent assistant chat ask help claude',
    onArg: function (body, arg) { if (body._as && arg) body._as.send(arg); },
    render: function (body, arg) { lazy(body, ['academics.js', 'assistant.js'], function () {
      body._as = window.KSANAssistant(body, { K: K, store: store, apps: APPS, openApp: function (id, a) { openApp(id, a); }, events: function () { return allEvents(); },
        addNote: function (title, txt) { var n = { id: uid(), title: String(title).slice(0, 60), body: String(txt).slice(0, 4000), t: Date.now() }; notes.unshift(n); saveNotes(); return n; } });
      var f = body.querySelector('[data-form]'); if (f) f.addEventListener('submit', function () { asCount++; store('ksan.assistant.n', asCount); if (asCount >= 10) award('copilot'); });
      if (arg) setTimeout(function () { body._as.send(arg); }, 30); else body._as.focus();
    }, 'Assistant'); } });
  app({ id: 'linux', title: 'KLinux', file: 'klinux.iso', icon: 'linux', w: 520, h: 360, cat: 'System', keys: 'linux klinux ubuntu gnome desktop hacker ctf lab security terminal distro',
    render: function (body) { body.innerHTML = '<div class="klx"><div class="klx-mark"><i></i></div><b>KLinux</b><p>A GNOME-style Linux desktop in the browser: Files, Terminal, Text Editor, Settings, System Monitor, Web, and a simulated security lab with CTF puzzles. It runs as its own page.</p><a class="btn" href="klinux.html">Start KLinux →</a><small>Ctrl Alt T terminal · Super for Activities</small></div>'; } });
  ['study', 'library', 'aviation', 'bench', 'focus'].forEach(function (k) { if (APPS[k] && k !== 'focus') APPS[k].cat = 'School'; });
  if (CAT_ORDER.indexOf('School') < 0) CAT_ORDER.splice(1, 0, 'School');

  /* desktop: a tidier, school-first set of icons */
  DESK3 = ['command', 'academics', 'tasks', 'planner', 'files', 'projects', 'garage', 'finance', 'terminal', 'tv', 'chess', 'settings'];
  DOCK3 = ['command', 'academics', 'files', 'tasks', 'planner', 'projects', 'garage', 'finance', 'notes', 'terminal', 'tv', 'settings'];
  K.drawDesk(); if (!S.dockApps) K.drawDock();

  /* ---------- assistant bar on the home screen (where the priority card used to be) ---------- */
  var ask = document.createElement('form');
  ask.className = 'os-ask'; ask.setAttribute('aria-label', 'Ask the assistant');
  ask.innerHTML = '<span class="os-ask-orb" aria-hidden="true"><i></i></span><input type="text" maxlength="300" placeholder="Ask KSAN… “what\'s due this week?”" aria-label="Ask the assistant" autocomplete="off"><button type="submit" aria-label="Ask">↵</button>' +
    '<div class="os-ask-chips">' + ['What\'s due?', 'My GPA', 'Add task …', 'Spent $ on …'].map(function (c) { return '<button type="button">' + esc(c) + '</button>'; }).join('') + '</div>';
  os.insertBefore(ask, $('[data-icons]'));
  ask.addEventListener('submit', function (e) { e.preventDefault(); var v = ask.querySelector('input').value.trim(); ask.querySelector('input').value = ''; openApp('assistant', v || undefined); });
  $$('.os-ask-chips button', ask).forEach(function (b) { b.addEventListener('click', function () { var t = b.textContent; if (/…/.test(t)) { var i = ask.querySelector('input'); i.value = t.replace(' …', ' ').replace('$ on ', '$'); i.focus(); } else openApp('assistant', t); }); });
  ask.addEventListener('keydown', function (e) { e.stopPropagation(); });

  /* ---------- school deadlines on the calendar, in search, and as a widget ---------- */
  var _allEvents2 = allEvents;
  allEvents = function () {
    var D = store('ksan.academics'), extra = [];
    if (D && D.deadlines) D.deadlines.forEach(function (d) { if (!d.done && d.due) extra.push({ date: d.due, title: '🎓 ' + (d.course ? d.course + ' · ' : '') + d.title, builtin: true, kind: 'school' }); });
    return _allEvents2().concat(extra).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  K.searcher(function (q) {
    var D = store('ksan.academics'), out = []; if (!D) return out;
    D.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { if ((c.code + ' ' + c.name + ' ' + (c.notes || '')).toLowerCase().indexOf(q) > -1) out.push({ kind: 'Course', label: c.code + (c.name ? ' · ' + c.name : '') + ' · ' + t.name, ic: 'academics', keys: c.name, run: function () { openApp('academics', 'grades'); } }); }); }); });
    (D.deadlines || []).forEach(function (d) { if (!d.done && (d.title + ' ' + d.course).toLowerCase().indexOf(q) > -1) out.push({ kind: 'Deadline', label: d.due + ' · ' + d.title, ic: 'academics', keys: d.course, run: function () { openApp('academics', 'deadlines'); } }); });
    return out.slice(0, 6);
  });
  widget({ id: 'school', title: 'School', icon: 'academics', render: function (b) {
    var D = store('ksan.academics'); if (!D) { b.innerHTML = '<p class="w-empty">Open Academics to set up your courses.</p>'; return; }
    var S2 = window.KSANAcademics && window.KSANAcademics.summary ? window.KSANAcademics.summary(store) : null, up = (D.deadlines || []).filter(function (d) { return !d.done; }).sort(function (a, c) { return a.due < c.due ? -1 : 1; }).slice(0, 3);
    b.innerHTML = '<div class="w-school"><b>' + (S2 && S2.gpa != null ? S2.gpa.toFixed(2) : '—') + '</b><span>GPA</span></div>' + (up.length ? '<ul class="w-list">' + up.map(function (d) { return '<li><span>' + esc(d.title) + '</span><small>' + esc(d.due.slice(5)) + '</small></li>'; }).join('') + '</ul>' : '<p class="w-empty">No deadlines.</p>');
    b.onclick = function () { openApp('academics'); };
  } });
  K.load('academics.js').then(function () { drawWidgets(); }).catch(function () {});
  on('academics', function () { drawWidgets(); });
  addEventListener('ksan:academics', function () { emit('academics'); });

  /* ---------- deep links: os.html#app=academics&arg=grades ---------- */
  function route() {
    var h = location.hash.slice(1); if (!h) return;
    var p = {}; h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    if (p.app && APPS[p.app]) { openApp(p.app, p.arg); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  }
  setTimeout(route, 60); addEventListener('hashchange', route);
