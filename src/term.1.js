/* =====================================================================
   KSAN terminal — ksh 2.0
   A small shell for KSAN OS: virtual file system, pipes, redirects,
   variables, aliases, history, tab completion, scripts and an editor,
   plus a library of 100+ commands. Loaded by os.html after os.js.
   ===================================================================== */
(function () {
  'use strict';

  window.KSANTerminal = function (body, api, opts) {
    opts = opts || {};
    var $ = function (s, el) { return (el || body).querySelector(s); };
    var esc = api.esc, clean = api.clean, store = api.store;
    var D = api.D || {};

    /* ============================================================ UI */
    var TH = store('ksan.term') || { theme: 'ksan', size: 13.5 };
    body.innerHTML =
      '<div class="term" data-term data-tt="' + esc(TH.theme) + '" style="--tsize:' + (+TH.size || 13.5) + 'px">' +
      '<div class="term-out" data-out role="log" aria-live="polite" aria-label="Terminal output"></div>' +
      '<form class="term-in" data-in autocomplete="off"><label class="term-ps" for="term-cmd" data-ps></label>' +
      '<input name="c" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="400" aria-label="Terminal command" placeholder="type a command · F1 for the list"></form>' +
      '<div class="term-hint" data-hint aria-hidden="true"></div>' +
      '<button type="button" class="term-cmdbtn" data-drawer-btn aria-expanded="false" title="Command list (F1)"><span>⌘</span> commands</button>' +
      '<aside class="term-drawer" data-drawer hidden aria-label="Command list"><input class="term-dq" data-dq placeholder="filter commands…" aria-label="Filter commands" maxlength="30"><div class="term-dl" data-dl></div><p class="term-dfoot">click to insert · double-click to run · Esc to close</p></aside></div>';
    var term = $('[data-term]'), out = $('[data-out]'), form = $('[data-in]'), input = form.c, psEl = $('[data-ps]'), hintEl = $('[data-hint]');
    input.id = 'term-cmd-' + Math.random().toString(36).slice(2, 7); psEl.setAttribute('for', input.id);
    if (opts.primary !== false && !document.getElementById('term-cmd')) { input.id = 'term-cmd'; psEl.setAttribute('for', 'term-cmd'); }

    function line(html, cls) {
      var d = document.createElement('div');
      if (cls) d.className = cls;
      d.innerHTML = html;
      out.appendChild(d);
      while (out.children.length > 1500) out.firstChild.remove();
      out.scrollTop = out.scrollHeight;
      return d;
    }
    function scroll() { out.scrollTop = out.scrollHeight; }

    /* ============================================================ helpers */
    var C = {   /* colour helpers: return escaped, wrapped html */
      ok: function (s) { return '<span class="c-ok">' + esc(s) + '</span>'; },
      err: function (s) { return '<span class="c-err">' + esc(s) + '</span>'; },
      warn: function (s) { return '<span class="c-warn">' + esc(s) + '</span>'; },
      acc: function (s) { return '<span class="c-acc">' + esc(s) + '</span>'; },
      dim: function (s) { return '<span class="c-dim">' + esc(s) + '</span>'; },
      b: function (s) { return '<b>' + esc(s) + '</b>'; },
      blue: function (s) { return '<span class="c-blue">' + esc(s) + '</span>'; },
      link: function (s, cmd) { return '<button type="button" class="t-run" data-run="' + esc(cmd) + '">' + esc(s) + '</button>'; },
    };
    function pad(s, n) { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }
    function lpad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }
    function strip(h) { var t = document.createElement('div'); t.innerHTML = String(h).replace(/<br\s*\/?>/g, '\n'); return t.textContent; }
    function table(rows, head) {   /* rows of plain strings → aligned, escaped text */
      var all = head ? [head].concat(rows) : rows, w = [];
      all.forEach(function (r) { r.forEach(function (c, i) { w[i] = Math.max(w[i] || 0, String(c).length); }); });
      return all.map(function (r, ri) {
        var s = r.map(function (c, i) { return i === r.length - 1 ? String(c) : pad(c, w[i] + 2); }).join('');
        return ri === 0 && head ? C.dim(s) : esc(s);
      }).join('\n');
    }
    function fail(msg) { var e = new Error(msg); e.ksh = true; throw e; }
    function need(a, n, usage) { if (a.length < n) fail('usage: ' + usage); }
    function num(v, name) { var x = parseFloat(v); if (!isFinite(x)) fail((name || 'value') + ' must be a number'); return x; }
    function flags(a) {   /* split -x flags from args */
      var f = {}, rest = [];
      a.forEach(function (x) { if (/^-[a-zA-Z]+$/.test(x)) x.slice(1).split('').forEach(function (k) { f[k] = true; }); else if (/^--[\w-]+$/.test(x)) f[x.slice(2)] = true; else rest.push(x); });
      return { f: f, a: rest };
    }
    function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'untitled'; }
    function fmtDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

    /* ============================================================ environment */
    var HOME = '/home/operator';
    var env = Object.assign({ USER: 'operator', HOME: HOME, HOST: opts.host || 'tty1', SHELL: '/bin/ksh', TERM: 'ksan-256color', LANG: 'en_CA.UTF-8', EDITOR: 'nano' }, store('ksan.env') || {});
    var aliases = Object.assign({ ll: 'ls -l', la: 'ls -a', cls: 'clear', '..': 'cd ..', h: 'history', q: 'exit', gs: 'garage status', pri: 'priority' }, store('ksan.aliases') || {});
    var hist = store('ksan.history') || [], hi = hist.length;
    var cwd = HOME, lastStatus = 0;
    function saveEnv() { var e = {}; Object.keys(env).forEach(function (k) { if (['USER', 'HOME', 'HOST', 'SHELL', 'TERM', 'LANG', 'EDITOR', 'PWD', 'OLDPWD'].indexOf(k) < 0) e[k] = env[k]; }); store('ksan.env', e); }

    /* ============================================================ virtual file system
       Generated, read-only views of site data + a writable overlay saved in
       localStorage (ksan.vfs). ~/notes maps to the Quick Notes app. */
    var overlay = store('ksan.vfs') || { files: {}, dirs: [] };
    function saveOverlay() { store('ksan.vfs', overlay); if ((api.buildFS || api.syncVfs) && api.emit) api.emit('vfs'); }
    function F(content, opts) { return Object.assign({ type: 'file', content: content }, opts || {}); }
    function Dir(children, opts) { return Object.assign({ type: 'dir', children: children || {} }, opts || {}); }

    function buildFS() {
      if (api.buildFS) return api.buildFS();   /* KSAN OS 3: one shared file system */
      var P = D.projects || [], G = api.garage() || [], CFG = api.cfg() || {};
      var projects = {}, garage = {}, notesDir = {}, lib = {}, apps = {}, proc = {};
      P.forEach(function (p) {
        projects[p.id + '.md'] = F('# ' + p.name + '\n' + p.code + ' · ' + p.status + ' · ' + api.phasePct(p) + '% of phases complete\n\n' + p.summary + '\n\n## Phases\n' +
          p.phases.map(function (x) { return (x[1] === 'done' ? '[x] ' : x[1] === 'now' ? '[>] ' : '[ ] ') + x[0]; }).join('\n') + '\n\n## Notes\n' +
          (p.docs || []).map(function (d) { return '- ' + d[0] + ': ' + d[1].replace(/~([^~]+)~/g, 'NOT $1'); }).join('\n') + '\n\nPage: ' + p.page + '\n', { ro: true });
      });
      G.forEach(function (c) {
        var lines = [c.year + ' ' + c.make + ' ' + c.model + (c.trim ? ' (' + c.trim + ')' : ''), 'category: ' + (c.category || 'owned') + (c.status ? ' · status: ' + c.status : '')];
        if (c.status && c.status !== 'operational') lines.push('location: ' + (c.location || 'not set'));
        Object.keys(c.specs || {}).forEach(function (k) { lines.push(k.toLowerCase() + ': ' + c.specs[k]); });
        if (c.price) lines.push('target price: CA$' + c.price.toLocaleString('en-CA'));
        if (c.interior) lines.push('interior: ' + c.interior);
        (c.needs || []).forEach(function (n) { lines.push((n.done ? '[x] ' : '[ ] ') + n.item); });
        garage[c.id + '.txt'] = F(lines.join('\n') + '\n', { ro: true });
      });
      api.notes().forEach(function (n) { notesDir[slug(n.title) + '.txt'] = F(n.body, { note: n.id }); });
      (D.library || []).forEach(function (n) {
        var k = slug(n.cat); lib[k] = lib[k] || Dir({}, { ro: true });
        lib[k].children[slug(n.title) + '.txt'] = F(n.title + '\n\n' + n.body.replace(/~([^~]+)~/g, 'NOT $1') + '\n', { ro: true });
      });
      Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).forEach(function (k) {
        apps[k] = F('#!/bin/ksh\n# ' + api.APPS[k].title + '\nopen ' + k + '\n', { ro: true, exec: k });
      });
      proc.uptime = F(function () { return api.uptime() + '\n'; }, { ro: true });
      proc.windows = F(function () { return Object.keys(api.W).map(function (k) { return k + ' ws' + api.W[k].el.dataset.ws + (api.W[k].el.hidden ? ' minimized' : ''); }).join('\n') + '\n'; }, { ro: true });
      proc.meminfo = F(function () { return 'JSHeapUsed: ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : 'n/a') + '\nLocalData: ' + (localBytes() / 1024).toFixed(1) + ' KB\n'; }, { ro: true });
      var P0 = CFG.priority || {};
      var home = {
        'readme.txt': F('Welcome to ksh on KSAN OS.\n\nType `help` for every command, `tour` for a walkthrough,\nand `man <command>` for details on any one of them.\n', { ro: true }),
        'priority.txt': F((P0.title ? 'TOP PRIORITY: ' + P0.title + '\n' + (P0.detail || '') + '\n' : 'No priority set.\n') + ((CFG.next || []).length ? '\nAfter that:\n' + CFG.next.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n' : ''), { ro: true }),
        'todo.txt': F(function () { return api.tasks().map(function (t) { return (t.done ? '[x] ' : '[ ] ') + t.text; }).join('\n') + '\n'; }, { ro: true }),
        projects: Dir(projects, { ro: true }),
        garage: Dir(garage, { ro: true }),
        notes: Dir(notesDir, { notes: true }),
        library: Dir(lib, { ro: true }),
        scripts: Dir({ 'morning.sh': F('# a sample script: run it with `source ~/scripts/morning.sh`\necho "Good morning, $USER."\ndate\npriority\ntodo\nweather\n', { ro: true }) }, {}),
      };
      var root = Dir({
        home: Dir({ operator: Dir(home) }, { ro: true }),
        apps: Dir(apps, { ro: true }),
        etc: Dir({
          hostname: F('ksan\n', { ro: true }),
          motd: F('KSAN OS · ksh 2.0\n', { ro: true }),
          'os-release': F('NAME="KSAN OS"\nVERSION="2.0"\nID=ksan\nPRETTY_NAME="KSAN OS 2.0"\n', { ro: true }),
        }, { ro: true }),
        proc: Dir(proc, { ro: true }),
        var: Dir({ log: Dir({ 'ksan.log': F(function () { return api.notifs().slice().reverse().map(function (n) { return new Date(n.t).toISOString().slice(0, 19).replace('T', ' ') + '  ' + n.title + ': ' + n.body; }).join('\n') + '\n'; }, { ro: true }) }, { ro: true }) }, { ro: true }),
        tmp: Dir({}),
      }, { ro: true });
      /* overlay: user dirs + files */
      overlay.dirs.forEach(function (p) { mkdirp(root, p); });
      Object.keys(overlay.files).forEach(function (p) {
        var parts = p.split('/').filter(Boolean), name = parts.pop(), d = mkdirp(root, '/' + parts.join('/'));
        if (d && !d.children[name]) d.children[name] = F(overlay.files[p], { user: true, path: p });
        else if (d && d.children[name] && d.children[name].user) d.children[name].content = overlay.files[p];
      });
      return root;
    }
    function mkdirp(root, p) {
      var node = root;
      p.split('/').filter(Boolean).forEach(function (seg) {
        if (!node || node.type !== 'dir') { node = null; return; }
        if (!node.children[seg]) node.children[seg] = Dir({}, { user: true });
        node = node.children[seg];
      });
      return node && node.type === 'dir' ? node : null;
    }
    var FS = buildFS();
    function refreshFS() { FS = buildFS(); }
    api.on('notes', refreshFS); api.on('tasks', refreshFS);
    if (api.buildFS || api.syncVfs) api.on('vfs', function () { overlay = Object.assign({ files: {}, dirs: [] }, store('ksan.vfs') || {}); refreshFS(); });

    function norm(p) {
      p = String(p || '').replace(/^~(?=$|\/)/, HOME);
      var abs = p.charAt(0) === '/' ? p : cwd + '/' + p, out2 = [];
      abs.split('/').forEach(function (s) { if (!s || s === '.') return; if (s === '..') out2.pop(); else out2.push(s); });
      return '/' + out2.join('/');
    }
    function node(p) {
      var n = FS;
      var parts = norm(p).split('/').filter(Boolean);
      for (var i = 0; i < parts.length; i++) { if (!n || n.type !== 'dir') return null; n = n.children[parts[i]]; }
      return n || null;
    }
    function read(n) { return typeof n.content === 'function' ? n.content() : String(n.content); }
    function pretty(p) { return p === HOME ? '~' : p.indexOf(HOME + '/') === 0 ? '~' + p.slice(HOME.length) : p; }
    function writable(path) {
      var p = norm(path);
      if (p.indexOf(HOME + '/notes/') === 0) return 'note';
      if (p.indexOf('/tmp/') === 0) return 'tmp';
      if (p.indexOf(HOME + '/') !== 0) return false;
      var gen = ['projects', 'garage', 'library'].some(function (d) { return p.indexOf(HOME + '/' + d + '/') === 0 || p === HOME + '/' + d; });
      if (gen) return false;
      return ['readme.txt', 'priority.txt', 'todo.txt'].indexOf(p.slice(HOME.length + 1)) > -1 ? false : 'user';
    }
    function writeFile(path, text, append) {
      var p = norm(path), w = writable(p);
      if (!w) fail(pretty(p) + ': read-only (generated from your site data)');
      var parent = p.slice(0, p.lastIndexOf('/')) || '/', pn = node(parent);
      if (!pn || pn.type !== 'dir') fail(pretty(parent) + ': no such directory');
      var ex = node(p);
      if (ex && ex.type === 'dir') fail(pretty(p) + ': is a directory');
      text = String(text).slice(0, 20000);
      if (w === 'note') {
        var name = p.split('/').pop().replace(/\.txt$/, ''), notes = api.notes(), hit = notes.filter(function (n) { return slug(n.title) === name; })[0];
        if (hit) { hit.body = append ? hit.body + text : text; hit.t = Date.now(); }
        else notes.unshift({ id: Date.now().toString(36), title: name.replace(/-/g, ' '), body: text, t: Date.now() });
        api.setNotes(notes);
      } else {
        overlay.files[p] = append && overlay.files[p] != null ? overlay.files[p] + text : (append && ex ? read(ex) + text : text);
        saveOverlay();
      }
      refreshFS();
    }
    function removePath(p, recursive) {
      p = norm(p);
      var n = node(p); if (!n) fail(pretty(p) + ': no such file or directory');
      var w = writable(p);
      if (!w && !(p.indexOf('/tmp/') === 0)) fail(pretty(p) + ': read-only');
      if (n.type === 'dir') {
        if (!recursive) fail(pretty(p) + ': is a directory (use rm -r)');
        Object.keys(overlay.files).forEach(function (f) { if (f.indexOf(p + '/') === 0) delete overlay.files[f]; });
        overlay.dirs = overlay.dirs.filter(function (d) { return d !== p && d.indexOf(p + '/') !== 0; });
      } else if (w === 'note') {
        var name = p.split('/').pop().replace(/\.txt$/, '');
        api.setNotes(api.notes().filter(function (x) { return slug(x.title) !== name; }));
      } else delete overlay.files[p];
      saveOverlay(); refreshFS();
    }
    function glob(arg) {   /* expand * and ? in the last path segment */
      if (!/[*?]/.test(arg)) return [arg];
      var p = norm(arg), dir = p.slice(0, p.lastIndexOf('/')) || '/', pat = p.slice(p.lastIndexOf('/') + 1);
      var re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
      var dn = node(dir); if (!dn || dn.type !== 'dir') return [arg];
      var hits = Object.keys(dn.children).filter(function (k) { return re.test(k); }).sort().map(function (k) { return (dir === '/' ? '' : dir) + '/' + k; });
      return hits.length ? hits : [arg];
    }
    function localBytes() { var u = 0; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ksan.') === 0) u += (localStorage.getItem(k) || '').length; }); } catch (e) {} return u; }

    /* ============================================================ parser
       line := pipeline ( ( ';' | '&&' | '||' ) pipeline )*
       pipeline := command ( '|' command )*  [ '>' | '>>' file ]       */
    function tokenize(s) {
      var toks = [], cur = '', q = null, i, ch, any = false;
      for (i = 0; i < s.length; i++) {
        ch = s[i];
        if (q) { if (ch === q) { q = null; } else if (ch === '\\' && q === '"' && i + 1 < s.length) { cur += s[++i]; } else cur += (q === "'" && ch === '$' ? '\u0001' : ch); continue; }
        if (ch === '"' || ch === "'") { q = ch; any = true; continue; }
        if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; any = true; continue; }
        if (/\s/.test(ch)) { if (cur || any) { toks.push(cur); cur = ''; any = false; } continue; }
        var two = s.substr(i, 2);
        if (two === '&&' || two === '||' || two === '>>') { if (cur || any) { toks.push(cur); cur = ''; any = false; } toks.push({ op: two }); i++; continue; }
        if (ch === '|' || ch === ';' || ch === '>') { if (cur || any) { toks.push(cur); cur = ''; any = false; } toks.push({ op: ch }); continue; }
        cur += ch;
      }
      if (q) fail('unterminated quote');
      if (cur || any) toks.push(cur);
      return toks;
    }
    function expand(t) {
      return t.replace(/\$\?/g, String(lastStatus)).replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, function (m, k) { return k === 'PWD' ? cwd : env[k] != null ? env[k] : ''; })
        .replace(/\u0001/g, '$').replace(/^~(?=$|\/)/, HOME);
    }
    function parse(lineStr) {
      var toks = tokenize(lineStr), seq = [], pipe = [], cmd = [], redir = null, next = ';';
      function endCmd() { if (cmd.length) pipe.push(cmd); cmd = []; }
      function endPipe(op) { endCmd(); if (pipe.length) seq.push({ pipe: pipe, redir: redir, join: next }); pipe = []; redir = null; next = op; }
      for (var i = 0; i < toks.length; i++) {
        var t = toks[i];
        if (typeof t === 'object') {
          if (t.op === '|') endCmd();
          else if (t.op === '>' || t.op === '>>') { var f = toks[++i]; if (typeof f !== 'string') fail('syntax error near ' + t.op); redir = { file: expand(f), append: t.op === '>>' }; }
          else endPipe(t.op === ';' ? ';' : t.op);
        } else cmd.push(expand(t));
      }
      endPipe(';');
      return seq;
    }
    function resolveAlias(argv, depth) {
      if (depth > 5 || !aliases[argv[0]]) return argv;
      var exp = tokenize(aliases[argv[0]]).filter(function (x) { return typeof x === 'string'; }).map(expand);
      return resolveAlias(exp.concat(argv.slice(1)), (depth || 0) + 1);
    }

    /* ============================================================ runner */
    var CMD = {};        // name -> { fn, d, u, c, x }
    var busy = null;     // { cancel } while a long command runs
    function def(name, cat, usage, desc, fn, extra) { CMD[name] = Object.assign({ fn: fn, c: cat, u: usage, d: desc }, extra || {}); }
    function ctx(stdin, live) { return { stdin: stdin, live: live, tty: !stdin }; }

    function runPipeline(p) {
      var data = null, i = 0, liveEl = null;
      function step() {
        if (i >= p.pipe.length) return Promise.resolve(data);
        var argv = resolveAlias(p.pipe[i]), name = argv[0], last = i === p.pipe.length - 1 && !p.redir;
        if (/^\.?\.?\//.test(name) || name.indexOf('/') > -1) {   /* run a path: an app launcher or a script */
          var n = node(name);
          if (!n) return Promise.reject(Object.assign(new Error(name + ': no such file'), { ksh: true }));
          if (n.exec) argv = ['open', n.exec];
          else argv = ['source', name];
          name = argv[0];
        }
        var c = CMD[name];
        if (!c) {
          var near = Object.keys(CMD).filter(function (k) { return lev(k, name) <= 2; }).slice(0, 3);
          return Promise.reject(Object.assign(new Error(name + ': command not found' + (near.length ? '. Did you mean: ' + near.join(', ') + '?' : '. Try `help`.')), { ksh: true }));
        }
        if (last) liveEl = line('', 't-res');
        var r;
        try { r = c.fn(argv.slice(1).reduce(function (acc, a) { return acc.concat(c.noglob ? [a] : glob(a)); }, []), ctx(data, last ? liveEl : null)); }
        catch (e) { if (liveEl) liveEl.remove(); return Promise.reject(e); }
        return Promise.resolve(r).then(function (res) {
          i++;
          if (last) {
            if (res == null || res === '') { if (!liveEl.innerHTML) liveEl.remove(); }
            else if (!liveEl.dataset.live) liveEl.innerHTML = res;
            scroll();
            return null;
          }
          data = res == null ? '' : strip(res);
          return step();
        }, function (e) { if (liveEl && !liveEl.innerHTML) liveEl.remove(); throw e; });
      }
      return step().then(function (d) {
        if (p.redir) {
          if (d == null) d = '';
          writeFile(p.redir.file, d.replace(/\n?$/, '\n'), p.redir.append);
        }
      });
    }
    function exec(lineStr, quiet) {
      var seq;
      try { seq = parse(lineStr); } catch (e) { line(C.err('ksh: ' + e.message)); lastStatus = 2; return Promise.resolve(); }
      var k = 0;
      function nextP() {
        if (k >= seq.length) return Promise.resolve();
        var p = seq[k++];
        if ((p.join === '&&' && lastStatus !== 0) || (p.join === '||' && lastStatus === 0)) return nextP();
        return runPipeline(p).then(function () { lastStatus = 0; }, function (e) {
          lastStatus = 1;
          if (e && e.cancel) line(C.dim('^C'));
          else line(C.err((e && e.ksh ? '' : 'ksh: ') + (e && e.message ? e.message : String(e))));
        }).then(nextP);
      }
      return nextP();
    }
    function lev(a, b) {   /* edit distance, for "did you mean" */
      if (Math.abs(a.length - b.length) > 3) return 9;
      var m = [], i, j;
      for (i = 0; i <= a.length; i++) { m[i] = [i]; }
      for (j = 0; j <= b.length; j++) m[0][j] = j;
      for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return m[a.length][b.length];
    }

    /* ============================================================ prompt + input */
    function ps() { return '<span class="p-u">' + esc(env.USER) + '@' + esc(env.HOST) + '</span>:<span class="p-d">' + esc(pretty(cwd)) + '</span>$'; }
    function drawPrompt() { psEl.innerHTML = ps(); }
    function submit(raw) {
      var text = String(raw || '').slice(0, 400);
      line(ps() + ' ' + esc(text), 'echo');
      if (!text.trim()) return Promise.resolve();
      /* history expansion: !! and !n */
      if (/^!!/.test(text)) { if (!hist.length) { line(C.err('ksh: no history')); return Promise.resolve(); } text = hist[hist.length - 1] + text.slice(2); line(C.dim(text)); }
      else if (/^!\d+/.test(text)) { var n = parseInt(text.slice(1), 10); if (!hist[n - 1]) { line(C.err('ksh: !' + n + ': event not found')); return Promise.resolve(); } text = hist[n - 1]; line(C.dim(text)); }
      if (hist[hist.length - 1] !== text) { hist.push(text); hist = hist.slice(-300); store('ksan.history', hist); }
      hi = hist.length;
      api.bumpCmd();
      form.classList.add('busy');
      return exec(text).then(function () { form.classList.remove('busy'); drawPrompt(); scroll(); });
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var v = input.value; input.value = ''; hintEl.textContent = '';
      submit(v);
    });
    var rsearch = null;
    input.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.key.toLowerCase() === 'c') {
        if (busy) { e.preventDefault(); busy.cancel(); busy = null; return; }
        if (!window.getSelection().toString()) { e.preventDefault(); line(ps() + ' ' + esc(input.value) + C.dim('^C'), 'echo'); input.value = ''; return; }
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); out.innerHTML = ''; return; }
      if (e.ctrlKey && e.key.toLowerCase() === 'u') { e.preventDefault(); input.value = ''; return; }
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        var q = rsearch == null ? input.value : rsearch; rsearch = q;
        for (var k = (hi > 0 ? hi : hist.length) - 1; k >= 0; k--) if (hist[k].indexOf(q) > -1) { hi = k; input.value = hist[k]; hintEl.textContent = '(reverse-search) ' + q; return; }
        hintEl.textContent = '(reverse-search) no match for ' + q; return;
      }
      if (e.key !== 'Tab') rsearch = null;
      if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi] || ''; }
      else if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
      else if (e.key === 'Tab') { e.preventDefault(); complete(); }
      else if (e.key === 'Escape') { input.value = ''; hintEl.textContent = ''; }
    });
    input.addEventListener('input', function () {   /* inline usage hint */
      var w = input.value.trim().split(/\s+/)[0], c = CMD[w] || CMD[(aliases[w] || '').split(' ')[0]];
      hintEl.textContent = c && input.value.indexOf(' ') > -1 ? c.u : '';
    });
    function complete() {
      var v = input.value, parts = v.split(/\s+/), word = parts[parts.length - 1], first = parts.length === 1, pool;
      if (first) pool = Object.keys(CMD).concat(Object.keys(aliases));
      else if (/^(open|close|kill|launch|man|help|which|type)$/.test(parts[0]) && word.indexOf('/') < 0) pool = parts[0] === 'man' || parts[0] === 'help' || parts[0] === 'which' || parts[0] === 'type' ? Object.keys(CMD) : Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; });
      else {
        var base = word.lastIndexOf('/') > -1 ? word.slice(0, word.lastIndexOf('/') + 1) : '', dn = node(base || '.');
        pool = dn && dn.type === 'dir' ? Object.keys(dn.children).map(function (k) { return base + k + (dn.children[k].type === 'dir' ? '/' : ''); }) : [];
      }
      var m = pool.filter(function (c) { return c.indexOf(word) === 0; }).sort();
      if (!m.length) return;
      if (m.length === 1) { parts[parts.length - 1] = m[0] + (/\/$/.test(m[0]) ? '' : ' '); input.value = parts.join(' '); return; }
      var pre = m.reduce(function (a, b) { var i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
      if (pre.length > word.length) { parts[parts.length - 1] = pre; input.value = parts.join(' '); }
      else line(ps() + ' ' + esc(v), 'echo'), line(C.dim(m.join('   ')));
    }
    out.addEventListener('click', function (e) {
      var b = e.target.closest('[data-run]');
      if (b && !busy) { submit(b.dataset.run); return; }
      if (!window.getSelection().toString()) input.focus();
    });
    body.addEventListener('click', function (e) { if (!e.target.closest('a,button,textarea,input') && !window.getSelection().toString()) input.focus(); });

    /* ---- command drawer (F1) ---- */
    var drawer = $('[data-drawer]'), dbtn = $('[data-drawer-btn]'), dq = $('[data-dq]'), dl = $('[data-dl]');
    function drawDrawer() {
      var q = (dq.value || '').toLowerCase().trim(), cats = {};
      Object.keys(CMD).filter(function (k) { return k.length > 1 || k === '='; }).sort().forEach(function (k) {
        var c = CMD[k]; if (q && (k + ' ' + c.d + ' ' + c.c).toLowerCase().indexOf(q) < 0) return;
        (cats[c.c] = cats[c.c] || []).push(k);
      });
      dl.innerHTML = Object.keys(cats).map(function (cat) {
        return '<section><h4>' + esc(cat) + ' <span>' + cats[cat].length + '</span></h4>' + cats[cat].map(function (k) { return '<button type="button" data-ins="' + esc(k) + '" title="' + esc(CMD[k].u) + '"><b>' + esc(k) + '</b><span>' + esc(CMD[k].d) + '</span></button>'; }).join('') + '</section>';
      }).join('') || '<p class="term-dfoot">no match</p>';
    }
    function toggleDrawer(show) {
      show = show === undefined ? drawer.hidden : show;
      drawer.hidden = !show; dbtn.setAttribute('aria-expanded', show ? 'true' : 'false'); term.classList.toggle('drawer-open', show);
      if (show) { drawDrawer(); dq.focus(); } else input.focus();
    }
    dbtn.addEventListener('click', function () { toggleDrawer(); });
    dq.addEventListener('input', drawDrawer);
    dq.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleDrawer(false); } if (e.key === 'Enter') { var b = dl.querySelector('[data-ins]'); if (b) b.click(); } });
    dl.addEventListener('click', function (e) { var b = e.target.closest('[data-ins]'); if (!b) return; input.value = b.dataset.ins + ' '; hintEl.textContent = CMD[b.dataset.ins] ? CMD[b.dataset.ins].u : ''; toggleDrawer(false); input.setSelectionRange(input.value.length, input.value.length); });
    dl.addEventListener('dblclick', function (e) { var b = e.target.closest('[data-ins]'); if (!b) return; toggleDrawer(false); input.value = ''; submit(b.dataset.ins); });
    term.addEventListener('keydown', function (e) {
      if (e.key === 'F1') { e.preventDefault(); toggleDrawer(); }
      if (e.altKey && opts.tabs) {
        var k = e.key.toLowerCase();
        if (k === 't') { e.preventDefault(); opts.tabs.add(); } else if (k === 'w') { e.preventDefault(); opts.tabs.close(); } else if (/^[1-9]$/.test(k)) { e.preventDefault(); opts.tabs.go(+k - 1); }
      }
    });

    /* long-running commands register here so Ctrl+C can stop them */
    function longRun(setup) {
      return new Promise(function (resolve, reject) {
        var stop = setup(function () { busy = null; resolve(); });
        busy = { cancel: function () { if (stop) stop(); busy = null; reject({ cancel: true }); } };
      });
    }
