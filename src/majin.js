/* =====================================================================
   M.A.J.I.N CB, virtual copy.
   U1  the gear state machine, ported line for line from MAJIN_U1_hub.ino v7
       (debounce aside): lever, power switch S3, fault F, servos at 5 ms/deg,
       500 ms settle, yellow 150 ms / red 75 ms flashing, screen requests that
       U1 may refuse, cycle counter, serial log, and the power-up "dance".
   U2  the 2.8" touch display, emulated on a 320x240 canvas: PSP-style boot,
       startup logo, cross-bar menu, Undercarriage / Live data / Self-test /
       Camera / Event log pages, talking to U1 the way ESP-NOW does.
   Phone  the real read-only dashboard page from the firmware, fed by the sim.
   ===================================================================== */
(function () {
  'use strict';
  var root = document.querySelector('[data-mj]'); if (!root) return;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var now = function () { return performance.now(); }, T0 = now();
  function ms() { return Math.floor(now() - T0); }

  /* ============================== U1 ============================== */
  var SERVO_UP = [180, 90, 90], SERVO_DN = [90, 0, 180], STEP_MS = 5, SETTLE_MS = 500, YF = 150, RF = 75;
  var GS = { UP: 0, MOVE: 1, DOWN: 2, UNSAFE: 3, NOLINK: 4, STBY: 5 }, NAME = ['UP', 'MOVING', 'DOWN+LOCKED', 'UNSAFE', '?', 'STANDBY'];
  var U = { lever: false, power: true, faultSw: false, jamL: false, lp: 0, cmdDown: false, settling: false, settleT: 0, stepT: 0, leverEdge: false,
    trim: [0, 0, 0], remoteFault: false, lastRefused: false, cycles: 0, prev: 0, lamps: [0, 0, 0, 0, 0, 0], bit: false, u2Alive: false };
  function faultActive() { return U.faultSw || U.remoteFault; }
  function sensL() { return U.lp >= 90 && !U.jamL && !U.bit; }                       /* flag on the horn presses A at full travel */
  function sensR() { return U.lp >= 90 && !faultActive() && !U.bit; }
  function targetLP() { return U.cmdDown ? 90 : 0; }
  function state() { if (!U.power) return GS.STBY; if (U.lp !== targetLP() || U.settling || U.bit) return GS.MOVE; if (U.cmdDown) return sensL() && sensR() ? GS.DOWN : GS.UNSAFE; return GS.UP; }
  function angle(i) { var L = Math.max(0, Math.min(180, U.lp + U.trim[i])); return Math.max(0, Math.min(180, Math.round(SERVO_UP[i] + (SERVO_DN[i] - SERVO_UP[i]) * L / 90))); }
  function setLamps(b, y, gl, gr, gn, r) { U.lamps = [b, y, gl, gr, gn, r]; }
  var log = [];
  function serial(s) { log.push('[' + (ms() / 1000).toFixed(2) + 's] ' + s); if (log.length > 300) log.shift(); drawSerial(); }
  function event(lvl, s) { EV.unshift({ t: ms(), lvl: lvl, s: s }); if (EV.length > 40) EV.pop(); }
  var EV = [];
  function updateGear(t) {
    if (U.leverEdge && U.lp === targetLP() && !U.settling) { U.leverEdge = false; U.cmdDown = U.lever; }
    var tgt = targetLP();
    if (U.lp !== tgt) {
      U.settling = false;
      while (t - U.stepT >= STEP_MS && U.lp !== tgt) { U.stepT += STEP_MS; U.lp += tgt > U.lp ? 1 : -1; if (U.lp === tgt && U.cmdDown) { U.settling = true; U.settleT = U.stepT; } }
      if (t - U.stepT > 200) U.stepT = t;
    } else { U.stepT = t; if (U.settling && t - U.settleT >= SETTLE_MS) U.settling = false; }
  }
  function updateLamps(t) {
    if (U.bit) return;
    if (!U.power) return setLamps(0, 0, 0, 0, 0, 0);
    var st = state(), y = Math.floor(t / YF) % 2 === 0, r = Math.floor(t / RF) % 2 === 0;
    if (st === GS.UP) setLamps(1, 0, 0, 0, 0, 0); else if (st === GS.MOVE) setLamps(0, y, 0, 0, 0, 0);
    else if (st === GS.DOWN) setLamps(0, 0, 1, 1, 1, 0); else if (st === GS.UNSAFE) setLamps(0, 0, sensL(), sensR(), 1, r); else setLamps(0, 0, 0, 0, 0, 0);
  }
  /* screen request: same checks as processCmd() */
  function request(down) {
    if (!U.power || U.lp !== targetLP() || U.settling || U.bit) { U.lastRefused = true; serial('U2 request REFUSED (standby, gear moving, or screen control off)'); event(2, 'REQUEST REFUSED'); return false; }
    U.lastRefused = false;
    if (U.cmdDown !== down) { U.cmdDown = down; serial('U2 request accepted: gear ' + (down ? 'DOWN' : 'UP')); event(1, 'REQUEST GEAR ' + (down ? 'DOWN' : 'UP')); }
    return true;
  }
  function tick() {
    var t = ms();
    if (U.power && !U.bit) updateGear(t);
    updateLamps(t);
    var st = state();
    if (st !== U.prev) {
      if (st === GS.DOWN && U.prev !== GS.DOWN) { U.cycles++; sound('down'); }
      if (st === GS.UP && U.prev === GS.MOVE) sound('up');
      if (st === GS.UNSAFE) sound('unsafe');
      serial('gear: ' + NAME[U.prev] + ' -> ' + NAME[st]);
      event(st === GS.UNSAFE ? 3 : st === GS.DOWN ? 1 : 0, 'GEAR ' + NAME[st]);
      U.prev = st;
    }
  }
  /* the power-up test, same order and timings as builtInTest() */
  function sleep(d) { return new Promise(function (r) { setTimeout(r, still ? Math.min(d, 30) : d); }); }
  function snap(l) { U.lp = l; }
  function chase(i) { var k = i % 6; setLamps(k === 0, k === 1, k === 2, k === 3, k === 4, k === 5); }
  function runBIT() {
    if (U.bit) return; U.bit = true; serial('lamp check: BLUE (gear UP)'); event(0, 'POWER-UP TEST');
    var S = [[[1, 0, 0, 0, 0, 0], 500, 'lamp check: YELLOW (moving)'], [[0, 1, 0, 0, 0, 0], 500, 'lamp check: RED (unsafe)'], [[0, 0, 0, 0, 0, 1], 500, 'lamp check: GREENS left, nose, right'], [[0, 0, 1, 0, 0, 0], 300], [[0, 0, 1, 0, 1, 0], 300], [[0, 0, 1, 1, 1, 0], 500]];
    var p = S.reduce(function (pr, s) { return pr.then(function () { setLamps.apply(null, s[0]); if (s[2]) serial(s[2]); return sleep(s[1]); }); }, Promise.resolve());
    for (var i = 0; i < 3; i++) p = p.then(function () { setLamps(0, 0, 0, 0, 0, 0); return sleep(110); }).then(function () { setLamps(0, 0, 1, 1, 1, 0); return sleep(110); });
    [[[1, 0, 1, 1, 1, 0], 180], [[1, 1, 1, 1, 1, 0], 180], [[1, 1, 1, 1, 1, 1], 350]].forEach(function (s) { p = p.then(function () { setLamps.apply(null, s[0]); return sleep(s[1]); }); });
    for (i = 0; i < 2; i++) p = p.then(function () { setLamps(0, 0, 0, 0, 0, 0); return sleep(120); }).then(function () { setLamps(1, 1, 1, 1, 1, 1); return sleep(120); });
    p = p.then(function () { setLamps(0, 0, 0, 0, 0, 0); return sleep(300); });
    for (var r = 0; r < 24; r++) (function (r) { p = p.then(function () { chase(r); return sleep(60); }).then(function () { snap(r % 2 === 0 ? 20 : 0); return sleep(65); }); })(r);
    [[70, 90], [70, 90], [70, 200], [220, 0]].forEach(function (l) { p = p.then(function () { setLamps(1, 1, 1, 1, 1, 1); return sleep(l[0]); }).then(function () { setLamps(0, 0, 0, 0, 0, 0); return sleep(l[1]); }); });
    p = p.then(function () { snap(0); return sleep(400); }).then(function () {
      var t0 = ms(), gap = 200, k = 0, hi = true;
      return new Promise(function (res) { (function step() { if (ms() - t0 >= 2500 || still) return res(); chase(k++); hi = !hi; snap(hi ? 25 : 0); var g = gap; gap = gap > 32 ? gap - 12 : 20; setTimeout(step, g); })(); });
    }).then(function () { setLamps(1, 1, 1, 1, 1, 1); return new Promise(function (res) { (function d() { if (U.lp >= 90) return res(); U.lp++; setTimeout(d, STEP_MS); })(); }); })
      .then(function () { return sleep(300); }).then(function () { setLamps(0, 0, 0, 0, 0, 0); return new Promise(function (res) { (function u() { if (U.lp <= 0) return res(); U.lp--; setTimeout(u, STEP_MS); })(); }); })
      .then(function () { snap(0); var q = Promise.resolve(); for (var j = 0; j < 3; j++) q = q.then(function () { setLamps(1, 1, 1, 1, 1, 1); return sleep(120); }).then(function () { setLamps(0, 0, 0, 0, 0, 0); return sleep(120); }); return q; })
      .then(function () { return sleep(600); }).then(function () { U.bit = false; U.cmdDown = U.lever; U.leverEdge = false; U.prev = state(); serial('U1 ready'); event(1, 'U1 READY'); });
  }

  /* ---------- controller wiring ---------- */
  function sw(name, v) {
    if (name === 'lever') { U.lever = v; U.leverEdge = true; serial('lever -> ' + (v ? 'DOWN' : 'UP')); }
    if (name === 'power') { U.power = v; serial('S3 power -> ' + (v ? 'ON' : 'OFF (standby)')); if (v) { U.cmdDown = U.lever; U.leverEdge = false; U.settling = false; } event(v ? 0 : 2, v ? 'S3 POWER ON' : 'STANDBY'); }
    if (name === 'fault') { U.faultSw = v; serial('fault switch -> ' + (v ? 'ON' : 'off')); event(v ? 2 : 0, v ? 'FAULT INJECTED' : 'FAULT CLEARED'); }
    if (name === 'jam') { U.jamL = v; serial('(sim) left switch A ' + (v ? 'jammed open' : 'free')); }
  }
  $$('[data-sw]').forEach(function (b) { b.addEventListener('click', function () { var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); sw(b.dataset.sw, on); }); });
  var reboot = $('[data-reboot]'); if (reboot) reboot.addEventListener('click', function () { serial('\n=== M.A.J.I.N CB  U1 hub  v7 FINAL ==='); runBIT(); });

  /* ---------- render: lamps, aircraft, serial ---------- */
  var lampEls = $$('[data-lamp]'), legEls = $$('[data-leg]'), swA = $('[data-swa]'), swB = $('[data-swb]'), stEl = $('[data-state]'), angEls = $$('[data-ang]');
  var LAMP_ORDER = ['blue', 'yellow', 'gl', 'gr', 'gn', 'red'];
  function paint() {
    lampEls.forEach(function (el) { el.classList.toggle('on', !!U.lamps[LAMP_ORDER.indexOf(el.dataset.lamp)]); });
    var rot = [U.lp, U.lp, U.lp];
    legEls.forEach(function (el, i) { el.style.transform = 'rotate(' + (-90 + Math.min(90, rot[i] + (U.trim[i] > 0 ? 0 : 0))) + 'deg)'; });
    if (swA) swA.classList.toggle('on', sensL()); if (swB) swB.classList.toggle('on', sensR());
    angEls.forEach(function (el) { el.textContent = angle(+el.dataset.ang) + '°'; });
    var st = state(); if (stEl) { stEl.textContent = ['GEAR UP', 'IN TRANSIT', 'DOWN AND LOCKED', 'UNSAFE', '—', 'STANDBY'][st]; stEl.className = 'mj-state s' + st; }
  }
  var serEl = $('[data-serial]'), serT = 0;
  function drawSerial() { if (!serEl || serT) return; serT = requestAnimationFrame(function () { serT = 0; serEl.textContent = log.slice(-60).join('\n'); serEl.scrollTop = serEl.scrollHeight; }); }

  /* ---------- sounds: short synth beeps like the U2 speaker ---------- */
  var AC = null, muted = true;
  var mute = $('[data-mute]'); if (mute) mute.addEventListener('click', function () { muted = !muted; mute.setAttribute('aria-pressed', !muted); mute.textContent = muted ? 'Sound off' : 'Sound on'; if (!muted && !AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} });
  function sound(k) {
    if (muted || !AC) return; var seq = { down: [[880, .08], [1175, .12]], up: [[700, .06], [520, .08]], unsafe: [[1400, .07], [0, .05], [1400, .07], [0, .05], [1400, .07]], tap: [[1200, .02]] }[k] || [];
    var t = AC.currentTime; seq.forEach(function (n) { if (n[0]) { var o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = n[0]; g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + n[1]); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + n[1]); } t += n[1]; });
  }

  /* ============================== U2 screen ============================== */
  var cv = $('[data-u2]'), g = cv.getContext('2d'), W = 320, H = 240;
  function fit() { var r = Math.min(3, (devicePixelRatio || 1) * cv.clientWidth / W) || 2; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); }
  fit(); addEventListener('resize', fit);
  var C = { bg: '#000', card: '#1a1a1d', card2: '#3a3a3e', line: '#343439', txt: '#fff', sec: '#8e8e93', ter: '#58585e', blue: '#0a84ff', green: '#30d158', orange: '#ff9f0a', red: '#ff453a', cyan: '#64d2ff', mauve: '#bf5af2' };
  var CATCOL = [C.blue, C.orange, C.cyan, C.green, C.mauve];
  var CAT = ['CONTROLLER', 'TOOLS', 'REFERENCE', 'GAMES', 'SYSTEM'];
  var ITEMS = [
    [['UNDERCARRIAGE', 'GEAR STATUS + CONTROL', 'gear'], ['LIVE DATA', 'SCOPE, SERVOS, MATRIX', 'live'], ['SELF-TEST', 'POWER-UP WIGGLE TEST', 'test'], ['CAMERA', 'LIVE FEED + SNAPSHOTS', 'cam'], ['EVENT LOG', 'SAVED TO SD CARD', 'log']],
    [['SCIENTIFIC CALC', 'TRIG, LOG, POWERS, ANS'], ['UNIT CONVERTER', 'ALT, SPEED, PRESSURE, TORQUE'], ["OHM'S LAW", 'ENTER ANY TWO OF V I R P', 'ohm'], ['VOLTAGE DIVIDER', 'VOUT, CURRENT, POWER'], ['RC FILTER', 'TIME CONSTANT + CUTOFF'], ['AWG WIRE', 'SIZE, DROP, POWER LOSS'], ['RESISTOR CODE', '4 / 5 BAND DECODER'], ['DENSITY ALTITUDE', 'PRESSURE + ISA DEVIATION'], ['WIND COMPONENTS', 'HEAD / CROSSWIND'], ['BASE CONVERTER', 'DEC HEX OCT BIN'], ['DECIBELS', 'RATIO, DB, DBM'], ['TIMER', 'STOPWATCH + COUNTDOWN']],
    [['PHONETIC ALPHABET', 'ICAO SPELLING', 'nato'], ['SQUAWK CODES', '7500 / 7600 / 7700', 'sqk'], ['AWG TABLE', 'DIAMETER, OHMS, AMPS'], ['ATA CHAPTERS', 'ATA 100 SYSTEM NUMBERS'], ['CONSTANTS', 'ISA + CONVERSIONS']],
    [['BANANA', 'TAP FOR FRUIT'], ['MAGIC 8-BALL', 'ASK ANYTHING'], ['ROULETTE', 'BET THE BANK'], ['BLACKJACK', 'BEAT THE DEALER'], ['BACCARAT', 'PUNTO BANCO'], ['SOLITAIRE', 'KLONDIKE, DRAW ONE'], ["RUBIK'S CUBE", 'SCRAMBLES + SOLVES ITSELF']],
    [['SETUP', 'BRIGHTNESS, TRIM, DEMO', 'setup'], ['STORAGE', 'SD CARD, LOGS, PHOTOS'], ['CALIBRATE TOUCH', '3-POINT TOUCH SETUP'], ['DISPLAY COLOUR', 'INVERT / SWAP RED + BLUE'], ['REPLAY INTRO', 'BOOT ANIMATION', 'boot'], ['ABOUT', 'BUILD INFO', 'about']]
  ];
  var S2 = { mode: 'boot', bootT: 0, cat: 0, sel: [0, 0, 0, 0, 0], catPos: 0, itemPos: 0, page: null, item: null, hist: [], testT: 0, testRes: [], ohm: { V: 12, R: 470 } };
  function font(px, w) { g.font = (w || 500) + ' ' + px + 'px "Geist Mono", ui-monospace, monospace'; }
  function text(s, x, y, px, col, align, w) { font(px, w); g.fillStyle = col; g.textAlign = align || 'left'; g.textBaseline = 'top'; g.fillText(s, x, y); }
  function rr(x, y, w, h, r, col, stroke) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); if (stroke) { g.strokeStyle = col; g.stroke(); } else { g.fillStyle = col; g.fill(); } }
  function mix(a, b, k) { var p = function (h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }, A = p(a), B = p(b); return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * k); }).join(',') + ')'; }

  var PSP = ['M.A.J.I.N CFW 6.60 PRO-B', '(C) DIGI 236 / SAIT AVIONICS', '', 'CHECKING BOOT ROM', 'EXPLOIT HANDLER', 'PATCHING KERNEL', 'UNLOCKING CORE 1', 'LOADING SYSMEM.PRX', 'LOADING LOADCORE.PRX', 'LOADING DISPLAY.DRV', 'LOADING TOUCH.DRV', 'XPT2046 SPI BUS', 'BACKLIGHT PWM', 'MOUNTING FLASH', 'LOADING ESPNOW.PRX', 'RADIO CHANNEL 6', 'LOADING GEARLOGIC.PRX', 'NOSE GEAR MODEL', 'MAIN GEAR MODEL', 'MICROSWITCH MAP', 'SERVO TABLE', 'FAULT MATRIX', 'CAMERA LINK', 'GAMES.PRX', 'UI SPRITE HEAP', 'SIGNING MODULES', 'VERIFYING CHECKSUMS', 'STARTING VSH'];
  function drawBoot(t) {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (t < 3200) {   /* PSP-style module loader */
      var n = Math.min(PSP.length, Math.floor(t / 110) + 1), first = Math.max(0, n - 28), seed = 0x08800000;
      for (var i = first; i < n; i++) {
        var y = 2 + (i - first) * 8.4, s = PSP[i], hd = /^M\.|^\(/.test(s); seed = (seed * 1664525 + 1013904223) >>> 0;
        if (!s) continue;
        if (!hd) text(('0880' + ((seed >>> 8) & 0x7fffc).toString(16).toUpperCase()).slice(-8), 4, y, 6.5, '#5a5a5a');
        text(s, hd ? 4 : 66, y, 6.5, hd ? '#fff' : '#d2d2d2');
        if (!hd) text(i < n - 1 ? 'OK' : Math.round(i / (PSP.length - 1) * 100) + '%', W - 4, y, 6.5, i < n - 1 ? '#3cff5a' : '#78c8ff', 'right');
      }
      return;
    }
    var k = Math.min(1, (t - 3200) / 900);   /* startup logo, original artwork */
    text('M.A.J.I.N', 160, 40, 34, 'rgba(255,255,255,' + k + ')', 'center', 700);
    text('CB', 160, 88, 28, 'rgba(255,140,40,' + k + ')', 'center', 700);
    text('LANDING GEAR CONTROL BENCH', 160, 128, 8, 'rgba(190,190,190,' + k + ')', 'center');
    g.fillStyle = '#2858c8'; g.fillRect(0, 170, W, 1); g.fillStyle = '#143282'; g.fillRect(0, 171, W, 1);
    rr(110, 196, 100, 12, 3, '#555', true);
    var x = ((t - 3200) / 12) % 130 - 30;
    for (var b = 0; b < 3; b++) { var bx = 112 + x + b * 9; if (bx > 111 && bx < 200) { var gr = g.createLinearGradient(0, 198, 0, 206); gr.addColorStop(0, '#0a248c'); gr.addColorStop(.5, '#78aaff'); gr.addColorStop(1, '#0a248c'); g.fillStyle = gr; g.fillRect(bx, 198, 7, 8); } }
    text(['STARTING DISPLAY', 'CHECKING TOUCH PANEL', 'SEARCHING FOR U1', 'SEARCHING FOR CAMERA', 'READY'][Math.min(4, Math.floor((t - 3200) / 450))], 160, 222, 7, t > 5000 ? C.green : C.sec, 'center');
    if (t > 5600) { S2.mode = 'home'; U.u2Alive = true; event(1, 'U1 LINK OK'); }
  }
  function statusBar(title) {
    g.fillStyle = C.bg; g.fillRect(0, 0, W, 24); g.fillStyle = C.line; g.fillRect(0, 23.5, W, .5);
    text(title, 8, 7, 8, C.txt, 'left', 700);
    var d = new Date(); text(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), 312, 7, 8, C.sec, 'right');
    rr(228, 6, 36, 12, 3, U.power ? C.green : C.card2); text(U.power ? 'U1 OK' : 'STBY', 246, 8.5, 6.5, '#000', 'center', 700);
    if (S2.mode === 'page') text('‹ HOME', 120, 7, 8, C.blue, 'left', 700);
  }
  function drawHome(t) {
    var acc = CATCOL[S2.cat];
    S2.catPos += (S2.cat - S2.catPos) * .22; S2.itemPos += (S2.sel[S2.cat] - S2.itemPos) * .25;
    var bg = g.createLinearGradient(0, 24, 0, H); bg.addColorStop(0, '#000'); bg.addColorStop(1, mix('#000000', acc, .18)); g.fillStyle = bg; g.fillRect(0, 24, W, H - 24);
    for (var r = 0; r < 3; r++) {   /* the flowing waves */
      g.beginPath(); var base = 150 + r * 26, amp = 11 + r * 3, fr = .02 + r * .006, sp = .5 + r * .28, ph = r * 1.9, s = t / 1000;
      for (var x = 0; x <= W; x += 4) { var y = base + amp * Math.sin(x * fr + s * sp + ph) + 6 * Math.sin(x * fr * 2.3 - s * sp * .7); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = mix('#000000', acc, .35 + r * .1); g.lineWidth = 1.2; g.stroke();
    }
    statusBar('M.A.J.I.N CB');
    text(CAT[S2.cat], 10, 30, 9, acc, 'left', 700); text((S2.sel[S2.cat] + 1) + ' / ' + ITEMS[S2.cat].length, 312, 32, 7, C.sec, 'right');
    for (var k = 0; k < 5; k++) {
      var d = k - S2.catPos, close = Math.max(0, 1 - Math.abs(d)), cx = 64 + d * 62, cy = 66, rad = 16 + 4 * close;
      if (cx < -30 || cx > 350) continue;
      g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fillStyle = mix('#000000', CATCOL[k], .12 + .3 * close); g.fill(); g.strokeStyle = mix('#000000', CATCOL[k], .3 + .7 * close); g.lineWidth = 1.2; g.stroke();
      text(['CTL', 'TLS', 'REF', 'GMS', 'SYS'][k], cx, cy - 4, 7 + 2 * close, close > .5 ? '#fff' : C.ter, 'center', 700);
    }
    var list = ITEMS[S2.cat];
    for (var i = 0; i < list.length; i++) {
      var off = i - S2.itemPos, yc = 128 + off * 26; if (yc < 96 || yc > 236) continue;
      var sel = Math.abs(off) < .5, a = Math.max(0, 1 - Math.abs(off) * .2);
      if (sel) { rr(16, yc - 12, 288, 24, 5, mix('#000000', acc, .25)); g.fillStyle = acc; g.fillRect(16, yc - 9, 3, 18); }
      g.globalAlpha = a;
      rr(28, yc - 8, 16, 16, 4, sel ? acc : C.card2);
      text(list[i][0], 52, sel ? yc - 9 : yc - 5, sel ? 9 : 8, sel ? C.txt : C.sec, 'left', sel ? 700 : 500);
      if (sel) text(list[i][1], 52, yc + 2, 6.5, mix('#000000', acc, .9));
      g.globalAlpha = 1;
    }
  }
  function wheel(x, y, i) {
    var st = state(), col = !U.power ? C.ter : st === GS.MOVE ? C.orange : U.cmdDown ? (i === 0 || (i === 1 ? sensL() : sensR()) ? C.green : C.red) : C.ter;
    g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = col; g.fill(); text(['N', 'L', 'R'][i], x, y - 3.5, 7, '#000', 'center', 700);
  }
  function drawGear() {
    rr(8, 28, 148, 166, 8, C.card); text('UNDERCARRIAGE', 18, 36, 6.5, C.sec);
    g.fillStyle = '#323238'; g.beginPath(); g.moveTo(82, 46); g.lineTo(92, 64); g.lineTo(144, 116); g.lineTo(92, 102); g.lineTo(92, 140); g.lineTo(72, 140); g.lineTo(72, 102); g.lineTo(20, 116); g.lineTo(72, 64); g.closePath(); g.fill();
    rr(77, 70, 10, 16, 4, '#0e4678'); wheel(82, 104, 0); wheel(46, 124, 1); wheel(118, 124, 2);
    g.fillStyle = C.line; g.fillRect(18, 152, 128, .6);
    ['NOSE', 'LEFT', 'RIGHT'].forEach(function (n, i) { text(n, 33 + i * 49, 158, 6, C.sec, 'center'); text(angle(i) + '°', 33 + i * 49, 168, 10, C.txt, 'center', 700); });
    var st = state(), word = ['UP', 'MOVING', 'DOWN', 'UNSAFE', 'NO LINK', 'STANDBY'][st], wc = [C.txt, C.orange, C.green, C.red, C.sec, C.sec][st];
    var pct = Math.round(U.lp / 90 * 100);
    rr(164, 28, 148, 76, 8, C.card); text('GEAR STATUS', 174, 36, 6.5, C.sec); text(word, 174, 47, 20, wc, 'left', 700);
    text(st === GS.UP ? 'STOWED' : st === GS.MOVE ? 'IN TRANSIT ' + (U.cmdDown ? pct : 100 - pct) + '%' : st === GS.DOWN ? '3 GREEN LOCKED' : st === GS.UNSAFE ? 'GEAR DISAGREE' : 'S3 POWER OFF', 174, 75, 8, C.sec);
    rr(174, 95, 128, 4, 2, C.card2); if (st === GS.MOVE) rr(174, 95, Math.max(4, 128 * (U.cmdDown ? pct : 100 - pct) / 100), 4, 2, C.orange); else if (st === GS.DOWN) rr(174, 95, 128, 4, 2, C.green); else if (st === GS.UNSAFE) rr(174, 95, 128, 4, 2, C.red);
    var lab = st === GS.UP ? 'EXTEND' : st === GS.DOWN ? 'RETRACT' : st === GS.MOVE ? 'MOVING' : st === GS.UNSAFE ? 'RECYCLE' : 'STANDBY', bc = st === GS.UP || st === GS.DOWN ? C.blue : st === GS.UNSAFE ? C.orange : C.card2;
    rr(164, 112, 148, 40, 8, bc); text(lab, 238, 124, 14, bc === C.card2 ? C.sec : C.txt, 'center', 700);
    rr(164, 160, 70, 34, 8, C.card); text('FAULT', 172, 166, 6.5, C.sec); rr(172, 178, 30, 12, 6, U.remoteFault ? C.orange : C.card2); g.beginPath(); g.arc(U.remoteFault ? 196 : 178, 184, 5, 0, 7); g.fillStyle = '#fff'; g.fill();
    rr(242, 160, 70, 34, 8, C.card); text('CYCLES', 250, 166, 6.5, C.sec); text(String(U.cycles), 250, 176, 12, C.txt, 'left', 700);
    text(U.lastRefused ? 'LAST REQUEST REFUSED BY U1' : 'U1 CHECKS EVERY REQUEST', 160, 206, 7, U.lastRefused ? C.orange : C.ter, 'center');
  }
  var scope = [];
  function drawLive() {
    scope.push(U.lp / 90); if (scope.length > 240) scope.shift();
    rr(8, 28, 304, 112, 8, C.card); text('GEAR POSITION 8 SEC', 18, 36, 6.5, C.sec);
    g.strokeStyle = C.line; g.lineWidth = .5; for (var y = 0; y < 4; y++) { g.beginPath(); g.moveTo(18, 52 + y * 26); g.lineTo(302, 52 + y * 26); g.stroke(); }
    [[C.blue, 0], [C.green, 1], [C.cyan, 2]].forEach(function (c, j) { g.beginPath(); scope.forEach(function (v, i) { var x = 18 + i * 284 / 240, y = 130 - v * 76 - j; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = c[0]; g.lineWidth = 1.4; g.stroke(); });
    ['NOSE', 'LEFT', 'RIGHT'].forEach(function (n, i) { rr(8 + i * 103, 148, 98, 46, 8, C.card); text(n, 16 + i * 103, 154, 6.5, C.sec); text(angle(i) + '°', 16 + i * 103, 166, 16, C.txt, 'left', 700); });
    text('SW A ' + (sensL() ? '■' : '□') + '   SW B ' + (sensR() ? '■' : '□') + '   FAULT ' + (faultActive() ? 'ON' : 'OFF') + '   CMD ' + (U.cmdDown ? 'DOWN' : 'UP'), 160, 206, 7, C.sec, 'center');
  }
  var TESTS = ['U1 LINK', 'POWER SWITCH S3', 'LEFT SWITCH VS GEAR', 'RIGHT SWITCH VS GEAR', 'FAULT OFF', 'SD CARD'];
  function drawTest(t) {
    var e = t - S2.testT, n = Math.min(6, Math.floor(e / 450));
    if (!S2.testRes.length || S2.testT === 0) { S2.testT = t; S2.testRes = [U.power, U.power, sensL() === (U.cmdDown && U.lp >= 90), sensR() === (U.cmdDown && U.lp >= 90), !faultActive(), true]; }
    var pass = S2.testRes.filter(Boolean).length;
    text('SELF-TEST', 8, 30, 16, n === 6 ? (pass === 6 ? C.green : C.red) : C.txt, 'left', 700);
    text(n < 6 ? 'LIVE CHECKS - GEAR STILL' : (pass === 6 ? 'SELF-TEST PASSED 6/6' : 'SELF-TEST FAILED ' + pass + '/6'), 10, 52, 7, C.sec);
    TESTS.forEach(function (name, i) {
      var x = 8 + (i % 2) * 154, y = 68 + Math.floor(i / 2) * 42; rr(x, y, 150, 36, 8, C.card); text(name, x + 10, y + 14, 7, C.txt);
      if (i < n) { g.beginPath(); g.arc(x + 136, y + 18, 8, 0, 7); g.fillStyle = S2.testRes[i] ? C.green : C.red; g.fill(); text(S2.testRes[i] ? '✓' : '✕', x + 136, y + 13, 9, '#000', 'center', 700); }
      else if (i === n) { g.beginPath(); g.arc(x + 136, y + 18, 7, (t / 120) % 6.28, (t / 120) % 6.28 + 4); g.strokeStyle = C.blue; g.lineWidth = 2; g.stroke(); }
    });
    text('TAP TO RUN AGAIN', 160, 212, 7, C.ter, 'center');
  }
  function drawCam(t) {
    rr(40, 28, 240, 176, 6, '#0b0d10');
    var cx = 160, cy = 130; g.fillStyle = '#1c1f25'; g.fillRect(40, 150, 240, 54);
    g.fillStyle = '#3a3f48'; g.beginPath(); g.ellipse(cx, 86, 112, 22, 0, 0, 7); g.fill();
    [[-70, 1], [0, 0], [70, 2]].forEach(function (p) { var ext = U.lp / 90, len = 10 + 42 * ext; g.strokeStyle = '#9aa3ad'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + p[0], 96); g.lineTo(cx + p[0], 96 + len); g.stroke(); g.fillStyle = '#111'; g.beginPath(); g.arc(cx + p[0], 98 + len, 7 * (.5 + ext / 2), 0, 7); g.fill(); });
    for (var i = 0; i < 400; i++) { g.fillStyle = 'rgba(255,255,255,' + Math.random() * .05 + ')'; g.fillRect(40 + Math.random() * 240, 28 + Math.random() * 176, 1, 1); }
    text('● SIM', 50, 36, 7, C.red, 'left', 700); text('U3 · 240x176 MJPEG', 270, 36, 6.5, C.sec, 'right');
    text('ON THE BENCH: U2 JOINS "MAJIN-CAM" WHILE THIS PAGE IS OPEN', 160, 212, 6, C.ter, 'center');
  }
  function drawLog() {
    text('EVENT LOG', 8, 30, 16, C.txt, 'left', 700); text(EV.length + ' EVENTS', 310, 36, 7, C.sec, 'right');
    EV.slice(0, 7).forEach(function (e, i) { var y = 56 + i * 24; rr(8, y, 304, 20, 5, C.card); g.beginPath(); g.arc(20, y + 10, 4, 0, 7); g.fillStyle = [C.sec, C.green, C.orange, C.red][e.lvl] || C.sec; g.fill(); text(e.s, 30, y + 6, 7.5, C.txt); text((e.t / 1000).toFixed(1) + 's', 304, y + 6, 7, C.sec, 'right'); });
  }
  var NATO = 'ALFA BRAVO CHARLIE DELTA ECHO FOXTROT GOLF HOTEL INDIA JULIETT KILO LIMA MIKE NOVEMBER OSCAR PAPA QUEBEC ROMEO SIERRA TANGO UNIFORM VICTOR WHISKEY XRAY YANKEE ZULU'.split(' ');
  function drawApp(it) {
    text(it[0], 8, 30, 14, C.txt, 'left', 700); text(it[1], 10, 50, 7, C.sec);
    if (it[2] === 'nato') NATO.forEach(function (w, i) { text(w.charAt(0) + '  ' + w, 14 + Math.floor(i / 9) * 104, 68 + (i % 9) * 15, 8, i % 2 ? C.sec : C.txt); });
    else if (it[2] === 'sqk') [['7500', 'UNLAWFUL INTERFERENCE', C.red], ['7600', 'RADIO FAILURE (NORDO)', C.orange], ['7700', 'GENERAL EMERGENCY', C.red], ['1200', 'VFR (US)', C.sec], ['2000', 'NO ASSIGNED CODE (ICAO)', C.sec]].forEach(function (r, i) { rr(8, 68 + i * 26, 304, 22, 5, C.card); text(r[0], 18, 74 + i * 26, 10, r[2], 'left', 700); text(r[1], 72, 76 + i * 26, 7.5, C.txt); });
    else if (it[2] === 'ohm') { var V = S2.ohm.V, R = S2.ohm.R, I = V / R; rr(8, 66, 304, 120, 8, C.card); [['V', V + ' V'], ['R', R + ' Ω'], ['I', (I * 1000).toFixed(2) + ' mA'], ['P', (V * I * 1000).toFixed(1) + ' mW']].forEach(function (r, i) { text(r[0], 24, 78 + i * 26, 12, i < 2 ? C.blue : C.green, 'left', 700); text(r[1], 296, 78 + i * 26, 12, C.txt, 'right', 700); }); text('TAP TO CYCLE R: 220 · 330 · 470 · 1K · 10K', 160, 196, 7, C.ter, 'center'); }
    else if (it[2] === 'about') ['M.A.J.I.N CB  U2  v7 FINAL', 'FREENOVE ESP32-32E 2.8" TOUCH', 'TFT_eSPI + TJpg_Decoder', 'ESP-NOW CH 6 · CRC 0x5A', '2,722 LINES · 1ST PLACE DEC 2026', '', 'THIS SCREEN: A WEB EMULATION'].forEach(function (l, i) { text(l, 14, 70 + i * 16, 8, i === 4 ? C.orange : C.txt); });
    else if (it[2] === 'boot') { S2.mode = 'boot'; S2.bootT = now(); }
    else if (it[2] === 'setup') { rr(8, 66, 304, 120, 8, C.card); text('SERVO TRIM (DEG, TOWARD DOWN)', 18, 74, 7, C.sec); ['NOSE', 'LEFT', 'RIGHT'].forEach(function (n, i) { var y = 92 + i * 30; text(n, 18, y + 4, 9, C.txt); rr(150, y, 26, 20, 5, C.card2); text('−', 163, y + 4, 10, C.txt, 'center'); text((U.trim[i] > 0 ? '+' : '') + U.trim[i], 205, y + 4, 10, U.trim[i] ? C.blue : C.sec, 'center', 700); rr(234, y, 26, 20, 5, C.card2); text('+', 247, y + 4, 10, C.txt, 'center'); }); }
    else { rr(8, 70, 304, 110, 8, C.card); text('RUNS ON THE REAL BOARD', 160, 96, 10, C.txt, 'center', 700); text('THIS TOOL IS IN THE U2 FIRMWARE.', 160, 118, 7.5, C.sec, 'center'); text('OPEN "THE SOFTWARE" BELOW TO READ ITS CODE.', 160, 132, 7.5, C.sec, 'center'); }
  }
  function frame() {
    var t = now();
    tick(); paint();
    if (S2.mode === 'boot') drawBoot(t - S2.bootT);
    else {
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      if (S2.mode === 'home') drawHome(t);
      else { statusBar(S2.item[0]); var p = S2.item[2]; if (p === 'gear') drawGear(); else if (p === 'live') drawLive(); else if (p === 'test') drawTest(t); else if (p === 'cam') drawCam(t); else if (p === 'log') drawLog(); else drawApp(S2.item); }
    }
    pushDash();
    requestAnimationFrame(frame);
  }
  /* touch / click mapping in screen coordinates */
  function open(it) { S2.mode = 'page'; S2.item = it; S2.testT = 0; S2.testRes = []; sound('tap'); }
  cv.addEventListener('click', function (e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    if (S2.mode === 'boot') { S2.mode = 'home'; U.u2Alive = true; return; }
    if (S2.mode === 'home') {
      if (y > 40 && y < 92) { var k = Math.round((x - 64) / 62 + S2.catPos); if (k >= 0 && k < 5) { S2.cat = k; sound('tap'); } return; }
      if (y > 96) { var i = Math.round((y - 128) / 26 + S2.itemPos); var list = ITEMS[S2.cat]; if (i >= 0 && i < list.length) { if (i === S2.sel[S2.cat]) open(list[i]); else { S2.sel[S2.cat] = i; sound('tap'); } } }
      return;
    }
    if (y < 24 && x > 110 && x < 170) { S2.mode = 'home'; return; }
    var p = S2.item[2];
    if (p === 'gear') {
      if (x > 164 && y > 112 && y < 152) { var st = state(); if (st === GS.UP || st === GS.UNSAFE) request(true); else if (st === GS.DOWN) request(false); else request(!U.cmdDown); }
      if (x > 164 && x < 234 && y > 160) { U.remoteFault = !U.remoteFault; serial('U2 remote fault -> ' + (U.remoteFault ? 'ON' : 'off')); event(U.remoteFault ? 2 : 0, U.remoteFault ? 'SCREEN FAULT ON' : 'SCREEN FAULT OFF'); }
    } else if (p === 'test') { S2.testT = 0; S2.testRes = []; }
    else if (p === 'ohm') { var Rs = [220, 330, 470, 1000, 10000]; S2.ohm.R = Rs[(Rs.indexOf(S2.ohm.R) + 1) % Rs.length]; }
    else if (p === 'setup') { [0, 1, 2].forEach(function (i) { var yy = 92 + i * 30; if (y > yy && y < yy + 20) { if (x > 150 && x < 176) U.trim[i] = Math.max(-20, U.trim[i] - 2); if (x > 234 && x < 260) U.trim[i] = Math.min(20, U.trim[i] + 2); } }); }
  });
  cv.addEventListener('keydown', function (e) {
    if (S2.mode === 'home') {
      if (e.key === 'ArrowRight') S2.cat = Math.min(4, S2.cat + 1); else if (e.key === 'ArrowLeft') S2.cat = Math.max(0, S2.cat - 1);
      else if (e.key === 'ArrowDown') S2.sel[S2.cat] = Math.min(ITEMS[S2.cat].length - 1, S2.sel[S2.cat] + 1); else if (e.key === 'ArrowUp') S2.sel[S2.cat] = Math.max(0, S2.sel[S2.cat] - 1);
      else if (e.key === 'Enter' || e.key === ' ') open(ITEMS[S2.cat][S2.sel[S2.cat]]); else return;
      e.preventDefault();
    } else if (e.key === 'Escape' || e.key === 'Backspace') { S2.mode = 'home'; e.preventDefault(); }
  });

  /* ============================== phone dashboard (real page from the firmware) ============================== */
  var dash = $('[data-dash]'), lastJ = '';
  function statusJSON() {
    var l = U.lamps;
    return { state: ['UP', 'MOVING', 'DOWN', 'UNSAFE', 'UP', 'STANDBY'][state()], lever: U.lever ? 'DOWN' : 'UP', power: U.power ? 1 : 0, blue: l[0], yellow: l[1], green: l[2] && l[3] ? 1 : 0, greenL: l[2], greenR: l[3], greenN: l[4], red: l[5], sensL: sensL() ? 1 : 0, sensR: sensR() ? 1 : 0, fault: faultActive() ? 1 : 0, u2: U.u2Alive ? 1 : 0 };
  }
  window.__majinStatus = statusJSON;
  if (dash) fetch('majin/dashboard.html').then(function (r) { return r.text(); }).then(function (html) {
    /* the page polls /status; inside the frame, fetch('/status') answers from this simulator */
    var shim = '<script>(function(){var f=window.fetch;window.fetch=function(u,o){if(String(u).indexOf("/status")>-1){var s=parent.__majinStatus?parent.__majinStatus():{};return Promise.resolve(new Response(JSON.stringify(s),{headers:{"Content-Type":"application/json"}}))}return f.apply(this,arguments)}})();<\/script>';
    dash.srcdoc = html.replace('<head>', '<head>' + shim);
  }).catch(function () { dash.outerHTML = '<p class="mj-fine">The phone dashboard loads when this page is served from the site.</p>'; });
  function pushDash() {}

  /* ============================== the software: source viewer ============================== */
  var FILES = [['MAJIN_U1_hub.ino', 'U1 hub · gear authority, servos, lamps, ESP-NOW, dashboard'], ['MAJIN_U2_UI_v7.ino', 'U2 touch display · UI, link, sounds, tools, games'], ['MAJIN_U3_cam.ino', 'U3 camera · MJPEG stream']];
  var tabs = $('[data-ftabs]'), code = $('[data-code]'), meta = $('[data-fmeta]'), cache = {};
  function hl(src) {
    var KW = /\b(void|int|bool|uint8_t|uint16_t|uint32_t|int8_t|float|char|const|static|struct|enum|return|if|else|for|while|switch|case|default|break|continue|true|false|volatile|unsigned|long|sizeof|nullptr|define|include|ifdef|ifndef|endif|if|else)\b/g;
    return esc(src).split('\n').map(function (line) {
      var c = line.indexOf('//'), body = c > -1 ? line.slice(0, c) : line, com = c > -1 ? '<i>' + line.slice(c) + '</i>' : '';
      body = body.replace(/(&quot;.*?&quot;)/g, '<u>$1</u>').replace(KW, '<b>$1</b>').replace(/\b(0x[0-9A-Fa-f]+|\d+)\b/g, '<em>$1</em>').replace(/^(\s*#\w+)/, '<s>$1</s>');
      return '<span>' + body + com + '</span>';
    }).join('');
  }
  function show(i) {
    $$('[data-f]', tabs).forEach(function (b) { b.setAttribute('aria-selected', +b.dataset.f === i); });
    var f = FILES[i]; code.innerHTML = '<span class="mj-dim">Loading ' + f[0] + '…</span>';
    (cache[f[0]] ? Promise.resolve(cache[f[0]]) : fetch('majin/' + f[0]).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })).then(function (src) {
      cache[f[0]] = src; var n = src.split('\n').length;
      meta.innerHTML = '<b>' + esc(f[0]) + '</b> · ' + n.toLocaleString() + ' lines · ' + esc(f[1]) + ' · <a href="majin/' + esc(f[0]) + '" download>download</a>';
      code.innerHTML = hl(src);
    }).catch(function () { code.textContent = 'Could not load ' + f[0] + ' (open this page from the site, not as a local file).'; });
  }
  if (tabs) { tabs.innerHTML = FILES.map(function (f, i) { return '<button type="button" role="tab" data-f="' + i + '">' + f[0].replace('.ino', '') + '</button>'; }).join(''); $$('[data-f]', tabs).forEach(function (b) { b.addEventListener('click', function () { show(+b.dataset.f); }); }); show(0); }

  /* ============================== splash counters + reveal ============================== */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); var n = e.target.querySelector('[data-to]'); if (n) count(n); } }); }, { threshold: .25 }) : null;
  $$('.mj-rv').forEach(function (el) { io ? io.observe(el) : el.classList.add('in'); });
  function count(el) { var to = +el.dataset.to, t0 = now(), d = still ? 1 : 1200; (function f() { var k = Math.min(1, (now() - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e).toLocaleString(); if (k < 1) requestAnimationFrame(f); })(); }

  serial('=== M.A.J.I.N CB  U1 hub  v7 FINAL ===  (browser simulation)');
  serial('S3 power switch: ON   lever: UP');
  serial('AP "MAJIN-CB-Gear" ch 6: OK   IP 192.168.4.1');
  serial('ESP-NOW ready (broadcast, channel 6)');
  S2.bootT = now();
  requestAnimationFrame(frame);
  setTimeout(runBIT, 400);
})();
