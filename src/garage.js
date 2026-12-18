/* =====================================================================
   KSAN Garage v4 — vehicle list on the left, one car in detail on the
   right: a photo carousel (your own photos + the to-scale drawing),
   status, specs, what it needs, the build plan, savings and paint.
   Data: garage-data.js (window.GARAGE). Kept in this browser:
     ksan.garage.saved  { id: amount logged }      (savings)
     ksan.garage.paint  { id: "#hex" }              (paint shop)
     ksan.garage.needs  { id: [done indexes] }      (checklist ticks)
     IndexedDB "ksan-garage" → photos you add on this page
   Photos added here stay on this device; photos listed in the data
   (photos: [...]) are visible to every visitor.
   ===================================================================== */
(function () {
  'use strict';
  var root = document.querySelector('[data-gv]'), DATA = window.GARAGE;
  if (!root || !DATA || !DATA.length) return;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function money(n) { return '$' + Math.round(+n || 0).toLocaleString('en-CA'); }

  var logged = store('ksan.garage.saved') || {}, paints = store('ksan.garage.paint') || {}, ticks = store('ksan.garage.needs') || {};
  function saved(c) { return (+c.saved || 0) + (+logged[c.id] || 0); }
  function progress(c) { return c.price ? Math.min(100, saved(c) / c.price * 100) : 0; }
  function paintOf(c) { return paints[c.id] || c.color || '#c8c3b8'; }
  function needDone(c, i) { var t = ticks[c.id]; return t ? t.indexOf(i) > -1 : !!(c.needs[i] && c.needs[i].done); }
  function kind(c) { return c.category === 'owned' ? (c.status === 'down' ? 'down' : 'ok') : c.category; }
  var KIND = { ok: ['Operational', 'ok'], down: ['In the shop', 'down'], target: ['Next up', 'target'], dream: ['Dream', 'dream'] };
  function sketch(c, mini) { return window.KSANCarSketch ? window.KSANCarSketch(Object.assign({}, c, { color: paintOf(c) }), { mini: mini, blueprint: c.category === 'target' }) : ''; }

  /* ---------- photos: IndexedDB, resized on the GPU-friendly path before saving ---------- */
  var DB = null;
  function db() {
    if (DB) return DB;
    DB = new Promise(function (res) {
      if (!window.indexedDB) return res(null);
      var r = indexedDB.open('ksan-garage', 1);
      r.onupgradeneeded = function () { var s = r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); s.createIndex('car', 'car'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); };
    });
    return DB;
  }
  function tx(mode) { return db().then(function (d) { return d ? d.transaction('photos', mode).objectStore('photos') : null; }); }
  function listPhotos(car) { return tx('readonly').then(function (s) { return s ? new Promise(function (res) { var q = s.index('car').getAll(car); q.onsuccess = function () { res(q.result || []); }; q.onerror = function () { res([]); }; }) : []; }); }
  function addPhoto(car, blob) { return tx('readwrite').then(function (s) { return s && new Promise(function (res) { var q = s.add({ car: car, blob: blob, t: Date.now() }); q.onsuccess = res; q.onerror = res; }); }); }
  function delPhoto(id) { return tx('readwrite').then(function (s) { return s && new Promise(function (res) { var q = s.delete(id); q.onsuccess = res; q.onerror = res; }); }); }
  function shrink(file) {   /* longest side 1600 px, JPEG 0.86: a phone photo goes from ~4 MB to ~300 KB */
    var dec = window.createImageBitmap ? createImageBitmap(file) : new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = URL.createObjectURL(file); });
    return dec.then(function (bm) {
      var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), w = Math.round(bm.width * k), h = Math.round(bm.height * k);
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bm, 0, 0, w, h); if (bm.close) bm.close();
      return new Promise(function (res) { cv.toBlob(function (b) { res(b || file); }, 'image/jpeg', .86); });
    }).catch(function () { return file; });
  }

  /* ---------- state ---------- */
  var filter = store('ksan.garage.filter') || 'all', cur = null, slides = [], slideAt = 0, timer = 0, urls = [], tab = 'overview';
  var byId = {}; DATA.forEach(function (c) { byId[c.id] = c; });
  function visible() { return DATA.filter(function (c) { return filter === 'all' || c.category === filter; }); }

  /* ---------- header summary + filter ---------- */
  function summary() {
    var n = function (f) { return DATA.filter(f).length; };
    $('[data-gv-sum]').innerHTML = [['ok', n(function (c) { return kind(c) === 'ok'; }), 'running'], ['down', n(function (c) { return kind(c) === 'down'; }), 'in the shop'], ['target', n(function (c) { return c.category === 'target'; }), 'next up'], ['dream', n(function (c) { return c.category === 'dream'; }), 'dream']]
      .map(function (s) { return '<span class="k-' + s[0] + '"><b>' + s[1] + '</b>' + s[2] + '</span>'; }).join('');
    $$('[data-f]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.f === filter); });
  }
  $$('[data-f]').forEach(function (b) { b.addEventListener('click', function () { filter = b.dataset.f; store('ksan.garage.filter', filter); summary(); list(); var v = visible(); if (v.length && (!cur || v.indexOf(cur) < 0)) show(v[0]); }); });

  /* ---------- list ---------- */
  var thumbs = {};
  function list() {
    var v = visible(), groups = [['owned', 'Owned'], ['target', 'Next up'], ['dream', 'Dream collection']];
    $('[data-gv-list]').innerHTML = groups.map(function (g) {
      var items = v.filter(function (c) { return c.category === g[0]; }); if (!items.length) return '';
      return '<h2>' + g[1] + '<small>' + items.length + '</small></h2>' + items.map(function (c) {
        var k = KIND[kind(c)];
        return '<button type="button" class="gv-item' + (cur === c ? ' on' : '') + '" data-car="' + c.id + '"><span class="gv-thumb" data-thumb="' + c.id + '">' + (thumbs[c.id] ? '<img alt="" src="' + thumbs[c.id] + '">' : sketch(c, true)) + '</span>' +
          '<span class="gv-it"><b>' + esc(c.make + ' ' + c.model) + '</b><small>' + esc(c.year + ' · ' + (c.trim || '').split(' · ')[0]) + '</small></span><span class="gv-pill p-' + k[1] + '">' + k[0] + '</span>' +
          (c.category !== 'owned' && c.price ? '<i class="gv-mini" style="--p:' + progress(c).toFixed(1) + '%"></i>' : '') + '</button>';
      }).join('');
    }).join('') || '<p class="gv-empty">Nothing in this group.</p>';
    $$('[data-car]').forEach(function (b) { b.addEventListener('click', function () { show(byId[b.dataset.car]); }); });
  }
  function loadThumbs() { DATA.forEach(function (c) { var pub = c.photos && c.photos[0]; if (pub) { thumbs[c.id] = pub; return; } listPhotos(c.id).then(function (p) { if (p.length) { thumbs[c.id] = URL.createObjectURL(p[p.length - 1].blob); var t = $('[data-thumb="' + c.id + '"]'); if (t) t.innerHTML = '<img alt="" src="' + thumbs[c.id] + '">'; } }); }); }

  /* ---------- detail ---------- */
  function show(c, keepTab) {
    if (!c) return; if (cur !== c && !keepTab) tab = 'overview'; cur = c;
    $$('.gv-item').forEach(function (b) { b.classList.toggle('on', b.dataset.car === c.id); });
    var k = KIND[kind(c)], specs = c.specs || {}, keys = Object.keys(specs);
    var tabs = [['overview', 'Overview'], c.build ? ['build', 'Build plan'] : null, c.category !== 'owned' ? ['savings', 'Savings'] : null, ['photos', 'Photos'], ['paint', 'Paint']].filter(Boolean);
    if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'overview';
    var d = $('[data-gv-detail]');
    d.innerHTML = '<div class="gv-media" data-media><div class="gv-slides" data-slides></div>' +
      '<button type="button" class="gv-nav prev" data-sl="-1" aria-label="Previous picture">‹</button><button type="button" class="gv-nav next" data-sl="1" aria-label="Next picture">›</button>' +
      '<div class="gv-dots" data-dots></div><label class="gv-add" title="Add photos of this car"><input type="file" accept="image/*" multiple data-upload hidden>＋ Photos</label></div>' +
      '<header class="gv-title"><div><span class="gv-pill p-' + k[1] + '">' + k[0] + (kind(c) === 'down' && c.location && c.location !== 'Not set' ? ' · ' + esc(c.location) : '') + '</span>' +
      '<h2>' + esc(c.year) + ' ' + esc(c.make) + ' <b>' + esc(c.model) + '</b></h2><p>' + esc(c.trim || '') + (c.interior ? ' · ' + esc(c.interior) : '') + '</p></div>' +
      (c.category !== 'owned' ? '<div class="gv-ring" style="--p:' + progress(c).toFixed(1) + '"><b>' + (c.price ? Math.round(progress(c)) + '%' : '—') + '</b><small>' + (c.price ? 'saved' : 'no budget') + '</small></div>' : '') + '</header>' +
      '<div class="gv-chips">' + keys.slice(0, 4).map(function (s) { return '<div><small>' + esc(s) + '</small><b>' + esc(specs[s]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="gv-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" data-t="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('') + '</div><div class="gv-pane" data-pane></div>';
    $$('[data-t]', d).forEach(function (b) { b.addEventListener('click', function () { tab = b.dataset.t; $$('[data-t]', d).forEach(function (x) { x.setAttribute('aria-selected', x === b); }); pane(); }); });
    $$('[data-sl]', d).forEach(function (b) { b.addEventListener('click', function () { go(slideAt + +b.dataset.sl, true); }); });
    $('[data-upload]', d).addEventListener('change', function (e) { upload(c, e.target.files); e.target.value = ''; });
    var m = $('[data-media]', d); m.addEventListener('pointerenter', function () { clearInterval(timer); }); m.addEventListener('pointerleave', auto);
    swipe(m); media(c); pane();
  }

  /* carousel: every photo, then the to-scale drawing. Cross-fades use opacity + transform only (GPU composited). */
  function media(c) {
    urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = [];
    var pub = (c.photos || []).map(function (src) { return { src: src, pub: true }; });
    return listPhotos(c.id).then(function (mine) {
      slides = pub.concat(mine.map(function (p) { var u = URL.createObjectURL(p.blob); urls.push(u); return { src: u, id: p.id }; })).concat([{ drawing: true }]);
      var host = $('[data-slides]'); if (!host || cur !== c) return;
      host.innerHTML = slides.map(function (s, i) {
        return '<figure class="gv-slide' + (s.drawing ? ' draw' : '') + '" data-i="' + i + '">' + (s.drawing ? '<div class="gv-floor"></div><div class="gv-car" style="--paint:' + esc(paintOf(c)) + '">' + sketch(c) + '</div><figcaption>Drawn to scale from the ' + esc(c.model) + '\'s real dimensions' + (slides.length === 1 ? '. Add photos with ＋ Photos.' : '') + '</figcaption>'
          : '<img alt="' + esc(c.make + ' ' + c.model) + ' photo ' + (i + 1) + '" src="' + esc(s.src) + '" decoding="async"' + (i ? ' loading="lazy"' : '') + '>' + (s.pub ? '' : '<button type="button" class="gv-del" data-del="' + s.id + '" aria-label="Delete this photo">Delete</button>')) + '</figure>';
      }).join('');
      $('[data-dots]').innerHTML = slides.length > 1 ? slides.map(function (s, i) { return '<button type="button" data-dot="' + i + '" aria-label="Picture ' + (i + 1) + '"></button>'; }).join('') : '';
      $$('[data-dot]').forEach(function (b) { b.addEventListener('click', function () { go(+b.dataset.dot, true); }); });
      $$('[data-del]').forEach(function (b) { b.addEventListener('click', function () { if (!confirm('Delete this photo from this browser?')) return; delPhoto(+b.dataset.del).then(function () { delete thumbs[c.id]; loadThumbs(); media(c).then(function () { go(Math.max(0, slideAt - 1)); }); }); }); });
      $('[data-media]').classList.toggle('one', slides.length < 2);
      go(Math.min(slideAt, slides.length - 1)); auto();
    });
  }
  function go(i, user) {
    if (!slides.length) return; slideAt = (i + slides.length) % slides.length;
    $$('.gv-slide').forEach(function (f, j) { f.classList.toggle('on', j === slideAt); f.classList.toggle('past', j < slideAt); });
    $$('[data-dot]').forEach(function (b, j) { b.setAttribute('aria-current', j === slideAt); });
    if (user) auto();
  }
  function auto() { clearInterval(timer); if (still || slides.length < 2) return; timer = setInterval(function () { if (!document.hidden) go(slideAt + 1); }, 5200); }
  function swipe(el) { var x0 = null; el.addEventListener('pointerdown', function (e) { x0 = e.clientX; }, { passive: true }); el.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(slideAt + (dx < 0 ? 1 : -1), true); }, { passive: true }); }
  function upload(c, files) {
    files = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); }).slice(0, 12); if (!files.length) return;
    var add = $('.gv-add'); add.classList.add('busy'); add.lastChild.textContent = 'Saving…';
    files.reduce(function (p, f) { return p.then(function () { return shrink(f).then(function (b) { return addPhoto(c.id, b); }); }); }, Promise.resolve())
      .then(function () { add.classList.remove('busy'); add.lastChild.textContent = '＋ Photos'; delete thumbs[c.id]; loadThumbs(); return media(c); })
      .then(function () { go(slides.length - 1 - files.length >= 0 ? slides.length - 1 - files.length : 0, true); });
  }

  /* ---------- tab panes ---------- */
  function pane() {
    var c = cur, p = $('[data-pane]'), h = '';
    if (tab === 'overview') {
      var specs = c.specs || {};
      h = '<p class="gv-lead">' + esc(c.note || c.about || '').replace(/\n\n/g, '</p><p class="gv-lead">') + '</p>' +
        '<div class="gv-cols"><section><h3>Specifications</h3><dl class="gv-specs">' + Object.keys(specs).map(function (k) { return '<div><dt>' + esc(k) + '</dt><dd>' + esc(specs[k]) + '</dd></div>'; }).join('') + '</dl></section>';
      if (c.category === 'owned') {
        var n = (c.needs || []).length, dn = (c.needs || []).filter(function (_, i) { return needDone(c, i); }).length;
        h += '<section><h3>Needs <small>' + (n ? dn + ' / ' + n + ' done' : 'nothing') + '</small></h3>' + (n ? '<ul class="gv-needs">' + c.needs.map(function (x, i) { return '<li><label><input type="checkbox" data-need="' + i + '"' + (needDone(c, i) ? ' checked' : '') + '><span>' + esc(x.item) + '</span></label></li>'; }).join('') + '</ul>' : '<p class="gv-fine">Nothing listed. It\'s ready to drive.</p>') +
          ((c.mods || []).length ? '<h3>Work done</h3><ul class="gv-mods">' + c.mods.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '') + '</section>';
      } else {
        h += '<section><h3>Plan</h3><dl class="gv-specs"><div><dt>Priority</dt><dd>' + esc(c.priority || '—') + '</dd></div><div><dt>Timeline</dt><dd>' + esc(c.timeline || '—') + '</dd></div><div><dt>Budget</dt><dd>' + (c.price ? money(c.price) : 'not set') + '</dd></div><div><dt>Saved</dt><dd>' + money(saved(c)) + '</dd></div></dl>' +
          (c.category === 'target' ? '<p class="gv-fine">A target, not an owned car. It stays a blueprint drawing until it\'s bought.</p>' : '') + '</section>';
      }
      h += '</div>';
    } else if (tab === 'build') {
      h = (c.sitsAt ? '<p class="gv-lead">Finished car: <b>' + esc(c.sitsAt.label) + '</b> · ' + esc(c.sitsAt.output) + '</p>' : '') + '<ol class="gv-build">' + c.build.map(function (s) {
        var hp = parseFloat(String(s.output).replace(/[^\d.]/g, ' ').trim().split(' ')[0]) || 0, max = Math.max.apply(null, c.build.map(function (b) { return parseFloat(String(b.output).replace(/[^\d.]/g, ' ').trim().split(' ')[0]) || 0; }));
        return '<li' + (c.sitsAt && c.sitsAt.stage === s.stage ? ' class="sit"' : '') + '><div class="gv-st"><b>' + esc(s.stage) + '</b><span>' + esc(s.output) + '</span><i style="--p:' + (max ? hp / max * 100 : 0) + '%"></i></div><ul>' + s.parts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></li>';
      }).join('') + '</ol>' + (c.buildNote ? '<p class="gv-fine">' + esc(c.buildNote) + '</p>' : '');
    } else if (tab === 'savings') {
      var pr = progress(c);
      h = '<div class="gv-save"><div class="gv-big"><small>Saved</small><b>' + money(saved(c)) + '</b><span>' + (c.price ? 'of ' + money(c.price) + ' · ' + money(Math.max(0, c.price - saved(c))) + ' to go' : 'No budget set in garage-data.js') + '</span><i class="gv-bar" style="--p:' + pr.toFixed(1) + '%"></i></div>' +
        '<form class="gv-log" data-log><label>Log savings (CAD)<input name="amt" type="number" min="1" max="1000000" step="1" inputmode="numeric" placeholder="e.g. 250" required></label><button class="gv-btn pri">Add</button><button type="button" class="gv-btn" data-reset>Clear logged</button><output data-msg></output></form></div>' +
        '<p class="gv-fine">Amounts you log are added to the "saved" figure in garage-data.js and kept in this browser.</p>';
    } else if (tab === 'photos') {
      h = '<p class="gv-lead">Photos you add here rotate in the viewer above and stay on this device. To show a photo to every visitor, put it in the repo (for example images/garage/' + esc(c.id) + '-1.jpg) and list it under <code>photos</code> for this car in garage-data.js.</p><label class="gv-btn pri gv-up"><input type="file" accept="image/*" multiple data-upload2 hidden>Choose photos…</label><div class="gv-grid" data-pgrid></div>';
    } else if (tab === 'paint') {
      var SW = ['#c8c3b8', '#e9e9e6', '#111214', '#2b3440', '#8a8f96', '#c9ccd1', '#2f6fed', '#14325c', '#8a1c22', '#d7261e', '#1f5b3a', '#f2b705', '#ff5a1f', '#5b2a86'];
      h = '<div class="gv-paint"><div class="gv-car" style="--paint:' + esc(paintOf(c)) + '">' + sketch(c) + '</div><div class="gv-sw" role="group" aria-label="Paint">' + SW.map(function (s) { return '<button type="button" style="--c:' + s + '" data-sw="' + s + '" aria-label="Paint ' + s + '" aria-pressed="' + (paintOf(c).toLowerCase() === s) + '"></button>'; }).join('') + '<label class="gv-cust" aria-label="Custom colour"><input type="color" value="' + esc(paintOf(c)) + '" data-swc></label><button type="button" class="gv-btn" data-sw="">Factory</button></div></div>';
    }
    p.innerHTML = h; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
    wirePane(c, p);
  }
  function wirePane(c, p) {
    $$('[data-need]', p).forEach(function (i) { i.addEventListener('change', function () { var t = ticks[c.id] || (c.needs || []).map(function (x, j) { return x.done ? j : -1; }).filter(function (j) { return j > -1; }); var n = +i.dataset.need; t = t.filter(function (x) { return x !== n; }); if (i.checked) t.push(n); ticks[c.id] = t; store('ksan.garage.needs', ticks); pane(); }); });
    var f = $('[data-log]', p); if (f) {
      f.addEventListener('submit', function (e) { e.preventDefault(); var v = Math.round(+f.amt.value); if (!(v >= 1 && v <= 1e6)) return; logged[c.id] = (+logged[c.id] || 0) + v; store('ksan.garage.saved', logged); show(c, true); list(); var m = $('[data-msg]'); if (m) m.textContent = money(v) + ' logged.'; });
      $('[data-reset]', p).addEventListener('click', function () { if (!confirm('Clear the savings logged in this browser for this car?')) return; delete logged[c.id]; store('ksan.garage.saved', logged); show(c, true); list(); });
    }
    var u2 = $('[data-upload2]', p); if (u2) { u2.addEventListener('change', function (e) { upload(c, e.target.files); e.target.value = ''; }); listPhotos(c.id).then(function (ph) { var g = $('[data-pgrid]', p); if (!g) return; g.innerHTML = ph.length ? ph.map(function (x) { var u = URL.createObjectURL(x.blob); urls.push(u); return '<figure><img alt="" src="' + u + '"><button type="button" data-del2="' + x.id + '" aria-label="Delete photo">×</button></figure>'; }).join('') : '<p class="gv-fine">No photos on this device yet.</p>'; $$('[data-del2]', g).forEach(function (b) { b.addEventListener('click', function () { delPhoto(+b.dataset.del2).then(function () { delete thumbs[c.id]; loadThumbs(); media(c); pane(); }); }); }); }); }
    $$('[data-sw]', p).forEach(function (b) { b.addEventListener('click', function () { setPaint(c, b.dataset.sw); }); });
    var cc = $('[data-swc]', p); if (cc) cc.addEventListener('input', function () { setPaint(c, cc.value, true); });
  }
  function setPaint(c, v, live) {
    if (v) paints[c.id] = v; else delete paints[c.id]; store('ksan.garage.paint', paints);
    $$('.gv-car').forEach(function (el) { el.innerHTML = sketch(c); el.style.setProperty('--paint', paintOf(c)); });
    var t = $('[data-thumb="' + c.id + '"]'); if (t && !thumbs[c.id]) t.innerHTML = sketch(c, true);
    if (!live) $$('[data-sw]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.sw && paintOf(c).toLowerCase() === b.dataset.sw); });
  }

  /* ---------- keys: ↑↓ (or j/k) switch car, ←→ pictures, P paint ---------- */
  document.addEventListener('keydown', function (e) {
    if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
    var v = visible(), i = v.indexOf(cur);
    if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); show(v[(i + 1) % v.length]); scrollItem(); }
    else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); show(v[(i - 1 + v.length) % v.length]); scrollItem(); }
    else if (e.key === 'ArrowRight') go(slideAt + 1, true);
    else if (e.key === 'ArrowLeft') go(slideAt - 1, true);
    else if (e.key === 'p' || e.key === 'P') { tab = 'paint'; show(cur, true); }
  });
  function scrollItem() { var b = $('.gv-item.on'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }

  summary(); list(); loadThumbs();
  var start = byId[location.hash.slice(1)] || visible()[0] || DATA[0]; if (visible().indexOf(start) < 0) { filter = 'all'; summary(); list(); }
  show(start);
})();
