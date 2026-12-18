/* 1337© Lounge — Byte, a pocket pet in the spirit of the 90s
   keychain toys (original pixel art). It hatches, grows through four stages
   and its adult form follows how well it's cared for. Stats drop in real
   time, also while the tab is closed (capped so a weekend away isn't cruel).
   Meals and medicine cost chips; the guessing game earns chips back.
   Kept in this browser: ksan.lounge.pet                                  */
(function () {
  'use strict';
  var KC = window.KC, esc = KC.esc, KEY = 'ksan.lounge.pet';
  var HOUR = 3600e3, DAY = 3 * HOUR;          /* one pet "day" = 3 real hours */
  var RATE = { hunger: 100 / (9 * HOUR), happy: 100 / (11 * HOUR), energy: 100 / (14 * HOUR), clean: 100 / (16 * HOUR) };
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(P) { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} }
  function fresh(name) { var t = Date.now(); return { name: name || 'Byte', born: t, t: t, hunger: 80, happy: 80, energy: 90, clean: 100, weight: 5, poops: 0, sick: false, asleep: false, care: [], gone: false, form: null, gen: 1 }; }
  function stage(P) { var a = (Date.now() - P.born) / DAY; return a < 1 / 360 ? 'egg' : a < 1 ? 'baby' : a < 3 ? 'child' : a < 6 ? 'teen' : 'adult'; }
  function ageText(P) { var d = (Date.now() - P.born) / DAY; return d < 1 ? Math.floor((Date.now() - P.born) / 60e3) + ' min' : d.toFixed(1) + ' days'; }
  /* advance the clock: decay, poops, sickness, running away */
  function tick(P) {
    var now = Date.now(), dt = Math.min(now - P.t, 30 * HOUR); P.t = now; if (stage(P) === 'egg' || P.gone) return P;
    var slow = P.asleep ? .35 : 1;
    P.hunger = Math.max(0, P.hunger - RATE.hunger * dt * slow); P.happy = Math.max(0, P.happy - RATE.happy * dt * slow);
    P.energy = P.asleep ? Math.min(100, P.energy + dt * 100 / (3 * HOUR)) : Math.max(0, P.energy - RATE.energy * dt);
    P.clean = Math.max(0, P.clean - RATE.clean * dt * (1 + P.poops * .5));
    var newPoops = Math.floor(dt / (2.5 * HOUR) + (Math.random() < (dt % (2.5 * HOUR)) / (2.5 * HOUR) ? 1 : 0)); P.poops = Math.min(4, P.poops + newPoops);
    if (!P.sick && (P.clean < 20 || P.hunger < 8) && Math.random() < dt / (2 * HOUR)) P.sick = true;
    var avg = (P.hunger + P.happy + P.energy + P.clean) / 4; P.care.push(Math.round(avg)); if (P.care.length > 200) P.care.shift();
    if (P.hunger <= 0 && P.happy <= 5 && P.sick) P.neglect = (P.neglect || 0) + dt; else P.neglect = 0;
    if (P.neglect > 24 * HOUR) P.gone = true;
    if (stage(P) === 'adult' && !P.form) { var c = P.care.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, P.care.length); P.form = c >= 70 ? 'ace' : c >= 45 ? 'pilot' : 'gremlin'; }
    return P;
  }
  /* ---------- pixel art (original). 16x16 per frame, '.' clear ---------- */
  var PAL = { k: '#1b1d22', w: '#f4f1e8', y: '#ffd23f', o: '#ff8c42', b: '#4cc9f0', g: '#7bd389', p: '#c77dff', r: '#ef476f', s: '#9aa0a8', d: '#3a3f47' };
  var SPR = {
    egg: ['......kkkk......', '....kkwwwwkk....', '...kwwwwwwwwk...', '..kwwyywwwwwwk..', '..kwwyywwwwwwk..', '.kwwwwwwwwyywwk.', '.kwwwwwwwwyywwk.', '.kwwyywwwwwwwwk.', '.kwwyywwwwwwwwk.', '.kwwwwwwwyywwwk.', '..kwwwwwwyywwk..', '..kwwwwwwwwwwk..', '...kwwwwwwwwk...', '....kkwwwwkk....', '......kkkk......', '................'],
    baby: ['................', '................', '................', '......kkkk......', '....kkbbbbkk....', '...kbbbbbbbbk...', '...kbwkbbwkbk...', '..kbbkkbbkkbbk..', '..kbbbbbbbbbbk..', '..kbbbbrrbbbbk..', '..kbbbbbbbbbbk..', '...kbbbbbbbbk...', '....kkbbbbkk....', '.....k.kk.k.....', '................', '................'],
    child: ['................', '.....kk..kk.....', '....kbbk.kbbk...', '....kbbkkkbbk...', '...kbbbbbbbbbk..', '..kbbwkbbbwkbbk.', '..kbbkkbbbkkbbk.', '..kbbbbbbbbbbbk.', '..kbbbbrrrbbbbk.', '...kbbbbbbbbbk..', '...kbbbbbbbbbk..', '....kbbbbbbbk...', '....kbk...kbk...', '....kk.....kk...', '................', '................'],
    teen: ['.....kk...kk....', '....kgk...kgk...', '....kggk.kggk...', '...kgggkkkgggk..', '..kgggggggggggk.', '..kggwkgggwkggk.', '..kggkkgggkkggk.', '..kgggggggggggk.', '..kggggrrrggggk.', '..kgggggggggggk.', '...kgggggggggk..', '..kkgggggggggkk.', '..k.kgggggggk.k.', '....kgk...kgk...', '....kk.....kk...', '................'],
    ace: ['....yyyyyyyy....', '...ykkkkkkkkky..', '..ykppppppppky..', '..kppwwppwwppk..', '.kppwkkppwkkppk.', '.kpppkkppkkpppk.', '.kppppppppppppk.', '.kpppprrrrppppk.', '.kppppprrpppppk.', '..kppppppppppk..', '.kkppppppppppkk.', 'kppkppppppppkppk', 'kk.kppppppppk.kk', '...kppk..kppk...', '...kkk....kkk...', '................'],
    pilot: ['....ssssssss....', '...skkkkkkkkks..', '..skbbbbbbbbks..', '..kbsswbbswsbk..', '.kbbsskbbskssbk.', '.kbbbkkbbkkbbbk.', '.kbbbbbbbbbbbbk.', '.kbbbbbrrbbbbbk.', '.kbbbbbbbbbbbbk.', '..kbbbbbbbbbbk..', '.kkbbbbbbbbbbkk.', 'kbbkbbbbbbbbkbbk', 'kk.kbbbbbbbbk.kk', '...kbbk..kbbk...', '...kkk....kkk...', '................'],
    gremlin: ['..k..........k..', '..kk........kk..', '..kokkkkkkkkok..', '..koooooooooook.', '.kooykooooykook.', '.koookkookkoook.', '.kooooooooooook.', '.koookkkkkkoook.', '.koookwkwkwoook.', '..kooooooooook..', '..kooooooooook..', '...kooooooook...', '...kok....kok...', '...kk......kk...', '................', '................'],
    poop: ['....k...', '...kdk..', '..kdddk.', '.kdddddk', 'kddddddk', '.kkkkkk.']
  };
  function sprite(name) { return SPR[name] || SPR.baby; }

  KC.register('pet', { title: 'Byte', mount: function (host) {
    var P = load(), alive = true, raf = 0, msg = '', fx = null, game = null;
    host.innerHTML = '<div class="pet"><div class="pet-shell"><div class="pet-screen"><canvas data-pc width="256" height="192" aria-label="Your pet"></canvas><div class="pet-bars" data-bars></div></div>' +
      '<div class="pet-btns"><button type="button" data-a="feed">Meal<small>◆ 50</small></button><button type="button" data-a="snack">Snack<small>◆ 20</small></button><button type="button" data-a="play">Play<small>win ◆</small></button><button type="button" data-a="clean">Clean</button><button type="button" data-a="sleep">Lights</button><button type="button" data-a="med">Medicine<small>◆ 100</small></button></div></div>' +
      '<aside class="pet-side"><h2 data-name></h2><dl class="pet-info" data-info></dl><p class="kc-msg" data-msg></p><div class="pet-game" data-game></div>' +
      '<details class="kc-info"><summary>How Byte works</summary><div><p>One pet day is three real hours. Hunger, happiness, energy and cleanliness drop over time, even with the tab closed (up to 30 hours\' worth). Keep it fed, play with it, clean up, and turn the lights off when it\'s tired. Its adult form depends on the care it got: <b>Ace</b>, <b>Pilot</b> or <b>Gremlin</b>.</p><p>Neglect it badly for a day and it runs away. Nothing worse happens.</p></div></details>' +
      '<div class="kc-row"><button type="button" class="kc-btn sm" data-rename>Rename</button><button type="button" class="kc-btn sm" data-new>New egg</button></div></aside></div>';
    var cv = host.querySelector('[data-pc]'), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!P) { P = fresh(); save(P); msg = 'An egg! Keep it warm. It hatches in a few seconds.'; }
    function say(m) { msg = m; host.querySelector('[data-msg]').textContent = m; }
    function bars() {
      var b = [['Hunger', P.hunger, 'y'], ['Happy', P.happy, 'p'], ['Energy', P.energy, 'b'], ['Clean', P.clean, 'g']];
      host.querySelector('[data-bars]').innerHTML = b.map(function (x) { return '<div><small>' + x[0] + '</small><i class="c-' + x[2] + '"><b style="transform:scaleX(' + (x[1] / 100).toFixed(3) + ')"></b></i></div>'; }).join('');
      var st = stage(P), form = P.form ? { ace: 'Ace', pilot: 'Pilot', gremlin: 'Gremlin' }[P.form] : st.charAt(0).toUpperCase() + st.slice(1);
      host.querySelector('[data-name]').textContent = P.name;
      host.querySelector('[data-info]').innerHTML = '<div><dt>Stage</dt><dd>' + (P.gone ? 'Ran away' : form) + '</dd></div><div><dt>Age</dt><dd>' + ageText(P) + '</dd></div><div><dt>Weight</dt><dd>' + P.weight + ' g</dd></div><div><dt>Status</dt><dd>' + (P.gone ? '—' : P.sick ? 'Sick' : P.asleep ? 'Asleep' : P.hunger < 25 ? 'Hungry' : P.happy < 25 ? 'Sad' : P.energy < 20 ? 'Sleepy' : 'Happy') + '</dd></div><div><dt>Generation</dt><dd>' + P.gen + '</dd></div>';
      host.querySelector('[data-msg]').textContent = msg;
    }
    function pix(spr, x, y, s, flip) { for (var r = 0; r < spr.length; r++) for (var c = 0; c < spr[r].length; c++) { var ch = spr[r][flip ? spr[r].length - 1 - c : c]; if (ch !== '.') { g.fillStyle = PAL[ch]; g.fillRect(x + c * s, y + r * s, s, s); } } }
    function frame(t) {
      raf = 0; if (!alive) return;
      var st = stage(P), W = 256, H = 192;
      g.fillStyle = P.asleep ? '#1c2233' : '#c9d6a3'; g.fillRect(0, 0, W, H);
      g.fillStyle = P.asleep ? '#141a28' : '#b7c58f'; for (var i = 0; i < W; i += 8) g.fillRect(i, 160, 4, 2);
      if (P.gone) { g.fillStyle = '#3a3f47'; g.font = '700 14px "Geist Mono", monospace'; g.textAlign = 'center'; g.fillText(esc(P.name) + ' ran away…', 128, 90); g.fillText('Hatch a new egg', 128, 112); }
      else {
        var bob = Math.round(Math.sin(t / 300) * 2), walk = st === 'egg' ? 0 : P.asleep ? 0 : Math.round(Math.sin(t / 1400) * 40), flip = Math.cos(t / 1400) < 0, spr = sprite(st === 'adult' ? P.form || 'pilot' : st);
        if (st === 'egg') { var wob = Math.sin(t / 120) * (((t / 900) | 0) % 3 === 0 ? 2 : 0); g.save(); g.translate(128, 150); g.rotate(wob * .04); pix(spr, -32, -64, 4, false); g.restore(); }
        else pix(spr, 96 + walk, 88 + (P.asleep ? 6 : bob), 4, flip);
        for (var k = 0; k < P.poops; k++) pix(SPR.poop, 16 + k * 26, 140, 3, false);
        if (P.asleep) { g.fillStyle = '#e8e8ff'; g.font = '700 12px "Geist Mono", monospace'; for (var z = 0; z < 3; z++) g.fillText('z', 170 + z * 10, 80 - z * 12 - ((t / 200) % 10)); }
        if (P.sick && !P.asleep) { g.fillStyle = '#ef476f'; g.fillRect(200, 20, 6, 18); g.fillRect(194, 26, 18, 6); }
        if (fx && t - fx.t < 1400) { g.font = '20px serif'; g.textAlign = 'center'; g.fillText(fx.e, 128 + walk + 32, 80 - (t - fx.t) / 40); }
      }
      if (stage(P) !== st) bars();
      raf = requestAnimationFrame(frame);
    }
    function act(a) {
      tick(P); var st = stage(P);
      if (P.gone) return say('Hatch a new egg to start again.');
      if (st === 'egg') return say('Still an egg. Give it a moment.');
      if (P.asleep && a !== 'sleep') return say(P.name + ' is asleep. Turn the lights on first.');
      if (a === 'feed') { if (P.hunger > 95) return say(P.name + ' is full.'); if (!KC.wallet.take(50, 'pet', null, 'meal')) return say('Not enough chips.'); P.hunger = Math.min(100, P.hunger + 35); P.weight++; fx = { e: '🍙', t: performance.now() }; say('Nom. Hunger +35.'); }
      if (a === 'snack') { if (!KC.wallet.take(20, 'pet', null, 'snack')) return say('Not enough chips.'); P.happy = Math.min(100, P.happy + 15); P.hunger = Math.min(100, P.hunger + 5); P.weight += 2; fx = { e: '🍬', t: performance.now() }; say('A treat! Happy +15, weight +2.'); if (P.weight > 40) say('A treat… but ' + P.name + ' is getting heavy. Play more.'); }
      if (a === 'clean') { if (!P.poops && P.clean > 90) return say('Already spotless.'); P.poops = 0; P.clean = 100; fx = { e: '✨', t: performance.now() }; say('All clean.'); }
      if (a === 'sleep') { P.asleep = !P.asleep; say(P.asleep ? 'Lights off. Energy refills faster while it sleeps.' : 'Good morning!'); }
      if (a === 'med') { if (!P.sick) return say(P.name + ' isn\'t sick.'); if (!KC.wallet.take(100, 'pet', null, 'medicine')) return say('Not enough chips.'); P.sick = false; fx = { e: '💊', t: performance.now() }; say('Feeling better.'); }
      if (a === 'play') { if (P.energy < 10) return say(P.name + ' is too tired to play.'); return startGame(); }
      save(P); bars(); KC.sfx('chip');
    }
    /* guessing game: which way will Byte look? 5 rounds, 3+ right wins chips */
    function startGame() {
      game = { round: 0, right: 0 };
      var el = host.querySelector('[data-game]');
      function show() {
        if (game.round >= 5) { var won = game.right >= 3, prize = game.right * 10; P.happy = Math.min(100, P.happy + 10 + game.right * 4); P.energy = Math.max(0, P.energy - 12); P.weight = Math.max(3, P.weight - 1);
          if (won) KC.wallet.give(prize, 'pet', null, 'game'); el.innerHTML = '<p><b>' + game.right + ' / 5</b> ' + (won ? '· you won ' + KC.wallet.fmt(prize) + '!' : '· no prize this time.') + '</p>'; save(P); bars(); game = null; KC.sfx(won ? 'win' : 'tick'); return; }
        el.innerHTML = '<p>Round ' + (game.round + 1) + ' of 5 · which way will ' + esc(P.name) + ' look?</p><div class="kc-row"><button type="button" class="kc-btn" data-g="0">◀ Left</button><button type="button" class="kc-btn" data-g="1">Right ▶</button></div>';
        el.querySelectorAll('[data-g]').forEach(function (b) { b.addEventListener('click', function () {
          KC.fair.round('pet', 1).then(function (rng) { var side = rng.int(2), ok = side === +b.dataset.g; if (ok) game.right++; game.round++; fx = { e: ok ? '⭐' : '💨', t: performance.now() }; KC.sfx(ok ? 'chip' : 'tick'); show(); });
        }); });
      }
      show();
    }
    host.querySelectorAll('[data-a]').forEach(function (b) { b.addEventListener('click', function () { act(b.dataset.a); }); });
    host.querySelector('[data-rename]').addEventListener('click', function () { var n = prompt('Name your pet', P.name); if (n && n.trim()) { P.name = n.replace(/[<>]/g, '').trim().slice(0, 12); save(P); bars(); } });
    host.querySelector('[data-new]').addEventListener('click', function () { if (!P.gone && !confirm('Start over with a new egg? ' + P.name + ' will be gone.')) return; var gen = (P.gen || 1) + 1; P = fresh(); P.gen = gen; save(P); say('A new egg.'); bars(); });
    tick(P); save(P); bars(); raf = requestAnimationFrame(frame);
    var iv = setInterval(function () { tick(P); save(P); bars(); }, 15000);
    return { unmount: function () { alive = false; cancelAnimationFrame(raf); clearInterval(iv); } };
  } });
  KC.fair.verifiers.pet = function (rng) { return 'Byte looks ' + (rng.int(2) ? 'right' : 'left'); };
})();
