
  /* =====================================================================
     KSAN 3 — everyday apps. All of them read and write through K (core).
     ===================================================================== */
  var PRIO = [['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
  function dueLabel(d) {
    if (!d) return ''; var n = Math.round((parseDay(d) - parseDay(today())) / 864e5);
    return n < 0 ? Math.abs(n) + 'd overdue' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 7 ? 'in ' + n + 'd' : d;
  }
  function appShell(cls, tools, main) { return '<div class="kapp ' + (cls || '') + '">' + (tools ? '<div class="ktool">' + tools + '</div>' : '') + '<div class="kmain">' + main + '</div></div>'; }

  /* ---------- Tasks & Reminders ---------- */
  app({ id: 'tasks', title: 'Tasks & Reminders', file: 'tasks.app', icon: 'check', w: 640, h: 560, cat: 'Productivity', keys: 'todo to-do checklist reminders due dates priority',
    onArg: function (body, arg) { if (arg === 'reminders') { var b = $('[data-tab="2"]', body); if (b) b.click(); } },
    render: function (body, arg) {
      var view = arg === 'reminders' ? 2 : 0, q = '';
      var t = tabs(body, ['Today', 'All tasks', 'Reminders'], function (i) { view = i; draw(); });
      body.innerHTML = appShell('k-tasks', t.html + '<input class="input ksearch" data-q placeholder="Filter…" aria-label="Filter tasks" maxlength="40">', '<div data-v></div>');
      var v = $('[data-v]', body);
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 40).toLowerCase(); draw(); });
      function taskRow(x) {
        var dl = dueLabel(x.due), over = x.due && x.due < today() && !x.done, P = x.project ? K.proj.get(x.project) : null, V = x.vehicle ? K.garage.get(x.vehicle) : null;
        return '<li class="krow' + (x.done ? ' done' : '') + '"><label class="kcheck"><input type="checkbox" data-done="' + x.id + '"' + (x.done ? ' checked' : '') + '><span></span></label>' +
          '<span class="pdot p-' + esc(x.prio || 'normal') + '" title="' + esc(x.prio || 'normal') + ' priority"></span><div class="kgrow"><b>' + esc(x.text) + '</b><small>' +
          [dl ? '<span class="' + (over ? 'k-bad' : '') + '">' + esc(dl) + '</span>' : '', P ? esc(P.name) : '', V ? esc(V.model) : ''].filter(Boolean).join(' · ') + '</small></div>' +
          '<button class="icon-btn" type="button" data-del="' + x.id + '" aria-label="Delete task">' + icon('trash') + '</button></li>';
      }
      function draw() {
        if (view === 2) return drawRem();
        var list = tasks.filter(function (x) { return !q || x.text.toLowerCase().indexOf(q) > -1; }), t0 = today();
        if (view === 0) list = list.filter(function (x) { return !x.done && (!x.due || x.due <= t0) || (x.done && x.doneAt && x.doneAt > Date.now() - 864e5); });
        list = list.slice().sort(function (a, b) { if (a.done !== b.done) return a.done ? 1 : -1; var pa = { high: 0, normal: 1, low: 2 }; if ((a.due || 'z') !== (b.due || 'z')) return (a.due || 'z') < (b.due || 'z') ? -1 : 1; return pa[a.prio || 'normal'] - pa[b.prio || 'normal']; });
        var open = tasks.filter(function (x) { return !x.done; }).length, over = tasks.filter(function (x) { return !x.done && x.due && x.due < t0; }).length;
        v.innerHTML = '<form class="kadd" data-add novalidate><input class="input" name="text" maxlength="160" placeholder="Add a task…" aria-label="Task" required>' +
          '<input class="input" type="date" name="due" aria-label="Due date"' + (view === 0 ? ' value="' + t0 + '"' : '') + '><select class="input" name="prio" aria-label="Priority">' + K.ui.opts(PRIO, 'normal') + '</select>' +
          '<select class="input" name="project" aria-label="Project">' + K.ui.projectOpts('') + '</select><button class="btn primary" type="submit">Add</button></form>' +
          '<p class="kmeta">' + open + ' open' + (over ? ' · <span class="k-bad">' + over + ' overdue</span>' : '') + ' · ' + tasks.filter(function (x) { return x.done; }).length + ' done' +
          (tasks.some(function (x) { return x.done; }) ? ' · <button class="linkbtn" type="button" data-clear>clear completed</button>' : '') + '</p>' +
          (list.length ? '<ul class="klist">' + list.map(taskRow).join('') + '</ul>' : empty(view === 0 ? 'Nothing due today. Add a task, or switch to All tasks.' : 'No tasks yet.'));
        $('[data-add]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this; if (!K.tasks.add({ text: f.text.value, due: f.due.value, prio: f.prio.value, project: f.project.value })) { f.text.focus(); return; } draw(); $('[data-add] [name=text]', v).focus(); });
        $$('[data-done]', v).forEach(function (c) { c.addEventListener('change', function () { K.tasks.update(c.dataset.done, { done: c.checked }); }); });
        $$('[data-del]', v).forEach(function (b) { b.addEventListener('click', function () { K.tasks.remove(b.dataset.del); }); });
        var cl = $('[data-clear]', v); if (cl) cl.addEventListener('click', function () { tasks.filter(function (x) { return x.done; }).forEach(function (x) { K.tasks.remove(x.id); }); });
      }
      function drawRem() {
        var d = new Date(Date.now() + 36e5), def = ymd(d) + 'T' + pad(d.getHours()) + ':00';
        var up = K.rem.all().filter(function (r) { return !r.done && (!q || r.text.toLowerCase().indexOf(q) > -1); }), past = K.rem.all().filter(function (r) { return r.done; }).slice(-8).reverse();
        v.innerHTML = '<form class="kadd" data-radd novalidate><input class="input" name="text" maxlength="120" placeholder="Remind me to…" aria-label="Reminder" required><input class="input" type="datetime-local" name="at" value="' + def + '" aria-label="When">' +
          '<select class="input" name="rep" aria-label="Repeat">' + K.ui.opts([['none', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], 'none') + '</select><button class="btn primary" type="submit">Set</button></form>' +
          '<p class="kmeta">Reminders appear as notifications while KSAN is open' + (S.dnd ? ' · <span class="k-warn">Do Not Disturb is on: they go to the notification centre silently</span>' : '') + '.</p>' +
          (up.length ? '<ul class="klist">' + up.map(function (r) { return '<li class="krow">' + icon('bell') + '<div class="kgrow"><b>' + esc(r.text) + '</b><small>' + esc(r.at.replace('T', ' · ')) + (r.repeat !== 'none' ? ' · repeats ' + r.repeat : '') + '</small></div><button class="btn small" type="button" data-rdone="' + r.id + '">Done</button><button class="icon-btn" type="button" data-rdel="' + r.id + '" aria-label="Delete reminder">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No upcoming reminders.')) +
          (past.length ? '<h4 class="ksub">Recently done</h4><ul class="klist dim">' + past.map(function (r) { return '<li class="krow done">' + icon('check') + '<div class="kgrow"><b>' + esc(r.text) + '</b><small>' + esc(r.at.replace('T', ' · ')) + '</small></div><button class="icon-btn" type="button" data-rdel="' + r.id + '" aria-label="Delete">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : '');
        $('[data-radd]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this; if (!K.rem.add(f.text.value, f.at.value, f.rep.value)) { f.text.focus(); return; } drawRem(); });
        $$('[data-rdone]', v).forEach(function (b) { b.addEventListener('click', function () { K.rem.done(b.dataset.rdone); }); });
        $$('[data-rdel]', v).forEach(function (b) { b.addEventListener('click', function () { K.rem.remove(b.dataset.rdel); }); });
      }
      t.bind(); if (view === 2) $('[data-tab="2"]', body).click();
      lifetime(body, 'tasks', draw); lifetime(body, 'reminders', function () { if (view === 2) drawRem(); });
    } });

  /* ---------- Calculator ---------- */
  function calcEval(src, deg) {
    var s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi'), i = 0;
    var FN = { sin: function (x) { return Math.sin(deg ? x * Math.PI / 180 : x); }, cos: function (x) { return Math.cos(deg ? x * Math.PI / 180 : x); }, tan: function (x) { return Math.tan(deg ? x * Math.PI / 180 : x); },
      asin: function (x) { var r = Math.asin(x); return deg ? r * 180 / Math.PI : r; }, acos: function (x) { var r = Math.acos(x); return deg ? r * 180 / Math.PI : r; }, atan: function (x) { var r = Math.atan(x); return deg ? r * 180 / Math.PI : r; },
      sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, log: Math.log10, abs: Math.abs, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil };
    function ws() { while (s[i] === ' ') i++; }
    function num() {
      ws(); var m = s.slice(i).match(/^(0x[0-9a-f]+|0b[01]+|\d*\.?\d+(e[+-]?\d+)?)([kmgunpµ])?/i);
      if (m) { i += m[0].length; var v = /^0x/i.test(m[1]) ? parseInt(m[1], 16) : /^0b/i.test(m[1]) ? parseInt(m[1].slice(2), 2) : parseFloat(m[1]); var sfx = { k: 1e3, M: 1e6, G: 1e9, m: 1e-3, u: 1e-6, µ: 1e-6, n: 1e-9, p: 1e-12 }; return m[3] ? v * (sfx[m[3]] || 1) : v; }
      var w = s.slice(i).match(/^[a-z]+/i);
      if (w) {
        var name = w[0].toLowerCase(); i += w[0].length;
        if (name === 'pi') return Math.PI; if (name === 'e') return Math.E; if (name === 'ans') return calcEval.ans || 0;
        if (FN[name]) { ws(); if (s[i] !== '(') throw new Error(name + ' needs ( )'); i++; var a = expr(); ws(); if (s[i] !== ')') throw new Error('missing )'); i++; return FN[name](a); }
        throw new Error('unknown: ' + name);
      }
      if (s[i] === '(') { i++; var v2 = expr(); ws(); if (s[i] !== ')') throw new Error('missing )'); i++; return v2; }
      throw new Error('unexpected ' + (s[i] || 'end'));
    }
    function post() { var v = num(); ws(); while (s[i] === '!' || s[i] === '%') { if (s[i] === '!') { if (v < 0 || v > 170 || v % 1) throw new Error('bad factorial'); var f = 1; for (var k = 2; k <= v; k++) f *= k; v = f; } else v = v / 100; i++; ws(); } return v; }
    function unary() { ws(); if (s[i] === '-') { i++; return -unary(); } if (s[i] === '+') { i++; return unary(); } return post(); }
    function power() { var b = unary(); ws(); if (s[i] === '^') { i++; return Math.pow(b, power()); } return b; }
    function term() { var v = power(); for (;;) { ws(); var c = s[i]; if (c === '*' || c === '/') { i++; var r = power(); v = c === '*' ? v * r : v / r; } else if (c === '(' || /[a-z]/i.test(c || '')) v = v * power(); else return v; } }
    function expr() { var v = term(); for (;;) { ws(); var c = s[i]; if (c === '+' || c === '-') { i++; var r = term(); v = c === '+' ? v + r : v - r; } else return v; } }
    var out = expr(); ws(); if (i < s.length) throw new Error('unexpected ' + s[i]);
    if (!isFinite(out)) throw new Error('not a finite number');
    return out;
  }
  function calcFmt(v) { if (Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-9 && v !== 0)) return v.toExponential(8).replace(/\.?0+e/, 'e'); return String(+v.toPrecision(14)); }
  app({ id: 'calculator', title: 'Calculator', file: 'calc.app', icon: 'calc', w: 380, h: 560, cat: 'Utilities', keys: 'math scientific programmer hex binary arithmetic',
    render: function (body) {
      var mode = 0, deg = true, expr = '', hist = store('ksan.calc') || [];
      var t = tabs(body, ['Standard', 'Scientific', 'Programmer'], function (i) { mode = i; drawKeys(); });
      body.innerHTML = '<div class="kcalc"><div class="ktool">' + t.html + '</div><div class="kc-disp"><div class="kc-expr" data-ex aria-live="polite"></div><input class="kc-in" data-in aria-label="Expression" autocomplete="off" spellcheck="false"><div class="kc-prog" data-prog></div></div><div class="kc-keys" data-keys></div><ul class="kc-hist" data-hist aria-label="History"></ul></div>';
      var inp = $('[data-in]', body), ex = $('[data-ex]', body);
      var KEYS = [
        ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '='],
        ['deg', 'sin', 'cos', 'tan', 'π', 'asin', 'acos', 'atan', '^', '√', 'ln', 'log', '!', 'e', '%', 'ans', 'C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '='],
        ['C', '(', ')', '÷', 'A', 'B', 'C', '0x', 'D', 'E', 'F', '0b', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '⌫', '0', '.', '='],
      ];
      function drawKeys() {
        $('[data-keys]', body).className = 'kc-keys m' + mode;
        $('[data-keys]', body).innerHTML = KEYS[mode].map(function (k, i) { var lab = k === 'deg' ? (deg ? 'deg' : 'rad') : k; return '<button type="button" data-k="' + esc(k) + '" class="' + (k === '=' ? 'eq' : /^[÷×−+^]$/.test(k) ? 'op' : /^[0-9.]$/.test(k) ? 'n' : 'f') + (mode === 2 && k === 'C' && i > 3 ? ' hexc' : '') + '">' + esc(lab) + '</button>'; }).join('');
        $$('[data-k]', body).forEach(function (b, i) { b.addEventListener('click', function () { press(b.dataset.k, mode === 2 && b.dataset.k === 'C' && i > 3); inp.focus(); }); });
        prog();
      }
      function prog() {
        var p = $('[data-prog]', body); if (mode !== 2) { p.innerHTML = ''; return; }
        var v; try { v = Math.trunc(calcEval(inp.value || '0', deg)); } catch (e) { p.innerHTML = ''; return; }
        p.innerHTML = ['HEX ' + (v < 0 ? '-' : '') + Math.abs(v).toString(16).toUpperCase(), 'DEC ' + v, 'OCT ' + (v < 0 ? '-' : '') + Math.abs(v).toString(8), 'BIN ' + (v < 0 ? '-' : '') + Math.abs(v).toString(2).replace(/\B(?=(\d{4})+(?!\d))/g, ' ')].map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
      }
      function press(k, hexC) {
        if (k === 'C' && !hexC) { inp.value = ''; ex.textContent = ''; }
        else if (k === '=') run();
        else if (k === '⌫') inp.value = inp.value.slice(0, -1);
        else if (k === 'deg') { deg = !deg; drawKeys(); }
        else if (k === '±') inp.value = inp.value ? (/^-\(.*\)$/.test(inp.value) ? inp.value.slice(2, -1) : '-(' + inp.value + ')') : '-';
        else if (k === '√') inp.value += 'sqrt(';
        else if (/^(sin|cos|tan|asin|acos|atan|ln|log)$/.test(k)) inp.value += k + '(';
        else inp.value += k;
        prog();
      }
      function run() {
        var src = inp.value.trim(); if (!src) return;
        try { var v = calcEval(src, deg); calcEval.ans = v; ex.textContent = src + ' ='; inp.value = calcFmt(v); hist.unshift({ e: src, r: calcFmt(v) }); hist = hist.slice(0, 30); store('ksan.calc', hist); drawHist(); }
        catch (e) { ex.textContent = e.message; ex.classList.add('err'); setTimeout(function () { ex.classList.remove('err'); }, 1200); }
        prog();
      }
      function drawHist() {
        $('[data-hist]', body).innerHTML = hist.map(function (h, i) { return '<li><button type="button" data-h="' + i + '"><span>' + esc(h.e) + '</span><b>' + esc(h.r) + '</b></button></li>'; }).join('') || '<li class="kmeta">History appears here.</li>';
        $$('[data-h]', body).forEach(function (b) { b.addEventListener('click', function () { inp.value = hist[+b.dataset.h].r; inp.focus(); prog(); }); });
      }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); run(); } else if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; ex.textContent = ''; } });
      inp.addEventListener('input', prog);
      t.bind(); drawHist(); setTimeout(function () { inp.focus(); }, 50);
    } });

  /* ---------- Clock: world clock, alarms, stopwatch, timer ---------- */
  app({ id: 'clock', title: 'Clock', file: 'clock.app', icon: 'clock', w: 520, h: 500, cat: 'Utilities', keys: 'world time zones alarm stopwatch timer utc zulu',
    render: function (body) {
      var view = 0, sw = { run: false, t0: 0, acc: 0, laps: [] }, tm = { end: 0, left: 0, run: false, total: 0 }, iv = null;
      var t = tabs(body, ['World', 'Alarms', 'Stopwatch', 'Timer'], function (i) { view = i; draw(); });
      body.innerHTML = appShell('k-clock', t.html, '<div data-v></div>');
      var v = $('[data-v]', body), C = K.clock.data;
      var ZONES = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : ['UTC', 'America/Edmonton', 'America/Vancouver', 'America/Toronto', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Dubai', 'Asia/Tokyo', 'Australia/Sydney']);
      function fmtT(ms, cs) { var h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60, c = Math.floor(ms / 10) % 100; return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s) + (cs ? '.' + pad(c) : ''); }
      function draw() {
        clearInterval(iv);
        if (view === 0) {
          v.innerHTML = '<ul class="kzones" data-z></ul><form class="kadd" data-za><input class="input" list="kz-list" name="z" placeholder="Add a time zone, e.g. Asia/Dubai" aria-label="Time zone" maxlength="40"><datalist id="kz-list">' + ZONES.map(function (z) { return '<option value="' + esc(z) + '">'; }).join('') + '</datalist><button class="btn" type="submit">Add</button></form>';
          var tickZ = function () {
            var now = new Date(), hereOff = -now.getTimezoneOffset();
            $('[data-z]', v).innerHTML = C.zones.map(function (z, i) {
              var s, d, off; try { s = now.toLocaleTimeString('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', second: '2-digit' }); d = now.toLocaleDateString('en-CA', { timeZone: z, weekday: 'short', month: 'short', day: 'numeric' });
                var parts = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(now).filter(function (p) { return p.type === 'timeZoneName'; })[0]; off = parts ? parts.value : ''; } catch (e) { return ''; }
              return '<li><div><b>' + esc(z.split('/').pop().replace(/_/g, ' ')) + '</b><small>' + esc(d + ' · ' + off) + '</small></div><span class="kz-t">' + esc(s) + '</span><button class="icon-btn" type="button" data-zr="' + i + '" aria-label="Remove ' + esc(z) + '">' + icon('trash') + '</button></li>';
            }).join('');
            $$('[data-zr]', v).forEach(function (b) { b.addEventListener('click', function () { C.zones.splice(+b.dataset.zr, 1); K.clock.save(); tickZ(); }); });
          };
          tickZ(); iv = setInterval(function () { if (!body.isConnected) return clearInterval(iv); tickZ(); }, 1000);
          $('[data-za]', v).addEventListener('submit', function (e) { e.preventDefault(); var z = clean(this.z.value, 40); try { new Intl.DateTimeFormat('en', { timeZone: z }); } catch (er) { this.z.setCustomValidity('Unknown time zone'); this.z.reportValidity(); this.z.setCustomValidity(''); return; } if (C.zones.indexOf(z) < 0) C.zones.push(z); K.clock.save(); draw(); });
        } else if (view === 1) {
          var DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
          v.innerHTML = '<form class="kadd" data-aa><input class="input" type="time" name="time" required aria-label="Alarm time" value="07:00"><input class="input" name="label" placeholder="Label" maxlength="40" aria-label="Label"><div class="kdays">' + DAYS.map(function (d, i) { return '<label><input type="checkbox" name="d" value="' + i + '"><span>' + d + '</span></label>'; }).join('') + '</div><button class="btn primary" type="submit">Add alarm</button></form>' +
            '<p class="kmeta">Alarms ring while KSAN is open. No days ticked means every day.</p>' +
            (C.alarms.length ? '<ul class="klist">' + C.alarms.map(function (a, i) { return '<li class="krow' + (a.on ? '' : ' done') + '"><span class="kz-t">' + esc(a.time) + '</span><div class="kgrow"><b>' + esc(a.label || 'Alarm') + '</b><small>' + (a.days && a.days.length ? a.days.map(function (d) { return DAYS[d]; }).join(' ') : 'Every day') + '</small></div><label class="switch"><input type="checkbox" data-ao="' + i + '"' + (a.on ? ' checked' : '') + '><span></span></label><button class="icon-btn" type="button" data-ad="' + i + '" aria-label="Delete alarm">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No alarms.'));
          $('[data-aa]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, days = $$('[name=d]:checked', f).map(function (c) { return +c.value; }); if (!f.time.value) return; C.alarms.push({ id: uid(), time: f.time.value, label: clean(f.label.value, 40), days: days, on: true }); K.clock.save(); K.log('clock', 'Alarm set for ' + f.time.value, 'clock'); draw(); });
          $$('[data-ao]', v).forEach(function (c) { c.addEventListener('change', function () { C.alarms[+c.dataset.ao].on = c.checked; K.clock.save(); draw(); }); });
          $$('[data-ad]', v).forEach(function (b) { b.addEventListener('click', function () { C.alarms.splice(+b.dataset.ad, 1); K.clock.save(); draw(); }); });
        } else if (view === 2) {
          v.innerHTML = '<div class="kbig" data-sw>00:00.00</div><div class="actions kcenter"><button class="btn primary" type="button" data-ss>' + (sw.run ? 'Stop' : 'Start') + '</button><button class="btn" type="button" data-sl>' + (sw.run ? 'Lap' : 'Reset') + '</button></div><ol class="klaps" data-laps></ol>';
          var el = function () { return sw.acc + (sw.run ? Date.now() - sw.t0 : 0); };
          var paint = function () { $('[data-sw]', v).textContent = fmtT(el(), true); $('[data-laps]', v).innerHTML = sw.laps.map(function (l, i) { return '<li><span>Lap ' + (sw.laps.length - i) + '</span><b>' + fmtT(l, true) + '</b></li>'; }).join(''); };
          paint(); iv = setInterval(function () { if (!body.isConnected) return clearInterval(iv); if (sw.run) paint(); }, 40);
          $('[data-ss]', v).addEventListener('click', function () { if (sw.run) { sw.acc = el(); sw.run = false; } else { sw.t0 = Date.now(); sw.run = true; } draw(); });
          $('[data-sl]', v).addEventListener('click', function () { if (sw.run) { var tot = el(), prev = sw.laps.reduce(function (a, x) { return a + x; }, 0); sw.laps.unshift(tot - prev); paint(); } else { sw.acc = 0; sw.laps = []; paint(); } });
        } else {
          v.innerHTML = '<div class="kbig" data-tm>' + fmtT(tm.run ? tm.end - Date.now() : tm.left || 300000) + '</div>' +
            (tm.run || tm.left ? '' : '<form class="kadd kcenter" data-tf><input class="input" type="number" name="m" min="0" max="600" value="5" aria-label="Minutes"> min <input class="input" type="number" name="s" min="0" max="59" value="0" aria-label="Seconds"> s</form><div class="kpresets">' + [1, 3, 5, 10, 15, 25, 45].map(function (m) { return '<button class="btn small" type="button" data-pm="' + m + '">' + m + ' min</button>'; }).join('') + '</div>') +
            '<div class="actions kcenter"><button class="btn primary" type="button" data-ts>' + (tm.run ? 'Pause' : tm.left ? 'Resume' : 'Start') + '</button>' + (tm.run || tm.left ? '<button class="btn" type="button" data-tr>Reset</button>' : '') + '</div>';
          var paintT = function () { var left = tm.run ? tm.end - Date.now() : tm.left; if (tm.run && left <= 0) { tm.run = false; tm.left = 0; notify('Timer done', fmtT(tm.total) + ' timer finished', 'clock', 'clock'); K.chime(); draw(); return; } var e = $('[data-tm]', v); if (e && (tm.run || tm.left)) e.textContent = fmtT(Math.max(0, left)); };
          iv = setInterval(function () { if (!body.isConnected && !tm.run) return clearInterval(iv); paintT(); }, 200);
          $$('[data-pm]', v).forEach(function (b) { b.addEventListener('click', function () { var f = $('[data-tf]', v); f.m.value = b.dataset.pm; f.s.value = 0; }); });
          $('[data-ts]', v).addEventListener('click', function () {
            if (tm.run) { tm.left = tm.end - Date.now(); tm.run = false; }
            else if (tm.left) { tm.end = Date.now() + tm.left; tm.run = true; }
            else { var f = $('[data-tf]', v), ms = ((+f.m.value || 0) * 60 + (+f.s.value || 0)) * 1000; if (!(ms > 0)) return; tm.total = ms; tm.end = Date.now() + ms; tm.run = true; }
            draw();
          });
          var tr = $('[data-tr]', v); if (tr) tr.addEventListener('click', function () { tm.run = false; tm.left = 0; draw(); });
        }
      }
      t.bind();
    } });

  /* ---------- Contacts ---------- */
  app({ id: 'contacts', title: 'Contacts', file: 'contacts.app', icon: 'user', w: 680, h: 500, flush: true, cat: 'Productivity', keys: 'people address book phone email instructors',
    onArg: function (body, arg) { if (body._pick) body._pick(arg); },
    render: function (body, arg) {
      var sel = arg || null, q = '', editing = false;
      body.innerHTML = '<div class="ksplit"><aside class="kside"><div class="ktool"><input class="input ksearch" data-q placeholder="Search contacts" aria-label="Search contacts" maxlength="40"><button class="btn small primary" type="button" data-new>New</button></div><ul class="knav" data-list></ul><div class="ktool foot"><button class="btn small" type="button" data-vcf>Export vCard</button></div></aside><section class="kdetail" data-d></section></div>';
      var listEl = $('[data-list]', body), d = $('[data-d]', body);
      function all() { return K.contacts.all().slice().sort(function (a, b) { return a.name.localeCompare(b.name); }); }
      function drawList() {
        var l = all().filter(function (c) { return !q || [c.name, c.org, c.role, c.tags, c.email, c.phone].join(' ').toLowerCase().indexOf(q) > -1; });
        listEl.innerHTML = l.map(function (c) { return '<li><button type="button" data-c="' + c.id + '" aria-current="' + (c.id === sel) + '"><span class="kav">' + esc((c.name || '?').charAt(0).toUpperCase()) + '</span><span><b>' + esc(c.name) + '</b><small>' + esc([c.role, c.org].filter(Boolean).join(' · ')) + '</small></span></button></li>'; }).join('') || '<li class="kmeta">' + (q ? 'No matches.' : 'No contacts yet.') + '</li>';
        $$('[data-c]', listEl).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.c; editing = false; drawList(); drawD(); }); });
      }
      function drawD() {
        var c = K.contacts.all().filter(function (x) { return x.id === sel; })[0];
        if (editing || (!c && sel === 'new')) {
          c = c || {}; d.innerHTML = '<form class="kform" data-f novalidate><h3>' + (c.id ? 'Edit contact' : 'New contact') + '</h3>' +
            K.ui.field('Name', '<input class="input" name="name" required maxlength="80" value="' + esc(c.name || '') + '">') + '<div class="k2">' + K.ui.field('Role', '<input class="input" name="role" maxlength="60" value="' + esc(c.role || '') + '">') + K.ui.field('Organisation', '<input class="input" name="org" maxlength="60" value="' + esc(c.org || '') + '">') + '</div>' +
            '<div class="k2">' + K.ui.field('Phone', '<input class="input" name="phone" type="tel" maxlength="30" value="' + esc(c.phone || '') + '">') + K.ui.field('Email', '<input class="input" name="email" type="email" maxlength="80" value="' + esc(c.email || '') + '">') + '</div>' +
            K.ui.field('Tags', '<input class="input" name="tags" maxlength="80" placeholder="school, mechanic, parts" value="' + esc(c.tags || '') + '">') + K.ui.field('Notes', '<textarea class="input" name="notes" rows="4" maxlength="1000">' + esc(c.notes || '') + '</textarea>') +
            '<div class="actions"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>';
          $('[data-f]', d).addEventListener('submit', function (e) {
            e.preventDefault(); var f = this, o = { name: clean(f.name.value, 80), role: clean(f.role.value, 60), org: clean(f.org.value, 60), phone: clean(f.phone.value, 30), email: clean(f.email.value, 80), tags: clean(f.tags.value, 80), notes: String(f.notes.value).slice(0, 1000) };
            if (!o.name) { f.name.focus(); return; } if (o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) { f.email.setCustomValidity('Check the email address'); f.email.reportValidity(); f.email.setCustomValidity(''); return; }
            if (c.id) K.contacts.update(c.id, o); else { c = K.contacts.add(o); K.log('contacts', 'Added contact ' + o.name, 'about'); } sel = c.id; editing = false; drawList(); drawD();
          });
          $('[data-cancel]', d).addEventListener('click', function () { editing = false; if (sel === 'new') sel = null; drawD(); });
          $('[name=name]', d).focus(); return;
        }
        if (!c) { d.innerHTML = '<div class="kempty">' + icon('about') + '<b>' + (K.contacts.all().length ? 'Pick a contact' : 'Your address book is empty') + '</b><p>Keep instructors, mechanics, parts suppliers and classmates in one place. Search finds them from anywhere with Ctrl K.</p></div>'; return; }
        d.innerHTML = '<div class="kcard-h"><span class="kav big">' + esc(c.name.charAt(0).toUpperCase()) + '</span><div><h3>' + esc(c.name) + '</h3><p class="muted">' + esc([c.role, c.org].filter(Boolean).join(' · ')) + '</p></div></div>' +
          '<dl class="kdl">' + (c.phone ? '<dt>Phone</dt><dd><a href="tel:' + esc(c.phone.replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a></dd>' : '') + (c.email ? '<dt>Email</dt><dd><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></dd>' : '') + (c.tags ? '<dt>Tags</dt><dd>' + c.tags.split(',').map(function (x) { return '<span class="ktag">' + esc(x.trim()) + '</span>'; }).join('') + '</dd>' : '') + '</dl>' +
          (c.notes ? '<p class="knotes">' + esc(c.notes) + '</p>' : '') + '<div class="actions"><button class="btn" type="button" data-edit>Edit</button><button class="btn" type="button" data-copy>Copy details</button><button class="btn danger" type="button" data-del>Delete</button></div>';
        $('[data-edit]', d).addEventListener('click', function () { editing = true; drawD(); });
        $('[data-copy]', d).addEventListener('click', function () { K.clip.copy([c.name, c.role, c.org, c.phone, c.email].filter(Boolean).join('\n')).then(function () { notify('Copied', c.name + ' details copied', 'about'); }); });
        K.ui.confirmBtn($('[data-del]', d), 'Click again to delete', function () { K.contacts.remove(c.id); sel = null; drawList(); drawD(); });
      }
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 40).toLowerCase(); drawList(); });
      $('[data-new]', body).addEventListener('click', function () { sel = 'new'; editing = false; drawD(); });
      $('[data-vcf]', body).addEventListener('click', function () {
        var l = K.contacts.all(); if (!l.length) { notify('Nothing to export', 'Add a contact first.', 'about'); return; }
        download('ksan-contacts.vcf', l.map(function (c) { var e = function (s) { return String(s || '').replace(/[,;\\]/g, '\\$&').replace(/\n/g, '\\n'); }; return ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + e(c.name), c.org ? 'ORG:' + e(c.org) : '', c.role ? 'TITLE:' + e(c.role) : '', c.phone ? 'TEL:' + e(c.phone) : '', c.email ? 'EMAIL:' + e(c.email) : '', c.notes ? 'NOTE:' + e(c.notes) : '', 'END:VCARD'].filter(Boolean).join('\r\n'); }).join('\r\n'), 'text/vcard');
      });
      body._pick = function (id) { sel = id; editing = false; drawList(); drawD(); };
      drawList(); drawD(); lifetime(body, 'ksan.contacts', drawList);
    } });

  /* ---------- System Monitor ---------- */
  app({ id: 'sysmon', title: 'System Monitor', file: 'sysmon.app', icon: 'monitor', w: 640, h: 560, cat: 'System', keys: 'task manager processes performance storage memory fps health cpu',
    render: function (body) {
      var fps = 0, frames = 0, t0 = performance.now(), hist = [], raf;
      body.innerHTML = appShell('k-mon', '<span class="kmeta" data-health></span>', '<div class="kmon-grid"><section><h4 class="ksub">Frame rate</h4><b class="kstat" data-fps>–</b><svg class="kspark" viewBox="0 0 120 30" preserveAspectRatio="none" data-spark><polyline/></svg></section>' +
        '<section><h4 class="ksub">Memory</h4><b class="kstat" data-mem>–</b><small class="kmeta" data-memn></small></section><section><h4 class="ksub">Uptime</h4><b class="kstat" data-up>–</b><small class="kmeta" data-net></small></section>' +
        '<section><h4 class="ksub">Offline cache</h4><b class="kstat" data-sw>–</b><small class="kmeta" data-swn></small></section></div>' +
        '<h4 class="ksub">Processes</h4><table class="ktable"><thead><tr><th>App</th><th>Workspace</th><th>State</th><th></th></tr></thead><tbody data-procs></tbody></table>' +
        '<h4 class="ksub">Storage by app</h4><div data-store></div>');
      function frame(t) { frames++; if (t - t0 >= 1000) { fps = Math.round(frames * 1000 / (t - t0)); frames = 0; t0 = t; hist.push(fps); hist = hist.slice(-40); } if (body.isConnected) raf = requestAnimationFrame(frame); }
      raf = requestAnimationFrame(frame);
      function drawStore() {
        var by = {}; K.data.keys().forEach(function (k) { var o = K.keyOwner(k); by[o] = (by[o] || 0) + (localStorage.getItem(k) || '').length * 2; });
        var fsu = K.fs.usage(); by['Files (imported)'] = fsu.binary;
        var tot = Object.keys(by).reduce(function (a, k) { return a + by[k]; }, 0) || 1;
        K.data.estimate().then(function (est) {
          $('[data-store]', body).innerHTML = '<div class="kstack">' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k, i) { return '<i style="width:' + (100 * by[k] / tot).toFixed(2) + '%" class="c' + (i % 6) + '" title="' + esc(k + ': ' + bytes(by[k])) + '"></i>'; }).join('') + '</div>' +
            '<ul class="klegend">' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k, i) { return '<li><i class="c' + (i % 6) + '"></i>' + esc(k) + '<b>' + bytes(by[k]) + '</b></li>'; }).join('') + '</ul>' +
            '<p class="kmeta">Records use ' + bytes(K.data.usage()) + ' of roughly 5 MB local storage' + (est ? ' · browser storage in use ' + bytes(est.usage || 0) + ' of ' + bytes(est.quota || 0) : '') + '.</p>';
        });
      }
      function drawProcs() {
        $('[data-procs]', body).innerHTML = Object.keys(W).map(function (k) { var el = W[k].el; return '<tr><td>' + icon(APPS[k] ? APPS[k].icon : 'page') + ' ' + esc(APPS[k] ? APPS[k].title : k) + '</td><td>' + el.dataset.ws + '</td><td>' + (el.hidden ? 'minimized' : el.classList.contains('is-front') ? 'focused' : 'running') + '</td><td>' + (k === 'sysmon' ? '' : '<button class="btn small" type="button" data-kill="' + k + '">End</button>') + '</td></tr>'; }).join('');
        $$('[data-kill]', body).forEach(function (b) { b.addEventListener('click', function () { closeWin(b.dataset.kill); }); });
      }
      function tickM() {
        if (!body.isConnected) { cancelAnimationFrame(raf); return clearInterval(iv); }
        $('[data-fps]', body).textContent = fps + ' fps';
        $('[data-spark] polyline', body).setAttribute('points', hist.map(function (f, i) { return (i * 3) + ',' + (30 - Math.min(60, f) / 2); }).join(' '));
        var m = performance.memory; $('[data-mem]', body).textContent = m ? bytes(m.usedJSHeapSize) : 'n/a'; $('[data-memn]', body).textContent = m ? 'of ' + bytes(m.jsHeapSizeLimit) + ' heap limit' : 'this browser does not report memory';
        $('[data-up]', body).textContent = uptime(); $('[data-net]', body).textContent = navigator.onLine ? 'online' : 'offline';
        var issues = [], lu = K.data.usage(); if (lu > 4e6) issues.push('storage nearly full'); if (fps && fps < 25) issues.push('low frame rate'); if (!navigator.onLine) issues.push('offline');
        var last = +store('ksan.lastsnap') || 0; if (Date.now() - last > 3 * 864e5) issues.push('no recent backup');
        $('[data-health]', body).innerHTML = issues.length ? '<span class="k-warn">● ' + esc(issues.join(' · ')) + '</span>' : '<span class="k-ok">● System healthy</span> · last backup ' + (last ? ago(last) : 'never');
      }
      if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) {
        $('[data-sw]', body).textContent = r && r.active ? 'active' : 'off';
        $('[data-swn]', body).textContent = r && r.active ? 'works without internet' : location.protocol === 'https:' ? 'not installed yet' : 'needs https';
      }).catch(function () {}); else $('[data-sw]', body).textContent = 'unsupported';
      drawProcs(); drawStore(); tickM(); var iv = setInterval(tickM, 1000);
      lifetime(body, 'windows', drawProcs);
    } });

  /* ---------- Activity Centre ---------- */
  app({ id: 'activity', title: 'Activity Centre', file: 'activity.log', icon: 'pulse', w: 600, h: 540, cat: 'System', keys: 'timeline history recent files clipboard log',
    render: function (body) {
      var view = 0, filt = '';
      var t = tabs(body, ['Timeline', 'Recent', 'Clipboard'], function (i) { view = i; draw(); });
      body.innerHTML = appShell('k-act', t.html + '<select class="input" data-f aria-label="Filter by app"></select>', '<div data-v></div>');
      var v = $('[data-v]', body), sel = $('[data-f]', body);
      function draw() {
        sel.hidden = view !== 0;
        if (view === 0) {
          var apps = {}; K.activity().forEach(function (a) { apps[a.app] = 1; });
          sel.innerHTML = '<option value="">All apps</option>' + Object.keys(apps).map(function (k) { return '<option value="' + esc(k) + '"' + (k === filt ? ' selected' : '') + '>' + esc(APPS[k] ? APPS[k].title : k) + '</option>'; }).join('');
          var list = K.activity().filter(function (a) { return !filt || a.app === filt; }), day = '', h = '';
          list.slice(0, 200).forEach(function (a) {
            var d = new Date(a.t), dk = ymd(d); if (dk !== day) { day = dk; h += (h ? '</ul>' : '') + '<h4 class="ksub">' + (dk === today() ? 'Today' : d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })) + '</h4><ul class="ktimeline">'; }
            h += '<li><time>' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</time>' + icon(a.ic) + '<span>' + esc(a.text) + '</span>' + (APPS[a.app] ? '<button class="linkbtn" type="button" data-o="' + esc(a.app) + '"' + (a.ref ? ' data-ref="' + esc(a.ref) + '"' : '') + '>open</button>' : '') + '</li>';
          });
          v.innerHTML = (h ? h + '</ul>' : empty('Nothing yet. Activity from every app shows up here: tasks, expenses, services, files and more.')) + (list.length ? '<div class="actions"><button class="btn small" type="button" data-clr>Clear timeline</button></div>' : '');
          $$('[data-o]', v).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.o, b.dataset.ref); }); });
          var c = $('[data-clr]', v); if (c) K.ui.confirmBtn(c, 'Click again to clear', function () { K.clearActivity(); });
        } else if (view === 1) {
          var rf = K.fs.recent().filter(function (r) { return K.fs.exists(r.p); });
          v.innerHTML = '<h4 class="ksub">Recently opened apps</h4><div class="kchips">' + recent.filter(function (r) { return APPS[r.id] && !APPS[r.id].hidden; }).map(function (r) { return '<button type="button" class="kchip" data-o="' + r.id + '">' + icon(APPS[r.id].icon) + esc(APPS[r.id].title) + '<small>' + ago(r.t) + '</small></button>'; }).join('') + '</div>' +
            '<h4 class="ksub">Recent files</h4>' + (rf.length ? '<ul class="klist">' + rf.map(function (r) { return '<li class="krow">' + icon('page') + '<div class="kgrow"><b>' + esc(r.p.split('/').pop()) + '</b><small>' + esc(r.p.replace(K.fs.HOME, '~')) + ' · ' + ago(r.t) + '</small></div><button class="btn small" type="button" data-of="' + esc(r.p) + '">Open</button></li>'; }).join('') + '</ul>' : empty('Files you open appear here.'));
          $$('[data-o]', v).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.o); }); });
          $$('[data-of]', v).forEach(function (b) { b.addEventListener('click', function () { K.fs.open(b.dataset.of); }); });
        } else {
          var cl = K.clip.list();
          v.innerHTML = '<p class="kmeta">Text you copy inside KSAN is kept here (last 30). Browsers don\'t let web pages read copies made in other apps.' + (S.clipOff ? ' <b>History is paused in Settings.</b>' : '') + '</p>' +
            (cl.length ? '<ul class="klist">' + cl.map(function (c, i) { return '<li class="krow"><div class="kgrow"><pre class="kclip">' + esc(c.text.slice(0, 300)) + (c.text.length > 300 ? '…' : '') + '</pre><small>' + ago(c.t) + ' · ' + c.text.length + ' chars</small></div><button class="btn small" type="button" data-cc="' + i + '">Copy</button></li>'; }).join('') + '</ul><div class="actions"><button class="btn small" type="button" data-cclr>Clear history</button></div>' : empty('Nothing copied yet.'));
          $$('[data-cc]', v).forEach(function (b) { b.addEventListener('click', function () { K.clip.copy(cl[+b.dataset.cc].text).then(function () { b.textContent = 'Copied'; }); }); });
          var cc = $('[data-cclr]', v); if (cc) cc.addEventListener('click', function () { K.clip.clear(); });
        }
      }
      sel.addEventListener('change', function () { filt = sel.value; draw(); });
      t.bind(); lifetime(body, 'activity', function () { if (view === 0) draw(); }); lifetime(body, 'clip', function () { if (view === 2) draw(); });
    } });

  /* ---------- Text Editor ---------- */
  app({ id: 'editor', title: 'Text Editor', file: 'editor.app', icon: 'pen', w: 720, h: 520, flush: true, fileArg: true, cat: 'Utilities', keys: 'write edit text markdown code notepad',
    onArg: function (body, arg) { if (body._open) body._open(arg); },
    render: function (body, arg) {
      var path = null, dirty = false, preview = false;
      body.innerHTML = '<div class="ked"><div class="ktool"><button class="btn small" type="button" data-new>New</button><button class="btn small" type="button" data-openf>Open…</button><button class="btn small primary" type="button" data-save>Save</button><button class="btn small" type="button" data-saveas>Save as…</button><span class="kdiv"></span><button class="btn small" type="button" data-find>Find</button><button class="btn small" type="button" data-prev aria-pressed="false">Preview</button><span class="kgrow ked-name" data-name></span></div>' +
        '<div class="ked-find" data-fbar hidden><input class="input" data-fq placeholder="Find" aria-label="Find"><input class="input" data-fr placeholder="Replace with" aria-label="Replace with"><button class="btn small" type="button" data-fn>Next</button><button class="btn small" type="button" data-fa>Replace all</button><span class="kmeta" data-fc></span></div>' +
        '<div class="ked-main"><textarea data-ta spellcheck="true" aria-label="Document"></textarea><div class="ked-prev kdoc" data-pv hidden></div></div><div class="ked-status"><span data-st></span><span data-pos></span></div></div>';
      var ta = $('[data-ta]', body), name = $('[data-name]', body);
      function status() { var txt = ta.value, words = (txt.match(/\S+/g) || []).length, before = txt.slice(0, ta.selectionStart).split('\n'); $('[data-st]', body).textContent = words + ' words · ' + txt.length + ' chars · ' + txt.split('\n').length + ' lines'; $('[data-pos]', body).textContent = 'Ln ' + before.length + ', Col ' + (before[before.length - 1].length + 1); name.innerHTML = esc(path ? path.replace(K.fs.HOME, '~') : 'Untitled') + (dirty ? ' <b>●</b>' : ''); }
      function guard(fn) { if (!dirty) { fn(); return; } K.confirm('Unsaved changes', 'Discard the changes to ' + (path ? path.split('/').pop() : 'this document') + '?', 'Discard').then(function (ok) { if (ok) fn(); }); }
      function load(p) {
        var st = K.fs.stat(p); if (!st || st.type !== 'file') { notify('Can\'t open', String(p) + ' was not found.', 'page'); return; }
        if (st.blob) { K.fs.open(p); return; }
        guard(function () { load2(st); });
      }
      function load2(st) {
        ta.value = K.fs.read(st.path) || ''; path = st.ro ? null : st.path; dirty = false; ta.readOnly = false;
        if (st.ro) notify('Opened a read-only file', 'Use Save as to keep your own copy.', 'page');
        name.title = st.path; status(); if (preview) renderPrev();
      }
      function save(as) {
        function go(p) { try { K.fs.write(p, ta.value); path = p; dirty = false; status(); K.log('editor', 'Saved ' + p.replace(K.fs.HOME, '~'), 'pen'); } catch (e) { notify('Couldn\'t save', e.message, 'page'); } }
        if (as || !path) K.ask('Save as', 'Path inside your home folder', path ? path.replace(K.fs.HOME, '~') : '~/documents/untitled.md', 'Save').then(function (n) { if (n) go(K.fs.norm(n)); });
        else go(path);
      }
      function renderPrev() { var pv = $('[data-pv]', body); pv.innerHTML = /\.(md|markdown|txt)$/i.test(path || '.md') || !path ? K.md(ta.value) : '<pre>' + esc(ta.value) + '</pre>'; }
      ta.addEventListener('input', function () { dirty = true; status(); if (preview) renderPrev(); });
      ta.addEventListener('keyup', status); ta.addEventListener('click', status);
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(e.shiftKey); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('[data-fbar]', body).hidden = false; $('[data-fq]', body).focus(); }
        else if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); dirty = true; status(); }
      });
      $('[data-new]', body).addEventListener('click', function () { guard(function () { ta.value = ''; path = null; dirty = false; status(); ta.focus(); }); });
      $('[data-openf]', body).addEventListener('click', function () { openApp('files', K.fs.HOME + '/documents'); notify('Pick a file', 'Double-click a text file in Files to open it here.', 'files'); });
      $('[data-save]', body).addEventListener('click', function () { save(false); });
      $('[data-saveas]', body).addEventListener('click', function () { save(true); });
      $('[data-prev]', body).addEventListener('click', function () { preview = !preview; this.setAttribute('aria-pressed', preview); $('[data-pv]', body).hidden = !preview; if (preview) renderPrev(); });
      $('[data-find]', body).addEventListener('click', function () { var b = $('[data-fbar]', body); b.hidden = !b.hidden; if (!b.hidden) $('[data-fq]', body).focus(); });
      $('[data-fn]', body).addEventListener('click', function () { var q = $('[data-fq]', body).value; if (!q) return; var i = ta.value.indexOf(q, ta.selectionEnd); if (i < 0) i = ta.value.indexOf(q); if (i < 0) { $('[data-fc]', body).textContent = 'not found'; return; } ta.focus(); ta.setSelectionRange(i, i + q.length); status(); });
      $('[data-fa]', body).addEventListener('click', function () { var q = $('[data-fq]', body).value; if (!q) return; var n = ta.value.split(q).length - 1; ta.value = ta.value.split(q).join($('[data-fr]', body).value); dirty = dirty || n > 0; $('[data-fc]', body).textContent = n + ' replaced'; status(); });
      $('[data-fq]', body).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('[data-fn]', body).click(); } });
      body._open = load;
      if (arg) load(arg); else status();
      setTimeout(function () { ta.focus(); }, 60);
    } });

  /* tiny, safe markdown renderer (escapes first) */
  K.md = function (src) {
    var lines = esc(src).split('\n'), out = [], list = null, code = false;
    function inline(s) { return s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/~([^~]{1,40})~/g, '<span class="ov">$1</span>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>'); }
    lines.forEach(function (l) {
      if (/^```/.test(l)) { if (list) { out.push('</' + list + '>'); list = null; } out.push(code ? '</pre>' : '<pre>'); code = !code; return; }
      if (code) { out.push(l + '\n'); return; }
      var m;
      if ((m = l.match(/^(\s*)[-*] \[( |x)\] (.*)/))) { if (list !== 'ul') { if (list) out.push('</' + list + '>'); out.push('<ul class="kchk">'); list = 'ul'; } out.push('<li class="' + (m[2] === 'x' ? 'done' : '') + '">' + inline(m[3]) + '</li>'); return; }
      if ((m = l.match(/^\s*[-*] (.*)/))) { if (list !== 'ul') { if (list) out.push('</' + list + '>'); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      if ((m = l.match(/^\s*\d+\. (.*)/))) { if (list !== 'ol') { if (list) out.push('</' + list + '>'); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      if (list) { out.push('</' + list + '>'); list = null; }
      if ((m = l.match(/^(#{1,4}) (.*)/))) out.push('<h' + (m[1].length + 1) + '>' + inline(m[2]) + '</h' + (m[1].length + 1) + '>');
      else if (/^&gt; /.test(l)) out.push('<blockquote>' + inline(l.slice(5)) + '</blockquote>');
      else if (/^---+$/.test(l)) out.push('<hr>');
      else if (l.trim()) out.push('<p>' + inline(l) + '</p>');
    });
    if (list) out.push('</' + list + '>'); if (code) out.push('</pre>');
    return out.join('');
  };

  /* ---------- Document Viewer + Photos ---------- */
  function csvRows(t) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < t.length; i++) { var ch = t[i]; if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += ch; }
    if (cur || row.length) { row.push(cur); rows.push(row); } return rows.slice(0, 500);
  }
  app({ id: 'viewer', title: 'Document Viewer', file: 'viewer.app', icon: 'page', w: 700, h: 560, flush: true, fileArg: true, cat: 'Utilities', keys: 'pdf markdown csv json read preview',
    onArg: function (body, arg) { if (body._open) body._open(arg); },
    render: function (body, arg) {
      var url = null;
      body.innerHTML = '<div class="kview"><div class="ktool"><span class="kgrow ked-name" data-name>No document</span><button class="btn small" type="button" data-edit hidden>Edit</button><button class="btn small" type="button" data-dl hidden>Download</button></div><div class="kview-main kdoc" data-m></div></div>';
      var m = $('[data-m]', body), cur = null;
      function show(p) {
        var st = K.fs.stat(p); if (!st || st.type !== 'file') { m.innerHTML = '<div class="kempty">' + icon('page') + '<b>File not found</b></div>'; return; }
        cur = st; $('[data-name]', body).textContent = st.path.replace(K.fs.HOME, '~') + ' · ' + bytes(st.size); $('[data-dl]', body).hidden = false; $('[data-edit]', body).hidden = !(K.fs.isText(st.mime) && !st.blob);
        if (url) { URL.revokeObjectURL(url); url = null; }
        if (st.blob) {
          K.fs.readBlob(st.path).then(function (b) {
            url = URL.createObjectURL(b);
            if (/pdf/.test(st.mime)) m.innerHTML = '<iframe class="kpdf" src="' + url + '" title="' + esc(st.name) + '"></iframe>';
            else if (/^image\//.test(st.mime)) m.innerHTML = '<img class="kimg" src="' + url + '" alt="' + esc(st.name) + '">';
            else if (/^audio\//.test(st.mime)) m.innerHTML = '<audio controls src="' + url + '"></audio>';
            else if (/^video\//.test(st.mime)) m.innerHTML = '<video controls class="kimg" src="' + url + '"></video>';
            else if (st.mime === 'application/zip') { openApp('archive', st.path); m.innerHTML = '<div class="kempty"><b>Opened in Archive Manager</b></div>'; }
            else m.innerHTML = '<div class="kempty">' + icon('page') + '<b>' + esc(st.name) + '</b><p>' + esc(st.mime) + ' · ' + bytes(st.size) + '. This type has no preview; use Download.</p></div>';
          }).catch(function (e) { m.innerHTML = '<div class="kempty"><b>Couldn\'t read the file</b><p>' + esc(e.message) + '</p></div>'; });
          return;
        }
        var t = String(K.fs.read(st.path) || '');
        if (/markdown/.test(st.mime) || /\.md$/i.test(st.name)) m.innerHTML = K.md(t);
        else if (/csv/.test(st.mime)) { var r = csvRows(t); m.innerHTML = r.length ? '<table class="ktable"><thead><tr>' + r[0].map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + r.slice(1).map(function (row) { return '<tr>' + row.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : empty('Empty file.'); }
        else if (/json/.test(st.mime)) { try { m.innerHTML = '<pre class="kcode">' + esc(JSON.stringify(JSON.parse(t), null, 2)) + '</pre>'; } catch (e) { m.innerHTML = '<p class="k-bad">Invalid JSON: ' + esc(e.message) + '</p><pre class="kcode">' + esc(t) + '</pre>'; } }
        else if (/svg/.test(st.mime)) { url = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' })); m.innerHTML = '<img class="kimg" src="' + url + '" alt="' + esc(st.name) + '">'; }
        else m.innerHTML = '<pre class="kcode">' + esc(t) + '</pre>';
      }
      $('[data-dl]', body).addEventListener('click', function () { if (cur) K.fs.readBlob(cur.path).then(function (b) { download(cur.name, b); }); });
      $('[data-edit]', body).addEventListener('click', function () { if (cur) openApp('editor', cur.path); });
      body._open = show;
      if (arg) show(arg); else m.innerHTML = '<div class="kempty">' + icon('page') + '<b>Open a document</b><p>Markdown, text, CSV, JSON, PDF, images, audio and video open here. Double-click one in Files.</p><button class="btn" type="button" data-of>Open Files</button></div>';
      var of = $('[data-of]', body); if (of) of.addEventListener('click', function () { openApp('files', K.fs.HOME + '/documents'); });
    } });

  app({ id: 'photos', title: 'Photos', file: 'photos.app', icon: 'image', w: 760, h: 560, flush: true, fileArg: true, cat: 'Media', keys: 'image viewer pictures jpg png slideshow',
    onArg: function (body, arg) { if (body._open) body._open(arg); },
    render: function (body, arg) {
      var list = [], idx = -1, rot = 0, zoom = 1, urls = {}, slide = null;
      body.innerHTML = '<div class="kphotos"><div class="ktool"><button class="btn small" type="button" data-grid>All photos</button><button class="btn small" type="button" data-imp>Import…</button><input type="file" accept="image/*" multiple hidden data-file><span class="kdiv"></span><button class="icon-btn" type="button" data-p aria-label="Previous">' + icon('left') + '</button><button class="icon-btn" type="button" data-n aria-label="Next">' + icon('right') + '</button><button class="btn small" type="button" data-rot>Rotate</button><button class="btn small" type="button" data-zi>+</button><button class="btn small" type="button" data-zo>−</button><button class="btn small" type="button" data-show>Slideshow</button><span class="kgrow ked-name" data-name></span></div><div class="kph-main" data-m></div></div>';
      var m = $('[data-m]', body);
      function scan() { list = []; (function walk(d, depth) { if (depth > 5) return; (K.fs.list(d) || []).forEach(function (st) { if (st.type === 'dir' && st.name !== '.trash') walk(st.path, depth + 1); else if (/^image\//.test(st.mime)) list.push(st); }); })(K.fs.HOME, 0); }
      function u(st) { if (urls[st.path]) return Promise.resolve(urls[st.path]); return K.fs.readBlob(st.path).then(function (b) { return (urls[st.path] = URL.createObjectURL(b)); }); }
      function grid() {
        idx = -1; scan(); $('[data-name]', body).textContent = list.length + ' photos';
        m.innerHTML = list.length ? '<div class="kph-grid">' + list.map(function (st, i) { return '<button type="button" data-i="' + i + '" title="' + esc(st.path.replace(K.fs.HOME, '~')) + '"><img alt="' + esc(st.name) + '" data-img="' + i + '"></button>'; }).join('') + '</div>' : '<div class="kempty">' + icon('gallery') + '<b>No photos yet</b><p>Import pictures from your computer or drop them on this window. They are stored privately in this browser.</p></div>';
        list.forEach(function (st, i) { u(st).then(function (x) { var im = $('[data-img="' + i + '"]', m); if (im) im.src = x; }).catch(function () {}); });
        $$('[data-i]', m).forEach(function (b) { b.addEventListener('click', function () { view(+b.dataset.i); }); });
      }
      function view(i) {
        if (!list.length) return; idx = (i + list.length) % list.length; rot = 0; zoom = 1; var st = list[idx];
        $('[data-name]', body).textContent = st.name + ' · ' + bytes(st.size) + ' · ' + (idx + 1) + '/' + list.length;
        m.innerHTML = '<div class="kph-one"><img data-one alt="' + esc(st.name) + '"></div>'; u(st).then(function (x) { var im = $('[data-one]', m); if (im) { im.src = x; apply(); } });
      }
      function apply() { var im = $('[data-one]', m); if (im) im.style.transform = 'rotate(' + rot + 'deg) scale(' + zoom + ')'; }
      function openPath(p) { scan(); var i = list.map(function (x) { return x.path; }).indexOf(K.fs.norm(p)); if (i > -1) view(i); else grid(); }
      $('[data-grid]', body).addEventListener('click', grid);
      $('[data-p]', body).addEventListener('click', function () { view(idx - 1); }); $('[data-n]', body).addEventListener('click', function () { view(idx + 1); });
      $('[data-rot]', body).addEventListener('click', function () { rot = (rot + 90) % 360; apply(); });
      $('[data-zi]', body).addEventListener('click', function () { zoom = Math.min(4, zoom * 1.25); apply(); }); $('[data-zo]', body).addEventListener('click', function () { zoom = Math.max(.25, zoom / 1.25); apply(); });
      $('[data-show]', body).addEventListener('click', function () { if (slide) { clearInterval(slide); slide = null; this.textContent = 'Slideshow'; return; } if (!list.length) scan(); if (!list.length) return; this.textContent = 'Stop'; view(idx < 0 ? 0 : idx); slide = setInterval(function () { if (!body.isConnected) return clearInterval(slide); view(idx + 1); }, 3500); });
      var fi = $('[data-file]', body); $('[data-imp]', body).addEventListener('click', function () { fi.click(); });
      fi.addEventListener('change', function () { K.fs.importFiles(fi.files, K.fs.HOME + '/pictures').then(grid).catch(function (e) { notify('Import failed', e.message, 'gallery'); }); fi.value = ''; });
      body.addEventListener('dragover', function (e) { e.preventDefault(); }); body.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files.length) K.fs.importFiles(e.dataTransfer.files, K.fs.HOME + '/pictures').then(grid).catch(function (er) { notify('Import failed', er.message, 'gallery'); }); });
      body.addEventListener('keydown', function (e) { if (idx < 0) return; if (e.key === 'ArrowLeft') view(idx - 1); else if (e.key === 'ArrowRight') view(idx + 1); });
      body._open = openPath;
      if (arg) openPath(arg); else grid();
    } });

  /* ---------- Archive Manager (zip) ---------- */
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function deflate(u8) { if (!window.CompressionStream) return Promise.resolve(null); try { var s = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Response(s).arrayBuffer().then(function (b) { return new Uint8Array(b); }).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }
  function inflate(u8) { if (!window.DecompressionStream) return Promise.reject(new Error('This browser cannot unpack compressed zips.')); var s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Response(s).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  K.zip = {
    /* entries: [{name, data: Uint8Array}] → Blob */
    make: function (entries) {
      var enc = new TextEncoder(), d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
      return Promise.all(entries.map(function (e) { return deflate(e.data).then(function (z) { var use = z && z.length < e.data.length; return { name: enc.encode(e.name), raw: e.data, body: use ? z : e.data, method: use ? 8 : 0, crc: crc32(e.data) }; }); })).then(function (es) {
        var parts = [], central = [], off = 0;
        es.forEach(function (e) {
          var h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, e.method, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, e.crc, true); h.setUint32(18, e.body.length, true); h.setUint32(22, e.raw.length, true); h.setUint16(26, e.name.length, true); h.setUint16(28, 0, true);
          parts.push(h.buffer, e.name, e.body);
          var c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, e.method, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, e.crc, true); c.setUint32(20, e.body.length, true); c.setUint32(24, e.raw.length, true); c.setUint16(28, e.name.length, true); c.setUint32(42, off, true);
          central.push(c.buffer, e.name); off += 30 + e.name.length + e.body.length;
        });
        var csize = central.reduce(function (a, b) { return a + (b.byteLength !== undefined ? b.byteLength : b.length); }, 0);
        var end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, es.length, true); end.setUint16(10, es.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
        return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
      });
    },
    /* Blob → [{name, size, csize, method, read(): Promise<Uint8Array>}] */
    read: function (blob) {
      return blob.arrayBuffer().then(function (buf) {
        var v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder(), eo = -1;
        for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eo = i; break; }
        if (eo < 0) throw new Error('Not a zip file');
        var n = v.getUint16(eo + 10, true), p = v.getUint32(eo + 16, true), out = [];
        for (var k = 0; k < n; k++) {
          if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Damaged zip directory');
          var method = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
          var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
          (function (method, cs, lo, name, us) {
            out.push({ name: name, size: us, csize: cs, method: method, dir: /\/$/.test(name), read: function () {
              var dataStart = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), d = u8.slice(dataStart, dataStart + cs);
              if (method === 0) return Promise.resolve(d); if (method === 8) return inflate(d); return Promise.reject(new Error('Unsupported compression in ' + name));
            } });
          })(method, cs, lo, name, us);
          p += 46 + nl + xl + cl;
        }
        return out;
      });
    },
  };
  app({ id: 'archive', title: 'Archive Manager', file: 'archive.app', icon: 'archive', w: 640, h: 500, flush: true, fileArg: true, cat: 'Utilities', keys: 'zip compress extract unzip backup',
    onArg: function (body, arg) { if (body._open) body._open(arg); },
    render: function (body, arg) {
      var entries = null, src = null;
      body.innerHTML = '<div class="kview"><div class="ktool"><button class="btn small primary" type="button" data-mk>New zip from a folder…</button><button class="btn small" type="button" data-imp>Open a zip from your computer…</button><input type="file" accept=".zip,application/zip" hidden data-file><span class="kgrow ked-name" data-name></span></div><div class="kview-main" data-m></div></div>';
      var m = $('[data-m]', body);
      function idle() { m.innerHTML = '<div class="kempty">' + icon('files') + '<b>Zip and unzip, right here</b><p>Bundle a folder from Files into a .zip you can download, or open a .zip and extract it into your KSAN files. Double-click any .zip in Files to open it here.</p></div>'; $('[data-name]', body).textContent = ''; }
      function show(blob, label) {
        K.zip.read(blob).then(function (es) {
          entries = es; $('[data-name]', body).textContent = label + ' · ' + es.filter(function (e) { return !e.dir; }).length + ' files';
          var tot = es.reduce(function (a, e) { return a + e.size; }, 0), comp = es.reduce(function (a, e) { return a + e.csize; }, 0);
          m.innerHTML = '<p class="kmeta">' + bytes(tot) + ' unpacked · ' + bytes(comp) + ' packed (' + (tot ? Math.round(100 - 100 * comp / tot) : 0) + '% smaller)</p><table class="ktable"><thead><tr><th>Name</th><th>Size</th><th>Packed</th></tr></thead><tbody>' +
            es.filter(function (e) { return !e.dir; }).map(function (e) { return '<tr><td>' + esc(e.name) + '</td><td>' + bytes(e.size) + '</td><td>' + bytes(e.csize) + '</td></tr>'; }).join('') + '</tbody></table>' +
            '<div class="actions"><button class="btn primary" type="button" data-x>Extract to ~/downloads</button></div>';
          $('[data-x]', m).addEventListener('click', function () {
            var base = K.fs.unique(K.fs.HOME + '/downloads', label.replace(/\.zip$/i, '')), b = this; b.disabled = true; b.textContent = 'Extracting…';
            try { K.fs.mkdir(base); } catch (e) {}
            var files = entries.filter(function (e) { return !e.dir && !/(^|\/)\.\.(\/|$)/.test(e.name); });
            files.reduce(function (pr, e) {
              return pr.then(function () { return e.read(); }).then(function (data) {
                var p = K.fs.norm(base + '/' + e.name), dir = p.split('/').slice(0, -1).join('/'), mime = K.fs.mime(e.name);
                var parts = dir.slice(base.length).split('/').filter(Boolean), acc = base; parts.forEach(function (s) { acc += '/' + s; if (!K.fs.exists(acc)) K.fs.mkdir(acc); });
                if (K.fs.isText(mime) && data.length < 400000) K.fs.write(p, new TextDecoder().decode(data)); else return K.fs.writeBlob(p, new Blob([data], { type: mime }));
              });
            }, Promise.resolve()).then(function () { b.textContent = 'Extracted'; notify('Archive extracted', files.length + ' files → ' + base.replace(K.fs.HOME, '~'), 'files'); K.log('archive', 'Extracted ' + label, 'files'); openApp('files', base); })
              .catch(function (e) { b.disabled = false; b.textContent = 'Extract to ~/downloads'; notify('Extraction failed', e.message, 'files'); });
          });
        }).catch(function (e) { m.innerHTML = '<div class="kempty"><b>Can\'t open that archive</b><p>' + esc(e.message) + '</p></div>'; });
      }
      function openPath(p) { src = p; K.fs.readBlob(p).then(function (b) { show(b, p.split('/').pop()); }).catch(function (e) { notify('Can\'t open', e.message, 'files'); }); }
      $('[data-mk]', body).addEventListener('click', function () {
        K.ask('Zip a folder', 'Folder to zip', '~/documents', 'Create zip').then(function (d) { if (d) zipDir(K.fs.norm(d)); });
      });
      function zipDir(d) {
        var st = K.fs.stat(d); if (!st || st.type !== 'dir') { notify('Not a folder', d, 'files'); return; }
        var items = [], jobs = [], enc = new TextEncoder();
        (function walk(dir, rel, depth) { if (depth > 8) return; (K.fs.list(dir) || []).forEach(function (x) { if (x.type === 'dir') walk(x.path, rel + x.name + '/', depth + 1); else if (x.blob) jobs.push(K.fs.readBlob(x.path).then(function (b) { return b.arrayBuffer(); }).then(function (ab) { items.push({ name: rel + x.name, data: new Uint8Array(ab) }); })); else items.push({ name: rel + x.name, data: enc.encode(String(K.fs.read(x.path) || '')) }); }); })(d, '', 0);
        Promise.all(jobs).then(function () { if (!items.length) throw new Error('That folder is empty'); return K.zip.make(items); }).then(function (blob) {
          var p = K.fs.unique(K.fs.HOME + '/downloads', (d.split('/').pop() || 'archive') + '.zip');
          return K.fs.writeBlob(p, blob).then(function () { notify('Zip created', p.replace(K.fs.HOME, '~') + ' · ' + bytes(blob.size), 'files'); K.log('archive', 'Created ' + p.replace(K.fs.HOME, '~'), 'files'); openPath(p); download(p.split('/').pop(), blob); });
        }).catch(function (e) { notify('Couldn\'t create zip', e.message, 'files'); });
      }
      var fi = $('[data-file]', body); $('[data-imp]', body).addEventListener('click', function () { fi.click(); });
      fi.addEventListener('change', function () { var f = fi.files[0]; if (f) K.fs.importFiles([f], K.fs.HOME + '/downloads').then(function (ps) { openPath(ps[0]); }); fi.value = ''; });
      body._open = openPath; if (arg) openPath(arg); else idle();
    } });

  /* ---------- Habits ---------- */
  app({ id: 'habits', title: 'Habit Tracker', file: 'habits.app', icon: 'habit', w: 640, h: 500, cat: 'Productivity', keys: 'streak routine daily study gym',
    render: function (body) {
      body.innerHTML = appShell('k-hab', '<form class="kadd" data-add><input class="input" name="name" maxlength="40" placeholder="New habit, e.g. Study 30 min" aria-label="Habit" required><button class="btn primary" type="submit">Add</button></form>', '<div data-v></div>');
      var v = $('[data-v]', body), N = 28;
      function streak(h) { var s = 0, d = new Date(); if (!h.days[ymd(d)]) d.setDate(d.getDate() - 1); while (h.days[ymd(d)]) { s++; d.setDate(d.getDate() - 1); } return s; }
      function draw() {
        var hs = K.habits.all(), days = []; for (var i = N - 1; i >= 0; i--) days.push(ymd(new Date(Date.now() - i * 864e5)));
        v.innerHTML = hs.length ? '<div class="khab"><div class="khab-row head"><span></span>' + days.map(function (d, i) { return '<i title="' + d + '">' + (i % 7 === 6 || i === N - 1 ? parseDay(d).getDate() : '') + '</i>'; }).join('') + '<span>streak</span></div>' +
          hs.map(function (h) { var done30 = days.filter(function (d) { return h.days[d]; }).length; return '<div class="khab-row"><span class="kh-name"><b>' + esc(h.name) + '</b><small>' + Math.round(100 * done30 / N) + '% · 4 weeks</small></span>' +
            days.map(function (d) { return '<button type="button" class="kh-day' + (h.days[d] ? ' on' : '') + (d === today() ? ' today' : '') + '" data-h="' + h.id + '" data-d="' + d + '" aria-pressed="' + !!h.days[d] + '" aria-label="' + esc(h.name + ' ' + d) + '"></button>'; }).join('') +
            '<span class="kh-streak">' + streak(h) + 'd</span><button class="icon-btn" type="button" data-del="' + h.id + '" aria-label="Delete habit">' + icon('trash') + '</button></div>'; }).join('') + '</div>'
          : '<div class="kempty">' + icon('goals') + '<b>Build a streak</b><p>Add a habit and tap a square for each day you did it. Today\'s squares are outlined.</p></div>';
        $$('[data-h]', v).forEach(function (b) { b.addEventListener('click', function () { var h = K.habits.all().filter(function (x) { return x.id === b.dataset.h; })[0], days2 = Object.assign({}, h.days); if (days2[b.dataset.d]) delete days2[b.dataset.d]; else { days2[b.dataset.d] = 1; if (b.dataset.d === today()) K.log('habits', 'Did: ' + h.name, 'goals'); } K.habits.update(h.id, { days: days2 }); }); });
        $$('[data-del]', v).forEach(function (b) { K.ui.confirmBtn(b, '×?', function () { K.habits.remove(b.dataset.del); }); });
      }
      $('[data-add]', body).addEventListener('submit', function (e) { e.preventDefault(); var n = clean(this.name.value, 40); if (!n) return; K.habits.add({ name: n, days: {} }); this.reset(); });
      draw(); lifetime(body, 'ksan.habits', draw);
    } });

  /* ---------- Journal (private) ---------- */
  app({ id: 'journal', title: 'Journal', file: 'journal.app', icon: 'book', w: 760, h: 540, flush: true, cat: 'Productivity', keys: 'diary log private writing entries',
    onArg: function (body, arg) { if (body._pick) body._pick(arg); },
    render: function (body, arg) {
      var sel = arg || null, q = '', saveT = null;
      body.innerHTML = '<div class="ksplit"><aside class="kside"><div class="ktool"><input class="input ksearch" data-q placeholder="Search entries" aria-label="Search entries" maxlength="40"><button class="btn small primary" type="button" data-new>New</button></div><ul class="knav" data-list></ul><div class="ktool foot"><a class="btn small" href="journal.html">Public journal ↗</a><button class="btn small" type="button" data-exp>Export</button></div></aside><section class="kdetail kjournal" data-d></section></div>';
      var listEl = $('[data-list]', body), d = $('[data-d]', body);
      function drawList() {
        var l = K.journal.all().filter(function (j) { return !q || (j.title + ' ' + j.body + ' ' + (j.tags || '')).toLowerCase().indexOf(q) > -1; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
        listEl.innerHTML = l.map(function (j) { return '<li><button type="button" data-j="' + j.id + '" aria-current="' + (j.id === sel) + '"><span><b>' + esc(j.title || 'Untitled') + '</b><small>' + esc(parseDay(j.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) + (j.mood ? ' · ' + j.mood : '')) + '</small></span></button></li>'; }).join('') || '<li class="kmeta">' + (q ? 'No matches.' : 'No entries yet.') + '</li>';
        $$('[data-j]', listEl).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.j; drawList(); drawD(); }); });
      }
      function drawD() {
        var j = K.journal.all().filter(function (x) { return x.id === sel; })[0];
        if (!j) { d.innerHTML = '<div class="kempty">' + icon('resume') + '<b>A private journal</b><p>Entries here stay in this browser and are never published. Your public journal page is separate.</p><button class="btn primary" type="button" data-new2>Write today\'s entry</button></div>'; $('[data-new2]', d).addEventListener('click', newEntry); return; }
        d.innerHTML = '<div class="kj-head"><input class="kj-title" data-t value="' + esc(j.title || '') + '" placeholder="Title" maxlength="80" aria-label="Title"><input class="input" type="date" data-date value="' + esc(j.date) + '" aria-label="Date"><select class="input" data-mood aria-label="Mood">' + K.ui.opts([['', 'Mood'], 'Great', 'Good', 'Okay', 'Tired', 'Rough'], j.mood || '') + '</select></div>' +
          '<textarea class="kj-body" data-b placeholder="Write… (Markdown works: **bold**, - lists, # headings)" aria-label="Entry">' + esc(j.body || '') + '</textarea><div class="ktool foot"><input class="input" data-tags value="' + esc(j.tags || '') + '" placeholder="tags" maxlength="80" aria-label="Tags"><span class="kmeta kgrow" data-s>Saved</span><button class="btn small danger" type="button" data-del>Delete</button></div>';
        function save() { K.journal.update(j.id, { title: clean($('[data-t]', d).value, 80), date: $('[data-date]', d).value || j.date, mood: $('[data-mood]', d).value, body: $('[data-b]', d).value.slice(0, 50000), tags: clean($('[data-tags]', d).value, 80) }); $('[data-s]', d).textContent = 'Saved'; drawList(); }
        ['[data-t]', '[data-b]', '[data-tags]'].forEach(function (s) { $(s, d).addEventListener('input', function () { $('[data-s]', d).textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(save, 500); }); });
        ['[data-date]', '[data-mood]'].forEach(function (s) { $(s, d).addEventListener('change', save); });
        K.ui.confirmBtn($('[data-del]', d), 'Click again to delete', function () { K.journal.remove(j.id); sel = null; drawList(); drawD(); });
      }
      function newEntry() { var j = K.journal.add({ date: today(), title: new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' }), body: '', mood: '', tags: '' }); K.log('journal', 'New journal entry', 'resume'); sel = j.id; drawList(); drawD(); $('[data-b]', d).focus(); }
      $('[data-new]', body).addEventListener('click', newEntry);
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 40).toLowerCase(); drawList(); });
      $('[data-exp]', body).addEventListener('click', function () { var l = K.journal.all().slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); download('ksan-journal.md', l.map(function (j) { return '# ' + (j.title || j.date) + '\n_' + j.date + (j.mood ? ' · ' + j.mood : '') + '_\n\n' + j.body + '\n'; }).join('\n---\n\n'), 'text/markdown'); });
      body._pick = function (id) { sel = id; drawList(); drawD(); };
      drawList(); drawD();
    } });

  /* ---------- Aviation Study Centre (spaced-repetition flashcards) ---------- */
  app({ id: 'study', title: 'Aviation Study Centre', file: 'study.app', icon: 'cap', w: 640, h: 540, cat: 'Specialised', keys: 'flashcards quiz exam ame avionics ata phonetic study learn',
    render: function (body) {
      var SD = Object.assign({ decks: [], boxes: {}, stats: { right: 0, wrong: 0 } }, store('ksan.study') || {});
      function saveSD() { store('ksan.study', SD); }
      var BOX_DAYS = [0, 1, 3, 7, 14, 30];
      function builtins() {
        var out = [{ id: 'phon', name: 'ICAO phonetic alphabet', cards: PHON.map(function (w) { return { q: w.charAt(0), a: w }; }) }];
        var ata = D.ata || []; if (ata.length) out.push({ id: 'ata', name: 'ATA 100 chapters', cards: ata.map(function (x) { return Array.isArray(x) ? { q: 'ATA ' + x[0], a: x[1] } : { q: 'ATA ' + (x.ch || x.code || x[0]), a: x.title || x.name || '' }; }).filter(function (c) { return c.a; }) });
        out.push({ id: 'metar', name: 'METAR codes', cards: [['BKN', 'Broken: 5–7 oktas'], ['OVC', 'Overcast: 8 oktas'], ['SCT', 'Scattered: 3–4 oktas'], ['FEW', 'Few: 1–2 oktas'], ['VV', 'Vertical visibility (sky obscured)'], ['BR', 'Mist'], ['FG', 'Fog'], ['HZ', 'Haze'], ['-SN', 'Light snow'], ['+RA', 'Heavy rain'], ['TSRA', 'Thunderstorm with rain'], ['FZRA', 'Freezing rain'], ['CAVOK', 'Ceiling and visibility OK'], ['A2992', 'Altimeter 29.92 inHg'], ['Q1013', 'QNH 1013 hPa'], ['VRB', 'Variable wind direction'], ['G', 'Gusts'], ['RMK', 'Remarks follow']].map(function (x) { return { q: x[0], a: x[1] }; }) });
        out.push({ id: 'logic', name: 'Logic gates', cards: [['AND', 'Output 1 only when all inputs are 1'], ['OR', 'Output 1 when any input is 1'], ['NAND', 'NOT AND: 0 only when all inputs are 1'], ['NOR', 'NOT OR: 1 only when all inputs are 0'], ['XOR', '1 when inputs differ'], ['XNOR', '1 when inputs are equal'], ['De Morgan (AND)', '~A·B~ = ~A~ + ~B~'], ['De Morgan (OR)', '~A+B~ = ~A~ · ~B~']].map(function (x) { return { q: x[0], a: x[1] }; }) });
        (D.library || []).forEach(function (n) { if (!n.title || !n.body) return; var id = 'lib-' + slug(n.cat || 'notes'), dk = out.filter(function (x) { return x.id === id; })[0]; if (!dk) { dk = { id: id, name: 'Library · ' + (n.cat || 'notes'), cards: [] }; out.push(dk); } dk.cards.push({ q: n.title, a: n.body.slice(0, 300) }); });
        return out;
      }
      function decks() { return builtins().concat(SD.decks); }
      function key(dk, i) { return dk.id + ':' + i; }
      function due(dk) { var t = today(); return dk.cards.map(function (c, i) { return i; }).filter(function (i) { var b = SD.boxes[key(dk, i)]; return !b || b.next <= t; }); }
      var cur = null, queue = [], qi = 0, flipped = false;
      function home() {
        var ds = decks();
        body.innerHTML = appShell('k-study', '<span class="kmeta kgrow">' + SD.stats.right + ' right · ' + SD.stats.wrong + ' to review · cards come back on a 1, 3, 7, 14, 30 day schedule</span><button class="btn small" type="button" data-nd>New deck</button>',
          '<ul class="kdecks">' + ds.map(function (dk) { var dn = due(dk).length, mastered = dk.cards.filter(function (c, i) { var b = SD.boxes[key(dk, i)]; return b && b.box >= 4; }).length; return '<li><div class="kgrow"><b>' + esc(dk.name) + '</b><small>' + dk.cards.length + ' cards · ' + mastered + ' mastered</small>' + K.ui.bar(100 * mastered / Math.max(1, dk.cards.length)) + '</div><span class="kdue">' + dn + ' due</span><button class="btn small primary" type="button" data-go="' + esc(dk.id) + '"' + (dk.cards.length ? '' : ' disabled') + '>' + (dn ? 'Study' : 'Review') + '</button>' + (dk.user ? '<button class="btn small" type="button" data-ed="' + esc(dk.id) + '">Edit</button>' : '') + '</li>'; }).join('') + '</ul>');
        $$('[data-go]', body).forEach(function (b) { b.addEventListener('click', function () { start(decks().filter(function (x) { return x.id === b.dataset.go; })[0]); }); });
        $$('[data-ed]', body).forEach(function (b) { b.addEventListener('click', function () { edit(SD.decks.filter(function (x) { return x.id === b.dataset.ed; })[0]); }); });
        $('[data-nd]', body).addEventListener('click', function () { var dk = { id: 'u-' + uid(), name: 'My deck', cards: [], user: true }; SD.decks.push(dk); saveSD(); edit(dk); });
      }
      function edit(dk) {
        body.innerHTML = appShell('k-study', '<button class="btn small" type="button" data-back>← Decks</button><span class="kgrow"></span><button class="btn small danger" type="button" data-deld>Delete deck</button>',
          '<form class="kform" data-f>' + K.ui.field('Deck name', '<input class="input" name="name" maxlength="60" value="' + esc(dk.name) + '">') + K.ui.field('Cards: one per line, question | answer', '<textarea class="input" name="cards" rows="12" placeholder="Bernoulli | Faster flow → lower static pressure">' + esc(dk.cards.map(function (c) { return c.q + ' | ' + c.a; }).join('\n')) + '</textarea>') + '<div class="actions"><button class="btn primary" type="submit">Save deck</button></div></form>');
        $('[data-back]', body).addEventListener('click', home);
        K.ui.confirmBtn($('[data-deld]', body), 'Click again to delete', function () { SD.decks = SD.decks.filter(function (x) { return x !== dk; }); saveSD(); home(); });
        $('[data-f]', body).addEventListener('submit', function (e) { e.preventDefault(); dk.name = clean(this.name.value, 60) || 'My deck'; dk.cards = this.cards.value.split('\n').map(function (l) { var p = l.split('|'); return p.length > 1 ? { q: p[0].trim().slice(0, 200), a: p.slice(1).join('|').trim().slice(0, 400) } : null; }).filter(function (c) { return c && c.q && c.a; }); saveSD(); home(); });
      }
      function start(dk) { cur = dk; queue = due(dk); if (!queue.length) queue = dk.cards.map(function (c, i) { return i; }); queue.sort(function () { return Math.random() - .5; }); qi = 0; card(); }
      function card() {
        if (qi >= queue.length) { body.innerHTML = appShell('k-study', '<button class="btn small" type="button" data-back>← Decks</button>', '<div class="kempty">' + icon('star') + '<b>Session complete</b><p>' + queue.length + ' cards reviewed in ' + esc(cur.name) + '.</p></div>'); $('[data-back]', body).addEventListener('click', home); K.log('study', 'Studied ' + cur.name + ' (' + queue.length + ' cards)', 'aviation'); return; }
        var i = queue[qi], c = cur.cards[i], b = SD.boxes[key(cur, i)] || { box: 0 }; flipped = false;
        body.innerHTML = appShell('k-study', '<button class="btn small" type="button" data-back>← Decks</button><span class="kmeta kgrow">' + esc(cur.name) + ' · card ' + (qi + 1) + ' of ' + queue.length + ' · box ' + b.box + '</span>',
          '<button type="button" class="kflash" data-flip aria-live="polite"><span class="kf-q">' + fmt(c.q) + '</span><span class="kf-a" hidden>' + fmt(c.a) + '</span><small>tap or press space to flip</small></button><div class="actions kcenter" data-grade hidden><button class="btn" type="button" data-g="0">Again</button><button class="btn" type="button" data-g="1">Hard</button><button class="btn primary" type="button" data-g="2">Got it</button></div>');
        $('[data-back]', body).addEventListener('click', home);
        var fl = $('[data-flip]', body); fl.addEventListener('click', flip); fl.focus();
        function flip() { flipped = !flipped; $('.kf-a', body).hidden = !flipped; $('[data-grade]', body).hidden = !flipped; }
        fl.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); flip(); } else if (flipped && /^[123]$/.test(e.key)) grade(+e.key - 1); });
        $$('[data-g]', body).forEach(function (g) { g.addEventListener('click', function () { grade(+g.dataset.g); }); });
        function grade(g) { var nb = g === 0 ? 0 : g === 1 ? Math.max(1, b.box) : Math.min(5, b.box + 1); SD.boxes[key(cur, i)] = { box: nb, next: ymd(new Date(Date.now() + BOX_DAYS[nb] * 864e5)) }; if (g === 2) SD.stats.right++; else SD.stats.wrong++; saveSD(); qi++; card(); }
      }
      home();
    } });
