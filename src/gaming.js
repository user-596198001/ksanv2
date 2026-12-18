/* KSAN gaming hub (work in progress): a grey, medium-haired cat who answers to commands. */
(function () {
  'use strict';
  var root = document.querySelector('[data-gaming]'); if (!root) return;
  var KEY = 'ksan.cat', cat = root.querySelector('[data-cat]'), say = root.querySelector('[data-say]'), form = root.querySelector('[data-cmd]'), inp = form.c, hearts = root.querySelector('[data-hearts]');
  function load() { try { return Object.assign({ name: 'Mochi', joy: 70, food: 70, nrg: 80, t: Date.now(), pets: 0 }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { name: 'Mochi', joy: 70, food: 70, nrg: 80, t: Date.now(), pets: 0 }; } }
  var S = load();
  (function decay() { var h = (Date.now() - S.t) / 3600000; S.food = Math.max(0, S.food - h * 4); S.joy = Math.max(0, S.joy - h * 3); S.nrg = Math.min(100, S.nrg + h * 6); S.t = Date.now(); })();
  function save() { S.t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bars() { root.querySelectorAll('[data-bar]').forEach(function (b) { var v = S[b.dataset.bar]; b.style.setProperty('--v', (v / 100).toFixed(3)); b.setAttribute('aria-valuenow', Math.round(v)); }); root.querySelector('[data-name]').textContent = S.name; }
  var sayT = 0, actT = 0;
  function talk(t) { say.textContent = t; say.classList.remove('on'); void say.offsetWidth; say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(function () { say.classList.remove('on'); }, 3600); }
  function act(cls, ms) { cat.classList.remove('pet', 'eat', 'play', 'nap', 'dance', 'hop', 'loaf'); void cat.getBoundingClientRect(); cat.classList.add(cls); clearTimeout(actT); if (ms) actT = setTimeout(function () { cat.classList.remove(cls); }, ms); }
  function heart(n) { for (var i = 0; i < (n || 3); i++) { var h = document.createElement('i'); h.textContent = '♥'; h.style.setProperty('--x', (Math.random() * 120 - 60).toFixed(0) + 'px'); h.style.animationDelay = (i * 120) + 'ms'; hearts.appendChild(h); setTimeout(function (x) { return function () { x.remove(); }; }(h), 1600 + i * 120); } }
  var CMDS = {
    pet: function () { S.joy = clamp(S.joy + 8); S.pets++; act('pet', 1400); heart(3); talk(S.pets % 10 === 0 ? S.name + ' leans in. That\'s pet #' + S.pets + '.' : ['prrrrr…', 'mrrp!', '*slow blink*', 'more. MORE.'][S.pets % 4]); },
    feed: function () { if (S.food > 92) { act('hop', 700); return talk(S.name + ' sniffs the bowl and walks off. Full.'); } S.food = clamp(S.food + 30); act('eat', 1800); talk('nom nom nom'); },
    treat: function () { S.joy = clamp(S.joy + 12); S.food = clamp(S.food + 6); act('hop', 900); heart(2); talk('!!! (a treat)'); },
    play: function () { if (S.nrg < 15) { act('nap', 0); return talk(S.name + ' is too sleepy to play.'); } S.joy = clamp(S.joy + 14); S.nrg = clamp(S.nrg - 18); S.food = clamp(S.food - 6); act('play', 1800); talk('*pounces on the cursor*'); },
    nap: function () { S.nrg = clamp(S.nrg + 35); act('nap', 0); talk('zzz…'); },
    wake: function () { act('hop', 700); talk('*stretches* …mrrow?'); },
    dance: function () { S.joy = clamp(S.joy + 6); act('dance', 2200); talk('♪ wiggle wiggle ♪'); },
    loaf: function () { act('loaf', 0); talk(S.name + ' has become a loaf.'); },
    meow: function () { act('hop', 600); talk(['meow.', 'MEOW.', 'mew?', 'mrrrow!'][Math.floor(Math.random() * 4)]); },
    status: function () { talk('Happy ' + Math.round(S.joy) + '% · Fed ' + Math.round(S.food) + '% · Energy ' + Math.round(S.nrg) + '%'); },
    name: function (a) { var n = a.join(' ').trim().slice(0, 16).replace(/[^\w .'-]/g, ''); if (!n) return talk('My name is ' + S.name + '. Try: name <something>'); S.name = n; talk('…fine. I\'m ' + n + ' now.'); },
    help: function () { talk('pet · feed · treat · play · nap · wake · dance · loaf · meow · status · name <x>'); }
  };
  function run(line) { var a = line.trim().toLowerCase().split(/\s+/), c = a.shift(); if (!c) return; var f = CMDS[c]; if (!f) { act('hop', 600); return talk(S.name + ' tilts their head. ("' + c.slice(0, 14) + '"?)'); } if (c !== 'name') f(a); else f(line.trim().split(/\s+/).slice(1)); save(); bars(); }
  form.addEventListener('submit', function (e) { e.preventDefault(); run(inp.value); inp.value = ''; });
  root.querySelectorAll('[data-do]').forEach(function (b) { b.addEventListener('click', function () { run(b.dataset.do); }); });
  cat.addEventListener('click', function () { run('pet'); });
  /* eyes follow the pointer a little (transform only) */
  var eyes = cat.querySelectorAll('.c-pupil'), box = cat.getBoundingClientRect(), raf = 0, px = 0, py = 0;
  addEventListener('resize', function () { box = cat.getBoundingClientRect(); });
  addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(function () { raf = 0; box = cat.getBoundingClientRect(); var dx = (px - (box.left + box.width / 2)) / box.width, dy = (py - (box.top + box.height * .45)) / box.height; var x = Math.max(-1, Math.min(1, dx)) * 3, y = Math.max(-1, Math.min(1, dy)) * 2.4; eyes.forEach(function (p) { p.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)'; }); }); }, { passive: true });
  bars(); talk(S.food < 30 ? S.name + ' stares at the empty bowl.' : 'mrrp. (type a command)');
})();
