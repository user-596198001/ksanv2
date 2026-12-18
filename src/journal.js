/* KSAN journal page: write, edit and delete entries.
   Published entries come from journal-data.js (window.JOURNAL). Your changes
   are kept in this browser (ksan.journal.page) until you press "Publish file",
   which downloads a new journal-data.js to upload to GitHub. */
(function () {
  'use strict';
  var root = document.querySelector('[data-journal]'); if (!root) return;
  var KEY = 'ksan.journal.page';
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function now() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function uid(date) { return date + '-' + Math.random().toString(36).slice(2, 7); }
  /* tiny, safe markdown: paragraphs, **bold**, *italic*, - lists */
  function md(t) {
    return esc(t).split(/\n{2,}/).map(function (blk) {
      var lines = blk.split('\n');
      if (lines.every(function (l) { return /^\s*[-*] /.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + inl(l.replace(/^\s*[-*] /, '')) + '</li>'; }).join('') + '</ul>';
      return '<p>' + inl(blk).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function inl(s) { return s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>'); }

  var pub = (window.JOURNAL || []).map(function (e) { return Object.assign({}, e); });
  var S = store(KEY);
  if (!S || !Array.isArray(S.entries)) S = { entries: pub, base: JSON.stringify(pub) };
  var list = S.entries, editing = null, undo = null;
  function save() { store(KEY, S); }
  function dirty() { return JSON.stringify(list) !== JSON.stringify(pub); }
  function sorted() { return list.slice().sort(function (a, b) { return (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')); }); }
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function draw() {
    var L = sorted(), idx = {};
    L.forEach(function (e) { var y = e.date.slice(0, 4), m = +e.date.slice(5, 7) - 1; (idx[y] = idx[y] || {}); (idx[y][m] = idx[y][m] || []).push(e); });
    var side = '<span class="label">Index</span><div class="tree">' + Object.keys(idx).sort().reverse().map(function (y) {
      return '<details open><summary>' + y + '</summary><ul>' + Object.keys(idx[y]).sort(function (a, b) { return b - a; }).map(function (m) {
        return '<li><details open><summary>' + pad(+m + 1) + ' · ' + MON[m] + '</summary><ul>' + idx[y][m].map(function (e) { return '<li><a href="#' + esc(e.id) + '">' + e.date.slice(8) + ' · ' + esc(e.title || 'Untitled') + '</a></li>'; }).join('') + '</ul></details></li>';
      }).join('') + '</ul></details>';
    }).join('') + '</div>';
    var h = '<div class="jr-bar"><button type="button" class="btn primary" data-new>＋ New entry</button>' +
      '<span class="jr-state' + (dirty() ? ' dirty' : '') + '">' + (dirty() ? 'Changes saved in this browser · not published yet' : 'Up to date with the published journal') + '</span>' +
      '<button type="button" class="btn" data-pub' + (dirty() ? '' : ' disabled') + ' title="Download journal-data.js to upload to GitHub">Publish file</button>' +
      (dirty() ? '<button type="button" class="btn ghost" data-revert>Discard changes</button>' : '') + '</div>';
    if (editing === 'new') h += editor({ id: '', date: today(), time: now(), title: '', body: '', mood: '', tags: '' });
    h += L.map(function (e) {
      if (editing === e.id) return editor(e);
      var d = new Date(e.date + 'T12:00');
      return '<article class="entry" id="' + esc(e.id) + '"><div class="entry-head"><span class="date">' + esc(e.date) + '</span><span>' + DAY[d.getDay()] + '</span>' + (e.time ? '<span>' + esc(e.time) + '</span>' : '') +
        '<span class="tag journal">Journal</span>' + (e.mood ? '<span class="tag plain">mood · ' + esc(e.mood) + '</span>' : '') +
        '<span class="jr-acts"><button type="button" class="btn small ghost" data-edit="' + esc(e.id) + '">Edit</button><button type="button" class="btn small ghost danger" data-del="' + esc(e.id) + '">Delete</button></span></div>' +
        '<h2><a href="#' + esc(e.id) + '">' + esc(e.title || 'Untitled') + '</a></h2>' + md(e.body || '') +
        (e.tags ? '<div class="entry-meta">' + String(e.tags).split(',').map(function (t) { return t.trim() ? '<span class="tag plain">#' + esc(t.trim()) + '</span>' : ''; }).join('') + '</div>' : '') + '</article>';
    }).join('') || '<p class="jr-empty">No entries yet. Press <b>New entry</b> to write the first one.</p>';
    root.querySelector('[data-jside]').innerHTML = side;
    root.querySelector('[data-jlist]').innerHTML = h;
    var c = document.querySelector('[data-jcount]'); if (c) c.textContent = list.length;
    wire();
  }
  function editor(e) {
    return '<form class="entry jr-ed" data-form="' + esc(e.id) + '"><div class="jr-row"><input name="date" type="date" value="' + esc(e.date) + '" required aria-label="Date"><input name="time" type="time" value="' + esc(e.time || '') + '" aria-label="Time">' +
      '<select name="mood" aria-label="Mood"><option value="">Mood</option>' + ['Great', 'Good', 'Okay', 'Tired', 'Rough'].map(function (m) { return '<option' + (m === e.mood ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div>' +
      '<input name="title" class="jr-title" value="' + esc(e.title) + '" placeholder="Title" maxlength="100" required aria-label="Title">' +
      '<textarea name="body" rows="8" placeholder="What happened, what you noticed, what\'s next. **bold**, *italic*, - lists work." aria-label="Entry">' + esc(e.body) + '</textarea>' +
      '<input name="tags" value="' + esc(e.tags) + '" placeholder="tags, comma separated" maxlength="100" aria-label="Tags">' +
      '<div class="jr-row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">' + (e.id ? 'Save' : 'Add entry') + '</button></div></form>';
  }
  function toast(msg, act) {
    var t = document.querySelector('.jr-toast'); if (!t) { t = document.createElement('div'); t.className = 'jr-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = esc(msg) + (act ? ' <button type="button">Undo</button>' : ''); t.classList.add('on');
    if (act) t.querySelector('button').onclick = function () { act(); t.classList.remove('on'); };
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 6000);
  }
  function wire() {
    var q = function (s) { return root.querySelectorAll(s); };
    q('[data-new]').forEach(function (b) { b.onclick = function () { editing = 'new'; draw(); var i = root.querySelector('.jr-title'); if (i) i.focus(); }; });
    q('[data-edit]').forEach(function (b) { b.onclick = function () { editing = b.dataset.edit; draw(); }; });
    q('[data-cancel]').forEach(function (b) { b.onclick = function () { editing = null; draw(); }; });
    q('[data-del]').forEach(function (b) { b.onclick = function () {
      var i = list.findIndex(function (e) { return e.id === b.dataset.del; }); if (i < 0) return;
      var gone = list.splice(i, 1)[0]; save(); draw();
      toast('Entry deleted.', function () { list.splice(i, 0, gone); save(); draw(); });
    }; });
    q('[data-form]').forEach(function (f) { f.onsubmit = function (ev) {
      ev.preventDefault(); var v = { date: f.date.value, time: f.time.value, title: f.title.value.trim().slice(0, 100), body: f.body.value.slice(0, 20000), mood: f.mood.value, tags: f.tags.value.trim().slice(0, 100) };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !v.title) return;
      if (f.dataset.form) { list.forEach(function (e) { if (e.id === f.dataset.form) Object.assign(e, v); }); }
      else { v.id = uid(v.date); list.push(v); }
      editing = null; save(); draw(); toast('Saved in this browser. Press Publish file when you want it live.');
    }; });
    q('[data-pub]').forEach(function (b) { b.onclick = function () {
      var out = '/* KSAN journal (published entries). Generated ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' by the Journal page.\n   Upload this file to GitHub in place of journal-data.js. */\nwindow.JOURNAL = ' + JSON.stringify(sorted().map(function (e) { return { id: e.id, date: e.date, time: e.time || '', title: e.title, body: e.body, mood: e.mood || '', tags: e.tags || '' }; }), null, 2) + ';\n';
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/javascript' })); a.download = 'journal-data.js'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('journal-data.js downloaded. Upload it to GitHub to publish.');
    }; });
    q('[data-revert]').forEach(function (b) { b.onclick = function () { if (!confirm('Discard your unpublished changes and go back to the published journal?')) return; list = S.entries = pub.map(function (e) { return Object.assign({}, e); }); save(); draw(); }; });
  }
  /* if the published file changed since this browser last looked (you uploaded a new one), adopt it */
  if (S.base !== JSON.stringify(pub) && !dirtyAgainst(S.base)) { list = S.entries = pub.map(function (e) { return Object.assign({}, e); }); S.base = JSON.stringify(pub); save(); }
  function dirtyAgainst(base) { return JSON.stringify(list) !== base; }
  if (JSON.stringify(list) === JSON.stringify(pub)) { S.base = JSON.stringify(pub); save(); }
  draw();
})();
