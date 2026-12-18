
    /* ============================================================ SHELL */
    var CATS = ['shell', 'system', 'files', 'text', 'productivity', 'data', 'engineering', 'aviation', 'security', 'network', 'fun'];
    def('help', 'shell', 'help [command|category]', 'List commands, or show help for one.', function (a) {
      if (a[0] && CMD[a[0]]) return CMD.man.fn(a);
      var only = a[0] && CATS.indexOf(a[0]) > -1 ? [a[0]] : CATS;
      var h = only.length > 1 ? C.b('ksh') + C.dim(' · ' + Object.keys(CMD).length + ' commands · click any name for its manual · F1 opens the command list') + '\n' : '';
      only.forEach(function (cat) {
        var names = Object.keys(CMD).filter(function (k) { return CMD[k].c === cat; }).sort();
        h += '\n' + C.acc(cat.toUpperCase()) + '  ' + names.map(function (n) { return C.link(n, 'man ' + n); }).join('  ');
      });
      return h + '\n\n' + C.dim('Tips: Tab completes · ↑↓ history · Ctrl+R search · Ctrl+C stop · Ctrl+L clear · cmd | grep x · cmd > file');
    });
    def('man', 'shell', 'man <command>', 'Show the manual for a command.', function (a) {
      need(a, 1, 'man <command>');
      var c = CMD[a[0]] || (aliases[a[0]] && CMD[aliases[a[0]].split(' ')[0]]);
      if (!c) fail('man: no entry for ' + a[0]);
      return C.b(a[0].toUpperCase()) + C.dim('  [' + c.c + ']') + '\n\n' + C.dim('USAGE  ') + esc(c.u) + '\n' + C.dim('ABOUT  ') + esc(c.d) + (c.x ? '\n' + C.dim('EXAMPLES') + '\n' + c.x.map(function (x) { return '  ' + C.link(x, x); }).join('\n') : '');
    });
    def('clear', 'shell', 'clear', 'Clear the screen (Ctrl+L).', function () { out.innerHTML = ''; return null; });
    def('history', 'shell', 'history [n] | history -c', 'Show recent commands; -c clears.', function (a) {
      if (a[0] === '-c') { hist = []; hi = 0; store('ksan.history', hist); return C.ok('history cleared'); }
      var n = a[0] ? Math.max(1, parseInt(a[0], 10) || 20) : 25;
      return hist.slice(-n).map(function (h, i) { var idx = hist.length - Math.min(n, hist.length) + i + 1; return C.dim(lpad(idx, 4)) + '  ' + C.link(h, h); }).join('\n');
    }, { x: ['history 10', '!!', '!3'] });
    def('alias', 'shell', 'alias [name=command]', 'List or create shortcuts.', function (a) {
      if (!a.length) return table(Object.keys(aliases).sort().map(function (k) { return [k, aliases[k]]; }));
      var m = a.join(' ').match(/^([\w.\-]+)=(.+)$/); if (!m) fail("usage: alias name='command'");
      if (CMD[m[1]]) fail('alias: ' + m[1] + ' is already a command');
      aliases[m[1]] = m[2].slice(0, 200); store('ksan.aliases', aliases); return C.ok('alias ' + m[1] + " → " + m[2]);
    }, { noglob: true, x: ["alias gm='source ~/scripts/morning.sh'", 'alias'] });
    def('unalias', 'shell', 'unalias <name>', 'Remove an alias.', function (a) { need(a, 1, 'unalias <name>'); if (!aliases[a[0]]) fail('unalias: ' + a[0] + ': not found'); delete aliases[a[0]]; store('ksan.aliases', aliases); return C.ok('removed ' + a[0]); });
    def('env', 'shell', 'env', 'List environment variables.', function () { var e = Object.assign({}, env, { PWD: cwd }); return table(Object.keys(e).sort().map(function (k) { return [k, e[k]]; })); });
    def('export', 'shell', 'export NAME=value', 'Set a variable (saved in this browser). Use it as $NAME.', function (a) {
      var m = a.join(' ').match(/^([A-Za-z_]\w*)=(.*)$/); if (!m) fail('usage: export NAME=value');
      if (['USER', 'HOME', 'HOST', 'SHELL'].indexOf(m[1]) > -1) fail('export: ' + m[1] + ' is read-only');
      env[m[1]] = m[2].slice(0, 200); saveEnv(); return null;
    }, { x: ['export CAR=Camry', 'echo My car is $CAR'] });
    def('unset', 'shell', 'unset NAME', 'Remove a variable.', function (a) { need(a, 1, 'unset NAME'); delete env[a[0]]; saveEnv(); return null; });
    def('echo', 'shell', 'echo [-n] text…', 'Print text. Works with variables and redirects.', function (a) { return esc(a.join(' ')); }, { x: ['echo hello $USER', 'echo "buy fuses" >> ~/shopping.txt'] });
    def('sleep', 'shell', 'sleep <seconds>', 'Wait (Ctrl+C to stop).', function (a) {
      var s = Math.min(600, Math.max(0, num(a[0] || 1, 'seconds')));
      return longRun(function (done) { var t = setTimeout(done, s * 1000); return function () { clearTimeout(t); }; }).then(function () { return null; });
    });
    def('source', 'shell', 'source <file>', 'Run each line of a file as a command (also: . file).', function (a) {
      need(a, 1, 'source <file>');
      var n = node(a[0]); if (!n || n.type !== 'file') fail(a[0] + ': no such file');
      var lines = read(n).split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; }).slice(0, 100);
      return lines.reduce(function (p, l) { return p.then(function () { return exec(l); }); }, Promise.resolve()).then(function () { return null; });
    }, { x: ['source ~/scripts/morning.sh'] });
    CMD['.'] = CMD.source;
    def('which', 'shell', 'which <command>', 'Show what a name runs.', function (a) {
      need(a, 1, 'which <command>');
      return a.map(function (x) { return aliases[x] ? x + ': aliased to ' + aliases[x] : CMD[x] ? '/bin/' + x : node('/apps/' + x) ? '/apps/' + x : x + ' not found'; }).map(esc).join('\n');
    });
    CMD.type = CMD.which;
    def('true', 'shell', 'true', 'Do nothing, successfully.', function () { return null; });
    def('false', 'shell', 'false', 'Do nothing, unsuccessfully.', function () { fail(''); });
    def('exit', 'shell', 'exit', 'Close the terminal window.', function () { setTimeout(function () { api.closeWin('terminal'); }, 60); return null; });
    def('reset', 'shell', 'reset', 'Clear the screen and show the welcome banner.', function () { out.innerHTML = ''; motd(); return null; });
    def('tour', 'shell', 'tour', 'A quick guided walkthrough.', function () {
      var steps = [['Look around', 'ls', 'list your home folder'], ['Your priority', 'priority', 'from ksan-config.js'], ['Vehicles', 'garage', 'status of every car'], ['Read a file', 'cat ~/garage/camry.txt', 'files are views of your data'],
        ['Pipes', 'help | grep calc', 'chain commands with |'], ['Write a file', 'echo "first note" > ~/notes/first.txt', 'saves to Quick Notes'], ['Engineering', 'ohm V=12 R=470', "Ohm's law solver"],
        ['Aviation', 'metar CYYC 062300Z 27015G25KT 15SM FEW040 M05/M12 A2992', 'decode a METAR'], ['Logic', 'truth "S & !N"', 'truth tables, NOT shown with an overbar'], ['Launch apps', 'open radar', 'any app by name']];
      return C.b('TOUR') + C.dim(' · click a command to run it') + '\n\n' + steps.map(function (s, i) { return C.dim(lpad(i + 1, 2) + '. ') + pad(s[0], 16) + C.link(s[1], s[1]) + C.dim('  ' + s[2]); }).join('\n');
    });

    /* ============================================================ SYSTEM */
    def('whoami', 'system', 'whoami', 'Print the current user.', function () { return esc(env.USER); });
    def('id', 'system', 'id', 'User and group info.', function () { return esc('uid=1000(' + env.USER + ') gid=1000(operator) groups=1000(operator),27(avionics),44(garage)'); });
    def('hostname', 'system', 'hostname', 'Print the host name.', function () { return esc(env.HOST); });
    def('uname', 'system', 'uname [-a]', 'System information.', function (a) { return a[0] === '-a' ? esc('KSAN-OS 2.0 ksan ' + navigator.platform + ' ksh/2.0 ' + (navigator.userAgentData && navigator.userAgentData.brands ? navigator.userAgentData.brands.map(function (b) { return b.brand; }).filter(function (b) { return !/Not/.test(b); }).join('/') : 'browser')) : 'KSAN-OS'; });
    def('uptime', 'system', 'uptime', 'How long this session has been running.', function () { return esc('up ' + api.uptime() + ', ' + Object.keys(api.W).length + ' windows, workspace ' + api.curWs()); });
    def('date', 'system', 'date [-u | +iso]', 'Current date and time.', function (a) { var d = new Date(); return esc(a[0] === '-u' ? d.toUTCString() : a[0] === '+iso' ? d.toISOString() : d.toString()); });
    def('cal', 'system', 'cal [month] [year]', 'Print a month calendar.', function (a) {
      var now = new Date(), m = a[0] ? clampI(parseInt(a[0], 10), 1, 12) - 1 : now.getMonth(), y = a[1] ? parseInt(a[1], 10) : now.getFullYear();
      var first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), evs = api.events().map(function (e) { return e.date; });
      var s = C.b(lpad(new Date(y, m).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' }), 14)) + '\n' + C.dim('Mo Tu We Th Fr Sa Su') + '\n' + '   '.repeat(first);
      for (var d = 1; d <= days; d++) {
        var key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), txt = lpad(d, 2);
        s += (y === now.getFullYear() && m === now.getMonth() && d === now.getDate()) ? '<span class="c-inv">' + txt + '</span>' : evs.indexOf(key) > -1 ? C.acc(txt) : txt;
        s += ((first + d) % 7 === 0) ? '\n' : ' ';
      }
      return s + '\n' + C.dim('today inverted · events in colour');
    });
    function clampI(v, a, b) { return isFinite(v) ? Math.max(a, Math.min(b, v)) : a; }
    def('neofetch', 'system', 'neofetch', 'System summary with logo.', function () {
      var logo = ['  ┌───────────┐', '  │           │', '  │           │', '  │      ▄▄▄  │', '  │      ███  │', '  └───────────┘'];
      var info = [C.acc(env.USER + '@' + env.HOST), C.dim('─────────────────'), C.dim('os      ') + 'KSAN OS 2.0', C.dim('shell   ') + 'ksh 2.0 · ' + Object.keys(CMD).length + ' commands', C.dim('wm      ') + Object.keys(api.W).length + ' windows · ws ' + api.curWs() + '/4',
        C.dim('theme   ') + esc(api.theme() + ' · ' + api.S.accent + ' · ' + api.S.wallpaper), C.dim('uptime  ') + esc(api.uptime()), C.dim('apps    ') + Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).length, C.dim('storage ') + (localBytes() / 1024).toFixed(1) + ' KB local'];
      return logo.map(function (l, i) { return (i === 3 || i === 4 ? esc(l.slice(0, 9)) + C.acc(l.slice(9, 12)) + esc(l.slice(12)) : esc(l)) + '   ' + (info[i] || ''); }).concat(info.slice(logo.length).map(function (x) { return ' '.repeat(18) + x; })).join('\n') +
        '\n' + ' '.repeat(18) + ['ok', 'warn', 'err', 'acc', 'blue', 'dim'].map(function (c) { return '<span class="c-' + c + '">███</span>'; }).join('');
    });
    CMD.sysinfo = CMD.neofetch;
    def('ps', 'system', 'ps', 'List open windows (processes).', function () {
      var k = Object.keys(api.W);
      if (!k.length) return C.dim('no windows open');
      return table(k.map(function (id, i) { var w = api.W[id].el; return [String(100 + i), id, 'ws' + w.dataset.ws, w.hidden ? 'minimized' : w.classList.contains('is-front') ? 'focused' : 'open']; }), ['PID', 'APP', 'WS', 'STATE']);
    });
    def('kill', 'system', 'kill <app|pid>', 'Close a window.', function (a) {
      need(a, 1, 'kill <app|pid>');
      var ids = Object.keys(api.W), id = /^\d+$/.test(a[0]) ? ids[+a[0] - 100] : a[0];
      if (!id || !api.W[id]) fail('kill: ' + a[0] + ': no such process');
      if (id === 'terminal') fail('kill: refusing to kill the terminal you are typing in (use exit)');
      api.closeWin(id); return C.ok('closed ' + id);
    });
    def('top', 'system', 'top', 'Live system monitor (Ctrl+C to stop).', function (a, cx) {
      var el = cx.live; if (!el) fail('top: needs a terminal');
      el.dataset.live = '1';
      var fps = 0, fr = 0, t0 = performance.now(), raf;
      (function loop(t) { fr++; if (t - t0 >= 1000) { fps = fr; fr = 0; t0 = t; } raf = requestAnimationFrame(loop); })(t0);
      function draw() {
        var mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a';
        var bar = function (v, max) { var n = Math.round(Math.min(1, v / max) * 20); return '[' + C.acc('|'.repeat(n)) + ' '.repeat(20 - n) + ']'; };
        el.innerHTML = C.b('top') + C.dim(' · ' + new Date().toLocaleTimeString('en-GB') + ' · Ctrl+C to quit') + '\n' +
          'fps   ' + bar(fps, 60) + ' ' + fps + '\nheap  ' + esc(mem) + '\nlocal ' + (localBytes() / 1024).toFixed(1) + ' KB\nnet   ' + (navigator.onLine ? C.ok('online') : C.err('offline')) + '\nup    ' + esc(api.uptime()) + '\n\n' + CMD.ps.fn([]);
        scroll();
      }
      draw();
      return longRun(function () { var t = setInterval(draw, 1000); return function () { clearInterval(t); cancelAnimationFrame(raf); }; });
    });
    def('free', 'system', 'free', 'Memory and storage in use.', function () {
      return table([['js heap', performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a', performance.memory ? (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB' : '—'], ['local data', (localBytes() / 1024).toFixed(1) + ' KB', '~5 MB'], ['device', navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'n/a', '—']], ['', 'USED', 'LIMIT']);
    });
    def('df', 'system', 'df', 'Space used by each KSAN data store.', function () {
      var rows = [];
      try { Object.keys(localStorage).filter(function (k) { return k.indexOf('ksan.') === 0; }).sort().forEach(function (k) { rows.push([k, ((localStorage.getItem(k) || '').length / 1024).toFixed(2) + ' KB']); }); } catch (e) {}
      return rows.length ? table(rows, ['STORE', 'SIZE']) : C.dim('nothing stored yet');
    });
    def('apps', 'system', 'apps', 'List every app you can open.', function () {
      return Object.keys(api.APPS).filter(function (k) { return !api.APPS[k].hidden; }).sort().map(function (k) { return C.link(pad(k, 11), 'open ' + k) + C.dim(api.APPS[k].title); }).join('\n');
    });
    def('open', 'system', 'open <app|file|page>', 'Open an app, a file or a site page.', function (a) {
      need(a, 1, 'open <app|file|page>');
      var t = a[0];
      if (api.APPS[t] && !api.APPS[t].hidden) { api.openApp(t); return C.ok('launching ' + t); }
      if (/\.html(#[\w-]+)?$/.test(t) && /^[\w\-.#]+$/.test(t)) { setTimeout(function () { location.href = t; }, 150); return C.ok('opening ' + t); }
      var n = node(t);
      if (n && n.exec) { api.openApp(n.exec); return C.ok('launching ' + n.exec); }
      if (n && norm(t).indexOf(HOME + '/notes/') === 0) { api.openApp('notes'); return C.ok('opening Quick Notes'); }
      if (n && norm(t).indexOf(HOME + '/projects/') === 0) { var p = (D.projects || []).filter(function (x) { return x.id + '.md' === t.split('/').pop(); })[0]; if (p) { api.projectWindow(p); return C.ok('opening ' + p.name); } }
      if (n && n.type === 'file') return CMD.cat.fn([t], {});
      fail('open: ' + t + ': not an app, page or file. Try `apps`.');
    }, { x: ['open radar', 'open garage.html#down', 'open ~/projects/majin-cb.md'] });
    CMD.launch = CMD.open;
    def('close', 'system', 'close <app|all>', 'Close a window, or all of them.', function (a) {
      need(a, 1, 'close <app|all>');
      if (a[0] === 'all') { Object.keys(api.W).filter(function (k) { return k !== 'terminal'; }).forEach(api.closeWin); return C.ok('closed all other windows'); }
      return CMD.kill.fn(a);
    });
    def('theme', 'system', 'theme [light|dark|auto]', 'Show or set the colour theme.', function (a) {
      if (!a[0]) return 'theme: ' + esc(api.theme());
      if (['light', 'dark', 'auto'].indexOf(a[0]) < 0) fail('usage: theme light|dark|auto');
      api.setTheme(a[0]); return C.ok('theme → ' + a[0]);
    });
    def('accent', 'system', 'accent [name]', 'Show or set the accent colour.', function (a) {
      var ids = api.ACCENTS.map(function (x) { return x[0]; });
      if (!a[0]) return api.ACCENTS.map(function (x) { return '<span style="color:' + x[1] + '">●</span> ' + (x[0] === api.S.accent ? C.b(x[0]) : esc(x[0])); }).join('   ');
      if (ids.indexOf(a[0]) < 0) fail('accent: choose ' + ids.join(', '));
      api.S.accent = a[0]; api.saveSettings(); return C.ok('accent → ' + a[0]);
    });
    def('wallpaper', 'system', 'wallpaper [name|next]', 'Show or change the wallpaper.', function (a) {
      var ids = api.WALLS.map(function (w) { return w[0]; });
      if (!a[0]) return ids.map(function (w) { return w === api.S.wallpaper ? C.b('▸ ' + w) : '  ' + esc(w); }).join('\n');
      var v = a[0] === 'next' ? ids[(ids.indexOf(api.S.wallpaper) + 1) % ids.length] : a[0];
      if (ids.indexOf(v) < 0) fail('wallpaper: choose ' + ids.join(', '));
      api.S.wallpaper = v; api.saveSettings(); api.award('decor'); return C.ok('wallpaper → ' + v);
    });
    def('ws', 'system', 'ws [1-4]', 'Show or switch workspace.', function (a) {
      if (!a[0]) return 'workspace ' + api.curWs() + ' of 4';
      var n = parseInt(a[0], 10); if (!(n >= 1 && n <= 4)) fail('usage: ws 1-4');
      api.setWs(n); return C.ok('workspace → ' + n);
    });
    def('overview', 'system', 'overview', 'Show all windows on this workspace.', function () { setTimeout(api.overview, 60); return null; });
    def('lock', 'system', 'lock', 'Lock the screen.', function () { api.lock(); return null; });
    def('logout', 'system', 'logout', 'Sign out of KSAN.', function () { if (opts.sandbox) return C.dim('logout is switched off in the demo sandbox'); try { sessionStorage.removeItem('archive-auth'); } catch (e) {} setTimeout(function () { location.href = 'index.html'; }, 300); return C.warn('signing out…'); });
    def('reboot', 'system', 'reboot', 'Reload KSAN OS with the boot sequence.', function () { if (opts.sandbox) return C.dim('reboot is switched off in the demo sandbox'); try { sessionStorage.removeItem('ksan.booted'); } catch (e) {} setTimeout(function () { location.reload(); }, 400); return C.warn('rebooting…'); });
    def('settings', 'system', 'settings [get|set key value]', 'Read or change OS settings.', function (a) {
      var keys = ['wallpaper', 'accent', 'clock24', 'plane', 'bigClock', 'icons', 'motion', 'units', 'idleLock'];
      if (!a[0] || a[0] === 'get') return table(keys.filter(function (k) { return !a[1] || k === a[1]; }).map(function (k) { return [k, JSON.stringify(api.S[k])]; }));
      if (a[0] === 'set') {
        need(a, 3, 'settings set <key> <value>');
        if (keys.indexOf(a[1]) < 0) fail('settings: unknown key. Keys: ' + keys.join(', '));
        var v = a[2] === 'true' ? true : a[2] === 'false' ? false : a[2];
        if (typeof api.S[a[1]] === 'boolean' && typeof v !== 'boolean') fail(a[1] + ' must be true or false');
        api.S[a[1]] = v; api.saveSettings(); return C.ok(a[1] + ' = ' + JSON.stringify(v));
      }
      if (a[0] === 'open') { api.openApp('settings'); return null; }
      fail('usage: settings [get [key] | set key value | open]');
    });
    def('notify', 'system', 'notify <text>', 'Send yourself a desktop notification.', function (a) { need(a, 1, 'notify <text>'); api.notify('Terminal', a.join(' '), 'terminal'); return null; });
    def('motd', 'system', 'motd', 'Show the welcome message.', function () { motd(); return null; });
    def('term', 'system', 'term theme <ksan|phosphor|amber|paper> | term size <11-20>', 'Change the terminal colours or text size.', function (a) {
      if (a[0] === 'theme' && /^(ksan|phosphor|amber|paper)$/.test(a[1])) { TH.theme = a[1]; term.dataset.tt = a[1]; store('ksan.term', TH); return C.ok('terminal theme → ' + a[1]); }
      if (a[0] === 'size') { var s = clampI(parseFloat(a[1]), 11, 20); TH.size = s; term.style.setProperty('--tsize', s + 'px'); store('ksan.term', TH); return C.ok('text size → ' + s + 'px'); }
      fail('usage: term theme ksan|phosphor|amber|paper · term size 11-20');
    }, { x: ['term theme phosphor', 'term theme amber', 'term size 15'] });
    def('sudo', 'system', 'sudo <command>', 'Run a command as root (sort of).', function (a) {
      if (/^rm\b/.test(a.join(' ')) && /-r|\*|\//.test(a.join(' '))) return C.err('Nice try. KSAN keeps its own files, thanks.');
      if (!a.length) return C.warn('usage: sudo <command>');
      line(C.dim('[sudo] password for ' + env.USER + ': ') + C.dim('******') + '\n' + C.ok('access granted (it\'s a browser, everything already runs as you)'));
      return exec(a.join(' ')).then(function () { return null; });
    }, { noglob: true });

    /* ============================================================ FILES */
    def('pwd', 'files', 'pwd', 'Print the current folder.', function () { return esc(cwd); });
    def('cd', 'files', 'cd [dir]', 'Change folder (~ home, .. up, - previous).', function (a) {
      var target = !a[0] ? HOME : a[0] === '-' ? (env.OLDPWD || HOME) : a[0], n = node(target);
      if (!n) fail('cd: ' + target + ': no such folder');
      if (n.type !== 'dir') fail('cd: ' + target + ': not a folder');
      env.OLDPWD = cwd; cwd = norm(target); drawPrompt(); return null;
    });
    def('ls', 'files', 'ls [-l] [-a] [path…]', 'List a folder.', function (a) {
      var fa = flags(a), paths = fa.a.length ? fa.a : ['.'];
      return paths.map(function (p) {
        var n = node(p); if (!n) fail('ls: ' + p + ': no such file or folder');
        if (n.type === 'file') return esc(p);
        var names = Object.keys(n.children).sort(function (x, y) { var dx = n.children[x].type === 'dir', dy = n.children[y].type === 'dir'; return dx === dy ? x.localeCompare(y) : dx ? -1 : 1; });
        if (fa.f.a) names = ['.', '..'].concat(names);
        var head = paths.length > 1 ? C.b(p + ':') + '\n' : '';
        var full = function (k) { return (norm(p) === '/' ? '' : norm(p)) + '/' + k; };
        if (fa.f.l) return head + names.map(function (k) {
          var c = n.children[k] || { type: 'dir' }, isD = c.type === 'dir', sz = isD ? Object.keys(c.children || {}).length + ' items' : read(c).length + ' B';
          var mode = isD ? 'drwx' : (c.ro ? '-r--' : '-rw-') + (c.exec ? 'x' : '-');
          var nm = isD ? C.blue(k + '/') : c.exec ? C.ok(k + '*') : esc(k);
          return C.dim(pad(mode, 6)) + pad(sz, 11) + C.dim(pad(c.ro ? 'system' : c.note ? 'notes' : 'you', 8)) + (isD && k !== '.' && k !== '..' ? '<button type="button" class="t-run" data-run="cd ' + esc(full(k)) + '">' + nm + '</button>' : nm);
        }).join('\n');
        return head + (names.map(function (k) {
          var c = n.children[k] || { type: 'dir' };
          if (c.type === 'dir') return k === '.' || k === '..' ? C.blue(k + '/') : '<button type="button" class="t-run" data-run="cd ' + esc(full(k)) + ' && ls">' + C.blue(k + '/') + '</button>';
          return '<button type="button" class="t-run" data-run="' + (c.exec ? 'open ' + c.exec : 'cat ' + esc(full(k))) + '">' + (c.exec ? C.ok(k + '*') : esc(k)) + '</button>';
        }).join('   ') || C.dim('(empty)'));
      }).join('\n\n');
    });
    CMD.dir = CMD.ls;
    def('tree', 'files', 'tree [path]', 'Show a folder as a tree.', function (a) {
      var start = a[0] || '.', n = node(start), lines = [C.blue(pretty(norm(start)))], count = { d: 0, f: 0 };
      if (!n || n.type !== 'dir') fail('tree: ' + start + ': not a folder');
      (function walk(d, pre, depth) {
        var ks = Object.keys(d.children).sort();
        ks.forEach(function (k, i) {
          var c = d.children[k], lastK = i === ks.length - 1;
          lines.push(C.dim(pre + (lastK ? '└── ' : '├── ')) + (c.type === 'dir' ? C.blue(k) : c.exec ? C.ok(k) : esc(k)));
          if (c.type === 'dir') { count.d++; if (depth < 5) walk(c, pre + (lastK ? '    ' : '│   '), depth + 1); } else count.f++;
        });
      })(n, '', 0);
      return lines.join('\n') + '\n\n' + C.dim(count.d + ' folders, ' + count.f + ' files');
    });
    def('cat', 'files', 'cat <file…>', 'Print files (or piped text).', function (a, cx) {
      if (!a.length) { if (cx.stdin != null) return esc(cx.stdin); fail('usage: cat <file>'); }
      return a.map(function (p) { var n = node(p); if (!n) fail('cat: ' + p + ': no such file'); if (n.type === 'dir') fail('cat: ' + p + ': is a folder'); return esc(read(n)).replace(/\n$/, ''); }).join('\n');
    }, { x: ['cat ~/priority.txt', 'cat ~/garage/civic.txt'] });
    def('head', 'files', 'head [-n N] [file]', 'First lines of a file or piped text.', function (a, cx) { return slice(a, cx, true); });
    def('tail', 'files', 'tail [-n N] [file]', 'Last lines of a file or piped text.', function (a, cx) { return slice(a, cx, false); });
    function srcText(a, cx, name) {
      if (a.length) { var n = node(a[0]); if (!n || n.type !== 'file') fail(name + ': ' + a[0] + ': no such file'); return read(n); }
      if (cx.stdin != null) return cx.stdin;
      fail(name + ': needs a file or piped input');
    }
    function slice(a, cx, head) {
      var n = 10, rest = [];
      for (var i = 0; i < a.length; i++) { if (a[i] === '-n') n = clampI(parseInt(a[++i], 10), 0, 9999); else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else rest.push(a[i]); }
      var ls = srcText(rest, cx, head ? 'head' : 'tail').replace(/\n$/, '').split('\n');
      return esc((head ? ls.slice(0, n) : ls.slice(-n)).join('\n'));
    }
    def('touch', 'files', 'touch <file>', 'Create an empty file.', function (a) { need(a, 1, 'touch <file>'); a.forEach(function (p) { if (!node(p)) writeFile(p, ''); }); return null; });
    def('mkdir', 'files', 'mkdir <folder>', 'Create a folder (in ~ or /tmp).', function (a) {
      need(a, 1, 'mkdir <folder>');
      a.forEach(function (p) {
        var q = norm(p); if (node(q)) fail('mkdir: ' + p + ': already exists');
        if (writable(q + '/x') !== 'user' && writable(q + '/x') !== 'tmp') fail('mkdir: ' + p + ': read-only location');
        overlay.dirs.push(q); saveOverlay();
      });
      refreshFS(); return null;
    });
    def('rm', 'files', 'rm [-r] <path…>', 'Delete files you made (and notes).', function (a) {
      var fa = flags(a); need(fa.a, 1, 'rm [-r] <path>');
      fa.a.forEach(function (p) { if (norm(p) === '/' || norm(p) === HOME) fail('rm: refusing to remove ' + p); removePath(p, fa.f.r || fa.f.R || fa.f.rf); });
      return null;
    });
    def('rmdir', 'files', 'rmdir <folder>', 'Delete an empty folder.', function (a) {
      need(a, 1, 'rmdir <folder>'); var n = node(a[0]);
      if (!n || n.type !== 'dir') fail('rmdir: ' + a[0] + ': not a folder');
      if (Object.keys(n.children).length) fail('rmdir: ' + a[0] + ': not empty');
      removePath(a[0], true); return null;
    });
    def('cp', 'files', 'cp <from> <to>', 'Copy a file.', function (a) {
      need(a, 2, 'cp <from> <to>'); var s = node(a[0]); if (!s || s.type !== 'file') fail('cp: ' + a[0] + ': no such file');
      var dst = node(a[1]) && node(a[1]).type === 'dir' ? norm(a[1]) + '/' + norm(a[0]).split('/').pop() : a[1];
      writeFile(dst, read(s)); return null;
    });
    def('mv', 'files', 'mv <from> <to>', 'Move or rename a file you made.', function (a) {
      need(a, 2, 'mv <from> <to>'); CMD.cp.fn(a); removePath(a[0], false); return null;
    });
    def('stat', 'files', 'stat <path>', 'Details about a file or folder.', function (a) {
      need(a, 1, 'stat <path>'); var n = node(a[0]); if (!n) fail('stat: ' + a[0] + ': no such file');
      return table([['path', norm(a[0])], ['type', n.type === 'dir' ? 'folder' : n.exec ? 'app launcher' : 'file'], ['size', n.type === 'dir' ? Object.keys(n.children).length + ' items' : read(n).length + ' bytes'], ['access', n.ro ? 'read-only (site data)' : n.note ? 'read/write (Quick Notes)' : 'read/write (this browser)']]);
    });
    def('find', 'files', 'find [path] -name <pattern>', 'Find files by name.', function (a) {
      var start = a[0] && a[0] !== '-name' ? a[0] : '.', pi = a.indexOf('-name'), pat = pi > -1 ? a[pi + 1] : '*';
      var re = new RegExp('^' + String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'), res = [];
      var n = node(start); if (!n) fail('find: ' + start + ': no such folder');
      (function walk(d, p) { Object.keys(d.children || {}).forEach(function (k) { var c = d.children[k], q = (p === '/' ? '' : p) + '/' + k; if (re.test(k)) res.push(q); if (c.type === 'dir') walk(c, q); }); })(n, norm(start));
      return res.length ? res.map(function (r) { return C.link(pretty(r), 'cat ' + r); }).join('\n') : C.dim('no matches');
    }, { noglob: true, x: ['find ~ -name "*.txt"', 'find / -name "*civic*"'] });
    def('grep', 'text', 'grep [-i] [-n] [-v] [-c] <pattern> [file…]', 'Search text in files or piped input.', function (a, cx) {
      var fa = flags(a); need(fa.a, 1, 'grep <pattern> [file]');
      var re; try { re = new RegExp(fa.a[0], fa.f.i ? 'i' : ''); } catch (e) { fail('grep: bad pattern'); }
      var sources = fa.a.length > 1 ? fa.a.slice(1).map(function (p) { var n = node(p); if (!n) fail('grep: ' + p + ': no such file'); if (n.type === 'dir') return null; return [p, read(n)]; }).filter(Boolean) : [[null, cx.stdin != null ? cx.stdin : fail('grep: needs a file or piped input')]];
      var hits = [], cnt = 0;
      sources.forEach(function (s) {
        s[1].split('\n').forEach(function (l, i) {
          if (re.test(l) !== !!fa.f.v && l !== '') { cnt++; if (!fa.f.c) hits.push((sources.length > 1 ? C.blue(s[0]) + C.dim(':') : '') + (fa.f.n ? C.dim((i + 1) + ':') : '') + (fa.f.v ? esc(l) : esc(l).replace(new RegExp('(' + fa.a[0].replace(/[&<>"']/g, '') + ')', fa.f.i ? 'gi' : 'g'), '<mark>$1</mark>'))); }
        });
      });
      if (fa.f.c) return String(cnt);
      if (!hits.length) fail('');
      return hits.join('\n');
    }, { noglob: true, x: ['help | grep -i calc', 'grep -n alternator ~/garage/civic.txt', 'cat ~/todo.txt | grep -v "\\[x\\]"'] });
    def('wc', 'text', 'wc [-l|-w|-c] [file]', 'Count lines, words and characters.', function (a, cx) {
      var fa = flags(a), t = srcText(fa.a, cx, 'wc'), l = t.replace(/\n$/, '').split('\n').length, w = (t.match(/\S+/g) || []).length, c = t.length;
      return fa.f.l ? String(l) : fa.f.w ? String(w) : fa.f.c ? String(c) : esc(lpad(l, 6) + lpad(w, 7) + lpad(c, 8) + (fa.a[0] ? ' ' + fa.a[0] : ''));
    });
    def('sort', 'text', 'sort [-r] [-n] [-t SEP] [-k N] [file]', 'Sort lines (optionally by field N, split on SEP).', function (a, cx) {
      var sep = null, key = 0, rest = [];
      for (var i = 0; i < a.length; i++) {
        var x = a[i], m;
        if ((m = /^-t(.+)$/.exec(x))) sep = m[1].replace(/^["']|["']$/g, ''); else if (x === '-t') sep = String(a[++i] || '').replace(/^["']|["']$/g, '');
        else if ((m = /^-k(\d+)/.exec(x))) key = +m[1]; else if (x === '-k') key = parseInt(a[++i], 10) || 0;
        else rest.push(x);
      }
      var fa = flags(rest), ls = srcText(fa.a, cx, 'sort').replace(/\n$/, '').split('\n');
      function k(line) { if (!key) return line; var f = sep != null ? line.split(sep) : line.trim().split(/\s+/); return f[key - 1] == null ? '' : f[key - 1]; }
      ls.sort(fa.f.n ? function (x, y) { return (parseFloat(k(x)) || 0) - (parseFloat(k(y)) || 0); } : function (x, y) { return k(x).localeCompare(k(y)); });
      if (fa.f.r) ls.reverse(); return esc(ls.join('\n'));
    });
    def('uniq', 'text', 'uniq [-c] [file]', 'Drop repeated adjacent lines.', function (a, cx) {
      var fa = flags(a), ls = srcText(fa.a, cx, 'uniq').replace(/\n$/, '').split('\n'), res = [];
      ls.forEach(function (l) { if (res.length && res[res.length - 1][0] === l) res[res.length - 1][1]++; else res.push([l, 1]); });
      return esc(res.map(function (r) { return fa.f.c ? lpad(r[1], 4) + ' ' + r[0] : r[0]; }).join('\n'));
    });
    def('rev', 'text', 'rev [file]', 'Reverse each line.', function (a, cx) { return esc(srcText(a, cx, 'rev').replace(/\n$/, '').split('\n').map(function (l) { return l.split('').reverse().join(''); }).join('\n')); });
    def('upper', 'text', 'upper [text]', 'UPPERCASE text or piped input.', function (a, cx) { return esc((a.length ? a.join(' ') : cx.stdin || '').toUpperCase()); });
    def('lower', 'text', 'lower [text]', 'lowercase text or piped input.', function (a, cx) { return esc((a.length ? a.join(' ') : cx.stdin || '').toLowerCase()); });
    def('nl', 'text', 'nl [file]', 'Number lines.', function (a, cx) { return srcText(a, cx, 'nl').replace(/\n$/, '').split('\n').map(function (l, i) { return C.dim(lpad(i + 1, 4) + '  ') + esc(l); }).join('\n'); });
    def('tee', 'text', 'tee <file>', 'Save piped text to a file and pass it on.', function (a, cx) { need(a, 1, 'tee <file>'); var t = cx.stdin || ''; writeFile(a[0], t); return esc(t); });
    def('edit', 'files', 'edit <file>', 'Edit a file in the built-in editor (also: nano).', function (a) { need(a, 1, 'edit <file>'); return editor(a[0]); }, { x: ['edit ~/shopping.txt', 'nano ~/notes/ideas.txt'] });
    CMD.nano = CMD.edit; CMD.vi = CMD.edit; CMD.vim = CMD.edit;

    /* built-in editor: covers the terminal, Ctrl+S saves, Esc quits */
    function editor(path) {
      var p = norm(path), n = node(p), w = writable(p);
      if (n && n.type === 'dir') fail('edit: ' + path + ': is a folder');
      var ed = document.createElement('div');
      ed.className = 'term-ed';
      ed.innerHTML = '<header><b>' + esc(pretty(p)) + '</b><span>' + (w ? 'Ctrl+S save · Esc close' : 'read-only · Esc close') + '</span></header><textarea spellcheck="false" aria-label="Edit ' + esc(pretty(p)) + '"' + (w ? '' : ' readonly') + '></textarea><footer data-st>' + (n ? read(n).length + ' bytes' : 'new file') + '</footer>';
      term.appendChild(ed);
      var ta = ed.querySelector('textarea'), st = ed.querySelector('[data-st]'), dirty = false;
      ta.value = n ? read(n) : '';
      ta.focus();
      return new Promise(function (resolve) {
        function close(saved) { ed.remove(); input.focus(); resolve(saved ? C.ok('saved ' + pretty(p)) : C.dim('closed ' + pretty(p) + (dirty ? ' (unsaved changes dropped)' : ''))); }
        ta.addEventListener('input', function () { dirty = true; st.textContent = ta.value.length + ' bytes · modified'; });
        ta.addEventListener('keydown', function (e) {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!w) { st.textContent = 'read-only'; return; } try { writeFile(p, ta.value); dirty = false; close(true); } catch (x) { st.textContent = x.message; } }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
          else if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; }
        });
      });
    }
