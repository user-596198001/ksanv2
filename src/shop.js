/* KSAN shopping list: things to buy, by priority. Saved in this browser;
   "Export" downloads a JSON copy, "Import" brings one back. */
(function () {
  'use strict';
  var root = document.querySelector('[data-shop]'); if (!root) return;
  var KEY = 'ksan.shop', CATS = ['Car', 'School', 'Tools', 'Tech', 'Gaming', 'Home', 'Other'], PRI = [['need', 'Need'], ['want', 'Want'], ['someday', 'Someday']];
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() { try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && Array.isArray(d.items) ? d : { items: [] }; } catch (e) { return { items: [] }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function money(n) { return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-CA', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function safeUrl(u) { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { var x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  var S = load(), cat = 'All', editing = null, $ = function (s) { return root.querySelector(s); };

  function totals() { var t = { need: 0, want: 0, someday: 0, all: 0, bought: 0, n: 0 }; S.items.forEach(function (i) { if (i.bought) { t.bought += +i.price || 0; return; } t[i.pri] += +i.price || 0; t.all += +i.price || 0; t.n++; }); return t; }
  function draw() {
    var t = totals(), list = S.items.filter(function (i) { return cat === 'All' || i.cat === cat; });
    var open = list.filter(function (i) { return !i.bought; }), done = list.filter(function (i) { return i.bought; });
    $('[data-sum]').innerHTML = '<div><small>To buy</small><b>' + money(t.all) + '</b><span>' + t.n + ' item' + (t.n === 1 ? '' : 's') + '</span></div>' + PRI.map(function (p) { return '<div class="p-' + p[0] + '"><small>' + p[1] + '</small><b>' + money(t[p[0]]) + '</b></div>'; }).join('') + '<div><small>Bought</small><b>' + money(t.bought) + '</b></div>';
    var used = {}; S.items.forEach(function (i) { used[i.cat] = 1; });
    $('[data-cats]').innerHTML = ['All'].concat(CATS.filter(function (c) { return used[c]; })).map(function (c) { return '<button type="button" data-cat="' + c + '" aria-pressed="' + (c === cat) + '">' + c + '</button>'; }).join('');
    $('[data-list]').innerHTML = S.items.length ? PRI.map(function (p) {
      var rows = open.filter(function (i) { return i.pri === p[0]; }); if (!rows.length) return '';
      return '<section class="sh-grp p-' + p[0] + '"><h3>' + p[1] + '<span>' + money(rows.reduce(function (a, i) { return a + (+i.price || 0); }, 0)) + '</span></h3>' + rows.map(row).join('') + '</section>';
    }).join('') + (done.length ? '<details class="sh-done"><summary>Bought · ' + done.length + '</summary>' + done.map(row).join('') + '</details>' : '') + (!open.length && !done.length ? '<p class="sh-empty">Nothing in ' + esc(cat) + ' yet.</p>' : '')
      : '<div class="sh-empty big"><b>Your list is empty.</b><p>Add the first thing you want: a part, a tool, a course voucher, a game. Give it a priority and a price, and the totals keep themselves.</p></div>';
  }
  function row(i) {
    return '<article class="sh-i' + (i.bought ? ' bought' : '') + '" data-id="' + i.id + '"><label class="sh-chk"><input type="checkbox" data-buy' + (i.bought ? ' checked' : '') + ' aria-label="Bought"><i></i></label>' +
      '<div class="sh-m"><b>' + esc(i.name) + '</b><span>' + esc(i.cat) + (i.note ? ' · ' + esc(i.note) : '') + (i.url ? ' · <a href="' + esc(i.url) + '" target="_blank" rel="noopener noreferrer">' + esc(host(i.url)) + ' ↗</a>' : '') + '</span></div>' +
      '<em>' + (i.price ? money(i.price) : '—') + '</em><button type="button" class="sh-ed" data-edit aria-label="Edit ' + esc(i.name) + '">✎</button></article>';
  }
  function form(i) {
    editing = i ? i.id : null; i = i || { name: '', cat: CATS[0], pri: 'want', price: '', url: '', note: '' };
    var d = $('[data-form]');
    d.innerHTML = '<form class="sh-f"><h3>' + (editing ? 'Edit item' : 'Add an item') + '</h3>' +
      '<label class="w">Item<input name="name" maxlength="80" required value="' + esc(i.name) + '" placeholder="e.g. Crimping tool, ratcheting"></label>' +
      '<label>Category<select name="cat">' + CATS.map(function (c) { return '<option' + (c === i.cat ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label>Price (CAD)<input name="price" type="number" min="0" step="0.01" inputmode="decimal" value="' + esc(i.price) + '" placeholder="0.00"></label>' +
      '<fieldset><legend>Priority</legend>' + PRI.map(function (p) { return '<label class="sh-pri p-' + p[0] + '"><input type="radio" name="pri" value="' + p[0] + '"' + (p[0] === i.pri ? ' checked' : '') + '><span>' + p[1] + '</span></label>'; }).join('') + '</fieldset>' +
      '<label class="w">Link<input name="url" maxlength="400" value="' + esc(i.url) + '" placeholder="https://…"></label>' +
      '<label class="w">Note<input name="note" maxlength="140" value="' + esc(i.note) + '" placeholder="size, model, where to buy…"></label>' +
      '<div class="sh-fa">' + (editing ? '<button type="button" class="btn sh-del" data-del>Delete</button>' : '') + '<button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary">' + (editing ? 'Save' : 'Add') + '</button></div></form>';
    d.hidden = false; d.querySelector('[name=name]').focus();
    d.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, o = { name: f.elements.namedItem('name').value.trim().slice(0, 80), cat: CATS.indexOf(f.cat.value) > -1 ? f.cat.value : 'Other', price: Math.max(0, parseFloat(f.price.value) || 0), pri: (f.querySelector('[name=pri]:checked') || {}).value || 'want', url: safeUrl(f.url.value), note: f.note.value.trim().slice(0, 140) };
      if (!o.name) return f.elements.namedItem('name').focus();
      if (editing) Object.assign(S.items.filter(function (x) { return x.id === editing; })[0], o); else S.items.unshift(Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), bought: false, added: Date.now() }, o));
      save(); close(); draw();
    });
    d.querySelector('[data-cancel]').addEventListener('click', close);
    var del = d.querySelector('[data-del]'); if (del) del.addEventListener('click', function () { var old = S.items.slice(); S.items = S.items.filter(function (x) { return x.id !== editing; }); save(); close(); draw(); toast('Deleted', function () { S.items = old; save(); draw(); }); });
  }
  function close() { var d = $('[data-form]'); d.hidden = true; d.innerHTML = ''; editing = null; }
  function toast(t, undo) { var el = document.createElement('div'); el.className = 'sh-toast'; el.innerHTML = esc(t) + (undo ? ' <button type="button">Undo</button>' : ''); document.body.appendChild(el); var k = setTimeout(function () { el.remove(); }, 5000); if (undo) el.querySelector('button').addEventListener('click', function () { clearTimeout(k); el.remove(); undo(); }); }

  root.addEventListener('click', function (e) {
    var c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; draw(); return; }
    var ed = e.target.closest('[data-edit]'); if (ed) { form(S.items.filter(function (x) { return x.id === ed.closest('[data-id]').dataset.id; })[0]); return; }
    if (e.target.closest('[data-add]')) form(null);
    if (e.target.closest('[data-export]')) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: 'ksan-shop', items: S.items }, null, 2)], { type: 'application/json' })); a.download = 'shopping-list.json'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); }
  });
  root.addEventListener('change', function (e) {
    if (e.target.matches('[data-buy]')) { var it = S.items.filter(function (x) { return x.id === e.target.closest('[data-id]').dataset.id; })[0]; it.bought = e.target.checked; it.boughtAt = it.bought ? Date.now() : null; save(); setTimeout(draw, 180); }
    if (e.target.matches('[data-import]')) { var f = e.target.files[0]; if (!f) return; f.text().then(function (t) { try { var d = JSON.parse(t); if (!d || d.kind !== 'ksan-shop' || !Array.isArray(d.items)) throw 0; S.items = d.items.filter(function (i) { return i && i.name; }).map(function (i) { return { id: String(i.id || Math.random().toString(36).slice(2)), name: String(i.name).slice(0, 80), cat: CATS.indexOf(i.cat) > -1 ? i.cat : 'Other', pri: /^(need|want|someday)$/.test(i.pri) ? i.pri : 'want', price: Math.max(0, +i.price || 0), url: safeUrl(i.url), note: String(i.note || '').slice(0, 140), bought: !!i.bought }; }); save(); draw(); toast('Imported ' + S.items.length + ' items'); } catch (x) { toast('That file isn\'t a KSAN shopping list.'); } }); e.target.value = ''; }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('[data-form]').hidden) close(); if (e.key === 'n' && !e.target.closest('input,textarea,select') && $('[data-form]').hidden && !e.ctrlKey && !e.metaKey) { e.preventDefault(); form(null); } });
  draw();
})();
