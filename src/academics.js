/* =====================================================================
   KSAN Academics — one hub for school: Year → Term → Course grades,
   SAIT letter grades and GPA, deadlines, study tools and the counter lab.
   window.KSANAcademics(host, ctx) mounts it. The same module runs on
   academics.html and as the "Academics" app inside KSAN OS; both read
   and write the same browser storage key (ksan.academics).
   ===================================================================== */
(function () {
  'use strict';
  var KEY = 'ksan.academics';

  /* SAIT grading scale (percent floor → letter, grade points) */
  var SCALE = [[90, 'A+', 4.0], [85, 'A', 4.0], [80, 'A-', 3.7], [77, 'B+', 3.3], [73, 'B', 3.0], [70, 'B-', 2.7], [67, 'C+', 2.3], [63, 'C', 2.0], [60, 'C-', 1.7], [55, 'D+', 1.3], [50, 'D', 1.0], [0, 'F', 0]];
  function grade(p) { if (p == null || !isFinite(p)) return null; for (var i = 0; i < SCALE.length; i++) if (p >= SCALE[i][0]) return { L: SCALE[i][1], gp: SCALE[i][2] }; return { L: 'F', gp: 0 }; }

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function f1(x) { return x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1); }
  function f2(x) { return x == null || !isFinite(x) ? '—' : (Math.round(x * 100) / 100).toFixed(2); }

  /* a score can be typed as 84, 84%, or 42/50 */
  function parseScore(v) {
    v = String(v == null ? '' : v).trim(); if (!v) return null;
    var m = v.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/); if (m) { var d = +m[2]; return d > 0 ? Math.min(150, 100 * +m[1] / d) : null; }
    var n = parseFloat(v.replace('%', '')); return isFinite(n) ? Math.max(0, Math.min(150, n)) : null;
  }

  /* ---------- official SAIT Avionics Technology courses (title, credits) ---------- */
  var OFFICIAL = {
    'AERO 220': ['Aerodynamics', 1.5], 'ELCM 355': ['Avionics Systems Introduction Theory', 1.5], 'ELCM 356': ['Avionics Systems Introduction Lab', 1.5],
    'ELEC 214': ['Electricity for Aircraft Theory', 1.5], 'ELTR 216': ['Applied Sciences for Aviation Electronics', 1.5], 'ELTR 235': ['Electronics I Theory', 3],
    'ELTR 236': ['Electronics I Lab', 3], 'STDP 215': ['Standard Practices I Theory', 1.5], 'STDP 224': ['Standard Practices I Lab', 1.5],
    'AREG 250': ['Introduction to Canadian Aviation Regulatory Requirements', 1.5], 'DATA 310': ['Aircraft Instruments', 1.5], 'DFTG 250': ['Aircraft Electrical Drawing I', 1.5],
    'DIGI 235': ['Digital I Theory', 3], 'DIGI 236': ['Digital I Lab', 1.5], 'ELCM 250': ['Electronic Communications Theory', 1.5], 'ELTR 259': ['Electronics II Theory', 3],
    'ELTR 260': ['Electronics II Lab', 1.5], 'STDP 283': ['Standard Practices II Lab', 1.5],
    'ASYS 307': ['Electrical System Interfacing and Installation Theory', 3], 'ASYS 310': ['Aircraft Navigation Systems', 1.5], 'ASYS 351': ['Electrical Interface II Laboratory', 1.5],
    'COMM 249': ['Technical Communications', 1.5], 'DFTG 305': ['Aircraft Electrical Drawing II', 1.5], 'ELCM 348': ['Communications Systems II Laboratory', 3], 'ELCM 349': ['Communications Systems II Theory', 3],
    'ASYS 220': ['Aircraft Systems Theory', 1.5], 'ASYS 225': ['Aircraft Systems Laboratory', 1.5], 'AVTR 353': ['Introduction to Technical Records', 1.5], 'CMPH 365': ['Aircraft Computers', 1.5],
    'CNTR 360': ['AutoPilot and Control Systems', 1.5], 'EFAB 340': ['Avionics Systems Installation', 1.5], 'ELCM 390': ['Avionics Systems Laboratory', 3], 'ENGN 240': ['Aircraft Engines Theory', 1.5], 'HFAC 245': ['Human Factors', 1.5]
  };
  var PROGRAM_CREDITS = 63, PROGRAM_COURSES = 34;
  /* finals as recorded (Dec 17, 2026 export) */
  var FINALS = { 'ELCM 355': '81', 'ELCM 356': '92', 'ELTR 235': '80', 'ELTR 236': '94', 'ELEC 214': '84', 'AERO 220': '90', 'STDP 215': '87', 'ELTR 216': '94', 'STDP 224': '89',
    'AREG 250': '84', 'ELTR 260': '95.22', 'DFTG 250': '94', 'DIGI 235': '80', 'DIGI 236': '96', 'DATA 310': '84', 'STDP 283': '95', 'ELTR 259': '87', 'ELCM 250': '86' };
  var PLAN = [
    ['y1', 'Year 1', [['t1', 'Term 1 · Spring/Summer 2026', ['ELCM 355', 'ELCM 356', 'ELTR 235', 'ELTR 236', 'ELEC 214', 'AERO 220', 'STDP 215', 'ELTR 216', 'STDP 224']],
                      ['t2', 'Term 2 · Fall 2026', ['AREG 250', 'ELTR 260', 'DFTG 250', 'DIGI 235', 'DIGI 236', 'DATA 310', 'STDP 283', 'ELTR 259', 'ELCM 250']]]],
    ['y2', 'Year 2', [['t3', 'Term 3 · Semester 3', ['ASYS 307', 'ASYS 310', 'ASYS 351', 'COMM 249', 'DFTG 305', 'ELCM 348', 'ELCM 349']],
                      ['t4', 'Term 4 · Semester 4', ['ASYS 220', 'ASYS 225', 'AVTR 353', 'CMPH 365', 'CNTR 360', 'EFAB 340', 'ELCM 390', 'ENGN 240', 'HFAC 245']]]]
  ];
  function C(code, name) { var o = OFFICIAL[code]; return { id: uid(), code: code, name: name || (o ? o[0] : ''), credits: o ? o[1] : 3, comps: [], final: FINALS[code] || '', notes: '' }; }
  function seed() {
    return { v: 3, program: 'Avionics Technology', school: 'SAIT', open: { t3: false, t4: false }, deadlines: [],
      years: PLAN.map(function (y) { return { id: y[0], name: y[1], terms: y[2].map(function (t) { return { id: t[0], name: t[1], courses: t[2].map(function (c) { return C(c); }) }; }) }; }) };
  }
  /* bring an older save up to date: official titles + credits, recorded finals, missing courses and terms. Grades you typed are kept. */
  function migrate(d) {
    if (d.v >= 2) return d;
    var have = {}; d.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { have[c.code] = c; }); }); });
    Object.keys(have).forEach(function (k) { var c = have[k], o = OFFICIAL[k]; if (o) { c.name = o[0]; c.credits = o[1]; } if (!String(c.final || '').trim() && !c.comps.length && FINALS[k]) c.final = FINALS[k]; });
    PLAN.forEach(function (py) {
      var y = d.years.filter(function (x) { return x.id === py[0]; })[0]; if (!y) { y = { id: py[0], name: py[1], terms: [] }; d.years.push(y); }
      py[2].forEach(function (pt) {
        var t = y.terms.filter(function (x) { return x.id === pt[0]; })[0]; if (!t) { t = { id: pt[0], name: pt[1], courses: [] }; y.terms.push(t); d.open[pt[0]] = pt[0] === 't3' || pt[0] === 't4' ? false : d.open[pt[0]]; }
        pt[2].forEach(function (code) { if (!have[code]) { var c = C(code); t.courses.push(c); have[code] = c; } });
      });
    });
    d.v = 2; return d;
  }
  function migrate3(d) { if (d.v >= 3) return d; allCourses(d).forEach(function (c) { if (c.code === 'ELCM 250' && !String(c.final || '').trim() && !c.comps.length) c.final = '86'; }); d.v = 3; return d; }
  function load(store) { var d = store(KEY); if (!d || !d.years) { d = seed(); store(KEY, d); } d.deadlines = d.deadlines || []; d.open = d.open || {}; if (!(d.v >= 2)) d = migrate(d); if (!(d.v >= 3)) { d = migrate3(d); store(KEY, d); } return d; }

  /* ---------- maths ---------- */
  function courseCalc(c) {
    var scored = c.comps.filter(function (x) { return parseScore(x.score) != null && +x.weight > 0; });
    var wAll = c.comps.reduce(function (a, x) { return a + (+x.weight > 0 ? +x.weight : 0); }, 0);
    var wDone = scored.reduce(function (a, x) { return a + +x.weight; }, 0);
    var earned = scored.reduce(function (a, x) { return a + +x.weight * parseScore(x.score) / 100; }, 0);
    var over = parseScore(c.final), pct = over != null ? over : wDone > 0 ? 100 * earned / wDone : null;
    return { pct: pct, final: over != null || (wAll >= 99.99 && wDone >= wAll - 1e-9), over: over != null, wAll: wAll, wDone: wDone, earned: earned, g: grade(pct) };
  }
  function needed(c, target) {   /* average needed on the remaining weight to finish at `target` % */
    var k = courseCalc(c), total = k.wAll > 0 ? Math.max(100, k.wAll) : 100, rem = total - k.wDone;
    if (k.over || rem <= 0) return null;
    return (target * total / 100 - k.earned) / rem * 100;
  }
  function gpaOf(courses) {
    var cr = 0, pts = 0, pc = 0, pw = 0, n = 0;
    courses.forEach(function (c) { var k = courseCalc(c), w = +c.credits > 0 ? +c.credits : 0; if (k.pct == null || !w) return; n++; cr += w; pts += w * k.g.gp; pw += w * k.pct; pc += w; });
    return { gpa: cr ? pts / cr : null, avg: pc ? pw / pc : null, credits: cr, n: n };
  }
  function allCourses(D) { var o = []; D.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { o.push(c); }); }); }); return o; }

  /* ---------- the counter lab is a separate file, loaded when first shown ---------- */
  function loadScript(src) {
    if (document.querySelector('script[data-src="' + src + '"]')) return new Promise(function (r) { setTimeout(r, 250); });
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); });
  }

  var IC = {
    counter: '<path d="M4 6h16v12H4z"/><path d="M8 9v6M12 9h3v3h-3v3h3"/>',
    study: '<rect x="3" y="5" width="13" height="10" rx="2"/><path d="M8 19h12V9"/>',
    library: '<path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.5-.8 3 15.6-3.5.8z"/>',
    aviation: '<path d="M2 15l20-6-2-2-7 2-5-5H6l3 6-4 1-2-2H2l1 4-1 4h1l2-2 4 1-3 6h2l5-5 7 2 2-2z"/>',
    bench: '<path d="M4 12h3l2-5 4 10 2-5h5"/>',
    calculator: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h1M12 12h1M16 12h0M8 16h1M12 16h1M16 16v0"/>',
    focus: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    tasks: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    resume: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="9" r="2.5"/><path d="M8.5 16c.8-2 2-3 3.5-3s2.7 1 3.5 3"/>'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || IC.tasks) + '</svg>'; }
  var TOOLS = [
    ['counter', 'Counter lab', 'Range counter and MOD-N up/down, built on 74112, 74LS20 and 7447 logic. Runs right here.', 'here'],
    ['study', 'Flashcards', 'Aviation study decks and quizzes', 'OS'],
    ['library', 'Library', 'Notes, references and manuals', 'OS'],
    ['aviation', 'Aviation Centre', 'METAR decoding, E6B, conversions', 'OS'],
    ['bench', 'Electronics Lab', 'Ohm\'s law, resistor codes, RC filters', 'OS'],
    ['calculator', 'Calculator', 'Scientific calculator', 'OS'],
    ['focus', 'Focus timer', 'Pomodoro study sessions', 'OS'],
    ['tasks', 'Tasks', 'Everything else on your plate', 'OS']
  ];

  /* resume: only facts the owner has stated; every line is editable on the Resume tab */
  var RKEY = 'ksan.resume.v2';
  function resumeSeed() {
    return {
      title: 'Avionics Technology student · aviation safety & training',
      tagline: '8+ years across aviation, government and private-sector operations: flight attendant and line training assistant, federal client services, loss prevention, and now regulated-retail shift leadership. Studying toward an AME-E licence.',
      sections: [
        { name: 'Experience', items: [
          { when: 'Sep 2025 – present', what: 'Shift Leader', where: 'High Tide Inc. · licensed, provincially regulated retail', points: ['Lead the shift team: opening and closing, task assignment, coaching new staff', 'Run every sale to regulator rules: ID and age checks, purchase limits, controlled-product handling', 'Cash and inventory reconciliation with an audit-ready paper trail'] },
          { when: 'Oct 2022 – Jun 2024', what: 'Client Services Officer (Taxpayer Services)', where: 'Canada Revenue Agency · Western Canada', points: ['Resolved 90–120+ inquiries a day at 95%+ accuracy', 'Coached live agents: satisfaction up 15%, escalations down 22%', 'Commissioner\'s Award, Top Training Facilitator (2023)'] },
          { when: 'Jun 2022 – Feb 2024', what: 'Senior Flight Attendant · Line Support Training Assistant', where: 'Lynx Air · Calgary', points: ['Led 300+ domestic and international flights with full safety compliance', 'Built onboarding and safety training that cut in-flight incidents by 25%', 'Ran emergency-response simulations and kept manuals current'] },
          { when: 'Dec 2019 – Jul 2021', what: 'Private Security Officer (Loss Prevention)', where: 'Vaughan Investigations · Calgary', points: ['Covert surveillance and 20+ controlled apprehensions; documentation supported a 95% conviction rate', 'Helped cut incidents 30% through better surveillance and protocols'] },
          { when: 'Nov 2018 – Mar 2020', what: 'Flight Attendant', where: 'WestJet (mainline) · Calgary', points: ['1,300+ hours on the Boeing 737, 767 and 787 at 95% guest satisfaction', 'Owner\'s Moment Award, Exceptional Service (2019)'] }] },
        { name: 'Projects', items: [
          { when: 'Dec 2026', what: 'M.A.J.I.N CB · 1st place', where: 'Landing-gear position, actuation and warning system on a 3D-printed F-22 model', points: ['Three ESP32 boards: gear hub, 2.8" touch display, camera; ESP-NOW link with CRC', 'Gear logic verified with 43 simulated checks and a 4,000-event randomised run', 'Designed and printed the airframe and controller enclosures'] },
          { when: '2026', what: 'ESP32 sweeping radar + Wi-Fi dashboard', where: 'Servo-swept ranging sensor streaming to a live browser dashboard', points: [] }] },
        { name: 'Education', items: [
          { when: '2026 – present', what: 'Avionics Technology diploma', where: 'SAIT · Calgary · Transport Canada-accredited', points: ['Electronics, digital logic, aircraft instruments, standard practices, Canadian aviation regulations'] },
          { when: 'Earlier', what: 'B.Sc. Biomedicine · coursework completed', where: 'University of Calgary · GPA 3.92, honours · no degree conferred', points: [] },
          { when: 'Earlier', what: 'B.Ed. Secondary Education · coursework completed', where: 'Ateneo de Davao University · GPA 3.87, honours', points: [] }] },
        { name: 'Goals', items: [{ when: 'Next', what: 'AME-E licence, then FAA A&P', where: 'Plus cybersecurity: CompTIA Security+, CySA+, DO-326A', points: [] }] }
      ],
      side: [
        { name: 'Skills', items: ['Safety & regulatory compliance', 'Training & onboarding design', 'Team leadership', 'ESP32 firmware (Arduino C++)', 'Digital logic & Boolean algebra', 'Wiring diagrams & harnesses', '3D CAD & printing', 'Technical documentation'] },
        { name: 'Certificates', items: ['WHMIS', 'OHSA', 'CPR & AED', 'Government Reliability Clearance', 'RAIC eligible'] },
        { name: 'Languages', items: ['English', 'Filipino (Tagalog, Bisaya, Maguindanaon)', 'Arabic'] },
        { name: 'Awards', items: ['Commissioner\'s Award · CRA 2023', 'Owner\'s Moment Award · WestJet 2019'] }
      ]
    };
  }
  function resumeData(store) { var r = store(RKEY); if (!r || !r.sections) { r = resumeSeed(); } return r; }

  window.KSANAcademics = function (host, ctx) {
    ctx = ctx || {};
    var store = ctx.store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var D = load(store), view = ({ overview: 'map', deadlines: 'map' })[ctx.view] || ctx.view || 'map', sel = null, toolOpen = null;
    function save() { store(KEY, D); try { window.dispatchEvent(new CustomEvent('ksan:academics')); } catch (e) {} if (ctx.changed) ctx.changed(D); }
    function openTool(id) { if (id === 'counter') { toolOpen = 'counter'; return go('tools'); } if (ctx.openApp) return ctx.openApp(id); location.href = 'os.html#app=' + id; }
    function find(id) { var r = null; D.years.forEach(function (y) { y.terms.forEach(function (t) { t.courses.forEach(function (c) { if (c.id === id) r = { y: y, t: t, c: c }; }); }); }); return r; }

    host.classList.add('ac');
    host.innerHTML = '<div class="ac-top"><div class="ac-tabs" role="tablist" aria-label="Academics">' +
      [['map', 'Flight plan'], ['planner', 'Planner'], ['grades', 'Grades'], ['tools', 'Study tools'], ['resume', 'Resume']].map(function (t) { return '<button type="button" role="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div><span class="ac-prog">' + esc(D.school + ' · ' + D.program) + '</span></div><div class="ac-body" data-acb></div>';
    var body = host.querySelector('[data-acb]');
    host.querySelectorAll('[data-v]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.v); }); });

    function go(v, arg) { if (v === 'deadlines' || v === 'overview') v = 'map'; if (v === 'counter') { v = 'tools'; toolOpen = 'counter'; } view = v; if (arg) sel = arg; host.querySelectorAll('[data-v]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.v === v); }); draw(); }

    function draw() {
      if (view === 'map') return drawMap();
      if (view === 'planner') return drawPlanner();
      if (view === 'grades') return drawGrades();
      if (view === 'tools') return drawTools();
      if (view === 'resume') return drawResume();
    }

    /* ---------------------------------------------------------------- overview */
    function stat(label, val, sub) { return '<div class="ac-stat"><small>' + label + '</small><b>' + val + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>'; }
    function gpaRing(g) {
      var p = g == null ? 0 : g / 4, r = 46, c = 2 * Math.PI * r;
      return '<svg class="ac-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="' + r + '" class="tr"/><circle cx="60" cy="60" r="' + r + '" class="fg" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>';
    }
    function letterCol(L) { var c = L ? L.charAt(0) : ''; return c === 'A' ? 'a' : c === 'B' ? 'b' : c === 'C' ? 'c' : c ? 'd' : ''; }
    function termOf(t) { var G = gpaOf(t.courses), cr = t.courses.reduce(function (a, c) { return a + (+c.credits || 0); }, 0); return { G: G, cr: cr }; }
    function band(k) { if (k.pct == null) return 'up'; var L = k.g.L; return L === 'A+' ? 'ap' : L.charAt(0) === 'A' ? 'a' : L.charAt(0) === 'B' ? 'b' : L.charAt(0) === 'C' ? 'c' : 'd'; }
    /* ---------------------------------------------------------------- flight plan */
    function drawMap() {
      var all = allCourses(D), G = gpaOf(all), graded = all.filter(function (c) { return courseCalc(c).pct != null; });
      var crDone = graded.reduce(function (a, c) { return a + (+c.credits || 0); }, 0), crPlan = all.reduce(function (a, c) { return a + (+c.credits || 0); }, 0) || PROGRAM_CREDITS;
      var best = graded.map(function (c) { return { c: c, k: courseCalc(c) }; }).sort(function (a, b) { return b.k.pct - a.k.pct; })[0];
      var terms = []; D.years.forEach(function (y) { y.terms.forEach(function (t) { terms.push(t); }); });
      var marks = [], run = 0; terms.forEach(function (t) { run += termOf(t).cr; marks.push([run, t.name.split(' · ')[0]]); });
      var pos = Math.min(100, crDone / crPlan * 100);
      body.innerHTML =
        '<section class="fp-hero">' +
          '<div class="fp-gpa"><small>Cumulative GPA</small><b>' + f2(G.gpa) + '</b><span>of 4.00 · SAIT scale</span></div>' +
          '<div class="fp-facts"><div><small>Average</small><b>' + f1(G.avg) + '<i>%</i></b></div><div><small>Credits</small><b>' + f1(crDone) + '<i>/ ' + crPlan + '</i></b></div><div><small>Courses graded</small><b>' + graded.length + '<i>/ ' + all.length + '</i></b></div>' + (best ? '<div><small>Best course</small><b class="sm">' + esc(best.c.code) + ' <i>' + f1(best.k.pct) + '%</i></b></div>' : '') + '</div>' +
          '<div class="fp-runway" aria-label="Program progress: ' + f1(crDone) + ' of ' + crPlan + ' credits"><div class="fp-strip"><i style="width:' + pos.toFixed(1) + '%"></i></div>' +
            marks.map(function (m) { return '<span class="fp-mk" style="left:' + (m[0] / crPlan * 100).toFixed(1) + '%"><em>' + esc(m[1]) + '</em></span>'; }).join('') +
            '<span class="fp-plane" style="left:' + pos.toFixed(1) + '%" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5z" fill="currentColor"/></svg></span>' +
            '<span class="fp-end fp-start">Start</span><span class="fp-end">Diploma</span></div>' +
        '</section>' +
        '<section class="fp-lanes">' + terms.map(function (t) {
          var tt = termOf(t), done = t.courses.every(function (c) { return courseCalc(c).pct != null; }), any = t.courses.some(function (c) { return courseCalc(c).pct != null; });
          return '<div class="fp-lane' + (done ? ' done' : any ? ' now' : ' next') + '"><header><b>' + esc(t.name.split(' · ')[0]) + '</b><span>' + esc(t.name.split(' · ')[1] || '') + '</span><em>' + (tt.G.gpa != null ? f2(tt.G.gpa) + ' GPA' : 'upcoming') + ' · ' + f1(tt.cr) + ' cr</em></header><div class="fp-tiles">' +
            t.courses.map(function (c) { var k = courseCalc(c); return '<button type="button" class="fp-t ' + band(k) + '" data-open="' + c.id + '" title="' + esc(c.code + ' · ' + c.name) + '"><b>' + esc(c.code) + '</b><span>' + esc(c.name) + '</span><em>' + (k.pct != null ? f1(k.pct) + '% · ' + k.g.L : (+c.credits || 0) + ' cr') + '</em></button>'; }).join('') +
          '</div></div>';
        }).join('') + '</section>' +
        '<p class="fp-legend"><span class="ap">A+</span><span class="a">A</span><span class="b">B</span><span class="c">C</span><span class="up">upcoming</span> Click a course to edit its grade.</p>';
      body.querySelectorAll('[data-open]').forEach(function (b) { b.addEventListener('click', function () { go('grades', b.dataset.open); }); });
    }
    /* ---------------------------------------------------------------- planner */
    var plan = { target: 3.9, guess: {} };
    function gpFor(p) { var g = grade(p); return g ? g.gp : 0; }
    function drawPlanner() {
      var all = allCourses(D), G = gpaOf(all), open = all.filter(function (c) { return courseCalc(c).pct == null && +c.credits > 0; });
      var crOpen = open.reduce(function (a, c) { return a + +c.credits; }, 0);
      function project() {
        var cr = G.credits, pts = (G.gpa || 0) * G.credits;
        open.forEach(function (c) { var v = parseFloat(plan.guess[c.code]); if (isFinite(v)) { cr += +c.credits; pts += +c.credits * gpFor(v); } });
        return cr ? pts / cr : null;
      }
      var need = crOpen ? (plan.target * (G.credits + crOpen) - (G.gpa || 0) * G.credits) / crOpen : null;
      var needTxt = need == null ? 'Every course is graded.' : need > 4 ? 'Out of reach: it would need more than a 4.0 on everything left.' : need <= 0 ? 'Already locked in, whatever happens next.' : 'Average <b>' + f2(need) + '</b> grade points on the ' + f1(crOpen) + ' credits left. That\'s roughly ' + (SCALE.filter(function (r) { return r[2] >= need; }).pop() || SCALE[0])[1] + ' or better (' + (SCALE.filter(function (r) { return r[2] >= need; }).pop() || SCALE[0])[0] + '%+) in each.';
      body.innerHTML =
        '<section class="pl-target"><div><small>Target cumulative GPA</small><b data-tv>' + f2(plan.target) + '</b></div><input type="range" min="3" max="4" step="0.01" value="' + plan.target + '" data-tr aria-label="Target GPA"><p>' + needTxt + '</p></section>' +
        '<section class="pl-what"><header><h3>What if</h3><p>Type the mark you expect in upcoming courses and watch the projection.</p><div class="pl-proj"><small>Projected GPA</small><b data-pj>' + f2(project()) + '</b></div></header>' +
        '<div class="pl-list">' + open.map(function (c) { return '<label><span><b>' + esc(c.code) + '</b><small>' + esc(c.name) + ' · ' + c.credits + ' cr</small></span><input type="number" min="0" max="100" step="1" placeholder="%" value="' + esc(plan.guess[c.code] || '') + '" data-g="' + esc(c.code) + '"><em data-gl="' + esc(c.code) + '">' + (plan.guess[c.code] ? grade(+plan.guess[c.code]).L : '') + '</em></label>'; }).join('') + '</div></section>';
      body.querySelector('[data-tr]').addEventListener('input', function (e) { plan.target = +e.target.value; drawPlanner(); body.querySelector('[data-tr]').focus(); });
      body.querySelectorAll('[data-g]').forEach(function (i) { i.addEventListener('input', function () { var v = i.value.trim(); if (v === '') delete plan.guess[i.dataset.g]; else plan.guess[i.dataset.g] = Math.max(0, Math.min(100, +v)); var g = plan.guess[i.dataset.g] != null ? grade(plan.guess[i.dataset.g]) : null; body.querySelector('[data-gl="' + i.dataset.g + '"]').textContent = g ? g.L : ''; body.querySelector('[data-pj]').textContent = f2(project()); }); });
    }
    function drawGrades() {
      var h = '<div class="ac-gbar"><span class="ac-dim">Year → term → course. Type a score as 84, 84% or 42/50. Leave blank what isn\'t marked yet.</span><span><button type="button" class="ac-btn" data-addyear>+ Year</button><button type="button" class="ac-btn" data-export>Export</button><label class="ac-btn">Import<input type="file" accept="application/json" data-import hidden></label></span></div>';
      D.years.forEach(function (y) {
        var yc = []; y.terms.forEach(function (t) { yc = yc.concat(t.courses); }); var YG = gpaOf(yc);
        h += '<section class="ac-year"><header><input class="ac-name" data-yname="' + y.id + '" value="' + esc(y.name) + '" aria-label="Year name" maxlength="40"><span>' + (YG.gpa == null ? '' : 'GPA <b>' + f2(YG.gpa) + '</b> · ' + f1(YG.avg) + '%') + '</span><button type="button" class="ac-btn" data-addterm="' + y.id + '">+ Term</button>' + (y.terms.length ? '' : '<button type="button" class="ac-x" data-rmyear="' + y.id + '" aria-label="Remove year">×</button>') + '</header>';
        y.terms.forEach(function (t) {
          var TG = gpaOf(t.courses), open = D.open[t.id] !== false;
          h += '<div class="ac-tblock' + (open ? ' open' : '') + '"><div class="ac-th"><button type="button" class="ac-tog" data-tog="' + t.id + '" aria-expanded="' + open + '">▸</button><input class="ac-name" data-tname="' + t.id + '" value="' + esc(t.name) + '" aria-label="Term name" maxlength="60"><span class="ac-tg">' + (TG.gpa == null ? '<em>no grades yet</em>' : 'Term GPA <b>' + f2(TG.gpa) + '</b> · avg ' + f1(TG.avg) + '% · ' + TG.credits + ' cr') + '</span></div>';
          if (open) {
            h += '<div class="ac-rows"><div class="ac-row ac-rh"><span>Course</span><span>Grade</span><span></span><span>Pts</span><span>Cr</span><span></span></div>';
            t.courses.forEach(function (c) {
              var k = courseCalc(c), isSel = sel === c.id;
              h += '<div class="ac-row' + (isSel ? ' sel' : '') + (k.pct == null ? ' ung' : '') + '" data-cid="' + c.id + '"><button type="button" class="ac-cname" data-edit="' + c.id + '"><b>' + esc(c.code) + '</b><span>' + esc(c.name) + '</span></button>' +
                '<span class="ac-pct">' + (k.pct == null ? '<em>—</em>' : f1(k.pct) + '<small>%</small>' + (!k.final ? '<small class="sf">so far</small>' : '')) + '</span>' +
                '<span class="ac-let l-' + (k.g ? letterCol(k.g.L) : '') + '">' + (k.g ? k.g.L.replace('-', '−') : '') + '</span><span class="ac-gp">' + (k.g ? k.g.gp.toFixed(1) : '') + '</span>' +
                '<input class="ac-in" type="number" min="0" max="12" step="0.5" value="' + esc(c.credits) + '" data-cr="' + c.id + '" aria-label="' + esc(c.code) + ' credits">' +
                '<button type="button" class="ac-ib" data-edit="' + c.id + '" aria-label="' + (isSel ? 'Close' : 'Edit') + ' ' + esc(c.code) + '">' + (isSel ? '×' : '✎') + '</button></div>';
              if (isSel) h += editor(c);
            });
            h += '<div class="ac-addc"><button type="button" class="ac-btn" data-addc="' + t.id + '">+ Course</button>' + (t.courses.length ? '' : '<button type="button" class="ac-btn" data-rmterm="' + t.id + '">Remove term</button>') + '</div></div>';
          }
          h += '</div>';
        });
        h += '</section>';
      });
      var G = gpaOf(allCourses(D));
      h += '<div class="ac-total"><span>Cumulative</span><b>GPA ' + f2(G.gpa) + '</b><b>' + (G.avg == null ? '—' : f1(G.avg) + '%') + '</b><span>' + G.credits + ' credits graded</span></div>';
      body.innerHTML = h; wireGrades();
    }
    function editor(c) {
      var k = courseCalc(c), need = [90, 85, 80, 70, 50].map(function (t) { var n = needed(c, t); return n == null ? '' : '<span class="' + (n > 100 ? 'no' : n <= 0 ? 'ok' : '') + '">' + grade(t).L.replace('-', '−') + ' <b>' + (n <= 0 ? 'locked in' : n > 100 ? 'out of reach' : f1(n) + '%') + '</b></span>'; }).join('');
      return '<div class="ac-ed" data-ed="' + c.id + '">' +
        '<div class="ac-edrow"><label>Code<input data-f="code" value="' + esc(c.code) + '" maxlength="12"></label><label class="grow">Course name<input data-f="name" value="' + esc(c.name) + '" maxlength="80"></label></div>' +
        '<table class="ac-comps"><thead><tr><th>Assessment</th><th>Weight %</th><th>Score</th><th></th></tr></thead><tbody>' +
        (c.comps.length ? c.comps.map(function (x, i) { var s = parseScore(x.score); return '<tr><td><input data-cn="' + i + '" value="' + esc(x.name) + '" maxlength="40" aria-label="Assessment name"></td><td><input type="number" min="0" max="100" step="0.5" data-cw="' + i + '" value="' + esc(x.weight) + '" aria-label="Weight"></td><td><input data-cs="' + i + '" value="' + esc(x.score) + '" placeholder="—" maxlength="12" aria-label="Score">' + (s != null && /\//.test(x.score) ? '<small>' + f1(s) + '%</small>' : '') + '</td><td><button type="button" class="ac-x" data-crm="' + i + '" aria-label="Remove">×</button></td></tr>'; }).join('') : '<tr><td colspan="4" class="ac-dim">No assessments yet. Add them from your course outline, or just type a final grade below.</td></tr>') +
        '</tbody></table><div class="ac-edrow"><button type="button" class="ac-btn" data-cadd>+ Assessment</button>' + (c.comps.length ? '' : '<button type="button" class="ac-btn" data-ctpl>Use a starter layout</button>') +
        '<span class="ac-dim">Weights entered: ' + f1(k.wAll) + '%' + (k.wAll && Math.abs(k.wAll - 100) > .01 ? ' <em class="warn">(should total 100)</em>' : '') + '</span></div>' +
        '<div class="ac-edrow"><label>Final grade % <small>(overrides the breakdown)</small><input data-f="final" value="' + esc(c.final) + '" placeholder="e.g. 94" maxlength="8"></label>' +
        '<div class="ac-res"><small>Course grade</small><b>' + (k.pct == null ? '—' : f1(k.pct) + '%') + '</b><span>' + (k.g ? k.g.L.replace('-', '−') + ' · ' + k.g.gp.toFixed(1) + ' pts' : 'not graded') + (k.pct != null && !k.final ? ' · so far, on ' + f1(k.wDone) + '% of the course' : '') + '</span></div></div>' +
        (need ? '<div class="ac-need"><small>Average needed on what\'s left to finish with</small>' + need + '</div>' : '') +
        '<label class="ac-notes">Notes<textarea data-f="notes" rows="2" maxlength="600" placeholder="Instructor, room, exam format, anything worth remembering">' + esc(c.notes) + '</textarea></label>' +
        '<div class="ac-edrow end"><button type="button" class="ac-btn danger" data-crmcourse>Delete course</button></div></div>';
    }
    function wireGrades() {
      var $$ = function (s) { return body.querySelectorAll(s); };
      $$('[data-yname]').forEach(function (i) { i.addEventListener('change', function () { D.years.forEach(function (y) { if (y.id === i.dataset.yname) y.name = clean(i.value, 40) || y.name; }); save(); }); });
      $$('[data-tname]').forEach(function (i) { i.addEventListener('change', function () { D.years.forEach(function (y) { y.terms.forEach(function (t) { if (t.id === i.dataset.tname) t.name = clean(i.value, 60) || t.name; }); }); save(); }); });
      $$('[data-tog]').forEach(function (b) { b.addEventListener('click', function () { D.open[b.dataset.tog] = D.open[b.dataset.tog] === false; save(); drawGrades(); }); });
      $$('[data-addyear]').forEach(function (b) { b.addEventListener('click', function () { D.years.push({ id: uid(), name: 'Year ' + (D.years.length + 1), terms: [] }); save(); drawGrades(); }); });
      $$('[data-rmyear]').forEach(function (b) { b.addEventListener('click', function () { D.years = D.years.filter(function (y) { return y.id !== b.dataset.rmyear; }); save(); drawGrades(); }); });
      $$('[data-addterm]').forEach(function (b) { b.addEventListener('click', function () { D.years.forEach(function (y) { if (y.id === b.dataset.addterm) y.terms.push({ id: uid(), name: 'Term ' + (y.terms.length + 1), courses: [] }); }); save(); drawGrades(); }); });
      $$('[data-rmterm]').forEach(function (b) { b.addEventListener('click', function () { D.years.forEach(function (y) { y.terms = y.terms.filter(function (t) { return t.id !== b.dataset.rmterm; }); }); save(); drawGrades(); }); });
      $$('[data-addc]').forEach(function (b) { b.addEventListener('click', function () { var c = C('NEW 100', ''); D.years.forEach(function (y) { y.terms.forEach(function (t) { if (t.id === b.dataset.addc) t.courses.push(c); }); }); sel = c.id; save(); drawGrades(); var i = body.querySelector('[data-ed] [data-f=code]'); if (i) { i.focus(); i.select(); } }); });
      $$('[data-cr]').forEach(function (i) { i.addEventListener('change', function () { var r = find(i.dataset.cr); if (r) { r.c.credits = Math.max(0, Math.min(12, +i.value || 0)); save(); drawGrades(); } }); });
      $$('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { sel = sel === b.dataset.edit ? null : b.dataset.edit; drawGrades(); var e = body.querySelector('[data-ed]'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }); });
      $$('[data-export]').forEach(function (b) { b.addEventListener('click', function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' })); a.download = 'ksan-academics-' + ymd(new Date()) + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); }); });
      $$('[data-import]').forEach(function (i) { i.addEventListener('change', function () { var f = i.files[0]; if (!f) return; f.text().then(function (t) { var x = JSON.parse(t); if (!x || !Array.isArray(x.years)) throw new Error('not an academics file'); D = migrate(Object.assign(seed(), x)); save(); drawGrades(); }).catch(function (e) { alert('Import failed: ' + e.message); }); }); });
      var ed = body.querySelector('[data-ed]'); if (!ed) return;
      var r = find(ed.dataset.ed), c = r.c;
      function redraw(focusSel) { save(); var a = document.activeElement, key = focusSel || (a && a.closest('[data-ed]') ? ['data-cn', 'data-cw', 'data-cs', 'data-f'].filter(function (x) { return a.hasAttribute(x); }).map(function (x) { return '[' + x + '="' + a.getAttribute(x) + '"]'; })[0] : null); drawGrades(); if (key) { var n = body.querySelector('[data-ed] ' + key); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) {} } } }
      ed.querySelectorAll('[data-f]').forEach(function (i) { i.addEventListener('change', function () { var f = i.dataset.f; c[f] = f === 'notes' ? String(i.value).slice(0, 600) : clean(i.value, f === 'name' ? 80 : 12); if (f === 'code') c.code = c.code.toUpperCase(); redraw(); }); });
      ed.querySelectorAll('[data-cn]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cn].name = clean(i.value, 40); save(); }); });
      ed.querySelectorAll('[data-cw]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cw].weight = Math.max(0, Math.min(100, +i.value || 0)); redraw(); }); });
      ed.querySelectorAll('[data-cs]').forEach(function (i) { i.addEventListener('change', function () { c.comps[+i.dataset.cs].score = clean(i.value, 12); redraw(); }); });
      ed.querySelectorAll('[data-crm]').forEach(function (b) { b.addEventListener('click', function () { c.comps.splice(+b.dataset.crm, 1); redraw(); }); });
      ed.querySelector('[data-cadd]').addEventListener('click', function () { c.comps.push({ name: 'Assessment ' + (c.comps.length + 1), weight: 0, score: '' }); redraw('[data-cn="' + (c.comps.length - 1) + '"]'); });
      var tpl = ed.querySelector('[data-ctpl]'); if (tpl) tpl.addEventListener('click', function () { c.comps = [{ name: 'Assignments', weight: 20, score: '' }, { name: 'Quizzes', weight: 20, score: '' }, { name: 'Midterm', weight: 25, score: '' }, { name: 'Final exam', weight: 35, score: '' }]; redraw(); });
      ed.querySelector('[data-crmcourse]').addEventListener('click', function () { if (!confirm('Delete ' + c.code + ' and its grades?')) return; r.t.courses = r.t.courses.filter(function (x) { return x.id !== c.id; }); sel = null; save(); drawGrades(); });
    }

    /* ---------------------------------------------------------------- tools (list with icons; the counter lab opens inline) */
    function drawTools() {
      body.innerHTML = '<ul class="ac-tl">' + TOOLS.map(function (t) {
        var open = toolOpen === t[0];
        return '<li class="' + (open ? 'open' : '') + '"><button type="button" data-tool="' + t[0] + '" aria-expanded="' + open + '"><span class="ac-tic">' + icon(t[0]) + '</span><span class="ac-tx"><b>' + esc(t[1]) + '</b><small>' + esc(t[2]) + '</small></span><em>' + (t[3] === 'here' ? (open ? 'close' : 'open here') : (ctx.openApp ? 'window' : 'opens in OS')) + '</em><i class="ac-chev" aria-hidden="true">' + (t[3] === 'here' ? '▾' : '›') + '</i></button>' +
          (open ? '<div class="ac-tpanel" data-tpanel></div>' : '') + '</li>';
      }).join('') + '</ul>';
      body.querySelectorAll('[data-tool]').forEach(function (b) { b.addEventListener('click', function () {
        var id = b.dataset.tool; if (id === 'counter') { toolOpen = toolOpen === 'counter' ? null : 'counter'; return drawTools(); } openTool(id);
      }); });
      var p = body.querySelector('[data-tpanel]'); if (p) drawCounter(p);
    }
    function drawCounter(host2) {
      var mode = store('ksan.academics.counter') || 'range';
      host2.innerHTML = '<div class="cl-switch" role="group" aria-label="Counter"><button type="button" data-cm="range">Range counter · 7447</button><button type="button" data-cm="mod">MOD-N · up / down</button></div><div class="ac-counter" data-cnt><p class="ac-dim">Loading the counter lab…</p></div>';
      host2.querySelectorAll('[data-cm]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cm === mode); b.addEventListener('click', function (e) { e.stopPropagation(); store('ksan.academics.counter', b.dataset.cm); drawCounter(host2); }); });
      var el = host2.querySelector('[data-cnt]'), base = (ctx.counterSrc || 'counter.js').replace(/[^/]*$/, '');
      var file = mode === 'range' ? 'range-counter.js' : 'counter.js', fn = mode === 'range' ? 'KSANRangeCounter' : 'KSANCounter';
      (window[fn] ? Promise.resolve() : loadScript(base + file)).then(function () { if (el.isConnected) window[fn](el); }).catch(function (e) { el.innerHTML = '<p class="ac-dim">' + esc(e.message) + '</p>'; });
    }

    /* ---------------------------------------------------------------- resume */
    function drawResume() {
      var R = resumeData(store), G = gpaOf(allCourses(D)), editing = host.classList.contains('ac-editing');
      var crDone = allCourses(D).filter(function (c) { return courseCalc(c).pct != null; }).reduce(function (a, c) { return a + (+c.credits || 0); }, 0);
      function ce(path, v, tag, cls) { return '<' + (tag || 'span') + (cls ? ' class="' + cls + '"' : '') + ' data-rp="' + path + '"' + (editing ? ' contenteditable="plaintext-only" spellcheck="true"' : '') + '>' + esc(v) + '</' + (tag || 'span') + '>'; }
      var h = '<div class="cv-bar"><span class="ac-dim">' + (editing ? 'Click any text to change it. Changes save as you type.' : 'Your resume, kept in this browser. Print it or save it as a PDF.') + '</span><span><button type="button" class="ac-btn" data-cvedit>' + (editing ? 'Done' : 'Edit') + '</button>' + (editing ? '<button type="button" class="ac-btn" data-cvreset>Reset</button>' : '') + '<button type="button" class="ac-btn pri" data-cvprint>Print / PDF</button></span></div>';
      h += '<article class="cv"><header class="cv-h"><div class="cv-mark" aria-hidden="true">K</div><div>' + ce('title', R.title, 'h2') + ce('tagline', R.tagline, 'p') + '</div>' +
        '<dl class="cv-kpi"><div><dt>GPA</dt><dd>' + f2(G.gpa) + '</dd></div><div><dt>Average</dt><dd>' + (G.avg == null ? '—' : f1(G.avg) + '%') + '</dd></div><div><dt>Credits</dt><dd>' + crDone + '/' + PROGRAM_CREDITS + '</dd></div></dl></header>';
      h += '<div class="cv-grid"><div class="cv-main">';
      R.sections.forEach(function (sec, si) {
        h += '<section><h3>' + ce('sections.' + si + '.name', sec.name) + '</h3>';
        sec.items.forEach(function (it, ii) { var p = 'sections.' + si + '.items.' + ii + '.';
          h += '<div class="cv-item"><div class="cv-when">' + ce(p + 'when', it.when) + '</div><div>' + ce(p + 'what', it.what, 'b') + ce(p + 'where', it.where, 'small') + (it.points && it.points.length ? '<ul>' + it.points.map(function (pt, pi) { return ce(p + 'points.' + pi, pt, 'li'); }).join('') + '</ul>' : '') + '</div>' + (editing ? '<button type="button" class="ac-x" data-cvrm="' + si + '.' + ii + '" aria-label="Remove entry">×</button>' : '') + '</div>';
        });
        if (editing) h += '<button type="button" class="ac-btn cv-add" data-cvadd="' + si + '">+ Entry</button>';
        h += '</section>';
      });
      h += '</div><aside class="cv-side">';
      R.side.forEach(function (sec, si) { h += '<section><h3>' + ce('side.' + si + '.name', sec.name) + '</h3><ul class="cv-tags">' + sec.items.map(function (t, ti) { return ce('side.' + si + '.items.' + ti, t, 'li'); }).join('') + '</ul>' + (editing ? '<button type="button" class="ac-btn cv-add" data-cvtag="' + si + '">+ Add</button>' : '') + '</section>'; });
      h += '<section><h3>Coursework highlights</h3><ul class="cv-top">' + allCourses(D).map(function (c) { return { c: c, k: courseCalc(c) }; }).filter(function (r) { return r.k.pct != null; }).sort(function (a, b) { return b.k.pct - a.k.pct; }).slice(0, 6).map(function (r) { return '<li><span>' + esc(r.c.name) + '</span><b>' + r.k.g.L.replace('-', '−') + '</b></li>'; }).join('') + '</ul></section>';
      h += '</aside></div></article>';
      body.innerHTML = h;
      body.querySelector('[data-cvedit]').addEventListener('click', function () { host.classList.toggle('ac-editing'); drawResume(); });
      body.querySelector('[data-cvprint]').addEventListener('click', function () { document.documentElement.classList.add('cv-printing'); setTimeout(function () { print(); document.documentElement.classList.remove('cv-printing'); }, 50); });
      var rs = body.querySelector('[data-cvreset]'); if (rs) rs.addEventListener('click', function () { if (confirm('Reset the resume to the starting version?')) { store(RKEY, null); drawResume(); } });
      body.querySelectorAll('[data-rp]').forEach(function (el) { el.addEventListener('input', function () { setPath(R, el.dataset.rp, clean(el.textContent, 400)); store(RKEY, R); }); });
      body.querySelectorAll('[data-cvadd]').forEach(function (b) { b.addEventListener('click', function () { R.sections[+b.dataset.cvadd].items.push({ when: 'When', what: 'Title', where: 'Where · one line', points: [] }); store(RKEY, R); drawResume(); }); });
      body.querySelectorAll('[data-cvtag]').forEach(function (b) { b.addEventListener('click', function () { R.side[+b.dataset.cvtag].items.push('New item'); store(RKEY, R); drawResume(); }); });
      body.querySelectorAll('[data-cvrm]').forEach(function (b) { b.addEventListener('click', function () { var p = b.dataset.cvrm.split('.'); R.sections[+p[0]].items.splice(+p[1], 1); store(RKEY, R); drawResume(); }); });
    }
    function setPath(o, path, v) { var p = path.split('.'); for (var i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = v; }

    go(view);
    return { go: go, data: function () { return D; } };
  };

  /* shared helpers for other parts of KSAN (assistant, calendar, widgets) */
  window.KSANAcademics.summary = function (store) {
    store = store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var D = load(store);
    var all = allCourses(D), G = gpaOf(all);
    return { gpa: G.gpa, avg: G.avg, credits: G.credits, graded: G.n, courses: all.map(function (c) { var k = courseCalc(c); return { code: c.code, name: c.name, pct: k.pct, letter: k.g && k.g.L, final: k.final }; }), deadlines: (D.deadlines || []).filter(function (d) { return !d.done; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }) };
  };
  window.KSANAcademics.grade = grade;
  window.KSANAcademics.ensure = function (store) { return load(store); };
})();
