
    /* ============================================================ PRODUCTIVITY */
    def('todo', 'productivity', 'todo [add <text> | done <n> | undo <n> | rm <n> | clear]', 'Your task list (shared with the Tasks widget).', function (a) {
      var t = api.tasks(), sub = a[0];
      if (sub === 'add') { need(a, 2, 'todo add <text>'); t.push({ id: Date.now().toString(36), text: clean(a.slice(1).join(' '), 80), done: false }); api.setTasks(t); return C.ok('added: ' + a.slice(1).join(' ')); }
      if (/^(done|undo|rm)$/.test(sub)) {
        var i = parseInt(a[1], 10) - 1; if (!t[i]) fail('todo: no task #' + a[1]);
        if (sub === 'rm') { var gone = t.splice(i, 1)[0]; api.setTasks(t); return C.warn('removed: ' + gone.text); }
        t[i].done = sub === 'done'; api.setTasks(t);
        if (t.filter(function (x) { return x.done; }).length >= 3) api.award('checklist');
        return C.ok((sub === 'done' ? '✓ ' : '○ ') + t[i].text);
      }
      if (sub === 'clear') { api.setTasks(t.filter(function (x) { return !x.done; })); return C.ok('cleared finished tasks'); }
      if (!t.length) return C.dim('no tasks. try: todo add buy alternator');
      return t.map(function (x, i) { return C.dim(lpad(i + 1, 2) + '. ') + (x.done ? C.ok('[x] ') + C.dim(x.text) : '[ ] ' + esc(x.text)) + ' ' + (x.done ? '' : C.link('done', 'todo done ' + (i + 1))); }).join('\n') + '\n' + C.dim(t.filter(function (x) { return !x.done; }).length + ' open');
    }, { noglob: true, x: ['todo', 'todo add order the Civic alternator', 'todo done 1'] });
    def('note', 'productivity', 'note [text] | note list | note cat <n> | note rm <n>', 'Quick notes (shared with the Notes app).', function (a) {
      var ns = api.notes();
      if (!a.length || a[0] === 'list') return ns.length ? ns.map(function (n, i) { return C.dim(lpad(i + 1, 2) + '. ') + C.link(n.title, 'note cat ' + (i + 1)) + C.dim('  ' + new Date(n.t).toLocaleDateString('en-CA')); }).join('\n') : C.dim('no notes');
      if (a[0] === 'cat' || a[0] === 'rm') {
        var n = ns[parseInt(a[1], 10) - 1]; if (!n) fail('note: no note #' + a[1]);
        if (a[0] === 'rm') { api.setNotes(ns.filter(function (x) { return x !== n; })); return C.warn('deleted ' + n.title); }
        return C.b(n.title) + '\n' + esc(n.body);
      }
      var text = clean(a.join(' '), 500); ns.unshift({ id: Date.now().toString(36), title: text.slice(0, 40), body: text, t: Date.now() }); api.setNotes(ns); api.award('scribe');
      return C.ok('note saved');
    }, { noglob: true });
    def('agenda', 'productivity', 'agenda [days]', 'Upcoming events, countdowns and open tasks.', function (a) {
      var days = clampI(parseInt(a[0], 10) || 14, 1, 365), today = fmtDate(new Date()), lim = fmtDate(new Date(Date.now() + days * 864e5));
      var ev = api.events().filter(function (e) { return e.date >= today && e.date <= lim; });
      var cd = api.counts().filter(function (c) { return c.ms > Date.now(); }).slice(0, 3);
      var t = api.tasks().filter(function (x) { return !x.done; });
      var inc = ebankIncomeIn(days);
      return C.b('AGENDA') + C.dim(' · next ' + days + ' days') + '\n\n' + C.acc('events') + '\n' + (ev.length ? ev.map(function (e) { return '  ' + C.dim(e.date) + '  ' + esc(e.title); }).join('\n') : C.dim('  none')) +
        '\n' + C.acc('countdowns') + '\n' + (cd.length ? cd.map(function (c) { return '  ' + esc(c.title) + C.dim(' · ' + dhm(c.ms - Date.now())); }).join('\n') : C.dim('  none')) +
        (inc.length ? '\n' + C.acc('money in') + '\n' + inc.map(function (x) { return '  ' + C.dim(x.date) + '  ' + esc(x.label) + '  ' + C.ok(money(x.amount)); }).join('\n') : '') +
        '\n' + C.acc('tasks') + '\n' + (t.length ? t.map(function (x) { return '  [ ] ' + esc(x.text); }).join('\n') : C.dim('  all clear'));
    });
    function dhm(ms) { var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60; return (d ? d + 'd ' : '') + h + 'h ' + m + 'm'; }
    def('event', 'productivity', 'event add <YYYY-MM-DD> <title> | event list', 'Planner events.', function (a) {
      if (a[0] === 'add') {
        need(a, 3, 'event add <YYYY-MM-DD> <title>'); if (!/^\d{4}-\d{2}-\d{2}$/.test(a[1]) || isNaN(new Date(a[1]))) fail('event: date must be YYYY-MM-DD');
        api.addEvent({ id: Date.now().toString(36), date: a[1], title: clean(a.slice(2).join(' '), 60), type: 'event' }); api.award('planner'); return C.ok('added to the planner on ' + a[1]);
      }
      return api.events().filter(function (e) { return e.date >= fmtDate(new Date()); }).slice(0, 15).map(function (e) { return C.dim(e.date) + '  ' + esc(e.title) + (e.example ? C.dim(' (example)') : ''); }).join('\n') || C.dim('no upcoming events');
    }, { noglob: true });
    def('countdown', 'productivity', 'countdown [add <YYYY-MM-DD> <title>]', 'List or add countdowns.', function (a) {
      if (a[0] === 'add') {
        need(a, 3, 'countdown add <YYYY-MM-DD> <title>'); var d = new Date(a[1] + 'T09:00');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(a[1]) || isNaN(d) || d < new Date()) fail('countdown: give a future date as YYYY-MM-DD');
        api.addCountdown(a.slice(2).join(' '), a[1] + 'T09:00'); return C.ok('countdown added');
      }
      var cs = api.counts().filter(function (c) { return c.ms > Date.now(); });
      return cs.length ? cs.map(function (c) { return pad(c.title, 28) + C.acc(dhm(c.ms - Date.now())); }).join('\n') : C.dim('none. try: countdown add 2027-01-01 New Year');
    }, { noglob: true });
    def('timer', 'productivity', 'timer <minutes> [label]', 'A countdown timer in the terminal (Ctrl+C to stop).', function (a, cx) {
      var m = num(a[0], 'minutes'); if (m <= 0 || m > 600) fail('timer: 0–600 minutes');
      var label = a.slice(1).join(' ') || 'Timer', end = Date.now() + m * 6e4, el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function (done) {
        var t = setInterval(function () {
          var left = Math.max(0, end - Date.now()), s = Math.ceil(left / 1000);
          if (el) { var n = Math.round((1 - left / (m * 6e4)) * 30); el.innerHTML = esc(label) + '  ' + C.acc(lpad(Math.floor(s / 60), 2) + ':' + String(s % 60).padStart(2, '0')) + '  [' + C.acc('#'.repeat(n)) + ' '.repeat(30 - n) + ']'; }
          if (left <= 0) { clearInterval(t); api.notify(label, 'Time is up.', 'focus'); if (el) el.innerHTML += '  ' + C.ok('done'); done(); }
        }, 250);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    }, { x: ['timer 25 study', 'timer 0.5'] });
    def('stopwatch', 'productivity', 'stopwatch', 'Count up until Ctrl+C.', function (a, cx) {
      var t0 = Date.now(), el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function () { var t = setInterval(function () { var ms = Date.now() - t0; if (el) el.innerHTML = C.acc(String(Math.floor(ms / 6e4)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(Math.floor(ms / 10) % 100).padStart(2, '0')) + C.dim('  Ctrl+C to stop'); }, 50); return function () { clearInterval(t); }; });
    });
    def('remind', 'productivity', 'remind <minutes> <text>', 'Send a notification later (while KSAN stays open).', function (a) {
      need(a, 2, 'remind <minutes> <text>'); var m = num(a[0], 'minutes'); if (m <= 0 || m > 1440) fail('remind: 1–1440 minutes');
      var txt = clean(a.slice(1).join(' '), 120); setTimeout(function () { api.notify('Reminder', txt, 'bell'); }, m * 6e4);
      return C.ok('reminder set for ' + new Date(Date.now() + m * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    }, { noglob: true });
    def('focus', 'productivity', 'focus', 'Open the Focus timer.', function () { api.openApp('focus'); return null; });
    def('priority', 'productivity', 'priority', 'Your current top priority (ksan-config.js).', function () {
      var CF = api.cfg() || {}, P = CF.priority; if (!P) return C.dim('no priority set in ksan-config.js');
      return C.acc('▲ TOP PRIORITY') + C.dim(' · ' + (P.category || '') + (P.level ? ' · ' + P.level : '')) + '\n' + C.b(P.title) + '\n' + esc(P.detail || '') + ((CF.next || []).length ? '\n\n' + C.dim('after that') + '\n' + CF.next.map(function (t, i) { return C.dim((i + 1) + '. ') + esc(t); }).join('\n') : '');
    });
    def('goals', 'productivity', 'goals', 'Career milestones.', function () {
      return (D.milestones || []).map(function (m) { return (m.state === 'done' ? C.ok('[x]') : m.state === 'progress' ? C.warn('[~]') : C.dim('[ ]')) + ' ' + esc(m.title) + C.dim('  ' + (m.note || '')); }).join('\n');
    });
    def('ach', 'productivity', 'ach', 'Achievements unlocked in this browser.', function () {
      var g = api.got();
      return api.ACH.map(function (x) { return (g[x[0]] ? C.ok('★ ') + esc(x[1]) : C.dim('☆ ' + x[1])) + C.dim('  ' + x[2]); }).join('\n') + '\n' + C.dim(Object.keys(g).length + '/' + api.ACH.length + ' unlocked');
    });

    /* ============================================================ DATA */
    def('projects', 'data', 'projects', 'All projects with progress.', function () {
      return (D.projects || []).map(function (p) { var pc = api.phasePct(p), n = Math.round(pc / 5); return C.dim(p.code) + '  ' + C.link(pad(p.name, 24), 'project ' + p.id) + '[' + C.acc('■'.repeat(n)) + C.dim('·'.repeat(20 - n)) + '] ' + lpad(pc, 3) + '%  ' + (p.status === 'done' ? C.ok(p.status) : p.status === 'active' ? C.acc(p.status) : C.warn(p.status)); }).join('\n');
    });
    def('project', 'data', 'project <id>', 'One project in detail (opens its window with -o).', function (a) {
      var fa = flags(a); need(fa.a, 1, 'project <id>');
      var p = (D.projects || []).filter(function (x) { return x.id === fa.a[0] || x.code.toLowerCase() === fa.a[0].toLowerCase(); })[0];
      if (!p) fail('project: unknown id. ids: ' + (D.projects || []).map(function (x) { return x.id; }).join(', '));
      if (fa.f.o) { api.projectWindow(p); return null; }
      return esc(read(node(HOME + '/projects/' + p.id + '.md'))).replace(/^# (.*)$/m, '<b>$1</b>') + '\n' + C.link('open window', 'project -o ' + p.id) + '  ' + C.link('open page', 'open ' + p.page);
    });
    def('garage', 'data', 'garage [status|targets|<id>]', 'Vehicle status from garage-data.js.', function (a) {
      var G = api.garage() || [];
      if (a[0] && a[0] !== 'status' && a[0] !== 'targets') { var c = G.filter(function (x) { return x.id === a[0]; })[0]; if (!c) fail('garage: ids are ' + G.map(function (x) { return x.id; }).join(', ')); return esc(read(node(HOME + '/garage/' + c.id + '.txt'))); }
      var own = G.filter(function (c) { return c.category === 'owned'; }), tg = G.filter(function (c) { return c.category === 'target'; });
      var s = a[0] === 'targets' ? '' : own.map(function (c) { return (c.status === 'operational' ? C.ok('[ OK ]') : C.err('[DOWN]')) + ' ' + C.link(pad(c.year + ' ' + c.make + ' ' + c.model, 26), 'garage ' + c.id) + (c.status !== 'operational' ? C.dim('@ ' + (c.location || 'location not set') + ' · ') + C.warn((c.needs || []).filter(function (n) { return !n.done; }).map(function (n) { return n.item; }).join(', ')) : C.dim('daily driver')); }).join('\n');
      var t = tg.map(function (c) { return C.dim('[LOCK]') + ' ' + pad(c.make + ' ' + c.model + ' ' + c.trim.split(' · ')[0], 26) + C.dim((c.interior || '') + ' · ' + (c.timeline || '')); }).join('\n');
      return (s ? C.acc('OWNED') + '\n' + s + '\n\n' : '') + C.acc('TARGETS') + '\n' + t;
    });
    CMD.car = CMD.garage;
    def('stats', 'data', 'stats', 'Usage stats for this browser.', function () {
      var st = api.stats(), apps = Object.keys(st.apps || {}).sort(function (x, y) { return st.apps[y] - st.apps[x]; }).slice(0, 8);
      return table([['commands run', String(st.cmds || 0)], ['notes', String(api.notes().length)], ['tasks', api.tasks().length + ' (' + api.tasks().filter(function (t) { return t.done; }).length + ' done)'], ['achievements', Object.keys(api.got()).length + '/' + api.ACH.length]]) + '\n\n' + C.dim('most opened') + '\n' + apps.map(function (k) { return pad(k, 12) + C.acc('▇'.repeat(Math.min(30, st.apps[k]))) + ' ' + st.apps[k]; }).join('\n');
    });
    def('weather', 'data', 'weather [refresh]', 'Current weather (set a location in Settings).', function (a) {
      if (a[0] === 'refresh') api.fetchWeather(true);
      var S = api.S, d = api.wx().data; if (!S.weather) return C.warn('no location set: ') + C.link('open settings', 'settings open');
      if (!d) return C.dim('no data yet; try again in a moment');
      var W = api.WMO[d.cur.weather_code] || ['—'], u = d.units === 'imperial' ? '°F' : '°C';
      return C.b(S.weather.name) + '\n' + C.acc(Math.round(d.cur.temperature_2m) + u) + '  ' + esc(W[0]) + C.dim('  feels ' + Math.round(d.cur.apparent_temperature) + '° · wind ' + Math.round(d.cur.wind_speed_10m)) + '\n' +
        d.daily.time.slice(1, 4).map(function (t, i) { return C.dim(new Date(t + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short' })) + ' ' + Math.round(d.daily.temperature_2m_max[i + 1]) + '°/' + Math.round(d.daily.temperature_2m_min[i + 1]) + '° ' + esc((api.WMO[d.daily.weather_code[i + 1]] || ['—'])[0]); }).join('   ');
    });

    /* ============================================================ ENGINEERING */
    /* safe expression parser: + - * / ^ % ( ) and sqrt sin cos tan asin acos atan log ln abs round floor ceil, pi e */
    function evalExpr(src, vars) {
      var s = String(src).replace(/\s+/g, ''), i = 0;
      var FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp };
      function peek() { return s[i]; }
      function expr() { var v = term2(); while (peek() === '+' || peek() === '-') { var o = s[i++], r = term2(); v = o === '+' ? v + r : v - r; } return v; }
      function term2() { var v = power(); while (peek() === '*' || peek() === '/' || peek() === '%') { var o = s[i++], r = power(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; }
      function power() { var b = unary(); if (peek() === '^') { i++; return Math.pow(b, power()); } return b; }
      function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return atom(); }
      function atom() {
        if (peek() === '(') { i++; var v = expr(); if (s[i++] !== ')') fail('calc: missing )'); return v; }
        var m = s.slice(i).match(/^(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)([kKmMuµn]?)(?![a-z])/);
        if (m) { i += m[0].length; return parseFloat(m[1]) * ({ k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9 }[m[2]] || 1); }
        var w = s.slice(i).match(/^[a-zA-Z_]\w*/);
        if (w) {
          i += w[0].length; var k = w[0];
          if (FN[k.toLowerCase()]) { if (s[i++] !== '(') fail('calc: ' + k + ' needs ( )'); var x = expr(); if (s[i++] !== ')') fail('calc: missing )'); return FN[k.toLowerCase()](x); }
          if (k === 'pi') return Math.PI; if (k === 'e') return Math.E;
          if (vars && k in vars) return vars[k];
          fail('calc: unknown name ' + k);
        }
        fail('calc: unexpected ' + (peek() || 'end of input'));
      }
      var r = expr(); if (i < s.length) fail('calc: unexpected ' + s[i]); return r;
    }
    function nice(v) { if (!isFinite(v)) return String(v); var a = Math.abs(v); return (a !== 0 && (a < 1e-4 || a >= 1e9) ? v.toExponential(4) : +v.toPrecision(10)).toString(); }
    function si(v, unit) { var a = Math.abs(v), P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']]; for (var k = 0; k < P.length; k++) if (a >= P[k][0] || k === P.length - 1) return +(v / P[k][0]).toPrecision(4) + ' ' + P[k][1] + unit; }
    var lastAns = 0;
    def('calc', 'engineering', 'calc <expression>', 'Calculator. Supports k/M/m/u suffixes, functions, ans.', function (a, cx) {
      var ex = a.join(' ') || (cx.stdin || '').trim(); need([ex].filter(Boolean), 1, 'calc <expression>');
      lastAns = evalExpr(ex, { ans: lastAns }); return C.dim(esc(ex) + ' =') + ' ' + C.acc(nice(lastAns));
    }, { noglob: true, x: ['calc 2^10', 'calc 12/4.7k', 'calc sqrt(3^2+4^2)', 'calc ans*2'] });
    CMD['='] = CMD.calc;
    def('ohm', 'engineering', 'ohm V=<v> I=<a> R=<Ω> P=<w>  (any two)', "Ohm's law and power solver.", function (a) {
      var v = {}; a.forEach(function (x) { var m = x.match(/^([VIRPvirp])=(.+)$/); if (m) v[m[1].toUpperCase()] = evalExpr(m[2]); });
      var V = v.V, I = v.I, R = v.R, P = v.P;
      if (V != null && I != null) { R = V / I; P = V * I; } else if (V != null && R != null) { I = V / R; P = V * I; } else if (I != null && R != null) { V = I * R; P = V * I; }
      else if (P != null && V != null) { I = P / V; R = V / I; } else if (P != null && I != null) { V = P / I; R = V / I; } else if (P != null && R != null) { I = Math.sqrt(P / R); V = I * R; }
      else fail('usage: ohm V=12 R=470  (give any two of V, I, R, P)');
      return table([['V', si(V, 'V')], ['I', si(I, 'A')], ['R', si(R, 'Ω')], ['P', si(P, 'W')]]);
    }, { x: ['ohm V=12 R=470', 'ohm V=3.3 I=20m', 'ohm P=0.25 R=1k'] });
    def('divider', 'engineering', 'divider <Vin> <R1> <R2>', 'Voltage divider output.', function (a) {
      need(a, 3, 'divider <Vin> <R1> <R2>'); var vin = evalExpr(a[0]), r1 = evalExpr(a[1]), r2 = evalExpr(a[2]);
      if (!(r1 > 0 && r2 > 0)) fail('divider: resistors must be positive');
      return 'Vout = ' + C.acc(si(vin * r2 / (r1 + r2), 'V')) + C.dim('  · ' + si(vin / (r1 + r2), 'A') + ' through the pair');
    }, { x: ['divider 5 10k 20k'] });
    def('led', 'engineering', 'led <Vsupply> <Vf> <mA>', 'Series resistor for an LED.', function (a) {
      need(a, 3, 'led <Vsupply> <Vf> <mA>'); var vs = num(a[0]), vf = num(a[1]), i = num(a[2]) / 1000; if (!(vs > vf && i > 0)) fail('led: supply must exceed Vf, current > 0');
      var r = (vs - vf) / i, E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], m = Math.pow(10, Math.floor(Math.log10(r))), std = null;
      for (var k = 0; k < E12.length && !std; k++) if (E12[k] * m / 10 >= r) std = E12[k] * m / 10;
      std = std || 10 * m;
      return 'R = ' + C.acc(si(r, 'Ω')) + C.dim(' → use ') + C.b(si(std, 'Ω')) + C.dim(' (E12) · ' + si((vs - vf) * i, 'W') + ' in the resistor');
    }, { x: ['led 3.3 2.0 10', 'led 5 2.1 20'] });
    var RC = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'], RCH = ['#1b1b1b', '#7a4a21', '#d23b2f', '#ef7d22', '#f2cf1d', '#2f9e55', '#2f6fed', '#7a5cf0', '#8a8a8a', '#f4f4f4'];
    def('resistor', 'engineering', 'resistor <value> | resistor <band1> <band2> <multiplier> [tolerance]', 'Resistor colour code, both directions.', function (a) {
      need(a, 1, 'resistor 4.7k  or  resistor yellow violet red gold');
      var sw = function (c) { var i = RC.indexOf(c); return i > -1 ? '<span style="color:' + RCH[i] + '">█</span>' : c === 'gold' ? '<span style="color:#c9a43a">█</span>' : c === 'silver' ? '<span style="color:#b9bcc2">█</span>' : '█'; };
      if (RC.indexOf(a[0]) > -1 || a.length >= 3) {
        var d1 = RC.indexOf(a[0]), d2 = RC.indexOf(a[1]), mul = a[2] === 'gold' ? .1 : a[2] === 'silver' ? .01 : Math.pow(10, RC.indexOf(a[2]));
        if (d1 < 0 || d2 < 0 || (RC.indexOf(a[2]) < 0 && a[2] !== 'gold' && a[2] !== 'silver')) fail('resistor: colours are ' + RC.join(', ') + ', gold, silver');
        var tol = { brown: '±1%', red: '±2%', green: '±0.5%', blue: '±0.25%', violet: '±0.1%', gold: '±5%', silver: '±10%' }[a[3]] || (a[3] ? '?' : '±20%');
        return a.slice(0, 4).map(sw).join(' ') + '  ' + C.acc(si((d1 * 10 + d2) * mul, 'Ω')) + ' ' + C.dim(tol);
      }
      var v = evalExpr(a[0]); if (!(v >= 1)) fail('resistor: value must be at least 1 Ω');
      var e = Math.floor(Math.log10(v)) - 1, digits = Math.round(v / Math.pow(10, e));
      if (digits >= 100) { digits = Math.round(digits / 10); e++; }
      var bands = [RC[Math.floor(digits / 10)], RC[digits % 10], RC[e] || (e === -1 ? 'gold' : 'silver'), 'gold'];
      return bands.map(sw).join(' ') + '  ' + esc(bands.join(' · ')) + C.dim('  = ' + si(digits * Math.pow(10, e), 'Ω') + ' ±5%');
    }, { x: ['resistor 4.7k', 'resistor 220', 'resistor yellow violet red gold'] });
    def('base', 'engineering', 'base <number> (0x.. 0b.. 0o.. or decimal)', 'Convert between bin, oct, dec and hex.', function (a) {
      need(a, 1, 'base <number>'); var s = a[0].toLowerCase(), v = /^0x/.test(s) ? parseInt(s.slice(2), 16) : /^0b/.test(s) ? parseInt(s.slice(2), 2) : /^0o/.test(s) ? parseInt(s.slice(2), 8) : parseInt(s, 10);
      if (!isFinite(v)) fail('base: not a number');
      var b = (v >>> 0).toString(2);
      return table([['dec', String(v)], ['hex', '0x' + v.toString(16).toUpperCase()], ['oct', '0o' + v.toString(8)], ['bin', '0b' + b.replace(/\B(?=(\d{4})+(?!\d))/g, '_')], ['ascii', v >= 32 && v < 127 ? String.fromCharCode(v) : '—']]);
    }, { x: ['base 255', 'base 0xFF', 'base 0b1011'] });
    /* boolean truth tables: AND & · *, OR | +, XOR ^, NOT ! ~ ' ; shown with overbars */
    function boolParse(src) {
      var s = src.replace(/\s+/g, ''), i = 0, vars = [];
      function orE() { var l = xorE(); while (s[i] === '|' || s[i] === '+') { i++; var r = xorE(), L = l; l = function (e) { return L(e) || r(e); }; } return l; }
      function xorE() { var l = andE(); while (s[i] === '^') { i++; var r = andE(), L = l; l = function (e) { return L(e) !== r(e); }; } return l; }
      function andE() { var l = notE(); while (s[i] === '&' || s[i] === '·' || s[i] === '*' || (s[i] && /[A-Za-z(!~]/.test(s[i]))) { if (/[&·*]/.test(s[i])) i++; var r = notE(), L = l; l = function (e) { return L(e) && r(e); }; } return l; }
      function notE() { if (s[i] === '!' || s[i] === '~') { i++; var x = notE(); return post(function (e) { return !x(e); }); } return post(prim()); }
      function post(f) { while (s[i] === "'") { i++; var g = f; f = function (e) { return !g(e); }; } return f; }
      function prim() {
        if (s[i] === '(') { i++; var v = orE(); if (s[i++] !== ')') fail('truth: missing )'); return v; }
        if (s[i] === '0' || s[i] === '1') { var c = s[i++] === '1'; return function () { return c; }; }
        var m = s.slice(i).match(/^[A-Za-z]/); if (!m) fail('truth: unexpected ' + (s[i] || 'end'));
        i++; var n = m[0].toUpperCase(); if (vars.indexOf(n) < 0) vars.push(n); return function (e) { return e[n]; };
      }
      var f = orE(); if (i < s.length) fail('truth: unexpected ' + s[i]);
      return { f: f, vars: vars.sort() };
    }
    function overbar(src) { return esc(src.toUpperCase()).replace(/[!~]([A-Z])/g, '<span class="ov">$1</span>').replace(/([A-Z])'/g, '<span class="ov">$1</span>').replace(/&amp;|\*/g, '·').replace(/\|/g, '+'); }
    def('truth', 'engineering', 'truth "<expression>"', 'Truth table. AND: & · or adjacent, OR: | +, XOR: ^, NOT: ! ~ or trailing \'.', function (a) {
      need(a, 1, 'truth "S & !N"'); var src = a.join(' '), p = boolParse(src);
      if (p.vars.length > 6) fail('truth: up to 6 variables');
      var rows = [], n = p.vars.length, ones = 0;
      for (var k = 0; k < (1 << n); k++) {
        var e = {}; p.vars.forEach(function (v, j) { e[v] = !!(k & (1 << (n - 1 - j))); });
        var r = p.f(e); if (r) ones++;
        rows.push(p.vars.map(function (v) { return e[v] ? '1' : '0'; }).join('   ') + '   │ ' + (r ? C.ok('1') : C.dim('0')));
      }
      return C.dim(p.vars.join('   ') + '   │ ') + C.b('') + '<b>' + overbar(src) + '</b>\n' + C.dim('─'.repeat(n * 4) + '──┼──') + '\n' + rows.join('\n') + '\n' + C.dim(ones + ' of ' + rows.length + ' rows true');
    }, { noglob: true, x: ['truth "S & !N"', "truth \"A'B + AB'\"", 'truth "(A|B)^C"'] });
    def('hash', 'engineering', 'hash <text>', 'SHA-256 of text (or piped input).', function (a, cx) {
      var t = a.length ? a.join(' ') : (cx.stdin || ''); if (!window.ksanSha256) fail('hash: unavailable');
      return window.ksanSha256(t).then(function (h) { return C.acc(h); });
    }, { noglob: true });
    def('uuid', 'engineering', 'uuid', 'Generate a random UUID.', function () { return crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); });
    def('random', 'engineering', 'random [min] [max]', 'Random integer (default 1–100).', function (a) { var lo = a[0] ? num(a[0]) : 1, hi2 = a[1] ? num(a[1]) : 100; return String(Math.floor(lo + Math.random() * (hi2 - lo + 1))); });
    def('gpio', 'engineering', 'gpio', 'Pin map for the gear project (from the build log).', function () {
      return table([['GPIO4', 'gear selector (SPDT)'], ['GPIO5', 'position switch A'], ['GPIO14', 'position switch B'], ['GPIO13', 'servo 1 signal'], ['GPIO19', 'servo 2 signal'], ['GPIO25', 'green LED'], ['GPIO26', 'blue LED'], ['GPIO27', 'yellow LED'], ['GPIO32', 'red LED'], ['GPIO33', 'buzzer']], ['PIN', 'M.A.J.I.N CB']);
    });
    def('radar', 'engineering', 'radar [sweep]', 'Open the Radar app, or draw a quick ASCII sweep.', function (a, cx) {
      if (a[0] !== 'sweep') { api.openApp('radar'); return C.ok('launching radar'); }
      var el = cx.live; if (!el) fail('radar: needs a terminal'); el.dataset.live = '1';
      var W2 = 41, H = 20, ang = 0, dir = 1, blips = [[35, 14], [80, 7], [120, 16], [150, 10]];
      return longRun(function (done) {
        var t = setInterval(function () {
          var g = []; for (var y = 0; y <= H; y++) { g.push(new Array(W2 * 2 + 1).join(' ').split('')); }
          for (var r = 0; r <= H; r += 5) for (var d = 0; d <= 180; d += 3) { var x = Math.round(W2 + Math.cos(d * Math.PI / 180) * r * 2), yy = H - Math.round(Math.sin(d * Math.PI / 180) * r); if (g[yy] && g[yy][x] === ' ') g[yy][x] = '·'; }
          for (r = 0; r <= H; r++) { var x2 = Math.round(W2 + Math.cos(ang * Math.PI / 180) * r * 2), y2 = H - Math.round(Math.sin(ang * Math.PI / 180) * r); if (g[y2]) g[y2][x2] = '\u0002'; }
          blips.forEach(function (b) { if (Math.abs(b[0] - ang) < 25) { var xb = Math.round(W2 + Math.cos(b[0] * Math.PI / 180) * b[1] * 2), yb = H - Math.round(Math.sin(b[0] * Math.PI / 180) * b[1]); if (g[yb]) g[yb][xb] = '\u0003'; } });
          el.innerHTML = g.map(function (rw) { return esc(rw.join('')).replace(/\u0002/g, '<span class="c-acc">*</span>').replace(/\u0003/g, '<span class="c-ok">●</span>'); }).join('\n') + '\n' + C.dim('angle ' + lpad(ang, 3) + '° · Ctrl+C to stop');
          ang += 6 * dir; if (ang >= 180 || ang <= 0) dir = -dir;
        }, 60);
        return function () { clearInterval(t); };
      });
    });

    /* ============================================================ AVIATION */
    var PH = api.PHON, NUMS = ['Zero', 'One', 'Two', 'Tree', 'Four', 'Fife', 'Six', 'Seven', 'Eight', 'Niner'];
    def('spell', 'aviation', 'spell <text>', 'Spell out in the ICAO phonetic alphabet.', function (a, cx) {
      var t = (a.join(' ') || cx.stdin || '').toUpperCase();
      return esc(t.split('').map(function (c) { return c >= 'A' && c <= 'Z' ? PH[c.charCodeAt(0) - 65] : c >= '0' && c <= '9' ? NUMS[+c] : c === ' ' ? '/' : c === '-' ? 'dash' : c === '.' ? 'decimal' : ''; }).filter(Boolean).join(' '));
    }, { noglob: true, x: ['spell C-GKSN', 'spell 121.5'] });
    CMD.phonetic = CMD.spell;
    var WX = { RA: 'rain', SN: 'snow', DZ: 'drizzle', FG: 'fog', BR: 'mist', HZ: 'haze', TS: 'thunderstorm', SH: 'showers', FZ: 'freezing', GR: 'hail', GS: 'small hail', PL: 'ice pellets', SG: 'snow grains', IC: 'ice crystals', BL: 'blowing', DR: 'drifting', MI: 'shallow', BC: 'patches', PR: 'partial', FU: 'smoke', DU: 'dust', SA: 'sand', VC: 'in the vicinity', UP: 'unknown precip', SQ: 'squalls', FC: 'funnel cloud' };
    var CLD = { FEW: 'few', SCT: 'scattered', BKN: 'broken', OVC: 'overcast', VV: 'vertical visibility' };
    def('metar', 'aviation', 'metar <METAR text>', 'Decode a METAR weather report.', function (a, cx) {
      var raw = (a.join(' ') || cx.stdin || '').toUpperCase().replace(/=$/, '').trim(); need([raw].filter(Boolean), 1, 'metar CYYC 062300Z 27015G25KT 15SM FEW040 M05/M12 A2992');
      var toks = raw.split(/\s+/), out2 = [], i = 0;
      if (/^(METAR|SPECI)$/.test(toks[0])) out2.push(['type', toks[i++]]);
      if (/^[A-Z]{4}$/.test(toks[i])) out2.push(['station', toks[i++]]);
      var tm = (toks[i] || '').match(/^(\d{2})(\d{2})(\d{2})Z$/); if (tm) { out2.push(['time', 'day ' + tm[1] + ', ' + tm[2] + ':' + tm[3] + ' UTC']); i++; }
      if (toks[i] === 'AUTO' || toks[i] === 'COR') out2.push(['report', toks[i++] === 'AUTO' ? 'automated' : 'corrected']);
      for (; i < toks.length; i++) {
        var t = toks[i], m;
        if (t === 'RMK') { out2.push(['remarks', toks.slice(i + 1).join(' ')]); break; }
        if ((m = t.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) { out2.push(['wind', (m[1] === 'VRB' ? 'variable' : m[1] + '°') + ' at ' + +m[2] + ' ' + (m[4] === 'KT' ? 'kt' : 'm/s') + (m[3] ? ', gusting ' + +m[3] : '')]); continue; }
        if ((m = t.match(/^(\d{3})V(\d{3})$/))) { out2.push(['wind varies', m[1] + '° to ' + m[2] + '°']); continue; }
        if ((m = t.match(/^(M|P)?(\d+)?\s*(\d\/\d)?SM$/)) || (m = t.match(/^(\d+)SM$/))) { out2.push(['visibility', t.replace('SM', ' statute miles').replace(/^P/, 'more than ').replace(/^M/, 'less than ')]); continue; }
        if (/^\d$/.test(t) && /^\d\/\dSM$/.test(toks[i + 1] || '')) { out2.push(['visibility', t + ' ' + toks[++i].replace('SM', '') + ' statute miles']); continue; }
        if ((m = t.match(/^(\d{4})$/))) { out2.push(['visibility', m[1] === '9999' ? '10 km or more' : +m[1] + ' m']); continue; }
        if (t === 'CAVOK') { out2.push(['conditions', 'ceiling and visibility OK']); continue; }
        if (t === 'SKC' || t === 'CLR' || t === 'NSC') { out2.push(['sky', 'clear']); continue; }
        if ((m = t.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?$/))) { out2.push(['cloud', CLD[m[1]] + ' at ' + (+m[2] * 100).toLocaleString('en-CA') + ' ft' + (m[3] ? (m[3] === 'CB' ? ' (cumulonimbus)' : ' (towering cumulus)') : '') + (m[1] === 'BKN' || m[1] === 'OVC' || m[1] === 'VV' ? ' · ceiling' : '')]); continue; }
        if ((m = t.match(/^(M?\d{2})\/(M?\d{2})?$/))) { var tc = +m[1].replace('M', '-'), dc = m[2] ? +m[2].replace('M', '-') : null; out2.push(['temp / dew', tc + ' °C / ' + (dc == null ? '—' : dc + ' °C') + (dc != null ? ' · spread ' + (tc - dc) + '°' : '')]); continue; }
        if ((m = t.match(/^A(\d{4})$/))) { out2.push(['altimeter', (+m[1] / 100).toFixed(2) + ' inHg · ' + Math.round(+m[1] / 100 * 33.8639) + ' hPa']); continue; }
        if ((m = t.match(/^Q(\d{4})$/))) { out2.push(['altimeter', +m[1] + ' hPa · ' + (+m[1] / 33.8639).toFixed(2) + ' inHg']); continue; }
        if ((m = t.match(/^([+-]|VC)?((?:MI|BC|PR|DR|BL|SH|TS|FZ)?)((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)+)$/))) {
          var parts2 = []; if (m[1] === '-') parts2.push('light'); if (m[1] === '+') parts2.push('heavy');
          (m[2] + m[3]).match(/../g).forEach(function (c) { parts2.push(WX[c] || c); }); if (m[1] === 'VC') parts2.push('in the vicinity');
          out2.push(['weather', parts2.join(' ')]); continue;
        }
        out2.push(['?', t]);
      }
      return table(out2.map(function (r) { return [r[0], r[1]]; }));
    }, { noglob: true, x: ['metar CYYC 062300Z 27015G25KT 15SM FEW040 BKN120 M05/M12 A2992', 'metar KJFK 061751Z 31012KT 10SM -SN OVC015 M02/M05 A3001'] });
    def('isa', 'aviation', 'isa <pressure altitude ft>', 'International Standard Atmosphere at an altitude.', function (a) {
      var h = num(a[0] || 0, 'altitude'); if (h < -2000 || h > 36089) fail('isa: troposphere model, -2000 to 36089 ft');
      var T = 15 - .0019812 * h, P = 1013.25 * Math.pow(1 - 6.8756e-6 * h, 5.2559);
      return table([['temperature', T.toFixed(1) + ' °C'], ['pressure', P.toFixed(1) + ' hPa · ' + (P / 33.8639).toFixed(2) + ' inHg'], ['density ratio', (P / 1013.25 * 288.15 / (T + 273.15)).toFixed(3)]]);
    });
    def('da', 'aviation', 'da <elevation ft> <OAT °C> <altimeter inHg>', 'Pressure and density altitude (rule of thumb).', function (a) {
      need(a, 3, 'da 3557 25 29.92'); var el = num(a[0]), oat = num(a[1]), alt = num(a[2]);
      var pa = el + (29.92 - alt) * 1000, isaT = 15 - 2 * pa / 1000, daV = pa + 118.8 * (oat - isaT);
      return table([['pressure altitude', Math.round(pa).toLocaleString('en-CA') + ' ft'], ['ISA temp at PA', isaT.toFixed(1) + ' °C'], ['density altitude', Math.round(daV).toLocaleString('en-CA') + ' ft']]) + '\n' + C.dim('DA ≈ PA + 118.8 × (OAT − ISA). Planning aid only; use the POH.');
    });
    def('xwind', 'aviation', 'xwind <runway> <wind dir> <wind kt> [gust]', 'Headwind and crosswind components.', function (a) {
      need(a, 3, 'xwind 29 270 15 [25]'); var rw = num(a[0]), hdg = rw <= 36 ? rw * 10 : rw, wd = num(a[1]), ws = num(a[2]), g = a[3] ? num(a[3]) : null;
      var d = ((wd - hdg + 540) % 360 - 180) * Math.PI / 180;
      function comp(s) { return { h: s * Math.cos(d), x: s * Math.sin(d) }; }
      var c = comp(ws), r = [['angle off', Math.abs(Math.round(d * 180 / Math.PI)) + '°'], [c.h >= 0 ? 'headwind' : 'tailwind', Math.abs(c.h).toFixed(1) + ' kt'], ['crosswind', Math.abs(c.x).toFixed(1) + ' kt from the ' + (c.x >= 0 ? 'right' : 'left')]];
      if (g) { var cg = comp(g); r.push(['gust crosswind', Math.abs(cg.x).toFixed(1) + ' kt']); }
      return table(r);
    }, { x: ['xwind 29 270 15', 'xwind 17 220 12 22'] });
    def('conv', 'aviation', 'conv <value> <from> <to>', 'Unit converter (kt, kmh, mph, ms, ft, m, nm, km, mi, inhg, hpa, psi, lb, kg, c, f, gal, l).', function (a) {
      need(a, 3, 'conv 250 kt kmh'); var v = num(a[0]), f = a[1].toLowerCase(), t = a[2].toLowerCase();
      if ((f === 'c' || f === 'f') && (t === 'c' || t === 'f')) return C.acc((f === t ? v : f === 'c' ? v * 9 / 5 + 32 : (v - 32) * 5 / 9).toFixed(2) + ' °' + t.toUpperCase());
      var U = { kt: [1.852 / 3.6, 's'], kmh: [1 / 3.6, 's'], mph: [0.44704, 's'], ms: [1, 's'], ft: [0.3048, 'l'], m: [1, 'l'], nm: [1852, 'l'], km: [1000, 'l'], mi: [1609.344, 'l'], in: [0.0254, 'l'], inhg: [33.8639, 'p'], hpa: [1, 'p'], psi: [68.9476, 'p'], lb: [0.45359237, 'w'], kg: [1, 'w'], gal: [3.785411784, 'v'], l: [1, 'v'], usgal: [3.785411784, 'v'] };
      if (!U[f] || !U[t]) fail('conv: units are ' + Object.keys(U).join(', ') + ', c, f');
      if (U[f][1] !== U[t][1]) fail('conv: can\'t convert ' + f + ' to ' + t);
      return esc(v + ' ' + f + ' = ') + C.acc(nice(v * U[f][0] / U[t][0]) + ' ' + t);
    }, { x: ['conv 250 kt kmh', 'conv 29.92 inhg hpa', 'conv -40 c f'] });
    def('squawk', 'aviation', 'squawk [code]', 'Transponder codes and what they mean.', function (a) {
      var K = { '7500': 'unlawful interference (hijack)', '7600': 'radio communication failure', '7700': 'general emergency', '1200': 'VFR (North America)', '2000': 'entering SSR airspace without a code (ICAO)', '7000': 'VFR (many ICAO states)', '1000': 'IFR conspicuity / Mode S (some regions)' };
      if (!a[0]) return table(Object.keys(K).map(function (k) { return [k, K[k]]; }));
      if (!/^[0-7]{4}$/.test(a[0])) fail('squawk: codes are four octal digits (0–7)');
      return K[a[0]] ? C.acc(a[0]) + '  ' + esc(K[a[0]]) : C.dim(a[0] + ' is a discrete code assigned by ATC');
    });
    def('ata', 'aviation', 'ata [chapter]', 'ATA 100 chapter reference.', function (a) {
      var A = D.ata || [];
      if (a[0]) { var r = A.filter(function (x) { return x[0] === a[0]; })[0]; return r ? C.acc('ATA ' + r[0]) + '  ' + C.b(r[1]) + '\n' + esc(r[2]) : C.dim('chapter ' + a[0] + ' not in the quick reference'); }
      return table(A.map(function (r) { return [r[0], r[1], r[2]]; }), ['CH', 'SYSTEM', 'COVERS']);
    });
    def('zulu', 'aviation', 'zulu', 'Current UTC (Zulu) time.', function () { var d = new Date(); return C.acc(String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + 'Z') + C.dim('  ' + d.toUTCString()); });

    /* ============================================================ NETWORK */
    def('ping', 'network', 'ping <host> [count]', 'Round-trip time to a website (HTTPS).', function (a, cx) {
      need(a, 1, 'ping <host>'); var host = a[0].replace(/^https?:\/\//, '').replace(/\/.*$/, ''), n = clampI(parseInt(a[1], 10) || 4, 1, 10);
      if (!/^[\w.-]+\.[a-z]{2,}$/i.test(host)) fail('ping: give a host like github.com');
      var el = cx.live; if (el) { el.dataset.live = '1'; el.innerHTML = C.dim('PING ' + host + ' (https)'); }
      var times = [], k = 0, stopped = false;
      return longRun(function (done) {
        (function one() {
          if (stopped || k >= n) { if (el) el.innerHTML += '\n' + C.dim('--- ' + host + ' ---') + '\n' + times.length + ' ok / ' + n + ' sent' + (times.length ? ', avg ' + Math.round(times.reduce(function (x, y) { return x + y; }, 0) / times.length) + ' ms' : ''); done(); return; }
          var t0 = performance.now(); k++;
          fetch('https://' + host + '/favicon.ico?ksan=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).then(function () {
            var ms = Math.round(performance.now() - t0); times.push(ms); if (el) el.innerHTML += '\nreply from ' + esc(host) + ': seq=' + k + ' time=' + C.acc(ms + ' ms');
          }, function () { if (el) el.innerHTML += '\n' + C.err('seq=' + k + ' unreachable'); }).then(function () { scroll(); setTimeout(one, 600); });
        })();
        return function () { stopped = true; };
      });
    });
    def('online', 'network', 'online', 'Network status.', function () { var c = navigator.connection; return (navigator.onLine ? C.ok('online') : C.err('offline')) + (c && c.effectiveType ? C.dim(' · ' + c.effectiveType + (c.downlink ? ' · ~' + c.downlink + ' Mbps' : '')) : ''); });
    def('search', 'network', 'search <query>', 'Search the web in a new tab.', function (a) { need(a, 1, 'search <query>'); window.open('https://duckduckgo.com/?q=' + encodeURIComponent(a.join(' ')), '_blank', 'noopener'); return C.ok('opened search'); }, { noglob: true });
    def('wiki', 'network', 'wiki <topic>', 'Look something up on Wikipedia in a new tab.', function (a) { need(a, 1, 'wiki <topic>'); window.open('https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(a.join(' ')), '_blank', 'noopener'); return C.ok('opened Wikipedia'); }, { noglob: true });
    def('url', 'network', 'url <https://…>', 'Open a link in a new tab.', function (a) { need(a, 1, 'url <https://…>'); if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(a[0])) fail('url: only https:// links'); window.open(a[0], '_blank', 'noopener'); return C.ok('opened'); });

    /* ============================================================ FUN */
    def('fortune', 'fun', 'fortune', 'A working maxim.', function () { var M = D.maxims || ['Aviate, navigate, communicate.']; return C.acc('“') + esc(M[Math.floor(Math.random() * M.length)]) + C.acc('”'); });
    def('say', 'fun', 'say <text>', 'A paper plane says something.', function (a, cx) {
      var t = (a.join(' ') || cx.stdin || 'Cleared for takeoff.').slice(0, 60), w = t.length + 2;
      return esc(' ' + '_'.repeat(w) + '\n< ' + t + ' >\n ' + '‾'.repeat(w) + '\n    \\\n     \\   __\n      \\ \\  `-._\n         >==---=>\n        /_.-´´').replace(/&gt;==---=&gt;/, '<span class="c-acc">&gt;==---=&gt;</span>');
    }, { noglob: true });
    var FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
      '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110', '4': '101101111001001', '5': '111100110001110', '6': '011100110101010', '7': '111001010010010', '8': '010101010101010', '9': '010101011001110', ' ': '000000000000000', '-': '000000111000000', '.': '000000000000010', '!': '010010010000010', '?': '110001010000010' };
    def('banner', 'fun', 'banner <text>', 'Big block letters.', function (a) {
      need(a, 1, 'banner <text>'); var t = a.join(' ').toUpperCase().slice(0, 14), rows = ['', '', '', '', ''];
      t.split('').forEach(function (ch) { var g = FONT[ch] || FONT['?']; for (var r = 0; r < 5; r++) rows[r] += g.substr(r * 3, 3) + '0'; });
      return '<span class="t-banner">' + rows.map(function (r) { return '<span>' + r.split('').map(function (b) { return '<i class="' + (b === '1' ? 'on' : '') + '"></i>'; }).join('') + '</span>'; }).join('') + '</span>';
    }, { noglob: true, x: ['banner KSAN', 'banner 2026'] });
    def('fly', 'fun', 'fly', 'Watch a plane take off.', function (a, cx) {
      var el = cx.live; if (!el) fail('fly: needs a terminal'); el.dataset.live = '1';
      var plane = ['  __|__', '--o--o--', ''], w = 60, x = 0, y = 4;
      return longRun(function (done) {
        var t = setInterval(function () {
          var rows = ['', '', '', '', '', ''];
          var yy = Math.max(0, y - Math.max(0, Math.floor((x - 22) / 7)));
          rows[yy] = ' '.repeat(x) + '<span class="c-acc">' + esc('__/\\__') + '</span>';
          rows[Math.min(5, yy + 1)] += ' '.repeat(x) + esc('  ‾‾  ');
          el.innerHTML = rows.join('\n') + '\n' + C.dim('═'.repeat(30) + ' runway ' + '═'.repeat(22));
          x += 2; if (x > w) { clearInterval(t); el.innerHTML += '\n' + C.ok('positive rate, gear up.'); done(); }
        }, 70);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    });
    def('matrix', 'fun', 'matrix', 'Digital rain over the terminal (any key to stop).', function () {
      var cv = document.createElement('canvas'); cv.className = 'term-matrix'; term.appendChild(cv);
      var r = term.getBoundingClientRect(); cv.width = r.width; cv.height = r.height;
      var cx2 = cv.getContext('2d'), cols = Math.floor(r.width / 14), drops = new Array(cols).fill(0).map(function () { return Math.random() * -40; }), chars = '01ABCDEF▲▼◆KSAN';
      return longRun(function (done) {
        var t = setInterval(function () {
          cx2.fillStyle = 'rgba(15,17,20,.18)'; cx2.fillRect(0, 0, cv.width, cv.height); cx2.fillStyle = '#ff6a26'; cx2.font = '13px Geist Mono, monospace';
          drops.forEach(function (y, i) { cx2.fillText(chars[Math.floor(Math.random() * chars.length)], i * 14, y * 16); drops[i] = y * 16 > cv.height && Math.random() > .97 ? 0 : y + 1; });
        }, 50);
        function stop() { clearInterval(t); cv.remove(); document.removeEventListener('keydown', k); }
        function k() { stop(); busy = null; done(); }
        setTimeout(function () { document.addEventListener('keydown', k); }, 200);
        return stop;
      }).then(function () { input.focus(); return null; });
    });
    def('coin', 'fun', 'coin', 'Flip a coin.', function () { return Math.random() < .5 ? C.acc('heads') : C.acc('tails'); });
    def('dice', 'fun', 'dice [NdS]', 'Roll dice, e.g. dice 2d6.', function (a) {
      var m = (a[0] || '1d6').match(/^(\d{1,2})d(\d{1,3})$/i); if (!m) fail('usage: dice 2d6');
      var rolls = []; for (var k = 0; k < +m[1]; k++) rolls.push(1 + Math.floor(Math.random() * +m[2]));
      return esc(rolls.join(' + ')) + ' = ' + C.acc(rolls.reduce(function (x, y) { return x + y; }, 0));
    });
    def('joke', 'fun', 'joke', 'A hangar joke.', function () {
      var J = ['The alternator called in sick. Turns out it was just run down.', 'Why did the servo break up with the pot? It needed more feedback.', 'A resistor walks into a bar. The bartender says, "We don\'t serve your kind." The resistor says, "That\'s OK, I wasn\'t going to conduct myself well anyway."',
        'Squawk 7600? Sorry, I didn\'t catch that.', 'My multimeter and I have a very close relationship. It\'s continuous.', 'The 328i doesn\'t leak oil. It marks its territory.'];
      return esc(J[Math.floor(Math.random() * J.length)]);
    });
    def('ascii', 'fun', 'ascii', 'Printable ASCII table.', function () { var s = ''; for (var k = 32; k < 127; k++) { s += C.dim(lpad(k, 3)) + ' ' + esc(String.fromCharCode(k)) + ((k - 31) % 8 ? '   ' : '\n'); } return s; });

    /* ============================================================ eBANK (terminal-only) */
    function money(v) { return (v < 0 ? '-' : '') + 'CA$' + Math.abs(v).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function ebankIncomeIn(days) {
      var B = store('ksan.ebank'); if (!B || !B.income) return [];
      return window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, days) : [];
    }
    def('ebank', 'productivity', 'ebank [summary|next|accounts]', 'Open the eBank (terminal-only), or print a summary.', function (a) {
      var B = store('ksan.ebank');
      if (!a[0]) { api.openApp('ebank'); return C.ok('eBank opened') + C.dim(' · data stays in this browser only'); }
      if (!B) return C.dim('eBank is empty. Run `ebank` to set it up.');
      var acc = B.accounts || [];
      if (a[0] === 'accounts') return acc.length ? table(acc.map(function (x) { return [x.name, x.type, x.last4 ? '•••• ' + x.last4 : '', money(+x.balance || 0) + (x.type === 'credit' && x.limit ? ' / ' + money(+x.limit) : '')]; }), ['ACCOUNT', 'TYPE', 'CARD', 'BALANCE']) : C.dim('no accounts');
      if (a[0] === 'next') { var n = ebankIncomeIn(60); return n.length ? n.slice(0, 8).map(function (x) { return C.dim(x.date) + '  ' + pad(x.label, 18) + C.ok(money(x.amount)); }).join('\n') : C.dim('no expected income in the next 60 days'); }
      var cash = acc.filter(function (x) { return x.type !== 'credit'; }).reduce(function (s, x) { return s + (+x.balance || 0); }, 0);
      var debt = acc.filter(function (x) { return x.type === 'credit'; }).reduce(function (s, x) { return s + (+x.balance || 0); }, 0);
      var nx = ebankIncomeIn(60)[0];
      return table([['cash & savings', money(cash)], ['credit owing', money(debt)], ['net', money(cash - debt)], ['next money in', nx ? nx.date + ' · ' + nx.label + ' · ' + money(nx.amount) : '—']]);
    });
