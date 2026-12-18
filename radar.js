/* KSAN radar — draws a sweeping 180° radar scope on a <canvas>.
   Used by the ESP32 radar project page and the Radar app in KSAN OS.
   Simulated echoes by default; call scope.feed(angleDeg, distanceCm)
   to plot real readings instead (e.g. from the ESP32 over WebSocket). */
(function () {
  function css(v, el) { return getComputedStyle(el || document.documentElement).getPropertyValue(v).trim() || '#ff4f00'; }

  function Radar(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var range = opts.range || 200;            // cm at the outer ring
    var speed = opts.speed || 60;             // degrees per second
    var echoes = [];                          // {a, d, t}
    var angle = 0, dir = 1, last = performance.now(), running = true, sim = opts.simulate !== false;
    var listeners = [];
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
    var targets = [{ a: 38, d: 120 }, { a: 74, d: 60 }, { a: 118, d: 155 }, { a: 150, d: 90 }];

    function size() {
      var r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.width * .56 * dpr);
      canvas.style.height = (r.width * .56) + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function simulated(a) {   /* return a distance if a simulated target sits near this angle */
      var hit = null;
      targets.forEach(function (t) {
        var wob = Math.sin(performance.now() / 1400 + t.a) * 6;
        if (Math.abs(a - t.a) < 4) hit = t.d + wob;
      });
      return hit;
    }
    function feed(a, d) {
      if (!isFinite(a) || !isFinite(d)) return;
      sim = false;
      angle = Math.max(0, Math.min(180, a));
      if (d > 0 && d <= range) echoes.push({ a: angle, d: d, t: performance.now() });
    }
    function draw(now) {
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w) return;
      var cx = w / 2, cy = h - 18, R = Math.min(w / 2 - 16, h - 34);
      if (!(R > 12)) return;
      var ink = css('--text', canvas), faint = css('--line-strong', canvas), acc = css('--accent', canvas);
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1;
      /* rings + spokes */
      ctx.strokeStyle = faint; ctx.fillStyle = faint; ctx.font = '10px "Geist Mono", ui-monospace, monospace';
      for (var i = 1; i <= 4; i++) {
        ctx.beginPath(); ctx.arc(cx, cy, R * i / 4, Math.PI, 2 * Math.PI); ctx.stroke();
        ctx.fillText(Math.round(range * i / 4) + 'cm', cx + R * i / 4 - 30, cy + 12);
      }
      for (var s = 0; s <= 180; s += 30) {
        var ra = (180 - s) * Math.PI / 180;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ra) * R, cy - Math.sin(ra) * R); ctx.stroke();
        ctx.fillText(s + '°', cx + Math.cos(ra) * (R + 6) - 8, cy - Math.sin(ra) * (R + 6));
      }
      /* sweep wedge */
      var sa = (180 - angle) * Math.PI / 180;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'transparent'); g.addColorStop(1, acc);
      ctx.save(); ctx.globalAlpha = .16; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, -sa - dir * .35, -sa, dir < 0); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.strokeStyle = acc; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sa) * R, cy - Math.sin(sa) * R); ctx.stroke();
      /* echoes fade over 2.4s */
      echoes = echoes.filter(function (e) { return now - e.t < 2400; });
      echoes.forEach(function (e) {
        var age = (now - e.t) / 2400, ea = (180 - e.a) * Math.PI / 180, er = e.d / range * R;
        ctx.globalAlpha = 1 - age; ctx.fillStyle = acc;
        ctx.beginPath(); ctx.arc(cx + Math.cos(ea) * er, cy - Math.sin(ea) * er, 3.2, 0, 7); ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
    }
    function loop(now) {
      if (!canvas.isConnected) { running = false; return; }
      var dt = Math.min(.1, (now - last) / 1000); last = now;
      if (sim) {
        angle += dir * speed * dt;
        if (angle >= 180) { angle = 180; dir = -1; } else if (angle <= 0) { angle = 0; dir = 1; }
        var d = simulated(angle);
        if (d) echoes.push({ a: angle, d: d, t: now });
      }
      draw(now);
      listeners.forEach(function (fn) { fn(angle, echoes.length ? echoes[echoes.length - 1] : null); });
      if (running && !still) requestAnimationFrame(loop);
    }
    size();
    window.addEventListener('resize', size);
    if (window.ResizeObserver) new ResizeObserver(size).observe(canvas);
    if (still) { angle = 70; targets.forEach(function (t) { echoes.push({ a: t.a, d: t.d, t: performance.now() }); }); draw(performance.now()); }
    else requestAnimationFrame(loop);
    return {
      feed: feed,
      onTick: function (fn) { listeners.push(fn); },
      setRange: function (r) { range = Math.max(20, r); },
      setSpeed: function (v) { speed = Math.max(5, Math.min(240, v)); },
      reset: function () { echoes = []; sim = true; },
      get angle() { return angle; },
      stop: function () { running = false; }
    };
  }
  window.KSANRadar = Radar;
  document.querySelectorAll('canvas[data-radar]').forEach(function (c) { Radar(c); });
})();
