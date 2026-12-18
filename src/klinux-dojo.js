/* =====================================================================
   KLinux Dojo engine + the Avionics Cyber Dojo.
   One engine (window.KLDojoMake) drives every dojo: tracks unlock in order,
   each challenge has a lesson, an objective, hints (−2 XP each) and a
   solution you can reveal (half XP). Answers are checked by SHA-256.
   Python challenges run real tests in a sandboxed worker (Pyodide),
   stopped after 10 s. Progress stays in this browser.
   ===================================================================== */
(function () {
  'use strict';
  var HOME = '/home/operator';
  function store(KEY, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { return null; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  function norm(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
  /* deterministic PRNG so the seeded files (and their answers) are the same for everyone */
  function prng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function rot13(s) { return s.replace(/[a-z]/gi, function (c) { var b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); }); }

  /* `code`, and {{X}} for an overbar (NOT X), the way it's written on paper */
  function fmt(t) { return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\{\{(.+?)\}\}/g, '<span class="ob">$1</span>'); }
  /* ------------------------------------------------------------ Python runner (Pyodide in a worker) */
  var PYO = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
  function workerMain(PYO) {
    /* runs inside the worker */
    importScripts(PYO + 'pyodide.js');
    var ready = loadPyodide({ indexURL: PYO });
    var RUNNER = 'import traceback\n__r = None\ntry:\n    exec(compile(__code, "challenge.py", "exec"), {})\nexcept AssertionError as e:\n    __r = "FAILED: " + (str(e) or "an assertion did not hold")\nexcept Exception:\n    __r = traceback.format_exc()\n__r';
    self.onmessage = function (e) {
      ready.then(function (py) {
        return (e.data.pkg && e.data.pkg.length ? py.loadPackage(e.data.pkg) : Promise.resolve()).then(function () {
          var out = []; py.setStdout({ batched: function (x) { out.push(x); } }); py.setStderr({ batched: function (x) { out.push(x); } });
          py.globals.set('__code', e.data.code + '\n\n' + e.data.test + '\nprint("ALL TESTS PASSED")');
          return py.runPythonAsync(RUNNER).then(function (r) { var o = out.join('\n'); self.postMessage({ ok: !r && o.indexOf('ALL TESTS PASSED') > -1, out: o, err: r || '' }); });
        });
      }).catch(function (x) { self.postMessage({ ok: false, out: '', err: String(x && x.message || x) }); });
    };
    ready.then(function () { self.postMessage({ boot: 1 }); }, function (x) { self.postMessage({ bootErr: String(x) }); });
  }
  var WSRC = '(' + workerMain.toString() + ')(' + JSON.stringify(PYO) + ');';
  var worker = null, wReady = null;
  function runPy(code, test, pkg) {
    if (!worker) { worker = new Worker(URL.createObjectURL(new Blob([WSRC], { type: 'text/javascript' }))); wReady = new Promise(function (res, rej) { worker.onmessage = function (e) { if (e.data && e.data.boot) res(); if (e.data && e.data.bootErr) rej(new Error('Python failed to start: ' + e.data.bootErr)); }; worker.onerror = function (e) { rej(new Error('Python could not load (needs internet the first time).')); }; setTimeout(function () { rej(new Error('Python is taking too long to load. Check your connection.')); }, 60000); }); }
    return wReady.then(function () {
      return new Promise(function (res) {
        var done = false, to = setTimeout(function () { if (done) return; done = true; worker.terminate(); worker = null; res({ ok: false, out: '', err: 'Stopped after 10 seconds: an infinite loop?' }); }, 10000);
        worker.onmessage = function (e) { if (e.data.boot || done) return; done = true; clearTimeout(to); res(e.data); };
        worker.postMessage({ code: code, test: test, pkg: pkg || [] });
      });
    });
  }


  /* ------------------------------------------------------------ engine */
  window.KLDojoMake = function (cfg) {
    var KEY = cfg.key, D = cfg.dir, T = cfg.tracks;
    var ALL = []; T.forEach(function (t) { t.c.forEach(function (c, i) { c.track = t; c.idx = i; ALL.push(c); }); });
    var P = Object.assign({ solved: {}, hints: {}, sol: {}, code: {} }, store(KEY) || {});
    function save() { store(KEY, P); }
    var answers = {};
    var api = {
      tracks: T, title: cfg.title,
      seed: function (getV, setV) {
        var V = getV(), F = cfg.files(), changed = false;
        if (cfg.answers) Object.assign(answers, cfg.answers(F));
        Object.keys(F).forEach(function (k) { if (k.indexOf('__') === 0 || V.files[D + k] != null) return; changed = true; V.files[D + k] = F[k]; var parts = (D + k).split('/'); for (var i = 3; i < parts.length; i++) { var d = parts.slice(0, i).join('/'); if (V.dirs.indexOf(d) < 0) V.dirs.push(d); } });
        return Promise.resolve(cfg.after ? cfg.after(F, V) : null).then(function (extra) { if (extra) Object.keys(extra).forEach(function (k) { if (V.files[D + k] == null) { V.files[D + k] = extra[k]; changed = true; } }); if (changed) setV(V); });
      },
      stats: function () { var xp = 0, max = 0; ALL.forEach(function (c) { max += c.xp; if (P.solved[c.id]) xp += Math.max(1, c.xp - (P.hints[c.id] || 0) * 2 - (P.sol[c.id] ? Math.ceil(c.xp / 2) : 0)); }); return { xp: xp, max: max, done: Object.keys(P.solved).filter(function (k) { return ALL.some(function (c) { return c.id === k; }); }).length, total: ALL.length }; },
      commands: function (Tm) {
        var C = Tm.C;
        if (cfg.commands) cfg.commands(Tm);
        Tm.def(cfg.cmd, 'dev', cfg.cmd, 'Your progress in the ' + cfg.title + '.', function () {
          var st = api.stats();
          return C.acc(cfg.title) + C.dim('  ·  ') + st.done + '/' + st.total + ' solved  ·  ' + st.xp + '/' + st.max + ' XP\n' + T.map(function (t) { var n = t.c.filter(function (c) { return P.solved[c.id]; }).length; return '  ' + (n === t.c.length ? C.ok('✓') : ' ') + ' ' + t.n.padEnd(26) + C.dim(n + '/' + t.c.length); }).join('\n') + '\n' + C.dim('Open ' + cfg.title + ' from the dock. Files: ' + D.replace(HOME, '~'));
        });
      },
    mount: function (body, ctx) {
      var cur = null;
      function unlocked(c) { return c.idx === 0 || !!P.solved[c.track.c[c.idx - 1].id]; }
      function nextOpen() { return ALL.filter(function (c) { return !P.solved[c.id] && unlocked(c); })[0] || ALL[0]; }
      function side() {
        var st = api.stats();
        return '<aside class="dj-side"><header><b>' + esc(cfg.title) + '</b><span>' + st.xp + ' / ' + st.max + ' XP</span><i style="--p:' + (st.xp / st.max * 100).toFixed(1) + '%"></i><small>' + st.done + ' of ' + st.total + ' solved</small></header>' +
          T.map(function (t) { var n = t.c.filter(function (c) { return P.solved[c.id]; }).length; return '<section><h4><span>' + t.i + '</span>' + esc(t.n) + '<em>' + n + '/' + t.c.length + '</em></h4><ul>' + t.c.map(function (c) { var u = unlocked(c); return '<li><button type="button" data-ch="' + c.id + '" class="' + (P.solved[c.id] ? 'ok ' : '') + (u ? '' : 'lock ') + (cur === c ? 'on' : '') + '"' + (u ? '' : ' title="Solve the one before first"') + '>' + (P.solved[c.id] ? '✓' : u ? '○' : '🔒') + ' ' + esc(c.t) + '<small>' + c.xp + '</small></button></li>'; }).join('') + '</ul></section>'; }).join('') + '</aside>';
      }
      function main(c) {
        var shown = P.hints[c.id] || 0, kind = { flag: 'Find the flag', answer: 'Answer', py: 'Python · tests', shell: 'Terminal task' }[c.k];
        var h = '<article class="dj-main"><p class="dj-k">' + c.track.i + ' ' + esc(c.track.n) + ' · ' + (c.idx + 1) + ' of ' + c.track.c.length + ' · ' + kind + '</p><h2>' + esc(c.t) + (P.solved[c.id] ? ' <span class="dj-ok">✓ solved</span>' : '') + '</h2>' +
          '<section class="dj-learn"><b>Learn</b><p>' + fmt(c.learn) + '</p></section><section class="dj-obj"><b>Objective</b><p>' + fmt(c.obj) + '</p></section>' +
          (c.code ? '<pre class="dj-code">' + esc(c.code) + '</pre>' : '');
        if (c.k === 'py') h += '<div class="dj-ed"><textarea spellcheck="false" data-src aria-label="Your code">' + esc(P.code[c.id] || c.start) + '</textarea></div><div class="dj-row"><button type="button" class="dj-btn pri" data-run>▶ Run tests</button><button type="button" class="dj-btn" data-reset>Reset code</button><span class="dj-dim" data-st></span></div><pre class="dj-out" data-out hidden></pre><details class="dj-tests"><summary>See the tests</summary><pre>' + esc(c.test) + '</pre></details>';
        else if (c.k === 'shell') h += '<div class="dj-row"><button type="button" class="dj-btn" data-term>Open terminal</button><button type="button" class="dj-btn pri" data-check>Check</button><span class="dj-dim" data-st></span></div>';
        else h += '<form class="dj-row" data-ans><input data-v placeholder="' + (c.k === 'flag' ? 'flag{…}' : 'Your answer') + '" spellcheck="false" autocomplete="off" aria-label="Answer"><button class="dj-btn pri">Submit</button>' + (c.track.term ? '<button type="button" class="dj-btn" data-term>Open terminal</button>' : '') + '<span class="dj-dim" data-st></span></form>';
        h += '<section class="dj-hints"><b>Hints</b>' + c.hints.slice(0, shown).map(function (x, i) { return '<p><i>' + (i + 1) + '</i>' + fmt(x) + '</p>'; }).join('') + (shown < c.hints.length ? '<button type="button" class="dj-btn sm" data-hint>Show hint ' + (shown + 1) + ' of ' + c.hints.length + ' <small>−2 XP</small></button>' : '') + '</section>' +
          '<section class="dj-sol"><b>Solution</b>' + (P.sol[c.id] ? '<pre>' + esc(c.sol) + '</pre>' : '<button type="button" class="dj-btn sm" data-sol>Reveal solution <small>halves the XP</small></button><span class="dj-dim"> Try the hints first: you learn more by getting there.</span>') + '</section>' +
          '<div class="dj-row end">' + (P.solved[c.id] ? '<button type="button" class="dj-btn pri" data-next>Next challenge →</button>' : '') + '</div></article>';
        return h;
      }
      function draw() {
        cur = cur || nextOpen();
        body.innerHTML = '<div class="dj">' + side() + main(cur) + '</div>';
        var q = function (s) { return body.querySelector(s); };
        body.querySelectorAll('[data-ch]').forEach(function (b) { b.addEventListener('click', function () { var c = ALL.filter(function (x) { return x.id === b.dataset.ch; })[0]; if (!unlocked(c)) return; cur = c; draw(); }); });
        function solved(msg) { if (!P.solved[cur.id]) { P.solved[cur.id] = Date.now(); save(); if (ctx.note) ctx.note('⚑ ' + cur.t + ' solved', 'ok'); } draw(); var s = q('[data-st]'); if (s) { s.textContent = msg || 'Correct!'; s.className = 'dj-good'; } }
        var f = q('[data-ans]'); if (f) f.addEventListener('submit', function (e) {
          e.preventDefault(); var v = norm(q('[data-v]').value), wants = [].concat(cur.a).map(function (a) { return String(a).indexOf('__') === 0 ? answers[a] : a; });
          Promise.all([sha(v)].concat(wants.map(function (w) { return sha(norm(w)); }))).then(function (h) { if (h.slice(1).indexOf(h[0]) > -1) solved('Correct! +' + cur.xp + ' XP'); else { var s = q('[data-st]'); s.textContent = 'Not quite. ' + (cur.hints.length > (P.hints[cur.id] || 0) ? 'A hint might help.' : ''); s.className = 'dj-bad'; } });
        });
        var r = q('[data-run]'); if (r) {
          var ta = q('[data-src]'); ta.addEventListener('input', function () { P.code[cur.id] = ta.value; save(); });
          ta.addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') r.click(); });
          r.addEventListener('click', function () {
            var st = q('[data-st]'), out = q('[data-out]'); r.disabled = true; st.className = 'dj-dim'; st.textContent = worker ? 'Running tests…' : 'Loading Python (first run downloads about 10 MB)…';
            runPy(ta.value, cur.test, cur.pkg).then(function (res) { r.disabled = false; out.hidden = false; out.textContent = (res.out || '') + (res.err ? '\n' + res.err : ''); out.className = 'dj-out ' + (res.ok ? 'good' : 'bad'); if (res.ok) solved('All tests pass! +' + cur.xp + ' XP'); else { st.textContent = 'Tests failed. Read the message, change one thing, run again.'; st.className = 'dj-bad'; } })
              .catch(function (e) { r.disabled = false; st.textContent = e.message; st.className = 'dj-bad'; });
          });
          q('[data-reset]').addEventListener('click', function () { if (confirm('Reset to the starting code?')) { delete P.code[cur.id]; save(); draw(); } });
        }
        var ck = q('[data-check]'); if (ck) ck.addEventListener('click', function () { if (cur.check(ctx.vfs())) solved('Checked: it works! +' + cur.xp + ' XP'); else { var s = q('[data-st]'); s.textContent = 'Not yet. Is the file in the right place with both lines?'; s.className = 'dj-bad'; } });
        body.querySelectorAll('[data-term]').forEach(function (b) { b.addEventListener('click', function () { ctx.openTerminal(); }); });
        var hb = q('[data-hint]'); if (hb) hb.addEventListener('click', function () { P.hints[cur.id] = (P.hints[cur.id] || 0) + 1; save(); draw(); });
        var sb = q('[data-sol]'); if (sb) sb.addEventListener('click', function () { if (!confirm('Reveal the solution? You\'ll earn half the XP for this one.')) return; P.sol[cur.id] = true; if (cur.k === 'py' && !P.code[cur.id]) P.code[cur.id] = cur.start; save(); draw(); });
        var nx = q('[data-next]'); if (nx) nx.addEventListener('click', function () { cur = nextOpen(); draw(); });
      }
      draw();
      return { stop: function () {} };
    }
    };
    return api;
  };
  window.KLDojoUtil = { prng: prng, b64: b64, rot13: rot13, sha: sha };

  /* ============================================================ Avionics Cyber Dojo */
  var D = HOME + '/dojo/';
  /* ------------------------------------------------------------ seeded files */
  function files() {
    var F = {}, r = prng(1337);
    F['README.txt'] = 'KLINUX DOJO\n===========\nOpen the Dojo app for the challenges. Each folder here belongs to a track.\nStart with:   cd ~/dojo/01-linux && ls\nUseful:  ls -a  cat  grep  find  head  tail  wc -l  sort  uniq -c  cut -d" " -f1\n';
    F['01-linux/README'] = 'Welcome, operator.\nThe first flag is the easy one: flag{you_can_read}\nNext: some files hide. Names that start with a dot are hidden from plain `ls`.\n';
    F['01-linux/hidden/.backstage'] = 'Nice. `ls -a` shows dotfiles.\nflag{dotfiles_are_just_files}\n';
    var hay = []; for (var i = 0; i < 400; i++) hay.push('2026-12-17T0' + (i % 10) + ':' + String(i % 60).padStart(2, '0') + ' sensor=' + Math.floor(r() * 999) + ' status=' + (['OK', 'OK', 'OK', 'WARN'][Math.floor(r() * 4)]));
    hay.splice(287, 0, '2026-12-17T07:47 sensor=777 status=OK note=FLAG flag{grep_finds_needles}'); F['01-linux/haystack.log'] = hay.join('\n') + '\n';
    F['01-linux/maze/a/b/c/d/e/key-7700.txt'] = 'You found it with find.\nflag{find_walks_the_tree}\n';
    ['01-linux/maze/a/x.txt', '01-linux/maze/a/b/y.txt', '01-linux/maze/a/b/c/z.txt', '01-linux/maze/q/r/s.txt'].forEach(function (p) { F[p] = 'not here\n'; });
    var app = [], err = 0; for (i = 0; i < 300; i++) { var lv = ['INFO', 'INFO', 'INFO', 'DEBUG', 'WARN', 'ERROR'][Math.floor(r() * 6)]; if (lv === 'ERROR') err++; app.push('[' + lv + '] job ' + (1000 + i) + ' ' + (lv === 'ERROR' ? 'failed: timeout' : 'ok')); }
    F['02-pipes/app.log'] = app.join('\n') + '\n'; F.__err = err;
    var ips = ['10.0.0.5', '10.0.0.9', '172.16.4.20', '192.168.1.77', '203.0.113.42', '198.51.100.7'], acc = [], cnt = {};
    for (i = 0; i < 500; i++) { var ip = ips[Math.floor(Math.pow(r(), 1.8) * ips.length)]; cnt[ip] = (cnt[ip] || 0) + 1; acc.push(ip + ' - - [17/Dec/2026] "GET /' + ['', 'login', 'api/status', 'img/logo.png'][Math.floor(r() * 4)] + ' HTTP/1.1" 200'); }
    F['02-pipes/access.log'] = acc.join('\n') + '\n'; F.__top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    F['02-pipes/chain.txt'] = b64(rot13('flag{pipes_compose_tools}')) + '\n';
    F['02-pipes/README'] = 'Tools do one thing; pipes join them.\n  grep ERROR app.log | wc -l\n  cut -d" " -f1 access.log | sort | uniq -c | sort -n | tail -n 3\n  cat chain.txt | base64 -d | rot13\n';
    F['03-python/README'] = 'Python challenges run in the Dojo app: write the function, press Run tests.\n';
    F['04-c/README'] = 'Read the C, predict what it does. The Dojo app has the code and the questions.\n';
    F['05-git/README'] = 'This folder is a repository. Try:\n  git log\n  git log -p\n  git branch -a\n  git show <hash>\n  git show <branch>:<file>\n';
    F['07-net/request.txt'] = 'GET /api/v1/gear/status HTTP/1.1\nHost: hub.lab\nUser-Agent: curl/8.6\nAccept: application/json\nCookie: session=7f3a9c1e; theme=dark\nX-Request-ID: 4d1f\n\n';
    F['07-net/README'] = 'Networking: use `ipcalc`, read request.txt, and the blackbox lab (`lab up`, `scan`, `banner`).\n';
    F['08-perms/perms.txt'] = '-rw-r--r--  1 root root    4.1K  backup.conf\n-rwxr-xr-x  1 root root    120K  ping\n-rwsr-xr-x  1 root root     54K  gearctl\n-rw-------  1 op   op      1.2K  notes.md\ndrwxrwxrwt  9 root root    4.0K  tmp\n';
    var auth = [], fails = {}, atk = ['203.0.113.42', '198.51.100.23', '192.0.2.200'];
    for (i = 0; i < 260; i++) { var ok = r() < .3, src = ok ? '10.0.0.' + (2 + Math.floor(r() * 8)) : atk[Math.floor(Math.pow(r(), 2.2) * 3)]; if (!ok) fails[src] = (fails[src] || 0) + 1; auth.push('Dec 17 0' + (i % 10) + ':' + String(i % 60).padStart(2, '0') + ':12 hub sshd[' + (900 + i) + ']: ' + (ok ? 'Accepted publickey for operator from ' : 'Failed password for ' + ['root', 'admin', 'pi', 'operator'][Math.floor(r() * 4)] + ' from ') + src + ' port ' + (40000 + Math.floor(r() * 9999)) + ' ssh2'); }
    F['10-defense/auth.log'] = auth.join('\n') + '\n'; F.__brute = Object.keys(fails).sort(function (a, b) { return fails[b] - fails[a]; })[0];
    F['10-defense/firmware/u1.bin'] = 'MAJIN-U1-7.0\n'; F['10-defense/firmware/u2.bin'] = 'MAJIN-U2-7.0\n'; F['10-defense/firmware/u3.bin'] = 'MAJIN-U3-7.0-patched-by-?\n';
    /* ARINC 429 bus capture: 32-bit words, label bit-reversed into bits 1-8, SDI 9-10, data 11-29, SSM 30-31, odd parity in bit 32 */
    function enc(label, sdi, data, ssm) { var lab = 0; for (var b = 0; b < 8; b++) if (label >> b & 1) lab |= 1 << (7 - b); var w = (lab | (sdi << 8) | ((data & 0x7FFFF) << 10) | (ssm << 29)) >>> 0, n = 0; for (var i = 0; i < 31; i++) if (w >>> i & 1) n++; if (n % 2 === 0) w = (w | 0x80000000) >>> 0; return w; }
    var cap = ['# ARINC 429 capture · high speed (100 kbps) · channel A', '# time_s  word'], bad = 0, labs = [0o012, 0o203, 0o206, 0o310];
    for (i = 0; i < 64; i++) {
      var L = labs[i % 4], w = enc(L, 0, Math.floor(r() * 0x7FFFF), 3);
      if (i === 41) w = enc(0o271, 0, 0x1F2A3, 3);                 // the stranger on the bus
      if (i % 13 === 7) { w = (w ^ 0x80000000) >>> 0; bad++; }   // parity broken in transit
      cap.push((i * 0.0125).toFixed(4) + '  0x' + ('00000000' + w.toString(16).toUpperCase()).slice(-8));
    }
    F['11-avcyber/bus-a.cap'] = cap.join('\n') + '\n'; F.__bad429 = bad; F.__spoof = '271';
    F['11-avcyber/README'] = 'Avionics cyber. The bus has no authentication: every receiver trusts every word.\n  cat bus-a.cap | a429                 decode every word\n  cat bus-a.cap | a429 | grep BAD      words that fail parity\nExpected labels on this bus: 012 (ground speed), 203 (pressure altitude), 206 (computed airspeed), 310 (latitude).\n';
    F['10-defense/README'] = 'Blue team. Read logs like a story: who, from where, how often.\n  grep "Failed password" auth.log | ...\n  cat file | sha256   compare with SHA256SUMS\n';
    return F;
  }
  function sumsFile(F) {   /* the published checksums: u3 no longer matches */
    return Promise.all(['u1.bin', 'u2.bin', 'u3.bin'].map(function (n) { return sha(n === 'u3.bin' ? 'MAJIN-U3-7.0' : F['10-defense/firmware/' + n].replace(/\n$/, '')).then(function (h) { return h + '  ' + n; }); })).then(function (l) { return l.join('\n') + '\n'; });
  }

  /* ------------------------------------------------------------ git (read-only, canned history) */
  var GIT = {
    branches: { main: ['a41c9e2', '9f03b71', '5d2e8aa', '1c77f40'], 'feature/camera': ['e8b1d03', '9f03b71', '5d2e8aa', '1c77f40'] },
    commits: {
      'a41c9e2': { a: 'ops-bot', d: 'Wed Dec 16 21:04', m: 'Remove hardcoded token (oops)', p: '--- a/config.h\n+++ b/config.h\n@@ -3,3 +3,3 @@\n-#define CLOUD_TOKEN "flag{history_never_forgets}"\n+#define CLOUD_TOKEN getenv("CLOUD_TOKEN")\n' },
      '9f03b71': { a: 'r.lukenbill', d: 'Wed Dec 16 18:22', m: 'Speed servos to 5 ms per degree; fix lamp pins (red/blue crossed)', p: '--- a/hub.ino\n+++ b/hub.ino\n@@ -48 +48 @@\n-const int STEP_MS = 10;\n+const int STEP_MS = 5;\n' },
      '5d2e8aa': { a: 'night-shift', d: 'Tue Dec 15 02:13', m: 'Quick fix: skip sensor debounce to save time (breaks gear UNSAFE logic)', p: '--- a/hub.ino\n+++ b/hub.ino\n@@ -92 +92 @@\n-  if (d.st != d.raw && now - d.t >= 25) {\n+  if (true) {\n' },
      '1c77f40': { a: 'operator', d: 'Mon Dec 14 10:00', m: 'Initial commit', p: '+++ b/README.md\n+# gear hub\n' },
      'e8b1d03': { a: 'operator', d: 'Wed Dec 16 12:40', m: 'Camera branch notes', p: '+++ b/CAMERA.md\n+MJPEG on channel 6. Branch flag: flag{branches_hold_secrets}\n' }
    },
    files: { 'feature/camera:CAMERA.md': 'MJPEG on channel 6. Branch flag: flag{branches_hold_secrets}\n', 'main:README.md': '# gear hub\n' }
  };

  var T = [
    { id: 'linux', term: true, n: 'Linux fundamentals', i: '🐧', d: 'Move around a filesystem and find things.', c: [
      { id: 'l1', t: 'First steps', xp: 10, k: 'flag', learn: 'The shell is a conversation: `pwd` (where am I), `ls` (what is here), `cd` (go there), `cat` (show a file). Paths starting with `~` mean your home folder.', obj: 'Open a terminal, go to ~/dojo/01-linux and read README.', hints: ['cd ~/dojo/01-linux', 'ls shows README; cat README prints it.'], sol: 'cd ~/dojo/01-linux\ncat README', a: 'flag{you_can_read}' },
      { id: 'l2', t: 'Hidden in plain sight', xp: 15, k: 'flag', learn: 'Files whose names start with a dot are "hidden": `ls` skips them, `ls -a` shows everything. Config files (.bashrc, .gitignore) live this way.', obj: 'Find the hidden file in ~/dojo/01-linux/hidden.', hints: ['ls on its own shows nothing there.', 'ls -a hidden'], sol: 'ls -a ~/dojo/01-linux/hidden\ncat ~/dojo/01-linux/hidden/.backstage', a: 'flag{dotfiles_are_just_files}' },
      { id: 'l3', t: 'Needle in a haystack', xp: 20, k: 'flag', learn: '`grep PATTERN file` prints only matching lines. Add `-i` to ignore case, `-n` for line numbers, `-c` to count.', obj: 'haystack.log has 401 lines. One contains a flag.', hints: ['Search for the word flag.', 'grep -i flag haystack.log'], sol: 'grep -n flag ~/dojo/01-linux/haystack.log', a: 'flag{grep_finds_needles}' },
      { id: 'l4', t: 'The maze', xp: 25, k: 'flag', learn: '`find DIR -name "pattern"` walks every folder under DIR. Wildcards: `*` matches anything. Quote the pattern so the shell doesn\'t expand it first.', obj: 'Somewhere under ~/dojo/01-linux/maze is a file whose name starts with key.', hints: ['find ~/dojo/01-linux/maze -name "key*"', 'Then cat the path it prints.'], sol: 'find ~/dojo/01-linux/maze -name "key*"\ncat ~/dojo/01-linux/maze/a/b/c/d/e/key-7700.txt', a: 'flag{find_walks_the_tree}' } ] },
    { id: 'pipes', term: true, n: 'Pipes & Bash', i: '⛓', d: 'Chain small tools into answers.', c: [
      { id: 'p1', t: 'Count the failures', xp: 15, k: 'answer', learn: 'A pipe `|` feeds one command\'s output into the next. `wc -l` counts lines, so `grep X file | wc -l` counts matches.', obj: 'How many ERROR lines are in ~/dojo/02-pipes/app.log? Answer with the number.', hints: ['grep ERROR app.log', '…then pipe it into wc -l'], sol: 'grep ERROR ~/dojo/02-pipes/app.log | wc -l', a: '__err' },
      { id: 'p2', t: 'Top talker', xp: 25, k: 'answer', learn: 'The classic frequency pipeline: take a column (`cut -d" " -f1`), group it (`sort`), count runs (`uniq -c`), then sort numerically (`sort -n`). The last line is the biggest.', obj: 'Which IP address made the most requests in access.log?', hints: ['cut -d" " -f1 access.log gives one IP per line.', '… | sort | uniq -c | sort -n | tail -n 1'], sol: 'cut -d" " -f1 ~/dojo/02-pipes/access.log | sort | uniq -c | sort -n | tail -n 1', a: '__top' },
      { id: 'p3', t: 'Unwrap the chain', xp: 25, k: 'flag', learn: 'Encoding is not encryption: Base64 and ROT13 only change how text looks. Undo them in the reverse order they were applied.', obj: 'chain.txt is ROT13, then Base64. Recover the flag.', hints: ['The outer layer is Base64.', 'cat chain.txt | base64 -d | rot13'], sol: 'cat ~/dojo/02-pipes/chain.txt | base64 -d | rot13', a: 'flag{pipes_compose_tools}' },
      { id: 'p4', t: 'Your first script', xp: 30, k: 'shell', learn: 'A script is just commands in a file. `source file` runs them in the current shell. In ksh you set a variable with `export NAME=value` and read it with `$NAME` (in bash you can also write just `NAME=value`).', obj: 'Create ~/dojo/02-pipes/hello.sh that sets NAME to dojo and prints "hello dojo" using the variable. Run it with source, then press Check.', hints: ['Open Text Editor, or: echo \'export NAME=dojo\' > hello.sh', 'The second line: echo hello $NAME'], sol: 'cd ~/dojo/02-pipes\necho \'export NAME=dojo\' > hello.sh\necho \'echo hello $NAME\' >> hello.sh\nsource hello.sh', check: function (V) { var f = V.files[D + '02-pipes/hello.sh'] || ''; return /(^|\s)(export\s+)?NAME\s*=\s*dojo/.test(f) && /echo\s+.*hello\s+\$\{?NAME\}?/.test(f); } } ] },
    { id: 'python', n: 'Python', i: '🐍', d: 'Write real functions; tests tell you when they work.', c: [
      { id: 'y1', t: 'FizzBuzz, properly', xp: 20, k: 'py', learn: 'Functions take inputs and return values. `range(1, n + 1)` counts 1..n. `%` is the remainder: `n % 3 == 0` means divisible by 3. Check the most specific case (15) first.', obj: 'fizzbuzz(n) returns a list of strings for 1..n: "Fizz" for multiples of 3, "Buzz" for 5, "FizzBuzz" for both, else the number as text.', start: 'def fizzbuzz(n):\n    out = []\n    # your code\n    return out\n', test: 'assert fizzbuzz(5) == ["1","2","Fizz","4","Buzz"], fizzbuzz(5)\nassert fizzbuzz(15)[-1] == "FizzBuzz"\nassert len(fizzbuzz(100)) == 100\nassert fizzbuzz(0) == []', hints: ['Loop: for i in range(1, n + 1):', 'if i % 15 == 0: out.append("FizzBuzz") elif ...', 'Remember str(i) for plain numbers.'], sol: 'def fizzbuzz(n):\n    out = []\n    for i in range(1, n + 1):\n        if i % 15 == 0: out.append("FizzBuzz")\n        elif i % 3 == 0: out.append("Fizz")\n        elif i % 5 == 0: out.append("Buzz")\n        else: out.append(str(i))\n    return out\n' },
      { id: 'y2', t: 'Word counter', xp: 25, k: 'py', learn: 'Dictionaries map keys to values: `counts[w] = counts.get(w, 0) + 1`. `str.lower()` and `str.split()` clean and split text. `sorted(..., key=..., reverse=True)` orders things.', obj: 'top_words(text, k) returns the k most common words (lower-case, ignore punctuation .,!?) as (word, count) tuples, most common first; ties alphabetical.', start: 'def top_words(text, k):\n    pass\n', test: 'assert top_words("Gear down. Gear up! gear", 1) == [("gear", 3)]\nassert top_words("b a b a c", 2) == [("a", 2), ("b", 2)]\nassert top_words("", 3) == []', hints: ['for ch in ".,!?": text = text.replace(ch, " ")', 'counts = {} then loop over text.lower().split()', 'sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:k]'], sol: 'def top_words(text, k):\n    for ch in ".,!?":\n        text = text.replace(ch, " ")\n    counts = {}\n    for w in text.lower().split():\n        counts[w] = counts.get(w, 0) + 1\n    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:k]\n' },
      { id: 'y3', t: 'Decode a METAR wind', xp: 30, k: 'py', learn: 'Real data is messy: use the `re` module. `re.search(r"(\\d{3})(\\d{2,3})(G(\\d{2,3}))?KT", s)` captures direction, speed and an optional gust. `m.group(1)` gets the first capture.', obj: 'wind(metar) returns a dict {"dir": int, "kt": int, "gust": int or None}, or None if there is no wind group. Variable wind "VRB05KT" gives dir None.', start: 'import re\n\ndef wind(metar):\n    pass\n', test: 'assert wind("CYYC 171800Z 32015G25KT 15SM FEW040") == {"dir": 320, "kt": 15, "gust": 25}\nassert wind("CYYC 171800Z 18008KT 15SM") == {"dir": 180, "kt": 8, "gust": None}\nassert wind("CYYC 171800Z VRB03KT") == {"dir": None, "kt": 3, "gust": None}\nassert wind("CYYC 171800Z 10SM") is None', hints: ['Pattern: r"(\\d{3}|VRB)(\\d{2,3})(?:G(\\d{2,3}))?KT"', 'Convert with int(...) unless the group is "VRB" or None.'], sol: 'import re\n\ndef wind(metar):\n    m = re.search(r"\\b(\\d{3}|VRB)(\\d{2,3})(?:G(\\d{2,3}))?KT\\b", metar)\n    if not m:\n        return None\n    d, s, g = m.groups()\n    return {"dir": None if d == "VRB" else int(d), "kt": int(s), "gust": int(g) if g else None}\n' },
      { id: 'y4', t: "Ohm's law solver", xp: 30, k: 'py', learn: 'Keyword arguments with defaults let callers pass what they know: `def ohm(v=None, i=None, r=None)`. Raise `ValueError` when the input can\'t work, instead of returning nonsense.', obj: 'ohm(v=None, i=None, r=None) takes exactly two values and returns the missing one as a float. Anything else raises ValueError.', start: 'def ohm(v=None, i=None, r=None):\n    pass\n', test: 'assert abs(ohm(v=12, r=470) - 12/470) < 1e-9\nassert ohm(i=0.5, r=10) == 5.0\nassert ohm(v=9, i=3) == 3.0\nfor bad in [dict(v=1), dict(), dict(v=1, i=1, r=1)]:\n    try:\n        ohm(**bad); raise AssertionError("expected ValueError for %r" % bad)\n    except ValueError:\n        pass', hints: ['Count how many are not None: sum(x is not None for x in (v, i, r))', 'If v is None: return float(i * r)'], sol: 'def ohm(v=None, i=None, r=None):\n    if sum(x is not None for x in (v, i, r)) != 2:\n        raise ValueError("give exactly two of v, i, r")\n    if v is None: return float(i * r)\n    if i is None: return float(v / r)\n    return float(v / i)\n' } ] },
    { id: 'c', n: 'C & C++ reading', i: '⚙', d: 'Predict what low-level code really does.', c: [
      { id: 'c1', t: 'Off by one', xp: 20, k: 'answer', learn: 'An array of N elements has indexes 0..N-1. A loop with `<=` runs one time too many and writes past the end: undefined behaviour, often a crash or silent corruption.', code: 'int lamps[6];\nfor (int i = 0; i <= 6; i++) {\n    lamps[i] = 0;\n}', obj: 'Which index does this loop write that it must not? Answer with the number.', hints: ['Valid indexes for lamps[6] are 0..5.'], sol: 'Index 6. Fix: i < 6.', a: '6' },
      { id: 'c2', t: 'Integer division', xp: 20, k: 'answer', learn: 'In C, dividing two ints throws away the fraction: 7 / 2 is 3. Make one side a double (7.0 / 2) to keep it.', code: 'int travel_ms = 90 * 5;\nint half = travel_ms / 4;\nprintf("%d", half);', obj: 'What does this print?', hints: ['90 * 5 = 450.', '450 / 4 in integer maths.'], sol: '112 (450 / 4 = 112.5, truncated).', a: '112' },
      { id: 'c3', t: 'Buffer overflow', xp: 30, k: 'answer', learn: 'C strings end with a hidden 0 byte. `strcpy` copies until that byte with no size check, so a long input runs past the buffer. Use `strncpy`/`snprintf` and always reserve room for the terminator.', code: 'char callsign[8];\nstrcpy(callsign, "MAJINCB-01");', obj: 'How many bytes are written past the end of callsign?', hints: ['"MAJINCB-01" is 10 characters.', 'strcpy also copies the terminating \\0.'], sol: '3. Eleven bytes (10 + terminator) go into 8.', a: '3' },
      { id: 'c4', t: 'Pointer step', xp: 30, k: 'answer', learn: '`*p++` reads the value p points to, then moves p forward one element (postfix ++ binds to p, and happens after the read).', code: 'int pos[] = {0, 45, 90};\nint *p = pos;\nint a = *p++;\nint b = *p;\nprintf("%d %d", a, b);', obj: 'What does this print? (two numbers, one space)', hints: ['a gets the value before p moves.', 'After the line, p points at pos[1].'], sol: '0 45', a: '0 45' } ] },
    { id: 'git', term: true, n: 'Git forensics', i: '🌿', d: 'History never forgets. Read it.', c: [
      { id: 'g1', t: 'Who broke the gear logic?', xp: 20, k: 'answer', learn: '`git log` lists commits newest first: hash, author, date and message. A good message says what and why, which makes blame easy.', obj: 'In ~/dojo/05-git, one commit disabled sensor debouncing. Who is its author?', hints: ['git log', 'Look for "debounce".'], sol: 'git log, then read the author of 5d2e8aa.', a: 'night-shift' },
      { id: 'g2', t: 'Leaked secret', xp: 30, k: 'flag', learn: 'Removing a secret in a later commit doesn\'t remove it from history. `git log -p` shows every diff. Real fix: rotate the secret and rewrite history.', obj: 'Someone committed a token, then "removed" it. Find it.', hints: ['git log -p', 'Look for CLOUD_TOKEN on a line starting with -'], sol: 'git log -p  (commit a41c9e2 shows the old value)', a: 'flag{history_never_forgets}' },
      { id: 'g3', t: 'Branch archaeology', xp: 25, k: 'flag', learn: 'Branches are separate lines of history. `git branch -a` lists them; `git show branch:file` prints a file as it is on that branch without switching.', obj: 'A feature branch has a notes file. Read it.', hints: ['git branch -a', 'git show feature/camera:CAMERA.md'], sol: 'git show feature/camera:CAMERA.md', a: 'flag{branches_hold_secrets}' } ] },
    { id: 'debug', n: 'Debugging', i: '🐞', d: 'Code that almost works. Find why it doesn\'t.', c: [
      { id: 'd1', t: 'Average of nothing', xp: 20, k: 'py', learn: 'Edge cases break code: empty input, zero, negatives. Decide what should happen and test for it.', obj: 'average(xs) crashes on an empty list. It should return 0.0 for [] and the mean otherwise.', start: 'def average(xs):\n    return sum(xs) / len(xs)\n', test: 'assert average([2, 4]) == 3.0\nassert average([]) == 0.0\nassert average([5]) == 5.0', hints: ['len([]) is 0. Dividing by it raises ZeroDivisionError.', 'if not xs: return 0.0'], sol: 'def average(xs):\n    if not xs:\n        return 0.0\n    return sum(xs) / len(xs)\n' },
      { id: 'd2', t: 'The shared list', xp: 30, k: 'py', learn: 'Default arguments are created once, when the function is defined. A mutable default (a list) is shared between calls. Use None and create the list inside.', obj: 'log_event keeps "remembering" old events between calls. Fix it so each call without a log starts fresh.', start: 'def log_event(msg, log=[]):\n    log.append(msg)\n    return log\n', test: 'assert log_event("a") == ["a"]\nassert log_event("b") == ["b"], "state leaked between calls"\nmine = ["x"]\nassert log_event("y", mine) == ["x", "y"]', hints: ['Change the default to None.', 'if log is None: log = []'], sol: 'def log_event(msg, log=None):\n    if log is None:\n        log = []\n    log.append(msg)\n    return log\n' },
      { id: 'd3', t: 'Binary search that never ends', xp: 35, k: 'py', learn: 'Binary search halves the range each step. If the bounds never move past the middle, it loops forever. Trace a 2-element list by hand. (The runner stops anything over 10 seconds.)', obj: 'find(xs, target) should return the index in a sorted list, or -1. Fix the bounds.', start: 'def find(xs, target):\n    lo, hi = 0, len(xs) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if xs[mid] == target:\n            return mid\n        if xs[mid] < target:\n            lo = mid\n        else:\n            hi = mid\n    return -1\n', test: 'xs = [1, 3, 5, 7, 9, 11]\nfor i, v in enumerate(xs):\n    assert find(xs, v) == i\nassert find(xs, 4) == -1\nassert find([], 1) == -1\nassert find([2], 3) == -1', hints: ['When xs[mid] < target, mid is already ruled out.', 'lo = mid + 1 and hi = mid - 1'], sol: 'def find(xs, target):\n    lo, hi = 0, len(xs) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if xs[mid] == target:\n            return mid\n        if xs[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n' } ] },
    { id: 'net', term: true, n: 'Networking', i: '🛰', d: 'Addresses, requests, and a lab network.', c: [
      { id: 'n1', t: 'Subnet math', xp: 20, k: 'answer', learn: 'A /27 leaves 32 - 27 = 5 host bits: 2^5 = 32 addresses. Two are reserved (network and broadcast), so 30 usable. `ipcalc 10.13.37.0/27` checks you.', obj: 'How many usable host addresses are in a /27?', hints: ['2 to the power of the host bits, minus 2.'], sol: '30', a: '30' },
      { id: 'n2', t: 'Read the request', xp: 20, k: 'answer', learn: 'HTTP is plain text: a request line, headers, a blank line, then a body. Sessions usually ride in a Cookie header, or in Authorization for APIs.', obj: 'Look at ~/dojo/07-net/request.txt. What is the value of the session cookie?', hints: ['cat request.txt', 'Find the Cookie: line.'], sol: 'session=7f3a9c1e, so the answer is 7f3a9c1e', a: '7f3a9c1e' },
      { id: 'n3', t: 'Recon the lab', xp: 30, k: 'flag', learn: 'Recon first: discover hosts, then ports, then what each service says about itself (its banner). Here it\'s all simulated: `lab up`, `scan 10.13.37.0/24`, `banner <ip> <port>`.', obj: 'Bring the lab up, scan it, and read the telnet banner on the box that has one.', hints: ['lab up  then  scan 10.13.37.0/24', 'banner 10.13.37.21 23'], sol: 'lab up\nscan 10.13.37.0/24\nbanner 10.13.37.21 23', a: 'flag{banners_tell_stories}' } ] },
    { id: 'perms', term: true, n: 'Permissions', i: '🔐', d: 'rwx, octal, and the dangerous bits.', c: [
      { id: 'm1', t: 'Speak octal', xp: 15, k: 'answer', learn: 'Each of owner/group/others gets three bits: r=4, w=2, x=1. Add them per group: rwx = 7, r-x = 5, --- = 0.', obj: 'What is rwxr-x--- in octal?', hints: ['rwx = 4+2+1', 'r-x = 4+0+1'], sol: '750', a: '750' },
      { id: 'm2', t: 'Spot the setuid', xp: 25, k: 'answer', learn: 'An `s` in the owner execute slot (rwsr-xr-x) is setuid: the program runs as its owner (often root) whoever starts it. Rare, powerful, and a favourite target. `find / -perm -4000` lists them.', obj: 'Read ~/dojo/08-perms/perms.txt. Which file is setuid?', hints: ['Look for an s where x would be in the first triplet.'], sol: 'gearctl (-rwsr-xr-x)', a: 'gearctl' },
      { id: 'm3', t: 'umask', xp: 25, k: 'answer', learn: 'New files start at 666 (rw for all) and the umask removes bits. umask 027 removes write for group and everything for others.', obj: 'With umask 027, what octal permissions does a newly created regular file get?', hints: ['666 with the 027 bits cleared.', '6 & ~0 = 6, 6 & ~2 = 4, 6 & ~7 = 0'], sol: '640', a: '640' } ] },
    { id: 'secure', n: 'Secure coding', i: '🛡', d: 'Fix the classic vulnerabilities.', c: [
      { id: 's1', t: 'SQL injection', xp: 35, k: 'py', pkg: ['sqlite3'], learn: 'Never build SQL by gluing strings: a name like `x\' OR \'1\'=\'1` rewrites your query. Use parameters (`?`) and let the driver quote values.', obj: 'get_user(db, name) is injectable. Return the matching row (or None) using a parameterised query.', start: 'def get_user(db, name):\n    q = f"SELECT name, role FROM users WHERE name = \'{name}\'"\n    return db.execute(q).fetchone()\n', test: 'import sqlite3\ndb = sqlite3.connect(":memory:")\ndb.execute("CREATE TABLE users(name TEXT, role TEXT)")\ndb.executemany("INSERT INTO users VALUES(?,?)", [("ace","admin"),("op","user")])\nassert get_user(db, "op") == ("op","user")\nassert get_user(db, "nobody") is None\nassert get_user(db, "x\' OR \'1\'=\'1") is None, "injection still works"', hints: ['db.execute(sql, (name,))', 'SELECT name, role FROM users WHERE name = ?'], sol: 'def get_user(db, name):\n    return db.execute("SELECT name, role FROM users WHERE name = ?", (name,)).fetchone()\n' },
      { id: 's2', t: 'Path traversal', xp: 35, k: 'py', learn: 'User-supplied paths can climb out with `../`. Resolve the full path, then confirm it is still inside the folder you meant to serve.', obj: 'safe_join(base, user) returns the joined path if it stays inside base, else raises ValueError.', start: 'import os\n\ndef safe_join(base, user):\n    return os.path.join(base, user)\n', test: 'import os\nb = "/srv/files"\nassert safe_join(b, "a/b.txt") == "/srv/files/a/b.txt"\nfor bad in ["../etc/passwd", "a/../../x", "/etc/passwd"]:\n    try:\n        safe_join(b, bad); raise AssertionError("allowed " + bad)\n    except ValueError:\n        pass', hints: ['p = os.path.normpath(os.path.join(base, user))', 'if os.path.commonpath([base, p]) != base: raise ValueError'], sol: 'import os\n\ndef safe_join(base, user):\n    base = os.path.normpath(base)\n    p = os.path.normpath(os.path.join(base, user))\n    if os.path.commonpath([base, p]) != base:\n        raise ValueError("outside base")\n    return p\n' },
      { id: 's3', t: 'Store passwords properly', xp: 40, k: 'py', learn: 'Never store passwords, store slow salted hashes. PBKDF2 with a random salt and many iterations makes each guess expensive. Compare with `hmac.compare_digest` to avoid timing leaks.', obj: 'hash_pw(pw) returns (salt, digest) with a random 16-byte salt and PBKDF2-HMAC-SHA256 (100,000+ iterations). check_pw(pw, salt, digest) returns True only for the right password.', start: 'import hashlib, hmac, os\n\ndef hash_pw(pw):\n    return b"", hashlib.sha256(pw.encode()).digest()\n\ndef check_pw(pw, salt, digest):\n    return hash_pw(pw)[1] == digest\n', test: 's1, d1 = hash_pw("gear-down")\ns2, d2 = hash_pw("gear-down")\nassert len(s1) == 16 and s1 != s2, "salt must be random, 16 bytes"\nassert d1 != d2\nassert check_pw("gear-down", s1, d1)\nassert not check_pw("gear-up", s1, d1)\nimport hashlib\nassert d1 != hashlib.sha256(b"gear-down").digest(), "plain sha256 is too fast"', hints: ['salt = os.urandom(16)', 'hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 200_000)', 'hmac.compare_digest(a, b)'], sol: 'import hashlib, hmac, os\n\nITER = 200_000\n\ndef hash_pw(pw):\n    salt = os.urandom(16)\n    return salt, hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITER)\n\ndef check_pw(pw, salt, digest):\n    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITER), digest)\n' } ] },
    { id: 'blue', term: true, n: 'Defensive security', i: '🔭', d: 'Read the logs. Catch the attacker.', c: [
      { id: 'b1', t: 'Brute force', xp: 25, k: 'answer', learn: 'Failed logins in bulk from one address is a brute-force attempt. Isolate the field you care about, then count it.', obj: 'In ~/dojo/10-defense/auth.log, which IP has the most failed password attempts?', hints: ['grep "Failed password" auth.log', 'Count the words: the IP is field 11.  … | cut -d" " -f11 | sort | uniq -c | sort -n | tail -n 1'], sol: 'grep "Failed password" auth.log | cut -d" " -f11 | sort | uniq -c | sort -n | tail -n 1', a: '__brute' },
      { id: 'b2', t: 'Tampered firmware', xp: 30, k: 'answer', learn: 'Checksums prove a file is the one that was published. Hash the file you have and compare it with the published list; any change, even one byte, changes the hash.', obj: 'Compare the files in ~/dojo/10-defense/firmware with SHA256SUMS. Which file was changed?', hints: ['cat SHA256SUMS', 'cat u1.bin | sha256   (repeat for u2.bin and u3.bin)'], sol: 'u3.bin', a: 'u3.bin' },
      { id: 'b3', t: 'Block it', xp: 20, k: 'answer', learn: 'Contain first, investigate second. On Ubuntu, `ufw deny from <ip>` drops everything from one address.', obj: 'Write the ufw command that blocks the brute-forcing IP you found.', hints: ['ufw deny from <that ip>'], sol: 'ufw deny from <the IP from Brute force>', a: '__ufw' } ] },
    { id: 'a429x', term: true, n: 'ARINC 429 forensics', i: '📡', d: 'Read a real-format bus capture like an analyst.', c: [
      { id: 'x1', t: 'Label from a word', xp: 25, k: 'py', learn: 'An ARINC 429 word is 32 bits. Bits 1–8 are the label, sent most-significant bit first, so when the word is stored as an integer (bit 1 = least significant) the label byte is bit-reversed. Read it back by reversing those 8 bits and writing the result in octal.', obj: 'label(word) returns the label as a 3-digit octal string, e.g. "203".', start: 'def label(word):\n    pass\n', test: 'assert label(0x600000C1) == "203", label(0x600000C1)\nassert label(0x00000030) == "014"\nassert label(0x0000000B) == "320"', hints: ['b = word & 0xFF', 'Reverse: r = int(format(b, "08b")[::-1], 2)', 'format(r, "03o")'], sol: 'def label(word):\n    b = word & 0xFF\n    r = int(format(b, "08b")[::-1], 2)\n    return format(r, "03o")\n' },
      { id: 'x2', t: 'Odd parity', xp: 25, k: 'py', learn: 'Bit 32 is a parity bit set so the whole word has an odd number of 1s. A receiver that counts an even number knows the word was corrupted and discards it. Note what parity does NOT do: it detects random bit flips, not a deliberate, well-formed fake.', obj: 'parity_ok(word) returns True when the 32-bit word has odd parity.', start: 'def parity_ok(word):\n    pass\n', test: 'assert parity_ok(0x80000000)\nassert not parity_ok(0x00000000)\nassert parity_ok(0x00000001)\nassert not parity_ok(0x80000001)', hints: ['bin(word).count("1")', '… % 2 == 1'], sol: 'def parity_ok(word):\n    return bin(word & 0xFFFFFFFF).count("1") % 2 == 1\n' },
      { id: 'x3', t: 'Corrupted in transit', xp: 25, k: 'answer', learn: 'Analysts start with an inventory: how much of the traffic is even valid? `a429` decodes each word (label, SDI, SSM, parity), and the usual pipes do the counting.', obj: 'How many words in ~/dojo/11-avcyber/bus-a.cap fail parity?', hints: ['cat bus-a.cap | a429', '… | grep BAD | wc -l'], sol: 'cat ~/dojo/11-avcyber/bus-a.cap | a429 | grep BAD | wc -l', a: '__bad429' },
      { id: 'x4', t: 'A stranger on the bus', xp: 35, k: 'answer', learn: 'ARINC 429 has no sender authentication: a receiver accepts any well-formed word with a label it knows. Comparing observed labels against the bus\'s expected label set (its ICD) is the simplest intrusion check there is.', obj: 'Only 012, 203, 206 and 310 should appear on this bus. Which other label is in the capture?', hints: ['cat bus-a.cap | a429 | cut -d" " -f3 | sort | uniq -c', 'Look for the label with a count of 1.'], sol: 'cat ~/dojo/11-avcyber/bus-a.cap | a429 | cut -d" " -f3 | sort | uniq -c  →  271', a: '__spoof' } ] },
    { id: 'net2', n: 'Onboard networks', i: '🔌', d: 'The buses an attacker would have to reach.', c: [
      { id: 'o1', t: 'Who wins arbitration?', xp: 20, k: 'answer', learn: 'On a CAN bus, nodes transmit their identifier bit by bit; a dominant 0 overrides a recessive 1, so the LOWEST identifier wins and keeps transmitting. That is also why flooding with ID 0x000 can starve everything else.', obj: 'Two nodes start at once with IDs 0x120 and 0x0F0. Which ID wins? (write it as 0x…)', hints: ['Lower ID = higher priority.'], sol: '0x0F0', a: ['0x0f0', '0f0', '0xf0', 'f0'] },
      { id: 'o2', t: 'Classic CAN payload', xp: 15, k: 'answer', learn: 'A classic CAN data frame carries 0 to 8 data bytes. CAN FD raises that to 64. Aircraft use CAN under ARINC 825.', obj: 'Maximum data bytes in one classic CAN frame?', hints: ['It fits in a single 64-bit value.'], sol: '8', a: '8' },
      { id: 'o3', t: 'MIL-STD-1553', xp: 20, k: 'answer', learn: 'MIL-STD-1553 is a command/response bus: one Bus Controller tells Remote Terminals when to talk, at 1 Mbps over dual-redundant twisted pair. Addresses are 5 bits with one reserved for broadcast.', obj: 'How many Remote Terminal addresses can one 1553 bus use?', hints: ['5 address bits = 32 values; one is broadcast.'], sol: '31', a: '31' },
      { id: 'o4', t: 'Switched avionics Ethernet', xp: 20, k: 'answer', learn: 'AFDX is deterministic, full-duplex switched Ethernet. Traffic travels on Virtual Links with guaranteed bandwidth, and every frame is sent twice, on networks A and B. It\'s standardised as ARINC 664 Part 7.', obj: 'AFDX is ARINC 664 Part what? (number)', hints: ['Single digit.'], sol: '7', a: '7' } ] },
    { id: 'do326', n: 'DO-326A & security domains', i: '🛡', d: 'How aircraft security is certified.', c: [
      { id: 'q1', t: 'The airworthiness security process', xp: 20, k: 'answer', learn: 'RTCA DO-326A, "Airworthiness Security Process Specification", is the process for showing an aircraft is protected from intentional unauthorized electronic interaction. DO-356A gives the methods; DO-355 covers continued airworthiness. In Europe the matching documents are ED-202A, ED-203A and ED-204.', obj: 'What is the European (EUROCAE) equivalent of DO-326A?', hints: ['ED-20…'], sol: 'ED-202A', a: ['ed-202a', 'ed202a', 'ed 202a'] },
      { id: 'q2', t: 'Four domains', xp: 25, k: 'answer', learn: 'ARINC 811 splits aircraft networks into domains: Aircraft Control (ACD), Airline Information Services (AISD), Passenger Information & Entertainment Services (PIESD) and Passenger-Owned Devices (POD). Trust flows downhill: data may leave the ACD, but nothing from a less-trusted domain should reach it unchecked.', obj: 'Which domain (three letters) holds flight-critical systems?', hints: ['Aircraft … Domain'], sol: 'ACD', a: 'acd' },
      { id: 'q3', t: 'The CIA triad, on an aircraft', xp: 15, k: 'answer', learn: 'Confidentiality, Integrity, Availability. For flight data, integrity usually comes first: a wrong altitude that looks right is worse than no altitude at all.', obj: 'A spoofed label 203 word that looks valid attacks which property of the triad?', hints: ['The value is believable but false.'], sol: 'Integrity', a: 'integrity' },
      { id: 'q4', t: 'Least privilege', xp: 20, k: 'answer', learn: 'Security+ basic: give each user, process and connection only the access it needs. On an aircraft, a maintenance laptop that only needs to read fault codes should not be able to load software.', obj: 'Name this principle (two words).', hints: ['Least …'], sol: 'Least privilege', a: ['least privilege', 'principle of least privilege'] } ] }

  ];

  window.KLDojo = window.KLDojoMake({
    key: 'ksan.lx.dojo', dir: D, title: 'Cyber Dojo', cmd: 'dojo', tracks: T, files: files,
    answers: function (F) { return { __err: String(F.__err), __top: F.__top, __brute: F.__brute, __ufw: 'ufw deny from ' + F.__brute, __bad429: String(F.__bad429), __spoof: F.__spoof }; },
    after: function (F) { return sumsFile(F).then(function (s) { return { '10-defense/firmware/SHA256SUMS': s }; }); },
    commands: function (Tm) {
      var C = Tm.C;
      Tm.def('git', 'dev', 'git log [-p] | git show <hash|branch:file> | git branch -a', 'Read the lab repository in ~/dojo/05-git (read-only).', function (a) {
        var s = a[0];
        if (!s || s === 'help') return 'git log [-p] · git show <hash> · git show <branch>:<file> · git branch -a';
        if (s === 'branch') return Object.keys(GIT.branches).map(function (b) { return (b === 'main' ? '* ' : '  ') + C.acc(b); }).join('\n');
        function one(h, patch) { var c = GIT.commits[h]; return C.warn('commit ' + h) + '\nAuthor: ' + c.a + '\nDate:   ' + c.d + ' 2026\n\n    ' + Tm.esc(c.m) + (patch ? '\n\n' + c.p.split('\n').map(function (l) { return l[0] === '+' && l[1] !== '+' ? C.ok(l) : l[0] === '-' && l[1] !== '-' ? C.err(l) : C.dim(l); }).join('\n') : ''); }
        if (s === 'log') return GIT.branches.main.map(function (h) { return one(h, a.indexOf('-p') > -1); }).join('\n\n');
        if (s === 'show') { var x = a[1] || ''; if (GIT.commits[x]) return one(x, true); if (GIT.files[x]) return C.dim('') + Tm.esc(GIT.files[x]); if (x.indexOf(':') > 0) return Tm.fail('fatal: path not in that branch'); return Tm.fail('fatal: bad revision \'' + Tm.esc(x) + '\''); }
        return Tm.fail('git: only log, show and branch work in the lab repo');
      });
      function rev8(b) { var r = 0; for (var i = 0; i < 8; i++) if (b >> i & 1) r |= 1 << (7 - i); return r; }
      Tm.def('a429', 'security', 'a429 <0xWORD…>  |  cat file | a429', 'Decode ARINC 429 words: label (octal), SDI, SSM, parity.', function (a, cx) {
        var src = a.length ? a.join(' ') : String(cx.stdin || ''), out = [];
        src.split('\n').forEach(function (ln) { if (/^\s*#/.test(ln)) return; var m = ln.match(/0x([0-9a-f]{8})/i); if (!m) return; var w = parseInt(m[1], 16) >>> 0, n = 0; for (var i = 0; i < 32; i++) if (w >>> i & 1) n++;
          out.push('0x' + m[1].toUpperCase() + ' label ' + ('00' + rev8(w & 0xFF).toString(8)).slice(-3) + ' sdi ' + ((w >>> 8) & 3) + ' ssm ' + ((w >>> 29) & 3).toString(2).padStart(2, '0') + ' parity ' + (n % 2 ? 'ok' : 'BAD')); });
        return out.length ? Tm.esc(out.join('\n')) : Tm.fail('a429: no 0xXXXXXXXX words found');
      });
      var rules = [];
      Tm.def('ufw', 'security', 'ufw status | ufw deny from <ip> | ufw allow <port> | ufw delete <n>', 'Simulated host firewall (nothing real changes).', function (a) {
        var s = a[0] || 'status';
        if (s === 'status') return C.acc('Status: active') + C.dim('  (simulated)') + '\n' + (rules.length ? rules.map(function (r, i) { return '[' + (i + 1) + '] ' + Tm.esc(r); }).join('\n') : C.dim('no rules yet'));
        if (s === 'deny' && a[1] === 'from' && /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(a[2] || '')) { rules.push('DENY IN from ' + a[2]); return C.ok('Rule added') + C.dim('  · every packet from ' + a[2] + ' is now dropped (simulated)'); }
        if (s === 'allow' && /^\d+(\/(tcp|udp))?$/.test(a[1] || '')) { rules.push('ALLOW IN ' + a[1]); return C.ok('Rule added'); }
        if (s === 'delete' && rules[(+a[1] || 0) - 1]) { rules.splice(+a[1] - 1, 1); return C.ok('Rule deleted'); }
        return Tm.fail('usage: ufw status · ufw deny from <ip> · ufw allow <port>[/tcp] · ufw delete <n>');
      });
    }
  });
})();
