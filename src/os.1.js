/* =====================================================================
   KSAN OS — window manager, apps, widgets, command palette,
   notifications, achievements and settings.
   Content lives in os-data.js. Everything personal you type (tasks,
   notes, events, settings) is saved in this browser only (localStorage).
   ===================================================================== */
(function () {
  'use strict';
  var os = document.querySelector('[data-os]');
  if (!os) return;
  var D = window.KSAN_DATA || {};
  var html = document.documentElement;

  /* ================================================================ helpers */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* escape, then turn ~X~ into an overbar (Boolean NOT) */
  function fmt(v) { return esc(v).replace(/~([^~]{1,40})~/g, '<span class="ov">$1</span>'); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function ago(t) {
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  function clean(s, max) { return String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200); }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* tiny event bus so widgets and apps stay in sync */
  var bus = {};
  function on(ev, fn) { (bus[ev] = bus[ev] || []).push(fn); }
  function emit(ev, data) { (bus[ev] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); }

  /* ================================================================ settings */
  var DEFAULTS = { idleLock: false, wallpaper: 'dots', accent: 'orange', clock24: true, plane: true, bigClock: true, icons: true, motion: 'auto', units: 'metric', weather: null };
  var S = Object.assign({}, DEFAULTS, store('ksan.settings') || {});
  function saveSettings() { store('ksan.settings', S); applySettings(); emit('settings'); }
  function reduced() { return S.motion === 'reduce' || window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function applySettings() {
    os.dataset.wall = S.wallpaper;
    if (S.accent && S.accent !== 'orange') html.dataset.accent = S.accent; else delete html.dataset.accent;
    if (S.motion === 'reduce') html.dataset.motion = 'reduce'; else delete html.dataset.motion;
    os.classList.toggle('no-bigclock', !S.bigClock);
    os.classList.toggle('no-icons', !S.icons);
    var p = $('[data-plane]'); if (p) p.hidden = !S.plane;
  }
  var WALLS = [['dots', 'Dot grid'], ['grid', 'Drafting grid'], ['blueprint', 'Blueprint'], ['contour', 'Contours'], ['dusk', 'Dusk'], ['plain', 'Plain']];
  var ACCENTS = [['orange', '#ff4f00', 'Safety orange'], ['signal', '#2f6fed', 'Signal blue'], ['green', '#1f9d55', 'Go green'], ['amber', '#e0a100', 'Amber'], ['violet', '#7a5cf0', 'Violet']];
  function theme() { return html.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  function setTheme(t) {
    if (t === 'auto') { delete html.dataset.theme; try { localStorage.removeItem('archive-theme'); } catch (e) {} }
    else { html.dataset.theme = t; try { localStorage.setItem('archive-theme', t); } catch (e) {} }
    if (theme() === 'dark') award('night');
    emit('settings');
  }

  /* ================================================================ icons */
  var I = {
    command: '<rect x="3.5" y="3.5" width="7" height="9" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="15.5" width="7" height="5" rx="1.5"/>',
    planner: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h2M12 13h2M16 13h1M8 16.5h2M12 16.5h2"/>',
    projects: '<path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5H5a1.5 1.5 0 0 0-1.5 1.5z"/><path d="M8 12v4M12 11v5M16 13v3"/>',
    library: '<path d="M12 6.5c-2-1.6-4.7-2-8.5-1.8V18c3.8-.2 6.5.2 8.5 1.8 2-1.6 4.7-2 8.5-1.8V4.7c-3.8-.2-6.5.2-8.5 1.8zM12 6.5v13.3"/>',
    analytics: '<path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20V8"/><path d="m4 10 5.5-6L15 13l5.5-5" stroke-dasharray="2 2"/>',
    aviation: '<path d="M10.2 20.5 12 15l-6.8 1.6-1.2-1.5L10.6 10 9 4.4l1.6-.9 4.4 5.6 4.7-.8a1.6 1.6 0 0 1 .5 3.1l-4.5 1.4-1.5 6.2z"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4.5"/>',
    gallery: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    files: '<path d="M3.5 7V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5H5A1.5 1.5 0 0 0 3.5 6.5z"/>',
    notes: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9 12h7M9 15.5h5"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    about: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.3-3.6 4-5.4 7-5.4s5.7 1.8 7 5.4"/>',
    resume: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    contact: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m4 7 8 6 8-6"/>',
    readme: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m7 10 3 2-3 2M12 15h5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    page: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4"/>',
    garage: '<path d="M3 16v-3.5L5.5 8h11l3.5 4.5V16z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/>',
    prev: '<path d="M7 5v14M18 5.5v13L9 12z"/>', next: '<path d="M17 5v14M6 5.5v13l9-6.5z"/>',
    star: '<path d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z"/>',
    plane: '<path d="M2 11.5 21 4l-5.5 16-3.2-6.3z"/><path d="m12.3 13.7 8.7-9.7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18.5z"/>',
    pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    quote: '<path d="M7 11h4v6H5v-4a6 6 0 0 1 3-5M15 11h4v6h-6v-4a6 6 0 0 1 3-5"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
    radar: '<path d="M3 18a9 9 0 0 1 18 0"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="m12 18 6-8"/><circle cx="15.5" cy="13" r="1" fill="currentColor"/>',
    bench: '<rect x="4" y="9" width="16" height="6" rx="3"/><path d="M1.5 12H4M20 12h2.5M8 9v6M11 9v6M14 9v6"/>',
    focus: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
    sketch: '<path d="m4 20 3.5-1 11-11-2.5-2.5-11 11z"/><path d="m14.5 6 2.5 2.5"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    grip: '<circle cx="9" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="17" r="1" fill="currentColor"/><circle cx="15" cy="17" r="1" fill="currentColor"/>',
  };
  function icon(n, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (I[n] || I.page) + '</svg>';
  }

  /* ================================================================ notifications */
  var notifs = store('ksan.notifs') || [];
  var toastBox = $('[data-toasts]');
  function notify(title, body, ic) {
    var n = { id: uid(), title: clean(title, 80), body: clean(body, 160), icon: ic || 'bell', t: Date.now(), read: false };
    notifs.unshift(n); notifs = notifs.slice(0, 40); store('ksan.notifs', notifs);
    var el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="toast-ic">' + icon(n.icon) + '</span><div><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p></div>';
    toastBox.appendChild(el);
    while (toastBox.children.length > 3) toastBox.firstChild.remove();
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 4200);
    emit('notifs');
  }
  function unread() { return notifs.filter(function (n) { return !n.read; }).length; }
  var panel = $('[data-notif]');
  function renderNotifs() {
    var b = $('[data-bell-n]');
    if (b) { b.textContent = unread() || ''; b.hidden = !unread(); }
    if (panel.hidden) return;
    $('[data-notif-list]').innerHTML = notifs.length ? notifs.map(function (n) {
      return '<li class="' + (n.read ? '' : 'unread') + '"><span class="toast-ic">' + icon(n.icon) + '</span><div><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p><time>' + ago(n.t) + '</time></div></li>';
    }).join('') : '<li class="empty-note">All caught up.</li>';
  }
  function toggleNotifs(force) {
    var show = force === undefined ? panel.hidden : force;
    panel.hidden = !show;
    var btn = $('[data-bell]'); if (btn) btn.setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) {
      renderNotifs();
      notifs.forEach(function (n) { n.read = true; }); store('ksan.notifs', notifs);
      setTimeout(function () { var b = $('[data-bell-n]'); if (b) b.hidden = true; }, 600);
      $('[data-notif-clear]').focus();
    }
  }
  on('notifs', renderNotifs);

  /* ================================================================ achievements */
  var ACH = [
    ['boot', 'Cleared for takeoff', 'Launch KSAN OS for the first time.', 'plane'],
    ['explorer', 'Explorer', 'Open five different apps.', 'files'],
    ['fullpanel', 'Full panel', 'Open every app at least once.', 'command'],
    ['palette', 'Command & control', 'Use the command palette.', 'search'],
    ['terminal', 'Terminal velocity', 'Run ten terminal commands.', 'terminal'],
    ['decor', 'Interior design', 'Change the wallpaper.', 'gallery'],
    ['night', 'Night ops', 'Switch to the dark theme.', 'clock'],
    ['checklist', 'Checklist complete', 'Tick off three tasks.', 'check'],
    ['scribe', 'Scribe', 'Write a quick note.', 'notes'],
    ['tminus', 'T-minus', 'Create a countdown.', 'clock'],
    ['planner', 'Flight plan filed', 'Add an event to the planner.', 'planner'],
    ['spotter', 'Plane spotter', 'Catch the paper plane.', 'plane'],
    ['dj', 'Cabin audio', 'Play a track in Music.', 'music'],
    ['holding', 'Holding pattern', 'Stay in KSAN OS for ten minutes.', 'clock'],
  ];
  var got = store('ksan.ach') || {};
  var stats = Object.assign({ cmds: 0, ticks: 0, apps: {} }, store('ksan.stats') || {});
  function saveStats() { store('ksan.stats', stats); }
  function award(id) {
    if (got[id]) return;
    var a = ACH.filter(function (x) { return x[0] === id; })[0];
    if (!a) return;
    got[id] = Date.now(); store('ksan.ach', got);
    notify('Achievement unlocked', a[1] + ': ' + a[2], 'star');
    emit('ach');
  }
