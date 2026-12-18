/* KSAN Chess: full rules, a bot that thinks in a background worker, and
   three ways to play a person: same device, by link (turn by turn, works
   anywhere) and live (direct peer-to-peer connection, no server).
   window.KSANChess(host, ctx) mounts it. ctx: { store, notify, award, standalone } */
(function () {
  'use strict';

  /* =================================================================== engine
     Pure functions: this exact source is also started inside a Web Worker. */
  function ENGINE() {
    var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BL = 8;
    var VAL = [0, 100, 320, 330, 500, 900, 20000];
    var DN = [33, 31, 18, 14, -33, -31, -18, -14], DB = [15, 17, -15, -17], DR = [1, -1, 16, -16], DK = DB.concat(DR);
    /* piece-square tables, from white's view, a8 first */
    var PST = {
      1: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
      2: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
      3: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
      4: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
      5: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
      6: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
      7: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
    };
    function sq(f, r) { return r * 16 + f; }
    function name(s) { return 'abcdefgh'[s & 7] + ((s >> 4) + 1); }
    function parseSq(t) { return sq(t.charCodeAt(0) - 97, +t[1] - 1); }
    function fromFEN(fen) {
      var p = fen.trim().split(/\s+/), b = new Array(128).fill(0), r = 7, f = 0, kings = [-1, -1];
      for (var i = 0; i < p[0].length; i++) {
        var c = p[0][i];
        if (c === '/') { r--; f = 0; continue; }
        if (/\d/.test(c)) { f += +c; continue; }
        var t = 'pnbrqk'.indexOf(c.toLowerCase()) + 1, pc = t | (c === c.toLowerCase() ? BL : 0), s = sq(f, r);
        b[s] = pc; if (t === K) kings[pc & BL ? 1 : 0] = s; f++;
      }
      var cs = p[2] || '-', cm = (cs.indexOf('K') > -1 ? 1 : 0) | (cs.indexOf('Q') > -1 ? 2 : 0) | (cs.indexOf('k') > -1 ? 4 : 0) | (cs.indexOf('q') > -1 ? 8 : 0);
      return { b: b, turn: p[1] === 'b' ? 1 : 0, castle: cm, ep: p[3] && p[3] !== '-' ? parseSq(p[3]) : -1, half: +p[4] || 0, full: +p[5] || 1, kings: kings, keys: [] };
    }
    function toFEN(st) {
      var out = '';
      for (var r = 7; r >= 0; r--) {
        var e = 0;
        for (var f = 0; f < 8; f++) { var pc = st.b[sq(f, r)]; if (!pc) { e++; continue; } if (e) { out += e; e = 0; } var c = ' pnbrqk'[pc & 7]; out += pc & BL ? c : c.toUpperCase(); }
        if (e) out += e; if (r) out += '/';
      }
      var cs = (st.castle & 1 ? 'K' : '') + (st.castle & 2 ? 'Q' : '') + (st.castle & 4 ? 'k' : '') + (st.castle & 8 ? 'q' : '');
      return out + ' ' + (st.turn ? 'b' : 'w') + ' ' + (cs || '-') + ' ' + (st.ep >= 0 ? name(st.ep) : '-') + ' ' + st.half + ' ' + st.full;
    }
    function posKey(st) { return toFEN(st).split(' ').slice(0, 4).join(' '); }
    function attacked(b, s, by) {
      var me = by ? BL : 0, d, t, i;
      var pd = by ? 16 : -16;   /* a black pawn attacks downward: look up from the square */
      for (i = -1; i <= 1; i += 2) { t = s + pd + i; if (!(t & 0x88) && b[t] === (P | me)) return true; }
      for (i = 0; i < 8; i++) { t = s + DN[i]; if (!(t & 0x88) && b[t] === (N | me)) return true; }
      for (i = 0; i < 8; i++) { t = s + DK[i]; if (!(t & 0x88) && b[t] === (K | me)) return true; }
      for (i = 0; i < 4; i++) { d = DB[i]; t = s + d; while (!(t & 0x88)) { var x = b[t]; if (x) { if (x === (B | me) || x === (Q | me)) return true; break; } t += d; } }
      for (i = 0; i < 4; i++) { d = DR[i]; t = s + d; while (!(t & 0x88)) { var y = b[t]; if (y) { if (y === (R | me) || y === (Q | me)) return true; break; } t += d; } }
      return false;
    }
    function inCheck(st, side) { return attacked(st.b, st.kings[side], side ^ 1); }
    function pseudo(st, capsOnly) {
      var b = st.b, me = st.turn, my = me ? BL : 0, out = [], s, pc, t, d, i, x;
      function add(f, to, fl, pr) { out.push({ from: f, to: to, pc: b[f], cap: fl === 'e' ? (P | (my ^ BL)) : b[to], fl: fl || '', pr: pr || 0 }); }
      for (s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        pc = b[s]; if (!pc || (pc & BL) !== my) continue;
        var ty = pc & 7;
        if (ty === P) {
          var dir = me ? -16 : 16, start = me ? 6 : 1, last = me ? 0 : 7;
          t = s + dir;
          if (!(t & 0x88) && !b[t]) {
            if ((t >> 4) === last) [Q, R, B, N].forEach(function (p) { add(s, t, 'p', p | my); });
            else if (!capsOnly) { add(s, t); if ((s >> 4) === start && !b[t + dir]) add(s, t + dir, 'd'); }
          }
          for (i = -1; i <= 1; i += 2) {
            t = s + dir + i; if (t & 0x88) continue;
            if (b[t] && (b[t] & BL) !== my) { if ((t >> 4) === last) [Q, R, B, N].forEach(function (p) { add(s, t, 'p', p | my); }); else add(s, t); }
            else if (t === st.ep) add(s, t, 'e');
          }
        } else if (ty === N || ty === K) {
          var ds = ty === N ? DN : DK;
          for (i = 0; i < 8; i++) { t = s + ds[i]; if (t & 0x88) continue; x = b[t]; if (!x) { if (!capsOnly) add(s, t); } else if ((x & BL) !== my) add(s, t); }
          if (ty === K && !capsOnly && !inCheck(st, me)) {
            var home = me ? 0x74 : 0x04, kc = me ? 4 : 1, qc = me ? 8 : 2;
            if (s === home && (st.castle & kc) && !b[s + 1] && !b[s + 2] && b[s + 3] === (R | my) && !attacked(b, s + 1, me ^ 1) && !attacked(b, s + 2, me ^ 1)) add(s, s + 2, 'k');
            if (s === home && (st.castle & qc) && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === (R | my) && !attacked(b, s - 1, me ^ 1) && !attacked(b, s - 2, me ^ 1)) add(s, s - 2, 'q');
          }
        } else {
          var dirs = ty === B ? DB : ty === R ? DR : DK;
          for (i = 0; i < dirs.length; i++) { d = dirs[i]; t = s + d; while (!(t & 0x88)) { x = b[t]; if (!x) { if (!capsOnly) add(s, t); } else { if ((x & BL) !== my) add(s, t); break; } t += d; } }
        }
      }
      return out;
    }
    var CR = []; for (var c = 0; c < 128; c++) CR[c] = 15;
    CR[0x00] = 13; CR[0x07] = 14; CR[0x04] = 12; CR[0x70] = 7; CR[0x77] = 11; CR[0x74] = 3;
    function make(st, m) {
      var b = st.b, u = { m: m, castle: st.castle, ep: st.ep, half: st.half, kings: st.kings.slice() };
      b[m.to] = m.pr || m.pc; b[m.from] = 0;
      if (m.fl === 'e') b[m.to + (st.turn ? 16 : -16)] = 0;
      if (m.fl === 'k') { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = 0; }
      if (m.fl === 'q') { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = 0; }
      if ((m.pc & 7) === K) st.kings[st.turn] = m.to;
      st.castle &= CR[m.from] & CR[m.to];
      st.ep = m.fl === 'd' ? (m.from + m.to) / 2 : -1;
      st.half = (m.pc & 7) === P || m.cap ? 0 : st.half + 1;
      if (st.turn) st.full++;
      st.turn ^= 1;
      return u;
    }
    function unmake(st, u) {
      var m = u.m, b = st.b;
      st.turn ^= 1; if (st.turn) st.full--;
      b[m.from] = m.pc; b[m.to] = m.fl === 'e' ? 0 : m.cap;
      if (m.fl === 'e') b[m.to + (st.turn ? 16 : -16)] = m.cap;
      if (m.fl === 'k') { b[m.from + 3] = b[m.from + 1]; b[m.from + 1] = 0; }
      if (m.fl === 'q') { b[m.from - 4] = b[m.from - 1]; b[m.from - 1] = 0; }
      st.castle = u.castle; st.ep = u.ep; st.half = u.half; st.kings = u.kings;
    }
    function legal(st, capsOnly) {
      var me = st.turn;
      return pseudo(st, capsOnly).filter(function (m) { var u = make(st, m), ok = !attacked(st.b, st.kings[me], me ^ 1); unmake(st, u); return ok; });
    }
    function uci(m) { return name(m.from) + name(m.to) + (m.pr ? ' nbrq'[m.pr & 7] : ''); }
    function san(st, m, list) {
      var s;
      if (m.fl === 'k') s = 'O-O'; else if (m.fl === 'q') s = 'O-O-O';
      else {
        var ty = m.pc & 7, L = ' PNBRQK'[ty];
        if (ty === P) s = (m.cap ? 'abcdefgh'[m.from & 7] + 'x' : '') + name(m.to) + (m.pr ? '=' + ' PNBRQK'[m.pr & 7] : '');
        else {
          var amb = (list || legal(st)).filter(function (o) { return o.to === m.to && o.pc === m.pc && o.from !== m.from; }), dis = '';
          if (amb.length) { var sameF = amb.some(function (o) { return (o.from & 7) === (m.from & 7); }), sameR = amb.some(function (o) { return (o.from >> 4) === (m.from >> 4); }); dis = !sameF ? 'abcdefgh'[m.from & 7] : !sameR ? String((m.from >> 4) + 1) : name(m.from); }
          s = L + dis + (m.cap ? 'x' : '') + name(m.to);
        }
      }
      var u = make(st, m), chk = inCheck(st, st.turn), mate = chk && !legal(st).length; unmake(st, u);
      return s + (mate ? '#' : chk ? '+' : '');
    }
    function insufficient(b) {
      var minors = [], other = 0;
      for (var s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } var t = b[s] & 7; if (!t || t === K) continue; if (t === B || t === N) minors.push([t, ((s >> 4) + (s & 7)) & 1]); else other++; }
      if (other) return false; if (minors.length <= 1) return true;
      return minors.length === 2 && minors[0][0] === B && minors[1][0] === B && minors[0][1] === minors[1][1];
    }
    function status(st) {
      var ms = legal(st), chk = inCheck(st, st.turn);
      if (!ms.length) return chk ? { over: true, result: st.turn ? '1-0' : '0-1', why: 'checkmate' } : { over: true, result: '½-½', why: 'stalemate' };
      if (st.half >= 100) return { over: true, result: '½-½', why: 'fifty-move rule' };
      if (insufficient(st.b)) return { over: true, result: '½-½', why: 'insufficient material' };
      var k = posKey(st), n = st.keys.filter(function (x) { return x === k; }).length;
      if (n >= 3) return { over: true, result: '½-½', why: 'threefold repetition' };
      return { over: false, check: chk, moves: ms };
    }
    /* ---------- search ---------- */
    function evaluate(st) {
      var b = st.b, sc = 0, mat = 0, s;
      for (s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } var pc = b[s]; if (pc && (pc & 7) !== K && (pc & 7) !== P) mat += VAL[pc & 7]; }
      var end = mat <= 2600;
      for (s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        var p = b[s]; if (!p) continue;
        var t = p & 7, white = !(p & BL), r = s >> 4, f = s & 7, idx = white ? (7 - r) * 8 + f : r * 8 + f;
        var v = VAL[t] + (t === K && end ? PST[7][idx] : PST[t][idx]);
        sc += white ? v : -v;
      }
      return st.turn ? -sc : sc;
    }
    function order(ms, pv) {
      ms.forEach(function (m) { m.o = (pv && m.from === pv.from && m.to === pv.to ? 1e6 : 0) + (m.cap ? 10 * VAL[m.cap & 7] - VAL[m.pc & 7] + 1000 : 0) + (m.pr ? 800 : 0); });
      return ms.sort(function (a, b) { return b.o - a.o; });
    }
    function search(fen, opt) {
      opt = opt || {};
      var st = fromFEN(fen), nodes = 0, deadline = Date.now() + (opt.ms || 1000), stop = false, best = null, bestScore = 0, maxD = opt.depth || 6;
      function quiesce(a, bt, ply) {
        if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
        var sp = evaluate(st); if (sp >= bt) return bt; if (sp > a) a = sp; if (ply > 8) return a;
        var ms = order(pseudo(st, true));
        for (var i = 0; i < ms.length; i++) {
          var me = st.turn, u = make(st, ms[i]);
          if (attacked(st.b, st.kings[me], me ^ 1)) { unmake(st, u); continue; }
          var sc = -quiesce(-bt, -a, ply + 1); unmake(st, u);
          if (stop) return 0; if (sc >= bt) return bt; if (sc > a) a = sc;
        }
        return a;
      }
      function nega(d, a, bt, ply, pv) {
        if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
        if (stop) return 0;
        if (d <= 0) return quiesce(a, bt, 0);
        var ms = order(pseudo(st, false), pv), legalN = 0, bm = null, me = st.turn;
        for (var i = 0; i < ms.length; i++) {
          var u = make(st, ms[i]);
          if (attacked(st.b, st.kings[me], me ^ 1)) { unmake(st, u); continue; }
          legalN++;
          var sc = -nega(d - 1, -bt, -a, ply + 1, null); unmake(st, u);
          if (stop) return 0;
          if (sc > a) { a = sc; bm = ms[i]; if (ply === 0) { best = ms[i]; bestScore = sc; } }
          if (a >= bt) break;
        }
        if (!legalN) return inCheck(st, me) ? -30000 + ply : 0;
        return a;
      }
      var root = legal(st); if (!root.length) return null;
      if (opt.random) { var r = root[Math.floor(Math.random() * root.length)]; return { move: uci(r), score: 0, depth: 0 }; }
      var done = null, depthDone = 0;
      for (var d = 1; d <= maxD; d++) {
        var prev = done; best = null; nega(d, -1e9, 1e9, 0, prev);
        if (stop) break;
        if (best) { done = best; depthDone = d; }
        if (Math.abs(bestScore) > 29000) break;
      }
      done = done || best || root[0];
      if (opt.noise && depthDone <= 2) { var alt = root.filter(function (m) { return !m.cap || m.cap; }); if (Math.random() < opt.noise) done = alt[Math.floor(Math.random() * alt.length)]; }
      return { move: uci(done), score: bestScore, depth: depthDone, nodes: nodes };
    }
    return { fromFEN: fromFEN, toFEN: toFEN, legal: legal, make: make, unmake: unmake, san: san, uci: uci, status: status, posKey: posKey, inCheck: inCheck, search: search, name: name, parseSq: parseSq, BL: BL, attacked: attacked, VAL: VAL, evaluate: evaluate };
  }
  var E = ENGINE();
  window.KSANChessEngine = E;
  var START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'];
  var LEVELS = [['Beginner', { depth: 1, ms: 300, noise: .35 }], ['Casual', { depth: 2, ms: 500, noise: .1 }], ['Club', { depth: 4, ms: 1200 }], ['Strong', { depth: 6, ms: 2500 }]];

  /* worker: the bot thinks off the main thread so the board never stutters */
  var worker = null, wcb = null;
  function think(fen, opt, cb) {
    if (worker === null) {
      try {
        var src = 'var E=(' + ENGINE.toString() + ')();onmessage=function(e){postMessage(E.search(e.data.fen,e.data.opt));};';
        worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        worker.onmessage = function (e) { var f = wcb; wcb = null; if (f) f(e.data); };
        worker.onerror = function () { worker = false; };
      } catch (e) { worker = false; }
    }
    if (worker) { wcb = cb; worker.postMessage({ fen: fen, opt: opt }); }
    else setTimeout(function () { cb(E.search(fen, opt)); }, 30);
  }

  /* compact link encoding: moves as UCI joined, base64url */
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function chime(freq) { try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; var c = chime.c = chime.c || new AC(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = freq || 330; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.08, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + .12); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .14); } catch (e) {} }

  /* ---------- piece set: an original chunky, shaded "neo-classic" design (drawn here, not copied) ---------- */
  var BASE = '<rect x="20" y="79" width="60" height="13" rx="6.5"/>';
  var COLLAR = function (y) { return '<path d="M31 ' + y + 'h38a4 4 0 0 1 0 8H31a4 4 0 0 1 0-8z"/>'; };
  var PSYM = {
    1: '<circle cx="50" cy="27" r="14"/><path d="M36 44h28a4 4 0 0 1 0 8H36a4 4 0 0 1 0-8z"/><path d="M39 52c-1 12-8 19-12 27h46c-4-8-11-15-12-27z"/>' + BASE,
    2: '<path d="M33 79c-2-8 2-16 10-23 4-4 5-8 4-13-5 4-11 6-16 6-5 0-8-4-6-9 3-7 7-13 12-18l1-9 6 6c14-1 26 8 30 24 3 12 2 25 0 36z"/><circle cx="37" cy="30" r="2.8" fill="currentColor" stroke="none"/><circle cx="28.5" cy="42.5" r="1.7" fill="currentColor" stroke="none"/><path d="M45 21c10 2 18 10 22 23" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/>' + BASE,
    3: '<circle cx="50" cy="13" r="6"/><path d="M50 19c-14 10-22 22-20 34 1 7 5 12 8 15h24c3-3 7-8 8-15 2-12-6-24-20-34z"/><path d="M57 33 47 46" fill="none" stroke="currentColor" stroke-width="3.2"/>' + COLLAR(68) + BASE,
    4: '<path d="M27 14h11v7h6v-7h12v7h6v-7h11v20H27z"/><path d="M31 34h38l-3 6H34z"/><path d="M35 40h30l3 30H32z"/><path d="M27 70h46a3 3 0 0 1 3 3v6H24v-6a3 3 0 0 1 3-3z"/>' + BASE,
    5: '<circle cx="18" cy="30" r="5"/><circle cx="33" cy="22" r="5"/><circle cx="50" cy="18" r="5.5"/><circle cx="67" cy="22" r="5"/><circle cx="82" cy="30" r="5"/><path d="M30 69 20 33l15 21-2-30 12 27 5-29 5 29 12-27-2 30 15-21-10 36z"/>' + COLLAR(67) + BASE,
    6: '<path d="M46 7h8v8h8v7h-8v9h-8v-9h-8v-7h8z"/><path d="M50 35c-4-6-9-9-15-9-11 0-16 10-13 21 2 9 7 15 9 21h38c2-6 7-12 9-21 3-11-2-21-13-21-6 0-11 3-15 9z"/><path d="M50 36v30" fill="none" stroke="currentColor" stroke-width="2.4" opacity=".5"/>' + COLLAR(67) + BASE
  };
  function pieceDefs() {
    if (document.getElementById('kp-defs')) return;
    var d = document.createElement('div');
    d.innerHTML = '<svg id="kp-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
      '<linearGradient id="kpg-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f1efea"/><stop offset="1" stop-color="#cfcac0"/></linearGradient>' +
      '<linearGradient id="kpg-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b6966"/><stop offset=".5" stop-color="#3e3c3a"/><stop offset="1" stop-color="#1c1b1a"/></linearGradient>' +
      Object.keys(PSYM).map(function (t) { return '<symbol id="kp-' + t + '" viewBox="0 0 100 100"><g stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">' + PSYM[t] + '</g></symbol>'; }).join('') + '</defs></svg>';
    document.body.appendChild(d.firstChild);
  }
  var PSTYLE = 'neo'; try { PSTYLE = (JSON.parse(localStorage.getItem('ksan.chess.look') || '{}').pieces) || 'neo'; } catch (e) {}
  var GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'], LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];
  function pieceSVG(pc) {
    if (PSTYLE === 'glyph') return '<span class="kc-gl" aria-hidden="true">' + GLYPH[pc & 7] + '</span>';
    if (PSTYLE === 'minimal') return '<span class="kc-mn" aria-hidden="true">' + (LETTER[pc & 7] || '') + '</span>';
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#kp-' + (pc & 7) + '"/></svg>';
  }

  /* ---------- Stockfish 18 (lite, single-threaded WASM) for analysis ---------- */
  var SF = { w: null, ready: false, busy: false, cur: null, next: null, failed: false, onfail: [] };
  function sfBoot(base) {
    if (SF.w || SF.failed) return;
    try {
      if (typeof WebAssembly !== 'object') throw new Error('no wasm');
      SF.w = new Worker((base || '') + 'engine/stockfish-18-lite-single.js');
      SF.w.onmessage = function (e) { sfLine(String(e.data || '')); };
      SF.w.onerror = function () { SF.failed = true; SF.w = null; SF.onfail.forEach(function (f) { f(); }); };
      SF.w.postMessage('uci'); SF.w.postMessage('setoption name MultiPV value 2'); SF.w.postMessage('isready');
    } catch (e) { SF.failed = true; }
  }
  function sfLine(l) {
    if (l === 'readyok') { SF.ready = true; if (SF.next && !SF.busy) sfGo(); return; }
    if (l.indexOf('bestmove') === 0) { SF.busy = false; var c = SF.cur; if (c && !c.stale && c.done) c.done(c); if (SF.next) sfGo(); return; }
    if (l.indexOf('info ') !== 0 || l.indexOf(' pv ') < 0) return;
    var c2 = SF.cur; if (!c2 || c2.stale) return;
    var g = function (k) { var m = l.match(new RegExp(' ' + k + ' (-?\\d+)')); return m ? +m[1] : null; };
    var mpv = g('multipv') || 1, mate = l.match(/ score mate (-?\d+)/), cp = l.match(/ score cp (-?\d+)/);
    c2.lines[mpv - 1] = { cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, pv: l.split(' pv ')[1].trim().split(' '), depth: g('depth') };
    if (mpv === 1) { c2.depth = g('depth') || 0; if (c2.cb) c2.cb(c2); }
  }
  function sfGo() { SF.cur = SF.next; SF.next = null; SF.busy = true; SF.w.postMessage('position fen ' + SF.cur.fen); SF.w.postMessage('go movetime ' + (SF.cur.ms || 1600)); }
  function sfAnalyse(job) {
    job.lines = []; job.depth = 0;
    if (SF.cur && SF.busy) SF.cur.stale = true;
    SF.next = job;
    if (!SF.w) return false;
    if (!SF.ready) return true;
    if (SF.busy) SF.w.postMessage('stop'); else sfGo();
    return true;
  }

  window.KSANChess = function (host, ctx) {
    ctx = ctx || {};
    var store = ctx.store || function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    var notify = ctx.notify || function () {}, award = ctx.award || function () {};
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var $ = function (s, r) { return (r || host).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || host).querySelectorAll(s)); };
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';

    /* game state */
    var G = null, st, sel = -1, legalNow = [], flipped = false, busy = false, over = null, peer = null, clockT = null, drag = null;
    var view = null, preview = null, evals = {}, cls = {}, posCache = {}, lastKey = '', coachOn = store('ksan.chess.coach') !== false, arrowOn = store('ksan.chess.arrow') !== false;
    function posAt(n) { if (n >= G.moves.length) return st; if (posCache[n]) return posCache[n]; var p = E.fromFEN(G.fen0); p.keys = [E.posKey(p)]; for (var i = 0; i < n; i++) { var mv = E.legal(p).filter(function (m) { return E.uci(m) === G.moves[i]; })[0]; if (!mv) break; E.make(p, mv); p.keys.push(E.posKey(p)); } return (posCache[n] = p); }
    function plyNow() { return view === null ? G.moves.length : view; }
    function cur() { return view === null ? st : posAt(view); }
    function fresh(cfg) {
      return Object.assign({ mode: 'bot', level: 2, you: 0, fen0: START, moves: [], sans: [], clock: 0, inc: 0, times: [0, 0], names: ['White', 'Black'], id: Math.random().toString(36).slice(2, 8) }, cfg || {});
    }
    function rebuild() {
      st = E.fromFEN(G.fen0); st.keys = [E.posKey(st)];
      G.sans = [];
      G.moves.forEach(function (u) { var m = find(u); if (!m) return; G.sans.push(E.san(st, m)); E.make(st, m); st.keys.push(E.posKey(st)); });
      over = null; var s = E.status(st); if (s.over) over = s;
      posCache = {}; if (view !== null && view >= G.moves.length) view = null;
      Object.keys(evals).forEach(function (k) { if (+k > G.moves.length) delete evals[k]; }); Object.keys(cls).forEach(function (k) { if (+k > G.moves.length) delete cls[k]; });
    }
    function find(u) { return E.legal(st).filter(function (m) { return E.uci(m) === u; })[0]; }
    function save() { if (G.mode !== 'live') store('ksan.chess', G); }

    pieceDefs(); sfBoot(ctx.engineBase || '');
    host.innerHTML = '<div class="kchess">' +
      '<div class="kc-board-wrap"><div class="kc-player top" data-ptop></div><div class="kc-brow"><div class="kc-eval" data-eval title="Stockfish evaluation"><i data-evw></i><span data-evt>0.0</span></div><div class="kc-board" data-board role="grid" aria-label="Chess board"></div><button type="button" class="kc-flipbtn" data-flip2 title="Flip board (F)" aria-label="Flip board">⇅</button><div class="kc-pvbar" data-pvbar hidden></div></div><div class="kc-player bot" data-pbot></div>' +
      '<div class="kc-nav"><button type="button" data-nv="first" aria-label="First move">⏮</button><button type="button" data-nv="prev" aria-label="Previous move">◀</button><button type="button" class="kc-live" data-nv="live">● Live</button><button type="button" data-nv="next" aria-label="Next move">▶</button><button type="button" data-nv="last" aria-label="Latest move">⏭</button></div></div>' +
      '<aside class="kc-side"><section class="kc-coach" data-coach aria-live="polite"><header><span class="kc-av" aria-hidden="true">♞</span><div><b>Coach</b><small>attacking style · in the spirit of Tal</small></div><button type="button" class="kc-tog" data-arrow aria-pressed="true" title="Show the best-move arrow">➚</button><button type="button" class="kc-tog" data-coachon aria-pressed="true" title="Coach on/off">●</button><button type="button" class="kc-tog" data-settings aria-expanded="false" title="Board settings">⚙</button></header><div class="kc-set" data-setpanel hidden></div><div class="kc-now" data-now></div><ol class="kc-feed" data-feed></ol><div class="kc-ask" data-askrow hidden><input data-askq maxlength="200" placeholder="Ask the coach about this position…" aria-label="Ask the coach"><button type="button" class="btn small" data-ask>Ask</button></div></section>' +
      '<div class="kc-status" data-status aria-live="polite"></div><ol class="kc-moves" data-moves aria-label="Moves"></ol>' +
      '<div class="kc-btns"><button class="btn small" type="button" data-new>New game</button><button class="btn small" type="button" data-undo>Undo</button><button class="btn small" type="button" data-flip>Flip</button><button class="btn small" type="button" data-hint>Hint</button><button class="btn small" type="button" data-resign>Resign</button><button class="btn small" type="button" data-pgn>Copy PGN</button></div>' +
      '<div class="kc-share" data-share hidden></div></aside><div class="kc-modal" data-modal hidden></div><div class="kc-promo" data-promo hidden></div></div>';
    var boardEl = $('[data-board]');

    /* ---------- board rendering ---------- */
    function sqAt(i) { var f = i % 8, r = 7 - Math.floor(i / 8); if (flipped) { f = 7 - f; r = 7 - r; } return r * 16 + f; }
    function drawBoard(anim) {
      var PV = preview ? pvPos() : null, P = PV ? PV.p : cur(), ply = plyNow(), live = view === null && !PV;
      var last = PV ? PV.last : ply ? find0(G.moves[ply - 1]) : null, chkSq = E.inCheck(P, P.turn) ? P.kings[P.turn] : -1;
      var targets = {}; if (live) legalNow.forEach(function (m) { if (m.from === sel) targets[m.to] = m.cap ? 'cap' : 'dot'; });
      var hang = live && coachOn && G.mode !== 'live' && G.mode !== 'link' ? hanging(P, G.mode === 'local' ? P.turn : G.you) : [];
      var h = '';
      for (var i = 0; i < 64; i++) {
        var s = sqAt(i), pc = P.b[s], light = ((s >> 4) + (s & 7)) % 2 === 1, cl = 'kc-sq ' + (light ? 'l' : 'd');
        if (last && (s === last[0] || s === last[1])) cl += ' last';
        if (live && s === sel) cl += ' sel'; if (s === chkSq) cl += ' chk'; if (targets[s]) cl += ' t-' + targets[s];
        if (hang.indexOf(s) > -1) cl += ' hang';
        var f = s & 7, r = s >> 4, coord = '';
        if (i % 8 === 0) coord += '<i class="rk">' + (r + 1) + '</i>'; if (i >= 56) coord += '<i class="fl">' + 'abcdefgh'[f] + '</i>';
        h += '<div class="' + cl + '" data-s="' + s + '" role="gridcell" aria-label="' + E.name(s) + (pc ? ' ' + (pc & 8 ? 'black ' : 'white ') + ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][pc & 7] : '') + '">' + coord + (pc ? '<span class="kc-pc ' + (pc & 8 ? 'b' : 'w') + '" data-pc="' + s + '">' + pieceSVG(pc) + '</span>' : '') + '</div>';
      }
      h += '<svg class="kc-arrows" viewBox="0 0 8 8" aria-hidden="true"><defs><marker id="kca-' + G.id + '" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.4" markerHeight="2.4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker></defs><g data-arrows></g></svg>';
      boardEl.innerHTML = h; drawArrows();
      if (anim && !reduce && look.anim !== 'off' && live) {
        var p = $('[data-pc="' + anim.to + '"]', boardEl), a = $('[data-s="' + anim.from + '"]', boardEl), b = $('[data-s="' + anim.to + '"]', boardEl);
        if (p && a && b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); p.style.transform = 'translate(' + (ra.left - rb.left) + 'px,' + (ra.top - rb.top) + 'px)'; p.style.transition = 'none'; requestAnimationFrame(function () { requestAnimationFrame(function () { p.style.transition = 'transform ' + (look.anim === 'fast' ? '.1s' : '.2s') + ' cubic-bezier(.2,.8,.2,1)'; p.style.transform = ''; }); }); }
      }
    }
    function xy(s) { var f = s & 7, r = s >> 4; if (flipped) { f = 7 - f; r = 7 - r; } return [f + .5, 7 - r + .5]; }
    function drawArrows() {
      var g = $('[data-arrows]', boardEl); if (!g) return;
      var e = evals[plyNow()], out = '';
      if (arrowOn && coachOn && e && e.best && !(view === null && over) && (view !== null || G.mode === 'local' || G.mode === 'bot' && st.turn === G.you)) {
        var a = xy(E.parseSq(e.best.slice(0, 2))), b = xy(E.parseSq(e.best.slice(2, 4))), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, k = (L - .32) / L;
        out += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + (a[0] + dx * k) + '" y2="' + (a[1] + dy * k) + '" class="best" marker-end="url(#kca-' + G.id + ')"/>';
      }
      g.innerHTML = out;
    }
    function find0(u) { return [E.parseSq(u.slice(0, 2)), E.parseSq(u.slice(2, 4))]; }
    function material() {
      var v = [0, 1, 3, 3, 5, 9, 0], cnt = { w: {}, b: {} }, start = { 1: 8, 2: 2, 3: 2, 4: 2, 5: 1 }, d = 0;
      var PB = cur().b; for (var s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } var p = PB[s]; if (!p) continue; var c = p & 8 ? 'b' : 'w', t = p & 7; cnt[c][t] = (cnt[c][t] || 0) + 1; d += (c === 'w' ? 1 : -1) * v[t]; }
      function lost(c) { var o = ''; [5, 4, 3, 2, 1].forEach(function (t) { var n = Math.max(0, start[t] - (cnt[c][t] || 0)); while (n--) o += '<i class="kc-cp ' + c + '">' + pieceSVG(t) + '</i>'; }); return o; }
      return { w: lost('b'), b: lost('w'), d: d };
    }
    function fmtClock(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
    function drawPlayers() {
      var mt = material(), bottom = flipped ? 1 : 0;
      [[$('[data-pbot]'), bottom], [$('[data-ptop]'), bottom ^ 1]].forEach(function (x) {
        var side = x[1], nm = G.names[side], caps = side === 0 ? mt.w : mt.b, adv = side === 0 ? mt.d : -mt.d, turn = !over && st.turn === side;
        x[0].innerHTML = '<span class="kc-dot ' + (side ? 'b' : 'w') + '"></span><b>' + esc(nm) + '</b><span class="kc-caps">' + caps + (adv > 0 ? ' <small>+' + adv + '</small>' : '') + '</span>' + (G.clock ? '<span class="kc-clock' + (turn ? ' on' : '') + (G.times[side] < 20000 ? ' low' : '') + '">' + fmtClock(G.times[side]) + '</span>' : '') ;
        x[0].classList.toggle('turn', turn);
      });
    }
    var BADGE = { brilliant: '!!', great: '!', best: '★', excellent: '', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' };
    function drawMoves() {
      var ol = $('[data-moves]'), h = '', ply = plyNow();
      for (var i = 0; i < G.sans.length; i += 2) {
        h += '<li>' + [i, i + 1].map(function (k) { if (k >= G.sans.length) return '<span></span>'; var c = cls[k + 1]; return '<button type="button" data-ply="' + (k + 1) + '" class="' + (ply === k + 1 ? 'on ' : '') + (c ? 'q-' + c.k : '') + '">' + esc(G.sans[k]) + (c && BADGE[c.k] ? '<sup>' + BADGE[c.k] + '</sup>' : '') + '</button>'; }).join('') + '</li>';
      }
      ol.innerHTML = h || '<li class="kc-empty">No moves yet.</li>';
      var on = $('.on', ol); if (on && on.scrollIntoView && view !== null) on.scrollIntoView({ block: 'nearest' }); else if (view === null) ol.scrollTop = ol.scrollHeight;
      $$('[data-ply]', ol).forEach(function (b) { b.addEventListener('click', function () { goPly(+b.dataset.ply); }); });
    }
    function goPly(n) { preview = null; clearInterval(pvTimer); n = Math.max(0, Math.min(G.moves.length, n)); view = n >= G.moves.length ? null : n; sel = -1; render(); }
    function statusText() {
      if (view !== null) return '<b>Reviewing</b> ' + (view === 0 ? 'the starting position' : 'move ' + Math.ceil(view / 2) + (view % 2 ? ' (White)' : ' (Black)') + ' of ' + Math.ceil(G.moves.length / 2)) + ' · the game is still live <button type="button" class="kc-link" data-golive>back to live →</button>';
      if (over) return '<b>' + (over.result === '½-½' ? 'Draw' : (over.result === '1-0' ? G.names[0] : G.names[1]) + ' wins') + '</b> · ' + esc(over.why);
      var who = G.names[st.turn], s = E.inCheck(st, st.turn) ? ' · <span class="k-bad">check</span>' : '';
      if (G.mode === 'bot') return (st.turn === G.you ? '<b>Your move</b>' : '<b>Thinking…</b>') + s + ' · ' + LEVELS[G.level][0] + ' bot';
      if (G.mode === 'link') return (st.turn === G.you ? '<b>Your move</b>' : '<b>Waiting for ' + esc(G.names[G.you ^ 1]) + '</b>') + s + ' · playing by link';
      if (G.mode === 'live') return (peer && peer.open ? (st.turn === G.you ? '<b>Your move</b>' : '<b>' + esc(who) + ' to move</b>') + ' · live' : '<b>Not connected</b>') + s;
      return '<b>' + esc(who) + ' to move</b>' + s + ' · same device';
    }
    function render(anim) {
      if (preview && anim) { preview = null; clearInterval(pvTimer); var pb = $('[data-pvbar]'); if (pb) pb.hidden = true; host.querySelector('.kchess').classList.remove('previewing'); }
      legalNow = over || view !== null || preview ? [] : (canMove() ? E.legal(st) : []);
      drawBoard(anim); drawPlayers(); drawMoves();
      $('[data-status]').innerHTML = statusText();
      var gl = $('[data-golive]'); if (gl) gl.addEventListener('click', function () { goPly(G.moves.length); });
      $('[data-undo]').disabled = !G.moves.length || G.mode === 'live' || G.mode === 'link' || busy;
      $('[data-resign]').disabled = !!over || !G.moves.length;
      $('[data-hint]').disabled = !!over || !canMove() || busy || view !== null;
      var ply = plyNow();
      $('[data-nv=first]').disabled = $('[data-nv=prev]').disabled = ply === 0;
      $('[data-nv=next]').disabled = $('[data-nv=last]').disabled = view === null;
      $('[data-nv=live]').classList.toggle('on', view === null);
      host.querySelector('.kchess').classList.toggle('reviewing', view !== null);
      drawShare();
      analyse(); drawEval(); coach();
    }
    /* ---------- line preview: step through the engine's best line without touching the game ---------- */
    var pvTimer = 0;
    function pvPos() {
      var p = E.fromFEN(preview.fen), last = null;
      for (var i = 0; i < preview.i; i++) { var mv = E.legal(p).filter(function (m) { return E.uci(m) === preview.moves[i]; })[0]; if (!mv) break; last = [mv.from, mv.to]; E.make(p, mv); }
      return { p: p, last: last };
    }
    function startPreview(i, play) {
      var e = evals[plyNow()]; if (!e || !e.pv || !e.pv.length) return;
      var P = cur(); preview = { fen: E.toFEN(P), moves: e.pv.slice(0, 8), sans: sanLine(P, e.pv, 8), i: Math.min(i, Math.min(8, e.pv.length)) };
      clearInterval(pvTimer); if (play) { preview.i = 0; pvTimer = setInterval(function () { if (!preview || preview.i >= preview.sans.length) return clearInterval(pvTimer); preview.i++; pvDraw(); }, reduce ? 300 : 900); }
      pvDraw();
    }
    function pvDraw() {
      var bar = $('[data-pvbar]');
      if (!preview) { bar.hidden = true; host.querySelector('.kchess').classList.remove('previewing'); return render(); }
      host.querySelector('.kchess').classList.add('previewing'); bar.hidden = false;
      bar.innerHTML = '<span>Preview · move ' + preview.i + ' of ' + preview.sans.length + (preview.i ? ' · <b>' + esc(preview.sans[preview.i - 1]) + '</b>' : '') + '</span><button type="button" data-pv="-1" aria-label="Back">◀</button><button type="button" data-pv="1" aria-label="Forward">▶</button><button type="button" data-pv="x">Back to game</button>';
      $$('[data-pv]', bar).forEach(function (b) { b.addEventListener('click', function () { clearInterval(pvTimer); var v = b.dataset.pv; if (v === 'x') preview = null; else preview.i = Math.max(0, Math.min(preview.sans.length, preview.i + +v)); pvDraw(); }); });
      drawBoard(); $$('[data-pvi]').forEach(function (b) { b.classList.toggle('on', +b.dataset.pvi === preview.i); });
    }
    function endPreview() { if (preview) { clearInterval(pvTimer); preview = null; pvDraw(); } }

    /* ---------- board settings (kept in this browser) ---------- */
    var THEMES = { classic: ['#e9e3d6', '#9a8f7c'], green: ['#eeeed2', '#769656'], walnut: ['#f0d9b5', '#b58863'], ice: ['#dee3e6', '#8ca2ad'], midnight: ['#9aa4b4', '#4a5568'], coral: ['#f6e3d8', '#d27a63'], purple: ['#e9e1f5', '#8c6fb8'] };
    var look = Object.assign({ anim: 'smooth', theme: 'classic', light: '', dark: '', pieces: 'neo', coords: true, lastmv: true, dots: true }, store('ksan.chess.look') || {});
    function applyLook() {
      var b = $('[data-board]'), t = THEMES[look.theme] || THEMES.classic;
      b.style.setProperty('--kl', look.theme === 'custom' ? look.light || t[0] : t[0]); b.style.setProperty('--kd', look.theme === 'custom' ? look.dark || t[1] : t[1]);
      b.classList.toggle('no-coords', !look.coords); b.classList.toggle('no-last', !look.lastmv); b.classList.toggle('no-dots', !look.dots); b.dataset.pieces = look.pieces;
      host.querySelector('.kchess').classList.toggle('no-anim', look.anim === 'off');
    }
    function setLook(k, v) { look[k] = v; store('ksan.chess.look', look); if (k === 'pieces') { PSTYLE = v; render(); } applyLook(); drawSettings(); }
    function drawSettings() {
      var p = $('[data-setpanel]'); if (p.hidden) return;
      var seg = function (k, opts) { return '<div class="kc-seg">' + opts.map(function (o) { return '<button type="button" data-lk="' + k + '" data-lv="' + o[0] + '" aria-pressed="' + (String(look[k]) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div>'; };
      var t = THEMES[look.theme] || THEMES.classic;
      p.innerHTML = '<h4>Board settings</h4><label>Animations</label>' + seg('anim', [['off', 'Off'], ['fast', 'Fast'], ['smooth', 'Smooth']]) +
        '<label>Board</label><div class="kc-themes">' + Object.keys(THEMES).map(function (k) { return '<button type="button" data-th="' + k + '" title="' + k + '" aria-pressed="' + (look.theme === k) + '" style="--a:' + THEMES[k][0] + ';--b:' + THEMES[k][1] + '"></button>'; }).join('') + '</div>' +
        '<div class="kc-cust"><label>Light <input type="color" data-cl="light" value="' + (look.light || t[0]) + '"></label><label>Dark <input type="color" data-cl="dark" value="' + (look.dark || t[1]) + '"></label></div>' +
        '<label>Pieces</label>' + seg('pieces', [['neo', 'Neo'], ['glyph', 'Classic'], ['minimal', 'Minimal']]) +
        '<label>Show</label><div class="kc-chk"><label><input type="checkbox" data-ck="coords"' + (look.coords ? ' checked' : '') + '> Coordinates</label><label><input type="checkbox" data-ck="lastmv"' + (look.lastmv ? ' checked' : '') + '> Last move</label><label><input type="checkbox" data-ck="dots"' + (look.dots ? ' checked' : '') + '> Move dots</label></div>' +
        '<div class="kc-row"><button type="button" class="btn small" data-lreset>Reset</button><button type="button" class="btn small" data-lclose>Done</button></div>';
      $$('[data-lk]', p).forEach(function (b) { b.addEventListener('click', function () { setLook(b.dataset.lk, b.dataset.lv); }); });
      $$('[data-th]', p).forEach(function (b) { b.addEventListener('click', function () { look.light = look.dark = ''; setLook('theme', b.dataset.th); }); });
      $$('[data-cl]', p).forEach(function (i) { i.addEventListener('input', function () { look[i.dataset.cl] = i.value; look.theme = 'custom'; store('ksan.chess.look', look); applyLook(); }); });
      $$('[data-ck]', p).forEach(function (i) { i.addEventListener('change', function () { setLook(i.dataset.ck, i.checked); }); });
      $('[data-lreset]', p).addEventListener('click', function () { look = { anim: 'smooth', theme: 'classic', light: '', dark: '', pieces: 'neo', coords: true, lastmv: true, dots: true }; PSTYLE = 'neo'; store('ksan.chess.look', look); render(); applyLook(); drawSettings(); });
      $('[data-lclose]', p).addEventListener('click', function () { p.hidden = true; $('[data-settings]').setAttribute('aria-expanded', 'false'); });
    }

    function canMove() { if (over || busy) return false; if (G.mode === 'local') return true; return st.turn === G.you && (G.mode !== 'live' || (peer && peer.open)); }

    /* ---------- analysis: Stockfish when it loads, the built-in engine otherwise ---------- */
    var PNAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
    function toWhite(L, side) { var v = L.mate != null ? (L.mate > 0 ? 10000 - L.mate : -10000 - L.mate) : (L.cp || 0); return side === 0 ? v : -v; }
    function sanLine(P, pv, n) { var p = E.fromFEN(E.toFEN(P)), out = []; for (var i = 0; i < Math.min(n, pv.length); i++) { var m = E.legal(p).filter(function (x) { return E.uci(x) === pv[i]; })[0]; if (!m) break; out.push(E.san(p, m)); E.make(p, m); } return out; }
    function analyse() {
      var ply = plyNow(), P = cur(), fen = E.toFEN(P), key = ply + '|' + fen;
      if (key === lastKey) return; lastKey = key;
      var stt = E.status(P);
      if (stt.over) { evals[ply] = { cp: stt.result === '1-0' ? 10000 : stt.result === '0-1' ? -10000 : 0, mate: stt.result === '½-½' ? null : 0, depth: 99, best: null, pv: [], final: true }; drawEval(); coach(); return; }
      var job = { fen: fen, ms: 1600, cb: function (c) { take(ply, P, c, false); }, done: function (c) { take(ply, P, c, true); } };
      if (!sfAnalyse(job)) fallback(ply, P, fen);
    }
    function fallback(ply, P, fen) {
      think(fen, { depth: 4, ms: 700 }, function (r) { if (!r) return; take(ply, P, { lines: [{ cp: r.score, mate: Math.abs(r.score) > 29000 ? (r.score > 0 ? 1 : -1) : null, pv: [r.move], depth: r.depth }], depth: r.depth }, true, true); });
    }
    SF.onfail.push(function () { lastKey = ''; if (host.isConnected) analyse(); });
    function take(ply, P, c, final, local) {
      var L = c.lines[0]; if (!L) return;
      var prev = evals[ply];
      if (prev && prev.final && !final) return;
      evals[ply] = { cp: toWhite(L, P.turn), mate: L.mate != null ? (P.turn === 0 ? L.mate : -L.mate) : null, depth: c.depth || L.depth || 0, best: L.pv[0], pv: L.pv, alt: c.lines[1] ? { cp: toWhite(c.lines[1], P.turn), pv: c.lines[1].pv } : null, final: final, local: !!local };
      classify(ply); classify(ply + 1);
      if (ply === plyNow()) { drawEval(); drawArrows(); coach(); }
      if (final || (evals[ply].depth >= 10)) drawMoves();
    }
    function drawEval() {
      var e = evals[plyNow()], bar = $('[data-eval]'); if (!bar) return;
      var cp = e ? e.cp : 0, pct = Math.abs(cp) >= 9000 ? (cp > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-.0035 * cp)) - 1);
      pct = Math.max(3, Math.min(97, pct)); if (Math.abs(cp) >= 9000) pct = cp > 0 ? 100 : 0;
      bar.classList.toggle('flip', flipped);
      $('[data-evw]', bar).style.height = pct + '%';
      var t = !e ? '…' : e.mate != null && Math.abs(cp) >= 9000 ? (e.mate === 0 ? (cp > 0 ? '1-0' : '0-1') : 'M' + Math.abs(e.mate)) : (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1);
      var tx = $('[data-evt]', bar); tx.textContent = t; tx.className = cp >= 0 ? 'w' : 'b';
      bar.title = 'Stockfish ' + (e ? (e.local ? '(offline: built-in engine) ' : '') + 'depth ' + e.depth + ' · ' + t : 'thinking');
    }
    /* move quality, chess-site style, measured from the mover's point of view */
    function clamp(v) { return Math.max(-1000, Math.min(1000, v)); }
    function classify(n) {
      if (n < 1 || n > G.moves.length) return;
      var a = evals[n - 1], b = evals[n]; if (!a || !b || (!a.final && a.depth < 10) || (!b.final && b.depth < 10)) return;
      var mover = (n - 1) % 2 === 0 ? 0 : 1; if (G.fen0 !== START) mover = posAt(n - 1).turn;
      var sign = mover === 0 ? 1 : -1, loss = sign * (clamp(a.cp) - clamp(b.cp)), after = sign * clamp(b.cp);
      var k = loss <= 10 ? 'best' : loss <= 35 ? 'excellent' : loss <= 80 ? 'good' : loss <= 160 ? 'inaccuracy' : loss <= 320 ? 'mistake' : 'blunder';
      if (a.best && a.best === G.moves[n - 1]) k = 'best';
      if (loss <= 30 && after > -80 && sacrifice(n)) k = 'brilliant';
      else if (k === 'best' && a.alt && sign * (clamp(a.cp) - clamp(a.alt.cp)) > 180) k = 'great';
      cls[n] = { k: k, loss: loss, after: after };
    }
    function sacrifice(n) {   /* the moved piece can be taken and nothing was captured worth as much */
      var P0 = posAt(n - 1), P1 = posAt(n), u = G.moves[n - 1], to = E.parseSq(u.slice(2, 4)), from = E.parseSq(u.slice(0, 2));
      var pc = P0.b[from], t = pc & 7, capt = P0.b[to] & 7, me = pc & 8 ? 1 : 0;
      if (t === 1 || t === 6) return false;
      if (!E.attacked(P1.b, to, me ^ 1)) return false;
      if (E.VAL[capt] >= E.VAL[t]) return false;
      return !E.attacked(P1.b, to, me) || E.VAL[t] >= 500;
    }
    function hanging(P, side) {
      var out = []; for (var q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } var pc = P.b[q]; if (!pc || (pc & 8 ? 1 : 0) !== side || (pc & 7) === 6 || (pc & 7) === 1) continue; if (E.attacked(P.b, q, side ^ 1) && !E.attacked(P.b, q, side)) out.push(q); } return out;
    }
    /* turn the engine's move into plain coaching language */
    function explain(P, e) {
      var u = e.best, from = E.parseSq(u.slice(0, 2)), to = E.parseSq(u.slice(2, 4)), m = E.legal(P).filter(function (x) { return E.uci(x) === u; })[0]; if (!m) return '';
      var san = E.san(P, m), pc = P.b[from], t = pc & 7, cap = P.b[to] & 7, me = P.turn, ek = P.kings[me ^ 1], near = Math.max(Math.abs((to & 7) - (ek & 7)), Math.abs((to >> 4) - (ek >> 4))) <= 2;
      var Q = E.fromFEN(E.toFEN(P)); E.make(Q, m); var gives = E.inCheck(Q, Q.turn), hangs = E.attacked(Q.b, to, me ^ 1) && E.VAL[cap] < E.VAL[t] && t !== 1;
      var mateIn = e.mate != null && (me === 0 ? e.mate > 0 : e.mate < 0) ? Math.abs(e.mate) : 0, mine = (me === 0 ? 1 : -1) * e.cp;
      if (mateIn) return 'There is a forced mate in ' + mateIn + '. Go for the throat: <b>' + san + '</b>' + (gives ? ', with check.' : '.');
      if (/O-O/.test(san)) return '<b>' + san + '</b>. Tuck the king away and bring the rook toward the centre; the attack comes after.';
      if (hangs && !gives && cap === 0) return '<b>' + san + '</b>! Offer the ' + PNAME[t] + '. If they take it, lines open toward the king. Engine still has you at ' + fmt(mine) + '.';
      if (hangs) return '<b>' + san + '</b>! A real sacrifice' + (gives ? ' with check' : '') + '. Calculate, then dare.';
      if (cap) return '<b>' + san + '</b> takes the ' + PNAME[cap] + (gives ? ' with check' : '') + '. Collect the material, then keep forcing.';
      if (gives) return '<b>' + san + '</b>, check. Forcing moves first: checks, captures, threats.';
      if (near) return '<b>' + san + '</b> brings the ' + PNAME[t] + ' toward their king. Add attackers before you strike.';
      if (G.moves.length < 16 && (t === 2 || t === 3) && ((from >> 4) === (me ? 7 : 0))) return '<b>' + san + '</b>. Develop with purpose: the ' + PNAME[t] + ' wants an active square aimed at the centre or the king.';
      if (t === 1 && ((to & 7) === 3 || (to & 7) === 4) && G.moves.length < 20) return '<b>' + san + '</b>. Claim the centre; space now means attacking chances later.';
      return '<b>' + san + '</b> is the engine\'s pick. It improves your position quietly; keep pieces pointed at the king.';
    }
    function fmt(v) { return Math.abs(v) >= 9000 ? 'a mating attack' : (v >= 0 ? '+' : '') + (v / 100).toFixed(1); }
    var VERDICT = { brilliant: ['Brilliant!!', 'A true sacrifice that holds up. That is how attacks are born.'], great: ['Great move!', 'The only move that keeps the advantage.'], best: ['Best move', 'Exactly what the engine wanted.'], excellent: ['Excellent', 'Almost as strong as the top choice.'], good: ['Good', 'Solid, a little slower than best.'], inaccuracy: ['Inaccuracy', 'There was something sharper.'], mistake: ['Mistake', 'This gives back a real chunk of the evaluation.'], blunder: ['Blunder', 'This loses material or the game. Look for their reply.'] };
    function coach() {
      var now = $('[data-now]'), feed = $('[data-feed]'); if (!now) return;
      host.querySelector('.kchess').classList.toggle('coach-off', !coachOn);
      if (!coachOn) { now.innerHTML = '<p class="kc-dim">Coach is off. Turn it back on with ●.</p>'; feed.innerHTML = ''; return; }
      var ply = plyNow(), P = cur(), e = evals[ply], myTurn = view !== null || G.mode === 'local' || (st.turn === G.you), h = '';
      if (view === null && over) h = '<p><b>Game over.</b> Step back through the moves with ◀ to see where it turned. Every blunder is a lesson; every sacrifice, a story.</p>';
      else if (!e) h = '<p class="kc-dim">Reading the position…</p>';
      else if (!myTurn) h = '<p>Their move. While they think, ask yourself: <b>what is their threat?</b> Then look for your checks, captures and threats.</p>';
      else {
        var mine = (P.turn === 0 ? 1 : -1) * e.cp, line = sanLine(P, e.pv || [], 5);
        h = '<p class="kc-eval-l">' + (mine > 150 ? 'You are better (' + fmt(mine) + '). Press!' : mine < -150 ? 'You are worse (' + fmt(mine) + '). Complicate. Make them find hard moves.' : 'Balanced (' + fmt(mine) + '). Find the most active plan.') + '</p>';
        h += '<p>' + explain(P, e) + '</p>';
        var L8 = sanLine(P, e.pv || [], 8);
        if (L8.length > 1) {
          var no = Math.floor(ply / 2) + 1, wt = P.turn === 0, parts = [];
          L8.forEach(function (m, i) { var white = wt ? i % 2 === 0 : i % 2 === 1, num = white ? (no + Math.floor((i + (wt ? 0 : 1)) / 2)) + '.' : (i === 0 ? no + '…' : ''); parts.push((num ? '<i>' + num + '</i>' : '') + '<button type="button" data-pvi="' + (i + 1) + '" class="' + (preview && preview.i === i + 1 ? 'on' : '') + '">' + esc(m) + '</button>'); });
          h += '<div class="kc-line"><span>Best line · click a move to see it on the board</span><p>' + parts.join(' ') + '</p><button type="button" class="btn small" data-pvplay>▶ Play it out</button></div>';
        }
        var hg = hanging(P, P.turn); if (hg.length) h += '<p class="kc-warn">Careful: your ' + hg.slice(0, 2).map(function (q) { return PNAME[P.b[q] & 7] + ' on ' + E.name(q); }).join(' and ') + (hg.length > 1 ? ' are' : ' is') + ' undefended.</p>';
        if (e.local) h += '<p class="kc-dim">Stockfish isn\'t loaded, so this uses the lighter built-in engine.</p>';
      }
      now.innerHTML = h;
      $$('[data-pvi]', now).forEach(function (b) { b.addEventListener('click', function () { startPreview(+b.dataset.pvi); }); });
      var pp = $('[data-pvplay]', now); if (pp) pp.addEventListener('click', function () { startPreview(1, true); });
      var items = [];
      for (var n = Math.max(1, G.moves.length - 7); n <= G.moves.length; n++) {
        var c = cls[n]; if (!c) continue; var mover = posAt(n - 1).turn, yours = G.mode === 'local' || mover === G.you; if (!yours && c.k !== 'blunder' && c.k !== 'mistake') continue;
        items.push('<li class="q-' + c.k + '" data-ply="' + n + '"><b>' + Math.ceil(n / 2) + (n % 2 ? '. ' : '… ') + esc(G.sans[n - 1]) + '</b> <span>' + VERDICT[c.k][0] + '</span><small>' + (yours ? VERDICT[c.k][1] : 'Their mistake. Punish it!') + '</small></li>');
      }
      feed.innerHTML = items.reverse().join('');
      $$('[data-ply]', feed).forEach(function (li) { li.addEventListener('click', function () { goPly(+li.dataset.ply); }); });
    }
    /* optional: deeper explanations from Claude with the key saved in the KSAN assistant (this browser only) */
    var AK = store('ksan.assistant') || {};
    if (AK.key) $('[data-askrow]').hidden = false;
    $('[data-ask]').addEventListener('click', function () {
      var q = $('[data-askq]').value.trim() || 'What should I play here and why?', P = cur(), e = evals[plyNow()] || {}, btn = this;
      btn.disabled = true; btn.textContent = '…';
      var facts = 'FEN: ' + E.toFEN(P) + '\nSide to move: ' + (P.turn ? 'Black' : 'White') + '\nStockfish eval (White POV, centipawns): ' + (e.cp != null ? e.cp : 'n/a') + '\nStockfish line: ' + sanLine(P, e.pv || [], 6).join(' ') + '\nGame so far: ' + G.sans.join(' ');
      fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': AK.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: AK.model || 'claude-sonnet-5-5', max_tokens: 400, system: 'You are a chess coach with a bold, attacking, sacrificial teaching style inspired by the games of Mikhail Tal. Base every concrete claim on the Stockfish facts given; never invent variations that contradict them. Answer in at most 90 words, plain text, addressing the student directly.', messages: [{ role: 'user', content: facts + '\n\nQuestion: ' + q }] }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || r.status); return j; }); })
        .then(function (j) { var t = (j.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join(' '); $('[data-feed]').insertAdjacentHTML('afterbegin', '<li class="q-ai"><b>Coach (Claude)</b><small>' + esc(t) + '</small></li>'); })
        .catch(function (er) { $('[data-feed]').insertAdjacentHTML('afterbegin', '<li class="q-blunder"><b>Couldn\'t reach Claude</b><small>' + esc(er.message) + '</small></li>'); })
        .then(function () { btn.disabled = false; btn.textContent = 'Ask'; });
    });
    $('[data-coachon]').addEventListener('click', function () { coachOn = !coachOn; store('ksan.chess.coach', coachOn); this.setAttribute('aria-pressed', coachOn); render(); });
    $('[data-arrow]').addEventListener('click', function () { arrowOn = !arrowOn; store('ksan.chess.arrow', arrowOn); this.setAttribute('aria-pressed', arrowOn); drawArrows(); });
    $('[data-coachon]').setAttribute('aria-pressed', coachOn); $('[data-arrow]').setAttribute('aria-pressed', arrowOn);
    $$('[data-nv]').forEach(function (b) { b.addEventListener('click', function () { var n = plyNow(), k = b.dataset.nv; goPly(k === 'first' ? 0 : k === 'prev' ? n - 1 : k === 'next' ? n + 1 : G.moves.length); }); });
    document.addEventListener('keydown', function (e) {
      if (!host.isConnected || !host.offsetParent || /input|textarea|select/i.test(e.target.tagName)) return;
      if (!(host.contains(e.target) || e.target === document.body)) return;
      var n = plyNow();
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPly(n - 1); } else if (e.key === 'ArrowRight') { e.preventDefault(); goPly(n + 1); } else if (e.key === 'Home') { e.preventDefault(); goPly(0); } else if (e.key === 'End') { e.preventDefault(); goPly(G.moves.length); }
    });

    /* ---------- moving ---------- */
    function play(m, from) {
      var u = E.uci(m), sanS = E.san(st, m);
      E.make(st, m); st.keys.push(E.posKey(st)); G.moves.push(u); G.sans.push(sanS);
      if (G.clock && G.moves.length > 1) G.times[st.turn ^ 1] += G.inc * 1000;
      sel = -1; var s = E.status(st); over = s.over ? s : null;
      chime(m.cap ? 220 : 330);
      save(); render({ from: m.from, to: m.to });
      if (from !== 'peer' && G.mode === 'live' && peer && peer.open) peer.send({ t: 'move', u: u });
      if (over) finish();
      else if (G.mode === 'bot' && st.turn !== G.you) botMove();
      startClock();
    }
    function tryMove(from, to) {
      var ms = legalNow.filter(function (m) { return m.from === from && m.to === to; });
      if (!ms.length) return false;
      if (ms.length > 1) { promo(ms); return true; }
      play(ms[0]); return true;
    }
    function promo(ms) {
      var p = $('[data-promo]'), white = !(ms[0].pc & 8);
      p.innerHTML = '<div class="kc-pbox"><b>Promote to</b><div>' + [5, 4, 3, 2].map(function (t) { return '<button type="button" data-pr="' + t + '" class="kc-pc ' + (white ? 'w' : 'b') + '" aria-label="' + ['', '', 'knight', 'bishop', 'rook', 'queen'][t] + '">' + pieceSVG(t) + '</button>'; }).join('') + '</div></div>';
      p.hidden = false; $('[data-pr]', p).focus();
      $$('[data-pr]', p).forEach(function (b) { b.addEventListener('click', function () { p.hidden = true; play(ms.filter(function (m) { return (m.pr & 7) === +b.dataset.pr; })[0]); }); });
    }
    function botMove() {
      busy = true; render();
      var t0 = Date.now(), lv = LEVELS[G.level][1];
      think(E.toFEN(st), { depth: lv.depth, ms: lv.ms, noise: lv.noise }, function (r) {
        setTimeout(function () {
          busy = false; if (!host.isConnected || !r) { render(); return; }
          var m = find(r.move); if (m) play(m, 'bot'); else render();
        }, Math.max(0, 350 - (Date.now() - t0)));
      });
    }
    function finish() {
      stopClock();
      var res = over.result, youWon = (G.mode === 'bot' || G.mode === 'link' || G.mode === 'live') && ((res === '1-0' && G.you === 0) || (res === '0-1' && G.you === 1));
      if (G.mode === 'bot' && youWon) { award('checkmate'); if (G.level >= 3) award('grandmaster'); }
      var rec = store('ksan.chess.stats') || { w: 0, l: 0, d: 0 };
      if (G.mode !== 'local') { if (res === '½-½') rec.d++; else if (youWon) rec.w++; else rec.l++; store('ksan.chess.stats', rec); }
      notify('Game over', (res === '½-½' ? 'Draw' : (res === '1-0' ? G.names[0] : G.names[1]) + ' wins') + ' by ' + over.why + '.', 'chess');
    }

    /* ---------- input: click or drag ---------- */
    boardEl.addEventListener('pointerdown', function (e) {
      if (view !== null) { goPly(G.moves.length); return; }
      var cell = e.target.closest('[data-s]'); if (!cell) return;
      var s = +cell.dataset.s, pc = st.b[s];
      if (sel >= 0 && s !== sel && tryMove(sel, s)) return;
      if (pc && legalNow.some(function (m) { return m.from === s; })) {
        sel = s; render();
        var el = $('[data-pc="' + s + '"]', boardEl); if (!el) return;
        var r = el.getBoundingClientRect();
        drag = { s: s, el: el, x0: e.clientX, y0: e.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2, moved: false };
        boardEl.setPointerCapture(e.pointerId);
      } else if (sel >= 0) { sel = -1; render(); }
    });
    boardEl.addEventListener('pointermove', function (e) {
      if (!drag) return; var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      drag.moved = true; drag.el.classList.add('drag'); drag.el.style.transform = 'translate(' + (e.clientX - drag.cx) + 'px,' + (e.clientY - drag.cy) + 'px) scale(1.12)';
    });
    boardEl.addEventListener('pointerup', function (e) {
      if (!drag) return; var d = drag; drag = null;
      if (!d.moved) return;
      var under = document.elementsFromPoint(e.clientX, e.clientY).filter(function (x) { return x.dataset && x.dataset.s; })[0];
      if (!under || !tryMove(d.s, +under.dataset.s)) { d.el.classList.remove('drag'); d.el.style.transform = ''; }
    });
    boardEl.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sel >= 0) { sel = -1; render(); } });

    /* ---------- clocks ---------- */
    function startClock() {
      stopClock(); if (!G.clock || over || G.moves.length < 1) return;
      var t0 = Date.now(), side = st.turn, base = G.times[side];
      clockT = setInterval(function () {
        if (!host.isConnected) return stopClock();
        G.times[side] = base - (Date.now() - t0);
        if (G.times[side] <= 0) { G.times[side] = 0; over = { over: true, result: side ? '1-0' : '0-1', why: 'time' }; if (G.mode === 'live' && peer) peer.send({ t: 'flag', side: side }); render(); finish(); return; }
        drawPlayers();
      }, 200);
    }
    function stopClock() { clearInterval(clockT); clockT = null; }

    /* ---------- buttons ---------- */
    $('[data-flip]').addEventListener('click', function () { flipped = !flipped; render(); });
    $('[data-flip2]').addEventListener('click', function () { flipped = !flipped; preview ? pvDraw() : render(); });
    $('[data-settings]').addEventListener('click', function () { var p = $('[data-setpanel]'); p.hidden = !p.hidden; this.setAttribute('aria-expanded', !p.hidden); drawSettings(); });
    document.addEventListener('keydown', function (e) { if (!host.isConnected || /input|textarea|select/i.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'f' || e.key === 'F') { flipped = !flipped; preview ? pvDraw() : render(); } if (e.key === 'Escape' && preview) endPreview(); });
    applyLook();
    $('[data-undo]').addEventListener('click', function () {
      if (busy) return; var n = G.mode === 'bot' ? (st.turn === G.you ? 2 : 1) : 1;
      G.moves = G.moves.slice(0, Math.max(0, G.moves.length - n)); rebuild(); sel = -1; save(); render();
      if (G.mode === 'bot' && st.turn !== G.you && !over) botMove();
    });
    $('[data-hint]').addEventListener('click', function () {
      var b = this; b.disabled = true; b.textContent = '…';
      think(E.toFEN(st), { depth: 4, ms: 900 }, function (r) {
        b.textContent = 'Hint'; b.disabled = false; if (!r) return;
        var f = E.parseSq(r.move.slice(0, 2)), t = E.parseSq(r.move.slice(2, 4)); sel = f; render();
        var c = $('[data-s="' + t + '"]', boardEl); if (c) c.classList.add('hint');
      });
    });
    $('[data-resign]').addEventListener('click', function () {
      if (over) return; var side = G.mode === 'local' ? st.turn : G.you;
      over = { over: true, result: side ? '1-0' : '0-1', why: (side ? 'Black' : 'White') + ' resigned' };
      if (G.mode === 'live' && peer) peer.send({ t: 'resign', side: side });
      save(); render(); finish();
    });
    $('[data-pgn]').addEventListener('click', function () {
      var res = over ? over.result.replace('½-½', '1/2-1/2') : '*', d = new Date(), pgn = '[Event "KSAN Chess"]\n[Date "' + d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + '"]\n[White "' + G.names[0] + '"]\n[Black "' + G.names[1] + '"]\n[Result "' + res + '"]\n\n';
      for (var i = 0; i < G.sans.length; i += 2) pgn += (i / 2 + 1) + '. ' + G.sans[i] + (G.sans[i + 1] ? ' ' + G.sans[i + 1] : '') + ' ';
      pgn += res;
      var b = this; (navigator.clipboard ? navigator.clipboard.writeText(pgn) : Promise.reject()).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy PGN'; }, 1500); }, function () { prompt('PGN', pgn); });
    });
    $('[data-new]').addEventListener('click', newDialog);

    /* ---------- new game dialog ---------- */
    function newDialog() {
      var m = $('[data-modal]');
      m.innerHTML = '<form class="kc-new" data-nf><h3>New game</h3>' +
        '<fieldset><legend>Opponent</legend><div class="kc-opts">' + [['bot', 'Bot', 'Play the engine'], ['local', 'Same device', 'Two people, one screen'], ['link', 'By link', 'Send a link after each move'], ['live', 'Live', 'Direct connection, no server']].map(function (o, i) { return '<label><input type="radio" name="mode" value="' + o[0] + '"' + ((G ? G.mode : 'bot') === o[0] || (!G && !i) ? ' checked' : '') + '><span><b>' + o[1] + '</b><small>' + o[2] + '</small></span></label>'; }).join('') + '</div></fieldset>' +
        '<div class="kc-row" data-for="bot"><label>Strength <select class="input" name="level">' + LEVELS.map(function (l, i) { return '<option value="' + i + '"' + (i === (G ? G.level : 1) ? ' selected' : '') + '>' + l[0] + '</option>'; }).join('') + '</select></label></div>' +
        '<div class="kc-row" data-for="bot link live"><label>You play <select class="input" name="color"><option value="0">White</option><option value="1">Black</option><option value="r">Random</option></select></label></div>' +
        '<fieldset data-for="bot local live"><legend>Time control</legend><div class="kc-opts kc-tc">' + [['0', 'No clock', 'take your time'], ['1+0', '1 min', 'bullet'], ['3+2', '3 | 2', 'blitz'], ['5+0', '5 min', 'blitz'], ['10+0', '10 min', 'rapid'], ['10+5', '10 | 5', 'rapid']].map(function (o) { var cur0 = G && G.clock ? (G.clock / 60000) + '+' + G.inc : '0'; return '<label><input type="radio" name="clock" value="' + o[0] + '"' + (cur0 === o[0] ? ' checked' : '') + '><span><b>' + o[1] + '</b><small>' + o[2] + '</small></span></label>'; }).join('') + '</div></fieldset>' +
        '<div class="kc-row" data-for="link live"><label>Your name <input class="input" name="me" maxlength="20" value="' + esc(store('ksan.chess.name') || 'Player') + '"></label></div>' +
        '<div class="kc-row" data-for="live"><label class="kc-join"><input type="checkbox" name="join"> I have a code from a friend</label></div>' +
        '<div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn primary" type="submit">Start</button></div></form>';
      m.hidden = false;
      var f = $('[data-nf]', m);
      function sync() { var mode = f.mode.value; $$('[data-for]', f).forEach(function (r) { r.hidden = r.dataset.for.split(' ').indexOf(mode) < 0; }); }
      $$('[name=mode]', f).forEach(function (r) { r.addEventListener('change', sync); }); sync();
      $('[data-x]', m).addEventListener('click', function () { m.hidden = true; });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var mode = f.mode.value, col = f.color.value === 'r' ? Math.round(Math.random()) : +f.color.value, me = (f.me.value || 'Player').trim().slice(0, 20), clk = f.clock.value !== '0' ? f.clock.value.split('+').map(Number) : null;
        store('ksan.chess.name', me);
        stopClock(); if (peer) { peer.close(); peer = null; }
        if (mode === 'live' && f.join.checked) { m.hidden = true; liveJoin(me); return; }
        G = fresh({ mode: mode, level: +f.level.value, you: mode === 'local' ? 0 : col, clock: mode !== 'link' && clk ? clk[0] * 60000 : 0, inc: clk ? clk[1] : 0 });
        G.times = [G.clock, G.clock];
        if (mode === 'bot') G.names = col ? [LEVELS[G.level][0] + ' bot', 'You'] : ['You', LEVELS[G.level][0] + ' bot'];
        if (mode === 'link' || mode === 'live') G.names = col ? ['Friend', me] : [me, 'Friend'];
        flipped = G.you === 1; m.hidden = true; evals = {}; cls = {}; view = null; lastKey = ''; rebuild(); save(); render();
        if (mode === 'bot' && st.turn !== G.you) botMove();
        if (mode === 'live') liveHost(me);
      });
      f.mode.focus && $('[name=mode]:checked', f).focus();
    }

    /* ---------- play by link ---------- */
    function linkFor() {
      var base = ctx.shareBase || (location.origin + location.pathname.replace(/[^/]*$/, '') + 'chess.html');
      return base + '#g=' + b64e(JSON.stringify({ i: G.id, m: G.moves.join(' '), n: G.names, f: G.fen0 === START ? undefined : G.fen0 }));
    }
    function drawShare() {
      var box = $('[data-share]');
      if (G.mode === 'link') {
        var myTurnDone = st.turn !== G.you || over;
        box.hidden = false;
        box.innerHTML = myTurnDone ? '<p>' + (over ? 'Send the final position:' : 'Your move is in. Send this link to ' + esc(G.names[G.you ^ 1]) + ':') + '</p><div class="kc-copy"><input class="input" readonly value="' + esc(linkFor()) + '" aria-label="Game link"><button class="btn small primary" type="button" data-cl>Copy</button></div><p class="kc-fine">When they reply with a link, open it here.</p>' : '<p class="kc-fine">Make your move, then copy the link to send back.</p>';
        var cl = $('[data-cl]', box); if (cl) cl.addEventListener('click', function () { var inp = $('input', box); inp.select(); (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).then(function () { cl.textContent = 'Copied'; }, function () { document.execCommand('copy'); cl.textContent = 'Copied'; }); });
      } else if (G.mode !== 'live') { box.hidden = true; box.innerHTML = ''; }
    }
    function openLink(hash) {
      var d; try { d = JSON.parse(b64d(hash)); } catch (e) { notify('That game link is damaged', 'Ask for a fresh one.', 'chess'); return false; }
      var moves = d.m ? d.m.split(' ').filter(Boolean) : [];
      var me = store('ksan.chess.name') || 'Player', you = moves.length % 2;   /* whoever opens the link plays the side to move */
      G = fresh({ mode: 'link', id: d.i || 'g', moves: moves, fen0: d.f || START, you: you });
      G.names = d.n || ['White', 'Black']; if (G.names[you] === 'Friend' || !G.names[you]) G.names[you] = me;
      rebuild(); flipped = you === 1; save(); render();
      return true;
    }

    /* ---------- live: WebRTC data channel with copy-paste signalling ---------- */
    var ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
    function packSDP(desc) { return b64e(JSON.stringify({ t: desc.type, s: desc.sdp })); }
    function unpackSDP(code) { var j = JSON.parse(b64d(code.trim())); return { type: j.t, sdp: j.s }; }
    function gathered(pc) { return new Promise(function (res) { if (pc.iceGatheringState === 'complete') return res(); var t = setTimeout(res, 4000); pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); }); }
    function wire(pc, ch, me) {
      peer = { pc: pc, ch: ch, open: false, send: function (o) { try { if (ch.readyState === 'open') ch.send(JSON.stringify(o)); } catch (e) {} }, close: function () { try { ch.close(); pc.close(); } catch (e) {} } };
      ch.onopen = function () { peer.open = true; peer.send({ t: 'hello', name: me, you: G ? G.you : null, clock: G ? [G.clock, G.inc] : null }); notify('Connected', 'Live game started.', 'chess'); render(); };
      ch.onclose = function () { if (peer) peer.open = false; if (host.isConnected) { render(); notify('Disconnected', 'The live connection closed.', 'chess'); } };
      ch.onmessage = function (e) {
        var d; try { d = JSON.parse(e.data); } catch (er) { return; }
        if (d.t === 'hello') { if (d.you != null && G && G.mode === 'live' && G.waiting) { G.you = d.you ^ 1; G.clock = d.clock ? d.clock[0] : 0; G.inc = d.clock ? d.clock[1] : 0; G.times = [G.clock, G.clock]; G.waiting = false; flipped = G.you === 1; } if (G) { G.names[G.you ^ 1] = String(d.name || 'Friend').slice(0, 20); } rebuild(); render(); }
        else if (d.t === 'move') { var m = find(d.u); if (m && st.turn !== G.you) play(m, 'peer'); }
        else if (d.t === 'resign') { over = { over: true, result: d.side ? '1-0' : '0-1', why: (d.side ? 'Black' : 'White') + ' resigned' }; render(); finish(); }
        else if (d.t === 'flag') { over = { over: true, result: d.side ? '1-0' : '0-1', why: 'time' }; render(); finish(); }
      };
    }
    function liveHost(me) {
      var box = $('[data-share]'); box.hidden = false; box.innerHTML = '<p class="kc-fine">Creating an invite code…</p>';
      var pc = new RTCPeerConnection({ iceServers: ICE }), ch = pc.createDataChannel('ksan-chess');
      wire(pc, ch, me);
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return gathered(pc); }).then(function () {
        box.innerHTML = '<p><b>1.</b> Send this invite code to your friend. They open KSAN Chess, choose New game → Live → “I have a code”.</p><div class="kc-copy"><textarea class="input" readonly rows="3" aria-label="Invite code">' + packSDP(pc.localDescription) + '</textarea><button class="btn small primary" type="button" data-c1>Copy</button></div>' +
          '<p><b>2.</b> Paste the reply code they send back:</p><div class="kc-copy"><textarea class="input" rows="3" data-ans aria-label="Reply code"></textarea><button class="btn small" type="button" data-go>Connect</button></div><p class="kc-fine">Codes connect your two browsers directly. Some strict networks block direct connections; if so, play by link.</p>';
        copyBtn($('[data-c1]', box), $('textarea', box));
        $('[data-go]', box).addEventListener('click', function () { var v = $('[data-ans]', box).value; try { pc.setRemoteDescription(unpackSDP(v)).then(function () { box.innerHTML = '<p class="kc-fine">Connecting…</p>'; }).catch(function () { notify('That reply code did not work', 'Ask your friend to copy it again.', 'chess'); }); } catch (e) { notify('That is not a reply code', '', 'chess'); } });
      }).catch(function (e) { box.innerHTML = '<p class="k-bad">Live play is not available in this browser: ' + esc(e.message) + '</p>'; });
      pc.onconnectionstatechange = function () { if (pc.connectionState === 'connected') { box.hidden = true; } };
    }
    function liveJoin(me) {
      G = fresh({ mode: 'live', waiting: true, you: 1 }); G.names = ['Friend', me]; rebuild(); flipped = true; render();
      var box = $('[data-share]'); box.hidden = false;
      box.innerHTML = '<p><b>1.</b> Paste the invite code from your friend:</p><div class="kc-copy"><textarea class="input" rows="3" data-off aria-label="Invite code"></textarea><button class="btn small primary" type="button" data-mk>Create reply</button></div>';
      $('[data-mk]', box).addEventListener('click', function () {
        var pc = new RTCPeerConnection({ iceServers: ICE }), off;
        try { off = unpackSDP($('[data-off]', box).value); } catch (e) { notify('That is not an invite code', '', 'chess'); return; }
        pc.ondatachannel = function (e) { wire(pc, e.channel, me); };
        pc.setRemoteDescription(off).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return gathered(pc); }).then(function () {
          box.innerHTML = '<p><b>2.</b> Send this reply code back to your friend:</p><div class="kc-copy"><textarea class="input" readonly rows="3" aria-label="Reply code">' + packSDP(pc.localDescription) + '</textarea><button class="btn small primary" type="button" data-c2>Copy</button></div><p class="kc-fine">The game starts as soon as they paste it.</p>';
          copyBtn($('[data-c2]', box), $('textarea', box));
        }).catch(function () { notify('That invite code did not work', 'It may have expired. Ask for a new one.', 'chess'); });
        pc.onconnectionstatechange = function () { if (pc.connectionState === 'connected') box.hidden = true; };
      });
    }
    function copyBtn(b, ta) { b.addEventListener('click', function () { ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { document.execCommand('copy'); b.textContent = 'Copied'; }); }); }

    /* ---------- start ---------- */
    var hash = (ctx.hash || location.hash || '').match(/[#&]g=([\w-]+)/);
    if (!(hash && openLink(hash[1]))) {
      var saved = store('ksan.chess');
      G = saved && saved.moves ? fresh(saved) : fresh({ names: ['You', 'Casual bot'], level: 1 });
      if (G.mode === 'live') G = fresh({ names: ['You', 'Casual bot'], level: 1 });
      flipped = G.you === 1; rebuild(); render();
      if (G.mode === 'bot' && st.turn !== G.you && !over) botMove();
    }
    window.addEventListener('hashchange', function () { var h = location.hash.match(/[#&]g=([\w-]+)/); if (h && host.isConnected) openLink(h[1]); });
    return { api: { state: function () { return { fen: E.toFEN(st), moves: G.moves.slice(), mode: G.mode, over: over, you: G.you }; }, move: function (u) { var m = find(u); if (m && canMove()) { play(m); return true; } return false; }, link: function () { return linkFor(); }, peer: function () { return peer; } } };
  };
})();
