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

  /* ---- guest (lite) session: games, projects and the MAJIN CB showcase ---- */
  var GUEST_OK = /(^|\/)(guest|projects|project-majin-cb|project-esp32-radar|majin|chess|gaming)\.html$|apps\/casino\//;
  var IS_GUEST = (function () { try { return sessionStorage.getItem('archive-auth') === 'guest'; } catch (e) { return false; } })();
  if (IS_GUEST) {
    root.dataset.guest = '1';
    document.querySelectorAll('.nav a').forEach(function (a) { if (!GUEST_OK.test(a.getAttribute('href') || '')) a.remove(); });
    document.querySelectorAll('.nav-g').forEach(function (g) { if (!g.querySelector('.nav-m a')) g.remove(); });
    var nav = document.querySelector('.nav');
    if (nav) { var g = document.createElement('a'); g.className = 'nav-a'; g.href = 'guest.html'; g.textContent = 'Guest home'; if (/guest\.html$/.test(location.pathname)) g.setAttribute('aria-current', 'page'); nav.insertBefore(g, nav.firstChild); }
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

  /* used by the entrance terminal (entrance.js): same check, same session flag */
  window.KSANAuth = {
    check: function (u, p) { return Promise.all([sha256(String(u).trim().toLowerCase().slice(0, 64)), sha256(String(p).slice(0, 128))]).then(function (h) { return h[0] === USER_HASH && h[1] === PASS_HASH; }); },
    enter: function () { try { sessionStorage.setItem('archive-auth', '1'); } catch (e) {} location.href = 'desktop.html'; },
    guest: function () { try { sessionStorage.setItem('archive-auth', 'guest'); } catch (e) {} location.href = 'guest.html'; }
  };

  var form = document.querySelector('[data-signin]');
  if (form) {
    var box = form.closest('.signin, .ent-card');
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

  /* ---- grouped nav: click or hover to open, Esc / outside click to close ---- */
  var navGroups = Array.prototype.slice.call(document.querySelectorAll('.nav-g'));
  function closeNav(except) { navGroups.forEach(function (g) { if (g !== except) { g.classList.remove('open'); g.querySelector('button').setAttribute('aria-expanded', 'false'); } }); }
  navGroups.forEach(function (g) {
    var b = g.querySelector('button');
    b.addEventListener('click', function (e) { e.stopPropagation(); var o = !g.classList.contains('open'); closeNav(g); g.classList.toggle('open', o); b.setAttribute('aria-expanded', String(o)); if (o) { var f = g.querySelector('.nav-m a'); if (f && e.detail === 0) f.focus(); } });
    g.addEventListener('keydown', function (e) {
      var links = Array.prototype.slice.call(g.querySelectorAll('.nav-m a')), i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!g.classList.contains('open')) b.click(); (links[i + 1] || links[0]).focus(); }
      if (e.key === 'ArrowUp' && i > -1) { e.preventDefault(); (links[i - 1] || links[links.length - 1]).focus(); }
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.nav-g')) closeNav(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(); });

  /* ---- Go to… palette (Ctrl K, /, or the search button): every page and a few actions ---- */
  var PAGES = [];
  document.querySelectorAll('.nav a').forEach(function (a) { var h = a.getAttribute('href'), b = a.querySelector('b'); PAGES.push({ t: (b || a).textContent.trim(), d: (a.querySelector('small') || {}).textContent || '', h: h, g: (a.closest('.nav-g') ? a.closest('.nav-g').querySelector('button').textContent.trim() : '') }); });
  var ACTIONS = [{ t: 'Toggle light / dark', d: 'Theme', a: function () { var t = document.querySelector('[data-theme-toggle]'); if (t) t.click(); } }, { t: IS_GUEST ? 'Leave guest mode' : 'Sign out', d: 'Session', a: function () { try { sessionStorage.removeItem('archive-auth'); } catch (e) {} location.href = 'index.html'; } }];
  var pal = null;
  function openPalette() {
    if (pal || !PAGES.length) return;
    pal = document.createElement('div'); pal.className = 'pal'; pal.setAttribute('role', 'dialog'); pal.setAttribute('aria-label', 'Go to');
    pal.innerHTML = '<div class="pal-box"><label class="pal-in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input placeholder="Go to…" aria-label="Search pages" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label><ul class="pal-l" role="listbox"></ul></div>';
    document.body.appendChild(pal); document.documentElement.classList.add('pal-open');
    var inp = pal.querySelector('input'), list = pal.querySelector('.pal-l'), sel = 0, items = [];
    function score(x, q) { var t = (x.t + ' ' + x.d + ' ' + (x.g || '')).toLowerCase(); if (!q) return 1; if (x.t.toLowerCase().indexOf(q) === 0) return 3; if (t.indexOf(q) > -1) return 2; var i = 0; for (var c = 0; c < t.length && i < q.length; c++) if (t[c] === q[i]) i++; return i === q.length ? 1 : 0; }
    function draw() {
      var q = inp.value.trim().toLowerCase();
      items = PAGES.concat(ACTIONS).map(function (x) { return [score(x, q), x]; }).filter(function (p) { return p[0] > 0; }).sort(function (a, b) { return b[0] - a[0]; }).map(function (p) { return p[1]; });
      sel = Math.min(sel, Math.max(0, items.length - 1));
      list.innerHTML = items.length ? items.map(function (x, i) { return '<li role="option" aria-selected="' + (i === sel) + '" data-i="' + i + '"><b>' + x.t.replace(/[<&]/g, '') + '</b><span>' + (x.g ? x.g + ' · ' : '') + x.d + '</span>' + (x.h ? '<i>↵</i>' : '') + '</li>'; }).join('') : '<li class="pal-none">Nothing matches.</li>';
    }
    function go(i) { var x = items[i]; if (!x) return; closePalette(); if (x.h) location.href = x.h; else x.a(); }
    inp.addEventListener('input', function () { sel = 0; draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
      else if (e.key === 'Escape') closePalette();
      var on = list.querySelector('[aria-selected="true"]'); if (on) on.scrollIntoView({ block: 'nearest' });
    });
    list.addEventListener('click', function (e) { var li = e.target.closest('[data-i]'); if (li) go(+li.dataset.i); });
    pal.addEventListener('click', function (e) { if (e.target === pal) closePalette(); });
    draw(); inp.focus();
  }
  function closePalette() { if (!pal) return; pal.remove(); pal = null; document.documentElement.classList.remove('pal-open'); }
  document.querySelectorAll('[data-goto]').forEach(function (b) { b.addEventListener('click', openPalette); });
  document.addEventListener('keydown', function (e) {
    if (document.querySelector('[data-os]')) return;   /* KSAN OS has its own Ctrl K */
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal ? closePalette() : openPalette(); }
    else if (e.key === '/' && !pal && !e.target.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); openPalette(); }
  });

  /* ---- home: greeting and big clock ---- */
  var hc = document.querySelector('[data-hclock]');
  if (hc) {
    var hd = document.querySelector('[data-hdate]'), gr = document.querySelector('[data-greet]');
    var homeTick = function () { var d = new Date(), h = d.getHours(); hc.textContent = String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); hd.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); gr.textContent = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
    homeTick(); setInterval(homeTick, 15000);
  }
})();

/* ---------- installable app: offline cache (sw.js) ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
