
/* ---------- installable app: offline cache (sw.js) ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}

/* show an "Install" pill when the browser offers installation */
(function () {
  var deferred = null, cta = document.querySelector('.lnav-cta');
  if (!cta) return;
  var b = document.createElement('button'); b.type = 'button'; b.className = 'lnav-link install-btn'; b.hidden = true; b.textContent = 'Install app';
  cta.insertBefore(b, cta.firstChild);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; b.hidden = false; });
  b.addEventListener('click', function () { if (!deferred) return; deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; b.hidden = true; }); });
  window.addEventListener('appinstalled', function () { b.hidden = true; });
})();
/* KSAN OS — demo / showcase page.
   Everything here runs on sample data. The live terminal is the real KSAN
   engine (terminal.js) connected to an in-memory sandbox, so nothing you type
   here touches the real system's saved data. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; }

  /* ---------------------------------------------------------- toast */
  var toastEl = $('[data-dtoast]'), toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }

  /* ---------------------------------------------------------- reveal on scroll */
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: .18, rootMargin: '0px 0px -40px 0px' });
    $$('.reveal').forEach(function (el) { io.observe(el); });
  } else $$('.reveal').forEach(function (el) { el.classList.add('in'); });

  /* ---------------------------------------------------------- scroll effects */
  var nav = $('[data-lnav]'), screen = $('.screen'), device = $('[data-device]');
  var lightSecs = $$('.bento-sec, .hangar, .privacy, .specs');
  var lit = $('[data-lit]'), words = [];
  if (lit) {
    var KEY = /^(terminal|browser|device\.?|snap|workspaces)$/i;
    lit.innerHTML = lit.textContent.trim().split(/\s+/).map(function (w) {
      return '<span' + (KEY.test(w.replace(/[^\w.]/g, '')) ? ' class="k"' : '') + '>' + w.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>';
    }).join(' ');
    words = $$('span', lit);
  }
  var ticking = false;
  function onScroll() {
    ticking = false;
    var vh = innerHeight;
    /* nav colour follows the section beneath it */
    var y = 30, light = lightSecs.some(function (s) { var r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; });
    nav.classList.toggle('light', light);
    /* hero display straightens up as you scroll */
    if (device && !still) {
      var r = device.getBoundingClientRect(), p = Math.max(0, Math.min(1, 1 - (r.top - vh * .15) / (vh * .7)));
      screen.style.setProperty('--tilt', (22 * (1 - p)).toFixed(2) + 'deg');
      screen.style.setProperty('--sc', (.9 + .1 * p).toFixed(3));
    }
    /* statement lights up word by word */
    if (words.length) {
      var lr = lit.getBoundingClientRect(), q = (vh * .78 - lr.top) / (lr.height + vh * .2);
      var n = still ? words.length : Math.round(Math.max(0, Math.min(1, q)) * words.length);
      words.forEach(function (w, i) { w.classList.toggle('on', i < n); });
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------------------------------------------------------- clocks everywhere */
  var dial = { h: $('[data-hh]'), m: $('[data-mh]'), s: $('[data-sh]') };
  var target = new Date(new Date().getFullYear() + 1, 0, 1);
  function tick() {
    var d = new Date(), hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    $$('[data-mclock],[data-mclock2],[data-mbig],[data-locktime]').forEach(function (el) { el.textContent = hm; });
    var ld = $('[data-lockdate]'); if (ld) ld.textContent = d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
    if (dial.h) {
      var s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      dial.h.style.transform = 'rotate(' + h * 30 + 'deg)'; dial.m.style.transform = 'rotate(' + m * 6 + 'deg)'; dial.s.style.transform = 'rotate(' + s * 6 + 'deg)';
    }
    var left = Math.max(0, target - d), dd = Math.floor(left / 864e5), hh = Math.floor(left / 36e5) % 24, mm = Math.floor(left / 6e4) % 60;
    var cd = { d: $('[data-cdd]'), h: $('[data-cdh]'), m: $('[data-cdm]') };
    if (cd.d) { cd.d.textContent = pad(dd); cd.h.textContent = pad(hh); cd.m.textContent = pad(mm); }
  }
  tick(); setInterval(tick, 1000);

  /* ---------------------------------------------------------- hero mini terminal */
  var mterm = $('[data-mterm]');
  var SCRIPT = [
    ['$ ', 'neofetch'], ['', '<em>operator@tty1</em>\nos     KSAN OS 3.4 · 42 apps\nshell  ksh · 180+ commands\nwm     4 workspaces\n'],
    ['$ ', 'metar CYYC'], ['', 'wind 270° 15G25 kt · vis 15 SM\ntemp −5 °C · QNH 1013 hPa  <b>VFR</b>\n'],
    ['$ ', 'garage status'], ['', '<b>●</b> daily driver   operational\n<em>▲</em> project car    alternator\n'],
    ['$ ', 'open casino'], ['', '<b>opening the 1337(c) Lounge</b>\n']
  ];
  function runMini() {
    if (!mterm) return;
    if (still) { mterm.innerHTML = SCRIPT.map(function (s) { return s[0] ? '<b>$</b> ' + s[1] + '\n' : s[1]; }).join(''); return; }
    var i = 0, html = '';
    function step() {
      if (i >= SCRIPT.length) { setTimeout(function () { html = ''; i = 0; mterm.innerHTML = ''; step(); }, 3200); return; }
      var s = SCRIPT[i++];
      if (!s[0]) { html += s[1]; mterm.innerHTML = html; setTimeout(step, 500); return; }
      var k = 0;
      (function type() {
        mterm.innerHTML = html + '<b>$</b> ' + s[1].slice(0, k) + '▍';
        if (k++ < s[1].length) setTimeout(type, 55 + Math.random() * 50);
        else { html += '<b>$</b> ' + s[1] + '\n'; setTimeout(step, 260); }
      })();
    }
    step();
  }
  runMini();

  /* ---------------------------------------------------------- radars */
  if (window.KSANRadar) {
    var mr = $('[data-mradar]'); if (mr) window.KSANRadar(mr, { speed: 70 });
    var tr = $('[data-radar-tile]'); if (tr) window.KSANRadar(tr, { speed: 55 });
  }

  /* ---------------------------------------------------------- command palette loop */
  var palQ = $('[data-palq]'), palL = $$('[data-pall] li');
  var PAL = [
    ['rad', [['Radar', 'app'], ['Radar dashboard', 'project'], ['radar.js', 'file']]],
    ['alt', [['Order the alternator', 'task'], ['Weekend project', 'garage'], ['Alternator notes', 'note']]],
    ['wea', [['Weather', 'widget'], ['Wallpaper', 'setting'], ['Weight & balance', 'tool']]],
    ['ter', [['Terminal', 'app'], ['Terminal theme', 'setting'], ['Terminal velocity', 'badge']]]
  ];
  function palLoop(idx) {
    if (!palQ) return;
    var item = PAL[idx % PAL.length], k = 0;
    palL.forEach(function (li) { li.innerHTML = ''; });
    (function type() {
      palQ.textContent = item[0].slice(0, k);
      if (k++ < item[0].length) return setTimeout(type, 180);
      palL.forEach(function (li, i) { setTimeout(function () { li.innerHTML = item[1][i][0] + '<small>' + item[1][i][1] + '</small>'; }, 90 * i); });
      setTimeout(function () { palLoop(idx + 1); }, 2600);
    })();
  }
  if (still && palQ) { palQ.textContent = PAL[0][0]; palL.forEach(function (li, i) { li.innerHTML = PAL[0][1][i][0] + '<small>' + PAL[0][1][i][1] + '</small>'; }); }
  else palLoop(0);

  /* ---------------------------------------------------------- METAR decode reveal */
  var metar = $('[data-metar]');
  if (metar) {
    var dds = $$('dd', metar), shown = false;
    var show = function () { if (shown) return; shown = true; dds.forEach(function (d, i) { setTimeout(function () { d.classList.add('on'); }, still ? 0 : 350 * i + 300); }); };
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { show(); o.disconnect(); } }, { threshold: .4 }).observe(metar);
    else show();
  }

  /* ---------------------------------------------------------- count-ups */
  function countUp(el, to) {
    if (still) { el.textContent = to; return; }
    var t0 = performance.now(), dur = 1300;
    (function f(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e); if (p < 1) requestAnimationFrame(f); })(t0);
  }
  var nums = $('.numbers');
  if (nums && 'IntersectionObserver' in window) new IntersectionObserver(function (es, o) {
    if (!es[0].isIntersecting) return; o.disconnect();
    $$('[data-count-to]', nums).forEach(function (el) { countUp(el, +el.dataset.countTo); });
    $$('[data-cmd-count]', nums).forEach(function (el) { countUp(el, +el.dataset.n || +el.textContent); });
  }, { threshold: .5 }).observe(nums);

  /* ---------------------------------------------------------- accent swatches recolour the page */
  $$('[data-acc]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.documentElement.style.setProperty('--accent', b.dataset.acc);
      $$('[data-acc]').forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
      var meta = $('meta[name=theme-color]'); if (meta) meta.content = '#000000';
      toast('Accent: ' + b.getAttribute('aria-label'));
    });
  });

  /* ---------------------------------------------------------- eBank card tilt */
  var bank = $('[data-tilt]');
  if (bank && !still && matchMedia('(hover: hover)').matches) {
    bank.addEventListener('mousemove', function (e) {
      var r = bank.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      bank.style.transform = 'rotateY(' + (x * 14).toFixed(2) + 'deg) rotateX(' + (-y * 10).toFixed(2) + 'deg)';
    });
    bank.addEventListener('mouseleave', function () { bank.style.transform = ''; });
  }

  /* ================================================================ sandbox terminal */
  var box = $('[data-sandbox]');
  if (!box || !window.KSANTerminal) return;

  /* in-memory store: the demo never reads or writes the real system's saved data */
  var MEM = {};
  function store(k, v) { if (v === undefined) return MEM[k] === undefined ? null : JSON.parse(MEM[k]); MEM[k] = JSON.stringify(v); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, max) { return String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200); }
  var subs = {};
  function on(ev, fn) { (subs[ev] = subs[ev] || []).push(fn); }
  function emit(ev) { (subs[ev] || []).forEach(function (fn) { try { fn(); } catch (e) {} }); }

  var APP_LIST = [['command', 'Dashboard'], ['files', 'Files'], ['tasks', 'Tasks & Reminders'], ['planner', 'Calendar'], ['projects', 'Projects'], ['finance', 'Finance'], ['garage', 'Garage'], ['notes', 'Quick Notes'], ['journal', 'Journal'], ['habits', 'Habit Tracker'], ['contacts', 'Contacts'], ['editor', 'Text Editor'], ['viewer', 'Document Viewer'], ['photos', 'Photos'], ['archive', 'Archive Manager'], ['calculator', 'Calculator'], ['clock', 'Clock'], ['terminal', 'Terminal'], ['sysmon', 'System Monitor'], ['activity', 'Activity Centre'], ['settings', 'Settings'], ['aviation', 'Aviation Centre'], ['study', 'Aviation Study Centre'], ['bench', 'Electronics Lab'], ['radar', 'ESP32 Radar'], ['library', 'Technical Library'], ['focus', 'Focus'], ['sketch', 'Sketch'], ['music', 'Music'], ['gallery', 'Media Gallery'], ['analytics', 'Analytics'], ['goals', 'Goals'], ['about', 'About'], ['resume', 'Resume'], ['readme', 'Readme'], ['academics', 'Academics'], ['tv', 'KSAN TV'], ['assistant', 'Assistant']];
  var APPS = {}; APP_LIST.forEach(function (a) { APPS[a[0]] = { title: a[1] }; });
  APPS.ebank = { title: 'eBank', hidden: true };
  var appCount = APP_LIST.length;
  var ct = $('[data-count-to]'); if (ct) ct.dataset.countTo = appCount + 2;

  var ph = function (names, done) { return names.map(function (n, i) { return [n, i < done ? 'done' : i === done ? 'active' : 'todo']; }); };
  var D = Object.assign({}, window.KSAN_DATA || {}, {
    projects: [
      { id: 'sample-gear', code: 'PRJ-101', name: 'Landing gear controller', status: 'active', summary: 'Sample project: a microcontroller that drives a model landing gear with position lights and a warning horn.', phases: ph(['Plan', 'Schematic', 'Prototype', 'Test', 'Write-up'], 2) },
      { id: 'sample-radar', code: 'PRJ-102', name: 'Sweeping radar', status: 'active', summary: 'Sample project: an ultrasonic sensor on a servo with a live browser dashboard.', phases: ph(['Plan', 'Wiring', 'Firmware', 'Dashboard'], 3) },
      { id: 'sample-audio', code: 'PRJ-103', name: 'Car audio & wiring', status: 'done', summary: 'Sample project: head unit, amplifier and a clean wiring harness.', phases: ph(['Plan', 'Install', 'Tune'], 3) }
    ],
    milestones: [{ title: 'Finish the landing gear prototype', state: 'progress' }, { title: 'Publish the radar write-up', state: 'todo' }, { title: 'Car audio install', state: 'done' }],
    maxims: (window.KSAN_DATA && window.KSAN_DATA.maxims) || ['Measure twice, cut once.', 'Aviate, navigate, communicate.']
  });
  var GARAGE = [
    { id: 'daily', category: 'owned', status: 'operational', year: 2004, make: 'Sample', model: 'Sedan', trim: 'Daily driver', needs: [], location: 'Driveway' },
    { id: 'project', category: 'owned', status: 'down', year: 2008, make: 'Sample', model: 'Hatch', trim: 'Weekend project', needs: [{ item: 'Alternator', done: false }], location: 'Shop' },
    { id: 'next', category: 'target', year: 2018, make: 'Sample', model: 'Sport sedan', trim: 'Next car', interior: 'cream interior', priority: 'high', timeline: '2027', progress: 42 },
    { id: 'dream', category: 'dream', year: 2024, make: 'Sample', model: 'Grand tourer', trim: 'Someday', example: true }
  ];
  var CFG = { priority: { title: 'Finish the landing gear prototype', detail: 'Sample priority shown in the demo.', category: 'Project', level: 'high', due: ymd(addDays(10)), link: '#' }, next: ['Order the alternator', 'Print the radar bracket', 'Study for the exam'], status: 'nominal', updated: ymd(new Date()) };
  var tasks = [{ id: 't1', text: 'Order the alternator', done: false }, { id: 't2', text: 'Print the radar bracket', done: false }, { id: 't3', text: 'Back up notes', done: true }];
  var notes = [{ id: 'n1', title: 'welcome', body: 'This is a sandbox. Try: cat ~/notes/welcome.txt, edit it with nano, or pipe things together.', t: Date.now() }];
  var events = [{ date: ymd(addDays(2)), title: 'Lab practical' }, { date: ymd(addDays(6)), title: 'Pick up parts' }, { date: ymd(addDays(13)), title: 'Project demo day' }];
  var counts = [{ title: 'Project demo day', ms: addDays(13).getTime() }, { title: 'New year', ms: target.getTime() }];
  store('ksan.ebank', {
    accounts: [{ name: 'Everyday', type: 'chequing', last4: '1024', balance: 2418.60 }, { name: 'Travel', type: 'credit', last4: '7781', balance: 312.40, limit: 3000 }, { name: 'Car fund', type: 'savings', last4: '5530', balance: 6050 }],
    budget: [], spend: [], income: [{ id: 'pay', label: 'Paycheque', amount: 1180, repeat: 'biweekly', start: ymd(addDays(3)) }, { id: 'side', label: 'Side work', amount: 240, repeat: 'monthly', start: ymd(addDays(11)) }]
  });
  if (!window.KSANEbankSchedule) window.KSANEbankSchedule = function (income, days) {   /* demo-only: weekly / biweekly / monthly */
    var start = addDays(0), end = addDays(days), out = [];
    (income || []).forEach(function (it) {
      var p = String(it.start).split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), g = 0;
      while (d <= end && g++ < 400) {
        if (d >= start) out.push({ date: ymd(d), label: it.label, amount: +it.amount || 0 });
        if (it.repeat === 'monthly') d = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate()); else d = new Date(d.getTime() + (it.repeat === 'weekly' ? 7 : 14) * 864e5);
      }
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  };

  var S = { accent: 'orange', wallpaper: 'dots', weather: '', theme: 'dark' };
  var got = {}, stats = { cmds: 0, apps: {} }, t0 = Date.now(), ws = 1;
  var ACH = [['boot', 'Cleared for takeoff', 'Launch KSAN OS.'], ['terminal', 'Terminal velocity', 'Run ten terminal commands.'], ['decor', 'Interior design', 'Change the wallpaper.'], ['night', 'Night ops', 'Switch to the dark theme.']];
  var ACCENTS = [['orange', '#ff4f00', 'Safety orange'], ['signal', '#2f6fed', 'Signal blue'], ['green', '#1f9d55', 'Go green'], ['amber', '#e0a100', 'Amber'], ['violet', '#7a5cf0', 'Violet']];
  var termWin = { el: (function () { var e = document.createElement('div'); e.dataset.ws = '1'; e.className = 'is-front'; return e; })() };
  var W = { terminal: termWin };

  var api = {
    D: D, S: S, APPS: APPS, W: W, ACH: ACH, ACCENTS: ACCENTS,
    WALLS: [['dots', 'Dot grid'], ['grid', 'Drafting grid'], ['blueprint', 'Blueprint'], ['contour', 'Contours'], ['dusk', 'Dusk'], ['plain', 'Plain']],
    PHON: ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'],
    WMO: { 0: ['Clear', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'cloud'], 3: ['Overcast', 'cloud'], 61: ['Rain', 'rain'], 71: ['Snow', 'snow'] },
    esc: esc, clean: clean, store: store, on: on, emit: emit,
    fmt: function (v) { return esc(v).replace(/~([^~]{1,40})~/g, '<span class="ov">$1</span>'); },
    openApp: function (id) {
      var a = APPS[id];
      toast(a ? (id === 'ebank' ? 'eBank opens here in the full system. It only answers to the terminal.' : a.title + ' opens as a window in the full system.') : 'Opens in the full system.');
      return null;
    },
    closeWin: function () {}, focusWin: function () {}, cascade: function () {},
    projectWindow: function (p) { toast(p.name + ' opens as a window in the full system.'); },
    phasePct: function (p) { return Math.round(100 * p.phases.filter(function (x) { return x[1] === 'done'; }).length / p.phases.length); },
    saveSettings: function () {
      var a = ACCENTS.filter(function (x) { return x[0] === S.accent; })[0];
      if (a) { document.documentElement.style.setProperty('--accent', a[1]); $$('[data-acc]').forEach(function (x) { x.setAttribute('aria-checked', x.dataset.acc === a[1] ? 'true' : 'false'); }); }
    },
    setTheme: function (t) { S.theme = t; toast('Theme switches across the whole system in the full version.'); },
    theme: function () { return S.theme; },
    notify: function (title, body) { toast(String(title || '') + (body ? ' · ' + body : '')); },
    award: function (id) { if (got[id]) return; got[id] = Date.now(); var a = ACH.filter(function (x) { return x[0] === id; })[0]; if (a) toast('★ Achievement unlocked: ' + a[1]); },
    setWs: function (n) { ws = Math.max(1, Math.min(4, +n || 1)); termWin.el.dataset.ws = String(ws); toast('Workspace ' + ws); },
    curWs: function () { return ws; },
    lock: function () { toast('The lock screen appears here in the full system.'); },
    overview: function () { toast('Overview (F3) shows every window in the full system.'); },
    uptime: function () { var s = Math.floor((Date.now() - t0) / 1000); return Math.floor(s / 60) + 'm ' + (s % 60) + 's'; },
    tasks: function () { return tasks; }, setTasks: function (t) { tasks = t; emit('tasks'); },
    notes: function () { return notes; }, setNotes: function (n) { notes = n; emit('notes'); },
    events: function () { return events; }, addEvent: function (e) { events.push(e); emit('events'); },
    counts: function () { return counts; }, addCountdown: function (c) { counts.push(c); },
    notifs: function () { return []; }, got: function () { return got; }, stats: function () { return stats; },
    bumpCmd: function () { stats.cmds++; if (stats.cmds >= 10) api.award('terminal'); },
    wx: function () { return {}; }, fetchWeather: function () {},
    cfg: function () { return CFG; }, garage: function () { return GARAGE; }
  };

  var term = window.KSANTerminal(box, api, { host: 'demo', noFocus: true, motd: false, sandbox: true });
  $$('[data-cmd-count]').forEach(function (el) { el.dataset.n = term.count; el.textContent = term.count; });
  var out = $('[data-out]', box);
  if (out) {
    out.insertAdjacentHTML('beforeend', '<div class="t-res"><span class="c-dim">sandbox · sample data · nothing here is saved</span>\n<span class="c-dim">try a chip below, press</span> F1 <span class="c-dim">for every command, or type</span> help</div>');
  }

  /* chips: type the command into the prompt, then run it */
  var input = $('input', box), busy = false;
  $$('[data-try]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (busy) return; busy = true;
      var cmd = b.dataset.try, k = 0;
      document.getElementById('terminal').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      if (still || !input) { term.run(cmd); busy = false; return; }
      (function type() {
        input.value = cmd.slice(0, k);
        if (k++ < cmd.length) return setTimeout(type, Math.max(8, 300 / cmd.length));
        setTimeout(function () { input.value = ''; term.run(cmd); busy = false; try { input.focus({ preventScroll: true }); } catch (e) {} }, 140);
      })();
    });
  });
})();

