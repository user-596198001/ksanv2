
  /* ================================================================ widgets */
  var wrail = $('[data-widgets]');
  var WIDGETS = {};
  function widget(def) { WIDGETS[def.id] = def; }
  var WDEFAULT = ['clock', 'weather', 'tasks', 'countdown', 'status', 'quote', 'music', 'recent', 'notes'];
  function widgetOrder() {
    var saved = store('ksan.widgets');
    var list = Array.isArray(saved) ? saved.filter(function (o) { return WIDGETS[o.id]; }) : WDEFAULT.map(function (id) { return { id: id, on: ['notes', 'recent'].indexOf(id) < 0 }; });
    Object.keys(WIDGETS).forEach(function (id) { if (!list.some(function (o) { return o.id === id; })) { if (id === 'priority') list.unshift({ id: id, on: false }); else list.push({ id: id, on: false }); } });
    return list;
  }
  function setWidget(id, onOff) { var o = widgetOrder(); o.forEach(function (x) { if (x.id === id) x.on = onOff; }); store('ksan.widgets', o); drawWidgets(); emit('widgets'); }
  function moveWidget(i, d) { var o = widgetOrder(), j = i + d; if (j < 0 || j >= o.length) return; var t = o[i]; o[i] = o[j]; o[j] = t; store('ksan.widgets', o); drawWidgets(); emit('widgets'); }
  function drawWidgets() {
    wrail.innerHTML = '';
    widgetOrder().filter(function (o) { return o.on; }).forEach(function (o) {
      var wd = WIDGETS[o.id], el = document.createElement('section');
      el.className = 'widget w-' + o.id; el.dataset.w = o.id; el.setAttribute('aria-label', wd.title);
      el.innerHTML = '<header class="w-head" draggable="true" title="Drag to reorder">' + icon(wd.icon) + '<span>' + esc(wd.title) + '</span>' + (wd.open ? '<button type="button" class="w-open" aria-label="Open ' + esc(wd.title) + '">' + icon('right') + '</button>' : '') + '</header><div class="w-body"></div>';
      wrail.appendChild(el);
      var b = $('.w-body', el);
      wd.render(b);
      if (wd.open) $('.w-open', el).addEventListener('click', function () { openApp(wd.open); });
      var head = $('.w-head', el);
      head.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', o.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
      head.addEventListener('dragend', function () { el.classList.remove('dragging'); });
      el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('drop'); });
      el.addEventListener('dragleave', function () { el.classList.remove('drop'); });
      el.addEventListener('drop', function (e) {
        e.preventDefault(); el.classList.remove('drop');
        var from = e.dataTransfer.getData('text/plain'), ord = widgetOrder(), fi = -1, ti = -1;
        ord.forEach(function (x, i) { if (x.id === from) fi = i; if (x.id === o.id) ti = i; });
        if (fi < 0 || ti < 0 || fi === ti) return;
        var item = ord.splice(fi, 1)[0]; ord.splice(ti, 0, item); store('ksan.widgets', ord); drawWidgets(); emit('widgets');
      });
    });
  }
  function wb(id) { var el = $('.w-' + id + ' .w-body', wrail); return el; }

  widget({ id: 'clock', title: 'Clock', icon: 'clock', render: function (b) {
    var ticks = ''; for (var i = 0; i < 12; i++) ticks += '<line x1="50" y1="6" x2="50" y2="' + (i % 3 ? 10 : 13) + '" transform="rotate(' + i * 30 + ' 50 50)"/>';
    b.innerHTML = '<div class="clk"><svg viewBox="0 0 100 100" class="dial" aria-hidden="true"><circle cx="50" cy="50" r="46"/><g class="tk">' + ticks + '</g><line class="hh" x1="50" y1="50" x2="50" y2="28"/><line class="mh" x1="50" y1="50" x2="50" y2="16"/><line class="sh" x1="50" y1="56" x2="50" y2="12"/><circle cx="50" cy="50" r="2.4" class="hub"/></svg>' +
      '<div><b data-ct></b><span data-cd></span><span class="utc" data-cu></span></div></div>';
  }, tick: function (b, now) {
    var h = now.getHours(), m = now.getMinutes(), s = now.getSeconds();
    $('.hh', b).setAttribute('transform', 'rotate(' + ((h % 12) * 30 + m * .5) + ' 50 50)');
    $('.mh', b).setAttribute('transform', 'rotate(' + (m * 6 + s * .1) + ' 50 50)');
    $('.sh', b).setAttribute('transform', 'rotate(' + s * 6 + ' 50 50)');
    $('[data-ct]', b).textContent = now.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' });
    $('[data-cd]', b).textContent = now.toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' });
    $('[data-cu]', b).textContent = pad(now.getUTCHours()) + ':' + pad(now.getUTCMinutes()) + 'Z';
  } });

  widget({ id: 'weather', title: 'Weather', icon: 'cloud', render: function (b) {
    var d = wx.data;
    if (wx.state === 'unset' || !S.weather) {
      b.innerHTML = '<p class="w-empty">No location set.</p><div class="w-acts"><button type="button" class="btn small" data-wloc>Use my location</button><button type="button" class="btn small" data-wset>Choose city</button></div>';
      $('[data-wloc]', b).addEventListener('click', function () { useMyLocation(function (err) { if (err) notify('Weather', err, 'cloud'); }); });
      $('[data-wset]', b).addEventListener('click', function () { openApp('settings', 'weather'); });
      return;
    }
    if (!d || d.key !== S.weather.lat + ',' + S.weather.lon) { b.innerHTML = '<p class="w-empty">' + (wx.state === 'loading' ? 'Fetching weather…' : wx.state === 'offline' ? 'Offline. Weather will load when you reconnect.' : 'Weather service unreachable.') + '</p>'; return; }
    var c = d.cur, w = WMO[c.weather_code] || ['—', 'cloud'], u = d.units === 'imperial' ? '°F' : '°C';
    b.innerHTML = '<div class="wx"><span class="wx-ic">' + wxIcon(w[1]) + '</span><div><b>' + Math.round(c.temperature_2m) + u + '</b><span>' + esc(w[0]) + '</span></div><div class="wx-meta"><span>' + esc(S.weather.name) + '</span><span>feels ' + Math.round(c.apparent_temperature) + '° · wind ' + Math.round(c.wind_speed_10m) + (d.units === 'imperial' ? ' mph' : ' km/h') + '</span></div></div>' +
      '<div class="wx-days">' + d.daily.time.slice(1, 4).map(function (t, i) { var k = WMO[d.daily.weather_code[i + 1]] || ['', 'cloud']; return '<span><small>' + esc(parseDay(t).toLocaleDateString('en-CA', { weekday: 'short' })) + '</small>' + wxIcon(k[1]) + '<b>' + Math.round(d.daily.temperature_2m_max[i + 1]) + '°</b><em>' + Math.round(d.daily.temperature_2m_min[i + 1]) + '°</em></span>'; }).join('') + '</div>' +
      (wx.state === 'stale' ? '<p class="fine">Last updated ' + ago(d.t) + '.</p>' : '');
  } });

  widget({ id: 'tasks', title: 'Tasks', icon: 'check', open: 'planner', render: function (b) {
    b.innerHTML = '<ul class="tk-list">' + tasks.map(function (t) { return '<li class="' + (t.done ? 'done' : '') + '"><label><input type="checkbox" data-tk="' + t.id + '"' + (t.done ? ' checked' : '') + '><span>' + esc(t.text) + '</span></label><button type="button" class="icon-btn" data-tkd="' + t.id + '" aria-label="Delete task: ' + esc(t.text) + '">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' +
      '<form class="tk-add" data-tka novalidate><input class="input" name="t" maxlength="80" placeholder="Add a task…" aria-label="New task"><button class="btn small" type="submit" aria-label="Add task">' + icon('plus') + '</button></form>';
    $$('[data-tk]', b).forEach(function (c) { c.addEventListener('change', function () {
      tasks.forEach(function (t) { if (t.id === c.dataset.tk) t.done = c.checked; });
      if (tasks.filter(function (t) { return t.done; }).length >= 3) award('checklist');
      saveTasks();
    }); });
    $$('[data-tkd]', b).forEach(function (x) { x.addEventListener('click', function () { tasks = tasks.filter(function (t) { return t.id !== x.dataset.tkd; }); saveTasks(); }); });
    $('[data-tka]', b).addEventListener('submit', function (e) { e.preventDefault(); var v = clean(this.t.value, 80); if (!v) return; tasks.push({ id: uid(), text: v, done: false }); saveTasks(); var i = $('.w-tasks [name=t]'); if (i) i.focus(); });
  } });

  widget({ id: 'countdown', title: 'Countdown', icon: 'clock', open: 'planner', render: function (b) {
    var c = nextCount();
    b.innerHTML = (c ? '<div class="cdn"><span class="label">' + esc(c.title) + '</span><div class="cdn-n" data-cdn></div><span class="fine">' + esc(new Date(c.ms).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })) + '</span></div>' : '<p class="w-empty">No upcoming countdowns.</p>') +
      '<details class="cdn-add"><summary>New countdown</summary><form data-cda novalidate><input class="input" name="t" maxlength="60" placeholder="Title" aria-label="Countdown title"><input class="input" name="d" type="datetime-local" aria-label="Date and time"><button class="btn small" type="submit">Add</button><p class="g-msg" data-cdm aria-live="polite"></p></form></details>';
    $('[data-cda]', b).addEventListener('submit', function (e) {
      e.preventDefault(); var t = clean(this.t.value, 60), d = this.d.value, ms = new Date(d).getTime();
      if (!t || !isFinite(ms)) { $('[data-cdm]', b).textContent = 'Add a title and a date.'; return; }
      if (ms < Date.now()) { $('[data-cdm]', b).textContent = 'Pick a time in the future.'; return; }
      addCountdown(t, d);
    });
  }, tick: function (b) {
    var el = $('[data-cdn]', b), c = nextCount(); if (!el || !c) return;
    var ms = c.ms - Date.now(), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    el.innerHTML = [[d, 'd'], [h, 'h'], [m, 'm'], [s, 's']].map(function (x) { return '<span><b>' + pad(x[0]) + '</b>' + x[1] + '</span>'; }).join('');
  } });

  var fps = [], lastF = performance.now(), frames = 0;
  widget({ id: 'status', title: 'System status', icon: 'pulse', render: function (b) {
    b.innerHTML = '<div class="sys"><svg viewBox="0 0 120 30" preserveAspectRatio="none" class="spark" aria-hidden="true"><polyline data-spark points=""/></svg><dl class="sys-kv" data-sys></dl></div>';
  }, tick: function (b) {
    var used = 0; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) used += (localStorage.getItem(k) || '').length; }); } catch (e) {}
    var mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : (navigator.deviceMemory ? '~' + navigator.deviceMemory + ' GB dev' : 'n/a');
    var f = fps.length ? fps[fps.length - 1] : 0;
    $('[data-sys]', b).innerHTML = [['Frame rate', f + ' fps'], ['Windows', Object.keys(W).filter(function (k) { return !W[k].el.hidden; }).length + ' open'], ['JS heap', mem], ['Local data', (used / 1024).toFixed(1) + ' KB'], ['Network', navigator.onLine ? 'online' : 'offline'], ['Session', uptime()]]
      .map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
    var max = 70; $('[data-spark]', b).setAttribute('points', fps.map(function (v, i) { return (i * 120 / 29).toFixed(1) + ',' + (30 - clamp(v, 0, max) / max * 26 - 2).toFixed(1); }).join(' '));
  } });

  var qi = Math.floor(Math.random() * ((D.maxims || []).length || 1));
  widget({ id: 'quote', title: 'Maxim', icon: 'quote', render: function (b) {
    var M = D.maxims || ['Aviate, navigate, communicate.'];
    b.innerHTML = '<blockquote class="mx">' + esc(M[qi % M.length]) + '</blockquote><button type="button" class="btn small" data-mx>Next</button>';
    $('[data-mx]', b).addEventListener('click', function () { qi++; WIDGETS.quote.render(b); });
  } });

  widget({ id: 'music', title: 'Now playing', icon: 'music', open: 'music', render: function (b) {
    var st = Music.state, t = Music.tracks[st.i];
    b.innerHTML = '<div class="mini-np"><button type="button" class="play small" data-mp aria-label="' + (st.playing ? 'Pause' : 'Play') + '">' + icon(st.playing ? 'pause' : 'play') + '</button><div><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></div><button type="button" class="icon-btn" data-mn aria-label="Next track">' + icon('next') + '</button></div>';
    $('[data-mp]', b).addEventListener('click', Music.toggle);
    $('[data-mn]', b).addEventListener('click', function () { Music.go(1); });
  } });

  widget({ id: 'recent', title: 'Recently used', icon: 'clock', render: function (b) {
    var r = recent.filter(function (x) { return APPS[x.id]; }).slice(0, 5);
    b.innerHTML = r.length ? '<ul class="rlist">' + r.map(function (x) { return '<li><button type="button" data-ro="' + esc(x.id) + '">' + icon(APPS[x.id].icon) + '<span>' + esc(APPS[x.id].title) + '</span><time>' + ago(x.t) + '</time></button></li>'; }).join('') + '</ul>' : '<p class="w-empty">Nothing opened yet.</p>';
    $$('[data-ro]', b).forEach(function (x) { x.addEventListener('click', function () { openApp(x.dataset.ro); }); });
  } });

  widget({ id: 'notes', title: 'Quick note', icon: 'notes', open: 'notes', render: function (b) {
    var n = notes[0];
    b.innerHTML = (n ? '<p class="qn-prev"><b>' + esc(n.title) + '</b>' + esc(n.body.slice(0, 120)) + (n.body.length > 120 ? '…' : '') + '</p>' : '') +
      '<form class="tk-add" data-qn novalidate><input class="input" name="t" maxlength="200" placeholder="Jot something…" aria-label="Quick note"><button class="btn small" type="submit" aria-label="Save note">' + icon('plus') + '</button></form>';
    $('[data-qn]', b).addEventListener('submit', function (e) { e.preventDefault(); var v = clean(this.t.value, 200); if (!v) return; notes.unshift({ id: uid(), title: v.slice(0, 40), body: v, t: Date.now() }); saveNotes(); award('scribe'); });
  } });

  function rerender(id) { var b = wb(id); if (b && WIDGETS[id]) { WIDGETS[id].render(b); if (WIDGETS[id].tick) WIDGETS[id].tick(b, new Date()); } }
  on('tasks', function () { rerender('tasks'); });
  on('counts', function () { rerender('countdown'); });
  on('events', function () {});
  on('wx', function () { rerender('weather'); });
  on('music', function () { rerender('music'); });
  on('recent', function () { rerender('recent'); });
  on('notes', function () { rerender('notes'); });
  on('settings', function () { rerender('clock'); });

  /* ================================================================ command palette */
  var pal = $('[data-palette]'), palIn = $('[data-pal-in]'), palList = $('[data-pal-list]'), palSel = 0, palItems = [], palReturn = null;
  var PAGES = [['desktop.html', 'Desktop'], ['journal.html', 'Journal'], ['projects.html', 'Projects'], ['garage.html', 'Garage'], ['garage.html#target', 'Garage · targets'], ['garage.html#dream', 'Garage · dream collection']]
    .concat((D.projects || []).map(function (p) { return [p.page, p.name + ' write-up']; }));
  function actions() {
    return [
      ['Toggle light / dark theme', 'settings', function () { setTheme(theme() === 'dark' ? 'light' : 'dark'); }],
      ['Next wallpaper', 'gallery', function () { var ids = WALLS.map(function (w) { return w[0]; }); S.wallpaper = ids[(ids.indexOf(S.wallpaper) + 1) % ids.length]; saveSettings(); award('decor'); }],
      ['New quick note', 'notes', function () { openApp('notes', 'new'); }],
      ['New countdown', 'clock', function () { openApp('planner'); }],
      ['Arrange windows', 'command', cascade],
      ['Show all windows (overview)', 'grid', overview],
      ['Lock screen', 'lock', lock],
      ['Keyboard shortcuts', 'keyboard', showHelp],
      ['Next workspace', 'right', function () { setWs(curWs % WS_N + 1); }],
      ['Close all windows', 'trash', closeAll],
      ['Show notifications', 'bell', function () { toggleNotifs(true); }],
      [Music.state.playing ? 'Pause music' : 'Play music', 'music', Music.toggle],
      ['Sign out', 'lock', function () { try { sessionStorage.removeItem('archive-auth'); } catch (e) {} location.href = 'index.html'; }],
    ];
  }
  function palCandidates(q) {
    var all = Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).map(function (k) { var a = APPS[k]; return { kind: 'App', label: a.title, ic: a.icon, keys: a.keys || '', run: function () { openApp(k); } }; })
      .concat(PAGES.map(function (p) { return { kind: 'Page', label: p[1], ic: 'page', keys: p[0], run: function () { location.href = p[0]; } }; }))
      .concat(actions().map(function (a) { return { kind: 'Action', label: a[0], ic: a[1], keys: '', run: a[2] }; }))
      .concat((D.library || []).map(function (n) { return { kind: 'Library', label: n.title, ic: 'library', keys: n.cat + ' ' + n.body, run: function () { openApp('library', n.title); } }; }))
      .concat((D.projects || []).map(function (p) { return { kind: 'Project', label: p.name, ic: 'projects', keys: p.tags.join(' ') + ' ' + p.summary, run: function () { projectWindow(p); } }; }))
      .concat((window.GARAGE || []).map(function (c) { return { kind: 'Vehicle', label: c.year + ' ' + c.make + ' ' + c.model, ic: 'garage', keys: (c.category || '') + ' ' + (c.status || '') + ' ' + (c.trim || ''), run: function () { location.href = 'garage.html#' + (c.category === 'owned' ? (c.status === 'operational' ? 'operational' : 'down') : c.category); } }; }));
    if (!q) return all.filter(function (x) { return x.kind === 'App' || x.kind === 'Action'; }).slice(0, 14);
    return all.map(function (x) {
      var l = x.label.toLowerCase(), s = l.indexOf(q) === 0 ? 3 : l.indexOf(q) > -1 ? 2 : (x.keys.toLowerCase().indexOf(q) > -1 ? 1 : 0);
      return { x: x, s: s };
    }).filter(function (r) { return r.s; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 12).map(function (r) { return r.x; });
  }
  function drawPal() {
    palItems = palCandidates(clean(palIn.value, 60).toLowerCase());
    palSel = clamp(palSel, 0, Math.max(0, palItems.length - 1));
    palList.innerHTML = palItems.map(function (x, i) { return '<li role="option" id="pal-' + i + '" aria-selected="' + (i === palSel) + '" data-pi="' + i + '">' + icon(x.ic) + '<span>' + esc(x.label) + '</span><small>' + x.kind + '</small></li>'; }).join('') || '<li class="empty-note">No results.</li>';
    palIn.setAttribute('aria-activedescendant', palItems.length ? 'pal-' + palSel : '');
    $$('[data-pi]', palList).forEach(function (li) {
      li.addEventListener('mousemove', function () { if (palSel !== +li.dataset.pi) { palSel = +li.dataset.pi; drawPal(); } });
      li.addEventListener('click', function () { palSel = +li.dataset.pi; runPal(); });
    });
    var s = $('[aria-selected=true]', palList); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() { palReturn = document.activeElement; pal.hidden = false; palIn.value = ''; palSel = 0; drawPal(); palIn.focus(); award('palette'); }
  function closePalette() { pal.hidden = true; if (palReturn && palReturn.focus) palReturn.focus(); }
  function runPal() { var x = palItems[palSel]; closePalette(); if (x) x.run(); }
  palIn.addEventListener('input', function () { palSel = 0; drawPal(); });
  palIn.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); drawPal(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); drawPal(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPal(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  $('[data-pal-scrim]').addEventListener('click', closePalette);

  /* ================================================================ context menu */
  var ctx = $('[data-ctx]');
  function ctxItems() {
    return [['New quick note', 'notes', function () { openApp('notes', 'new'); }], ['Command palette', 'search', openPalette], ['Next wallpaper', 'gallery', actions()[1][2]],
      ['Show all windows', 'grid', overview], ['Arrange windows', 'command', cascade], ['Widgets…', 'command', function () { openApp('settings', 'widgets'); }], ['Settings', 'settings', function () { openApp('settings'); }],
      ['Lock screen', 'lock', lock], ['Keyboard shortcuts', 'keyboard', showHelp]];
  }
  function showMenu(items, x, y, seps) {
    seps = seps || [];
    ctx.innerHTML = items.map(function (m, i) { return (seps.indexOf(i) > -1 ? '<li role="separator"></li>' : '') + '<li role="none"><button type="button" role="menuitem" data-ci="' + i + '">' + icon(m[1]) + esc(m[0]) + '</button></li>'; }).join('');
    ctx.hidden = false;
    var r = ctx.getBoundingClientRect();
    ctx.style.left = clamp(x, 6, innerWidth - r.width - 6) + 'px';
    ctx.style.top = clamp(y, 6, innerHeight - r.height - 6) + 'px';
    $$('[data-ci]', ctx).forEach(function (b) { b.addEventListener('click', function () { closeCtx(); items[+b.dataset.ci][2](); }); });
    $('[data-ci]', ctx).focus();
  }
  function openCtx(x, y) { showMenu(ctxItems(), x, y, [3, 5, 7]); }
  function closeCtx() { ctx.hidden = true; }
  ctx.addEventListener('keydown', function (e) {
    var bs = $$('[data-ci]', ctx), i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeCtx(); os.focus(); }
  });
  os.addEventListener('contextmenu', function (e) {
    if (e.target.closest('.os-win, .widget, .dock, input, textarea, [data-palette], [data-notif]')) return;
    e.preventDefault(); openCtx(e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', function (e) {
    if (!ctx.hidden && !e.target.closest('[data-ctx]')) closeCtx();
    if (!panel.hidden && !e.target.closest('[data-notif], [data-bell]')) toggleNotifs(false);
  });

  /* ================================================================ chrome: icons, dock, tray */
  var SHORT = { command: 'command', projects: 'projects', planner: 'planner', library: 'library', aviation: 'aviation', terminal: 'terminal', gallery: 'media', notes: 'notes', files: 'files', settings: 'settings', readme: 'readme.txt', radar: 'radar', bench: 'bench', garage: 'garage' };
  var DESK = ['command', 'projects', 'planner', 'garage', 'radar', 'aviation', 'bench', 'library', 'terminal', 'gallery', 'notes', 'files', 'settings', 'readme'];
  var DOCK = ['command', 'planner', 'projects', 'garage', 'radar', 'aviation', 'bench', 'library', 'terminal', 'focus', 'notes', 'sketch', 'music', 'settings'];
  $('[data-icons]').innerHTML = DESK.filter(function (k) { return APPS[k]; }).map(function (k) { return '<button class="d-icon" type="button" data-open="' + k + '"><span class="d-tile' + (k === 'command' ? ' accent' : '') + '">' + icon(APPS[k].icon) + '</span>' + esc(SHORT[k] || k) + '</button>'; }).join('');
  $('[data-dock]').innerHTML = '<button class="dock-item launch" type="button" data-launch aria-label="All apps"><span class="tip">All apps</span>' + icon('grid') + '</button><span class="dock-sep" aria-hidden="true"></span>' + DOCK.filter(function (k) { return APPS[k]; }).map(function (k) { return '<button class="dock-item" type="button" data-open="' + k + '" aria-label="' + esc(APPS[k].title) + '"><span class="tip">' + esc(APPS[k].title) + '</span>' + icon(APPS[k].icon) + '</button>'; }).join('') +
    '<span class="dock-sep" aria-hidden="true"></span><button class="dock-item" type="button" data-open="files" aria-label="Files"><span class="tip">Files</span>' + icon('files') + '</button>';
  $$('[data-open]').forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.open); }); });
  $('[data-launch]').addEventListener('click', function () { openLauncher(); });
  var sb = $('[data-search]'); if (sb) sb.addEventListener('click', openPalette);
  var bell = $('[data-bell]'); if (bell) bell.addEventListener('click', function () { toggleNotifs(); });
  $('[data-notif-clear]').addEventListener('click', function () { notifs = []; store('ksan.notifs', notifs); renderNotifs(); });

  /* ================================================================ keyboard */
  document.addEventListener('keydown', function (e) {
    var typing = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); return; }
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openApp('notes', 'new'); return; }
    if (e.key === '/' && !typing && pal.hidden) { e.preventDefault(); openPalette(); return; }
    if (e.ctrlKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); setWs(curWs + (e.key === 'ArrowRight' ? 1 : -1)); return; }
    if (e.ctrlKey && e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); setWs(+e.key); return; }
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'l') { e.preventDefault(); lock(); return; }
    if (e.key === 'F3' || (e.ctrlKey && e.key === 'ArrowUp' && !typing)) { e.preventDefault(); os.classList.contains('overview') ? endOverview() : overview(); return; }
    if (e.altKey && (e.key === '`' || e.code === 'Backquote')) { e.preventDefault(); switcherStep(e.shiftKey ? -1 : 1); return; }
    if (e.key === '?' && !typing && pal.hidden) { e.preventDefault(); showHelp(); return; }
    if (e.key === 'Escape') {
      if (!lockEl.hidden) return;
      if (!helpEl.hidden) { helpEl.hidden = true; return; }
      if (!launchEl.hidden) { closeLauncher(); return; }
      if (os.classList.contains('overview')) { endOverview(); return; }
      if (!pal.hidden) { closePalette(); return; }
      if (!ctx.hidden) { closeCtx(); return; }
      if (!panel.hidden) { toggleNotifs(false); if (bell) bell.focus(); return; }
      var f = frontId(); if (f) { e.preventDefault(); closeWin(f); }
    }
    if (e.shiftKey && e.key === 'F10' && !typing) { e.preventDefault(); openCtx(innerWidth / 2 - 100, innerHeight / 3); }
  });

  /* ================================================================ big clock + ticking */
  var bigT = $('[data-os-time]'), bigD = $('[data-os-date]'), start = Date.now();
  function uptime() { var s = Math.floor((Date.now() - start) / 1000); return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); }
  function tick() {
    var now = new Date();
    bigT.textContent = now.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    bigD.textContent = now.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
    widgetOrder().forEach(function (o) { if (o.on && WIDGETS[o.id].tick) { var b = wb(o.id); if (b) WIDGETS[o.id].tick(b, now); } });
    if (Date.now() - start > 600000) award('holding');
    lockTick();
    if (S.idleLock && lockEl.hidden && Date.now() - idleT > 10 * 60e3) lock();
    allCounts().forEach(function (c) {   /* countdown reached → notification, once */
      var k = 'ksan.cd-done.' + c.title + c.ms;
      if (c.ms <= Date.now() && c.ms > Date.now() - 864e5 && !store(k)) { store(k, 1); notify('Countdown reached', c.title, 'clock'); }
    });
  }
  (function measure(t) {   /* frame-rate sampler for the status widget */
    frames++;
    if (t - lastF >= 1000) { fps.push(Math.round(frames * 1000 / (t - lastF))); fps = fps.slice(-30); frames = 0; lastF = t; }
    requestAnimationFrame(measure);
  })(performance.now());

  /* ================================================================ paper plane */
  var plane = $('[data-plane]');
  if (plane && window.matchMedia('(pointer: fine)').matches) {
    var px = innerWidth / 2, py = innerHeight / 2, tx = px, ty = py, ang = 0, landed = false;
    document.addEventListener('pointermove', function (e) { tx = e.clientX + 18; ty = e.clientY + 18; plane.classList.add('on'); });
    plane.addEventListener('click', function () { landed = !landed; plane.classList.toggle('landed', landed); award('spotter'); });
    (function fly() {
      if (!landed && !plane.hidden && !reduced()) {
        var vx = (tx - px) * .07, vy = (ty - py) * .07; px += vx; py += vy;
        if (Math.abs(vx) + Math.abs(vy) > .4) { var tg = Math.atan2(vy, vx) * 180 / Math.PI + 22, df = ((tg - ang + 540) % 360) - 180; ang += df * .15; }
        plane.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
      }
      requestAnimationFrame(fly);
    })();
  } else if (plane) plane.hidden = true;

  /* ================================================================ system layer */
  function mk(cls, html, attrs) { var el = document.createElement('div'); el.className = cls; el.innerHTML = html || ''; Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); }); document.body.appendChild(el); return el; }

  /* ---- workspace switcher in the taskbar ---- */
  var wsBox = document.querySelector('.taskbar-label');
  if (wsBox) {
    wsBox.className = 'ws-switch'; wsBox.setAttribute('role', 'tablist'); wsBox.setAttribute('aria-label', 'Workspaces');
    function drawWs() {
      wsBox.innerHTML = [1, 2, 3, 4].map(function (n) {
        var cnt = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === n; }).length;
        return '<button type="button" role="tab" aria-selected="' + (n === curWs) + '" data-ws="' + n + '" title="Workspace ' + n + ' · Ctrl Alt ' + n + '">' + n + (cnt ? '<i></i>' : '') + '</button>';
      }).join('');
      $$('[data-ws]', wsBox).forEach(function (b) { b.addEventListener('click', function () { setWs(+b.dataset.ws); }); });
    }
    on('ws', drawWs); on('windows', drawWs); drawWs();
  }

  /* ---- overview (all windows in this workspace, tiled) ---- */
  function overview() {
    var ids = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; });
    if (!ids.length) { notify('Overview', 'No windows open on this workspace.', 'grid'); return; }
    closeCtx(); os.classList.add('overview');
    var area = layer.getBoundingClientRect(), n = ids.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    var cw = (area.width - 60) / cols, ch = (area.height - 130) / rows;
    ids.forEach(function (k, i) {
      var el = W[k].el; el.hidden = false; if (W[k].chip) W[k].chip.classList.remove('is-min');
      var c = i % cols, r = Math.floor(i / cols), ew = el.offsetWidth, eh = el.offsetHeight;
      var sc = Math.min(.92 * cw / ew, .86 * ch / eh, 1);
      var tx = 30 + c * cw + (cw - ew * sc) / 2 - el.offsetLeft, ty = 30 + r * ch + (ch - eh * sc) / 2 - el.offsetTop;
      el.style.transformOrigin = '0 0'; el.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
      el.dataset.ovLabel = APPS[k] ? APPS[k].title : k;
    });
    syncDock();
  }
  function endOverview(pick) {
    os.classList.remove('overview');
    Object.keys(W).forEach(function (k) { W[k].el.style.transform = ''; W[k].el.style.transformOrigin = ''; });
    if (pick) focusWin(pick);
  }
  layer.addEventListener('click', function (e) {
    if (!os.classList.contains('overview')) return;
    var w = e.target.closest('.os-win'); e.preventDefault(); e.stopPropagation();
    endOverview(w ? w.dataset.app : null);
  }, true);

  /* ---- Alt + ` window switcher ---- */
  var swEl = mk('switcher', '', { hidden: '', role: 'listbox', 'aria-label': 'Switch window' }), swList = [], swI = 0;
  function switcherStep(d) {
    if (swEl.hidden) {
      swList = Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; }).sort(function (a, b) { return (+W[b].el.style.zIndex || 0) - (+W[a].el.style.zIndex || 0); });
      if (swList.length < 2) { if (swList[0]) focusWin(swList[0]); return; }
      swI = 0; swEl.hidden = false;
    }
    swI = (swI + d + swList.length) % swList.length;
    swEl.innerHTML = swList.map(function (k, i) { return '<div role="option" aria-selected="' + (i === swI) + '">' + icon(APPS[k].icon) + '<span>' + esc(APPS[k].title) + '</span></div>'; }).join('');
  }
  document.addEventListener('keyup', function (e) {
    if (e.key === 'Alt' && !swEl.hidden) { swEl.hidden = true; var k = swList[swI]; if (k && W[k]) { W[k].el.hidden = false; if (W[k].chip) W[k].chip.classList.remove('is-min'); focusWin(k); syncDock(); } }
  });

  /* ---- lock screen ---- */
  var lockEl = mk('lock', '<div class="lk-inner"><span class="brand-mark" aria-hidden="true"></span><b class="lk-time" data-lt></b><span class="lk-date" data-ld></span><p class="lk-prio" data-lp></p><button type="button" class="btn" data-lu>Unlock <span class="kbd">↵</span></button></div>', { hidden: '', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Locked' });
  function lockTick() {
    if (lockEl.hidden) return; var d = new Date();
    $('[data-lt]', lockEl).textContent = d.toLocaleTimeString(S.clock24 ? 'en-GB' : 'en-US', { hour: '2-digit', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    $('[data-ld]', lockEl).textContent = d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  function lock() {
    closeCtx(); var C = window.KSAN_CONFIG;
    $('[data-lp]', lockEl).textContent = C && C.priority ? 'Top priority · ' + C.priority.title : '';
    lockEl.hidden = false; lockTick(); $('[data-lu]', lockEl).focus();
  }
  function unlock() { if (lockEl.hidden) return; lockEl.classList.add('out'); setTimeout(function () { lockEl.hidden = true; lockEl.classList.remove('out'); }, reduced() ? 0 : 380); }
  $('[data-lu]', lockEl).addEventListener('click', unlock);
  lockEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); unlock(); } });
  var idleT = Date.now();
  ['pointermove', 'keydown', 'pointerdown'].forEach(function (ev) { document.addEventListener(ev, function () { idleT = Date.now(); }, { passive: true }); });

  /* ---- keyboard shortcut sheet ---- */
  var helpEl = mk('helpsheet', '<div class="hs-box" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts"><header><b>Keyboard shortcuts</b><button type="button" class="icon-btn" data-hx aria-label="Close">✕</button></header><dl>' +
    [['Ctrl K  or  /', 'Command palette'], ['F3  or  Ctrl ↑', 'Overview of all windows'], ['Alt `', 'Switch windows (hold Alt)'], ['Ctrl Alt ← →', 'Previous / next workspace'], ['Ctrl Alt 1–4', 'Jump to a workspace'],
      ['Ctrl Alt L', 'Lock screen'], ['Alt Shift N', 'New quick note'], ['Esc', 'Close the front window'], ['Drag to an edge', 'Snap a window left / right / full'], ['Right-click', 'Desktop and title-bar menus'], ['?', 'This sheet']]
      .map(function (k) { return '<dt>' + esc(k[0]) + '</dt><dd>' + esc(k[1]) + '</dd>'; }).join('') + '</dl></div>', { hidden: '' });
  function showHelp() { closeCtx(); helpEl.hidden = false; $('[data-hx]', helpEl).focus(); }
  $('[data-hx]', helpEl).addEventListener('click', function () { helpEl.hidden = true; });
  helpEl.addEventListener('click', function (e) { if (e.target === helpEl) helpEl.hidden = true; });

  /* ---- launcher (all apps grid) ---- */
  var launchEl = mk('launcher', '<div class="ln-box" role="dialog" aria-modal="true" aria-label="All apps"><input class="input ln-q" data-lq placeholder="Search apps…" aria-label="Search apps" maxlength="40"><div class="ln-grid" data-lg></div></div>', { hidden: '' });
  function drawLauncher(q) {
    q = (q || '').toLowerCase();
    $('[data-lg]', launchEl).innerHTML = Object.keys(APPS).filter(function (k) { var a = APPS[k]; return !a.hidden && (!q || (a.title + ' ' + (a.keys || '')).toLowerCase().indexOf(q) > -1); })
      .map(function (k, i) { return '<button type="button" data-la="' + k + '" style="--d:' + (i * 18) + 'ms"><span class="d-tile">' + icon(APPS[k].icon) + '</span>' + esc(APPS[k].title) + '</button>'; }).join('') || '<p class="empty-note">No apps match.</p>';
    $$('[data-la]', launchEl).forEach(function (b) { b.addEventListener('click', function () { closeLauncher(); openApp(b.dataset.la); }); });
  }
  function openLauncher() { launchEl.hidden = false; var q = $('[data-lq]', launchEl); q.value = ''; drawLauncher(''); q.focus(); }
  function closeLauncher() { launchEl.hidden = true; }
  $('[data-lq]', launchEl).addEventListener('input', function () { drawLauncher(clean(this.value, 40)); });
  $('[data-lq]', launchEl).addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = $('[data-la]', launchEl); if (b) b.click(); } });
  launchEl.addEventListener('click', function (e) { if (e.target === launchEl) closeLauncher(); });

  /* ---- top priority: widget ---- */
  var CFG = window.KSAN_CONFIG || {};
  function prioHTML(compact) {
    var P = CFG.priority; if (!P) return '<p class="w-empty">Set a priority in ksan-config.js.</p>';
    var lvl = /^(high|medium|low)$/.test(P.level) ? P.level : 'high', due = '';
    if (P.due && /^\d{4}-\d{2}-\d{2}$/.test(P.due)) { var dd = Math.ceil((new Date(P.due + 'T23:59') - new Date()) / 864e5); due = dd >= 0 ? dd + 'd left' : Math.abs(dd) + 'd overdue'; }
    return '<div class="pr lvl-' + lvl + '"><span class="pr-k"><i></i>Top priority' + (P.category ? ' · ' + esc(P.category) : '') + (due ? ' · ' + esc(due) : '') + '</span><b>' + esc(P.title) + '</b>' +
      (compact ? '' : '<p>' + esc(P.detail || '') + '</p>') + ((CFG.next || []).length ? '<ol>' + CFG.next.slice(0, 3).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>' : '') +
      (P.link && /^[\w\-./#]+$/.test(P.link) ? '<a class="pr-go" href="' + esc(P.link) + '">open →</a>' : '') + '</div>';
  }
  /* v3.2: the centre priority card is gone; the priority still lives in the widget rail and lock screen */
  widget({ id: 'priority', title: 'Priority', icon: 'flag', render: function (b) { b.innerHTML = prioHTML(true); } });


  /* ---- boot sequence (once per browser session) ---- */
  function boot() {
    var seen = false; try { seen = sessionStorage.getItem('ksan.booted') === '1'; sessionStorage.setItem('ksan.booted', '1'); } catch (e) {}
    if (seen || reduced()) return;
    var b = mk('bootscr', '<div class="bt-in"><span class="brand-mark" aria-hidden="true"></span><b>KSAN OS</b><div class="bt-bar"><i></i></div><ol class="bt-log"></ol><span class="bt-skip">press any key to skip</span></div>', { 'aria-hidden': 'true' });
    var lines = ['window manager', 'workspaces ×4', Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).length + ' applications', 'widgets', 'notification bus'], i = 0;
    var t = setInterval(function () {
      if (i < lines.length) { var li = document.createElement('li'); li.innerHTML = esc(lines[i]) + ' <b>ok</b>'; $('.bt-log', b).appendChild(li); $('.bt-bar i', b).style.width = ((i + 1) / lines.length * 100) + '%'; i++; }
      else end();
    }, 170);
    function end() { clearInterval(t); b.classList.add('out'); setTimeout(function () { b.remove(); }, 450); document.removeEventListener('keydown', end); b.removeEventListener('click', end); }
    document.addEventListener('keydown', end); b.addEventListener('click', end);
  }

  /* ================================================================ API for terminal.js */
  var KSANOS = {
    D: D, S: S, APPS: APPS, W: W, ACH: ACH, WALLS: WALLS, ACCENTS: ACCENTS, PHON: PHON, WMO: WMO,
    esc: esc, fmt: fmt, clean: clean, store: store, on: on, emit: emit, icon: icon,
    openApp: openApp, closeWin: closeWin, focusWin: focusWin, projectWindow: projectWindow, phasePct: phasePct,
    saveSettings: saveSettings, setTheme: setTheme, theme: theme, notify: notify, award: award,
    setWs: setWs, curWs: function () { return curWs; }, lock: lock, overview: overview, cascade: cascade, uptime: uptime,
    tasks: function () { return tasks; }, setTasks: function (t) { tasks = t; saveTasks(); },
    notes: function () { return notes; }, setNotes: function (n) { notes = n; saveNotes(); },
    events: allEvents, addEvent: function (e) { myEvents.push(e); store('ksan.events', myEvents); emit('events'); },
    counts: allCounts, addCountdown: addCountdown,
    notifs: function () { return notifs; }, got: function () { return got; }, stats: function () { return stats; },
    bumpCmd: function () { stats.cmds = (stats.cmds || 0) + 1; saveStats(); if (stats.cmds >= 10) award('terminal'); },
    wx: function () { return wx; }, fetchWeather: fetchWeather,
    cfg: function () { return window.KSAN_CONFIG || {}; }, garage: function () { return window.GARAGE || []; },
  };

  /* ================================================================ boot */
  applySettings();
  setWs(curWs, true);
  boot();
  drawWidgets();
  renderNotifs();
  tick(); setInterval(tick, 1000);
  fetchWeather();
  window.addEventListener('online', function () { fetchWeather(true); });
  window.addEventListener('offline', function () { if (wx.data) { wx.state = 'stale'; emit('wx'); } });
  if (!got.boot) award('boot');
  /* KSAN OS opens to the terminal (after terminal.js has loaded) */
  function openTerminal() {
    var w = openApp('terminal');
    if (w && !mobile()) {
      var area = layer.getBoundingClientRect(), ww = Math.min(880, area.width - 40), hh = Math.min(560, area.height - 110);
      if (!positions.terminal) { w.el.style.width = ww + 'px'; w.el.style.height = hh + 'px'; w.el.style.left = Math.max(110, (area.width - ww) / 2 - (innerWidth > 1180 ? 130 : 0)) + 'px'; w.el.style.top = Math.max(12, (area.height - hh) / 2 - 40) + 'px'; }
    }
  }
  if (S.openTerm === true) {   /* v3.2: off by default so the home screen (and assistant) stays clear */ if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openTerminal); else setTimeout(openTerminal, 0); }
