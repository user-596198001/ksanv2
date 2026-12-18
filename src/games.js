/* KSAN Arcade: Stack, 2048, Mines, Snake and Final Approach.
   window.KSANArcade(host, ctx) mounts the arcade. Each game pauses when its
   window is hidden and stops completely when closed. Best scores are kept
   in localStorage (ksan.games). */
(function () {
  'use strict';
  var GAMES = [
    ['stack', 'Stack', 'Falling blocks. Clear lines, chase levels.'],
    ['2048', '2048', 'Slide and merge to 2048.'],
    ['mines', 'Mines', 'Clear the field without a bang.'],
    ['snake', 'Snake', 'Eat, grow, don\'t bite yourself.'],
    ['approach', 'Final Approach', 'Fly the glide slope. Grease the landing.'],
  ];
  function rnd(n) { return Math.floor(Math.random() * n); }
  function css(v, fb) { var s = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); return s || fb; }

  window.KSANArcade = function (host, ctx) {
    ctx = ctx || {};
    var store = ctx.store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var award = ctx.award || function () {}, log = ctx.log || function () {};
    var best = store('ksan.games') || {};
    function setBest(k, v, lower) { var b = best[k]; if (b == null || (lower ? v < b : v > b)) { best[k] = v; store('ksan.games', best); return true; } return false; }
    var $ = function (s, r) { return (r || host).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || host).querySelectorAll(s)); };
    var current = null;   /* { stop(), key(e), pause() } */
    var played = store('ksan.games.played') || {};

    host.innerHTML = '<div class="karc"><div class="karc-top"><button class="btn small" type="button" data-home>All games</button><b data-title>Arcade</b><div class="karc-hud" data-hud></div></div><div class="karc-stage" data-stage></div><div class="karc-pad" data-pad></div></div>';
    var stage = $('[data-stage]'), hud = $('[data-hud]'), pad = $('[data-pad]');
    $('[data-home]').addEventListener('click', menu);

    function stop() { if (current && current.stop) current.stop(); current = null; pad.innerHTML = ''; hud.innerHTML = ''; }
    function menu() {
      stop(); $('[data-title]').textContent = 'Arcade';
      stage.innerHTML = '<div class="karc-menu">' + GAMES.map(function (g) { var b = best[g[0]]; return '<button type="button" class="karc-tile" data-g="' + g[0] + '"><canvas data-art="' + g[0] + '" width="380" height="192"></canvas><b>' + g[1] + '</b><small>' + g[2] + '</small><em>' + (b != null ? 'Best ' + (g[0] === 'mines' ? b + 's' : b) : 'Not played yet') + '</em></button>'; }).join('') + '</div>';
      $$('[data-g]', stage).forEach(function (b) { b.addEventListener('click', function () { start(b.dataset.g); }); });
      $$('[data-art]', stage).forEach(art);
    }
    function overlay(title, text, btn, fn) {
      var o = document.createElement('div'); o.className = 'karc-over';
      o.innerHTML = '<div class="karc-card"><h3>' + title + '</h3><p>' + text + '</p><button class="btn primary" type="button">' + (btn || 'Play') + '</button></div>';
      stage.appendChild(o); var b = o.querySelector('button'); b.focus();
      b.addEventListener('click', function () { o.remove(); fn && fn(); });
      return o;
    }
    function start(id) {
      stop(); played[id] = 1; store('ksan.games.played', played);
      if (Object.keys(played).length >= GAMES.length) award('arcade');
      $('[data-title]').textContent = GAMES.filter(function (g) { return g[0] === id; })[0][1];
      stage.innerHTML = '';
      current = ({ stack: Stack, '2048': T2048, mines: Mines, snake: Snake, approach: Approach })[id]();
      log('Played ' + id);
    }
    function setHud(o) { hud.innerHTML = Object.keys(o).map(function (k) { return '<span>' + k + ' <b>' + o[k] + '</b></span>'; }).join(''); }
    function padKeys(keys, fire) {
      pad.innerHTML = keys.map(function (k) { return '<button type="button" data-k="' + k[0] + '" aria-label="' + k[2] + '">' + k[1] + '</button>'; }).join('');
      $$('[data-k]', pad).forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); fire(b.dataset.k); }); });
    }
    function swipe(el, fn) {
      var sx, sy; el.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
      el.addEventListener('pointerup', function (e) { if (sx == null) return; var dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp')); });
    }
    function canvas(w, h) { var c = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.aspectRatio = w + '/' + h; var g = c.getContext('2d'); g.scale(dpr, dpr); stage.appendChild(c); c.tabIndex = 0; return { c: c, g: g }; }
    /* a game loop that pauses itself when the window is hidden or minimised */
    function loop(fn) {
      var raf = 0, last = 0, alive = true;
      function f(t) { if (!alive) return; raf = requestAnimationFrame(f); if (!host.isConnected) { alive = false; return; } if (!host.offsetParent || document.hidden) { last = t; return; } var dt = Math.min(50, t - (last || t)); last = t; fn(dt); }
      raf = requestAnimationFrame(f);
      return function () { alive = false; cancelAnimationFrame(raf); };
    }
    function onKeys(handler) { var h = function (e) { if (!host.isConnected) return document.removeEventListener('keydown', h); if (!host.offsetParent || !host.closest('.is-front, body.kgame')) return; if (/input|textarea|select/i.test((e.target.tagName || ''))) return; if (handler(e.key, e) !== false && /^(Arrow|\s| )/.test(e.key)) e.preventDefault(); }; document.addEventListener('keydown', h); return function () { document.removeEventListener('keydown', h); }; }

    /* ======================================================== Stack */
    function Stack() {
      var W = 10, H = 20, S = 26, cv = canvas(W * S + 150, H * S), g = cv.g;
      var SH = { I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]], S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]] };
      var COL = { I: '#4cc9f0', O: '#ffd166', T: '#b388ff', S: '#57cc99', Z: '#ef476f', J: '#4f7cff', L: '#ff9f43' };
      var grid, piece, next, score, lines, level, acc, dead, paused, bag = [];
      function draw7() { if (!bag.length) bag = Object.keys(SH).sort(function () { return Math.random() - .5; }); return bag.pop(); }
      function spawn() { var t = next || draw7(); next = draw7(); piece = { t: t, c: SH[t].map(function (p) { return p.slice(); }), x: 3, y: t === 'I' ? -1 : 0 }; if (hit(piece.c, piece.x, piece.y)) { dead = true; end(); } }
      function hit(c, x, y) { return c.some(function (p) { var X = p[0] + x, Y = p[1] + y; return X < 0 || X >= W || Y >= H || (Y >= 0 && grid[Y][X]); }); }
      function rot(dir) { if (piece.t === 'O') return; var cx = piece.t === 'I' ? 1.5 : 1, cy = piece.t === 'I' ? 1.5 : 1, nc = piece.c.map(function (p) { var x = p[0] - cx, y = p[1] - cy; return dir > 0 ? [Math.round(cx - y), Math.round(cy + x)] : [Math.round(cx + y), Math.round(cy - x)]; });
        [0, -1, 1, -2, 2].some(function (k) { if (!hit(nc, piece.x + k, piece.y)) { piece.c = nc; piece.x += k; return true; } }); }
      function lock() {
        piece.c.forEach(function (p) { var Y = p[1] + piece.y; if (Y >= 0) grid[Y][p[0] + piece.x] = COL[piece.t]; });
        var full = []; grid.forEach(function (r, i) { if (r.every(Boolean)) full.push(i); });
        if (full.length) { full.forEach(function (i) { grid.splice(i, 1); grid.unshift(new Array(W).fill(0)); }); lines += full.length; score += [0, 100, 300, 500, 800][full.length] * level; level = 1 + Math.floor(lines / 10); }
        spawn(); hudU();
      }
      function drop() { if (!hit(piece.c, piece.x, piece.y + 1)) piece.y++; else lock(); }
      function hard() { var n = 0; while (!hit(piece.c, piece.x, piece.y + 1)) { piece.y++; n++; } score += n * 2; lock(); }
      function hudU() { setHud({ Score: score, Lines: lines, Level: level, Best: best.stack || 0 }); }
      function reset() { grid = []; for (var i = 0; i < H; i++) grid.push(new Array(W).fill(0)); score = 0; lines = 0; level = 1; acc = 0; dead = false; paused = false; next = null; bag = []; spawn(); hudU(); }
      function end() { if (setBest('stack', score)) {} hudU(); overlay('Game over', 'Score ' + score + ' · ' + lines + ' lines' + (score && score >= (best.stack || 0) ? '<br><b>New best!</b>' : ''), 'Play again', reset); }
      function cell(x, y, c, a) { g.globalAlpha = a || 1; g.fillStyle = c; g.beginPath(); g.roundRect(x * S + 1, y * S + 1, S - 2, S - 2, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x * S + 3, y * S + 3, S - 6, 3); g.globalAlpha = 1; }
      function render() {
        g.fillStyle = '#0d0e10'; g.fillRect(0, 0, W * S + 150, H * S);
        g.strokeStyle = 'rgba(255,255,255,.04)'; for (var x = 1; x < W; x++) { g.beginPath(); g.moveTo(x * S, 0); g.lineTo(x * S, H * S); g.stroke(); }
        grid.forEach(function (r, y) { r.forEach(function (c, x) { if (c) cell(x, y, c); }); });
        if (!dead) { var gy = piece.y; while (!hit(piece.c, piece.x, gy + 1)) gy++; piece.c.forEach(function (p) { cell(p[0] + piece.x, p[1] + gy, COL[piece.t], .18); }); piece.c.forEach(function (p) { if (p[1] + piece.y >= 0) cell(p[0] + piece.x, p[1] + piece.y, COL[piece.t]); }); }
        g.fillStyle = '#16171a'; g.fillRect(W * S, 0, 150, H * S); g.fillStyle = '#8b8e95'; g.font = '600 11px ui-monospace, monospace'; g.fillText('NEXT', W * S + 20, 30);
        SH[next].forEach(function (p) { g.fillStyle = COL[next]; g.beginPath(); g.roundRect(W * S + 24 + p[0] * 22, 48 + p[1] * 22, 20, 20, 4); g.fill(); });
        g.fillStyle = '#8b8e95'; ['←→ move', '↑ rotate', '↓ soft drop', 'space  hard drop', 'P  pause'].forEach(function (t, i) { g.fillText(t, W * S + 20, 160 + i * 20); });
        if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, W * S, H * S); g.fillStyle = '#fff'; g.font = '600 18px system-ui'; g.fillText('Paused', W * S / 2 - 30, H * S / 2); }
      }
      function act(k) { if (dead) return; if (k === 'p' || k === 'P') { paused = !paused; return; } if (paused) return;
        if (k === 'ArrowLeft' && !hit(piece.c, piece.x - 1, piece.y)) piece.x--; else if (k === 'ArrowRight' && !hit(piece.c, piece.x + 1, piece.y)) piece.x++;
        else if (k === 'ArrowDown') { drop(); score++; hudU(); } else if (k === 'ArrowUp' || k === 'x') rot(1); else if (k === 'z') rot(-1); else if (k === ' ') hard(); }
      reset();
      var unK = onKeys(function (k) { act(k); });
      padKeys([['ArrowLeft', '←', 'Left'], ['ArrowUp', '⟳', 'Rotate'], ['ArrowRight', '→', 'Right'], ['ArrowDown', '↓', 'Down'], [' ', '⤓', 'Drop']], act);
      var unL = loop(function (dt) { if (!dead && !paused) { acc += dt; var sp = Math.max(70, 800 - (level - 1) * 70); if (acc > sp) { acc = 0; drop(); } } render(); });
      cv.c.focus();
      return { stop: function () { unK(); unL(); } };
    }

    /* ======================================================== 2048 */
    function T2048() {
      var board = document.createElement('div'); board.className = 'k2048'; board.tabIndex = 0; stage.appendChild(board);
      var tiles, score, won, id = 0, COLS = { 2: '#4a443c', 4: '#5b5246', 8: '#c46b3a', 16: '#d8642c', 32: '#e0532c', 64: '#e8412a', 128: '#d9b44a', 256: '#d9ae3a', 512: '#d9a62a', 1024: '#d99e1a', 2048: '#ff4f00' };
      function pos(i) { return 'calc(var(--gap) + ' + i + ' * ((100% - var(--gap) * 5) / 4 + var(--gap)))'; }
      function cellsHTML() { var h = ''; for (var i = 0; i < 16; i++) h += '<div class="cell" style="left:' + pos(i % 4) + ';top:' + pos(Math.floor(i / 4)) + '"></div>'; return h; }
      function add() { var free = []; for (var i = 0; i < 16; i++) if (!tiles.some(function (t) { return t.i === i && !t.gone; })) free.push(i); if (!free.length) return; tiles.push({ id: ++id, i: free[rnd(free.length)], v: Math.random() < .9 ? 2 : 4, n: true }); }
      function render() {
        var keep = {}; tiles.forEach(function (t) { keep[t.id] = 1; });
        $$('.tile', board).forEach(function (el) { if (!keep[el.dataset.id]) el.remove(); });
        tiles.forEach(function (t) {
          var el = $('.tile[data-id="' + t.id + '"]', board);
          if (!el) { el = document.createElement('div'); el.className = 'tile' + (t.n ? ' new' : ''); el.dataset.id = t.id; el.innerHTML = '<span></span>'; board.appendChild(el); }
          el.style.left = pos(t.i % 4); el.style.top = pos(Math.floor(t.i / 4)); el.style.background = COLS[t.v] || '#ff4f00'; el.style.zIndex = t.gone ? 1 : 2;
          el.firstChild.textContent = t.v; el.classList.toggle('merged', !!t.m); t.n = false; t.m = false;
        });
        setHud({ Score: score, Best: best['2048'] || 0 });
      }
      function move(dir) {
        var vec = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[dir]; if (!vec) return;
        tiles = tiles.filter(function (t) { return !t.gone; });
        var at = {}; tiles.forEach(function (t) { at[t.i] = t; });
        var order = [0, 1, 2, 3]; if (vec[0] === 1 || vec[1] === 1) order.reverse();
        var moved = false, merged = {};
        order.forEach(function (a) { order.forEach(function (b) {
          var x = vec[1] ? b : a, y = vec[1] ? a : b, t = at[y * 4 + x]; if (!t) return;
          var nx = x, ny = y;
          for (;;) { var tx = nx + vec[0], ty = ny + vec[1]; if (tx < 0 || tx > 3 || ty < 0 || ty > 3) break; var o = at[ty * 4 + tx]; if (!o) { nx = tx; ny = ty; continue; } if (o.v === t.v && !merged[o.id] && !o.gone) { delete at[t.i]; t.i = ty * 4 + tx; t.gone = true; o.v *= 2; o.m = true; merged[o.id] = 1; score += o.v; moved = true; if (o.v === 2048 && !won) { won = true; award('2048'); } return; } break; }
          if (nx !== x || ny !== y) { delete at[t.i]; t.i = ny * 4 + nx; at[t.i] = t; moved = true; }
        }); });
        if (!moved) return;
        add(); setBest('2048', score); render();
        if (won === true) { won = 'shown'; overlay('2048!', 'You made it. Keep going for a higher score.', 'Keep playing'); }
        if (!canMove()) overlay('No more moves', 'Score ' + score, 'Play again', reset);
      }
      function canMove() { var live = tiles.filter(function (t) { return !t.gone; }); if (live.length < 16) return true; var m = {}; live.forEach(function (t) { m[t.i] = t.v; }); for (var i = 0; i < 16; i++) { if (i % 4 < 3 && m[i] === m[i + 1]) return true; if (i < 12 && m[i] === m[i + 4]) return true; } return false; }
      function reset() { tiles = []; score = 0; won = false; board.innerHTML = cellsHTML(); add(); add(); render(); board.focus(); }
      reset();
      var unK = onKeys(function (k) { move(k); });
      swipe(board, move);
      return { stop: unK };
    }

    /* ======================================================== Mines */
    function Mines() {
      var LV = { Easy: [9, 9, 10], Medium: [16, 16, 40], Hard: [24, 16, 75] }, lv = store('ksan.mines.lv') || 'Easy', cols, rows, n, cells, open, flags, started, t0, tick, done;
      var wrap = document.createElement('div'); wrap.style.cssText = 'display:grid;gap:10px;justify-items:center'; stage.appendChild(wrap);
      function reset() {
        var c = LV[lv]; cols = c[0]; rows = c[1]; n = c[2]; cells = new Array(cols * rows).fill(0); open = {}; flags = {}; started = false; done = false; clearInterval(tick);
        var size = Math.max(18, Math.min(32, Math.floor(Math.min(stage.clientWidth - 60, 760) / cols)));
        wrap.innerHTML = '<div class="seg" role="radiogroup" aria-label="Difficulty">' + Object.keys(LV).map(function (k) { return '<button type="button" role="radio" aria-checked="' + (k === lv) + '" data-lv="' + k + '">' + k + '</button>'; }).join('') + '</div>' +
          '<div class="kmines" style="grid-template-columns:repeat(' + cols + ',var(--c));--c:' + size + 'px">' + cells.map(function (_, i) { return '<button type="button" data-i="' + i + '" aria-label="cell"></button>'; }).join('') + '</div>';
        $$('[data-lv]', wrap).forEach(function (b) { b.addEventListener('click', function () { lv = b.dataset.lv; store('ksan.mines.lv', lv); reset(); }); });
        var grid = $('.kmines', wrap), lp;
        grid.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) reveal(+b.dataset.i); });
        grid.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); var b = e.target.closest('[data-i]'); if (b) flag(+b.dataset.i); });
        grid.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-i]'); if (!b || e.pointerType === 'mouse') return; lp = setTimeout(function () { lp = 'done'; flag(+b.dataset.i); }, 420); });
        grid.addEventListener('pointerup', function (e) { if (lp === 'done') { e.preventDefault(); lp = null; } else clearTimeout(lp); }, true);
        hudU();
      }
      function nb(i) { var x = i % cols, y = Math.floor(i / cols), o = []; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; var X = x + dx, Y = y + dy; if (X >= 0 && X < cols && Y >= 0 && Y < rows) o.push(Y * cols + X); } return o; }
      function plant(safe) { var avoid = nb(safe).concat([safe]), k = 0; while (k < n) { var i = rnd(cells.length); if (cells[i] === -1 || avoid.indexOf(i) > -1) continue; cells[i] = -1; k++; } cells.forEach(function (v, i) { if (v !== -1) cells[i] = nb(i).filter(function (j) { return cells[j] === -1; }).length; }); }
      function btn(i) { return $('[data-i="' + i + '"]', wrap); }
      function reveal(i) {
        if (done || flags[i] || open[i]) return;
        if (!started) { started = true; plant(i); t0 = Date.now(); tick = setInterval(hudU, 500); }
        if (cells[i] === -1) { done = true; clearInterval(tick); cells.forEach(function (v, j) { if (v === -1) { var b = btn(j); b.classList.add('open'); b.textContent = '✹'; } }); btn(i).classList.add('boom'); overlay('Boom', 'Hit a mine after ' + secs() + 's.', 'Try again', reset); return; }
        var q = [i];
        while (q.length) { var j = q.pop(); if (open[j] || flags[j]) continue; open[j] = 1; var b = btn(j); b.classList.add('open'); if (cells[j]) { b.textContent = cells[j]; b.className += ' n' + cells[j]; } else nb(j).forEach(function (k) { if (!open[k]) q.push(k); }); }
        hudU();
        if (Object.keys(open).length === cells.length - n) { done = true; clearInterval(tick); var s = secs(), nb2 = setBest('mines', s, true); if (lv !== 'Easy') award('sweeper'); overlay('Cleared', lv + ' in ' + s + 's' + (nb2 ? '<br><b>New best!</b>' : ''), 'Play again', reset); }
      }
      function flag(i) { if (done || open[i]) return; flags[i] = !flags[i]; if (!flags[i]) delete flags[i]; btn(i).classList.toggle('flag', !!flags[i]); hudU(); }
      function secs() { return started ? Math.floor((Date.now() - t0) / 1000) : 0; }
      function hudU() { setHud({ Mines: n - Object.keys(flags).length, Time: secs() + 's', Best: best.mines != null ? best.mines + 's' : '–' }); }
      reset();
      return { stop: function () { clearInterval(tick); } };
    }

    /* ======================================================== Snake */
    function Snake() {
      var N = 22, S = 20, cv = canvas(N * S, N * S), g = cv.g, sn, dir, qd, food, score, acc, dead, speed, acc2 = 0;
      function place() { do { food = [rnd(N), rnd(N)]; } while (sn.some(function (p) { return p[0] === food[0] && p[1] === food[1]; })); }
      function reset() { sn = [[10, 11], [9, 11], [8, 11]]; dir = [1, 0]; qd = []; score = 0; acc = 0; dead = false; speed = 130; place(); hudU(); }
      function hudU() { setHud({ Score: score, Best: best.snake || 0 }); }
      function turn(k) { var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k]; if (!d) return; var last = qd.length ? qd[qd.length - 1] : dir; if (d[0] === -last[0] && d[1] === -last[1]) return; if (qd.length < 3) qd.push(d); }
      function step() {
        if (qd.length) dir = qd.shift();
        var h = [sn[0][0] + dir[0], sn[0][1] + dir[1]];
        if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || sn.some(function (p) { return p[0] === h[0] && p[1] === h[1]; })) { dead = true; setBest('snake', score); hudU(); overlay('Game over', 'Length ' + sn.length + ' · score ' + score, 'Play again', reset); return; }
        sn.unshift(h);
        if (h[0] === food[0] && h[1] === food[1]) { score += 10; speed = Math.max(60, speed - 3); place(); hudU(); if (score >= 300) award('serpent'); } else sn.pop();
      }
      function render() {
        g.fillStyle = '#0d0e10'; g.fillRect(0, 0, N * S, N * S);
        g.fillStyle = 'rgba(255,255,255,.03)'; for (var y = 0; y < N; y++) for (var x = (y % 2); x < N; x += 2) g.fillRect(x * S, y * S, S, S);
        var pulse = 1 + Math.sin(acc2 / 160) * .12; g.fillStyle = css('--accent', '#ff4f00'); g.beginPath(); g.arc(food[0] * S + S / 2, food[1] * S + S / 2, S * .32 * pulse, 0, 7); g.fill();
        sn.forEach(function (p, i) { var t = 1 - i / (sn.length + 6); g.fillStyle = 'rgba(87,204,153,' + (.35 + .65 * t) + ')'; g.beginPath(); g.roundRect(p[0] * S + 2, p[1] * S + 2, S - 4, S - 4, i ? 5 : 7); g.fill(); });
      }
      reset();
      var unK = onKeys(function (k) { turn(k); });
      swipe(cv.c, turn);
      padKeys([['ArrowLeft', '←', 'Left'], ['ArrowUp', '↑', 'Up'], ['ArrowDown', '↓', 'Down'], ['ArrowRight', '→', 'Right']], turn);
      var unL = loop(function (dt) { acc2 += dt; if (!dead) { acc += dt; while (acc > speed && !dead) { acc -= speed; step(); } } render(); });
      cv.c.focus();
      return { stop: function () { unK(); unL(); } };
    }

    /* ======================================================== Final Approach */
    function Approach() {
      var Wd = 720, Ht = 400, cv = canvas(Wd, Ht), g = cv.g, k = {}, st, dead, flash = 0;
      var RWY = 2200, TDZ = 2500, RLEN = 1800;   /* metres from start: threshold, touchdown aim, runway length */
      function reset() { st = { x: 0, alt: 120, vs: -2.2, spd: 68, thr: .45, pitch: -2.6, wind: (Math.random() * 2 - 1) * 4, t: 0, gust: 0 }; dead = false; flash = 0; }
      function slopeAlt(x) { return Math.max(0, (TDZ - x) * Math.tan(3 * Math.PI / 180)); }
      function papi() { var err = st.alt - slopeAlt(st.x), n = err > 12 ? 4 : err > 4 ? 3 : err > -4 ? 2 : err > -12 ? 1 : 0; return n; }
      function landed(msg, good) {
        dead = true;
        var fpm = Math.round(-st.vs * 196.85), off = Math.round(st.x - TDZ), score = 0;
        if (good) { score = Math.max(0, Math.round(1000 - Math.abs(off) * 1.4 - fpm * 1.6 - Math.abs(st.spd - 62) * 8)); if (fpm < 120) award('greaser'); setBest('approach', score); }
        overlay(msg, good ? 'Touchdown ' + fpm + ' fpm · ' + (off >= 0 ? off + ' m past' : -off + ' m short of') + ' the aim point · ' + Math.round(st.spd) + ' kt<br><b>Score ' + score + '</b>' : 'Sink rate ' + fpm + ' fpm at ' + Math.round(st.spd) + ' kt.', 'Fly again', reset);
        setHud({ Score: score, Best: best.approach || 0 });
      }
      function physics(dt) {
        var s = dt / 1000; st.t += s;
        if (k.ArrowUp) st.pitch = Math.min(12, st.pitch + 9 * s); if (k.ArrowDown) st.pitch = Math.max(-12, st.pitch - 9 * s);
        if (k.w || k.W || k.Shift) st.thr = Math.min(1, st.thr + .5 * s); if (k.s || k.S || k.Control) st.thr = Math.max(0, st.thr - .5 * s);
        st.gust = Math.sin(st.t * 1.7) * .6 + Math.sin(st.t * .63) * .9;
        var targetSpd = 40 + st.thr * 60 - st.pitch * 2.2;
        st.spd += (targetSpd - st.spd) * .35 * s;
        var lift = (st.spd - 52) * .07 + st.pitch * .32 + st.gust * .15;
        st.vs += (lift - 1.2 - st.vs) * 1.6 * s;
        if (st.spd < 48) st.vs -= 4 * s;   /* stall */
        st.alt += st.vs * s * 1.1; st.x += (st.spd - st.wind) * .5144 * s * 3;
        if (st.alt <= 0) {
          st.alt = 0; var fpm = -st.vs * 196.85;
          if (st.x < RWY) landed('Landed short', false); else if (st.x > RWY + RLEN) landed('Ran out of runway', false);
          else if (fpm > 600) landed('Hard landing', false); else landed(fpm < 120 ? 'Butter.' : fpm < 300 ? 'Nice landing' : 'Firm landing', true);
        }
        if (st.x > RWY + RLEN && st.alt > 0) landed('Missed approach', false);
      }
      function render() {
        var sky = g.createLinearGradient(0, 0, 0, Ht); sky.addColorStop(0, '#0f1a2b'); sky.addColorStop(.7, '#3c4a5e'); sky.addColorStop(1, '#c58a5c'); g.fillStyle = sky; g.fillRect(0, 0, Wd, Ht);
        var scale = 1.9, gy = Ht - 70, camX = st.x - 60;
        function sx(x) { return (x - camX) / 3 + 260; } function sy(a) { return gy - a * scale; }
        g.fillStyle = '#1b2a1d'; g.fillRect(0, gy, Wd, Ht - gy);
        g.fillStyle = '#2b2d31'; g.fillRect(sx(RWY), gy - 1, RLEN / 3, 8);
        g.strokeStyle = '#eee'; g.lineWidth = 2; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(sx(RWY) + 10, gy + 3); g.lineTo(sx(RWY + RLEN), gy + 3); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#fff'; for (var i = 0; i < 6; i++) g.fillRect(sx(RWY) + 3 + i * 4, gy, 2, 7);
        g.fillStyle = css('--accent', '#ff4f00'); g.fillRect(sx(TDZ) - 6, gy, 12, 7);
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(sx(0), sy(slopeAlt(0))); g.lineTo(sx(TDZ), gy); g.stroke(); g.setLineDash([]);
        /* aircraft */
        var px = sx(st.x), py = sy(st.alt) - 6; g.save(); g.translate(px, py); g.rotate(-st.pitch * Math.PI / 180);
        g.fillStyle = '#e9ecef'; g.beginPath(); g.moveTo(-26, -2); g.quadraticCurveTo(-10, -8, 14, -5); g.quadraticCurveTo(26, -3, 28, 1); g.quadraticCurveTo(10, 5, -24, 3); g.closePath(); g.fill();
        g.fillStyle = css('--accent', '#ff4f00'); g.beginPath(); g.moveTo(-24, -2); g.lineTo(-30, -14); g.lineTo(-22, -14); g.lineTo(-14, -3); g.fill();
        g.fillStyle = '#9aa1a9'; g.fillRect(-8, 0, 22, 3); g.fillStyle = '#1b2330'; g.fillRect(16, -4, 7, 3);
        if (st.alt < 25) { g.strokeStyle = '#444'; g.lineWidth = 2; g.beginPath(); g.moveTo(4, 3); g.lineTo(4, 8); g.moveTo(-10, 3); g.lineTo(-10, 8); g.stroke(); }
        g.restore();
        /* PAPI + HUD */
        var lit = papi(); for (var j = 0; j < 4; j++) { g.fillStyle = j < lit ? '#fff' : '#ff3b30'; g.beginPath(); g.arc(Wd - 120 + j * 22, 26, 7, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.roundRect(14, 12, 210, 86, 10); g.fill();
        g.fillStyle = '#e9ecef'; g.font = '600 12px ui-monospace, monospace';
        [['ALT', Math.round(st.alt * 3.28) + ' ft'], ['IAS', Math.round(st.spd) + ' kt'], ['V/S', Math.round(st.vs * 196.85) + ' fpm'], ['THR', Math.round(st.thr * 100) + '%  PITCH ' + st.pitch.toFixed(1) + '°']].forEach(function (r, i) { g.fillStyle = '#8b8e95'; g.fillText(r[0], 26, 32 + i * 18); g.fillStyle = (r[0] === 'IAS' && st.spd < 52) ? '#ff6b6b' : '#e9ecef'; g.fillText(r[1], 64, 32 + i * 18); });
        g.fillStyle = '#c9ccd1'; g.font = '11px ui-monospace, monospace'; g.fillText('PAPI', Wd - 158, 30); g.fillText('wind ' + (st.wind >= 0 ? 'head ' : 'tail ') + Math.abs(st.wind).toFixed(0) + ' kt', Wd - 158, 52);
        if (!dead && st.t < 6) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '13px system-ui'; g.fillText('↑↓ pitch · W/S throttle · two white, two red on the PAPI = on slope', 150, Ht - 22); }
      }
      reset();
      var down = function (e) { if (!host.offsetParent || !host.closest('.is-front, body.kgame')) return; if (/^(Arrow|w|s|W|S|Shift|Control)/.test(e.key)) { k[e.key] = true; e.preventDefault(); } };
      var up = function (e) { k[e.key] = false; };
      document.addEventListener('keydown', down); document.addEventListener('keyup', up);
      pad.innerHTML = '<button type="button" data-h="ArrowUp" aria-label="Pitch up">↑</button><button type="button" data-h="ArrowDown" aria-label="Pitch down">↓</button><button type="button" data-h="w" aria-label="More power">+</button><button type="button" data-h="s" aria-label="Less power">−</button>';
      $$('[data-h]', pad).forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); k[b.dataset.h] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { k[b.dataset.h] = false; }); }); });
      setHud({ Best: best.approach || 0 });
      var unL = loop(function (dt) { if (!dead) physics(dt); render(); });
      cv.c.focus();
      return { stop: function () { unL(); document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); } };
    }

    /* menu artwork: tiny static previews */
    function art(c) {
      var g = c.getContext('2d'), w = c.width, h = c.height, a = css('--accent', '#ff4f00'), id = c.dataset.art; g.fillStyle = '#0d0e10'; g.fillRect(0, 0, w, h);
      function rr(x, y, W2, H2, r, col) { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, W2, H2, r); g.fill(); }
      if (id === 'stack') { var cols = ['#4cc9f0', '#ffd166', '#b388ff', '#57cc99', '#ef476f', '#4f7cff', a]; for (var y = 0; y < 5; y++) for (var x = 0; x < 14; x++) if ((x * 7 + y * 3) % 5 || y > 2) rr(60 + x * 19, 92 + y * 19, 17, 17, 4, cols[(x + y) % 7]); [[6, 0], [7, 0], [7, 1], [8, 1]].forEach(function (p) { rr(60 + p[0] * 19, 20 + p[1] * 19, 17, 17, 4, '#ef476f'); }); }
      if (id === '2048') { var v = [[2, 4, 8, 16], [32, 64, 128, 2048]]; v.forEach(function (r, y) { r.forEach(function (n2, x) { rr(78 + x * 58, 30 + y * 66, 52, 58, 8, n2 === 2048 ? a : ['#4a443c', '#5b5246', '#c46b3a', '#d8642c', '#e0532c', '#e8412a', '#d9b44a'][Math.log2(n2) - 1] || '#555'); g.fillStyle = '#fff'; g.font = '700 ' + (n2 > 999 ? 15 : 20) + 'px system-ui'; g.textAlign = 'center'; g.fillText(n2, 104 + x * 58, 66 + y * 66); }); }); }
      if (id === 'mines') { for (var yy = 0; yy < 5; yy++) for (var xx = 0; xx < 12; xx++) { var open = (xx + yy * 2) % 7 > 2; rr(50 + xx * 24, 30 + yy * 26, 22, 24, 4, open ? '#24262b' : '#3a3d44'); if (open && (xx * yy) % 4 === 1) { g.fillStyle = '#6ea8fe'; g.font = '700 13px monospace'; g.fillText('1', 57 + xx * 24, 47 + yy * 26); } } g.fillStyle = a; g.font = '16px system-ui'; g.fillText('⚑', 223, 99); }
      if (id === 'snake') { var pts = [[4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [8, 5], [8, 4], [9, 4], [10, 4], [11, 4], [12, 4]]; pts.forEach(function (p, i) { rr(40 + p[0] * 18, 10 + p[1] * 18, 16, 16, 5, 'rgba(87,204,153,' + (.4 + i / 18) + ')'); }); g.fillStyle = a; g.beginPath(); g.arc(40 + 16 * 18 + 8, 18 + 4 * 18, 6, 0, 7); g.fill(); }
      if (id === 'approach') { var sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0f1a2b'); sky.addColorStop(1, '#c58a5c'); g.fillStyle = sky; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2a1d'; g.fillRect(0, h - 40, w, 40); g.fillStyle = '#2b2d31'; g.fillRect(180, h - 42, 200, 6); g.strokeStyle = 'rgba(255,255,255,.3)'; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(20, 40); g.lineTo(250, h - 40); g.stroke(); g.setLineDash([]); g.fillStyle = '#e9ecef'; g.save(); g.translate(110, 92); g.rotate(.18); g.beginPath(); g.moveTo(-26, -2); g.quadraticCurveTo(-10, -8, 14, -5); g.quadraticCurveTo(26, -3, 28, 1); g.quadraticCurveTo(10, 5, -24, 3); g.closePath(); g.fill(); g.fillStyle = a; g.beginPath(); g.moveTo(-24, -2); g.lineTo(-30, -14); g.lineTo(-22, -14); g.lineTo(-14, -3); g.fill(); g.restore(); [0, 1, 2, 3].forEach(function (j) { g.fillStyle = j < 2 ? '#fff' : '#ff3b30'; g.beginPath(); g.arc(300 + j * 16, 24, 5, 0, 7); g.fill(); }); }
    }

    menu();
    if (ctx.start) start(ctx.start);
    return { start: start, menu: menu, stop: stop };
  };
})();