/* ---------- 3.1: garage sketches + a replayed classic game ---------- */
(function () {
  var host = document.querySelector('[data-sketches]'), dots = document.querySelector('[data-skdots]');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (host && window.KSANCarSketch) {
    var CARS = [
      { id: 'camry', body: 'sedan', color: '#c8c3b8', label: 'Daily driver · owned' },
      { id: 'civic', body: 'sedan', color: '#9aa3ad', label: 'Project car · owned' },
      { id: '328i', body: 'sedan', color: '#2b3a55', label: 'Weekend sedan · owned' },
      { id: 'c300', body: 'sedan', color: '#d9dadc', category: 'target', label: 'Next car · blueprint until bought' },
      { id: 'm2', body: 'coupe', color: '#2f6fed', label: 'Dream car · not owned' },
      { id: '911', body: 'coupe', color: '#c9ccd1', label: 'Dream car · not owned' },
    ];
    host.innerHTML = CARS.map(function (c, i) { return '<figure class="sk" style="--paint:' + c.color + '">' + window.KSANCarSketch(c, { blueprint: c.category === 'target' }) + '<figcaption>' + c.label + '</figcaption></figure>'; }).join('');
    dots.innerHTML = CARS.map(function (c, i) { return '<button type="button" aria-label="Show ' + c.label + '"></button>'; }).join('');
    var figs = host.querySelectorAll('.sk'), bs = dots.querySelectorAll('button'), cur = -1, timer;
    function show(i) { if (cur >= 0) { figs[cur].classList.remove('on'); figs[cur].classList.add('out'); var p = figs[cur]; setTimeout(function () { p.classList.remove('out'); }, 900); } cur = i; figs[i].classList.add('on'); bs.forEach(function (b, j) { b.setAttribute('aria-current', j === i); }); }
    bs.forEach(function (b, i) { b.addEventListener('click', function () { clearInterval(timer); show(i); }); });
    show(0); if (!still) timer = setInterval(function () { show((cur + 1) % CARS.length); }, 3600);
  }
  var mb = document.querySelector('[data-miniboard]'), E = window.KSANChessEngine;
  if (mb && E) {
    /* the 1858 "Opera Game": a famous, public-domain miniature */
    var GAME = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
    var G = ['', '♟', '♞', '♝', '♜', '♛', '♚'], st, k = 0, last = null;
    function draw() {
      var h = '';
      for (var r = 7; r >= 0; r--) for (var f = 0; f < 8; f++) { var s = r * 16 + f, p = st.b[s]; h += '<i class="' + ((r + f) % 2 ? 'l' : 'd') + (last && (s === last[0] || s === last[1]) ? ' hl' : '') + '">' + (p ? '<span class="' + (p & 8 ? 'b' : 'w') + '">' + G[p & 7] + '︎</span>' : '') + '</i>'; }
      mb.innerHTML = h;
    }
    function reset() { st = E.fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); k = 0; last = null; draw(); try { document.dispatchEvent(new CustomEvent('ksan-demo-move', { detail: { ply: -1, st: st, E: E } })); } catch (e) {} }
    reset();
    if (!still) setInterval(function () {
      if (!mb.getBoundingClientRect().width) return;
      if (k >= GAME.length) { if (k++ > GAME.length + 3) reset(); return; }
      var m = E.legal(st).filter(function (x) { return E.uci(x) === GAME[k]; })[0]; if (!m) { reset(); return; }
      E.make(st, m); last = [m.from, m.to]; k++; draw(); try { document.dispatchEvent(new CustomEvent('ksan-demo-move', { detail: { ply: k - 1, st: st, E: E, mate: E.legal(st).length === 0 } })); } catch (e) {}
    }, 1100);
  }
})();


