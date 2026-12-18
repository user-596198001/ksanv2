/* 1337© Lounge — motion and sound.
   KC.fx.deal(card, fromEl)      slide a card in from the shoe
   KC.fx.count(el, from, to)     roll a number
   KC.fx.burst(el, big)          confetti for wins
   KC.fx.float(el, text, cls)    "+◆ 250" that drifts up
   KC.sfx(name)                  chip, card, spin, tick, win, big, lose     */
(function () {
  'use strict';
  var KC = window.KC = window.KC || {};
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  KC.still = still;
  KC.wait = function (ms) { return new Promise(function (r) { setTimeout(r, still ? Math.min(ms, 60) : ms); }); };
  KC.fx = {
    deal: function (el, from, delay) {
      if (still || !from) return;
      var a = from.getBoundingClientRect(), b = el.getBoundingClientRect();
      el.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) rotate(-12deg) scale(.7)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', delay: delay || 0, fill: 'backwards' });
    },
    flip: function (el) { if (!still) el.animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); },
    chip: function (el) { if (!still && el) el.animate([{ transform: 'translateY(-24px) scale(1.15)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.5,.5,1)' }); },
    count: function (el, from, to, ms) {
      if (!el) return; if (still || from === to) { el.textContent = KC.wallet.fmt(to); return; }
      var t0 = performance.now(), d = ms || 700;
      (function f(t) { var p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3); el.textContent = KC.wallet.fmt(Math.round(from + (to - from) * e)); if (p < 1) requestAnimationFrame(f); })(t0);
    },
    float: function (host, text, cls) {
      var s = document.createElement('span'); s.className = 'kc-float ' + (cls || ''); s.textContent = text; host.appendChild(s);
      setTimeout(function () { s.remove(); }, still ? 600 : 1600);
    },
    burst: function (host, big) {
      if (still || !host) return;
      var c = document.createElement('canvas'), r = host.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      c.className = 'kc-confetti'; c.width = r.width * d; c.height = r.height * d; host.appendChild(c);
      var g = c.getContext('2d'), N = big ? 160 : 60, P = [], cols = ['#e6b422', '#f4e3a1', '#c0392b', '#1f8a4c', '#ffffff', '#2a6fd6'];
      for (var i = 0; i < N; i++) P.push({ x: r.width / 2, y: r.height * .45, vx: (Math.random() - .5) * (big ? 14 : 9), vy: -Math.random() * (big ? 13 : 9) - 2, s: 3 + Math.random() * 4, a: Math.random() * 6, c: cols[i % cols.length] });
      var t0 = performance.now();
      (function f(t) {
        g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height);
        P.forEach(function (p) { p.vy += .32; p.x += p.vx; p.y += p.vy; p.a += .2; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); });
        if (t - t0 < 2200) requestAnimationFrame(f); else c.remove();
      })(t0);
    },
    shake: function (el) { if (!still && el) el.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 220 }); },
  };

  /* sounds: small WAV files in assets/sounds, played from a pool */
  var muted = false; try { muted = localStorage.getItem('ksan.casino.mute') === '1'; } catch (e) {}
  var base = (document.currentScript && document.currentScript.src || '').replace(/components\/[^/]*$/, '') + 'assets/sounds/';
  var pool = {};
  KC.sfx = function (name) {
    if (muted) return;
    try { var a = pool[name] = pool[name] || []; var s = a.filter(function (x) { return x.paused || x.ended; })[0]; if (!s) { if (a.length > 5) return; s = new Audio(base + name + '.wav'); s.volume = name === 'tick' ? .25 : .5; a.push(s); } s.currentTime = 0; var p = s.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  };
  KC.sfx.muted = function (v) { if (v === undefined) return muted; muted = !!v; try { localStorage.setItem('ksan.casino.mute', muted ? '1' : '0'); } catch (e) {} };
})();
