/* KSAN — shared interactions for every page (theme, sign-in, clock, windows). */
(function () {
  var root = document.documentElement;

  /* ---- theme toggle (light / dark), remembered per browser ---- */
  function currentTheme() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('archive-theme', next); } catch (e) {}
    });
  });

  /* ---- skins: five looks that nod to classic desktop and console software (see skins.css) ---- */
  var SKINS = [['', 'Default', 'KSAN light / dark', 'def'], ['meadow', 'Meadow', 'Blue sky, green hill, 2001', 'meadow'], ['blade', 'Blade', 'Console dashboard blades', 'blade'], ['gel', 'Gel', 'Glossy pinstripe desktop', 'gel'], ['chisel', 'Chisel', 'Grey bevels, teal desktop', 'chisel'], ['ribbon', 'Ribbon', 'Handheld cross-menu wave', 'ribbon']];
  function setSkin(k) {
    if (k) root.dataset.skin = k; else delete root.dataset.skin;
    try { if (k) localStorage.setItem('ksan.skin', k); else localStorage.removeItem('ksan.skin'); } catch (e) {}
  }
  document.querySelectorAll('[data-theme-toggle]').forEach(function (tb) {
    var b = document.createElement('button');
    b.className = 'icon-btn'; b.type = 'button'; b.title = 'Skin'; b.setAttribute('aria-label', 'Choose a skin'); b.setAttribute('aria-haspopup', 'menu');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.7 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="14.5" cy="7" r="1.2" fill="currentColor"/></svg>';
    tb.parentNode.insertBefore(b, tb);
    var menu = null;
    function close() { if (menu) { menu.remove(); menu = null; b.setAttribute('aria-expanded', 'false'); } }
    b.addEventListener('click', function (e) {
      e.stopPropagation(); if (menu) return close();
      var cur = root.dataset.skin || '';
      menu = document.createElement('div'); menu.className = 'skin-menu'; menu.setAttribute('role', 'menu');
      menu.innerHTML = '<h3>Skin</h3>' + SKINS.map(function (k) { return '<button type="button" role="menuitemradio" aria-checked="' + (k[0] === cur) + '" data-sk="' + k[0] + '"><i class="sw-' + k[3] + '"></i><b>' + k[1] + '</b><small>' + k[2] + '</small></button>'; }).join('');
      document.body.appendChild(menu); b.setAttribute('aria-expanded', 'true');
      menu.addEventListener('click', function (ev) { var x = ev.target.closest('[data-sk]'); if (!x) return; setSkin(x.dataset.sk); close(); });
      var first = menu.querySelector('[aria-checked="true"]') || menu.querySelector('button'); first.focus();
    });
    document.addEventListener('click', function (e) { if (menu && !menu.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  });

  /* ---- guest (lite) session: only games, projects and the MAJIN CB showcase ---- */
  var GUEST_OK = /(^|\/)(guest|projects|project-majin-cb|project-esp32-radar|majin|chess)\.html$|apps\/casino\//;
  if ((function () { try { return sessionStorage.getItem('archive-auth') === 'guest'; } catch (e) { return false; } })()) {
    root.dataset.guest = '1';
    document.querySelectorAll('.nav a').forEach(function (a) { if (!GUEST_OK.test(a.getAttribute('href') || '')) a.remove(); });
    var nav = document.querySelector('.nav');
    if (nav) { var g = document.createElement('a'); g.href = 'guest.html'; g.textContent = 'Guest home'; if (/guest\.html$/.test(location.pathname)) g.setAttribute('aria-current', 'page'); nav.insertBefore(g, nav.firstChild); var c = document.createElement('a'); c.href = 'chess.html'; c.textContent = 'Chess'; nav.appendChild(c); }
    document.querySelectorAll('.brand').forEach(function (a) { a.href = 'guest.html'; });
    document.querySelectorAll('[data-signout]').forEach(function (b) { b.title = 'Leave guest mode'; b.setAttribute('aria-label', 'Leave guest mode'); });
    document.querySelectorAll('a[href]').forEach(function (a) { var h = a.getAttribute('href'); if (/^[\w-]+\.html/.test(h) && !GUEST_OK.test(h.split(/[?#]/)[0]) && !/^index\.html/.test(h) && !a.closest('.nav')) { a.classList.add('guest-off'); a.title = 'Sign in for the full archive'; a.addEventListener('click', function (e) { e.preventDefault(); }); } });
  }

  /* ---- sign in / sign out ----
     Username and password are checked against SHA-256 hashes, so they
     aren't sitting in the code as plain text. To change the password,
     see HOW-TO-UPDATE.txt. */
  var USER_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918';
  var PASS_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';

  /* SHA-256: uses the browser's built-in crypto on HTTPS; on plain http://
     (e.g. a new custom domain before its certificate is ready) or file://
     it falls back to the small pure-JS version below. */
  function sha256js(text) {
    var bytes = Array.from(new TextEncoder().encode(text)), K = [], H = [], i, j;
    function prime(n) { for (var d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; }
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) >>> 0; }
    for (i = 2, j = 0; j < 64; i++) if (prime(i)) { if (j < 8) H[j] = frac(Math.pow(i, 1 / 2)); K[j++] = frac(Math.pow(i, 1 / 3)); }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var o = 0; o < bytes.length; o += 64) {
      var w = [];
      for (i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return (x >>> 0).toString(16).padStart(8, '0'); }).join('');
  }
  window.ksanSha256 = function (t) { return sha256(t); };
  function sha256(text) {
    if (window.crypto && crypto.subtle && window.isSecureContext) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      }).catch(function () { return sha256js(text); });
    }
    return Promise.resolve(sha256js(text));
  }

  var form = document.querySelector('[data-signin]');
  if (form) {
    var box = form.closest('.signin');
    var msg = form.querySelector('[data-msg]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = form.username.value.trim().toLowerCase().slice(0, 64);
      var p = form.password.value.slice(0, 128);
      if (!u || !p) {
        msg.textContent = 'enter username and password';
        (u ? form.password : form.username).focus();
        return;
      }
      Promise.all([sha256(u), sha256(p)]).then(function (h) {
        if (h[0] === USER_HASH && h[1] === PASS_HASH) {
          try { sessionStorage.setItem('archive-auth', '1'); } catch (err) {}
          msg.textContent = 'access granted';
          setTimeout(function () { location.href = 'desktop.html'; }, 350);
        } else {
          msg.textContent = 'access denied';
          form.password.value = '';
          form.password.focus();
          box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
        }
      });
    });
  }

  document.querySelectorAll('[data-guest-in]').forEach(function (b) {
    b.addEventListener('click', function () {
      try { sessionStorage.setItem('archive-auth', 'guest'); } catch (e) {}
      location.href = 'guest.html';
    });
  });

  document.querySelectorAll('[data-signout]').forEach(function (b) {
    b.addEventListener('click', function () {
      try { sessionStorage.removeItem('archive-auth'); } catch (e) {}
      location.href = 'index.html';
    });
  });

  /* ---- entrance splash (index.html) ---- */
  var splash = document.querySelector('[data-splash]');
  if (splash) {
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduce';
    var body = document.body, entered = false;
    body.classList.add('splashing');
    var utc = splash.querySelector('[data-sp-utc]'), dt = splash.querySelector('[data-sp-date]');
    function spClock() {
      var d = new Date();
      utc.textContent = [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map(function (n) { return String(n).padStart(2, '0'); }).join(':') + 'Z';
      dt.textContent = d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: '2-digit' }).toLowerCase();
    }
    spClock(); var spTimer = setInterval(spClock, 1000);

    /* boot log + progress bar */
    var log = splash.querySelector('[data-sp-log]'), bar = splash.querySelector('[data-sp-bar]');
    var steps = [['power', 'ok'], ['avionics bus', 'ok'], ['display', 'ok'], ['archive', 'ok'], ['auth', 'standby']];
    steps.forEach(function (st, i) {
      setTimeout(function () {
        if (entered) return;
        var li = document.createElement('li');
        li.innerHTML = st[0] + ' ' + '.'.repeat(Math.max(2, 14 - st[0].length)) + ' <b' + (st[1] === 'ok' ? '' : ' class="wait"') + '>' + st[1].toUpperCase() + '</b>';
        log.appendChild(li);
        bar.style.width = Math.round((i + 1) / steps.length * 100) + '%';
        if (i === steps.length - 1) splash.classList.add('ready');
      }, still ? 0 : 450 + i * 260);
    });

    /* pointer crosshair with a coordinate readout */
    var cross = splash.querySelector('[data-cross]'), read = splash.querySelector('[data-cross-read]');
    splash.addEventListener('pointermove', function (e) {
      cross.classList.add('on');
      cross.style.setProperty('--x', e.clientX + 'px'); cross.style.setProperty('--y', e.clientY + 'px');
      read.textContent = 'X ' + String(Math.round(e.clientX)).padStart(4, '0') + ' · Y ' + String(Math.round(e.clientY)).padStart(4, '0');
    });

    /* letters settle out of a short scramble */
    var GLYPH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789#/+';
    if (!still) splash.querySelectorAll('[data-word] span').forEach(function (sp, i) {
      var final = sp.textContent, n = 0, t = setInterval(function () {
        if (++n > 9 + i * 3) { sp.textContent = final; clearInterval(t); return; }
        sp.textContent = GLYPH[Math.floor(Math.random() * GLYPH.length)];
      }, 45);
    });

    function enter() {
      if (entered) return;
      entered = true; clearInterval(spTimer);
      body.classList.remove('splashing'); body.classList.add('entered');
      var done = function () { splash.remove(); var u = document.querySelector('[data-signin] [name=username]'); if (u) u.focus(); };
      if (still) done(); else { splash.classList.add('leaving'); setTimeout(done, 700); }
    }
    splash.addEventListener('click', enter);
    document.addEventListener('keydown', function onKey(e) {
      if (entered) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Tab') return;
      e.preventDefault(); enter();
    });
    splash.querySelector('[data-enter]').focus({ preventScroll: true });

    /* v3.3+ detail: module list, live telemetry, heading rose, ticker */
    var MODS = [['Desktop', 'home'], ['Journal', 'notes'], ['Projects', '3 builds'], ['Garage', 'showroom'], ['Academics', 'GPA · counters'], ['KSAN OS', '42 apps'], ['KLinux', 'GNOME-style'], ['Chess', 'Stockfish 18'], ['KSAN TV', 'video'], ['1337 Lounge', '9 games']];
    var mods = splash.querySelector('[data-sp-mods]');
    if (mods) MODS.forEach(function (m, i) { setTimeout(function () { if (entered) return; var li = document.createElement('li'); li.innerHTML = '<span>' + m[0] + '</span><i><em></em></i><small>' + m[1] + '</small>'; mods.appendChild(li); requestAnimationFrame(function () { li.classList.add('on'); }); }, still ? 0 : 300 + i * 140); });
    var rose = splash.querySelector('[data-sp-rose]'), hdg = 0, tgt = 0;
    if (rose) { var r = ''; for (var k = 0; k < 72; k++) { var a = k * 5, big = a % 30 === 0, rad = (a - 90) * Math.PI / 180, r1 = big ? 44 : 48; r += '<line x1="' + (60 + r1 * Math.cos(rad)).toFixed(1) + '" y1="' + (60 + r1 * Math.sin(rad)).toFixed(1) + '" x2="' + (60 + 52 * Math.cos(rad)).toFixed(1) + '" y2="' + (60 + 52 * Math.sin(rad)).toFixed(1) + '"' + (big ? ' class="b"' : '') + '/>'; if (a % 90 === 0) r += '<text x="' + (60 + 34 * Math.cos(rad)).toFixed(1) + '" y="' + (60 + 34 * Math.sin(rad) + 3.5).toFixed(1) + '">' + 'NESW'[a / 90] + '</text>'; } rose.innerHTML = r; }
    splash.addEventListener('pointermove', function (e) { tgt = (Math.atan2(e.clientX - innerWidth / 2, innerHeight * .46 - e.clientY) * 180 / Math.PI + 360) % 360; });
    var sid = Math.random().toString(16).slice(2, 8).toUpperCase(), t0 = Date.now(), batt = null;
    if (navigator.getBattery) navigator.getBattery().then(function (b) { batt = b; }).catch(function () {});
    var tel = splash.querySelector('[data-sp-tel]');
    function telemetry() {
      if (!tel || entered) return;
      var d = new Date(), doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/').pop().replace(/_/g, ' ');
      var rows = [['Local', d.toTimeString().slice(0, 8) + (tz ? ' · ' + tz : '')], ['Day', String(doy).padStart(3, '0') + ' / ' + d.getFullYear()], ['Heading', String(Math.round(hdg) % 360).padStart(3, '0') + '°'], ['Session', sid + ' · ' + Math.floor((Date.now() - t0) / 1000) + 's'], ['Display', innerWidth + '×' + innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x'], ['Link', navigator.onLine ? 'online' : 'offline · cached'], ['Power', batt ? Math.round(batt.level * 100) + '%' + (batt.charging ? ' ⚡' : '') : 'mains']];
      tel.innerHTML = rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('');
    }
    telemetry(); var telT = setInterval(function () { if (entered) return clearInterval(telT); telemetry(); }, 1000);
    (function spin() { if (entered || !rose) return; hdg += ((tgt - hdg + 540) % 360 - 180) * .08; if (hdg < 0) hdg += 360; rose.style.transform = 'rotate(' + (-hdg) + 'deg)'; requestAnimationFrame(spin); })();
    var tickEl = splash.querySelector('[data-sp-tick]');
    if (tickEl) { var msg = 'KSAN OS 3.4 ✦ 1337(c) Gambling Lounge: provably fair casino tables, Tongits, Mahjong, Dominoes and a pocket pet ✦ Academics: grades, GPA and counter labs ✦ Garage showroom ✦ KLinux desktop with a simulated security lab ✦ Chess with Stockfish 18 analysis and a coach ✦ KSAN TV ✦ ksh terminal ✦ works offline as an app ✦ '; tickEl.innerHTML = '<span>' + msg + msg + '</span>'; }
  }

  /* ---- top priority panel (fed by ksan-config.js) ---- */
  function renderPriority() {
    var C = window.KSAN_CONFIG, box = document.querySelector('[data-priority]');
    if (!box || !C || !C.priority) return;
    var P = C.priority, q = function (s) { return box.querySelector(s); };
    q('[data-p-title]').textContent = P.title || '—';
    q('[data-p-detail]').textContent = P.detail || '';
    q('[data-p-cat]').textContent = P.category || 'Priority';
    q('[data-p-level]').className = 'prio-lvl lvl-' + (/^(high|medium|low)$/.test(P.level) ? P.level : 'high');
    box.dataset.level = P.level || 'high';
    q('[data-p-updated]').textContent = C.updated ? 'updated ' + C.updated : '';
    if (P.due && /^\d{4}-\d{2}-\d{2}$/.test(P.due)) {
      var days = Math.ceil((new Date(P.due + 'T23:59') - new Date()) / 864e5), dueEl = q('[data-p-due]');
      dueEl.hidden = false; dueEl.textContent = days > 1 ? days + ' days left' : days === 1 ? 'due tomorrow' : days === 0 ? 'due today' : Math.abs(days) + ' days overdue';
    }
    var nx = q('[data-p-next]');
    nx.innerHTML = '';
    (C.next || []).slice(0, 3).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; nx.appendChild(li); });
    if (!nx.children.length) { var li = document.createElement('li'); li.textContent = 'Nothing queued.'; nx.appendChild(li); }
    var ln = q('[data-p-link]');
    if (P.link && /^[\w\-./#]+$/.test(P.link)) { ln.href = P.link; ln.hidden = false; }
  }
  document.addEventListener('DOMContentLoaded', renderPriority);

  /* ---- clock in the top bar ---- */
  var clock = document.querySelector('[data-clock]');
  function tick() {
    if (!clock) return;
    var d = new Date();
    var date = d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: '2-digit' });
    var time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    clock.textContent = date + '  ' + time;
  }
  tick(); setInterval(tick, 15000);

  /* ---- session uptime in the taskbar ---- */
  var up = document.querySelector('[data-uptime]');
  var start = Date.now();
  function pad(n) { return String(n).padStart(2, '0'); }
  if (up) setInterval(function () {
    var s = Math.floor((Date.now() - start) / 1000);
    up.textContent = 'session ' + pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  }, 1000);

  /* ---- auto counts: <span data-count=".entry"></span> ---- */
  document.querySelectorAll('[data-count]').forEach(function (el) {
    el.textContent = document.querySelectorAll(el.dataset.count).length;
  });

  /* ---- windows + taskbar ---- */
  var tasks = document.querySelector('[data-tasks]');
  document.querySelectorAll('.win').forEach(function (win, i) {
    win.style.setProperty('--i', i);
    if (win.classList.contains('signin') || win.classList.contains('os-win') || win.classList.contains('g-detail')) return;
    var titleEl = win.querySelector('.win-title');
    var title = titleEl ? titleEl.textContent.trim() : 'window';
    var chip = null;

    if (tasks) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'task';
      chip.textContent = title;
      tasks.appendChild(chip);
      chip.addEventListener('click', function () {
        win.hidden = false;
        win.classList.remove('is-collapsed');
        sync();
        win.scrollIntoView({ behavior: 'smooth', block: 'start' });
        win.classList.remove('flash'); void win.offsetWidth; win.classList.add('flash');
      });
    }
    function sync() {
      if (!chip) return;
      chip.classList.toggle('is-closed', win.hidden);
      chip.classList.toggle('is-min', win.classList.contains('is-collapsed'));
    }
    var min = win.querySelector('[data-min]');
    var max = win.querySelector('[data-max]');
    var close = win.querySelector('[data-close]');
    if (min) min.addEventListener('click', function () { win.classList.toggle('is-collapsed'); sync(); });
    if (max) max.addEventListener('click', function () { win.classList.toggle('is-max'); });
    if (close) close.addEventListener('click', function () { win.hidden = true; sync(); });
    var bar = win.querySelector('.win-bar');
    if (bar) bar.addEventListener('dblclick', function (e) {
      if (e.target.closest('button')) return;
      win.classList.toggle('is-collapsed'); sync();
    });
  });

})();

/* ---------- installable app: offline cache (sw.js) ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
