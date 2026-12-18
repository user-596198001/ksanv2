/* =====================================================================
   KLinux — a GNOME/Ubuntu-style desktop that runs in the browser.
   Floating windows (drag, snap, resize, maximise, minimise), a dock,
   Activities overview, app grid, quick settings, and working apps:
   Terminal, Files, Text Editor, Settings, System Monitor, Calculator,
   Web, plus the simulated security lab (netmap, CTF).
   Everything is saved in this browser under ksan.lx.* — separate from
   KSAN OS. The lab network 10.13.37.0/24 is fictional and in-page.
   ===================================================================== */
(function () {
  'use strict';
  var root = document.querySelector('[data-kl]'); if (!root) return;
  var $ = function (s, el) { return (el || root).querySelector(s); }, $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 200); }
  function store(k, v) { k = 'ksan.lx.' + k; try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  var subs = {}; function on(e, f) { (subs[e] = subs[e] || []).push(f); } function emit(e) { (subs[e] || []).forEach(function (f) { try { f(); } catch (x) { console.error(x); } }); }
  var t0 = Date.now();
  function uptime() { var s = Math.floor((Date.now() - t0) / 1000); return (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') + Math.floor(s % 3600 / 60) + 'm ' + (s % 60) + 's'; }
  var cur = 1;   /* single workspace; kept for the monitors */
  function note(t, kind) { var n = document.createElement('div'); n.className = 'kl-note ' + (kind || ''); n.textContent = t; $('[data-notes]').appendChild(n); setTimeout(function () { n.classList.add('out'); setTimeout(function () { n.remove(); }, 300); }, 3000); }
  /* ==== shared with the earlier blackbox build: simulated lab, CTF, lab commands, monitors ==== */
  /* ------------------------------------------------------------ lab world (fictional) */
  var NET = '10.13.37.';
  var HOSTS = [
    { ip: 1, name: 'gw-lab', role: 'gateway', os: 'router fw 4.2', ports: [[22, 'ssh', 'SSH-2.0-labssh_8.1'], [53, 'domain', 'lab resolver'], [80, 'http', 'lab gateway · status page']] },
    { ip: 10, name: 'fdr-01', role: 'flight data recorder (sim)', os: 'embedded rtos', ports: [[21, 'ftp', '220 fdr-01 FTP ready · anonymous read-only · see /pub/HINT'], [80, 'http', 'FDR download page']] },
    { ip: 21, name: 'acars-gw', role: 'datalink gateway (sim)', os: 'linux 5.x', ports: [[23, 'telnet', 'ACARS-GW maint console · motd: ZmxhZ3tiYW5uZXJzX3RlbGxfc3Rvcmllc30='], [8080, 'http-alt', 'message viewer']] },
    { ip: 42, name: 'hangar-cam', role: 'ip camera (sim)', os: 'camera fw 1.0', ports: [[80, 'http', 'cam web ui · default page'], [554, 'rtsp', 'RTSP/1.0 stream']] },
    { ip: 77, name: 'mx-db', role: 'maintenance records db (sim)', os: 'linux 6.x', ports: [[5432, 'postgresql', 'records db · auth required']] },
  ];
  function hostBy(x) { x = String(x || '').replace(NET, ''); return HOSTS.filter(function (h) { return String(h.ip) === x || h.name === x; })[0]; }

  /* flags are stored reversed + base64 so they are not readable at a glance */
  var CTF = [
    { id: 'hello', t: 'Boarding pass', pts: 10, d: 'Read the lab README.', hint: 'cat ~/lab/README.txt', f: 'fXhvYmtjYWxiX2VodF9vdF9lbW9jbGV3e2dhbGY=' },
    { id: 'b64', t: 'On the wire', pts: 20, d: 'Something Base64 was intercepted.', hint: 'cat ~/lab/intercept.txt | base64 -d', f: 'fW5vaXRweXJjbmVfdG9uX3NpXzQ2ZXNhYntnYWxm' },
    { id: 'rot', t: 'Squawk 7700', pts: 20, d: 'A rotated message from the tower.', hint: 'cat ~/lab/squawk.txt | rot13', f: 'fWduaWRpaF90b25fc2lfMzF0b3J7Z2FsZg==' },
    { id: 'recon', t: 'Recon', pts: 30, d: 'Map the training network, then read service banners.', hint: 'scan 10.13.37.0/24  then  banner 10.13.37.21 23', f: 'fXNlaXJvdHNfbGxldF9zcmVubmFie2dhbGY=' },
    { id: 'xor', t: 'Beacon', pts: 30, d: 'beacon.hex was XORed with a one-byte key. The key is the answer to life, in hex.', hint: 'cat ~/lab/beacon.hex | xor 2a', f: 'fWthZXdfc2lfcm94X2V0eWJfZW5ve2dhbGY=' },
    { id: 'sum', t: 'Checksum', pts: 20, d: 'Submit flag{first 8 hex chars of the SHA-256 of the word blackbox}.', hint: 'sha256 blackbox', f: null },
  ];
  function rev(s) { return s.split('').reverse().join(''); }
  function flagOf(c) { try { return rev(atob(c.f)); } catch (e) { return ''; } }
  var lab = Object.assign({ found: [], solved: {}, vpn: false }, store('lab') || {});
  function saveLab() { store('lab', lab); emit('lab'); }

  /* seed the lab files once */
  (function seed() {
    var vfs = store('ksan.vfs') || { files: {}, dirs: [] }, H = '/home/operator/lab/';
    if (vfs.files[H + 'README.txt']) return;
    vfs.dirs.push('/home/operator/lab');
    vfs.files[H + 'README.txt'] = 'BLACKBOX TRAINING LAB\n=====================\nEverything on 10.13.37.0/24 is simulated inside this page.\nNo packet ever leaves your browser.\n\n  lab up              bring up the lab tunnel (tun0)\n  scan <cidr|ip>      discover hosts / open ports (lab net only)\n  banner <ip> <port>  read a service banner\n  ctf                 list challenges · ctf submit <flag>\n  base64 -d · rot13 · caesar · xor · sha256 · unhex\n\nwarm-up flag: flag{welcome_to_the_blackbox}\n';
    vfs.files[H + 'intercept.txt'] = 'ZmxhZ3tiYXNlNjRfaXNfbm90X2VuY3J5cHRpb259\n';
    vfs.files[H + 'squawk.txt'] = 'synt{ebg13_vf_abg_uvqvat}\n';
    vfs.files[H + 'beacon.hex'] = (function () { var s = 'flag{one_byte_xor_is_weak}', o = []; for (var i = 0; i < s.length; i++) o.push(((s.charCodeAt(i) ^ 0x2a) + 256).toString(16).slice(-2)); return o.join(' '); })() + '\n';
    vfs.files[H + 'notes.md'] = '# field notes\n- recon first, then read banners\n- encoding is not encryption\n- write down every flag\n';
    store('ksan.vfs', vfs);
  })();

  var fps = 60, load = 0;
  /* PERF (audit #1): the frame meter used to run requestAnimationFrame for the whole session, waking the main thread
     60+ times a second even when idle or hidden. It now runs only while a window that shows it is open, and the tab is visible. */
  var meterUsers = 0, meterRaf = 0;
  function meterTick(t) { var m = meterTick; var dt = t - (m.last || t); m.last = t; m.acc = m.acc || []; if (dt > 0 && dt < 250) m.acc.push(dt); if (m.acc.length > 30) m.acc.shift(); if ((m.k = (m.k || 0) + 1) % 15 === 0 && m.acc.length) { var a = m.acc.reduce(function (x, y) { return x + y; }, 0) / m.acc.length; fps = Math.min(240, 1000 / a); load = Math.max(0, Math.min(1, (a - 8.3) / 25)); } meterRaf = meterUsers > 0 && !document.hidden ? requestAnimationFrame(meterTick) : 0; }
  function meterOn() { meterUsers++; if (!meterRaf && !document.hidden) { meterTick.last = 0; meterRaf = requestAnimationFrame(meterTick); } return function () { meterUsers = Math.max(0, meterUsers - 1); }; }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && meterUsers && !meterRaf) { meterTick.last = 0; meterRaf = requestAnimationFrame(meterTick); } });
  var batt = null; if (navigator.getBattery) navigator.getBattery().then(function (b) { batt = b; }).catch(function () {});
  function mem() { var m = performance.memory; return m ? Math.round(m.usedJSHeapSize / 1048576) + 'M' : document.getElementsByTagName('*').length + 'n'; }
  function labCommands(T) {
    var def = T.def, C = T.C, fail = T.fail, need = T.need, table = T.table;
    function inLab(x) { return x.indexOf(NET) === 0 || x === '10.13.37.0/24' || !!hostBy(x); }
    def('neofetch', 'system', 'neofetch', 'System summary.', function () {
      var logo = ['  ▄▄▄▄▄▄▄▄▄  ', '  █       █  ', '  █  ▄▄▄  █  ', '  █  ███  █  ', '  █       █  ', '  ▀▀▀▀▀▀▀▀▀  '];
      var info = [C.acc('operator@klinux'), C.dim('─────────────────'), C.dim('os      ') + 'KLinux 26.10 x86_64', C.dim('kernel  ') + 'browser · ' + T.esc(navigator.hardwareConcurrency || 4) + ' threads', C.dim('wm      ') + 'kshell (GNOME-style) · ' + wins.length + ' windows', C.dim('uptime  ') + T.esc(uptime()), C.dim('lab     ') + (lab.vpn ? C.ok('tun0 up') : C.warn('down · run `lab up`')), C.dim('ctf     ') + Object.keys(lab.solved).length + '/' + CTF.length + ' flags'];
      return logo.map(function (l, i) { return C.acc(l) + '  ' + (info[i] || ''); }).concat(info.slice(logo.length).map(function (x) { return ' '.repeat(15) + x; })).join('\n');
    });
    def('lab', 'security', 'lab [up|down|status|reset]', 'The simulated training network.', function (a) {
      var s = a[0] || 'status';
      if (s === 'up') { lab.vpn = true; saveLab(); note('tun0 up · ' + NET + '7'); return C.ok('tun0: connected to the blackbox training lab') + '\n' + C.dim('net ' + NET + '0/24 · you are ' + NET + '7 · try: scan ' + NET + '0/24'); }
      if (s === 'down') { lab.vpn = false; saveLab(); return C.warn('tun0 down'); }
      if (s === 'reset') { lab = { found: [], solved: {}, vpn: false }; saveLab(); return C.warn('lab progress cleared'); }
      return 'tunnel ' + (lab.vpn ? C.ok('up') : C.warn('down')) + C.dim(' · hosts found ') + lab.found.length + '/' + HOSTS.length + C.dim(' · flags ') + Object.keys(lab.solved).length + '/' + CTF.length;
    });
    def('scan', 'security', 'scan <10.13.37.0/24 | 10.13.37.x>', 'Simulated host/port discovery — training network only.', function (a, cx) {
      need(a, 1, 'scan 10.13.37.0/24'); var tgt = a[0];
      if (!inLab(tgt)) fail('scan: only the simulated lab network (' + NET + '0/24) can be scanned here');
      if (!lab.vpn) fail('scan: tunnel is down · run `lab up` first');
      var list = /\/24$/.test(tgt) ? HOSTS : [hostBy(tgt)].filter(Boolean); if (!list.length) return C.dim('host seems down (0 ports open)');
      var el = cx.live, lines = [C.dim('starting scan of ' + tgt + ' …')], i = 0;
      if (el) el.dataset.live = '1';
      return new Promise(function (res) {
        (function step() {
          if (i < list.length) {
            var h = list[i++]; if (lab.found.indexOf(h.ip) < 0) lab.found.push(h.ip);
            lines.push(C.acc(NET + h.ip) + '  ' + T.esc(h.name) + C.dim('  (' + h.role + ')'));
            h.ports.forEach(function (p) { lines.push('  ' + C.ok(T.pad(p[0] + '/tcp', 10)) + T.pad('open', 6) + T.esc(p[1])); });
            if (el) el.innerHTML = lines.join('\n'); setTimeout(step, still ? 0 : 160);
          } else { saveLab(); lines.push(C.dim('done: ' + list.length + ' host(s) up · ' + list.reduce(function (n, h) { return n + h.ports.length; }, 0) + ' open ports · see netmap')); if (el) el.innerHTML = lines.join('\n'); res(); }
        })();
      });
    });
    def('banner', 'security', 'banner <ip> <port>', 'Read a simulated service banner.', function (a) {
      need(a, 2, 'banner 10.13.37.21 23'); var h = hostBy(a[0]); if (!h || !inLab(a[0])) fail('banner: unknown lab host ' + a[0]);
      if (!lab.vpn) fail('banner: tunnel is down · `lab up`');
      var p = h.ports.filter(function (x) { return String(x[0]) === a[1]; })[0]; if (!p) fail('banner: ' + a[1] + '/tcp closed on ' + h.name);
      return C.dim('connected to ' + NET + h.ip + ':' + p[0] + '\n') + T.esc(p[2]);
    });
    def('xor', 'security', 'xor <keyhex> <hex bytes…>', 'XOR bytes with a one-byte key and show the text.', function (a, cx) {
      var src = a.length > 1 ? a.slice(1).join(' ') : (cx.stdin || ''); need([a[0], src].filter(Boolean), 2, 'xor 2a 4c 46 4b …');
      var k = parseInt(a[0], 16); if (!(k >= 0 && k < 256)) fail('xor: key must be one hex byte (00–ff)');
      var bytes = src.replace(/0x/g, '').match(/[0-9a-f]{2}/gi) || []; if (!bytes.length) fail('xor: no hex bytes found');
      return T.esc(bytes.map(function (b) { return String.fromCharCode(parseInt(b, 16) ^ k); }).join(''));
    });
    def('unhex', 'security', 'unhex <hex>', 'Hex bytes → text.', function (a, cx) { var s = a.join(' ') || cx.stdin || ''; var b = s.match(/[0-9a-f]{2}/gi) || []; return T.esc(b.map(function (x) { return String.fromCharCode(parseInt(x, 16)); }).join('')); });
    def('sha256', 'security', 'sha256 <text>', 'SHA-256 digest (Web Crypto).', function (a, cx) {
      var s = a.length ? a.join(' ') : String(cx.stdin || '').replace(/\n$/, '');
      if (!(window.crypto && crypto.subtle)) fail('sha256: Web Crypto needs https');
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
    });
    def('ctf', 'security', 'ctf [list|hint <n>|submit <flag>]', 'Training challenges for the blackbox lab.', function (a) {
      var s = a[0] || 'list';
      if (s === 'hint') { var c = CTF[(parseInt(a[1], 10) || 0) - 1]; if (!c) fail('ctf hint <1-' + CTF.length + '>'); return C.dim('hint ' + a[1] + ': ') + T.esc(c.hint); }
      if (s === 'submit') { need(a, 2, 'ctf submit flag{…}'); return check(a.slice(1).join(' ')).then(function (r) { return r ? C.ok('✓ correct · ' + r.t + ' +' + r.pts) : C.err('✗ not a flag we know'); }); }
      var score = CTF.reduce(function (n, c) { return n + (lab.solved[c.id] ? c.pts : 0); }, 0);
      return table(CTF.map(function (c, i) { return [String(i + 1), lab.solved[c.id] ? '✓' : '·', c.t, String(c.pts), c.d]; }), ['#', '', 'CHALLENGE', 'PTS', 'BRIEF']) + '\n' + C.dim('score ' + score + ' · ctf hint <n> · ctf submit flag{…}');
    });
  }
  function check(flag) {
    flag = String(flag || '').trim();
    var hit = CTF.filter(function (c) { return c.f && flagOf(c) === flag; })[0];
    var done = function (c) { if (!c) return null; if (!lab.solved[c.id]) { lab.solved[c.id] = Date.now(); saveLab(); note('⚑ ' + c.t + ' captured', 'ok'); if (Object.keys(lab.solved).length === CTF.length) setTimeout(function () { note('all flags captured · nice work', 'ok'); }, 600); } return c; };
    if (hit) return Promise.resolve(done(hit));
    if (!(window.crypto && crypto.subtle)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode('blackbox')).then(function (b) { var h = Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); return flag === 'flag{' + h.slice(0, 8) + '}' ? done(CTF[5]) : null; });
  }

  function mkTop(w) {
    var cores = Math.min(16, navigator.hardwareConcurrency || 4), hist = [], sel = 0, cpu = [];
    w.body.innerHTML = '<div class="lx-top" tabindex="0"><div class="lx-meters" data-m></div><div class="lx-sum" data-s></div><table><thead><tr><th>PID</th><th>USER</th><th>CPU%</th><th>MEM</th><th>TIME+</th><th>COMMAND</th></tr></thead><tbody data-p></tbody></table><footer><b>↑↓</b> select <b>k</b> kill <b>q</b> close</footer></div>';
    var box = $('.lx-top', w.body);
    function procs() {
      var base = [['1', 'root', 'init'], ['88', 'root', 'kwm --floating'], ['91', 'operator', 'kshell --panel --dock'], ['97', 'root', 'compositor']];
      return base.map(function (p, i) { return { pid: p[0], user: p[1], cmd: p[2], cpu: i === 1 ? load * 18 + Math.random() * 2 : Math.random() * 1.2, sys: true }; })
        .concat(wins.map(function (x) { return { pid: String(1000 + x.id), user: 'operator', cmd: ({ terminal: 'ksh', files: 'nautilus-ish', web: 'web --kiosk', editor: 'text-editor', settings: 'settings', monitor: 'system-monitor', calc: 'calculator', netmap: 'netmap', ctf: 'ctf-board' }[x.app] || x.app) + (x.min ? '  (minimised)' : ''), cpu: (x.app === 'web' ? 4 : x.app === 'monitor' ? 3 : 0.4) * (x.min ? 0.1 : 1) + Math.random() * 1.5 + load * 6, w: x }; }))
        .sort(function (a, b) { return b.cpu - a.cpu; });
    }
    function draw() {
      if (w.el.hidden) return;
      cpu = Array.apply(null, Array(cores)).map(function (_, i) { var v = (cpu[i] || 10) * .6 + (load * 70 + Math.random() * 25) * .4; return Math.max(1, Math.min(100, v)); });
      var bars = function (v, n) { var k = Math.max(0, Math.min(n, Math.round((v || 0) / 100 * n))); return '<span class="b">' + '|'.repeat(k) + '</span><span class="e">' + ' '.repeat(n - k) + '</span>'; };
      $('[data-m]', box).innerHTML = cpu.map(function (v, i) { return '<div><i>' + (i + 1) + '</i>[' + bars(v, 22) + '<em>' + v.toFixed(1) + '%</em>]</div>'; }).join('') + '<div class="mem"><i>Mem</i>[' + bars(performance.memory ? performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit * 100 * 4 : 30, 22) + '<em>' + mem() + '</em>]</div>';
      $('[data-s]', box).innerHTML = 'Tasks: <b>' + (wins.length + 4) + '</b> · Load: <b>' + (load * cores / 2).toFixed(2) + '</b> · Frames: <b>' + Math.round(fps) + '/s</b> · Uptime: <b>' + uptime() + '</b>';
      var P = procs(); sel = Math.min(sel, P.length - 1); w._P = P;
      $('[data-p]', box).innerHTML = P.map(function (p, i) { return '<tr class="' + (i === sel ? 'sel' : '') + (p.sys ? ' sys' : '') + '"><td>' + p.pid + '</td><td>' + p.user + '</td><td>' + p.cpu.toFixed(1) + '</td><td>' + (p.sys ? '0.4' : (1 + p.pid % 7 * 0.6).toFixed(1)) + '</td><td>0:' + String(Math.floor((Date.now() - t0) / 1000) % 60).padStart(2, '0') + '.' + String(p.pid % 97).padStart(2, '0') + '</td><td>' + esc(p.cmd) + '</td></tr>'; }).join('');
    }
    box.addEventListener('keydown', function (e) {
      if (e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { sel++; draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'k' || e.key === 'F9') { var p = w._P && w._P[sel]; if (p && p.w) { note('SIGTERM → ' + p.cmd.split(' ')[0]); close(p.w); } else if (p) note('permission denied: ' + p.cmd.split(' ')[0], 'bad'); }
      else if (e.key === 'q' || e.key === 'F10') close(w);
    });
    var off = meterOn(), t = setInterval(function () { if (!document.hidden && !(w.min)) draw(); }, 1000); draw(); w.stop = function () { clearInterval(t); off(); }; w.focus = function () { box.focus({ preventScroll: true }); };
  }

  function mkLab(w) {
    w.body.innerHTML = '<div class="lx-lab"><svg data-map viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-label="Lab network map"></svg><aside data-info></aside></div>';
    var pick = null;
    function draw() {
      var found = HOSTS.filter(function (h) { return lab.found.indexOf(h.ip) > -1; }), cx = 200, cy = 150;
      var s = '<defs><radialGradient id="lxg"><stop offset="0" stop-color="#3df5a7" stop-opacity=".18"/><stop offset="1" stop-color="#3df5a7" stop-opacity="0"/></radialGradient></defs>';
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="130" fill="url(#lxg)"/>' + [40, 80, 120].map(function (r) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="ring"/>'; }).join('');
      if (!still) s += '<g class="sweep"><path d="M' + cx + ' ' + cy + 'L' + cx + ' ' + (cy - 130) + 'A130 130 0 0 1 ' + (cx + 92) + ' ' + (cy - 92) + 'z"/></g>';
      var others = found.filter(function (h) { return h.ip !== 1; });
      others.forEach(function (h, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, others.length), x = cx + Math.cos(a) * 105, y = cy + Math.sin(a) * 95; h._x = x; h._y = y; s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x + '" y2="' + y + '" class="link"/>'; });
      s += '<g class="node me"><circle cx="' + (cx) + '" cy="' + (cy) + '" r="9"/><text x="' + cx + '" y="' + (cy + 24) + '">' + (lab.vpn ? 'you · .7' : 'offline') + '</text></g>';
      others.concat(found.filter(function (h) { return h.ip === 1; })).forEach(function (h) {
        var x = h.ip === 1 ? cx : h._x, y = h.ip === 1 ? cy - 44 : h._y;
        s += '<g class="node' + (pick === h.ip ? ' pick' : '') + '" data-h="' + h.ip + '" tabindex="0"><circle cx="' + x + '" cy="' + y + '" r="7"/><text x="' + x + '" y="' + (y - 12) + '">' + esc(h.name) + '</text><text class="ip" x="' + x + '" y="' + (y + 18) + '">.' + h.ip + '</text></g>';
      });
      if (!found.length) s += '<text x="' + cx + '" y="' + (cy + 60) + '" class="hint">' + (lab.vpn ? 'run: scan 10.13.37.0/24' : 'run: lab up') + '</text>';
      $('[data-map]', w.body).innerHTML = s;
      $$('[data-h]', w.body).forEach(function (g) { g.addEventListener('click', function () { pick = +g.dataset.h; draw(); }); });
      var h = HOSTS.filter(function (x) { return x.ip === pick; })[0];
      $('[data-info]', w.body).innerHTML = h ? '<b>' + esc(h.name) + '</b><span>' + NET + h.ip + '</span><em>' + esc(h.role) + '</em><small>' + esc(h.os) + '</small><ul>' + h.ports.map(function (p) { return '<li><i>' + p[0] + '/tcp</i>' + esc(p[1]) + '</li>'; }).join('') + '</ul><code>banner ' + NET + h.ip + ' ' + h.ports[0][0] + '</code>' :
        '<b>netmap</b><span>' + (lab.vpn ? 'tun0 · ' + NET + '0/24' : 'tunnel down') + '</span><em>' + found.length + '/' + HOSTS.length + ' hosts discovered</em><small>Everything here is simulated. Click a node for its ports.</small>';
    }
    on('lab', function () { if (w.el.isConnected) draw(); }); draw();
  }

  function mkCtf(w) {
    function draw() {
      var score = CTF.reduce(function (n, c) { return n + (lab.solved[c.id] ? c.pts : 0); }, 0), max = CTF.reduce(function (n, c) { return n + c.pts; }, 0);
      w.body.innerHTML = '<div class="lx-ctf"><header><b>' + score + '</b><span>/ ' + max + ' pts</span><i style="--p:' + (score / max * 100) + '%"></i></header><ol>' +
        CTF.map(function (c, i) { return '<li class="' + (lab.solved[c.id] ? 'ok' : '') + '"><span>' + (lab.solved[c.id] ? '⚑' : String(i + 1).padStart(2, '0')) + '</span><div><b>' + esc(c.t) + '</b><p>' + esc(c.d) + '</p></div><em>' + c.pts + '</em></li>'; }).join('') +
        '</ol><form data-f><input placeholder="flag{…}" maxlength="80" aria-label="Flag" autocomplete="off" spellcheck="false"><button>submit</button></form></div>';
      $('[data-f]', w.body).addEventListener('submit', function (e) { e.preventDefault(); var i = $('input', e.target), v = i.value; check(v).then(function (r) { if (!r) { i.classList.add('bad'); setTimeout(function () { i.classList.remove('bad'); }, 500); note('✗ not a flag we know', 'bad'); } else i.value = ''; }); });
      w.focus = function () { var i = $('input', w.body); if (i) i.focus({ preventScroll: true }); };
    }
    on('lab', function () { if (w.el.isConnected) draw(); }); draw();
  }


  /* ------------------------------------------------------------ settings */
  var ACCENTS = [['phosphor', '#39ff9c'], ['signal', '#3ad6ff'], ['orange', '#e95420'], ['bark', '#787859'], ['sage', '#657b69'], ['olive', '#4b8501'], ['viridian', '#03875b'], ['prussian', '#308280'], ['blue', '#0073e5'], ['purple', '#7764d8'], ['magenta', '#b34cb3'], ['red', '#da3450']];
  var WALLS = [['dusk', 'Grid'], ['aubergine', 'Aubergine'], ['ember', 'Ember'], ['slate', 'Slate'], ['dawn', 'Dawn']];
  var CFG = Object.assign({ dark: true, accent: 'phosphor', wall: 'dusk', dock: 'left', icon: 44, night: false, bright: 100, dnd: false }, store('settings') || {});
  if (!CFG.v5) { CFG.accent = 'phosphor'; CFG.dark = true; CFG.v5 = 1; }   /* hacker edition: move old installs to phosphor green once */
  function applyCfg() {
    root.dataset.style = CFG.dark ? 'dark' : 'light'; root.dataset.wall = CFG.wall; root.dataset.dock = CFG.dock;
    var a = ACCENTS.filter(function (x) { return x[0] === CFG.accent; })[0] || ACCENTS[0];
    root.style.setProperty('--acc', a[1]); root.style.setProperty('--icon', CFG.icon + 'px');
    root.classList.toggle('night', !!CFG.night); $('[data-dim]').style.opacity = String((100 - CFG.bright) / 100 * .85);
    store('settings', CFG); emit('cfg');
  }

  /* ------------------------------------------------------------ icons (original, Yaru-inspired) */
  var ICO = {
    files: '<rect x="6" y="14" width="52" height="40" rx="6" fill="#c7672c"/><path d="M6 20a6 6 0 0 1 6-6h14l5 5h21a6 6 0 0 1 6 6v3H6z" fill="#a14c1c"/><rect x="6" y="24" width="52" height="30" rx="6" fill="#f08c47"/><rect x="6" y="24" width="52" height="5" fill="#fff" opacity=".25"/>',
    terminal: '<rect x="6" y="8" width="52" height="48" rx="8" fill="#2c2c2c"/><rect x="6" y="8" width="52" height="10" rx="8" fill="#4a4a4a"/><path d="m16 30 8 6-8 6" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M28 44h14" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>',
    editor: '<rect x="12" y="6" width="40" height="52" rx="6" fill="#f4f4f4"/><rect x="12" y="6" width="40" height="10" rx="6" fill="var(--acc)"/><path d="M20 26h24M20 33h24M20 40h16" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/><path d="m40 48 12-12 4 4-12 12-6 2z" fill="#444"/>',
    settings: '<circle cx="32" cy="32" r="26" fill="#5d5d5d"/><circle cx="32" cy="32" r="26" fill="url(#klg)" opacity=".4"/><path d="M32 16l4 5 6-2 1 6 6 2-2 6 5 4-5 4 2 6-6 2-1 6-6-2-4 5-4-5-6 2-1-6-6-2 2-6-5-4 5-4-2-6 6-2 1-6 6 2z" fill="#e8e8e8"/><circle cx="32" cy="32" r="7" fill="#5d5d5d"/>',
    monitor: '<rect x="6" y="8" width="52" height="48" rx="8" fill="#f4f4f4"/><path d="M12 40l9-10 7 6 9-14 7 9 8-5" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 48h40" stroke="#bbb" stroke-width="2.5"/>',
    calc: '<rect x="10" y="6" width="44" height="52" rx="8" fill="#3d3d3d"/><rect x="16" y="12" width="32" height="12" rx="3" fill="#a5d6a7"/><g fill="#e8e8e8"><rect x="16" y="30" width="8" height="7" rx="2"/><rect x="28" y="30" width="8" height="7" rx="2"/><rect x="16" y="41" width="8" height="7" rx="2"/><rect x="28" y="41" width="8" height="7" rx="2"/></g><rect x="40" y="30" width="8" height="18" rx="2" fill="var(--acc)"/>',
    web: '<circle cx="32" cy="32" r="26" fill="#1e6fd9"/><circle cx="32" cy="32" r="26" fill="url(#klg)" opacity=".5"/><path d="M6 32h52M32 6c-9 8-9 44 0 52M32 6c9 8 9 44 0 52M11 19h42M11 45h42" fill="none" stroke="#cfe3ff" stroke-width="2.4"/>',
    netmap: '<rect x="6" y="6" width="52" height="52" rx="12" fill="#0b1a14"/><circle cx="32" cy="32" r="18" fill="none" stroke="#3df5a7" stroke-width="2" opacity=".5"/><circle cx="32" cy="32" r="9" fill="none" stroke="#3df5a7" stroke-width="2" opacity=".7"/><path d="M32 32 46 18" stroke="#3df5a7" stroke-width="3" stroke-linecap="round"/><circle cx="42" cy="40" r="3" fill="#3df5a7"/>',
    avdojo: '<rect x="6" y="6" width="52" height="52" rx="12" fill="#0b1f1a"/><path d="M32 14l4 14 14 4-14 4-4 14-4-14-14-4 14-4z" fill="none" stroke="#39ff9c" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="32" r="3" fill="#39ff9c"/>',
    dojo: '<rect x="6" y="6" width="52" height="52" rx="12" fill="#2a1b3d"/><path d="M14 40h36M18 40l4-14h20l4 14M24 26l8-8 8 8" stroke="#f5d0ff" stroke-width="3.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="32" cy="46" r="3" fill="var(--acc)"/>',
    ctf: '<rect x="6" y="6" width="52" height="52" rx="12" fill="#1b1b1f"/><path d="M20 50V14" stroke="#e8e8e8" stroke-width="3.5" stroke-linecap="round"/><path d="M21 15h22l-5 8 5 8H21z" fill="var(--acc)"/>',
    trash: '<path d="M16 18h32l-3 36a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" fill="#9aa0a6"/><rect x="12" y="12" width="40" height="7" rx="3" fill="#c4c8cc"/><rect x="26" y="7" width="12" height="6" rx="2" fill="#c4c8cc"/><path d="M26 26v22M32 26v22M38 26v22" stroke="#6f757b" stroke-width="2.5"/>',
    grid: '<g fill="currentColor"><circle cx="16" cy="16" r="5"/><circle cx="32" cy="16" r="5"/><circle cx="48" cy="16" r="5"/><circle cx="16" cy="32" r="5"/><circle cx="32" cy="32" r="5"/><circle cx="48" cy="32" r="5"/><circle cx="16" cy="48" r="5"/><circle cx="32" cy="48" r="5"/><circle cx="48" cy="48" r="5"/></g>',
    folder: '<path d="M4 16a5 5 0 0 1 5-5h14l5 5h27a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#c7672c"/><rect x="4" y="21" width="56" height="33" rx="5" fill="#f08c47"/>',
    file: '<path d="M14 4h26l12 12v42a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill="#f4f4f4" stroke="#c9c9c9"/><path d="M40 4v12h12" fill="#ddd"/><path d="M19 28h26M19 35h26M19 42h18" stroke="#b5b5b5" stroke-width="2.4" stroke-linecap="round"/>',
  };
  function icon(k, cls) { return '<svg class="' + (cls || 'ki') + '" viewBox="0 0 64 64" aria-hidden="true">' + (ICO[k] || ICO.file) + '</svg>'; }

  /* ------------------------------------------------------------ files (shared with the terminal) */
  var HOME = '/home/operator';
  /* PERF (audit #3): every Files/Editor call used to JSON.parse the whole shared filesystem from localStorage
     (it holds every file, so it grows to megabytes). Reads now come from one in-memory copy, refreshed when
     another tab or the terminal changes it. */
  var vfsCache = null;
  function vfs() { if (!vfsCache) vfsCache = Object.assign({ files: {}, dirs: [] }, store('ksan.vfs') || {}); return vfsCache; }
  function saveVfs(v) { vfsCache = v; store('ksan.vfs', v); emit('vfs'); }
  on('vfs', function () { vfsCache = null; });
  addEventListener('storage', function (e) { if (e.key === 'ksan.lx.ksan.vfs') { vfsCache = null; emit('vfs'); } });
  (function homeDirs() { var v = vfs(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos'].forEach(function (d) { if (v.dirs.indexOf(HOME + '/' + d) < 0) v.dirs.push(HOME + '/' + d); }); if (!v.files[HOME + '/Documents/welcome.txt']) v.files[HOME + '/Documents/welcome.txt'] = 'Welcome to KLinux.\n\nThis machine lives in your browser. Files you make here are saved on this device.\nTry the terminal (Ctrl+Alt+T), or open the lab folder.\n'; store('ksan.vfs', v); })();
  [window.KLDojo, window.KLAvDojo].reduce(function (p, d) { return d ? p.then(function () { return d.seed(vfs, saveVfs); }) : p; }, Promise.resolve());
  var FS = {
    ls: function (dir) {
      var v = vfs(), out = {}, pre = dir === '/' ? '/' : dir + '/';
      v.dirs.forEach(function (d) { if (d.indexOf(pre) === 0) { var n = d.slice(pre.length).split('/')[0]; if (n) out[n] = { name: n, dir: true, path: pre + n }; } });
      Object.keys(v.files).forEach(function (f) { if (f.indexOf(pre) !== 0) return; var rest = f.slice(pre.length).split('/'); if (rest.length > 1) out[rest[0]] = out[rest[0]] || { name: rest[0], dir: true, path: pre + rest[0] }; else out[rest[0]] = { name: rest[0], dir: false, path: f, size: String(v.files[f]).length }; });
      return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return (b.dir - a.dir) || a.name.localeCompare(b.name); });
    },
    read: function (p) { var v = vfs().files[p]; return v == null ? null : String(v); },
    write: function (p, c) { var v = vfs(); v.files[p] = String(c).slice(0, 200000); saveVfs(v); },
    mkdir: function (p) { var v = vfs(); if (v.dirs.indexOf(p) < 0) v.dirs.push(p); saveVfs(v); },
    rm: function (p) { var v = vfs(), T = store('trash') || []; Object.keys(v.files).forEach(function (f) { if (f === p || f.indexOf(p + '/') === 0) { T.push({ path: f, content: v.files[f], t: Date.now() }); delete v.files[f]; } }); v.dirs = v.dirs.filter(function (d) { return d !== p && d.indexOf(p + '/') !== 0; }); store('trash', T.slice(-200)); saveVfs(v); },
    mv: function (a, b) { var v = vfs(); Object.keys(v.files).forEach(function (f) { if (f === a || f.indexOf(a + '/') === 0) { v.files[b + f.slice(a.length)] = v.files[f]; delete v.files[f]; } }); v.dirs = v.dirs.map(function (d) { return d === a || d.indexOf(a + '/') === 0 ? b + d.slice(a.length) : d; }); saveVfs(v); },
    exists: function (p) { var v = vfs(); return v.files[p] != null || v.dirs.indexOf(p) > -1 || Object.keys(v.files).some(function (f) { return f.indexOf(p + '/') === 0; }); },
  };
  function fmtSize(n) { return n < 1024 ? n + ' bytes' : (n / 1024).toFixed(1) + ' kB'; }

  /* ------------------------------------------------------------ window manager */
  var desk = $('[data-desk]'), wins = [], seq = 0, zTop = 10;
  var APPS = {
    files: { title: 'Files', make: mkFiles, w: 860, h: 540 },
    terminal: { title: 'Terminal', make: mkTerm, w: 760, h: 480 },
    web: { title: 'Web', make: mkWeb, w: 1000, h: 640 },
    editor: { title: 'Text Editor', make: mkEditor, w: 720, h: 520 },
    settings: { title: 'Settings', make: mkSettings, w: 860, h: 580 },
    monitor: { title: 'System Monitor', make: mkMonitor, w: 780, h: 540 },
    calc: { title: 'Calculator', make: mkCalc, w: 340, h: 500, fixed: true },
    netmap: { title: 'Netmap', make: mkNetmap, w: 760, h: 480 },
    ctf: { title: 'CTF', make: mkCtfApp, w: 520, h: 560 },
    dojo: { title: 'Cyber Dojo', make: function (w) { mkDojo(w, window.KLDojo); }, w: 1060, h: 700 },
    avdojo: { title: 'Avionics Dojo', make: function (w) { mkDojo(w, window.KLAvDojo); }, w: 1060, h: 700 },
  };
  var DOCK = ['files', 'terminal', 'avdojo', 'dojo', 'web', 'editor', 'netmap', 'ctf', 'monitor', 'settings'];
  function mkDojo(w, D) {
    if (!D) { w.body.innerHTML = '<p class="kl-pad">klinux-dojo.js failed to load.</p>'; return; }
    var app = D.mount(w.body, { vfs: function () { return vfs(); }, openTerminal: function () { open('terminal'); }, note: note });
    w.stop = app.stop;
  }
  function area() { var r = desk.getBoundingClientRect(); var dl = CFG.dock === 'left' && innerWidth > 700 ? 76 : 0, db = CFG.dock === 'bottom' || innerWidth <= 700 ? 74 : 0; return { x: dl, y: 0, w: r.width - dl, h: r.height - db }; }
  function open(app, opt) {
    var A = APPS[app]; if (!A) return null; opt = opt || {};
    if (A.single) { var ex = wins.filter(function (w) { return w.app === app; })[0]; if (ex) { restore(ex); return ex; } }
    var w = { id: ++seq, app: app, ws: 1, title: opt.title || A.title };
    w.el = document.createElement('section'); w.el.className = 'kw'; w.el.dataset.app = app; w.el.setAttribute('role', 'dialog'); w.el.setAttribute('aria-label', A.title);
    w.el.innerHTML = '<header class="kw-h"><div class="kw-hl"></div><b class="kw-t"></b><div class="kw-hr"></div><div class="kw-ctl"><button type="button" data-mi aria-label="Minimise"><svg viewBox="0 0 16 16"><path d="M4 8h8"/></svg></button><button type="button" data-ma aria-label="Maximise"><svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1"/></svg></button><button type="button" data-cl aria-label="Close"><svg viewBox="0 0 16 16"><path d="m5 5 6 6m0-6-6 6"/></svg></button></div></header><div class="kw-b"></div><i class="kw-rs" aria-hidden="true"></i>';
    w.body = $('.kw-b', w.el); w.hl = $('.kw-hl', w.el); w.hr = $('.kw-hr', w.el); w.tEl = $('.kw-t', w.el);
    w.setTitle = function (t) { w.title = t; w.tEl.textContent = t; dock(); };
    var a = area(), n = wins.length, ww = Math.min(A.w, a.w - 40), hh = Math.min(A.h, a.h - 30);
    Object.assign(w.el.style, { left: (a.x + Math.max(10, (a.w - ww) / 2 + (n % 6) * 26 - 60)) + 'px', top: Math.max(8, (a.h - hh) / 2 + (n % 6) * 24 - 40) + 'px', width: ww + 'px', height: hh + 'px' });
    desk.appendChild(w.el); wins.push(w);
    w.setTitle(w.title);
    $('[data-mi]', w.el).addEventListener('click', function () { minimise(w); });
    $('[data-ma]', w.el).addEventListener('click', function () { toggleMax(w); });
    $('[data-cl]', w.el).addEventListener('click', function () { close(w); });
    w.el.addEventListener('pointerdown', function () { focus(w); }, true);
    drag(w); resize(w);
    if (!still) { w.el.classList.add('born'); setTimeout(function () { w.el.classList.remove('born'); }, 240); }
    try { A.make(w, opt); } catch (e) { console.error(e); w.body.innerHTML = '<p class="kl-pad">This app failed to start: ' + esc(e.message) + '</p>'; }
    if (innerWidth <= 700) toggleMax(w, true);
    focus(w); emit('tile'); return w;
  }
  function close(w) { w = w || focused(); if (!w) return; if (w.beforeClose && w.beforeClose() === false) return; if (w.stop) w.stop(); w.el.classList.add('closing'); setTimeout(function () { w.el.remove(); }, still ? 0 : 140); wins = wins.filter(function (x) { return x !== w; }); var f = wins.filter(function (x) { return !x.min; }).sort(function (a, b) { return b.z - a.z; })[0]; if (f) focus(f); else dock(); emit('tile'); }
  function focused() { return wins.filter(function (w) { return w.el.classList.contains('on') && !w.min; })[0] || null; }
  function focus(w) { if (!w) return; if (w.min) restore(w); w.z = ++zTop; w.el.style.zIndex = w.z; wins.forEach(function (x) { x.el.classList.toggle('on', x === w); }); $('[data-ftitle]').textContent = w.title; if (w.focus) setTimeout(w.focus, 0); dock(); }
  function minimise(w) { w.min = true; w.el.classList.add('min'); w.el.classList.remove('on'); $('[data-ftitle]').textContent = ''; dock(); }
  function restore(w) { w.min = false; w.el.classList.remove('min'); focus(w); }
  function setRect(w, r) { Object.assign(w.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }
  function rectOf(w) { return { x: w.el.offsetLeft, y: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight }; }
  function toggleMax(w, force) { if (w.max && !force) { w.max = false; w.el.classList.remove('max'); if (w.prev) setRect(w, w.prev); } else { if (!w.max) w.prev = rectOf(w); w.max = true; w.el.classList.add('max'); var a = area(); setRect(w, { x: a.x, y: 0, w: a.w, h: a.h }); } emit('tile'); }
  function snap(w, side) { if (!w.max && !w.snapped) w.prev = rectOf(w); var a = area(); w.max = false; w.el.classList.remove('max'); w.snapped = side; setRect(w, { x: a.x + (side === 'right' ? a.w / 2 : 0), y: 0, w: a.w / 2, h: a.h }); emit('tile'); }
  function drag(w) {
    var h = $('.kw-h', w.el), d = null, hint = $('[data-snap]');
    h.addEventListener('dblclick', function (e) { if (!e.target.closest('button,input')) toggleMax(w); });
    h.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button,input,select,a') || innerWidth <= 700) return;
      d = { x: e.clientX, y: e.clientY, r: rectOf(w), moved: false, a: area() }; h.setPointerCapture(e.pointerId);
    });
    /* PERF (audit #2): moving a window used to write left/top on every pointermove (a layout + paint per event, often
       several per frame). Now moves are coalesced to one per frame and applied as a GPU transform; left/top are
       written once on release. */
    var pend = null, raf = 0;
    h.addEventListener('pointermove', function (e) { if (!d) return; pend = e; if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (pend && d) move(pend); }); });
    function move(e) {
      var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!d.moved && (w.max || w.snapped)) { var pr = w.prev || d.r; w.max = false; w.snapped = null; w.el.classList.remove('max'); d.r = { x: e.clientX - pr.w / 2, y: d.r.y, w: pr.w, h: pr.h }; setRect(w, d.r); }
      d.moved = true; w.el.classList.add('dragging');
      var a = d.a, nx = d.r.x + dx, ny = Math.max(0, d.r.y + dy); d.nx = nx; d.ny = ny; w.el.style.transform = 'translate3d(' + (nx - d.r.x) + 'px,' + (ny - d.r.y) + 'px,0)';
      var zone = e.clientX <= a.x + 6 ? 'left' : e.clientX >= innerWidth - 6 ? 'right' : e.clientY <= 34 ? 'max' : '';
      d.zone = zone; hint.className = 'kl-snap ' + zone; hint.hidden = !zone;
      if (zone && zone !== d.lastZone) setRect({ el: hint }, zone === 'max' ? { x: a.x + 6, y: 6, w: a.w - 12, h: a.h - 12 } : { x: a.x + (zone === 'right' ? a.w / 2 : 0) + 6, y: 6, w: a.w / 2 - 12, h: a.h - 12 }); d.lastZone = zone;
    }
    h.addEventListener('pointerup', function () { if (!d) return; var z = d.zone; if (d.moved && d.nx != null) { w.el.style.transform = ''; w.el.style.left = d.nx + 'px'; w.el.style.top = d.ny + 'px'; } d = null; pend = null; hint.hidden = true; w.el.classList.remove('dragging'); if (z === 'max') toggleMax(w, true); else if (z) snap(w, z); emit('tile'); });
  }
  function resize(w) {
    var g = $('.kw-rs', w.el), d = null;
    g.addEventListener('pointerdown', function (e) { if (APPS[w.app].fixed) return; e.stopPropagation(); d = { x: e.clientX, y: e.clientY, r: rectOf(w) }; g.setPointerCapture(e.pointerId); });
    var rp = null, rr = 0;
    g.addEventListener('pointermove', function (e) { if (!d) return; rp = e; if (rr) return; rr = requestAnimationFrame(function () { rr = 0; if (!d || !rp) return; w.max = false; w.el.classList.remove('max'); w.el.style.width = Math.max(300, d.r.w + rp.clientX - d.x) + 'px'; w.el.style.height = Math.max(200, d.r.h + rp.clientY - d.y) + 'px'; }); });
    g.addEventListener('pointerup', function () { d = null; emit('tile'); });
  }
  /* PERF (audit #5): one re-tile per frame instead of one per resize event */
  var rsz = 0; addEventListener('resize', function () { if (rsz) return; rsz = requestAnimationFrame(function () { rsz = 0; wins.forEach(function (w) { if (w.max) toggleMax(w, true); else if (w.snapped) snap(w, w.snapped); }); }); });

  /* ------------------------------------------------------------ dock */
  function dock() {
    var el = $('[data-dockl]'), ids = DOCK.concat(wins.map(function (w) { return w.app; }).filter(function (a, i, l) { return DOCK.indexOf(a) < 0 && l.indexOf(a) === i; }));
    el.innerHTML = ids.map(function (id) { var n = wins.filter(function (w) { return w.app === id; }), f = focused(); return '<button type="button" class="kd-i' + (n.length ? ' run' : '') + (f && f.app === id ? ' cur' : '') + '" data-dk="' + id + '" title="' + esc(APPS[id].title) + '" aria-label="' + esc(APPS[id].title) + '">' + icon(id) + '<span class="kd-dots">' + n.slice(0, 3).map(function () { return '<i></i>'; }).join('') + '</span></button>'; }).join('');
    $$('[data-dk]', el).forEach(function (b) {
      b.addEventListener('click', function () { var id = b.dataset.dk, n = wins.filter(function (w) { return w.app === id; }); if (!n.length) return open(id); var f = focused(); if (f && f.app === id && n.length === 1) return minimise(f); var next = n.sort(function (a, c) { return (a.z || 0) - (c.z || 0); })[0]; focus(next); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); menu(e.clientX, e.clientY, [['New window', function () { open(b.dataset.dk); }]].concat(wins.some(function (w) { return w.app === b.dataset.dk; }) ? [['Quit', function () { wins.filter(function (w) { return w.app === b.dataset.dk; }).forEach(function (w) { close(w); }); }]] : [])); });
    });
    var f = focused(); $('[data-ftitle]').textContent = f ? f.title : '';
  }
  function menu(x, y, items) {
    var m = $('[data-menu]'); m.innerHTML = items.map(function (it, i) { return it === '-' ? '<hr>' : '<button type="button" data-mi="' + i + '"' + (it[2] ? ' class="danger"' : '') + '>' + esc(it[0]) + '</button>'; }).join('');
    m.hidden = false; m.style.left = Math.min(x, innerWidth - 210) + 'px'; m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px';
    $$('[data-mi]', m).forEach(function (b) { b.addEventListener('click', function () { m.hidden = true; items[+b.dataset.mi][1](); }); });
  }
  document.addEventListener('pointerdown', function (e) { var m = $('[data-menu]'); if (!m.hidden && !m.contains(e.target)) m.hidden = true; var p = $$('[data-pop]').filter(function (x) { return !x.hidden && !x.contains(e.target) && !e.target.closest('[data-popbtn]'); }); p.forEach(function (x) { x.hidden = true; }); });

  /* ------------------------------------------------------------ activities overview + app grid */
  var ov = false;
  function overview(onOff, grid) {
    ov = onOff === undefined ? !ov : onOff; root.classList.toggle('ov', ov); root.classList.toggle('grid', ov && !!grid);
    var q = $('[data-ovq]');
    if (ov) {
      var vis = wins.filter(function (w) { return !w.min; }), a = area(), n = vis.length, cols = Math.ceil(Math.sqrt(n || 1)), rows = Math.ceil(n / cols), top = 90, cw = (a.w - 80) / cols, rh = (a.h - top - 60) / rows;
      vis.forEach(function (w, i) { var r = rectOf(w), c = i % cols, ro = Math.floor(i / cols), s = Math.min(.92, (cw - 30) / r.w, (rh - 40) / r.h), cx = a.x + 40 + c * cw + cw / 2, cy = top + ro * rh + rh / 2; w.el.style.transform = 'translate(' + (cx - (r.x + r.w / 2)) + 'px,' + (cy - (r.y + r.h / 2)) + 'px) scale(' + s + ')'; w.el.dataset.label = w.title; });
      q.value = ''; drawGrid(''); setTimeout(function () { q.focus(); }, 50);
    } else { wins.forEach(function (w) { w.el.style.transform = ''; }); q.blur(); }
  }
  function drawGrid(f) {
    f = f.toLowerCase();
    var ids = Object.keys(APPS).filter(function (k) { return !f || (APPS[k].title + ' ' + k).toLowerCase().indexOf(f) > -1; });
    var pages = PAGES.filter(function (p) { return f && p[1].toLowerCase().indexOf(f) > -1; });
    $('[data-grid]').innerHTML = ids.map(function (k) { return '<button type="button" data-ga="' + k + '">' + icon(k) + '<span>' + esc(APPS[k].title) + '</span></button>'; }).join('') + pages.map(function (p) { return '<button type="button" data-gp="' + p[2] + '">' + icon('web') + '<span>' + esc(p[1]) + '</span></button>'; }).join('');
    $$('[data-ga]').forEach(function (b) { b.addEventListener('click', function () { overview(false); open(b.dataset.ga); }); });
    $$('[data-gp]').forEach(function (b) { b.addEventListener('click', function () { overview(false); open('web', { url: b.dataset.gp }); }); });
    root.classList.toggle('searching', !!f);
  }
  $('[data-ovq]').addEventListener('input', function () { drawGrid(this.value.trim()); });
  $('[data-ovq]').addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = $('[data-grid] button'); if (b) b.click(); } else if (e.key === 'Escape') overview(false); });
  desk.addEventListener('click', function (e) { if (!ov) return; var w = wins.filter(function (x) { return x.el.contains(e.target); })[0]; if (w) { e.stopPropagation(); e.preventDefault(); overview(false); focus(w); } else if (e.target === desk) overview(false); }, true);
  $('[data-act]').addEventListener('click', function () { overview(); });
  $('[data-apps]').addEventListener('click', function () { overview(!(ov && root.classList.contains('grid')), true); });

  /* ------------------------------------------------------------ top bar: clock, calendar, quick settings */
  var PAGES = [['os', 'KSAN OS', 'os.html'], ['academics', 'Academics', 'academics.html'], ['garage', 'Garage', 'garage.html'], ['desktop', 'KSAN Desktop', 'desktop.html'], ['journal', 'Journal', 'journal.html'], ['projects', 'Projects', 'projects.html'], ['chess', 'Chess', 'chess.html']];
  function clock() { var d = new Date(); $('[data-clock]').textContent = d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' }) + '  ' + d.toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false }); }
  setInterval(clock, 5000); clock();
  function calendar(off) {
    var now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + (off || 0), 1), first = (d.getDay() + 6) % 7, days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), h = '';
    for (var i = 0; i < first; i++) h += '<span></span>';
    for (var k = 1; k <= days; k++) h += '<span class="' + (!off && k === now.getDate() ? 'today' : '') + '">' + k + '</span>';
    var p = $('[data-calp]'); p.innerHTML = '<div class="kc-h"><b>' + now.toLocaleDateString('en-CA', { weekday: 'long' }) + '</b><span>' + now.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }) + '</span></div><div class="kc-m"><button type="button" data-cm="-1">‹</button><b>' + d.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' }) + '</b><button type="button" data-cm="1">›</button></div><div class="kc-g"><i>M</i><i>T</i><i>W</i><i>T</i><i>F</i><i>S</i><i>S</i>' + h + '</div><p class="kc-n">No notifications</p>';
    $$('[data-cm]', p).forEach(function (b) { b.addEventListener('click', function () { calendar((off || 0) + +b.dataset.cm); }); });
  }
  $('[data-clock]').addEventListener('click', function () { var p = $('[data-calp]'); p.hidden = !p.hidden; if (!p.hidden) calendar(0); });
  function quick() {
    var p = $('[data-qs]');
    p.innerHTML = '<div class="qs-sl"><span>☀</span><input type="range" min="30" max="100" value="' + CFG.bright + '" data-br aria-label="Brightness"></div>' +
      '<div class="qs-t">' + [['vpn', 'Lab VPN', lab.vpn, 'tun0 · 10.13.37.7'], ['dark', 'Dark Style', CFG.dark], ['night', 'Night Light', CFG.night], ['dnd', 'Do Not Disturb', CFG.dnd]].map(function (t) { return '<button type="button" data-qt="' + t[0] + '" class="' + (t[2] ? 'on' : '') + '"><b>' + t[1] + '</b><small>' + (t[3] && t[2] ? t[3] : t[2] ? 'On' : 'Off') + '</small></button>'; }).join('') + '</div>' +
      '<div class="qs-b"><button type="button" data-qb="settings">⚙ Settings</button><button type="button" data-qb="lock">🔒 Lock</button><button type="button" data-qb="out">⏻ Log out</button></div>';
    $('[data-br]', p).addEventListener('input', function () { CFG.bright = +this.value; applyCfg(); });
    $$('[data-qt]', p).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.qt; if (k === 'vpn') { lab.vpn = !lab.vpn; saveLab(); note(lab.vpn ? 'Lab VPN connected · 10.13.37.7' : 'Lab VPN disconnected'); } else { CFG[k] = !CFG[k]; applyCfg(); } quick(); tray(); }); });
    $$('[data-qb]', p).forEach(function (b) { b.addEventListener('click', function () { p.hidden = true; var k = b.dataset.qb; if (k === 'settings') open('settings'); else if (k === 'lock') lock(); else location.href = 'desktop.html'; }); });
  }
  $('[data-tray]').addEventListener('click', function () { var p = $('[data-qs]'); p.hidden = !p.hidden; if (!p.hidden) quick(); });
  var batt = null; if (navigator.getBattery) navigator.getBattery().then(function (b) { batt = b; tray(); }).catch(function () {});
  function tray() { $('[data-trayt]').innerHTML = (lab.vpn ? '<i class="vpn">VPN</i>' : '') + '<svg viewBox="0 0 16 16"><path d="M1.5 6a9.5 9.5 0 0 1 13 0M4 8.6a6 6 0 0 1 8 0M6.5 11.2a2.5 2.5 0 0 1 3 0"/><circle cx="8" cy="13.4" r=".9"/></svg>' + (navigator.onLine ? '' : '!') + '<svg viewBox="0 0 16 16"><path d="M2 6h3l4-3v10L5 10H2z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/></svg>' + (batt ? '<span>' + Math.round(batt.level * 100) + '%</span>' : '') + '<svg viewBox="0 0 16 16"><path d="M8 2v6"/><path d="M4.5 4.5a5 5 0 1 0 7 0"/></svg>'; }
  tray(); addEventListener('online', tray); addEventListener('offline', tray);

  /* ------------------------------------------------------------ lock */
  function lock() {
    var l = $('[data-lock]'); l.hidden = false; var up = function () { var d = new Date(); $('[data-lt]', l).textContent = d.toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false }); $('[data-ld]', l).textContent = d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' }); }; up(); var t = setInterval(up, 10000);
    var stage = 0, go = function (e) { if (e.type === 'keydown' && /^(Shift|Control|Alt|Meta|Tab)$/.test(e.key)) return; if (!stage) { stage = 1; l.classList.add('auth'); setTimeout(function () { var i = $('input', l); i.value = ''; i.focus(); }, 50); return; } };
    $('form', l).onsubmit = function (e) { e.preventDefault(); clearInterval(t); l.hidden = true; l.classList.remove('auth'); removeEventListener('keydown', go, true); l.removeEventListener('click', go); };
    setTimeout(function () { addEventListener('keydown', go, true); l.addEventListener('click', go); }, 50);
  }

  /* ------------------------------------------------------------ apps */
  function hbtn(txt, title, attr) { return '<button type="button" class="kh-b" title="' + esc(title) + '" aria-label="' + esc(title) + '" ' + (attr || '') + '>' + txt + '</button>'; }

  /* Terminal: the shared ksh, with the lab commands added */
  function mkTerm(w, o) {
    if (!window.KSANTerminal) { w.body.innerHTML = '<p class="kl-pad">terminal.js failed to load.</p>'; return; }
    w.hr.innerHTML = hbtn('+', 'New window', 'data-nt'); $('[data-nt]', w.hr).addEventListener('click', function () { open('terminal'); });
    var W = {}; function syncW() { Object.keys(W).forEach(function (k) { delete W[k]; }); wins.forEach(function (x) { if (!W[x.app]) W[x.app] = { el: x.el }; x.el.dataset.ws = 1; }); }
    on('tile', syncW); syncW();
    var notes = store('notes') || [{ id: 'n1', title: 'readme', body: 'Scratch notes for this machine.', t: Date.now() }];
    var api = {
      D: { projects: [], milestones: [], maxims: ['Recon first.', 'Encoding is not encryption.', 'Measure twice, cut once.'] },
      S: { accent: CFG.accent, wallpaper: CFG.wall, theme: CFG.dark ? 'dark' : 'light' }, APPS: (function () { var o = {}; Object.keys(APPS).forEach(function (k) { o[k] = { title: APPS[k].title }; }); return o; })(),
      W: W, ACH: [], ACCENTS: ACCENTS.map(function (a) { return [a[0], a[1], a[0]]; }), WALLS: WALLS, PHON: ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'], WMO: {},
      esc: esc, clean: clean, store: store, on: on, emit: emit, syncVfs: true,
      fmt: function (v) { return esc(v).replace(/~([^~]{1,40})~/g, '<span class="ov">$1</span>'); },
      openApp: function (id) { if (APPS[id]) { open(id); return true; } var p = PAGES.filter(function (x) { return x[0] === id; })[0]; if (p) { open('web', { url: p[2] }); return true; } note('No such application: ' + id); return null; },
      closeWin: function (id) { var x = wins.filter(function (v) { return v.app === id; })[0]; if (x) close(x); }, focusWin: function (id) { var x = wins.filter(function (v) { return v.app === id; })[0]; if (x) focus(x); }, cascade: function () {},
      projectWindow: function () {}, phasePct: function () { return 0; }, saveSettings: function () {}, setTheme: function (t) { CFG.dark = t !== 'light'; applyCfg(); }, theme: function () { return CFG.dark ? 'dark' : 'light'; },
      notify: function (t, b) { note(String(t || '') + (b ? ' · ' + b : '')); }, award: function () {},
      setWs: function () {}, curWs: function () { return 1; }, lock: function () { lock(); }, overview: function () { overview(true); },
      uptime: uptime, tasks: function () { return []; }, setTasks: function () {}, notes: function () { return notes; }, setNotes: function (n) { notes = n; store('notes', n); emit('notes'); },
      events: function () { return []; }, addEvent: function () {}, counts: function () { return []; }, addCountdown: function () {}, notifs: function () { return []; }, got: function () { return {}; }, stats: function () { return { cmds: 0, apps: {} }; }, bumpCmd: function () {},
      wx: function () { return {}; }, fetchWeather: function () {}, cfg: function () { return {}; }, garage: function () { return []; },
      extend: function (T) { labCommands(T); if (window.KLDojo) window.KLDojo.commands(T); if (window.KLAvDojo) window.KLAvDojo.commands(T); T.def('xdg-open', 'system', 'xdg-open <file|app>', 'Open a file in Text Editor or Files.', function (a) { T.need(a, 1, 'xdg-open <path>'); var p = a[0].replace(/^~/, HOME); if (p[0] !== '/') p = HOME + '/' + p; if (FS.read(p) != null) { open('editor', { path: p }); return T.C.dim('opened ' + p); } if (FS.exists(p)) { open('files', { path: p }); return T.C.dim('opened ' + p); } if (APPS[a[0]]) { open(a[0]); return ''; } T.fail('xdg-open: ' + a[0] + ': not found'); }); },
    };
    w.term = window.KSANTerminal(w.body, api, { host: 'klinux', noFocus: true, motd: false, primary: false });
    var out = $('.term-out', w.body);
    if (out) out.insertAdjacentHTML('beforeend', '<div class="t-res"><span class="c-dim">KLinux · ksh · try </span><span class="c-acc">neofetch</span><span class="c-dim">, </span><span class="c-acc">ctf</span><span class="c-dim"> or </span><span class="c-acc">lab up</span></div>');
    w.setTitle('operator@klinux: ~');
    w.focus = function () { var i = $('input', w.body); if (i) i.focus({ preventScroll: true }); };
  }

  /* Files */
  var PLACES = [['Home', HOME, 'folder'], ['Desktop', HOME + '/Desktop', 'folder'], ['Documents', HOME + '/Documents', 'folder'], ['Downloads', HOME + '/Downloads', 'folder'], ['Pictures', HOME + '/Pictures', 'folder'], ['lab', HOME + '/lab', 'folder'], ['Trash', ':trash', 'trash']];
  function mkFiles(w, o) {
    var path = o.path || HOME, hist = [path], hi = 0, sel = null, list = false;
    w.hl.innerHTML = hbtn('‹', 'Back', 'data-bk') + hbtn('›', 'Forward', 'data-fw');
    w.hr.innerHTML = hbtn('☰', 'List or grid view', 'data-vw') + hbtn('+', 'New folder', 'data-nf') + hbtn('⋮', 'More', 'data-mo');
    w.body.innerHTML = '<div class="kf"><nav class="kf-side">' + PLACES.map(function (p) { return '<button type="button" data-pl="' + esc(p[1]) + '">' + icon(p[2], 'ki sm') + esc(p[0]) + '</button>'; }).join('') + '</nav><div class="kf-main"><div class="kf-path" data-path></div><div class="kf-items" data-items tabindex="0"></div><footer class="kf-foot" data-foot></footer></div></div>';
    function go(p, push) { path = p; sel = null; if (push !== false) { hist = hist.slice(0, hi + 1); hist.push(p); hi = hist.length - 1; } draw(); }
    function name(p) { return p === ':trash' ? 'Trash' : p === HOME ? 'Home' : p.split('/').pop(); }
    function draw() {
      w.setTitle(name(path));
      $$('[data-pl]', w.body).forEach(function (b) { b.classList.toggle('on', b.dataset.pl === path); });
      var crumbs = path === ':trash' ? [['Trash', ':trash']] : (function () { var parts = path.replace(HOME, '~').split('/').filter(Boolean), acc = '', out = []; parts.forEach(function (s, i) { acc = i === 0 && s === '~' ? HOME : acc + '/' + s; out.push([s === '~' ? 'Home' : s, acc]); }); return out; })();
      $('[data-path]', w.body).innerHTML = crumbs.map(function (c) { return '<button type="button" data-cr="' + esc(c[1]) + '">' + esc(c[0]) + '</button>'; }).join('<span>›</span>');
      $$('[data-cr]', w.body).forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.cr); }); });
      var items = path === ':trash' ? (store('trash') || []).map(function (t, i) { return { name: t.path.split('/').pop(), trash: i, size: String(t.content).length, dir: false, path: t.path }; }) : FS.ls(path);
      var box = $('[data-items]', w.body); box.classList.toggle('list', list);
      box.innerHTML = items.length ? items.map(function (it) { return '<button type="button" class="kf-it" data-it="' + esc(it.path) + '"' + (it.trash != null ? ' data-tr="' + it.trash + '"' : '') + ' data-dir="' + (it.dir ? 1 : 0) + '">' + icon(it.dir ? 'folder' : 'file', 'ki') + '<span>' + esc(it.name) + '</span><small>' + (it.dir ? FS.ls(it.path).length + ' items' : fmtSize(it.size || 0)) + '</small></button>'; }).join('') : '<p class="kf-empty">' + (path === ':trash' ? 'Trash is empty' : 'Folder is empty') + '</p>';
      $('[data-foot]', w.body).textContent = items.length + ' item' + (items.length === 1 ? '' : 's') + (path === ':trash' && items.length ? ' · right-click to restore' : '');
      $('[data-bk]', w.hl).disabled = hi <= 0; $('[data-fw]', w.hl).disabled = hi >= hist.length - 1;
      $$('[data-it]', box).forEach(function (b) {
        b.addEventListener('click', function () { $$('.kf-it.on', box).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); sel = b; });
        b.addEventListener('dblclick', function () { openIt(b); });
        b.addEventListener('keydown', function (e) { if (e.key === 'Enter') openIt(b); else if (e.key === 'Delete') del(b); else if (e.key === 'F2') ren(b); });
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); b.click(); menu(e.clientX, e.clientY, b.dataset.tr != null ? [['Restore', function () { restoreT(+b.dataset.tr); }], ['Delete forever', function () { var T = store('trash') || []; T.splice(+b.dataset.tr, 1); store('trash', T); draw(); }, 1]] : [['Open', function () { openIt(b); }], ['Rename…', function () { ren(b); }], ['Copy path', function () { if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.it); note('Path copied'); }], '-', ['Move to Trash', function () { del(b); }, 1]]); });
      });
    }
    function openIt(b) { if (b.dataset.tr != null) return; if (b.dataset.dir === '1') go(b.dataset.it); else open('editor', { path: b.dataset.it }); }
    function del(b) { if (b.dataset.tr != null) return; FS.rm(b.dataset.it); note('Moved “' + b.dataset.it.split('/').pop() + '” to Trash'); draw(); }
    function ren(b) { var old = b.dataset.it, n = prompt('Rename', old.split('/').pop()); n = clean(n || '', 80).replace(/\//g, ''); if (!n) return; var np = old.replace(/[^/]*$/, n); if (FS.exists(np)) return note('That name is taken'); FS.mv(old, np); draw(); }
    function restoreT(i) { var T = store('trash') || [], t = T[i]; if (!t) return; FS.write(t.path, t.content); T.splice(i, 1); store('trash', T); draw(); note('Restored ' + t.path.split('/').pop()); }
    function newItem(dir) { if (path === ':trash') return; var n = prompt(dir ? 'New folder name' : 'New document name', dir ? 'New Folder' : 'Untitled.txt'); n = clean(n || '', 80).replace(/\//g, ''); if (!n) return; var p = path + '/' + n; if (FS.exists(p)) return note('That name is taken'); if (dir) FS.mkdir(p); else FS.write(p, ''); draw(); }
    $('[data-bk]', w.hl).addEventListener('click', function () { if (hi > 0) { hi--; go(hist[hi], false); } });
    $('[data-fw]', w.hl).addEventListener('click', function () { if (hi < hist.length - 1) { hi++; go(hist[hi], false); } });
    $('[data-vw]', w.hr).addEventListener('click', function () { list = !list; draw(); });
    $('[data-nf]', w.hr).addEventListener('click', function () { newItem(true); });
    $('[data-mo]', w.hr).addEventListener('click', function (e) { var r = e.currentTarget.getBoundingClientRect(); menu(r.left - 150, r.bottom + 4, [['New Folder…', function () { newItem(true); }], ['New Document…', function () { newItem(false); }], ['Upload a text file…', upload], '-', ['Empty Trash', function () { store('trash', []); draw(); note('Trash emptied'); }, 1]]); });
    function upload() { var i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,.md,.csv,.json,.js,.py,.c,.h,.ino,.html,.css,.log,.sh,text/*'; i.onchange = function () { var f = i.files[0]; if (!f) return; if (f.size > 200000) return note('Files up to 200 kB'); f.text().then(function (t) { FS.write((path === ':trash' ? HOME + '/Downloads' : path) + '/' + f.name.replace(/\//g, '_'), t); draw(); note('Uploaded ' + f.name); }); }; i.click(); }
    $$('[data-pl]', w.body).forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.pl); }); });
    $('[data-items]', w.body).addEventListener('contextmenu', function (e) { if (e.target.closest('[data-it]')) return; e.preventDefault(); menu(e.clientX, e.clientY, [['New Folder…', function () { newItem(true); }], ['New Document…', function () { newItem(false); }], ['Upload a text file…', upload], ['Open in Terminal', function () { var t = open('terminal'); if (t && t.term && path !== ':trash') t.term.run('cd ' + path); }]]); });
    on('vfs', function () { if (w.el.isConnected) draw(); });
    w.focus = function () { $('[data-items]', w.body).focus({ preventScroll: true }); };
    draw();
  }

  /* Text Editor */
  function mkEditor(w, o) {
    var path = o.path || '', dirty = false;
    w.hl.innerHTML = hbtn('Open', 'Open a file', 'data-op class="kh-b txt"');
    w.hr.innerHTML = hbtn('Save', 'Save (Ctrl+S)', 'data-sv class="kh-b txt pri"');
    w.body.innerHTML = '<div class="ke"><div class="ke-ln" data-ln></div><textarea spellcheck="false" aria-label="Document"></textarea></div><footer class="ke-foot"><span data-pos>Ln 1, Col 1</span><span data-kind>Plain Text</span></footer>';
    var ta = $('textarea', w.body);
    function nm() { return path ? path.split('/').pop() : 'Untitled Document'; }
    function title() { w.setTitle((dirty ? '• ' : '') + nm()); }
    /* PERF (audit #4): the gutter was rebuilt on every keystroke (O(lines) DOM work per key). Now only when the line count changes. */
    var lnN = -1;
    function lines() { var n = 1, v = ta.value; for (var i = 0; i < v.length; i++) if (v.charCodeAt(i) === 10) n++; if (n === lnN) return; lnN = n; $('[data-ln]', w.body).innerHTML = Array.apply(null, Array(n)).map(function (_, i) { return '<span>' + (i + 1) + '</span>'; }).join(''); }
    function pos() { var v = ta.value.slice(0, ta.selectionStart).split('\n'); $('[data-pos]', w.body).textContent = 'Ln ' + v.length + ', Col ' + (v[v.length - 1].length + 1); }
    function load(p) { var c = FS.read(p); if (c == null) return note('Could not open ' + p); path = p; ta.value = c; dirty = false; title(); lines(); var ext = (p.match(/\.(\w+)$/) || [])[1] || ''; $('[data-kind]', w.body).textContent = { md: 'Markdown', js: 'JavaScript', py: 'Python', sh: 'Shell', json: 'JSON', html: 'HTML', css: 'CSS', ino: 'Arduino', c: 'C', csv: 'CSV' }[ext] || 'Plain Text'; }
    function save(as) { var p = path; if (!p || as) { var n = prompt('Save as', path || HOME + '/Documents/Untitled.txt'); if (!n) return; p = n.replace(/^~/, HOME); if (p[0] !== '/') p = HOME + '/Documents/' + p; } FS.write(p, ta.value); path = p; dirty = false; title(); note('Saved ' + nm()); }
    ta.addEventListener('input', function () { if (!dirty) { dirty = true; title(); } lines(); pos(); });
    ta.addEventListener('keyup', pos); ta.addEventListener('click', pos);
    ta.addEventListener('scroll', function () { $('[data-ln]', w.body).scrollTop = ta.scrollTop; });
    ta.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(e.shiftKey); } else if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); } });
    $('[data-sv]', w.hr).addEventListener('click', function () { save(); });
    $('[data-op]', w.hl).addEventListener('click', function () { open('files', { path: path ? path.replace(/\/[^/]*$/, '') : HOME + '/Documents' }); });
    w.beforeClose = function () { return !dirty || confirm('Close without saving “' + nm() + '”?'); };
    w.focus = function () { ta.focus({ preventScroll: true }); };
    if (path) load(path); else { title(); lines(); }
  }

  /* Settings */
  function mkSettings(w, o) {
    var sec = o.section || 'appearance';
    w.body.innerHTML = '<div class="ks"><nav class="ks-side">' + [['appearance', 'Appearance'], ['dock', 'Dock & panel'], ['keys', 'Keyboard'], ['lab', 'Security lab'], ['about', 'About']].map(function (s) { return '<button type="button" data-sec="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</nav><div class="ks-main" data-sm></div></div>';
    function draw() {
      $$('[data-sec]', w.body).forEach(function (b) { b.classList.toggle('on', b.dataset.sec === sec); });
      var m = $('[data-sm]', w.body), h = '';
      if (sec === 'appearance') {
        h = '<h2>Appearance</h2><h3>Style</h3><div class="ks-style">' + [['light', 'Light', false], ['dark', 'Dark', true]].map(function (s) { return '<button type="button" data-dk="' + s[0] + '" class="' + (CFG.dark === s[2] ? 'on' : '') + '"><i class="pv ' + s[0] + '"></i>' + s[1] + '</button>'; }).join('') + '</div>' +
          '<h3>Accent color</h3><div class="ks-acc">' + ACCENTS.map(function (a) { return '<button type="button" data-ac="' + a[0] + '" style="--c:' + a[1] + '" class="' + (CFG.accent === a[0] ? 'on' : '') + '" title="' + a[0] + '" aria-label="' + a[0] + '"></button>'; }).join('') + '</div>' +
          '<h3>Background</h3><div class="ks-wall">' + WALLS.map(function (x) { return '<button type="button" data-wl="' + x[0] + '" class="kw-' + x[0] + (CFG.wall === x[0] ? ' on' : '') + '" title="' + x[1] + '"><span>' + x[1] + '</span></button>'; }).join('') + '</div>';
      } else if (sec === 'dock') {
        h = '<h2>Dock & panel</h2><div class="ks-row"><span>Position on screen</span><select data-dp><option value="left"' + (CFG.dock === 'left' ? ' selected' : '') + '>Left</option><option value="bottom"' + (CFG.dock === 'bottom' ? ' selected' : '') + '>Bottom</option></select></div><div class="ks-row"><span>Icon size</span><input type="range" min="32" max="56" step="4" value="' + CFG.icon + '" data-is></div><div class="ks-row"><span>Night Light</span><input type="checkbox" data-nl' + (CFG.night ? ' checked' : '') + '></div>';
      } else if (sec === 'keys') {
        h = '<h2>Keyboard shortcuts</h2><dl class="ks-keys">' + [['Super (tap)', 'Activities overview'], ['Ctrl Alt T', 'Terminal'], ['Ctrl Alt A', 'Show applications'], ['Ctrl Alt D', 'Show desktop'], ['Ctrl Alt ← / →', 'Snap window left / right'], ['Ctrl Alt ↑', 'Maximise'], ['Ctrl Alt ↓', 'Restore / minimise'], ['Ctrl Alt W', 'Close window'], ['Ctrl Alt L', 'Lock screen'], ['Ctrl S', 'Save (Text Editor)']].map(function (k) { return '<dt>' + k[0].split(' ').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join(' ') + '</dt><dd>' + k[1] + '</dd>'; }).join('') + '</dl><p class="ks-dim">Some combinations are taken by your browser or operating system; the menus and the dock do everything the keys do.</p>';
      } else if (sec === 'lab') {
        var sc = CTF.reduce(function (n, c) { return n + (lab.solved[c.id] ? c.pts : 0); }, 0);
        h = '<h2>Security lab</h2><p class="ks-dim">The 10.13.37.0/24 network, its hosts and services are simulated inside this page. Nothing is ever sent anywhere.</p><div class="ks-row"><span>Lab VPN</span><input type="checkbox" data-vp' + (lab.vpn ? ' checked' : '') + '></div><div class="ks-row"><span>Hosts discovered</span><b>' + lab.found.length + ' / ' + HOSTS.length + '</b></div><div class="ks-row"><span>CTF score</span><b>' + sc + '</b></div><div class="ks-row"><span>Reset progress</span><button type="button" class="kh-b txt danger" data-rl>Reset</button></div>';
      } else {
        h = '<h2>About</h2><div class="ks-about"><div class="kl-logo big"><i></i></div><b>KLinux</b><span>26.10 · runs in your browser</span></div><div class="ks-row"><span>Device</span><b data-dev></b></div><div class="ks-row"><span>Processor threads</span><b>' + (navigator.hardwareConcurrency || '—') + '</b></div><div class="ks-row"><span>Memory</span><b>' + (navigator.deviceMemory ? '~' + navigator.deviceMemory + ' GB' : '—') + '</b></div><div class="ks-row"><span>Display</span><b>' + screen.width + ' × ' + screen.height + ' @ ' + (devicePixelRatio || 1) + '×</b></div><div class="ks-row"><span>Storage used here</span><b data-sto>…</b></div><div class="ks-row"><span>Shell</span><b>ksh · KSAN terminal</b></div>';
      }
      m.innerHTML = h;
      var dev = $('[data-dev]', m); if (dev) dev.textContent = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || 'Unknown';
      var sto = $('[data-sto]', m); if (sto) { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { sto.textContent = fmtSize(e.usage || 0) + ' of ' + (e.quota ? (e.quota / 1073741824).toFixed(1) + ' GB' : '—'); }); else sto.textContent = '—'; }
      $$('[data-dk]', m).forEach(function (b) { b.addEventListener('click', function () { CFG.dark = b.dataset.dk === 'dark'; applyCfg(); draw(); }); });
      $$('[data-ac]', m).forEach(function (b) { b.addEventListener('click', function () { CFG.accent = b.dataset.ac; applyCfg(); draw(); }); });
      $$('[data-wl]', m).forEach(function (b) { b.addEventListener('click', function () { CFG.wall = b.dataset.wl; applyCfg(); draw(); }); });
      var dp = $('[data-dp]', m); if (dp) dp.addEventListener('change', function () { CFG.dock = dp.value; applyCfg(); });
      var is = $('[data-is]', m); if (is) is.addEventListener('input', function () { CFG.icon = +is.value; applyCfg(); });
      var nl = $('[data-nl]', m); if (nl) nl.addEventListener('change', function () { CFG.night = nl.checked; applyCfg(); });
      var vp = $('[data-vp]', m); if (vp) vp.addEventListener('change', function () { lab.vpn = vp.checked; saveLab(); tray(); });
      var rl = $('[data-rl]', m); if (rl) rl.addEventListener('click', function () { if (!confirm('Reset discovered hosts and captured flags?')) return; lab = { found: [], solved: {}, vpn: false }; saveLab(); tray(); draw(); });
    }
    $$('[data-sec]', w.body).forEach(function (b) { b.addEventListener('click', function () { sec = b.dataset.sec; draw(); }); });
    on('lab', function () { if (w.el.isConnected && sec === 'lab') draw(); });
    draw();
  }

  /* System Monitor: processes + live resources */
  function mkMonitor(w) {
    w.hl.innerHTML = '<div class="kh-tabs"><button type="button" data-tb="proc" class="on">Processes</button><button type="button" data-tb="res">Resources</button></div>';
    w.body.innerHTML = '<div class="km-p" data-proc></div><div class="km-r" data-res hidden><canvas></canvas><div class="km-legend"><span class="a">Frame load</span><span class="b">JS memory</span></div></div>';
    var sub = { body: $('[data-proc]', w.body), el: w.el, focus: null }, cv = $('canvas', w.body), g = cv.getContext('2d'), hist = [];
    mkTop(sub); w.stop = function () { if (sub.stop) sub.stop(); clearInterval(t); }; w.focus = function () { if (sub.focus) sub.focus(); };
    $$('[data-tb]', w.hl).forEach(function (b) { b.addEventListener('click', function () { $$('[data-tb]', w.hl).forEach(function (x) { x.classList.toggle('on', x === b); }); $('[data-proc]', w.body).hidden = b.dataset.tb !== 'proc'; $('[data-res]', w.body).hidden = b.dataset.tb !== 'res'; drawRes(); }); });
    function drawRes() {
      var box = $('[data-res]', w.body); if (box.hidden) return; var r = box.getBoundingClientRect(), d = devicePixelRatio || 1, W = r.width - 32, H = r.height - 70; if (W < 50 || H < 50) return;
      cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
      g.strokeStyle = 'rgba(128,128,128,.25)'; g.lineWidth = 1; for (var i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, H * i / 4); g.lineTo(W, H * i / 4); g.stroke(); }
      [['l', getComputedStyle(root).getPropertyValue('--acc') || '#e95420'], ['m', '#3d9be9']].forEach(function (s) { g.beginPath(); g.strokeStyle = s[1]; g.lineWidth = 2; hist.forEach(function (p, i) { var x = W - (hist.length - 1 - i) * (W / 59), y = H - p[s[0]] * H; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); });
    }
    var t = setInterval(function () { if (!w.el.isConnected || document.hidden || w.min) return; var m = performance.memory; hist.push({ l: load, m: m ? m.usedJSHeapSize / m.jsHeapSizeLimit * 8 : .2 }); hist = hist.slice(-60); drawRes(); }, 1000);
  }

  /* Calculator */
  function mkCalc(w) {
    var keys = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '=', 'sin', 'cos', 'tan', '√', 'π', 'xʸ', 'log', 'ln'];
    w.body.innerHTML = '<div class="kc2"><div class="kc2-d"><small data-ex></small><b data-out>0</b></div><div class="kc2-k">' + keys.map(function (k) { return '<button type="button" data-k="' + esc(k) + '" class="' + (/^[0-9.]$/.test(k) ? 'n' : k === '=' ? 'eq' : /^[÷×−+]$/.test(k) ? 'op' : 'fn') + '">' + esc(k) + '</button>'; }).join('') + '</div></div>';
    var expr = '', out = $('[data-out]', w.body), ex = $('[data-ex]', w.body);
    function show() { out.textContent = expr || '0'; }
    function calc() {
      var js = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, '(Math.PI)').replace(/√\(/g, 'Math.sqrt(').replace(/sin\(/g, 'Math.sin(').replace(/cos\(/g, 'Math.cos(').replace(/tan\(/g, 'Math.tan(').replace(/log\(/g, 'Math.log10(').replace(/ln\(/g, 'Math.log(').replace(/\^/g, '**');
      if (/[^0-9+\-*/().\s]/.test(js.replace(/Math\.(PI|sqrt|sin|cos|tan|log10|log)/g, ''))) { out.textContent = 'Error'; return; }
      try { var v = Function('"use strict";return (' + js + ')')(); if (typeof v !== 'number' || !isFinite(v)) throw 0; ex.textContent = expr + ' ='; expr = String(+v.toPrecision(12)); show(); } catch (e) { out.textContent = 'Error'; }
    }
    function press(k) {
      if (k === 'C') { expr = ''; ex.textContent = ''; } else if (k === '⌫') expr = expr.slice(0, -1); else if (k === '=') return calc();
      else if (/^(sin|cos|tan|log|ln)$/.test(k)) expr += k + '('; else if (k === '√') expr += '√('; else if (k === 'xʸ') expr += '^'; else expr += k;
      show();
    }
    $$('[data-k]', w.body).forEach(function (b) { b.addEventListener('click', function () { press(b.dataset.k); }); });
    w.el.addEventListener('keydown', function (e) { var map = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫', Escape: 'C' }, k = map[e.key] || e.key; if (/^[0-9.+()^]$/.test(k) || /^[÷×−=⌫C]$/.test(k)) { e.preventDefault(); press(k === '^' ? 'xʸ' : k); } });
    w.el.tabIndex = -1; w.focus = function () { w.el.focus({ preventScroll: true }); };
  }

  /* Web: browses KSAN's own pages; anything else opens in a real tab */
  function mkWeb(w, o) {
    w.hl.innerHTML = hbtn('‹', 'Back', 'data-wb') + hbtn('›', 'Forward', 'data-wf') + hbtn('↻', 'Reload', 'data-wr');
    w.body.innerHTML = '<div class="kb"><form class="kb-bar" data-wu><input aria-label="Address" spellcheck="false" autocomplete="off"></form><div class="kb-marks">' + PAGES.map(function (p) { return '<button type="button" data-wm="' + p[2] + '">' + esc(p[1]) + '</button>'; }).join('') + '</div><iframe title="Web view" referrerpolicy="no-referrer"></iframe></div>';
    var f = $('iframe', w.body), u = $('input', w.body);
    function go(url) {
      url = String(url || '').trim(); if (!url) return;
      var abs; try { abs = new URL(url, location.href); } catch (e) { abs = null; }
      if (!/^https?:/.test(url) && !/\.html?(#.*)?$/.test(url)) { window.open('https://duckduckgo.com/?q=' + encodeURIComponent(url), '_blank', 'noopener'); note('Search opened in a new browser tab'); return; }
      if (abs && abs.origin !== location.origin) { window.open(abs.href, '_blank', 'noopener'); note('Outside sites open in a new browser tab'); return; }
      f.src = abs ? abs.pathname.replace(/^.*\//, '') + abs.hash : url; u.value = f.src ? new URL(f.src, location.href).pathname.split('/').pop() : url;
    }
    f.addEventListener('load', function () { try { var d = f.contentDocument; w.setTitle((d && d.title) || 'Web'); u.value = f.contentWindow.location.pathname.split('/').pop() + f.contentWindow.location.hash; } catch (e) {} });
    $('[data-wu]', w.body).addEventListener('submit', function (e) { e.preventDefault(); go(u.value); });
    $$('[data-wm]', w.body).forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.wm); }); });
    $('[data-wb]', w.hl).addEventListener('click', function () { try { f.contentWindow.history.back(); } catch (e) {} });
    $('[data-wf]', w.hl).addEventListener('click', function () { try { f.contentWindow.history.forward(); } catch (e) {} });
    $('[data-wr]', w.hl).addEventListener('click', function () { try { f.contentWindow.location.reload(); } catch (e) {} });
    go(o.url || 'os.html');
  }

  function mkNetmap(w) { mkLab(w); }
  function mkCtfApp(w) { mkCtf(w); }

  /* ------------------------------------------------------------ keyboard */
  var superDown = false, superUsed = false;
  addEventListener('keydown', function (e) {
    if (e.key === 'Meta' || e.key === 'OS') { superDown = true; superUsed = false; return; }
    if (superDown) superUsed = true;
    if (e.key === 'Escape') { if (ov) { overview(false); e.preventDefault(); } $('[data-menu]').hidden = true; $$('[data-pop]').forEach(function (p) { p.hidden = true; }); return; }
    if (!(e.ctrlKey && e.altKey)) return;
    var f = focused(), k = e.key.toLowerCase(), hit = true;
    if (k === 't') open('terminal');
    else if (k === 'a') overview(true, true);
    else if (k === 'd') { var any = wins.some(function (w) { return !w.min; }); wins.forEach(function (w) { if (any) minimise(w); else restore(w); }); }
    else if (k === 'w' && f) close(f);
    else if (k === 'l') lock();
    else if (e.key === 'ArrowLeft' && f) snap(f, 'left');
    else if (e.key === 'ArrowRight' && f) snap(f, 'right');
    else if (e.key === 'ArrowUp' && f) toggleMax(f, true);
    else if (e.key === 'ArrowDown' && f) { if (f.max || f.snapped) { f.snapped = null; toggleMax(f); if (f.prev) setRect(f, f.prev); } else minimise(f); }
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  addEventListener('keyup', function (e) { if ((e.key === 'Meta' || e.key === 'OS') && superDown) { superDown = false; if (!superUsed) overview(); } });

  /* desktop icons + right-click */
  $('[data-dicons]').innerHTML = [['files', 'Home', HOME], ['files', 'lab', HOME + '/lab'], ['trash', 'Trash', ':trash']].map(function (d) { return '<button type="button" class="kdi" data-dp="' + esc(d[2]) + '">' + icon(d[0] === 'trash' ? 'trash' : 'folder') + '<span>' + esc(d[1]) + '</span></button>'; }).join('');
  $$('[data-dp]').forEach(function (b) { b.addEventListener('dblclick', function () { open('files', { path: b.dataset.dp }); }); b.addEventListener('click', function () { $$('.kdi').forEach(function (x) { x.classList.toggle('on', x === b); }); }); b.addEventListener('keydown', function (e) { if (e.key === 'Enter') open('files', { path: b.dataset.dp }); }); });
  desk.addEventListener('contextmenu', function (e) { if (e.target !== desk && !e.target.closest('[data-dicons]')) return; e.preventDefault(); menu(e.clientX, e.clientY, [['New Folder on Desktop', function () { FS.mkdir(HOME + '/Desktop/New Folder ' + (FS.ls(HOME + '/Desktop').length + 1)); open('files', { path: HOME + '/Desktop' }); }], ['Open in Terminal', function () { open('terminal'); }], '-', ['Change Background…', function () { open('settings', { section: 'appearance' }); }], ['Display Settings', function () { open('settings', { section: 'dock' }); }]]); });

  /* boot splash, once per browser session */
  applyCfg(); dock();
  function startup() { if (innerWidth > 700) open('terminal'); }
  (function boot() {
    var b = $('[data-boot]'), seen = false; try { seen = sessionStorage.getItem('ksan.lx.booted') === '1'; sessionStorage.setItem('ksan.lx.booted', '1'); } catch (e) {}
    if (seen || still || !b) { if (b) b.remove(); return startup(); }
    setTimeout(function () { b.classList.add('done'); setTimeout(function () { b.remove(); startup(); note('Welcome to KLinux. Press Super or click Activities to find apps.'); }, 450); }, 1500);
  })();
  window.KLinux = window.KSANLinux = { open: open, spawn: open, close: close, focus: focus, wins: function () { return wins; }, overview: overview, check: check, lab: function () { return lab; }, fs: FS, snap: snap, max: toggleMax };
})();
