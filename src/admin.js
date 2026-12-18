/* KSAN local admin console. Reads and writes this browser's storage only: no server, no network.
   Data (inspect / edit / delete keys), Backup (export / import everything), Publish (turn local
   edits into files to commit), System (offline cache, storage, sessions). */
(function () {
  'use strict';
  var root = document.querySelector('[data-admin]'); if (!root) return;
  var $ = function (s, r) { return (r || root).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function kb(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function keys() { var out = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k) || ''; out.push({ k: k, v: v, n: (k.length + v.length) * 2 }); } return out.sort(function (a, b) { return a.k < b.k ? -1 : 1; }); }
  var GROUPS = [[/^ksan\.lx\./, 'KLinux'], [/^ksan\.(journal|resume|academics)/, 'Writing & school'], [/^ksan\.garage/, 'Garage'], [/^ksan\.(chess|games)/, 'Games'], [/^(kc\.|ksan\.casino|ksan\.kc)/, 'Lounge'], [/^ksan\.(term|os|settings|skin|vfs)|^archive-/, 'System & OS'], [/./, 'Other']];
  function group(k) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0].test(k)) return GROUPS[i][1]; }
  function toast(t) { var d = document.createElement('div'); d.className = 'ad-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 300); }, 2200); }
  function download(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /* garage photos live in IndexedDB */
  function idbPhotos() {
    return new Promise(function (res) {
      if (!window.indexedDB) return res([]);
      var r = indexedDB.open('ksan-garage'); r.onerror = function () { res([]); };
      r.onupgradeneeded = function () { r.transaction.abort(); res([]); };
      r.onsuccess = function () { var db = r.result; if (!db.objectStoreNames.contains('photos')) { db.close(); return res([]); } var q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = function () { db.close(); res(q.result || []); }; q.onerror = function () { db.close(); res([]); }; };
    });
  }
  function blobToData(b) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.readAsDataURL(b); }); }

  /* ------------------------------------------------------------ stats */
  function stats() {
    var ks = keys(), total = ks.reduce(function (a, x) { return a + x.n; }, 0);
    var el = $('[data-ad-stats]');
    el.innerHTML = card('Local storage', kb(total), ks.length + ' keys · limit is usually about 5 MB') + card('Device storage', '…', 'quota for this site', 'q') + card('Garage photos', '…', 'kept in IndexedDB', 'p') + card('Offline cache', '…', 'service worker', 'sw');
    function card(t, v, s, id) { return '<div class="ad-stat"' + (id ? ' data-s="' + id + '"' : '') + '><small>' + t + '</small><b>' + v + '</b><span>' + s + '</span></div>'; }
    function set(id, v, s) { var c = el.querySelector('[data-s="' + id + '"]'); if (c) { c.querySelector('b').textContent = v; if (s) c.querySelector('span').textContent = s; } }
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { set('q', kb(e.usage || 0), 'of ' + kb(e.quota || 0) + ' available'); }); else set('q', 'n/a');
    idbPhotos().then(function (p) { set('p', String(p.length), p.length ? kb(p.reduce(function (a, x) { return a + ((x.blob && x.blob.size) || 0); }, 0)) + ' on this device only' : 'none uploaded here'); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) { if (!r) return set('sw', 'off', 'not installed in this browser'); (window.caches ? caches.keys() : Promise.resolve([])).then(function (c) { set('sw', r.active ? 'active' : 'installing', c.join(', ') || 'no caches'); }); }); else set('sw', 'n/a');
  }

  /* ------------------------------------------------------------ panes */
  var pane = $('[data-ad-pane]'), tab = 'data', filter = '';
  function show(t) { tab = t; $$('[data-at]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.at === t)); }); ({ data: paneData, backup: paneBackup, publish: panePublish, system: paneSystem })[t](); }
  $$('[data-at]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.at); }); });

  function paneData() {
    var ks = keys().filter(function (x) { return !filter || x.k.toLowerCase().indexOf(filter) > -1; }), by = {};
    ks.forEach(function (x) { (by[group(x.k)] = by[group(x.k)] || []).push(x); });
    pane.innerHTML = '<div class="ad-bar"><input type="search" placeholder="Filter keys…" value="' + esc(filter) + '" data-f aria-label="Filter keys"><span class="ad-dim">' + ks.length + ' keys</span></div>' +
      GROUPS.map(function (g) { var l = by[g[1]]; if (!l) return ''; return '<h3 class="ad-h">' + g[1] + ' <small>' + kb(l.reduce(function (a, x) { return a + x.n; }, 0)) + '</small></h3><table class="ad-t"><tbody>' + l.map(function (x) { var pre = x.v.length > 90 ? x.v.slice(0, 90) + '…' : x.v; return '<tr><td class="k"><code>' + esc(x.k) + '</code></td><td class="v"><span>' + esc(pre) + '</span></td><td class="n">' + kb(x.n) + '</td><td class="a"><button type="button" data-ed="' + esc(x.k) + '">Edit</button><button type="button" data-dl="' + esc(x.k) + '">↓</button><button type="button" class="bad" data-rm="' + esc(x.k) + '" aria-label="Delete ' + esc(x.k) + '">✕</button></td></tr>'; }).join('') + '</tbody></table>'; }).join('') +
      (ks.length ? '' : '<p class="ad-dim">Nothing stored yet (or nothing matches).</p>');
    var f = $('[data-f]', pane); f.addEventListener('input', function () { filter = f.value.trim().toLowerCase(); var pos = f.selectionStart; paneData(); var g = $('[data-f]', pane); g.focus(); g.setSelectionRange(pos, pos); });
    $$('[data-ed]', pane).forEach(function (b) { b.addEventListener('click', function () { edit(b.dataset.ed); }); });
    $$('[data-dl]', pane).forEach(function (b) { b.addEventListener('click', function () { download(b.dataset.dl + '.json', localStorage.getItem(b.dataset.dl) || ''); }); });
    $$('[data-rm]', pane).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.rm, old = localStorage.getItem(k); if (!confirm('Delete "' + k + '" from this browser?')) return; localStorage.removeItem(k); undoable('Deleted ' + k, function () { localStorage.setItem(k, old); }); paneData(); stats(); }); });
  }
  function undoable(msg, undo) {
    var d = document.createElement('div'); d.className = 'ad-toast'; d.innerHTML = esc(msg) + ' <button type="button">Undo</button>'; document.body.appendChild(d);
    var t = setTimeout(function () { d.remove(); }, 6000);
    d.querySelector('button').addEventListener('click', function () { clearTimeout(t); undo(); d.remove(); show(tab); stats(); toast('Restored'); });
  }
  function edit(k) {
    var raw = localStorage.getItem(k) || '', pretty = raw, isJson = false;
    try { pretty = JSON.stringify(JSON.parse(raw), null, 2); isJson = true; } catch (e) {}
    var dlg = document.createElement('dialog'); dlg.className = 'ad-dlg';
    dlg.innerHTML = '<form method="dialog"><header><b>' + esc(k) + '</b><span class="ad-dim">' + (isJson ? 'JSON' : 'text') + ' · ' + kb(raw.length * 2) + '</span></header><textarea spellcheck="false" data-v>' + esc(pretty) + '</textarea><p class="ad-err" data-e></p><footer><button value="cancel" class="ad-btn">Cancel</button><button type="button" class="ad-btn pri" data-save>Save</button></footer></form>';
    document.body.appendChild(dlg); dlg.showModal();
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.querySelector('[data-save]').addEventListener('click', function () {
      var v = dlg.querySelector('[data-v]').value, out = v;
      if (isJson) { try { out = JSON.stringify(JSON.parse(v)); } catch (e) { dlg.querySelector('[data-e]').textContent = 'That isn\'t valid JSON: ' + e.message; return; } }
      try { localStorage.setItem(k, out); } catch (e) { dlg.querySelector('[data-e]').textContent = 'Could not save: ' + e.message; return; }
      dlg.close(); undoable('Saved ' + k, function () { localStorage.setItem(k, raw); }); show(tab); stats();
    });
  }

  function paneBackup() {
    pane.innerHTML = '<div class="ad-cards">' +
      '<article class="ad-card"><h3>Export everything</h3><p>One JSON file with every key this site keeps in this browser. Optional: the garage photos too (they make the file much bigger).</p><label class="ad-chk"><input type="checkbox" data-ph> Include garage photos</label><button type="button" class="ad-btn pri" data-exp>Download backup</button></article>' +
      '<article class="ad-card"><h3>Import a backup</h3><p>Pick a file made with Export. You\'ll see what\'s inside before anything changes.</p><label class="ad-btn"><input type="file" accept="application/json,.json" data-imp hidden>Choose file…</label><div data-prev></div></article>' +
      '</div>';
    $('[data-exp]', pane).addEventListener('click', function () {
      var data = { kind: 'ksan-backup', version: 1, made: new Date().toISOString(), storage: {} };
      keys().forEach(function (x) { data.storage[x.k] = x.v; });
      var withPhotos = $('[data-ph]', pane).checked;
      (withPhotos ? idbPhotos().then(function (ps) { return Promise.all(ps.map(function (p) { return p.blob ? blobToData(p.blob).then(function (u) { var c = Object.assign({}, p); delete c.blob; c.data = u; return c; }) : Promise.resolve(null); })); }) : Promise.resolve(null)).then(function (ph) {
        if (ph) data.photos = ph.filter(Boolean);
        download('ksan-backup-' + stamp() + '.json', JSON.stringify(data)); toast('Backup downloaded');
      });
    });
    $('[data-imp]', pane).addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (t) {
        var d; try { d = JSON.parse(t); } catch (x) { $('[data-prev]', pane).innerHTML = '<p class="ad-err">That file isn\'t JSON.</p>'; return; }
        if (!d || d.kind !== 'ksan-backup' || typeof d.storage !== 'object') { $('[data-prev]', pane).innerHTML = '<p class="ad-err">That isn\'t a KSAN backup.</p>'; return; }
        var ks = Object.keys(d.storage), cur = keys().map(function (x) { return x.k; }), clash = ks.filter(function (k) { return cur.indexOf(k) > -1; });
        $('[data-prev]', pane).innerHTML = '<p>Made <b>' + esc(new Date(d.made).toLocaleString()) + '</b> · ' + ks.length + ' keys' + (d.photos ? ' · ' + d.photos.length + ' photos (photos are not restored here; add them again in the Garage)' : '') + '.<br>' + clash.length + ' of them already exist here and would be replaced.</p><div class="ad-row"><button type="button" class="ad-btn pri" data-merge>Merge</button><button type="button" class="ad-btn bad" data-repl>Replace everything</button></div>';
        function apply(replace) {
          var before = {}; keys().forEach(function (x) { before[x.k] = x.v; });
          if (replace) localStorage.clear();
          ks.forEach(function (k) { try { localStorage.setItem(k, String(d.storage[k])); } catch (x) {} });
          undoable((replace ? 'Replaced with ' : 'Merged ') + ks.length + ' keys', function () { localStorage.clear(); Object.keys(before).forEach(function (k) { localStorage.setItem(k, before[k]); }); });
          stats(); show('data');
        }
        $('[data-merge]', pane).addEventListener('click', function () { apply(false); });
        $('[data-repl]', pane).addEventListener('click', function () { if (confirm('Replace ALL of this browser\'s KSAN data with the backup?')) apply(true); });
      });
    });
  }

  function panePublish() {
    var j = null; try { j = JSON.parse(localStorage.getItem('ksan.journal.page') || 'null'); } catch (e) {}
    var jn = j && j.entries ? j.entries.length : 0, jl = window.JOURNAL ? window.JOURNAL.length : null;
    pane.innerHTML = '<p class="ad-lead">The site is static: to make a local edit public, download the file it lives in and commit it to the repository (GitHub → Add file → Upload files). Each item below says which file.</p><div class="ad-cards">' +
      pub('Journal', jn ? jn + ' entries in this browser' : 'no local edits', 'journal-data.js', 'Open the Journal, then <b>Publish file</b>.', 'journal.html') +
      pub('Resume', localStorage.getItem('ksan.resume.v2') ? 'edited in this browser' : 'using the published version', 'academics.js (resumeSeed)', 'Print or save it as a PDF from Academics → Resume. To change the published copy, edit <code>resumeSeed()</code> in <code>src/academics.js</code>.', 'academics.html#resume') +
      pub('Garage photos', '…', 'photos/ + garage-data.js', 'Uploaded photos stay on this device. To publish one, put the image in a <code>photos/</code> folder and list it under that car\'s <code>photos: [...]</code> in <code>garage-data.js</code>.', 'garage.html', 'gp') +
      pub('Grades', localStorage.getItem('ksan.academics') ? 'edited in this browser' : 'using the published version', 'academics.js (FINALS)', 'Academics → Grades has Export; the published grades are the <code>FINALS</code> table in <code>src/academics.js</code>.', 'academics.html#grades') +
      '</div>';
    function pub(t, st, file, how, href, id) { return '<article class="ad-card"' + (id ? ' data-p="' + id + '"' : '') + '><h3>' + t + '</h3><p class="ad-st">' + st + '</p><p>' + how + '</p><p class="ad-dim">File: <code>' + file + '</code></p><a class="ad-btn" href="' + href + '">Open →</a></article>'; }
    idbPhotos().then(function (p) { var c = pane.querySelector('[data-p="gp"] .ad-st'); if (c) c.textContent = p.length ? p.length + ' photos on this device' : 'none uploaded here'; });
  }

  function paneSystem() {
    pane.innerHTML = '<div class="ad-cards">' +
      '<article class="ad-card"><h3>Offline cache</h3><p>If a page looks stale after you upload a new version, refresh the cache. The next visit downloads everything fresh.</p><button type="button" class="ad-btn pri" data-sw>Refresh offline cache</button></article>' +
      '<article class="ad-card"><h3>Session</h3><p>You\'re signed in as <b>' + (sessionStorage.getItem('archive-auth') === '1' ? 'admin' : 'guest') + '</b> for this tab. Signing in only sets a flag in this tab: it\'s not a security boundary.</p><div class="ad-row"><a class="ad-btn" href="guest.html" data-try>Preview guest mode</a><button type="button" class="ad-btn" data-signout>Sign out</button></div></article>' +
      '<article class="ad-card danger"><h3>Factory reset</h3><p>Erase everything KSAN keeps in this browser: settings, games, journal edits, garage photos. Download a backup first.</p><button type="button" class="ad-btn bad" data-wipe>Erase this browser\'s data</button></article>' +
      '</div>';
    $('[data-sw]', pane).addEventListener('click', function () {
      var jobs = [];
      if ('serviceWorker' in navigator) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
      if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
      Promise.all(jobs).then(function () { toast('Cache cleared: reloading'); setTimeout(function () { location.reload(); }, 700); });
    });
    $('[data-try]', pane).addEventListener('click', function () { try { sessionStorage.setItem('archive-auth', 'guest'); } catch (e) {} });
    $('[data-signout]', pane).addEventListener('click', function () { try { sessionStorage.removeItem('archive-auth'); } catch (e) {} location.href = 'index.html'; });
    $('[data-wipe]', pane).addEventListener('click', function () {
      if (prompt('Type ERASE to wipe all KSAN data in this browser.') !== 'ERASE') return;
      localStorage.clear(); try { indexedDB.deleteDatabase('ksan-garage'); } catch (e) {}
      toast('Erased'); stats(); show('data');
    });
  }

  stats(); show('data');
  addEventListener('storage', function () { stats(); if (tab === 'data') paneData(); });
})();
