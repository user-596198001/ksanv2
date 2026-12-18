
    /* ============================================================ MORE TEXT TOOLS */
    def('cut', 'text', 'cut -d<delim> -f<n[,n]> | cut -c<a>-<b>', 'Pick fields or character ranges from each line.', function (a, cx) {
      var d = '\t', f = null, ch = null, rest = [];
      a.forEach(function (x) { if (/^-d/.test(x)) d = x.slice(2) || ' '; else if (/^-f/.test(x)) f = x.slice(2).split(',').map(function (n) { return +n - 1; }); else if (/^-c/.test(x)) ch = x.slice(2).split('-').map(Number); else rest.push(x); });
      if (!f && !ch) fail('usage: cut -d, -f2  or  cut -c1-5');
      return esc(srcText(rest, cx, 'cut').replace(/\n$/, '').split('\n').map(function (l) { return ch ? l.slice(ch[0] - 1, ch[1] || l.length) : l.split(d).filter(function (x, i) { return f.indexOf(i) > -1; }).join(d); }).join('\n'));
    }, { noglob: true, x: ['cat ~/garage/camry.txt | cut -d: -f1', 'echo hello world | cut -c1-5'] });
    def('sed', 'text', "sed 's/find/replace/[g][i]' [file]", 'Find and replace in each line (regex).', function (a, cx) {
      need(a, 1, "sed 's/a/b/g'"); var m = a[0].match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/); if (!m) fail("sed: use s/find/replace/flags");
      var re; try { re = new RegExp(m[2], m[4]); } catch (e) { fail('sed: bad pattern'); }
      return esc(srcText(a.slice(1), cx, 'sed').replace(/\n$/, '').split('\n').map(function (l) { return l.replace(re, m[3]); }).join('\n'));
    }, { noglob: true, x: ["echo gear up | sed 's/up/down/'", "cat ~/todo.txt | sed 's/\\[ \\]/TODO/g'"] });
    def('tr', 'text', 'tr <from> <to> | tr -d <chars>', 'Translate or delete characters.', function (a, cx) {
      need(a, 2, 'tr abc xyz  or  tr -d aeiou'); var t = cx.stdin || '';
      if (a[0] === '-d') return esc(t.split('').filter(function (c) { return a[1].indexOf(c) < 0; }).join(''));
      return esc(t.split('').map(function (c) { var i = a[0].indexOf(c); return i < 0 ? c : (a[1][i] != null ? a[1][i] : a[1][a[1].length - 1]); }).join(''));
    }, { noglob: true });
    def('seq', 'text', 'seq [start] <end> [step]', 'Print a sequence of numbers.', function (a) {
      need(a, 1, 'seq 1 10 [step]'); var s = a.length > 1 ? num(a[0]) : 1, e = num(a.length > 1 ? a[1] : a[0]), st = a[2] ? num(a[2]) : (e >= s ? 1 : -1);
      if (!st || Math.abs((e - s) / st) > 5000) fail('seq: too many numbers (max 5000)');
      var o = []; for (var v = s; st > 0 ? v <= e : v >= e; v += st) o.push(+v.toFixed(10)); return o.join('\n');
    });
    def('diff', 'text', 'diff <file1> <file2>', 'Line-by-line differences between two files.', function (a) {
      need(a, 2, 'diff <file1> <file2>');
      var A = read(node(a[0]) || fail('diff: ' + a[0] + ': no such file')).replace(/\n$/, '').split('\n'), Bv = read(node(a[1]) || fail('diff: ' + a[1] + ': no such file')).replace(/\n$/, '').split('\n');
      if (A.length * Bv.length > 250000) fail('diff: files too large');
      var L = []; for (var i = A.length; i >= 0; i--) { L[i] = []; for (var j = Bv.length; j >= 0; j--) L[i][j] = i === A.length || j === Bv.length ? 0 : A[i] === Bv[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
      var o = [], x = 0, y = 0;
      while (x < A.length || y < Bv.length) {
        if (x < A.length && y < Bv.length && A[x] === Bv[y]) { o.push(C.dim('  ' + A[x])); x++; y++; }
        else if (y < Bv.length && (x === A.length || L[x][y + 1] >= L[x + 1][y])) { o.push(C.ok('+ ' + Bv[y])); y++; }
        else { o.push(C.err('- ' + A[x])); x++; }
      }
      return o.join('\n');
    });
    def('json', 'text', 'json [file]', 'Validate and pretty-print JSON (file or piped).', function (a, cx) {
      var t = srcText(a, cx, 'json'), v; try { v = JSON.parse(t); } catch (e) { fail('json: invalid — ' + e.message); }
      return esc(JSON.stringify(v, null, 2)).replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="c-blue">$1</span>$2').replace(/: (-?\d[\d.e+-]*|true|false|null)/g, ': <span class="c-acc">$1</span>');
    });
    def('jq', 'text', 'jq <.path.to[0].value>', 'Read a value out of piped JSON.', function (a, cx) {
      need(a, 1, 'jq .key'); var v; try { v = JSON.parse(cx.stdin || ''); } catch (e) { fail('jq: input is not JSON'); }
      (a[0].match(/[^.[\]]+/g) || []).forEach(function (k) { v = v == null ? undefined : v[/^\d+$/.test(k) ? +k : k]; });
      return v === undefined ? C.dim('null') : esc(typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v));
    }, { noglob: true, x: ["echo '{\"car\":{\"model\":\"Camry\"}}' | jq .car.model"] });
    def('base64', 'text', 'base64 [-d] <text>', 'Encode or decode Base64 (UTF-8 safe).', function (a, cx) {
      var fa = flags(a), t = fa.a.length ? fa.a.join(' ') : (cx.stdin || '').replace(/\n$/, '');
      try { return esc(fa.f.d ? new TextDecoder().decode(Uint8Array.from(atob(t.trim()), function (c) { return c.charCodeAt(0); })) : btoa(String.fromCharCode.apply(null, Array.from(new TextEncoder().encode(t))))); }
      catch (e) { fail('base64: invalid input'); }
    }, { noglob: true });
    def('urlencode', 'text', 'urlencode <text>', 'Percent-encode text for URLs.', function (a, cx) { return esc(encodeURIComponent(a.join(' ') || cx.stdin || '')); }, { noglob: true });
    def('urldecode', 'text', 'urldecode <text>', 'Decode percent-encoded text.', function (a, cx) { try { return esc(decodeURIComponent(a.join(' ') || cx.stdin || '')); } catch (e) { fail('urldecode: malformed input'); } }, { noglob: true });
    def('xxd', 'text', 'xxd <text>', 'Hex dump of text (or piped input).', function (a, cx) {
      var b = Array.from(new TextEncoder().encode(a.join(' ') || cx.stdin || '')).slice(0, 2048), o = [];
      for (var i = 0; i < b.length; i += 16) { var row = b.slice(i, i + 16); o.push(C.dim(i.toString(16).padStart(8, '0') + ':') + ' ' + pad(row.map(function (x) { return x.toString(16).padStart(2, '0'); }).join(' '), 48) + '  ' + C.acc(row.map(function (x) { return x >= 32 && x < 127 ? String.fromCharCode(x) : '.'; }).join(''))); }
      return o.join('\n').replace(/<span class="c-acc">(.*?)<\/span>/g, function (m, s) { return '<span class="c-acc">' + esc(s) + '</span>'; });
    }, { noglob: true });
    var MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.' };
    def('morse', 'text', 'morse <text> | morse -d "... --- ..."', 'Morse code, both directions (also the ident on nav aids).', function (a, cx) {
      if (a[0] === '-d') { var rev = {}; Object.keys(MORSE).forEach(function (k) { rev[MORSE[k]] = k; }); return esc(a.slice(1).join(' ').split(/\s*\/\s*|\s{3,}/).map(function (w) { return w.trim().split(/\s+/).map(function (c) { return rev[c] || '?'; }).join(''); }).join(' ')); }
      var t = (a.join(' ') || cx.stdin || '').toUpperCase(); need([t].filter(Boolean), 1, 'morse <text>');
      return C.acc(t.split(' ').map(function (w) { return w.split('').map(function (c) { return MORSE[c] || ''; }).filter(Boolean).join(' '); }).join(' / '));
    }, { noglob: true, x: ['morse SOS', 'morse -d "-.-- -.-- -.-."'] });
    def('freq', 'text', 'freq [file]', 'Word frequency (top 15).', function (a, cx) {
      var w = (srcText(a, cx, 'freq').toLowerCase().match(/[a-z0-9'-]{2,}/g) || []), c = {};
      w.forEach(function (x) { c[x] = (c[x] || 0) + 1; });
      var top = Object.keys(c).sort(function (x, y) { return c[y] - c[x]; }).slice(0, 15), mx = top.length ? c[top[0]] : 1;
      return top.map(function (k) { return pad(k, 16) + C.acc('▇'.repeat(Math.max(1, Math.round(c[k] / mx * 24)))) + ' ' + c[k]; }).join('\n') || C.dim('no words');
    });

    /* ============================================================ MORE SHELL */
    def('repeat', 'shell', 'repeat <n> <command>', 'Run a command n times; $i holds the count.', function (a) {
      need(a, 2, 'repeat 3 echo lap $i'); var n = clampI(parseInt(a[0], 10), 1, 50), cmd = a.slice(1).join(' '), k = 0;
      return (function next() { if (k >= n) { delete env.i; return Promise.resolve(null); } env.i = String(++k); return exec(cmd.replace(/\$i\b/g, env.i)).then(next); })();
    }, { noglob: true });
    def('watch', 'shell', 'watch <seconds> <command>', 'Re-run a command on a timer until Ctrl+C.', function (a, cx) {
      need(a, 2, 'watch 2 date'); var s = Math.max(1, Math.min(600, num(a[0], 'seconds'))), cmd = a.slice(1).join(' '), el = cx.live; if (el) el.dataset.live = '1';
      return longRun(function () {
        function tick() { var start = out.children.length; exec(cmd, true).then(function () { var got2 = Array.prototype.slice.call(out.children, start); if (el) { el.innerHTML = C.dim('every ' + s + 's: ' + cmd + ' · ' + new Date().toLocaleTimeString('en-GB') + ' · Ctrl+C') + '\n' + got2.map(function (d) { return d.innerHTML; }).join('\n'); out.appendChild(el); } got2.forEach(function (d) { d.remove(); }); scroll(); }); }
        tick(); var t = setInterval(tick, s * 1000); return function () { clearInterval(t); };
      });
    }, { noglob: true, x: ['watch 1 date', 'watch 5 cat /proc/uptime'] });
    def('time', 'shell', 'time <command>', 'Measure how long a command takes.', function (a) {
      need(a, 1, 'time <command>'); var t0 = performance.now();
      return exec(a.join(' ')).then(function () { return C.dim('real ' + ((performance.now() - t0) / 1000).toFixed(3) + 's'); });
    }, { noglob: true });
    var jobs = [];
    def('every', 'shell', 'every <minutes> <command> | every list | every stop <n>', 'Background jobs while KSAN stays open.', function (a) {
      if (!a.length || a[0] === 'list') return jobs.length ? jobs.map(function (j, i) { return C.dim('[' + (i + 1) + ']') + ' every ' + j.m + 'm  ' + esc(j.cmd) + C.dim('  ran ' + j.runs + '×'); }).join('\n') : C.dim('no background jobs');
      if (a[0] === 'stop') { var j = jobs[parseInt(a[1], 10) - 1]; if (!j) fail('every: no job ' + a[1]); clearInterval(j.t); jobs.splice(jobs.indexOf(j), 1); return C.ok('stopped job ' + a[1]); }
      var m = num(a[0], 'minutes'); if (m < 0.1 || m > 1440) fail('every: 0.1–1440 minutes'); if (jobs.length >= 5) fail('every: up to 5 jobs');
      var job = { m: m, cmd: a.slice(1).join(' '), runs: 0 };
      job.t = setInterval(function () { if (!body.isConnected) { clearInterval(job.t); return; } job.runs++; line(C.dim('[job] ' + job.cmd)); exec(job.cmd); }, m * 6e4);
      jobs.push(job); return C.ok('[' + jobs.length + '] every ' + m + 'm: ' + job.cmd);
    }, { noglob: true });
    CMD.jobs = { fn: function () { return CMD.every.fn(['list']); }, c: 'shell', u: 'jobs', d: 'List background jobs.' };
    var marks = store('ksan.marks') || {};
    def('bookmark', 'files', 'bookmark [name] | bookmark go <name> | bookmark rm <name>', 'Save folders and jump back to them.', function (a) {
      if (!a.length) return Object.keys(marks).length ? table(Object.keys(marks).map(function (k) { return [k, pretty(marks[k])]; })) : C.dim('no bookmarks. try: bookmark gear');
      if (a[0] === 'go') { if (!marks[a[1]]) fail('bookmark: ' + a[1] + ' not found'); return CMD.cd.fn([marks[a[1]]]); }
      if (a[0] === 'rm') { delete marks[a[1]]; store('ksan.marks', marks); return C.ok('removed ' + a[1]); }
      marks[a[0]] = cwd; store('ksan.marks', marks); return C.ok(a[0] + ' → ' + pretty(cwd));
    });
    def('du', 'files', 'du [path]', 'Disk usage of a folder.', function (a) {
      var n = node(a[0] || '.'); if (!n) fail('du: no such path');
      function size(x) { return x.type === 'dir' ? Object.keys(x.children).reduce(function (s, k) { return s + size(x.children[k]); }, 0) : read(x).length; }
      if (n.type !== 'dir') return size(n) + ' B';
      return table(Object.keys(n.children).sort().map(function (k) { return [(size(n.children[k]) / 1024).toFixed(2) + ' KB', k + (n.children[k].type === 'dir' ? '/' : '')]; }).concat([[(size(n) / 1024).toFixed(2) + ' KB', 'total']]));
    });
    def('tab', 'shell', 'tab new | tab close | tab next', 'Terminal tabs (also Alt+T, Alt+W, Alt+1…9).', function (a) {
      if (!opts.tabs) fail('tab: tabs are not available here');
      if (a[0] === 'new') { opts.tabs.add(); return null; } if (a[0] === 'close') { opts.tabs.close(); return null; } if (a[0] === 'next') { opts.tabs.next(); return null; }
      fail('usage: tab new | tab close | tab next');
    });

    /* ============================================================ MORE ELECTRONICS */
    def('series', 'engineering', 'series <R1> <R2> …', 'Total of resistors in series.', function (a) { need(a, 2, 'series 1k 2.2k'); return 'R = ' + C.acc(si(a.reduce(function (s, x) { return s + evalExpr(x); }, 0), 'Ω')); });
    def('parallel', 'engineering', 'parallel <R1> <R2> …', 'Total of resistors in parallel.', function (a) { need(a, 2, 'parallel 1k 1k'); return 'R = ' + C.acc(si(1 / a.reduce(function (s, x) { var r = evalExpr(x); if (!(r > 0)) fail('parallel: values must be > 0'); return s + 1 / r; }, 0), 'Ω')); });
    def('rc', 'engineering', 'rc <R> <C>', 'RC time constant and −3 dB cutoff.', function (a) {
      need(a, 2, 'rc 10k 100n'); var R = evalExpr(a[0]), Cc = evalExpr(a[1]), tau = R * Cc;
      return table([['τ = RC', si(tau, 's')], ['5τ (≈ full charge)', si(5 * tau, 's')], ['f(−3 dB)', si(1 / (2 * Math.PI * tau), 'Hz')]]);
    }, { x: ['rc 10k 100n', 'rc 1M 1u'] });
    def('xc', 'engineering', 'xc <C> <f>', 'Capacitive reactance.', function (a) { need(a, 2, 'xc 100n 1k'); return 'Xc = ' + C.acc(si(1 / (2 * Math.PI * evalExpr(a[1]) * evalExpr(a[0])), 'Ω')); });
    def('xl', 'engineering', 'xl <L> <f>', 'Inductive reactance.', function (a) { need(a, 2, 'xl 10m 400'); return 'XL = ' + C.acc(si(2 * Math.PI * evalExpr(a[1]) * evalExpr(a[0]), 'Ω')); });
    def('resonance', 'engineering', 'resonance <L> <C>', 'LC resonant frequency.', function (a) { need(a, 2, 'resonance 10m 100n'); return 'f₀ = ' + C.acc(si(1 / (2 * Math.PI * Math.sqrt(evalExpr(a[0]) * evalExpr(a[1]))), 'Hz')); });
    def('awg', 'engineering', 'awg [gauge]', 'Wire gauge: diameter, area, copper resistance.', function (a) {
      function row(n) { var d = 0.127 * Math.pow(92, (36 - n) / 39), area = Math.PI / 4 * d * d; return ['AWG ' + n, d.toFixed(3) + ' mm', area.toFixed(3) + ' mm²', (0.017241 / area * 1000).toFixed(2) + ' Ω/km']; }
      if (a[0]) { var n = parseInt(a[0], 10); if (!(n >= 0 && n <= 40)) fail('awg: 0–40'); return table([row(n)], ['GAUGE', 'DIAMETER', 'AREA', 'COPPER']); }
      return table([10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30].map(row), ['GAUGE', 'DIAMETER', 'AREA', 'COPPER']);
    });
    def('db', 'engineering', 'db <ratio> [power|voltage] | db dbm <mW> | db mw <dBm>', 'Decibel conversions.', function (a) {
      need(a, 1, 'db 2 power');
      if (a[0] === 'dbm') return C.acc((10 * Math.log10(num(a[1]))).toFixed(2) + ' dBm');
      if (a[0] === 'mw') return C.acc(nice(Math.pow(10, num(a[1]) / 10)) + ' mW');
      var r = num(a[0]); if (!(r > 0)) fail('db: ratio must be > 0');
      return C.acc(((a[1] === 'voltage' ? 20 : 10) * Math.log10(r)).toFixed(2) + ' dB') + C.dim(' (' + (a[1] === 'voltage' ? 'voltage/current' : 'power') + ' ratio ' + r + ')');
    });
    def('adc', 'engineering', 'adc <raw> [bits] [vref]', 'ADC reading to volts (defaults: 12-bit, 3.3 V).', function (a) {
      need(a, 1, 'adc 2048 [12] [3.3]'); var raw = num(a[0]), bits = a[1] ? num(a[1]) : 12, vr = a[2] ? num(a[2]) : 3.3, max = Math.pow(2, bits) - 1;
      if (raw < 0 || raw > max) fail('adc: raw must be 0–' + max);
      return C.acc((raw / max * vr).toFixed(4) + ' V') + C.dim('  (' + (raw / max * 100).toFixed(1) + '% of ' + vr + ' V · ESP32 ADCs are non-linear near the rails)');
    });
    def('servo', 'engineering', 'servo <angle> [minµs] [maxµs]', 'Pulse width and 50 Hz duty for a hobby servo angle.', function (a) {
      need(a, 1, 'servo 90'); var ang = num(a[0]), lo = a[1] ? num(a[1]) : 1000, hi3 = a[2] ? num(a[2]) : 2000;
      if (ang < 0 || ang > 180) fail('servo: 0–180°'); var us = lo + ang / 180 * (hi3 - lo);
      return table([['pulse', us.toFixed(0) + ' µs'], ['duty @ 50 Hz', (us / 20000 * 100).toFixed(2) + ' %'], ['16-bit LEDC count', String(Math.round(us / 20000 * 65535))]]);
    }, { x: ['servo 0', 'servo 90', 'servo 180 500 2500'] });
    def('pwm', 'engineering', 'pwm <duty %> <freq Hz> [bits]', 'PWM timing and counts.', function (a) {
      need(a, 2, 'pwm 25 5000 [8]'); var dty = num(a[0]) / 100, f = evalExpr(a[1]), b = a[2] ? num(a[2]) : 8;
      if (dty < 0 || dty > 1 || !(f > 0)) fail('pwm: duty 0–100, freq > 0');
      return table([['period', si(1 / f, 's')], ['high time', si(dty / f, 's')], ['count (' + b + '-bit)', Math.round(dty * (Math.pow(2, b) - 1)) + ' / ' + (Math.pow(2, b) - 1)]]);
    });

    /* ============================================================ MORE AVIATION (E6B) */
    def('wca', 'aviation', 'wca <TAS kt> <course°> <wind from°> <wind kt>', 'Wind triangle: heading, correction angle, groundspeed.', function (a) {
      need(a, 4, 'wca 110 270 320 20'); var tas = num(a[0]), crs = num(a[1]), wd = num(a[2]), ws = num(a[3]);
      var rel = (wd - crs) * Math.PI / 180, x = ws * Math.sin(rel) / tas; if (Math.abs(x) > 1) fail('wca: wind too strong for that airspeed');
      var w = Math.asin(x), hdg = (crs + w * 180 / Math.PI + 360) % 360, gs = tas * Math.cos(w) - ws * Math.cos(rel);
      return table([['wind correction', (w * 180 / Math.PI).toFixed(1) + '° ' + (w >= 0 ? 'right' : 'left')], ['heading', Math.round(hdg).toString().padStart(3, '0') + '°'], ['groundspeed', gs.toFixed(0) + ' kt']]);
    }, { x: ['wca 110 270 320 20'] });
    def('eta', 'aviation', 'eta <distance nm> <groundspeed kt>', 'Time en route and arrival time.', function (a) {
      need(a, 2, 'eta 145 118'); var h = num(a[0]) / num(a[1]); if (!(h > 0)) fail('eta: values must be > 0');
      var arr = new Date(Date.now() + h * 36e5);
      return table([['time en route', Math.floor(h) + 'h ' + String(Math.round(h % 1 * 60)).padStart(2, '0') + 'm'], ['ETA (local)', arr.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })], ['ETA (UTC)', String(arr.getUTCHours()).padStart(2, '0') + String(arr.getUTCMinutes()).padStart(2, '0') + 'Z']]);
    });
    def('fuel', 'aviation', 'fuel <burn per hour> <hours> [reserve minutes]', 'Trip fuel plus reserve.', function (a) {
      need(a, 2, 'fuel 8.5 2.2 45'); var b = num(a[0]), h = num(a[1]), r = a[2] ? num(a[2]) : 30;
      return table([['trip', (b * h).toFixed(1)], ['reserve (' + r + ' min)', (b * r / 60).toFixed(1)], ['total', (b * (h + r / 60)).toFixed(1)]]) + '\n' + C.dim('same units as the burn rate · planning aid only');
    });
    def('tas', 'aviation', 'tas <IAS kt> <pressure alt ft> <OAT °C>', 'Approximate true airspeed (IAS ≈ CAS).', function (a) {
      need(a, 3, 'tas 120 8000 -5'); var ias = num(a[0]), pa = num(a[1]), oat = num(a[2]);
      var P = Math.pow(1 - 6.8756e-6 * pa, 5.2559), sigma = P * 288.15 / (oat + 273.15), tas = ias / Math.sqrt(sigma);
      return 'TAS ≈ ' + C.acc(tas.toFixed(0) + ' kt') + C.dim('  (density ratio ' + sigma.toFixed(3) + ')');
    });
    def('mach', 'aviation', 'mach <TAS kt> <OAT °C>', 'Mach number from true airspeed and temperature.', function (a) {
      need(a, 2, 'mach 450 -56'); var a0 = 38.967854 * Math.sqrt(num(a[1]) + 273.15);
      return 'M ' + C.acc((num(a[0]) / a0).toFixed(3)) + C.dim('  (speed of sound ' + a0.toFixed(0) + ' kt)');
    });
    def('runway', 'aviation', 'runway <magnetic heading°>', 'Runway number and its reciprocal.', function (a) {
      need(a, 1, 'runway 287'); var h = (num(a[0]) % 360 + 360) % 360, n = Math.round(h / 10) || 36, r = (n + 18 - 1) % 36 + 1;
      return C.acc('RWY ' + String(n).padStart(2, '0') + '/' + String(r).padStart(2, '0'));
    });

    /* ============================================================ SECURITY */
    def('passgen', 'security', 'passgen [length] [-s]', 'Strong random password (-s: letters and digits only).', function (a) {
      var fa = flags(a), n = clampI(parseInt(fa.a[0], 10) || 20, 8, 128), set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789' + (fa.f.s ? '' : '!@#$%^&*-_=+?');
      var r = new Uint32Array(n); crypto.getRandomValues(r);
      return C.acc(esc(Array.from(r).map(function (x) { return set[x % set.length]; }).join(''))) + C.dim('  ~' + Math.round(n * Math.log2(set.length)) + ' bits');
    });
    def('entropy', 'security', 'entropy <password>', 'Rough password strength (never stored).', function (a) {
      need(a, 1, 'entropy <password>'); var p = a.join(' '), pool = 0;
      if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
      var bits = Math.round(p.length * Math.log2(pool || 1)), lvl = bits < 40 ? C.err('weak') : bits < 70 ? C.warn('fair') : bits < 100 ? C.ok('strong') : C.ok('very strong');
      hist.pop(); store('ksan.history', hist);   /* keep passwords out of history */
      return '~' + bits + ' bits · ' + lvl + C.dim(' · length matters most. not saved to history.');
    }, { noglob: true });
    def('ipcalc', 'security', 'ipcalc <ip>/<prefix>', 'Subnet calculator.', function (a) {
      need(a, 1, 'ipcalc 192.168.1.42/24'); var m = a[0].match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
      if (!m || m.slice(1, 5).some(function (o) { return +o > 255; }) || +m[5] > 32) fail('ipcalc: give an address like 10.0.0.5/24');
      var ip = ((+m[1] << 24) | (+m[2] << 16) | (+m[3] << 8) | +m[4]) >>> 0, pre = +m[5], mask = pre ? (0xffffffff << (32 - pre)) >>> 0 : 0, net = (ip & mask) >>> 0, bc = (net | ~mask) >>> 0;
      var q = function (v) { return [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.'); };
      return table([['address', q(ip)], ['netmask', q(mask) + ' (/' + pre + ')'], ['network', q(net)], ['broadcast', q(bc)], ['hosts', pre >= 31 ? String(pre === 32 ? 1 : 2) : (bc - net - 1).toLocaleString('en-CA') + ' (' + q(net + 1) + ' – ' + q(bc - 1) + ')'], ['private', /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(q(ip)) ? 'yes' : 'no']]);
    });
    def('port', 'security', 'port [number]', 'Well-known TCP/UDP ports.', function (a) {
      var P = { 20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 143: 'IMAP', 161: 'SNMP', 389: 'LDAP', 443: 'HTTPS', 445: 'SMB', 502: 'Modbus', 993: 'IMAPS', 1883: 'MQTT', 3306: 'MySQL', 3389: 'RDP', 5432: 'PostgreSQL', 8080: 'HTTP alt', 8883: 'MQTT over TLS' };
      if (a[0]) return P[a[0]] ? C.acc(a[0]) + '  ' + esc(P[a[0]]) : C.dim('port ' + a[0] + ' has no common assignment here');
      return table(Object.keys(P).map(function (k) { return [k, P[k]]; }), ['PORT', 'SERVICE']);
    });
    def('caesar', 'security', 'caesar <shift> <text>', 'Caesar cipher (negative shift decodes).', function (a, cx) {
      need(a, 1, 'caesar 3 hello'); var s = ((parseInt(a[0], 10) % 26) + 26) % 26, t = a.slice(1).join(' ') || cx.stdin || '';
      return esc(t.replace(/[a-z]/gi, function (c) { var b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + s) % 26 + b); }));
    }, { noglob: true });
    def('rot13', 'security', 'rot13 <text>', 'ROT13 (its own inverse).', function (a, cx) { return CMD.caesar.fn(['13'].concat(a), cx); }, { noglob: true });

    /* ============================================================ MORE FUN */
    def('color', 'fun', 'color <#hex | r g b>', 'Preview a colour and convert hex ↔ RGB ↔ HSL.', function (a) {
      need(a, 1, 'color #ff4f00'); var r, g, b;
      if (a.length >= 3) { r = clampI(+a[0], 0, 255); g = clampI(+a[1], 0, 255); b = clampI(+a[2], 0, 255); }
      else { var h = a[0].replace('#', ''); if (h.length === 3) h = h.split('').map(function (x) { return x + x; }).join(''); if (!/^[0-9a-f]{6}$/i.test(h)) fail('color: use #rrggbb or r g b'); r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4), 16); }
      var hex = '#' + [r, g, b].map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''), R = r / 255, G = g / 255, Bb = b / 255, mx = Math.max(R, G, Bb), mn = Math.min(R, G, Bb), l = (mx + mn) / 2, d = mx - mn, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
      var hh = !d ? 0 : mx === R ? 60 * (((G - Bb) / d) % 6) : mx === G ? 60 * ((Bb - R) / d + 2) : 60 * ((R - G) / d + 4);
      return '<span style="background:' + hex + ';border-radius:3px">' + '&nbsp;'.repeat(10) + '</span>  ' + C.acc(hex) + C.dim('  rgb(' + r + ', ' + g + ', ' + b + ')  hsl(' + Math.round((hh + 360) % 360) + ', ' + Math.round(s * 100) + '%, ' + Math.round(l * 100) + '%)');
    });
    def('clock', 'fun', 'clock', 'A big live clock (Ctrl+C to stop).', function (a, cx) {
      var el = cx.live; if (!el) fail('clock: needs a terminal'); el.dataset.live = '1';
      return longRun(function () { function draw() { var d = new Date(); el.innerHTML = CMD.banner.fn([String(d.getHours()).padStart(2, '0') + '-' + String(d.getMinutes()).padStart(2, '0') + '-' + String(d.getSeconds()).padStart(2, '0')]).replace(/\n$/, '') + '\n' + C.dim(d.toDateString() + ' · Ctrl+C to stop'); scroll(); } draw(); var t = setInterval(draw, 1000); return function () { clearInterval(t); }; });
    });
    def('life', 'fun', 'life [generations]', "Conway's Game of Life (Ctrl+C to stop).", function (a, cx) {
      var el = cx.live; if (!el) fail('life: needs a terminal'); el.dataset.live = '1';
      var W3 = 56, H3 = 18, max = clampI(parseInt(a[0], 10) || 300, 10, 2000), gen = 0, g = [];
      for (var y = 0; y < H3; y++) { g.push([]); for (var x = 0; x < W3; x++) g[y].push(Math.random() < .28 ? 1 : 0); }
      return longRun(function (done) {
        var t = setInterval(function () {
          var n = g.map(function (row, y) { return row.map(function (c, x) { var k = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (dy || dx) k += g[(y + dy + H3) % H3][(x + dx + W3) % W3]; return k === 3 || (c && k === 2) ? 1 : 0; }); });
          g = n; gen++;
          el.innerHTML = '<span class="c-acc">' + g.map(function (r) { return r.map(function (c) { return c ? '●' : ' '; }).join(''); }).join('\n') + '</span>\n' + C.dim('generation ' + gen + ' · Ctrl+C to stop');
          if (gen >= max) { clearInterval(t); done(); }
        }, 90);
        return function () { clearInterval(t); };
      }).then(function () { return null; });
    });