/* ---------- 3.4 showcase: app list, KLinux mock, chess coach, fairness demo ---------- */
(function () {
  'use strict';
  var $ = function (q) { return document.querySelector(q); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* hero car: drawn by the same sketcher the garage uses */
  var mc = $('[data-mcar]'); if (mc && window.KSANCarSketch) mc.innerHTML = window.KSANCarSketch({ id: 'camry', body: 'sedan' }, {});

  /* every app in KSAN OS, by category */
  var APPS = [['Dashboard', 'Productivity'], ['Planner', 'Productivity'], ['Tasks & Reminders', 'Productivity'], ['Projects', 'Productivity'], ['Journal', 'Productivity'], ['Quick Notes', 'Productivity'], ['Habit Tracker', 'Productivity'], ['Goals & Achievements', 'Productivity'], ['Focus', 'Productivity'], ['Finance', 'Productivity'], ['Contacts', 'Productivity'], ['Assistant', 'Productivity'],
    ['Academics', 'School'], ['Aviation Study Centre', 'Specialised'], ['Knowledge Library', 'Specialised'], ['Bench', 'Specialised'], ['Radar', 'Specialised'], ['Garage', 'Specialised'], ['Analytics', 'Specialised'],
    ['Chess', 'Games'], ['Arcade', 'Games'], ['1337(c) Gambling Lounge', 'Games'],
    ['KSAN TV', 'Media'], ['Photos', 'Media'], ['Media Gallery', 'Media'], ['Music', 'Media'], ['Sketch', 'Media'],
    ['Terminal', 'System'], ['Files', 'System'], ['KLinux', 'System'], ['Settings', 'System'], ['System Monitor', 'System'], ['Activity Centre', 'System'],
    ['Text Editor', 'Utilities'], ['Document Viewer', 'Utilities'], ['Archive Manager', 'Utilities'], ['Calculator', 'Utilities'], ['Clock', 'Utilities'],
    ['Resume', 'About'], ['Readme', 'About'], ['About', 'About']];
  var al = $('[data-applist]'); if (al) al.innerHTML = APPS.map(function (a) { return '<li>' + esc(a[0]) + '<small>' + esc(a[1]) + '</small></li>'; }).join('');

  /* KLinux mock: clock and a typed terminal */
  var gc = $('[data-gclock]'), gt = $('[data-gterm]');
  function gclock() { if (gc) { var d = new Date(); gc.textContent = d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) + '  ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } }
  gclock(); setInterval(gclock, 15000);
  if (gt) {
    var G = [['ls ~/lab', '<em>capture.pcap</em>  <em>notes.md</em>  <em>targets.txt</em>\n'], ['lab up', 'tun0 <b>up</b> · 10.13.37.0/24 (simulated)\n'], ['nmap 10.13.37.5', 'PORT   STATE  SERVICE\n22/tcp <b>open</b>   ssh\n80/tcp <b>open</b>   http\n'], ['ctf', 'flags  <u>3 / 12</u> · next: <em>web-02</em>\n']];
    var html = '', i = 0;
    var P = '<b>operator@klinux</b>:<em>~</em>$ ';
    (function step() {
      if (i >= G.length) { if (still) return; return setTimeout(function () { html = ''; i = 0; step(); }, 3500); }
      var c = G[i++], k = 0;
      if (still) { html += P + c[0] + '\n' + c[1]; gt.innerHTML = html; return step(); }
      (function type() { gt.innerHTML = html + P + c[0].slice(0, k) + '▍'; if (k++ < c[0].length) return setTimeout(type, 70 + Math.random() * 60); html += P + c[0] + '\n' + c[1]; gt.innerHTML = html; setTimeout(step, 900); })();
    })();
  }

  /* chess: live built-in evaluation and coach notes for the replayed 1858 game */
  var NOTES = {
    '-1': ['Replaying Paul Morphy\'s 1858 "Opera Game". Watch how fast development wins.', 'good'],
    3: ['Philidor Defence. Solid, but passive for Black.', 'good'],
    5: ['This pin gives up the bishop pair soon. An inaccuracy.', 'inaccuracy'],
    10: ['Bishop to c4 aims straight at f7. Development with a threat.', 'best'],
    12: ['Queen b3 attacks f7 and b7 at once: a double attack.', 'best'],
    17: ['b5? Black loses time while still undeveloped. A mistake.', 'mistake'],
    18: ['Knight takes b5! A piece sacrifice to rip open lines to the king.', 'brilliant'],
    22: ['Castling queenside brings the rook to the d-file at once.', 'best'],
    24: ['Rook takes d7! Removing the defender.', 'best'],
    30: ['Queen b8+!! The queen is given up to deflect the knight.', 'brilliant'],
    32: ['Rook d8 is checkmate. Every white piece joined the attack.', 'best'] };
  var fill = $('[data-evalfill]'), etxt = $('[data-evaltxt]'), coach = $('[data-coach]'), tag = $('[data-coachtag]');
  document.addEventListener('ksan-demo-move', function (e) {
    var d = e.detail, E = d.E, st = d.st, cp = 0;
    try { var v = E.evaluate(st); cp = st.turn ? -v : v; } catch (x) {}
    if (d.mate) cp = 9999;
    var pct = 50 + 50 * (2 / (1 + Math.exp(-cp / 400)) - 1);
    if (fill) fill.style.height = Math.max(3, Math.min(97, pct)).toFixed(1) + '%';
    if (etxt) etxt.textContent = d.mate ? '#' : (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1);
    var n = NOTES[String(d.ply)];
    if (n && coach) { coach.textContent = n[0]; tag.textContent = n[1]; tag.className = 'x-tag ' + n[1]; }
  });

  /* RTP bars */
  document.querySelectorAll('.x-rtp b').forEach(function (b) { var v = b.style.getPropertyValue('--v'); if (v) b.parentNode.style.setProperty('--w', v); });
  var rt = $('.x-returns');
  if (rt && 'IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { rt.classList.add('in'); o.disconnect(); } }, { threshold: .3 }).observe(rt);

  /* fairness demo: the same commit / reveal / verify the casino uses */
  var box = $('[data-fairdemo]'); if (!box) return;
  var sub = window.crypto && crypto.subtle, enc = new TextEncoder();
  var RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  var seed = '', hash = '', nonce = 0, rolled = [];
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function rand() { var a = new Uint8Array(32); crypto.getRandomValues(a); return hex(a.buffer); }
  function sha(t) { return sub.digest('SHA-256', enc.encode(t)).then(hex); }
  function hmac(key, msg) { return sub.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']).then(function (k) { return sub.sign('HMAC', k, enc.encode(msg)); }); }
  /* unbiased 0..36 from the HMAC bytes by rejection sampling */
  function pocket(buf) { var u = new Uint8Array(buf); for (var i = 0; i + 4 <= u.length; i += 4) { var x = ((u[i] << 24) >>> 0) + (u[i + 1] << 16) + (u[i + 2] << 8) + u[i + 3]; var lim = Math.floor(4294967296 / 37) * 37; if (x < lim) return x % 37; } return null; }
  function roll(s, n) { return hmac(s, 'demo:' + n + ':0').then(function (b) { var p = pocket(b); return p == null ? hmac(s, 'demo:' + n + ':1').then(pocket) : p; }); }
  var q = function (k) { return box.querySelector(k); };
  function paint(n) { var el = q('[data-fr]'); el.classList.remove('spin', 'r', 'k', 'g'); el.textContent = n; el.classList.add(n === 0 ? 'g' : RED.indexOf(n) > -1 ? 'r' : 'k'); }
  function fresh() {
    if (!sub) { q('[data-fh]').textContent = 'Web Crypto needs a secure (https) page.'; q('[data-fspin]').disabled = true; return; }
    seed = rand(); nonce = 0; rolled = [];
    sha(seed).then(function (h) { hash = h; q('[data-fh]').textContent = h; });
    q('[data-fr]').textContent = '?'; q('[data-fr]').className = 'x-pocket'; q('[data-fsrow]').hidden = true; q('[data-fvrow]').hidden = true; q('[data-freveal]').disabled = true;
  }
  q('[data-fspin]').addEventListener('click', function () {
    if (!seed) return; var el = q('[data-fr]'); el.classList.add('spin'); nonce++;
    var n0 = nonce; roll(seed, n0).then(function (n) { rolled.push(n); setTimeout(function () { paint(n); q('[data-freveal]').disabled = false; }, still ? 0 : 600); });
  });
  q('[data-freveal]').addEventListener('click', function () {
    q('[data-fs]').textContent = seed; q('[data-fsrow]').hidden = false;
    var shown = seed, hashShown = hash, results = rolled.slice();
    sha(shown).then(function (h) {
      return Promise.all(results.map(function (_, i) { return roll(shown, i + 1); })).then(function (again) {
        var ok = h === hashShown && again.join() === results.join();
        var v = q('[data-fv]'); v.className = ok ? 'x-ok' : 'x-bad';
        v.textContent = ok ? '✓ hash matches · ' + results.length + ' spin' + (results.length > 1 ? 's' : '') + ' recomputed: ' + again.join(', ') : '✗ mismatch';
        q('[data-fvrow]').hidden = false; q('[data-freveal]').disabled = true;
        seed = ''; setTimeout(fresh, 4000);
      });
    });
  });
  q('[data-fnew]').addEventListener('click', fresh);
  fresh();
})();
