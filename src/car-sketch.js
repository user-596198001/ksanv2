/* KSAN car art — side profiles drawn from each car's real proportions.
   Every model is described in millimetres (length, wheelbase, wheel
   size, roofline, glasshouse, lamps), so the drawings keep the true
   shape: the Civic's single-arc roof and tiny front quarter window, the
   BMW kink, the W205's long dash-to-axle, the 911's fastback.
   window.KSANCarSketch(car, { mini, blueprint }) → SVG string.        */
(function () {
  'use strict';
  var GY = 200, S = 0.112;          /* ground line (px) and scale (px per mm) */
  /* x is measured from the FRONT bumper, z is height above the ground (mm).
     A third value of 1 marks a sharp corner in an otherwise smooth curve. */
  var CARS = {
    camry: { L: 4760, w: [[950, 312], [3620, 312]], ra: 372, zr: 300, wheel: 'cap', era: 1,
      top: [[30, 300], [0, 420], [2, 570], [30, 660, 1], [120, 712], [700, 770], [1330, 860, 1], [2100, 1382], [2250, 1415], [2900, 1405], [3020, 1380], [3560, 1005, 1], [3700, 995], [4560, 978], [4735, 960, 1], [4760, 860], [4760, 560], [4735, 420], [4700, 300]],
      glass: [[1420, 892, 1], [2090, 1336], [2220, 1362], [2880, 1355], [2990, 1330], [3330, 952, 1], [3320, 930, 1], [1440, 905, 1]],
      pillars: [2445, 3200], doors: [[1440, 0], [2445, 0], [3215, 1]], handles: [2290, 3120], belt: [905, 930],
      head: [[8, 650], [330, 690], [340, 742], [40, 735]], tail: [[4760, 870], [4520, 912], [4520, 820], [4760, 790]], rub: 520 },
    civic: { L: 4490, w: [[880, 314], [3580, 314]], ra: 368, zr: 305, wheel: '5',
      top: [[40, 310], [0, 440], [4, 590], [45, 660], [180, 712], [700, 785], [1010, 868, 1], [1700, 1305], [2100, 1420], [2450, 1435], [2850, 1405], [3200, 1300], [3600, 1100], [3760, 1050, 1], [4300, 1042], [4455, 1030, 1], [4490, 950], [4490, 800], [4470, 450], [4430, 305]],
      glass: [[1070, 905, 1], [1320, 1078, 1], [1340, 908, 1], 'Z', [1372, 912, 1], [1700, 1250], [2100, 1372], [2450, 1388], [2830, 1362], [3150, 1270], [3460, 1035, 1], [3440, 1005, 1], [1390, 925, 1]],
      pillars: [2530], doors: [[1355, 0], [2530, 0], [3225, 1]], handles: [2350, 3150], belt: [925, 1005],
      head: [[25, 660], [520, 760], [620, 800], [180, 745]], tail: [[4488, 965], [4180, 1015], [4160, 905], [4485, 880]], rub: 0 },
    '328i': { L: 4520, w: [[780, 316], [3540, 316]], ra: 366, zr: 310, wheel: 'star',
      top: [[45, 320], [0, 460], [0, 575], [25, 680], [140, 722], [800, 800], [1500, 898], [1590, 912, 1], [2280, 1388], [2480, 1420], [2950, 1406], [3090, 1368], [3700, 1052, 1], [3800, 1046], [4430, 1040], [4500, 1005, 1], [4520, 820], [4505, 560], [4470, 320]],
      glass: [[1620, 935, 1], [2260, 1348], [2470, 1372], [2950, 1362], [3060, 1330], [3345, 1012, 1], [3292, 975, 1], [3200, 965, 1], [1640, 945, 1]],
      pillars: [2570], doors: [[1650, 0], [2570, 0], [3245, 1]], handles: [2400, 3170], belt: [945, 968], kink: 1,
      head: [[18, 690], [380, 758], [430, 800], [120, 792]], tail: [[4518, 990], [4250, 1032], [4232, 930], [4516, 902]], rub: 0 },
    c300: { L: 4690, w: [[810, 330], [3650, 330]], ra: 382, zr: 300, wheel: 'twin',
      top: [[45, 310], [0, 460], [0, 585], [32, 685], [170, 735], [850, 822], [1620, 925], [1710, 936, 1], [2410, 1410], [2620, 1440], [3070, 1424], [3250, 1360], [3860, 1082, 1], [4000, 1072], [4560, 1058], [4630, 1068, 1], [4690, 985], [4690, 820], [4670, 560], [4630, 310]],
      glass: [[1740, 955, 1], [2390, 1370], [2610, 1396], [3060, 1382], [3220, 1322], [3640, 1038, 1], [3610, 1002, 1], [1760, 965, 1]],
      pillars: [2690, 3340], doors: [[1765, 0], [2690, 0], [3270, 1]], handles: [2520, 3220], belt: [965, 1002],
      head: [[18, 690], [420, 778], [480, 820], [150, 795]], tail: [[4688, 990], [4350, 1040], [4330, 948], [4686, 922]], rub: 0 },
    '320i': { L: 4625, w: [[800, 330], [3610, 330]], ra: 380, zr: 295, wheel: 'twin',
      top: [[45, 305], [0, 450], [0, 570], [28, 680], [150, 718], [820, 805], [1560, 914], [1660, 926, 1], [2350, 1400], [2560, 1430], [3000, 1416], [3180, 1366], [3790, 1062, 1], [3900, 1056], [4520, 1046], [4598, 1006, 1], [4625, 820], [4610, 560], [4570, 305]],
      glass: [[1690, 948, 1], [2330, 1360], [2550, 1386], [3000, 1376], [3150, 1336], [3462, 1040, 1], [3412, 1000, 1], [3320, 990, 1], [1710, 958, 1]],
      pillars: [2645], doors: [[1715, 0], [2645, 0], [3265, 1]], handles: [2470, 3200], belt: [958, 990], kink: 1,
      head: [[14, 680], [420, 760], [465, 796], [120, 786]], tail: [[4624, 1000], [4300, 1040], [4282, 950], [4622, 930]], rub: 0 },
    a3: { L: 4458, w: [[870, 317], [3507, 317]], ra: 362, zr: 295, wheel: '5',
      top: [[43, 302], [0, 446], [0, 564], [27, 673], [145, 711], [790, 797], [1504, 905], [1600, 917, 1], [2265, 1386], [2468, 1416], [2892, 1402], [3065, 1353], [3653, 1052, 1], [3759, 1046], [4357, 1036], [4432, 996, 1], [4458, 812], [4444, 555], [4405, 302]],
      glass: [[1629, 939, 1], [2246, 1347], [2458, 1372], [2892, 1363], [3036, 1323], [3337, 1030, 1], [3289, 990, 1], [3200, 980, 1], [1648, 949, 1]],
      pillars: [2549], doors: [[1653, 0], [2549, 0], [3147, 1]], handles: [2381, 3084], belt: [949, 980],
      head: [[13, 673], [405, 753], [448, 788], [116, 778]], tail: [[4457, 990], [4145, 1030], [4127, 941], [4455, 921]], rub: 0 },
    m2: { L: 4580, w: [[830, 340], [3580, 346]], ra: 392, zr: 285, wheel: 'y', flare: 1, sport: 1,
      top: [[60, 290], [5, 420], [0, 640], [20, 760], [150, 800], [800, 860], [1580, 925], [1680, 935, 1], [2230, 1355], [2460, 1403], [2810, 1396], [3060, 1318], [3500, 1112], [3760, 1072], [4360, 1062], [4440, 1094, 1], [4492, 1084, 1], [4580, 1000], [4580, 800], [4568, 500], [4530, 290]],
      glass: [[1680, 948, 1], [2240, 1330], [2455, 1372], [2790, 1366], [3010, 1298], [3368, 1082, 1], [3300, 1040, 1], [3200, 1030, 1], [1700, 960, 1]],
      pillars: [2960], doors: [[1700, 0], [2985, 1]], handles: [2770], belt: [960, 1030], kink: 1,
      head: [[10, 700], [380, 792], [432, 832], [112, 816]], tail: [[4578, 1018], [4280, 1060], [4268, 980], [4576, 960]], rub: 0, gill: 1 },
    p911: { L: 4519, w: [[960, 342], [3410, 360]], ra: 386, zr: 300, wheel: '911', flare: 1, sport: 1, engine: 1,
      top: [[90, 300], [10, 400], [0, 500], [50, 600], [200, 690], [400, 760], [700, 790], [1100, 850], [1280, 880, 1], [1880, 1268], [2060, 1300], [2350, 1290], [2700, 1235], [3100, 1150], [3500, 1065], [3900, 1000], [4250, 968], [4420, 960, 1], [4500, 905], [4519, 800], [4519, 560], [4500, 420], [4460, 300]],
      glass: [[1335, 905, 1], [1870, 1236], [2055, 1264], [2350, 1255], [2660, 1188], [2960, 1060], [3138, 958, 1], [2900, 920], [2600, 908], [1360, 912, 1]],
      pillars: [2575], doors: [[1360, 0], [2600, 1]], handles: [2380], belt: [912, 940],
      head: [[120, 735], [300, 790], [470, 800], [330, 752]], tail: [[4519, 880], [4250, 905], [4250, 860], [4519, 840]], rub: 0, haunch: 1 },
  };
  /* aliases: the same art for older ids and look-alikes */
  CARS.m2wb = CARS.m2; CARS['911'] = CARS.p911; CARS['911wb'] = CARS.p911;
  var GENERIC = { sedan: 'c300', coupe: 'm2', hatch: 'civic', suv: 'c300' };

  var seq = 0;
  function n(v) { return Math.round(v * 10) / 10; }
  function mk(c) {   /* mm → px helpers, front of the car on the right */
    var off = 300 + c.L * S / 2;
    return { X: function (x) { return n(off - x * S); }, Y: function (z) { return n(GY - z * S); } };
  }
  /* Catmull-Rom spline through points, honouring sharp corners */
  function spline(pts, T, closed) {
    var P = pts.map(function (p) { return [T.X(p[0]), T.Y(p[1]), p[2]]; }), d = 'M' + P[0][0] + ' ' + P[0][1], len = P.length;
    for (var i = 0; i < len - (closed ? 0 : 1); i++) {
      var p1 = P[i], p2 = P[(i + 1) % len], p0 = (p1[2] || (!closed && i === 0)) ? p1 : P[(i - 1 + len) % len], p3 = (p2[2] || (!closed && i + 2 >= len)) ? p2 : P[(i + 2) % len], t = 1 / 6;
      d += ' C' + n(p1[0] + (p2[0] - p0[0]) * t) + ' ' + n(p1[1] + (p2[1] - p0[1]) * t) + ' ' + n(p2[0] - (p3[0] - p1[0]) * t) + ' ' + n(p2[1] - (p3[1] - p1[1]) * t) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d;
  }
  function multi(list, T) {   /* several closed shapes separated by 'Z' */
    var out = [], cur = [];
    list.forEach(function (p) { if (p === 'Z') { out.push(cur); cur = []; } else cur.push(p); });
    if (cur.length) out.push(cur);
    return out.map(function (s) { return spline(s, T, true) + ' Z'; }).join(' ');
  }
  function body(c, T) {
    var d = spline(c.top, T), last = c.top[c.top.length - 1], first = c.top[0], zr = c.zr;
    /* underside, rear to front, with the wheel arches cut out */
    var w = c.w.slice().sort(function (a, b) { return b[0] - a[0]; });
    d += ' L' + T.X(last[0] - 60) + ' ' + T.Y(zr);
    w.forEach(function (wh) { var ra = c.ra + (wh === c.w[1] && c.flare ? 8 : 0), dx = Math.sqrt(Math.max(0, ra * ra - (zr - wh[1]) * (zr - wh[1]))); d += ' L' + T.X(wh[0] + dx) + ' ' + T.Y(zr) + ' A' + n(ra * S) + ' ' + n(ra * S) + ' 0 1 1 ' + T.X(wh[0] - dx) + ' ' + T.Y(zr); });
    d += ' L' + T.X(first[0] + 60) + ' ' + T.Y(zr) + ' Z';
    return d;
  }
  function arches(c, T) {
    return c.w.map(function (wh, i) { var ra = c.ra + (i === 1 && c.flare ? 8 : 0) - 6, dx = Math.sqrt(Math.max(0, ra * ra - (c.zr - wh[1]) * (c.zr - wh[1]))); return 'M' + T.X(wh[0] + dx) + ' ' + T.Y(c.zr) + ' A' + n(ra * S) + ' ' + n(ra * S) + ' 0 1 1 ' + T.X(wh[0] - dx) + ' ' + T.Y(c.zr) + ' Z'; }).join(' ');
  }
  function wheel(c, T, wh, i) {
    var x = T.X(wh[0]), y = T.Y(wh[1]), r = n(wh[1] * S), rim = n(r * (c.era ? .6 : c.sport ? .76 : .7)), st = c.wheel, o = '<g class="wheel">', d = '', k, a;
    o += '<circle class="tire" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
    o += '<circle class="rim" cx="' + x + '" cy="' + y + '" r="' + rim + '"/>';
    if (c.sport) o += '<path class="caliper" d="M' + n(x + rim * .42) + ' ' + n(y - rim * .62) + ' A' + n(rim * .76) + ' ' + n(rim * .76) + ' 0 0 1 ' + n(x + rim * .76) + ' ' + n(y + rim * .02) + '"/>';
    var spoke = function (a, r0, r1, wd) { return 'M' + n(x + r0 * Math.cos(a)) + ' ' + n(y + r0 * Math.sin(a)) + ' L' + n(x + r1 * Math.cos(a + wd)) + ' ' + n(y + r1 * Math.sin(a + wd)) + ' '; };
    if (st === 'cap') { o += '<circle class="cap" cx="' + x + '" cy="' + y + '" r="' + n(rim * .92) + '"/>'; for (k = 0; k < 10; k++) d += spoke(k * Math.PI / 5, rim * .45, rim * .86, 0); }
    else if (st === 'star') { for (k = 0; k < 10; k++) { a = k * Math.PI / 5; d += spoke(a, rim * .2, rim * .95, k % 2 ? .12 : -.12); } }
    else if (st === 'twin') { for (k = 0; k < 5; k++) { a = k * 2 * Math.PI / 5; d += spoke(a - .1, rim * .2, rim * .96, -.05) + spoke(a + .1, rim * .2, rim * .96, .05); } }
    else if (st === 'y') { for (k = 0; k < 5; k++) { a = k * 2 * Math.PI / 5; var mx = x + rim * .52 * Math.cos(a), my = y + rim * .52 * Math.sin(a); d += spoke(a, rim * .18, rim * .52, 0) + 'M' + n(mx) + ' ' + n(my) + ' L' + n(x + rim * .96 * Math.cos(a - .32)) + ' ' + n(y + rim * .96 * Math.sin(a - .32)) + ' M' + n(mx) + ' ' + n(my) + ' L' + n(x + rim * .96 * Math.cos(a + .32)) + ' ' + n(y + rim * .96 * Math.sin(a + .32)) + ' '; } }
    else if (st === '911') { for (k = 0; k < 5; k++) { a = k * 2 * Math.PI / 5 + .2; d += spoke(a - .07, rim * .22, rim * .96, -.09) + spoke(a + .07, rim * .22, rim * .96, .09); } }
    else { for (k = 0; k < 5; k++) { a = k * 2 * Math.PI / 5 + i * .4; d += spoke(a, rim * .2, rim * .95, 0); } }
    if (d) o += '<path class="spokes" d="' + d + '"/>';
    o += '<circle class="hub" cx="' + x + '" cy="' + y + '" r="' + n(rim * .17) + '"/>';
    return o + '</g>';
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  window.KSANCarSketch = function (car, opt) {
    opt = opt || {}; car = car || {};
    var c = CARS[car.id] || CARS[GENERIC[car.body] || 'c300'], T = mk(c), id = 'ks' + (++seq), mini = !!opt.mini, bp = !!opt.blueprint;
    var belt = function (x) { var g = c.glass.filter(function (p) { return p !== 'Z'; }), x0 = g[0][0], x1 = Math.max.apply(null, g.map(function (p) { return p[0]; })); return lerp(c.belt[0], c.belt[1], Math.max(0, Math.min(1, (x - x0) / (x1 - x0)))); };
    var s = '<svg viewBox="0 0 600 220" class="sketch' + (bp ? ' blueprint' : '') + '" data-car="' + (car.id || '') + '" aria-hidden="true" focusable="false">';
    s += '<defs><linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".38" stop-color="#fff" stop-opacity=".04"/><stop offset=".5" stop-color="#000" stop-opacity=".02"/><stop offset=".78" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#b9c9dd" stop-opacity=".7"/><stop offset=".45" stop-color="#26303d"/><stop offset="1" stop-color="#0b0f15"/></linearGradient>' +
      '<radialGradient id="' + id + 'r" cx=".5" cy=".5" r=".5"><stop offset=".72" stop-color="#2a2c31"/><stop offset="1" stop-color="#0c0d0f"/></radialGradient></defs>';
    if (!mini) s += '<ellipse class="shadow" cx="300" cy="' + (GY + 2) + '" rx="' + n(c.L * S / 2 + 6) + '" ry="7"/>';
    if (bp && !mini) {
      var fx = T.X(c.w[0][0]), rx = T.X(c.w[1][0]), x0 = T.X(c.L), x1 = T.X(0);
      s += '<g class="dims"><path d="M' + rx + ' ' + (GY + 12) + ' H' + fx + ' M' + rx + ' ' + (GY + 7) + ' v10 M' + fx + ' ' + (GY + 7) + ' v10 M' + x0 + ' 16 H' + x1 + ' M' + x0 + ' 11 v10 M' + x1 + ' 11 v10"/><text x="' + n((rx + fx) / 2) + '" y="' + (GY + 20) + '">wheelbase</text><text x="300" y="10">overall length</text></g>';
    }
    var B = body(c, T);
    s += '<path class="well" d="' + arches(c, T) + '"/>';
    s += '<path class="body" d="' + B + '"/>';
    if (!bp) s += '<path class="shade" d="' + B + '" fill="url(#' + id + 's)"/>';
    /* glasshouse */
    s += '<path class="glass" d="' + multi(c.glass, T) + '"' + (bp ? '' : ' style="fill:url(#' + id + 'g)"') + '/>';
    var gl = '';
    (c.pillars || []).forEach(function (px) { gl += '<path class="pillar" d="M' + T.X(px + 40) + ' ' + T.Y(belt(px) + 4) + ' L' + T.X(px - 40) + ' ' + T.Y(belt(px) + 4) + ' L' + T.X(px - 20 - (c.engine ? 140 : 60)) + ' ' + T.Y(1500) + ' L' + T.X(px + 60 - (c.engine ? 140 : 60)) + ' ' + T.Y(1500) + 'Z"/>'; });
    if (gl) s += '<clipPath id="' + id + 'c"><path d="' + multi(c.glass, T) + '"/></clipPath><g clip-path="url(#' + id + 'c)">' + gl + '</g>';
    if (!bp) s += '<path class="sheen" d="M' + T.X(c.glass[0][0] + 250) + ' ' + T.Y(belt(c.glass[0][0]) + 60) + ' L' + T.X(c.glass[0][0] + 520) + ' ' + T.Y(belt(c.glass[0][0]) + 330) + '"/>';
    /* panel lines */
    var dl = '', bz = function (x) { return T.Y(belt(x) - 30); };
    (c.doors || []).forEach(function (dr) { var x = dr[0], top = bz(x), bot = T.Y(c.zr + 40); dl += dr[1] ? 'M' + T.X(x) + ' ' + top + ' Q' + T.X(x - 40) + ' ' + n((top + bot) / 2) + ' ' + T.X(c.w[1][0] - c.ra - 40) + ' ' + T.Y(c.zr + 160) + ' ' : 'M' + T.X(x) + ' ' + top + ' Q' + T.X(x + 30) + ' ' + n((top + bot) / 2) + ' ' + T.X(x - 10) + ' ' + bot + ' '; });
    var fz = c.w[0][0] + c.ra + 40, rz = c.w[1][0] - c.ra - 40;
    dl += 'M' + T.X(rz) + ' ' + T.Y(c.zr + 70) + ' L' + T.X(fz) + ' ' + T.Y(c.zr + 70) + ' ';   /* sill */
    dl += 'M' + T.X(c.L - 140) + ' ' + T.Y(belt(c.L) - 110) + ' Q' + T.X(c.L / 2) + ' ' + T.Y(belt(c.L / 2) - (c.era ? 150 : 120)) + ' ' + T.X(160) + ' ' + T.Y(c.top[5][1] - 70) + ' ';   /* shoulder line */
    if (c.rub) dl += 'M' + T.X(c.L - 40) + ' ' + T.Y(c.rub) + ' L' + T.X(40) + ' ' + T.Y(c.rub) + ' ';
    s += '<path class="lines" d="' + dl + '"/>';
    if (c.haunch) s += '<path class="lines soft" d="M' + T.X(2700) + ' ' + T.Y(960) + ' Q' + T.X(3300) + ' ' + T.Y(1070) + ' ' + T.X(4050) + ' ' + T.Y(860) + '"/>';
    if (c.flare) s += '<path class="lines soft" d="' + c.w.map(function (wh, i) { var ra = c.ra + 60 + (i ? 10 : 0); return 'M' + T.X(wh[0] + ra) + ' ' + T.Y(c.zr + 30) + ' A' + n(ra * S) + ' ' + n(ra * S) + ' 0 0 1 ' + T.X(wh[0] - ra) + ' ' + T.Y(c.zr + 30); }).join(' ') + '"/>';
    if (c.gill) s += '<path class="trim" d="M' + T.X(c.w[0][0] - c.ra - 120) + ' ' + T.Y(760) + ' l' + n(-200 * S) + ' 0 l0 ' + n(60 * S) + ' l' + n(200 * S) + ' 0z"/>';
    (c.handles || []).forEach(function (hx) { s += '<rect class="trim" x="' + T.X(hx + 60) + '" y="' + T.Y(belt(hx) - 90) + '" width="' + n(150 * S) + '" height="' + n(30 * S) + '" rx="1.6"/>'; });
    /* mirror at the base of the A-pillar */
    var mx = c.glass[0][0], mz = belt(mx);
    s += '<path class="mirror" d="M' + T.X(mx + 10) + ' ' + T.Y(mz) + ' l' + n(-60 * S) + ' ' + n(-90 * S) + ' l' + n(150 * S) + ' ' + n(-10 * S) + ' q' + n(30 * S) + ' ' + n(50 * S) + ' ' + n(-10 * S) + ' ' + n(100 * S) + 'z"/>';
    /* lamps */
    s += '<clipPath id="' + id + 'b"><path d="' + B + '"/></clipPath><g clip-path="url(#' + id + 'b)">';
    s += '<path class="lamp-f" d="' + spline(c.head, T, true) + ' Z"/>';
    s += '<path class="lamp-r" d="' + spline(c.tail, T, true) + ' Z"/></g>';
    /* bumper lower trim + exhaust */
    s += '<path class="trim" d="M' + T.X(c.L - 10) + ' ' + T.Y(c.zr + 30) + ' L' + T.X(c.L - 300) + ' ' + T.Y(c.zr + 20) + ' M' + T.X(10) + ' ' + T.Y(c.zr + 40) + ' L' + T.X(320) + ' ' + T.Y(c.zr + 20) + '" fill="none"/>';
    s += '<rect class="exhaust" x="' + n(T.X(c.L) - 4) + '" y="' + T.Y(c.zr + 110) + '" width="' + n(170 * S) + '" height="' + n((c.sport ? 95 : 65) * S) + '" rx="2.5"/>';
    if (!bp) s += '<path class="gleam" d="M' + T.X(c.L - 250) + ' ' + T.Y(belt(c.L) - 55) + ' Q' + T.X(c.L / 2) + ' ' + T.Y(belt(c.L / 2) - 75) + ' ' + T.X(400) + ' ' + T.Y(c.top[5][1] - 25) + '"/>';
    c.w.forEach(function (wh, i) { s += wheel(c, T, wh, i); });
    return s + '</svg>';
  };
  window.KSANCarSketch.models = Object.keys(CARS);
})();
