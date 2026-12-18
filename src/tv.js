/* =====================================================================
   KSAN TV — a 2005-style video site for your own uploads.
   Videos are saved in this browser (IndexedDB "ksan-tv"); nothing is
   uploaded to a server. window.KSANTV(host, ctx) mounts it; the same
   module runs on tv.html and as the KSAN TV app in KSAN OS.
   ===================================================================== */
(function () {
  'use strict';
  var DBN = 'ksan-tv', dbp = null;
  function db() {
    if (dbp) return dbp;
    return (dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser has no IndexedDB, so videos cannot be stored.'));
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' }); if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    }));
  }
  function tx(store, mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(store, mode), s = t.objectStore(store), out = fn(s); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('Storage full?')); }; }); }); }
  var M = {
    all: function () { return tx('meta', 'readonly', function (s) { return s.getAll(); }).then(function (l) { return (l || []).sort(function (a, b) { return b.added - a.added; }); }); },
    get: function (id) { return tx('meta', 'readonly', function (s) { return s.get(id); }); },
    put: function (m) { return tx('meta', 'readwrite', function (s) { s.put(m); }); },
    blob: function (id) { return tx('blobs', 'readonly', function (s) { return s.get(id); }); },
    add: function (m, blob) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(['meta', 'blobs'], 'readwrite'); t.objectStore('meta').put(m); t.objectStore('blobs').put(blob, m.id); t.oncomplete = res; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('The browser refused to store the file (storage full?)')); }; }); }); },
    del: function (id) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(['meta', 'blobs'], 'readwrite'); t.objectStore('meta').delete(id); t.objectStore('blobs').delete(id); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }); },
  };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function dur(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function ago(t) { var s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' minutes ago'; if (s < 86400) return Math.floor(s / 3600) + ' hours ago'; if (s < 86400 * 30) return Math.floor(s / 86400) + ' days ago'; return new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function stars(r, big) { var h = ''; for (var i = 1; i <= 5; i++) h += '<i class="' + (r >= i ? 'f' : r >= i - .5 ? 'h' : '') + '"></i>'; return '<span class="tv-stars' + (big ? ' big' : '') + '">' + h + '</span>'; }
  var CATS = ['Autos & Vehicles', 'Education', 'Science & Technology', 'Film & Animation', 'Music', 'Gaming', 'Travel & Places', 'People & Blogs', 'Comedy', 'Howto & DIY'];

  /* grab a frame for the thumbnail and read the duration */
  function probe(file) {
    return new Promise(function (res) {
      var v = document.createElement('video'), url = URL.createObjectURL(file), done = false;
      v.muted = true; v.preload = 'metadata'; v.playsInline = true; v.src = url;
      function finish(thumb) { if (done) return; done = true; var d = isFinite(v.duration) ? v.duration : 0; URL.revokeObjectURL(url); res({ thumb: thumb || '', duration: d, w: v.videoWidth, h: v.videoHeight }); }
      v.onloadedmetadata = function () { try { v.currentTime = Math.min(1.5, (v.duration || 2) / 3); } catch (e) { finish(); } };
      v.onseeked = function () { try { var c = document.createElement('canvas'); c.width = 160; c.height = 120; var g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 160, 120); var r = Math.min(160 / v.videoWidth, 120 / v.videoHeight) || 1, w = v.videoWidth * r, h = v.videoHeight * r; g.drawImage(v, (160 - w) / 2, (120 - h) / 2, w, h); finish(c.toDataURL('image/jpeg', .72)); } catch (e) { finish(); } };
      v.onerror = function () { finish(); }; setTimeout(function () { finish(); }, 6000);
    });
  }

  /* Featured channel: plays on open (muted, as browsers require for autoplay); one tap turns the sound on. */
  var FEATURED = [{ id: 'YiGBTDHTeW8', t: 'Raw Stride — Minitage #1' }, { id: 'pxFxYxy5xKc', t: 'Raw Stride — Minitage #2' }];
  function featured(i) {
    var v = FEATURED[i], list = FEATURED.map(function (x) { return x.id; }).join(',');
    var src = 'https://www.youtube-nocookie.com/embed/' + v.id + '?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&loop=1&playlist=' + (FEATURED.slice(i).concat(FEATURED.slice(0, i)).map(function (x) { return x.id; }).join(','));
    return '<section class="tv-feat"><div class="tv-feat-v"><iframe data-feat src="' + src + '" title="' + esc(v.t) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' +
      '<div class="tv-feat-s"><span class="tv-feat-k">Now playing</span><h2>' + esc(v.t) + '</h2><button type="button" class="tv-btn" data-unmute>🔊 Tap for sound</button><ol>' +
      FEATURED.map(function (x, j) { return '<li><a href="#" data-feat-i="' + j + '"' + (j === i ? ' class="on"' : '') + '><img alt="" loading="lazy" src="https://i.ytimg.com/vi/' + x.id + '/mqdefault.jpg"><span>' + esc(x.t) + '</span></a></li>'; }).join('') + '</ol></div></section>';
  }
  window.KSANTV = function (host, ctx) {
    ctx = ctx || {};
    var SK = 'ksan.tv';
    function pref(v) { try { if (v === undefined) return Object.assign({ channel: 'KSAN', about: 'Builds, bench tests, garage work and flight-line notes.', subs: 0 }, JSON.parse(localStorage.getItem(SK) || '{}')); localStorage.setItem(SK, JSON.stringify(v)); } catch (e) { return { channel: 'KSAN', about: '' }; } }
    var P = pref(), page = 'home', arg = null, curURL = null;
    host.classList.add('tv');
    host.innerHTML =
      '<div class="tv-wrap"><header class="tv-head">' +
      '<a href="#" class="tv-logo" data-nav="home" aria-label="KSAN TV home"><span class="tv-set" aria-hidden="true"><i></i></span><b>ksan</b><em>tv</em><small>Broadcast your build</small></a>' +
      '<div class="tv-util"><span>Hello, <a href="#" data-nav="channel">' + esc(P.channel) + '</a></span> | <a href="#" data-nav="upload">Upload</a> | <a href="#" data-nav="help">Help</a></div>' +
      '<nav class="tv-tabs"><a href="#" data-nav="home" data-t="home">Videos</a><a href="#" data-nav="channel" data-t="channel">My Channel</a><a href="#" data-nav="upload" data-t="upload">Upload</a></nav>' +
      '<form class="tv-search" data-search><input type="text" name="q" maxlength="60" aria-label="Search videos"><button>Search</button></form>' +
      '</header><div class="tv-main" data-main></div><footer class="tv-foot"><a href="#" data-nav="help">Help</a> | <a href="#" data-nav="upload">Upload</a> | <a href="#" data-nav="channel">My Channel</a><br><small>Videos on KSAN TV live in this browser only. Export or keep your originals somewhere safe.</small></footer></div>';
    var main = host.querySelector('[data-main]'), featIdx = 0;
    host.addEventListener('click', function (e) {
      var f = e.target.closest('[data-feat-i]'); if (f) { e.preventDefault(); featIdx = +f.dataset.featI; if (page === 'home') home(); return; }
      if (e.target.closest('[data-unmute]')) { var ifr = host.querySelector('[data-feat]'); if (ifr) { ['unMute', 'playVideo'].forEach(function (fn) { ifr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: fn, args: [] }), '*'); }); e.target.closest('[data-unmute]').textContent = '🔊 Sound on'; } }
    });
    host.addEventListener('click', function (e) { var a = e.target.closest('[data-nav]'); if (!a) return; e.preventDefault(); go(a.dataset.nav, a.dataset.arg); });
    host.querySelector('[data-search]').addEventListener('submit', function (e) { e.preventDefault(); go('search', clean(e.target.q.value, 60)); });

    function go(p, a) {
      if (curURL) { URL.revokeObjectURL(curURL); curURL = null; }
      page = p; arg = a == null ? null : a;
      host.querySelectorAll('[data-t]').forEach(function (t) { t.classList.toggle('on', t.dataset.t === p || (p === 'watch' && t.dataset.t === 'home') || (p === 'search' && t.dataset.t === 'home')); });
      if (ctx.hash) { var h = p === 'home' ? '' : '#' + p + (arg ? '=' + encodeURIComponent(arg) : ''); if (location.hash !== h) history.replaceState(null, '', location.pathname + h); }
      var sc = host.closest('.win-body, .os-win .wb') || null; host.scrollTop = 0; if (sc) sc.scrollTop = 0; else if (ctx.hash) scrollTo(0, 0);
      ({ home: home, watch: watch, channel: channel, upload: upload, search: search, help: help }[p] || home)();
    }
    function fail(e) { main.innerHTML = '<div class="tv-box err"><b>Something went wrong</b><p>' + esc(e && e.message || e) + '</p></div>'; }

    function row(v) {
      return '<div class="tv-row"><a href="#" class="tv-th" data-nav="watch" data-arg="' + v.id + '">' + (v.thumb ? '<img src="' + v.thumb + '" alt="">' : '<span class="tv-nothumb">no preview</span>') + '<span class="tv-dur">' + dur(v.duration) + '</span></a>' +
        '<div class="tv-ri"><a href="#" class="tv-title" data-nav="watch" data-arg="' + v.id + '">' + esc(v.title) + '</a><p>' + esc((v.desc || '').slice(0, 160)) + ((v.desc || '').length > 160 ? '…' : '') + '</p>' +
        (v.tags && v.tags.length ? '<div class="tv-tags">Tags: ' + v.tags.map(function (t) { return '<a href="#" data-nav="search" data-arg="' + esc(t) + '">' + esc(t) + '</a>'; }).join(' ') + '</div>' : '') +
        '<div class="tv-meta">Added: ' + ago(v.added) + ' &nbsp; by <a href="#" data-nav="channel">' + esc(P.channel) + '</a><br>Views: ' + num(v.views) + ' &nbsp; Comments: ' + (v.comments || []).length + '</div>' + stars(v.rating || 0) + '</div></div>';
    }
    function side(list) {
      var views = list.reduce(function (n, v) { return n + (v.views || 0); }, 0);
      return '<aside class="tv-side"><div class="tv-box"><h3>' + esc(P.channel) + '</h3><div class="tv-av" aria-hidden="true">' + esc(P.channel.charAt(0).toUpperCase()) + '</div><p>' + esc(P.about) + '</p><dl><dt>Videos:</dt><dd>' + list.length + '</dd><dt>Video views:</dt><dd>' + num(views) + '</dd></dl><a href="#" class="tv-btn" data-nav="upload">Upload a video</a></div>' +
        '<div class="tv-box"><h3>Categories</h3><ul class="tv-cats">' + CATS.map(function (c) { return '<li><a href="#" data-nav="search" data-arg="cat:' + esc(c) + '">' + esc(c) + '</a></li>'; }).join('') + '</ul></div></aside>';
    }

    function home() {
      main.innerHTML = '<p class="tv-load">Loading…</p>';
      M.all().then(function (list) {
        var top = list.slice().sort(function (a, b) { return (b.views || 0) - (a.views || 0); })[0];
        main.innerHTML = featured(featIdx) + '<div class="tv-cols"><section class="tv-col"><div class="tv-bar">My Videos<span>' + list.length + ' video' + (list.length === 1 ? '' : 's') + '</span></div>' +
          (list.length ? list.map(row).join('') : '<div class="tv-empty"><b>No videos yet.</b><p>Upload a clip from your computer or phone. It is saved in this browser and plays back offline.</p><a href="#" class="tv-btn big" data-nav="upload">Upload your first video</a></div>') +
          '</section>' + side(list) + '</div>' + (top && top.views ? '<p class="tv-note">Most viewed: <a href="#" data-nav="watch" data-arg="' + top.id + '">' + esc(top.title) + '</a> (' + num(top.views) + ' views)</p>' : '');
      }).catch(fail);
    }

    function search() {
      var q = String(arg || '').toLowerCase(), cat = q.indexOf('cat:') === 0 ? arg.slice(4) : null;
      M.all().then(function (list) {
        var hits = list.filter(function (v) { return cat ? v.cat === cat : (v.title + ' ' + v.desc + ' ' + (v.tags || []).join(' ')).toLowerCase().indexOf(q) > -1; });
        main.innerHTML = '<div class="tv-cols"><section class="tv-col"><div class="tv-bar">' + (cat ? 'Category: ' + esc(cat) : 'Search results for <b>' + esc(arg) + '</b>') + '<span>' + hits.length + ' result' + (hits.length === 1 ? '' : 's') + '</span></div>' +
          (hits.length ? hits.map(row).join('') : '<div class="tv-empty"><b>No videos found.</b><p>Try a different word, or <a href="#" data-nav="home">see all videos</a>.</p></div>') + '</section>' + side(list) + '</div>';
      }).catch(fail);
    }

    function watch() {
      main.innerHTML = '<p class="tv-load">Loading video…</p>';
      Promise.all([M.get(arg), M.blob(arg), M.all()]).then(function (r) {
        var v = r[0], blob = r[1], list = r[2]; if (!v || !blob) { main.innerHTML = '<div class="tv-box err"><b>This video is not available.</b><p><a href="#" data-nav="home">Back to videos</a></p></div>'; return; }
        curURL = URL.createObjectURL(blob);
        var rel = list.filter(function (x) { return x.id !== v.id; }).map(function (x) { var s = (x.cat === v.cat ? 2 : 0) + (x.tags || []).filter(function (t) { return (v.tags || []).indexOf(t) > -1; }).length; return { x: x, s: s }; }).sort(function (a, b) { return b.s - a.s || b.x.added - a.x.added; }).slice(0, 8).map(function (o) { return o.x; });
        main.innerHTML = '<div class="tv-cols watch"><section class="tv-col"><h1 class="tv-h1">' + esc(v.title) + '</h1>' +
          '<div class="tv-player" data-pl tabindex="0"><video playsinline preload="metadata" src="' + curURL + '"></video><button type="button" class="tv-big" data-bigplay aria-label="Play"></button>' +
          '<div class="tv-ctl"><button type="button" data-pp aria-label="Play">▶</button><div class="tv-seek" data-seek><i data-buf></i><i data-prog></i><b data-knob></b></div><span data-time>0:00 / ' + dur(v.duration) + '</span><button type="button" data-mute aria-label="Mute">🔊</button><button type="button" data-fs aria-label="Full screen">⛶</button></div></div>' +
          '<div class="tv-under"><div class="tv-rate"><span>Rate:</span><span class="tv-stars big rate" data-rate>' + [1, 2, 3, 4, 5].map(function (i) { return '<button type="button" data-r="' + i + '" class="' + ((v.rating || 0) >= i ? 'f' : '') + '" aria-label="' + i + ' star' + (i > 1 ? 's' : '') + '"></button>'; }).join('') + '</span><small data-rtxt>' + (v.rating ? 'You rated this ' + v.rating + ' / 5' : 'Not rated yet') + '</small></div><div class="tv-views">Views: <b data-views>' + num(v.views) + '</b></div></div>' +
          '<div class="tv-actions"><a href="#" data-fav>' + (v.fav ? '★ In Favorites' : '☆ Save to Favorites') + '</a> <a href="#" data-dl>Download</a> <a href="#" data-edit>Edit video</a> <a href="#" class="danger" data-del>Remove</a></div>' +
          '<div class="tv-comments"><div class="tv-bar">Comments &amp; Responses<span>' + (v.comments || []).length + '</span></div><form data-cform><textarea name="c" rows="3" maxlength="500" placeholder="Add a comment" aria-label="Comment"></textarea><button class="tv-btn">Post Comment</button></form><ol data-clist>' + comments(v) + '</ol></div></section>' +
          '<aside class="tv-side"><div class="tv-box about"><div class="tv-by"><div class="tv-av sm">' + esc(P.channel.charAt(0).toUpperCase()) + '</div><div>Added <b>' + new Date(v.added).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</b><br>From: <a href="#" data-nav="channel">' + esc(P.channel) + '</a></div></div><p>' + esc(v.desc || 'No description.') + '</p>' +
          '<dl><dt>Category:</dt><dd><a href="#" data-nav="search" data-arg="cat:' + esc(v.cat) + '">' + esc(v.cat) + '</a></dd>' + (v.tags && v.tags.length ? '<dt>Tags:</dt><dd>' + v.tags.map(function (t) { return '<a href="#" data-nav="search" data-arg="' + esc(t) + '">' + esc(t) + '</a>'; }).join(' ') + '</dd>' : '') + '<dt>Size:</dt><dd>' + (blob.size / 1048576).toFixed(1) + ' MB' + (v.w ? ' · ' + v.w + '×' + v.h : '') + '</dd></dl></div>' +
          '<div class="tv-box"><h3>Related Videos</h3>' + (rel.length ? '<ul class="tv-rel">' + rel.map(function (x) { return '<li><a href="#" data-nav="watch" data-arg="' + x.id + '">' + (x.thumb ? '<img src="' + x.thumb + '" alt="">' : '<span class="tv-nothumb sm"></span>') + '</a><div><a href="#" data-nav="watch" data-arg="' + x.id + '">' + esc(x.title) + '</a><small>' + dur(x.duration) + '<br>Views: ' + num(x.views) + '</small></div></li>'; }).join('') + '</ul>' : '<p class="tv-dim">Upload more videos to see them here.</p>') + '</div></aside></div>';
        player(v); wireWatch(v, blob);
      }).catch(fail);
    }
    function comments(v) { return (v.comments || []).slice().reverse().map(function (c) { return '<li><b><a href="#" data-nav="channel">' + esc(P.channel) + '</a></b> <small>(' + ago(c.t) + ')</small><p>' + esc(c.text) + '</p></li>'; }).join('') || '<li class="none">No comments yet. Be the first!</li>'; }

    function player(v) {
      var box = main.querySelector('[data-pl]'), vid = box.querySelector('video'), pp = box.querySelector('[data-pp]'), seek = box.querySelector('[data-seek]'), counted = false;
      function sync() { var p = vid.duration ? vid.currentTime / vid.duration : 0; box.querySelector('[data-prog]').style.width = (p * 100) + '%'; box.querySelector('[data-knob]').style.left = (p * 100) + '%'; box.querySelector('[data-time]').textContent = dur(vid.currentTime) + ' / ' + dur(vid.duration || v.duration); pp.textContent = vid.paused ? '▶' : '❚❚'; pp.setAttribute('aria-label', vid.paused ? 'Play' : 'Pause'); box.classList.toggle('playing', !vid.paused); }
      function toggle() { if (vid.paused) vid.play().catch(function () {}); else vid.pause(); }
      vid.addEventListener('timeupdate', sync); vid.addEventListener('play', sync); vid.addEventListener('pause', sync); vid.addEventListener('loadedmetadata', sync);
      vid.addEventListener('progress', function () { try { if (vid.buffered.length && vid.duration) box.querySelector('[data-buf]').style.width = (vid.buffered.end(vid.buffered.length - 1) / vid.duration * 100) + '%'; } catch (e) {} });
      vid.addEventListener('ended', function () { box.classList.add('ended'); sync(); });
      vid.addEventListener('playing', function () { box.classList.remove('ended'); if (counted) return; counted = true; v.views = (v.views || 0) + 1; M.put(v); var e = main.querySelector('[data-views]'); if (e) e.textContent = num(v.views); if (ctx.onView) ctx.onView(v); });
      vid.addEventListener('click', toggle); pp.addEventListener('click', toggle); box.querySelector('[data-bigplay]').addEventListener('click', toggle);
      var drag = false; function at(e) { var r = seek.getBoundingClientRect(), p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (vid.duration) vid.currentTime = p * vid.duration; sync(); }
      seek.addEventListener('pointerdown', function (e) { drag = true; seek.setPointerCapture(e.pointerId); at(e); }); seek.addEventListener('pointermove', function (e) { if (drag) at(e); }); seek.addEventListener('pointerup', function () { drag = false; });
      box.querySelector('[data-mute]').addEventListener('click', function () { vid.muted = !vid.muted; this.textContent = vid.muted ? '🔇' : '🔊'; });
      box.querySelector('[data-fs]').addEventListener('click', function () { var el = box; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(function () {}); else if (vid.webkitEnterFullscreen) vid.webkitEnterFullscreen(); });
      box.addEventListener('keydown', function (e) { if (e.target !== box) return; if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); } else if (e.key === 'ArrowRight') vid.currentTime += 5; else if (e.key === 'ArrowLeft') vid.currentTime -= 5; else if (e.key === 'm') vid.muted = !vid.muted; });
    }
    function wireWatch(v, blob) {
      main.querySelectorAll('[data-r]').forEach(function (b) {
        b.addEventListener('click', function () { v.rating = +b.dataset.r; M.put(v); main.querySelectorAll('[data-r]').forEach(function (x) { x.classList.toggle('f', +x.dataset.r <= v.rating); }); main.querySelector('[data-rtxt]').textContent = 'Thanks for rating! (' + v.rating + ' / 5)'; });
        b.addEventListener('mouseenter', function () { main.querySelectorAll('[data-r]').forEach(function (x) { x.classList.toggle('hv', +x.dataset.r <= +b.dataset.r); }); });
      });
      main.querySelector('[data-rate]').addEventListener('mouseleave', function () { main.querySelectorAll('[data-r]').forEach(function (x) { x.classList.remove('hv'); }); });
      main.querySelector('[data-cform]').addEventListener('submit', function (e) { e.preventDefault(); var t = clean(e.target.c.value, 500); if (!t) return; v.comments = (v.comments || []).concat({ t: Date.now(), text: t }); M.put(v); e.target.c.value = ''; main.querySelector('[data-clist]').innerHTML = comments(v); var cb = main.querySelector('.tv-comments .tv-bar span'); if (cb) cb.textContent = v.comments.length; });
      main.querySelector('[data-fav]').addEventListener('click', function (e) { e.preventDefault(); v.fav = !v.fav; M.put(v); this.textContent = v.fav ? '★ In Favorites' : '☆ Save to Favorites'; });
      main.querySelector('[data-dl]').addEventListener('click', function (e) { e.preventDefault(); var a = document.createElement('a'); a.href = curURL; a.download = v.file || (v.title + '.mp4'); a.click(); });
      main.querySelector('[data-del]').addEventListener('click', function (e) { e.preventDefault(); if (!confirm('Remove "' + v.title + '" from KSAN TV? This deletes the copy saved in this browser.')) return; M.del(v.id).then(function () { go('channel'); }); });
      main.querySelector('[data-edit]').addEventListener('click', function (e) { e.preventDefault(); go('upload', v.id); });
    }

    function channel() {
      M.all().then(function (list) {
        var views = list.reduce(function (n, v) { return n + (v.views || 0); }, 0), favs = list.filter(function (v) { return v.fav; });
        main.innerHTML = '<div class="tv-chan"><div class="tv-chead"><div class="tv-av big">' + esc(P.channel.charAt(0).toUpperCase()) + '</div><div><h1>' + esc(P.channel) + '<small>\'s Channel</small></h1><p>' + esc(P.about) + '</p><dl><dt>Videos</dt><dd>' + list.length + '</dd><dt>Channel views</dt><dd>' + num(views) + '</dd><dt>Favorites</dt><dd>' + favs.length + '</dd></dl></div><button type="button" class="tv-btn" data-editch>Edit channel</button></div>' +
          '<form class="tv-box tv-chform" data-chf hidden><label>Channel name<input name="n" maxlength="24" value="' + esc(P.channel) + '"></label><label>About<textarea name="a" rows="2" maxlength="240">' + esc(P.about) + '</textarea></label><button class="tv-btn">Save</button></form>' +
          '<div class="tv-bar">Videos (' + list.length + ')</div><div class="tv-grid">' + (list.length ? list.map(function (v) { return '<div class="tv-card"><a href="#" class="tv-th" data-nav="watch" data-arg="' + v.id + '">' + (v.thumb ? '<img src="' + v.thumb + '" alt="">' : '<span class="tv-nothumb">no preview</span>') + '<span class="tv-dur">' + dur(v.duration) + '</span></a><a href="#" class="tv-title" data-nav="watch" data-arg="' + v.id + '">' + esc(v.title) + '</a><small>' + num(v.views) + ' views · ' + ago(v.added) + '</small>' + stars(v.rating || 0) + '</div>'; }).join('') : '<div class="tv-empty"><b>This channel has no videos.</b><a href="#" class="tv-btn" data-nav="upload">Upload</a></div>') + '</div>' +
          (favs.length ? '<div class="tv-bar">Favorites (' + favs.length + ')</div><div class="tv-grid">' + favs.map(function (v) { return '<div class="tv-card"><a href="#" class="tv-th" data-nav="watch" data-arg="' + v.id + '">' + (v.thumb ? '<img src="' + v.thumb + '" alt="">' : '<span class="tv-nothumb">no preview</span>') + '</a><a href="#" class="tv-title" data-nav="watch" data-arg="' + v.id + '">' + esc(v.title) + '</a></div>'; }).join('') + '</div>' : '') + '</div>';
        main.querySelector('[data-editch]').addEventListener('click', function () { var f = main.querySelector('[data-chf]'); f.hidden = !f.hidden; });
        main.querySelector('[data-chf]').addEventListener('submit', function (e) { e.preventDefault(); P.channel = clean(e.target.n.value, 24) || 'KSAN'; P.about = clean(e.target.a.value, 240); pref(P); host.querySelector('.tv-util a[data-nav=channel]').textContent = P.channel; channel(); });
      }).catch(fail);
    }

    function upload() {
      var editing = arg;
      (editing ? M.get(editing) : Promise.resolve(null)).then(function (v) {
        main.innerHTML = '<div class="tv-up"><div class="tv-bar">' + (v ? 'Edit Video' : 'Video Upload') + (v ? '' : ' <span>(Step 1 of 1)</span>') + '</div><form class="tv-box" data-up>' +
          (v ? '' : '<label class="tv-drop" data-drop><input type="file" name="f" accept="video/*" required><b>Choose a video</b><span>or drop it here · MP4 / WebM / MOV · saved in this browser</span><em data-fn></em></label>') +
          '<label>Title:<input name="t" maxlength="100" required value="' + esc(v ? v.title : '') + '"></label>' +
          '<label>Description:<textarea name="d" rows="4" maxlength="2000">' + esc(v ? v.desc : '') + '</textarea></label>' +
          '<label>Tags:<input name="g" maxlength="120" placeholder="space separated, e.g. esp32 servo landing-gear" value="' + esc(v ? (v.tags || []).join(' ') : '') + '"></label>' +
          '<label>Video Category:<select name="c">' + CATS.map(function (c) { return '<option' + (v && v.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
          '<div class="tv-prog" data-prog hidden><i></i><span>Saving…</span></div><div class="tv-upbtns"><button class="tv-btn big">' + (v ? 'Save changes' : 'Upload Video') + '</button>' + (v ? '<a href="#" data-nav="watch" data-arg="' + v.id + '">Cancel</a>' : '') + '</div>' +
          '<p class="tv-dim">Videos are kept in this browser\'s storage, not on a server, so they stay private to this device. Clearing site data removes them.</p></form></div>';
        var f = main.querySelector('[data-up]');
        var fileIn = f.f, drop = main.querySelector('[data-drop]');
        if (fileIn) {
          fileIn.addEventListener('change', function () { var x = fileIn.files[0]; main.querySelector('[data-fn]').textContent = x ? x.name + ' · ' + (x.size / 1048576).toFixed(1) + ' MB' : ''; if (x && !f.t.value) f.t.value = x.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 100); });
          ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
          ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
          drop.addEventListener('drop', function (e) { e.preventDefault(); var x = e.dataTransfer.files[0]; if (x && /^video\//.test(x.type)) { var dt = new DataTransfer(); dt.items.add(x); fileIn.files = dt.files; fileIn.dispatchEvent(new Event('change')); } });
        }
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var meta = { title: clean(f.t.value, 100), desc: String(f.d.value || '').slice(0, 2000), tags: clean(f.g.value, 120).toLowerCase().split(/[\s,]+/).filter(Boolean).slice(0, 12), cat: f.c.value };
          if (!meta.title) return;
          if (v) { Object.assign(v, meta); M.put(v).then(function () { go('watch', v.id); }).catch(fail); return; }
          var file = fileIn.files[0]; if (!file) return;
          if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)) { alert('That does not look like a video file.'); return; }
          var pr = main.querySelector('[data-prog]'); pr.hidden = false; f.querySelector('button').disabled = true;
          if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
          probe(file).then(function (p) {
            var m = Object.assign({ id: uid(), added: Date.now(), views: 0, rating: 0, comments: [], fav: false, file: file.name, type: file.type, size: file.size, thumb: p.thumb, duration: p.duration, w: p.w, h: p.h }, meta);
            pr.querySelector('i').style.width = '70%';
            return M.add(m, file).then(function () { pr.querySelector('i').style.width = '100%'; pr.querySelector('span').textContent = 'Upload complete!'; if (ctx.onUpload) ctx.onUpload(m); setTimeout(function () { go('watch', m.id); }, 400); });
          }).catch(function (err) { pr.hidden = true; f.querySelector('button').disabled = false; alert('Could not save the video: ' + (err && err.message || err)); });
        });
      }).catch(fail);
    }

    function help() {
      main.innerHTML = '<div class="tv-box help"><h2>Help</h2><dl><dt>Where do my videos go?</dt><dd>Into this browser\'s IndexedDB storage. Nothing is sent to a server, so other people visiting the site cannot see them, and they stay on this device.</dd><dt>How big can a video be?</dt><dd>It depends on the browser and free disk space. Most desktop browsers allow several gigabytes; phones allow less.</dd><dt>Which formats play?</dt><dd>Whatever your browser plays: MP4 (H.264) and WebM work almost everywhere. Some .mov files from phones play only in Safari.</dd><dt>Player keys</dt><dd>Click the player, then Space or K to play/pause, ← → to skip 5 s, M to mute.</dd></dl></div>';
    }

    var first = (ctx.start || '').split('=');
    go(first[0] && /^(watch|channel|upload|search|help)$/.test(first[0]) ? first[0] : 'home', first[1] ? decodeURIComponent(first[1]) : null);
    return { go: go, store: M };
  };
  if (document.querySelector('[data-tv-page]')) window.KSANTV(document.querySelector('[data-tv-page]'), { hash: true, start: location.hash.slice(1) });
})();
