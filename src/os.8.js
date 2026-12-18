
  /* =====================================================================
     KSAN 3 — desktop shell upgrades: categories, start menu, dock,
     quick settings, universal search, custom shortcuts, layouts, widgets.
     Runs after the v2 shell (os.4) so it can extend it in place.
     ===================================================================== */
  var CAT = { command: 'Productivity', planner: 'Productivity', projects: 'Productivity', tasks: 'Productivity', notes: 'Productivity', goals: 'Productivity', focus: 'Productivity', analytics: 'Productivity', finance: 'Productivity', habits: 'Productivity', journal: 'Productivity', contacts: 'Productivity',
    garage: 'Specialised', aviation: 'Specialised', study: 'Specialised', bench: 'Specialised', radar: 'Specialised', library: 'Specialised',
    terminal: 'System', files: 'System', settings: 'System', sysmon: 'System', activity: 'System',
    calculator: 'Utilities', clock: 'Utilities', editor: 'Utilities', viewer: 'Utilities', archive: 'Utilities',
    gallery: 'Media', music: 'Media', photos: 'Media', sketch: 'Media', chess: 'Games', arcade: 'Games', about: 'About', resume: 'About', readme: 'About' };
  Object.keys(CAT).forEach(function (k) { if (APPS[k]) APPS[k].cat = APPS[k].cat || CAT[k]; });
  if (APPS.planner) { APPS.planner.title = 'Calendar'; APPS.planner.keys += ' calendar schedule month'; }
  if (APPS.bench) APPS.bench.title = 'Electronics Lab';
  if (APPS.radar) APPS.radar.title = 'ESP32 Radar';
  if (APPS.library) APPS.library.title = 'Technical Library';
  if (APPS.aviation) APPS.aviation.title = 'Aviation Centre';
  var CAT_ORDER = ['Productivity', 'Specialised', 'Games', 'Utilities', 'System', 'Media', 'About'];

  /* ---------- extended settings ---------- */
  var _applyRaw = applySettings;
  applySettings = function () {
    _applyRaw();
    html.dataset.font = S.font || 'geist';
    html.style.setProperty('--ui-scale', (+(S.scale || 100) / 100).toFixed(2));
    html.dataset.corners = S.corners || 'round';
    html.classList.toggle('k-glass', !!S.glass);
    os.dataset.dockpos = S.dockPos === 'left' ? 'left' : 'bottom';
    os.classList.toggle('dock-hide', !!S.dockHide);
    if (K.qsSync) K.qsSync();
  };
  /* KSAN 3 is dark-first: switch once, then respect whatever the user picks */
  if (!S.v3) { S.v3 = true; if (!localStorage.getItem('archive-theme')) { try { localStorage.setItem('archive-theme', 'dark'); } catch (e) {} html.dataset.theme = 'dark'; } if (S.glass === undefined) S.glass = true; store('ksan.settings', S); }
  applySettings();

  /* ---------- desktop icons + dock ---------- */
  var DESK3 = ['command', 'files', 'projects', 'garage', 'finance', 'tasks', 'planner', 'terminal', 'study', 'chess', 'arcade', 'settings'];
  var DOCK3 = ['command', 'files', 'tasks', 'planner', 'projects', 'garage', 'finance', 'notes', 'terminal', 'study', 'bench', 'settings'];
  function shortName(k) { return { command: 'dashboard', planner: 'calendar', library: 'library', study: 'study', bench: 'lab', notes: 'notes', tasks: 'tasks', tv: 'ksan tv' }[k] || (APPS[k].title.split(' ')[0]).toLowerCase(); }
  K.drawDesk = function () {
    $('[data-icons]').innerHTML = DESK3.filter(function (k) { return APPS[k]; }).map(function (k) { return '<button class="d-icon" type="button" data-open="' + k + '" title="' + esc(APPS[k].title) + '"><span class="d-tile' + (k === 'command' ? ' accent' : '') + '">' + icon(APPS[k].icon) + '</span><span>' + esc(shortName(k)) + '</span></button>'; }).join('');
    $$('[data-icons] [data-open]').forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.open); }); });
  };
  K.drawDock = function () {
    var list = (S.dockApps || DOCK3).filter(function (k) { return APPS[k] && !APPS[k].hidden; });
    $('[data-dock]').innerHTML = '<button class="dock-item launch" type="button" data-launch aria-label="Start · all apps (Alt Space)"><span class="tip">Start</span>' + icon('grid') + '</button><span class="dock-sep" aria-hidden="true"></span>' +
      list.map(function (k) { return '<button class="dock-item" type="button" data-open="' + k + '" aria-label="' + esc(APPS[k].title) + '"><span class="tip">' + esc(APPS[k].title) + '</span>' + icon(APPS[k].icon) + '</button>'; }).join('') +
      '<span class="dock-sep" aria-hidden="true"></span><button class="dock-item" type="button" data-open="activity" aria-label="Activity Centre"><span class="tip">Activity</span>' + icon('pulse') + '</button>';
    $$('[data-dock] [data-open]').forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.open); }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); dockMenu(b.dataset.open, e.clientX, e.clientY); }); });
    $('[data-launch]').addEventListener('click', function () { openLauncher(); });
    syncDock(); Object.keys(K.badges()).forEach(function (id) { K.badge(id, K.badges()[id]); });
  };
  function dockMenu(id, x, y) {
    var open = !!W[id], items = [[open ? 'Show' : 'Open', APPS[id].icon, function () { openApp(id); }]];
    if (open) items.push(['Close', 'trash', function () { closeWin(id); }]);
    items.push(['Remove from dock', 'down', function () { S.dockApps = (S.dockApps || DOCK3).filter(function (k) { return k !== id; }); saveSettings(); K.drawDock(); }]);
    showMenu(items, x, y, [items.length - 1]);
  }
  K.drawDesk(); K.drawDock();
  on('windows', syncDock);

  /* ---------- Start menu: categories, search, recent ---------- */
  drawLauncher = function (q) {
    q = (q || '').toLowerCase();
    var ids = Object.keys(APPS).filter(function (k) { var a = APPS[k]; return !a.hidden && (!q || (a.title + ' ' + (a.keys || '') + ' ' + (a.cat || '')).toLowerCase().indexOf(q) > -1); });
    var g = $('[data-lg]', launchEl), h = '';
    if (!q) {
      var rec = recent.filter(function (r) { return APPS[r.id] && !APPS[r.id].hidden; }).slice(0, 6);
      if (rec.length) h += '<h4 class="ln-cat">Recent</h4><div class="ln-row">' + rec.map(function (r) { return '<button type="button" data-la="' + r.id + '"><span class="d-tile">' + icon(APPS[r.id].icon) + '</span>' + esc(APPS[r.id].title) + '</button>'; }).join('') + '</div>';
      CAT_ORDER.forEach(function (c) { var inC = ids.filter(function (k) { return (APPS[k].cat || 'About') === c; }).sort(function (a, b) { return APPS[a].title.localeCompare(APPS[b].title); }); if (inC.length) h += '<h4 class="ln-cat">' + c + '</h4><div class="ln-row">' + inC.map(function (k) { return '<button type="button" data-la="' + k + '"><span class="d-tile">' + icon(APPS[k].icon) + '</span>' + esc(APPS[k].title) + '</button>'; }).join('') + '</div>'; });
    } else {
      h = '<div class="ln-row">' + ids.map(function (k) { return '<button type="button" data-la="' + k + '"><span class="d-tile">' + icon(APPS[k].icon) + '</span>' + esc(APPS[k].title) + '</button>'; }).join('') + '</div>';
      var found = K.search(q).slice(0, 8);
      if (found.length) h += '<h4 class="ln-cat">Everything else</h4><ul class="ln-found">' + found.map(function (x, i) { return '<li><button type="button" data-lf="' + i + '">' + icon(x.ic) + '<span>' + esc(x.label) + '</span><small>' + esc(x.kind) + '</small></button></li>'; }).join('') + '</ul>';
      if (!ids.length && !found.length) h = '<p class="kmeta">Nothing matches “' + esc(q) + '”.</p>';
      $$('[data-lf]', g).forEach(function () {});
      g.innerHTML = h;
      $$('[data-lf]', g).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); found[+b.dataset.lf].run(); }); });
      $$('[data-la]', g).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); openApp(b.dataset.la); }); });
      return;
    }
    g.innerHTML = h;
    $$('[data-la]', g).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); openApp(b.dataset.la); }); });
  };
  launchEl.classList.add('k-start');
  (function () { var box = $('.ln-box', launchEl), foot = document.createElement('div'); foot.className = 'ln-foot'; foot.innerHTML = '<button type="button" class="btn small" data-lx="settings">' + icon('settings') + 'Settings</button><button type="button" class="btn small" data-lx="files">' + icon('files') + 'Files</button><span class="kgrow"></span><button type="button" class="btn small" data-llock>' + icon('lock') + 'Lock</button><button type="button" class="btn small" data-lout>Sign out</button>'; box.appendChild(foot);
    $$('[data-lx]', foot).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); openApp(b.dataset.lx); }); });
    $('[data-llock]', foot).addEventListener('click', function () { closeLauncher(); lock(); });
    $('[data-lout]', foot).addEventListener('click', function () { try { sessionStorage.removeItem('archive-auth'); } catch (e) {} location.href = 'index.html'; }); })();

  /* ---------- universal search in the command palette ---------- */
  var _palRaw = palCandidates;
  palCandidates = function (q) { var base = _palRaw(q); if (!q || q.length < 2) return base; var seen = {}; base.forEach(function (x) { seen[x.kind + x.label] = 1; }); return base.concat(K.search(q).filter(function (x) { return !seen[x.kind + x.label]; })).slice(0, 22); };
  var _actRaw = actions;
  actions = function () {
    return _actRaw().concat([
      ['New task', 'check', function () { openApp('tasks'); }], ['New reminder', 'bell', function () { openApp('tasks', 'reminders'); }],
      ['Add an expense', 'wallet', function () { openApp('finance', 'transactions'); }], ['Log a vehicle service', 'wrench', function () { openApp('garage'); }],
      [S.dnd ? 'Turn off Do Not Disturb' : 'Turn on Do Not Disturb', 'moon', function () { S.dnd = !S.dnd; saveSettings(); }],
      ['Quick settings', 'sliders', function () { K.qs(true); }], ['Back up now', 'shield', function () { K.data.snapshot('Manual backup').then(function () { notify('Backed up', 'Snapshot saved in this browser.', 'shield'); }); }],
      ['Save window layout for this workspace', 'grid', function () { K.layout.save(curWs); }], ['Restore window layout', 'grid', function () { K.layout.restore(curWs); }],
      ['Open Start menu', 'grid', openLauncher], ['Clipboard history', 'files', function () { openApp('activity'); }],
    ]);
  };

  /* ---------- workspace layouts ---------- */
  K.layout = {
    save: function (ws) {
      var l = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === ws && !W[k].el.hidden; }).map(function (k) { var el = W[k].el; return { id: k, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, max: el.classList.contains('is-max') }; });
      S.layouts = Object.assign({}, S.layouts || {}); S.layouts[ws] = l; saveSettings(); notify('Layout saved', l.length + ' apps on workspace ' + ws, 'grid');
    },
    restore: function (ws) {
      var l = (S.layouts || {})[ws]; if (!l || !l.length) { notify('No saved layout', 'Save one first from Settings → Desktop or the command palette.', 'grid'); return; }
      if (curWs !== ws) setWs(ws);
      l.forEach(function (it) { if (!APPS[it.id]) return; var w = openApp(it.id); if (!w) return; w.el.dataset.ws = ws; w.el.style.left = it.x + 'px'; w.el.style.top = it.y + 'px'; w.el.style.width = it.w + 'px'; w.el.style.height = it.h + 'px'; w.el.classList.toggle('is-max', !!it.max); });
      setWs(ws, true);
    },
  };

  /* ---------- quick settings (tray) ---------- */
  var tray = $('.tray'), qsBtn = document.createElement('button');
  qsBtn.className = 'icon-btn'; qsBtn.type = 'button'; qsBtn.setAttribute('aria-label', 'Quick settings (Ctrl Alt Q)'); qsBtn.setAttribute('aria-expanded', 'false'); qsBtn.title = 'Quick settings';
  qsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' + I.sliders + '</svg><b class="qs-dnd" data-qsd hidden></b>';
  var bellBtn = $('[data-bell]'); if (tray && bellBtn) tray.insertBefore(qsBtn, bellBtn);
  var qsEl = mk('qs-panel', '', { hidden: '', role: 'dialog', 'aria-label': 'Quick settings' });
  function qsTile(id, ic, label, onv) { return '<button type="button" class="qs-tile' + (onv ? ' on' : '') + '" data-qs="' + id + '" aria-pressed="' + !!onv + '">' + icon(ic) + '<span>' + esc(label) + '</span></button>'; }
  function drawQs() {
    var lu = K.data.usage(), last = +store('ksan.lastsnap') || 0;
    qsEl.innerHTML = '<div class="qs-grid">' + qsTile('dnd', 'moon', 'Do Not Disturb', S.dnd) + qsTile('dark', 'clock', 'Dark mode', theme() === 'dark') + qsTile('glass', 'sliders', 'Translucency', S.glass) + qsTile('motion', 'pulse', 'Reduce motion', S.motion === 'reduce') + qsTile('focus', 'focus', 'Focus session', false) + qsTile('music', 'music', Music.state.playing ? 'Pause music' : 'Play music', Music.state.playing) + '</div>' +
      '<div class="qs-row"><span>Accent</span><div class="swatches">' + ACCENTS.map(function (a) { return '<button type="button" data-qa="' + a[0] + '" style="--sw:' + a[1] + '" aria-label="' + esc(a[2]) + '" aria-pressed="' + (S.accent === a[0]) + '"></button>'; }).join('') + '</div></div>' +
      '<div class="qs-row"><span>Workspace</span><div class="seg">' + [1, 2, 3, 4].map(function (n) { return '<button type="button" data-qw="' + n + '" aria-pressed="' + (n === curWs) + '">' + n + '</button>'; }).join('') + '</div></div>' +
      '<div class="qs-meta"><span><i class="kst ' + (navigator.onLine ? 'ok' : 'warn') + '"></i>' + (navigator.onLine ? 'Online' : 'Offline') + '</span><span>Storage ' + Math.round(100 * lu / 5e6) + '%</span><span>Backup ' + (last ? ago(last) : 'never') + '</span><span data-qbat></span></div>' +
      '<div class="qs-actions"><button class="btn small" type="button" data-qx="backup">Back up now</button><button class="btn small" type="button" data-qx="lock">Lock</button><button class="btn small" type="button" data-qx="settings">All settings</button></div>';
    $$('[data-qs]', qsEl).forEach(function (b) { b.addEventListener('click', function () {
      var k = b.dataset.qs;
      if (k === 'dnd') { S.dnd = !S.dnd; saveSettings(); }
      else if (k === 'dark') setTheme(theme() === 'dark' ? 'light' : 'dark');
      else if (k === 'glass') { S.glass = !S.glass; saveSettings(); }
      else if (k === 'motion') { S.motion = S.motion === 'reduce' ? 'auto' : 'reduce'; saveSettings(); }
      else if (k === 'focus') { K.qs(false); S.dnd = true; saveSettings(); openApp('focus'); notify('Focus session', 'Do Not Disturb is on until you turn it off.', 'focus'); return; }
      else if (k === 'music') Music.toggle();
      drawQs();
    }); });
    $$('[data-qa]', qsEl).forEach(function (b) { b.addEventListener('click', function () { S.accent = b.dataset.qa; saveSettings(); drawQs(); }); });
    $$('[data-qw]', qsEl).forEach(function (b) { b.addEventListener('click', function () { setWs(+b.dataset.qw); drawQs(); }); });
    $$('[data-qx]', qsEl).forEach(function (b) { b.addEventListener('click', function () { var a = b.dataset.qx; if (a === 'backup') { b.disabled = true; K.data.snapshot('Manual backup').then(function () { b.textContent = 'Backed up'; notify('Backed up', 'Snapshot saved in this browser.', 'shield'); }).catch(function () { b.disabled = false; }); return; } K.qs(false); if (a === 'lock') lock(); else openApp('settings'); }); });
    if (navigator.getBattery) navigator.getBattery().then(function (bt) { var s = $('[data-qbat]', qsEl); if (s) s.textContent = 'Battery ' + Math.round(bt.level * 100) + '%' + (bt.charging ? ' ⚡' : ''); }).catch(function () {});
  }
  K.qs = function (show) { show = show === undefined ? qsEl.hidden : show; if (show) { drawQs(); toggleNotifs(false); } qsEl.hidden = !show; qsBtn.setAttribute('aria-expanded', show); if (show) { var f = $('button', qsEl); if (f) f.focus(); } };
  K.qsSync = function () { var d = $('[data-qsd]'); if (d) d.hidden = !S.dnd; if (!qsEl.hidden) drawQs(); };
  qsBtn.addEventListener('click', function () { K.qs(); });
  document.addEventListener('pointerdown', function (e) { if (!qsEl.hidden && !e.target.closest('.qs-panel') && e.target.closest('button') !== qsBtn) K.qs(false); });
  K.qsSync();
  on('settings', K.qsSync); on('music', function () { if (!qsEl.hidden) drawQs(); });

  /* ---------- keyboard: Alt Space, quick settings, custom shortcuts ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.altKey && !e.ctrlKey && (e.code === 'Space' || e.key === ' ')) { e.preventDefault(); launchEl.hidden ? openLauncher() : closeLauncher(); return; }
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'q') { e.preventDefault(); K.qs(); return; }
    if (e.key === 'Escape' && !qsEl.hidden) { K.qs(false); qsBtn.focus(); return; }
    if (!e.altKey || /^(Shift|Control|Alt|Meta)$/.test(e.key)) return;
    var combo = (e.ctrlKey ? 'Ctrl+' : '') + 'Alt+' + (e.shiftKey ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    var hitK = (S.keys || []).filter(function (k) { return k.combo === combo; })[0];
    if (hitK && APPS[hitK.app]) { e.preventDefault(); openApp(hitK.app); }
  }, true);

  /* ---------- auto-hide dock: reveal near the edge ---------- */
  document.addEventListener('pointermove', function (e) {
    if (!S.dockHide) return;
    var near = S.dockPos === 'left' ? e.clientX < 14 : innerHeight - e.clientY < 70;
    var over = e.target.closest && e.target.closest('.dock');
    os.classList.toggle('dock-peek', !!(near || over));
  }, { passive: true });

  /* ---------- new widgets ---------- */
  widget({ id: 'agenda', title: 'Today', icon: 'planner', open: 'command', render: function (b) {
    var t0 = today(), items = [];
    K.rem.upcoming().filter(function (r) { return r.at.slice(0, 10) === t0; }).forEach(function (r) { items.push('<li><time>' + esc(r.at.slice(11)) + '</time><span>' + esc(r.text) + '</span></li>'); });
    K.tasks.dueSoon(0).forEach(function (t) { items.push('<li><time>' + (t.due < t0 ? 'late' : 'due') + '</time><span>' + esc(t.text) + '</span></li>'); });
    allEvents().filter(function (e) { return e.date === t0 && e.kind !== 'task' && e.kind !== 'reminder'; }).forEach(function (e) { items.push('<li><time>·</time><span>' + esc(e.title) + '</span></li>'); });
    b.innerHTML = items.length ? '<ul class="w-ag">' + items.slice(0, 6).join('') + '</ul>' : '<p class="w-empty">Nothing scheduled today.</p>';
  } });
  widget({ id: 'money', title: 'Money', icon: 'wallet', open: 'finance', render: function (b) {
    var B = K.fin.load(), ym = today().slice(0, 7), spent = K.fin.spentIn(ym, '', B), bud = B.budget.reduce(function (a, x) { return a + (+x.limit || 0); }, 0);
    b.innerHTML = '<b class="w-big">' + kfmt(spent) + '</b><small class="w-sub">' + (bud ? 'of ' + kfmt(bud) + ' budget' : 'spent in ' + MONTHS[new Date().getMonth()]) + '</small>' + (bud ? K.ui.bar(100 * spent / bud, spent > bud ? 'bad' : '') : '');
  } });
  widget({ id: 'fleet', title: 'Garage', icon: 'garage', open: 'garage', render: function (b) {
    var due = K.garage.dueList();
    b.innerHTML = due.length ? '<ul class="w-ag">' + due.slice(0, 3).map(function (x) { return '<li><time class="' + (x.st.state === 'due' ? 'k-bad' : 'k-warn') + '">' + (x.st.state === 'due' ? 'due' : 'soon') + '</time><span>' + esc(x.car.model + ' · ' + x.plan.item) + '</span></li>'; }).join('') + '</ul>' : '<ul class="w-ag">' + K.garage.owned().map(function (c) { return '<li><time class="' + (c.status === 'operational' ? 'k-ok' : 'k-bad') + '">' + (c.status === 'operational' ? 'ok' : 'down') + '</time><span>' + esc(c.year + ' ' + c.model) + '</span></li>'; }).join('') + '</ul>';
  } });
  widget({ id: 'habits', title: 'Habits', icon: 'habit', open: 'habits', render: function (b) {
    var hs = K.habits.all(), t0 = today();
    b.innerHTML = hs.length ? '<div class="w-hab">' + hs.slice(0, 5).map(function (h) { return '<button type="button" class="' + (h.days[t0] ? 'on' : '') + '" data-wh="' + h.id + '" aria-pressed="' + !!h.days[t0] + '">' + esc(h.name) + '</button>'; }).join('') + '</div>' : '<p class="w-empty">Add habits in the Habit Tracker.</p>';
    $$('[data-wh]', b).forEach(function (x) { x.addEventListener('click', function () { var h = K.habits.all().filter(function (y) { return y.id === x.dataset.wh; })[0], dd = Object.assign({}, h.days); if (dd[t0]) delete dd[t0]; else dd[t0] = 1; K.habits.update(h.id, { days: dd }); }); });
  } });
  if (!S.w3) { S.w3 = true; var wo = widgetOrder(); wo = wo.filter(function (o) { return o.id !== 'agenda'; }); wo.splice(1, 0, { id: 'agenda', on: true }); store('ksan.widgets', wo); store('ksan.settings', S); }
  drawWidgets();
  ['tasks', 'reminders', 'events'].forEach(function (ev) { on(ev, function () { var w = $('.w-agenda .w-body'); if (w) WIDGETS.agenda.render(w); }); });
  on('finance', function () { var w = $('.w-money .w-body'); if (w) WIDGETS.money.render(w); });
  on('garage', function () { var w = $('.w-fleet .w-body'); if (w) WIDGETS.fleet.render(w); });
  on('ksan.habits', function () { var w = $('.w-habits .w-body'); if (w) WIDGETS.habits.render(w); });

  /* ---------- desktop menu additions ---------- */
  var _ctxRaw = ctxItems;
  ctxItems = function () { var l = _ctxRaw(); l.splice(1, 0, ['New task', 'check', function () { openApp('tasks'); }], ['New file in Desktop folder', 'page', function () { var p = K.fs.unique(K.fs.HOME + '/desktop', 'untitled.md'); try { K.fs.write(p, ''); openApp('editor', p); } catch (e) { notify('Couldn\'t create file', e.message, 'files'); } }]); l.push(['Quick settings', 'sliders', function () { K.qs(true); }]); return l; };
  openCtx = function (x, y) { showMenu(ctxItems(), x, y, [5, 7, 9, 11]); };

  /* ---------- files dropped on the desktop land in ~/desktop ---------- */
  os.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') > -1 && !e.target.closest('.os-win')) e.preventDefault(); });
  os.addEventListener('drop', function (e) { if (e.target.closest('.os-win') || !e.dataTransfer.files.length) return; e.preventDefault(); K.fs.importFiles(e.dataTransfer.files, K.fs.HOME + '/desktop').then(function (ps) { notify('Saved to Desktop folder', ps.length + ' file' + (ps.length > 1 ? 's' : ''), 'files'); openApp('files', K.fs.HOME + '/desktop'); }).catch(function (er) { notify('Import failed', er.message, 'files'); }); });

  /* ---------- expose the core to ksh ---------- */
  K.openApp = openApp; K.closeWin = closeWin; K.apps = APPS;
  KSANOS.K = K; KSANOS.buildFS = function () { return K.fs.tree(); }; KSANOS.HOME = K.fs.HOME;
  K.refreshBadges();
  if (!store('ksan.v3welcome')) { store('ksan.v3welcome', 1); setTimeout(function () { notify('Welcome to KSAN OS 3', 'New: Files, Finance, Garage manager, Projects boards, Tasks, Calendar, backups and more. Press Alt Space for Start.', 'star'); }, 2500); }

  /* ---------- 3.1: gentle content transition when switching tabs or sections ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[role=tab], [data-gt], [data-pt], [data-s], .knav [data-v], .knav [data-p], .knav [data-c], .knav [data-j]');
    if (!t || !t.closest('.os-win')) return;
    var win = t.closest('.os-win');
    setTimeout(function () {
      var target = $('[data-gv], [data-pv], .kmain > [data-v], .kdetail.set, .kdetail[data-d]', win);
      if (!target) return; target.classList.remove('kfx'); void target.offsetWidth; target.classList.add('kfx');
    }, 0);
  });
