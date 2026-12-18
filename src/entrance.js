/* KSAN entrance: an approach-lights splash, then the sign-in card and a bare terminal.
   The terminal gives no hints. It understands a handful of commands for people who know them. */
(function () {
  'use strict';
  var root = document.documentElement, splash = document.querySelector('[data-ent-splash]');
  if (!splash) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------- runway canvas */
  var cv = document.querySelector('[data-runway]'), g = cv.getContext('2d'), W = 0, H = 0, D = 1, t0 = performance.now(), raf = 0, slow = false;
  function size() { D = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; g.setTransform(D, 0, 0, D, 0, 0); }
  function frame(now) {
    var t = (now - t0) / 1000, hz = H * .5, cx = W / 2, speed = slow ? .35 : 1;
    g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
    var sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#05070b'); sky.addColorStop(1, '#0c1422'); g.fillStyle = sky; g.fillRect(0, 0, W, hz);
    var glow = g.createRadialGradient(cx, hz, 0, cx, hz, W * .45); glow.addColorStop(0, 'rgba(255,140,60,.10)'); glow.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(160,190,230,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, hz + .5); g.lineTo(W, hz + .5); g.stroke();
    var N = 34, span = 34, off = (t * 6 * speed) % (span / N);
    for (var i = 0; i < N; i++) {
      var z = (i * span / N) - off + .6; if (z <= .4) continue;
      var k = 1 / z, y = hz + H * .55 * k, a = Math.min(1, k * 1.8) * Math.min(1, (z - .4) * 2), r = Math.max(.6, 3.2 * k);
      [-1, 1].forEach(function (sd) {                          // runway edge lights
        var x = cx + sd * W * .36 * k;
        g.fillStyle = 'rgba(255,236,200,' + a + ')'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
        g.fillStyle = 'rgba(255,200,120,' + a * .18 + ')'; g.beginPath(); g.arc(x, y, r * 4, 0, 6.283); g.fill();
      });
      if (i % 2 === 0) { g.fillStyle = 'rgba(200,225,255,' + a * .55 + ')'; g.fillRect(cx - r * .5, y - r * 1.6, r, r * 3.2); }   // centreline
      if (i % 6 === 3) { for (var j = -3; j <= 3; j++) { if (!j) continue; var xb = cx + j * W * .05 * k; g.fillStyle = 'rgba(255,90,60,' + a * .6 + ')'; g.beginPath(); g.arc(xb, y, r * .8, 0, 6.283); g.fill(); } }   // crossbars
    }
    if (!still) raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  size(); addEventListener('resize', function () { size(); if (still) frame(performance.now()); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (!still) start(); });
  if (still) frame(t0); else start();

  /* ---------------------------------------------------------- HUD clock */
  var utc = document.querySelector('[data-ent-utc]'), dt = document.querySelector('[data-ent-date]');
  function clock() { var d = new Date(); utc.textContent = d.toISOString().slice(11, 19) + 'Z'; dt.textContent = d.toISOString().slice(0, 10); }
  clock(); setInterval(clock, 1000);

  /* ---------------------------------------------------------- splash → sign in */
  var seen = false; try { seen = sessionStorage.getItem('ksan.ent') === '1'; } catch (e) {}
  var bar = document.querySelector('[data-ent-bar]'), ready = false, done = false;
  function enter() {
    if (done) return; done = true; slow = true;
    try { sessionStorage.setItem('ksan.ent', '1'); } catch (e) {}
    root.classList.add('ent-in');
    setTimeout(function () { splash.hidden = true; var u = document.querySelector('[data-signin] input'); if (u && matchMedia('(pointer: fine)').matches) u.focus(); }, still ? 0 : 700);
  }
  if (seen) { splash.classList.add('quick'); root.classList.add('ent-in'); splash.hidden = true; slow = true; done = true; }
  else {
    root.classList.add('ent-splashing');
    setTimeout(function () { bar.style.transform = 'scaleX(1)'; }, 60);
    setTimeout(function () { ready = true; splash.classList.add('ready'); }, still ? 0 : 1500);
    splash.addEventListener('click', function () { if (ready) enter(); });
    document.addEventListener('keydown', function k(e) { if (done) return document.removeEventListener('keydown', k); if (ready && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); enter(); } });
  }

  /* ---------------------------------------------------------- the terminal (no tips) */
  var out = document.querySelector('[data-ent-out]'), form = document.querySelector('[data-ent-in]'), inp = form.c, ps = document.querySelector('[data-ent-ps]');
  var mode = 'cmd', pendingUser = '', hist = [], hi = 0, tries = 0;
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function line(html, cls) { var p = document.createElement('div'); p.className = 'el' + (cls ? ' ' + cls : ''); p.innerHTML = html; out.appendChild(p); out.scrollTop = out.scrollHeight; }
  function prompt(p, secret) { ps.textContent = p; inp.type = secret ? 'password' : 'text'; inp.value = ''; }
  line('KSAN 5.0 tty1', 'dim'); line('&nbsp;');
  function askPass(u) { pendingUser = u; mode = 'pass'; prompt('password:', true); }
  function run(c) {
    var a = c.trim().split(/\s+/), cmd = a[0], arg = a.slice(1).join(' ');
    if (!cmd) return;
    if (cmd === 'login' || cmd === 'su') { if (arg) askPass(arg); else { mode = 'user'; prompt('login:'); } return; }
    if (cmd === 'ssh') { var m = /^([\w.-]+)@(ksan|localhost|127\.0\.0\.1)$/.exec(arg); if (m) { line(esc(m[1]) + '@' + esc(m[2]) + "'s password:", 'dim'); askPass(m[1]); } else line('ssh: connect to host ' + esc(arg.split('@').pop() || '?') + ' port 22: Connection refused'); return; }
    if (cmd === 'guest') { line('opening a guest session…', 'dim'); setTimeout(window.KSANAuth ? KSANAuth.guest : function () {}, 400); return; }
    if (cmd === 'clear') { out.innerHTML = ''; return; }
    if (cmd === 'whoami') { line('nobody'); return; }
    if (cmd === 'hostname') { line('ksan'); return; }
    if (cmd === 'uname') { line(arg === '-a' ? 'KSAN 5.0 ksan tty1 2026.12 browser/wasm' : 'KSAN'); return; }
    if (cmd === 'date') { line(new Date().toUTCString()); return; }
    if (cmd === 'exit' || cmd === 'logout') { line('there is nowhere to go back to.', 'dim'); return; }
    if (cmd === 'sudo') { line('nobody is not in the sudoers file. This incident will be reported.'); return; }
    if (cmd === 'ls' || cmd === 'cat' || cmd === 'cd') { line(esc(cmd) + ': permission denied'); return; }
    if (cmd === 'echo') { line(esc(arg)); return; }
    line('ksh: ' + esc(cmd) + ': command not found');
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); var v = inp.value;
    if (mode === 'cmd') { line('<span class="ps">ksan:~$</span> ' + esc(v)); if (v.trim()) { hist.push(v); hi = hist.length; } run(v); return; }
    if (mode === 'user') { line('<span class="ps">login:</span> ' + esc(v)); if (!v.trim()) { mode = 'cmd'; prompt('ksan:~$'); return; } askPass(v.trim()); return; }
    if (mode === 'pass') {
      line('<span class="ps">password:</span>'); inp.disabled = true;
      (window.KSANAuth ? KSANAuth.check(pendingUser, v) : Promise.resolve(false)).then(function (ok) {
        inp.disabled = false;
        if (ok) { line('access granted', 'ok'); line('welcome, ' + esc(pendingUser.toLowerCase()) + '.', 'dim'); prompt('', false); inp.disabled = true; setTimeout(KSANAuth.enter, 650); return; }
        tries++; line('login incorrect', 'bad'); mode = 'cmd'; prompt('ksan:~$'); inp.focus();
        if (tries >= 3) { inp.disabled = true; line('too many attempts. wait.', 'dim'); setTimeout(function () { inp.disabled = false; tries = 0; inp.focus(); }, 5000); }
      });
    }
  });
  inp.addEventListener('keydown', function (e) {
    if (mode !== 'cmd') { if (e.key === 'Escape') { line('^C'); mode = 'cmd'; prompt('ksan:~$'); } return; }
    if (e.key === 'ArrowUp' && hi > 0) { e.preventDefault(); inp.value = hist[--hi]; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hist.length, hi + 1); inp.value = hist[hi] || ''; }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
  });
  document.querySelector('[data-ent-term]').addEventListener('click', function (e) { if (!e.target.closest('input')) inp.focus(); });
})();
