
  /* ================================================================ window manager */
  var layer = $('[data-layer]');
  var tasksBar = document.querySelector('[data-tasks]');
  var APPS = {};          // id -> app definition
  var W = {};             // id -> { el, body, chip }
  var z = 20;
  var positions = store('ksan.winpos') || {};
  var recent = store('ksan.recent') || [];
  var mobile = function () { return window.matchMedia('(max-width: 760px)').matches; };
  var WS_N = 4, curWs = clamp(parseInt(sessionStorage.getItem('ksan.ws') || '1', 10) || 1, 1, WS_N);
  function setWs(n, silent) {
    n = clamp(n, 1, WS_N); if (n === curWs && !silent) return;
    var dir = n > curWs ? 1 : -1; curWs = n;
    try { sessionStorage.setItem('ksan.ws', n); } catch (e) {}
    Object.keys(W).forEach(function (k) {
      var on = +W[k].el.dataset.ws === curWs;
      W[k].el.classList.toggle('off-ws', !on);
      if (W[k].chip) W[k].chip.hidden = !on;
    });
    if (!silent && !reduced()) { layer.classList.remove('ws-in-l', 'ws-in-r'); void layer.offsetWidth; layer.classList.add(dir > 0 ? 'ws-in-r' : 'ws-in-l'); }
    var f = frontId(); if (f) focusWin(f);
    emit('ws');
  }
  function moveToWs(id, n) {
    var w = W[id]; if (!w) return;
    w.el.dataset.ws = clamp(n, 1, WS_N); setWs(curWs, true); emit('ws');
    notify('Window moved', (APPS[id] ? APPS[id].title : id) + ' → workspace ' + n, 'command');
  }

  function app(def) { APPS[def.id] = def; }

  function launchOrigin(id) {
    var d = $('.dock-item[data-open="' + id + '"]') || $('.os-icons [data-open="' + id + '"]');
    return d ? d.getBoundingClientRect() : null;
  }
  function openApp(id, arg) {
    var a = APPS[id];
    if (!a) return;
    var w = W[id];
    if (w) {
      if (+w.el.dataset.ws !== curWs) setWs(+w.el.dataset.ws);
      w.el.hidden = false;
      if (w.chip) w.chip.classList.remove('is-min');
      if (a.onArg && arg !== undefined) a.onArg(w.body, arg);
      focusWin(id); syncDock();
      return w;
    }
    var el = document.createElement('section');
    el.className = 'win os-win';
    el.dataset.app = id;
    el.dataset.ws = curWs;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', a.title);
    el.innerHTML = '<div class="win-bar" data-drag><span class="win-ic">' + icon(a.icon) + '</span><span class="win-title">' + esc(a.file || a.id + '.app') + '</span>' +
      (a.meta ? '<span class="win-meta" data-wmeta></span>' : '') +
      '<span class="win-ctrl"><button data-min aria-label="Minimize ' + esc(a.title) + '"></button><button data-max aria-label="Maximize ' + esc(a.title) + '"></button><button data-close aria-label="Close ' + esc(a.title) + '"></button></span></div>' +
      '<div class="win-body ' + (a.flush ? 'flush' : '') + '"></div><span class="win-resize" aria-hidden="true"></span>';
    layer.appendChild(el);
    var body = $('.win-body', el);
    w = W[id] = { el: el, body: body, chip: null };

    /* size and position: remembered, or cascaded */
    var area = layer.getBoundingClientRect();
    var p = positions[id];
    var width = Math.min(p && p.w || a.w || 460, area.width - 24);
    var n = Object.keys(W).length - 1;
    var x = p ? p.x : clamp((mobile() ? 12 : 210) + (n % 7) * 34, 12, Math.max(12, area.width - width - 12));
    var y = p ? p.y : clamp(24 + (n % 7) * 30, 8, Math.max(8, area.height - 260));
    el.style.left = clamp(x, -width + 120, area.width - 80) + 'px';
    el.style.top = clamp(y, 0, Math.max(0, area.height - 60)) + 'px';
    el.style.width = width + 'px';
    if (p && p.h) el.style.height = Math.min(p.h, area.height - 20) + 'px';
    else if (a.h) el.style.height = Math.min(a.h, area.height - 70) + 'px';

    /* launch animation from the icon that opened it */
    var o = launchOrigin(id);
    if (o && !reduced() && !mobile()) {
      var r = el.getBoundingClientRect();
      el.style.transformOrigin = (o.left + o.width / 2 - r.left) + 'px ' + (o.top + o.height / 2 - r.top) + 'px';
      el.classList.add('launching');
      setTimeout(function () { el.classList.remove('launching'); }, 420);
    }

    bindWin(id);
    a.render(body, arg, el);
    if (a.meta) a.meta($('[data-wmeta]', el));

    if (tasksBar) {
      var c = w.chip = document.createElement('button');
      c.type = 'button'; c.className = 'task'; c.textContent = a.file || a.id;
      c.addEventListener('click', function () {
        if (el.hidden) { el.hidden = false; c.classList.remove('is-min'); focusWin(id); }
        else if (el.classList.contains('is-front')) minimizeWin(id);
        else focusWin(id);
        syncDock();
      });
      tasksBar.appendChild(c);
    }
    focusWin(id);
    track(id);
    syncDock();
    emit('windows');
    return w;
  }
  function focusWin(id) {
    var w = W[id]; if (!w) return;
    z += 1; w.el.style.zIndex = z;
    Object.keys(W).forEach(function (k) {
      W[k].el.classList.toggle('is-front', k === id);
      if (W[k].chip) W[k].chip.classList.toggle('is-front', k === id);
    });
  }
  function minimizeWin(id) {
    var w = W[id]; if (!w) return;
    w.el.hidden = true;
    if (w.chip) w.chip.classList.add('is-min');
    syncDock(); emit('windows');
  }
  function closeWin(id) {
    var w = W[id]; if (!w) return;
    var a = APPS[id];
    if (a && a.onClose) a.onClose();
    var done = function () { w.el.remove(); if (w.chip) w.chip.remove(); delete W[id]; syncDock(); emit('windows'); };
    if (reduced()) done();
    else { w.el.classList.add('closing'); setTimeout(done, 160); }
  }
  function frontId() {
    var best = null, bz = -1;
    Object.keys(W).forEach(function (k) { var zz = +W[k].el.style.zIndex || 0; if (!W[k].el.hidden && +W[k].el.dataset.ws === curWs && zz > bz) { bz = zz; best = k; } });
    return best;
  }
  function savePos(id) {
    var el = W[id].el;
    positions[id] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.style.height ? el.offsetHeight : 0 };
    store('ksan.winpos', positions);
  }
  function bindWin(id) {
    var el = W[id].el, bar = $('[data-drag]', el);
    el.addEventListener('pointerdown', function () { focusWin(id); });
    $('[data-min]', el).addEventListener('click', function () { minimizeWin(id); });
    $('[data-max]', el).addEventListener('click', function () { el.classList.toggle('is-max'); });
    $('[data-close]', el).addEventListener('click', function () { closeWin(id); });
    bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) el.classList.toggle('is-max'); });
    bar.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); focusWin(id); winMenu(id, e.clientX, e.clientY); });
    bar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || mobile() || el.classList.contains('is-max') || e.button !== 0) return;
      var area = layer.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (el.dataset.snap) {   /* dragging a snapped window restores its old size */
        var pre = JSON.parse(el.dataset.snap); delete el.dataset.snap;
        el.style.width = pre.w + 'px'; el.style.height = pre.h ? pre.h + 'px' : '';
        r = { left: e.clientX - pre.w / 2, top: r.top, width: pre.w };
      }
      var dx = e.clientX - r.left, dy = e.clientY - r.top, zone = null;
      el.classList.add('dragging'); bar.setPointerCapture(e.pointerId);
      /* GPU: during a drag the window moves with a composited transform, at most once per frame;
         left/top are written once on release (no layout per pointer event). */
      var x0 = el.offsetLeft, y0 = el.offsetTop, nx = null, ny = null, pend = null, raf = 0, lastZone;
      function mv(ev) { pend = ev; if (!raf) raf = requestAnimationFrame(frame); }
      function frame() {
        raf = 0; var ev = pend; if (!ev) return;
        nx = clamp(ev.clientX - area.left - dx, -r.width + 100, area.width - 80);
        ny = clamp(ev.clientY - area.top - dy, 0, area.height - 40);
        el.style.transform = 'translate3d(' + (nx - x0) + 'px,' + (ny - y0) + 'px,0)';
        var px = ev.clientX - area.left, py = ev.clientY - area.top;
        zone = px < 14 ? 'left' : px > area.width - 14 ? 'right' : py < 4 ? 'max' : null;
        if (zone !== lastZone) { ghost(zone); lastZone = zone; }
      }
      function up() {
        if (raf) { cancelAnimationFrame(raf); frame(); }
        el.style.transform = ''; if (nx != null) { el.style.left = nx + 'px'; el.style.top = ny + 'px'; }
        el.classList.remove('dragging'); bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up);
        ghost(null); if (zone) snap(id, zone); else savePos(id);
      }
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    var rz = $('.win-resize', el);
    rz.addEventListener('pointerdown', function (e) {
      if (mobile() || el.classList.contains('is-max')) return;
      e.preventDefault(); e.stopPropagation();
      var sx = e.clientX, sy = e.clientY, sw = el.offsetWidth, sh = el.offsetHeight;
      rz.setPointerCapture(e.pointerId); el.classList.add('dragging');
      var rp = null, rr = 0;
      function mv(ev) { rp = ev; if (!rr) rr = requestAnimationFrame(function () { rr = 0; el.style.width = clamp(sw + rp.clientX - sx, 280, 1400) + 'px'; el.style.height = clamp(sh + rp.clientY - sy, 180, 1200) + 'px'; }); }
      function up() { if (rr) cancelAnimationFrame(rr); if (rp) { el.style.width = clamp(sw + rp.clientX - sx, 280, 1400) + 'px'; el.style.height = clamp(sh + rp.clientY - sy, 180, 1200) + 'px'; } el.classList.remove('dragging'); rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); savePos(id); }
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
    });
  }
  /* ---------- snapping ---------- */
  var ghostEl = null;
  function ghost(zone) {
    if (!ghostEl) { ghostEl = document.createElement('div'); ghostEl.className = 'snap-ghost'; layer.appendChild(ghostEl); }
    ghostEl.className = 'snap-ghost' + (zone ? ' z-' + zone : '');
  }
  function snap(id, zone) {
    var el = W[id].el, area = layer.getBoundingClientRect(), h = area.height - 84;
    if (zone === 'max') { el.classList.add('is-max'); return; }
    el.dataset.snap = JSON.stringify({ w: el.offsetWidth, h: el.style.height ? el.offsetHeight : 0 });
    el.classList.remove('is-max');
    var half = Math.floor((area.width - 24) / 2);
    el.style.width = half + 'px'; el.style.height = h + 'px'; el.style.top = '8px';
    el.style.left = (zone === 'left' ? 8 : area.width - half - 8) + 'px';
  }
  /* ---------- title-bar menu ---------- */
  function winMenu(id, x, y) {
    var el = W[id].el, items = [
      ['Minimize', 'down', function () { minimizeWin(id); }],
      [el.classList.contains('is-max') ? 'Restore' : 'Maximize', 'up', function () { el.classList.toggle('is-max'); }],
      ['Snap left', 'left', function () { snap(id, 'left'); }],
      ['Snap right', 'right', function () { snap(id, 'right'); }],
    ];
    for (var n = 1; n <= WS_N; n++) (function (n) { if (n !== +el.dataset.ws) items.push(['Move to workspace ' + n, 'command', function () { moveToWs(id, n); }]); })(n);
    items.push(['Close', 'trash', function () { closeWin(id); }]);
    showMenu(items, x, y, [4, items.length - 1]);
  }
  function track(id) {
    recent = recent.filter(function (r) { return r.id !== id; });
    recent.unshift({ id: id, t: Date.now() });
    recent = recent.slice(0, 12); store('ksan.recent', recent);
    stats.apps[id] = (stats.apps[id] || 0) + 1; saveStats();
    var distinct = Object.keys(stats.apps).filter(function (k) { return APPS[k] && !APPS[k].hidden; });
    if (distinct.length >= 5) award('explorer');
    if (Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).every(function (k) { return stats.apps[k]; })) award('fullpanel');
    emit('recent');
  }
  function syncDock() {
    $$('[data-dock] [data-open]').forEach(function (d) { d.classList.toggle('is-open', !!W[d.dataset.open]); });
  }
  function cascade() {
    var i = 0;
    Object.keys(W).filter(function (k) { return +W[k].el.dataset.ws === curWs; }).forEach(function (k) {
      var el = W[k].el; el.hidden = false; el.classList.remove('is-max'); delete el.dataset.snap;
      el.style.left = (210 + i * 32) + 'px'; el.style.top = (20 + i * 28) + 'px'; i++;
      if (W[k].chip) W[k].chip.classList.remove('is-min');
      savePos(k);
    });
    syncDock();
  }
  function closeAll() { Object.keys(W).forEach(closeWin); }

  /* ================================================================ shared stores */
  var tasks = store('ksan.tasks') || [
    { id: uid(), text: 'Order the Civic alternator', done: false },
    { id: uid(), text: 'Switch the Civic to 5W-30 for winter', done: false },
    { id: uid(), text: 'Test the radar sweep on the bench', done: false },
  ];
  function saveTasks() { store('ksan.tasks', tasks); emit('tasks'); }
  var notes = store('ksan.notes') || [{ id: uid(), title: 'Scratchpad', body: 'Quick notes save automatically in this browser.', t: Date.now() }];
  function saveNotes() { store('ksan.notes', notes); emit('notes'); }
  var myEvents = store('ksan.events') || [];
  function allEvents() {
    return (D.events || []).map(function (e) { return Object.assign({ builtin: true }, e); }).concat(myEvents)
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  var myCounts = store('ksan.countdowns') || [];
  function allCounts() {
    return (D.countdowns || []).map(function (c) { return Object.assign({ builtin: true }, c); }).concat(myCounts)
      .map(function (c) { return Object.assign({}, c, { ms: new Date(c.date).getTime() }); })
      .filter(function (c) { return isFinite(c.ms); }).sort(function (a, b) { return a.ms - b.ms; });
  }
  function nextCount() { var n = Date.now(); return allCounts().filter(function (c) { return c.ms > n; })[0]; }
  function addCountdown(title, date) {
    myCounts.push({ id: uid(), title: clean(title, 60), date: date });
    store('ksan.countdowns', myCounts); award('tminus'); emit('counts');
  }
  function dhm(ms) {
    if (ms <= 0) return 'now';
    var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
    return (d ? d + 'd ' : '') + h + 'h ' + pad(m) + 'm';
  }
  function phasePct(p) { return Math.round(100 * p.phases.filter(function (x) { return x[1] === 'done'; }).length / p.phases.length); }

  /* ================================================================ music (generated live; no recordings) */
  var Music = (function () {
    var TRACKS = [
      { title: 'Cruise', sub: 'FL350 · warm pads', root: 220, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], wave: 'sine', len: 4.2 },
      { title: 'Night approach', sub: 'Low and slow', root: 196, prog: [[0, 3, 7, 10], [8, 12, 15, 19], [5, 8, 12, 15], [7, 10, 14, 17]], wave: 'triangle', len: 5 },
      { title: 'Hangar hum', sub: 'Shop ambience', root: 164.8, prog: [[0, 7, 12, 16], [2, 9, 14, 17], [4, 7, 11, 16], [5, 9, 12, 19]], wave: 'sine', len: 3.6 },
    ];
    var ctx = null, master = null, analyser = null, timer = null, step = 0, voices = [];
    var st = { i: 0, playing: false, vol: 0.5 };
    function hz(root, semi) { return root * Math.pow(2, semi / 12); }
    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = st.vol * 0.25;
      analyser = ctx.createAnalyser(); analyser.fftSize = 64;
      master.connect(analyser); analyser.connect(ctx.destination);
      return true;
    }
    function chord() {
      var t = TRACKS[st.i], notes = t.prog[step % t.prog.length], now = ctx.currentTime, L = t.len;
      notes.forEach(function (semi, k) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = t.wave; o.frequency.value = hz(t.root, semi - (k === 0 ? 12 : 0));
        o.detune.value = (Math.random() - .5) * 8;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(k === 0 ? .22 : .12, now + L * .35);
        g.gain.linearRampToValueAtTime(0, now + L * 1.15);
        o.connect(g); g.connect(master); o.start(now); o.stop(now + L * 1.2);
        voices.push(o);
      });
      voices = voices.slice(-16);
      step++;
    }
    function play() {
      if (!ensure()) { notify('Audio unavailable', 'This browser has no Web Audio support.', 'music'); return; }
      ctx.resume(); st.playing = true; step = 0; chord();
      clearInterval(timer); timer = setInterval(chord, TRACKS[st.i].len * 1000);
      award('dj'); emit('music');
    }
    function pause() {
      st.playing = false; clearInterval(timer);
      if (master && ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, .3); setTimeout(function () { if (!st.playing && master) master.gain.value = st.vol * .25; voices.forEach(function (v) { try { v.stop(); } catch (e) {} }); voices = []; }, 900); }
      emit('music');
    }
    return {
      tracks: TRACKS, state: st,
      toggle: function () { st.playing ? pause() : play(); },
      play: play, pause: pause,
      go: function (d) { var was = st.playing; if (was) pause(); st.i = (st.i + d + TRACKS.length) % TRACKS.length; if (was) setTimeout(play, 950); emit('music'); },
      pick: function (i) { var was = st.playing; if (was) pause(); st.i = i; setTimeout(play, was ? 950 : 0); },
      volume: function (v) { st.vol = v; if (master && ctx) master.gain.setTargetAtTime(v * .25, ctx.currentTime, .05); },
      levels: function () { if (!analyser || !st.playing) return null; var a = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(a); return a; },
    };
  })();

  /* ================================================================ weather (Open-Meteo, no key) */
  var WMO = { 0: ['Clear', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'cloud'], 3: ['Overcast', 'cloud'], 45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
    51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'], 56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'],
    61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'], 66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'], 80: ['Showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'], 95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm', 'storm'], 99: ['Thunderstorm', 'storm'] };
  var WX_IC = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    cloud: I.cloud, fog: '<path d="M4 10h16M6 14h12M8 18h8M7 6h10"/>',
    rain: I.cloud + '<path d="M9 21l1-2M13 21l1-2"/>', snow: I.cloud + '<path d="M9 21h.01M13 21h.01M11 19h.01"/>', storm: I.cloud + '<path d="m12 18-1.5 3h3L12 24"/>'
  };
  function wxIcon(k) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (WX_IC[k] || WX_IC.cloud) + '</svg>'; }
  var wx = { state: 'idle', data: store('ksan.wx') };
  function fetchWeather(force) {
    if (!S.weather) { wx.state = 'unset'; emit('wx'); return; }
    if (!force && wx.data && wx.data.key === S.weather.lat + ',' + S.weather.lon && Date.now() - wx.data.t < 30 * 60e3) { wx.state = 'ok'; emit('wx'); return; }
    if (!navigator.onLine) { wx.state = wx.data ? 'stale' : 'offline'; emit('wx'); return; }
    wx.state = 'loading'; emit('wx');
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(S.weather.lat) + '&longitude=' + encodeURIComponent(S.weather.lon) +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4' +
      (S.units === 'imperial' ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '');
    fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      if (!j.current || !j.daily) throw new Error('bad data');
      wx.data = { t: Date.now(), key: S.weather.lat + ',' + S.weather.lon, units: S.units, cur: j.current, daily: j.daily };
      store('ksan.wx', wx.data); wx.state = 'ok'; emit('wx');
    }).catch(function () { wx.state = wx.data ? 'stale' : 'error'; emit('wx'); });
  }
  function geocode(q) {
    return fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(clean(q, 60)))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { return (j.results || []).map(function (x) { return { name: [x.name, x.admin1, x.country_code].filter(Boolean).join(', '), lat: +x.latitude.toFixed(3), lon: +x.longitude.toFixed(3) }; }); });
  }
  function useMyLocation(done) {
    if (!navigator.geolocation) { done('Location isn\'t available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      S.weather = { name: 'Current location', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) };
      saveSettings(); fetchWeather(true); done();
    }, function () { done('Location permission was denied.'); }, { timeout: 10000, maximumAge: 6e5 });
  }
