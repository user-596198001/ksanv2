
  /* =====================================================================
     KSAN 3 — major apps: Files, Finance, Garage, Projects, Settings,
     Dashboard. These replace the v2 versions (same app ids, so desktop
     shortcuts, the dock and ksh `open <app>` keep working).
     ===================================================================== */

  /* ---------- Files ---------- */
  var SITE_PAGES = [['desktop.html', 'Desktop'], ['journal.html', 'Journal'], ['projects.html', 'Projects'], ['garage.html', 'Garage showroom'], ['demo.html', 'KSAN OS demo']].concat((D.projects || []).map(function (p) { return [p.page, p.name + ' write-up']; }));
  function kindOf(st) { if (st.type === 'dir') return 'Folder'; if (st.exec) return 'App'; var m = st.mime; return /^image/.test(m) ? 'Image' : /pdf/.test(m) ? 'PDF' : /zip/.test(m) ? 'Archive' : /markdown/.test(m) ? 'Markdown' : /csv/.test(m) ? 'Spreadsheet' : /json/.test(m) ? 'JSON' : /^audio/.test(m) ? 'Audio' : /^video/.test(m) ? 'Video' : /^text|javascript|x-c|x-sh|python/.test(m) ? 'Text' : 'File'; }
  function ficon(st) { return st.type === 'dir' ? 'files' : st.exec ? (APPS[st.exec] ? APPS[st.exec].icon : 'command') : /^image/.test(st.mime) ? 'image' : /zip/.test(st.mime) ? 'archive' : st.note ? 'notes' : 'page'; }
  app({ id: 'files', title: 'Files', file: 'files.app', icon: 'files', w: 820, h: 540, flush: true, fileArg: true, dock: true, desk: true, cat: 'System', keys: 'explorer finder folders documents downloads trash import export',
    onArg: function (body, arg) { if (body._go) body._go(arg); },
    render: function (body, arg) {
      var H = K.fs.HOME, cwd = H, hist = [], view = S.filesView || 'list', sortK = 'name', sortD = 1, q = '', sel = [], place = null;
      var PLACES = [['Home', H, 'files'], ['Documents', H + '/documents', 'page'], ['Pictures', H + '/pictures', 'image'], ['Downloads', H + '/downloads', 'archive'], ['Desktop', H + '/desktop', 'grid'], ['Projects', H + '/projects', 'projects'], ['Garage', H + '/garage', 'garage'], ['Notes', H + '/notes', 'notes'], ['Library', H + '/library', 'library'], ['Applications', '/apps', 'command'], ['Site pages', '#pages', 'page'], ['Trash', '#trash', 'trash']];
      body.innerHTML = '<div class="kfm"><aside class="kfm-side" aria-label="Places">' + PLACES.map(function (p) { return '<button type="button" data-pl="' + esc(p[1]) + '">' + icon(p[2]) + esc(p[0]) + '</button>'; }).join('') + '<div class="kfm-usage" data-usage></div></aside>' +
        '<section class="kfm-main"><div class="ktool"><button class="icon-btn" type="button" data-back aria-label="Back">' + icon('left') + '</button><button class="icon-btn" type="button" data-up aria-label="Up one folder">' + icon('up') + '</button><nav class="kcrumb" data-crumb aria-label="Path"></nav><input class="input ksearch" data-q placeholder="Filter" aria-label="Filter files" maxlength="40"></div>' +
        '<div class="ktool sub"><button class="btn small" type="button" data-nf>New folder</button><button class="btn small" type="button" data-nt>New file</button><button class="btn small" type="button" data-imp>Import…</button><input type="file" multiple hidden data-file><button class="btn small" type="button" data-paste disabled>Paste</button><span class="kgrow"></span>' +
        '<select class="input small" data-sort aria-label="Sort by">' + K.ui.opts([['name', 'Name'], ['mtime', 'Modified'], ['size', 'Size'], ['kind', 'Kind']], sortK) + '</select><button class="icon-btn" type="button" data-dir aria-label="Reverse sort">' + icon('down') + '</button><div class="seg" role="radiogroup" aria-label="View"><button type="button" role="radio" data-view="list">List</button><button type="button" role="radio" data-view="grid">Grid</button></div></div>' +
        '<div class="kfm-body"><div class="kfm-list" data-list tabindex="0" role="listbox" aria-multiselectable="true" aria-label="Files"></div><aside class="kfm-prev" data-prev></aside></div><div class="kfm-status" data-status></div></section></div>';
      var listEl = $('[data-list]', body), prevEl = $('[data-prev]', body), clipb = null;
      function go(p, noHist) {
        if (p === '#pages' || p === '#trash') { place = p; sel = []; draw(); return; }
        p = K.fs.norm(p); var st = K.fs.stat(p);
        if (!st) { notify('Not found', p, 'files'); return; }
        if (st.type !== 'dir') { go(p.split('/').slice(0, -1).join('/') || '/'); sel = [p]; draw(); return; }
        if (!noHist && (place || cwd !== p)) hist.push(place || cwd);
        place = null; cwd = p; sel = []; q = ''; $('[data-q]', body).value = ''; draw();
      }
      function items() {
        var l = K.fs.list(cwd) || [];
        l = l.filter(function (x) { return !q || x.name.toLowerCase().indexOf(q) > -1; });
        return l.sort(function (a, b) {
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
          var va = sortK === 'kind' ? kindOf(a) : a[sortK], vb = sortK === 'kind' ? kindOf(b) : b[sortK];
          return (typeof va === 'string' ? va.localeCompare(vb) : (va || 0) - (vb || 0)) * sortD;
        });
      }
      function when(t) { if (!t) return '—'; var d = new Date(t); return ymd(d) === today() ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
      function draw() {
        $$('[data-pl]', body).forEach(function (b) { b.setAttribute('aria-current', (place ? b.dataset.pl === place : b.dataset.pl === cwd) ? 'true' : 'false'); });
        $$('[data-view]', body).forEach(function (b) { b.setAttribute('aria-checked', b.dataset.view === view); });
        $('[data-paste]', body).disabled = !clipb || !!place;
        ['[data-nf]', '[data-nt]', '[data-imp]'].forEach(function (s) { var st = K.fs.stat(cwd); $(s, body).disabled = !!place || !(st && st.canCreate); });
        var u = K.fs.usage(); $('[data-usage]', body).innerHTML = '<small>' + u.files + ' files · ' + bytes(u.text + u.binary) + '</small>';
        if (place === '#pages') {
          $('[data-crumb]', body).innerHTML = '<span>Site pages</span>';
          listEl.className = 'kfm-list list'; listEl.innerHTML = SITE_PAGES.map(function (p) { return '<a class="kfm-row" href="' + esc(p[0]) + '">' + icon('page') + '<span class="n">' + esc(p[1]) + '</span><span class="m">' + esc(p[0]) + '</span><span class="m">Web page</span></a>'; }).join('');
          prevEl.innerHTML = '<p class="kmeta">Pages of your public site. They open in this tab.</p>'; $('[data-status]', body).textContent = SITE_PAGES.length + ' pages'; return;
        }
        if (place === '#trash') {
          var tr = K.fs.trash();
          $('[data-crumb]', body).innerHTML = '<span>Trash</span>';
          listEl.className = 'kfm-list list'; listEl.innerHTML = tr.length ? tr.slice().reverse().map(function (t) { return '<div class="kfm-row">' + icon('trash') + '<span class="n">' + esc(t.from.split('/').pop()) + '</span><span class="m">' + esc(t.from.replace(H, '~')) + '</span><span class="m">' + ago(t.t) + '</span><button class="btn small" type="button" data-rs="' + t.id + '">Restore</button></div>'; }).join('') : '<div class="kempty">' + icon('trash') + '<b>Trash is empty</b></div>';
          prevEl.innerHTML = tr.length ? '<button class="btn danger" type="button" data-empty>Empty trash</button><p class="kmeta">Deleting from the trash is permanent.</p>' : '';
          $$('[data-rs]', listEl).forEach(function (b) { b.addEventListener('click', function () { K.fs.restore(b.dataset.rs).then(function (p) { notify('Restored', p.replace(H, '~'), 'files'); draw(); }).catch(function (e) { notify('Couldn\'t restore', e.message, 'files'); }); }); });
          var em = $('[data-empty]', prevEl); if (em) K.ui.confirmBtn(em, 'Click again to delete forever', function () { K.fs.emptyTrash().then(draw); });
          $('[data-status]', body).textContent = tr.length + ' items in trash'; return;
        }
        var parts = cwd.split('/').filter(Boolean), acc = '';
        $('[data-crumb]', body).innerHTML = '<button type="button" data-cr="/">/</button>' + parts.map(function (s) { acc += '/' + s; return '<button type="button" data-cr="' + esc(acc) + '">' + esc(acc === H ? '~' : s) + '</button>'; }).join('<span>/</span>');
        $$('[data-cr]', body).forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.cr); }); });
        var its = items();
        listEl.className = 'kfm-list ' + view;
        listEl.innerHTML = (view === 'list' && its.length ? '<div class="kfm-head"><span></span><span>Name</span><span>Size</span><span>Modified</span><span>Kind</span></div>' : '') +
          its.map(function (st) {
            return '<div class="kfm-row' + (sel.indexOf(st.path) > -1 ? ' sel' : '') + (clipb && clipb.mode === 'cut' && clipb.paths.indexOf(st.path) > -1 ? ' cut' : '') + '" role="option" aria-selected="' + (sel.indexOf(st.path) > -1) + '" data-p="' + esc(st.path) + '"' + (st.ro ? '' : ' draggable="true"') + (st.type === 'dir' ? ' data-dropdir="1"' : '') + ' tabindex="-1">' +
              (st.blob && /^image/.test(st.mime) && view === 'grid' ? '<img class="kfm-thumb" data-thumb="' + esc(st.path) + '" alt="">' : icon(ficon(st))) + '<span class="n">' + esc(st.name) + (st.ro ? ' <i class="kro" title="read-only">ro</i>' : '') + '</span><span class="m">' + (st.type === 'dir' ? st.size + ' items' : bytes(st.size)) + '</span><span class="m">' + when(st.mtime) + '</span><span class="m">' + kindOf(st) + '</span></div>';
          }).join('') + (its.length ? '' : '<div class="kempty">' + icon('files') + '<b>' + (q ? 'No matches' : 'This folder is empty') + '</b>' + (q ? '' : '<p>Drop files here from your computer, or use New and Import above.</p>') + '</div>');
        $$('[data-thumb]', listEl).forEach(function (im) { K.fs.readBlob(im.dataset.thumb).then(function (b) { im.src = URL.createObjectURL(b); im.onload = function () { URL.revokeObjectURL(im.src); }; }).catch(function () {}); });
        bindRows(); preview();
        $('[data-status]', body).textContent = its.length + ' items' + (sel.length ? ' · ' + sel.length + ' selected' : '') + (clipb ? ' · ' + clipb.paths.length + ' on clipboard (' + clipb.mode + ')' : '');
      }
      function bindRows() {
        $$('[data-p]', listEl).forEach(function (r) {
          var p = r.dataset.p;
          r.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey) { var i = sel.indexOf(p); if (i > -1) sel.splice(i, 1); else sel.push(p); }
            else if (e.shiftKey && sel.length) { var all = $$('[data-p]', listEl).map(function (x) { return x.dataset.p; }), a = all.indexOf(sel[sel.length - 1]), b = all.indexOf(p); sel = all.slice(Math.min(a, b), Math.max(a, b) + 1); }
            else sel = [p];
            draw(); listEl.focus();
          });
          r.addEventListener('dblclick', function () { openItem(p); });
          r.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); if (sel.indexOf(p) < 0) { sel = [p]; draw(); } rowMenu(e.clientX, e.clientY); });
          r.addEventListener('dragstart', function (e) { if (sel.indexOf(p) < 0) sel = [p]; e.dataTransfer.setData('text/ksan-paths', JSON.stringify(sel)); e.dataTransfer.effectAllowed = 'move'; });
          if (r.dataset.dropdir) dropTarget(r, p);
        });
      }
      function dropTarget(el, dir) {
        el.addEventListener('dragover', function (e) { if (e.dataTransfer.types.indexOf('text/ksan-paths') > -1 || e.dataTransfer.types.indexOf('Files') > -1) { e.preventDefault(); el.classList.add('drop'); } });
        el.addEventListener('dragleave', function () { el.classList.remove('drop'); });
        el.addEventListener('drop', function (e) {
          e.preventDefault(); e.stopPropagation(); el.classList.remove('drop');
          if (e.dataTransfer.files.length) { importTo(e.dataTransfer.files, dir); return; }
          var ps = []; try { ps = JSON.parse(e.dataTransfer.getData('text/ksan-paths') || '[]'); } catch (er) {}
          moveAll(ps, dir);
        });
      }
      function moveAll(ps, dir) {
        ps.filter(function (p) { return p !== dir && dir.indexOf(p + '/') !== 0; }).reduce(function (pr, p) { return pr.then(function () { return K.fs.move(p, K.fs.unique(dir, p.split('/').pop())); }); }, Promise.resolve())
          .then(function () { sel = []; draw(); }).catch(function (e) { notify('Couldn\'t move', e.message, 'files'); draw(); });
      }
      function openItem(p) { var st = K.fs.stat(p); if (!st) return; if (st.type === 'dir') go(p); else K.fs.open(p); }
      function preview() {
        if (sel.length !== 1) { prevEl.innerHTML = sel.length ? '<p class="kmeta">' + sel.length + ' items selected</p><div class="actions col"><button class="btn small" type="button" data-a="copy">Copy</button><button class="btn small" type="button" data-a="cut">Cut</button><button class="btn small" type="button" data-a="zip">Compress to zip</button><button class="btn small danger" type="button" data-a="del">Move to trash</button></div>' : '<p class="kmeta">' + esc(cwd.replace(H, '~')) + '</p><p class="kmeta">Select a file to preview it.</p>'; bindActs(); return; }
        var st = K.fs.stat(sel[0]); if (!st) { prevEl.innerHTML = ''; return; }
        var pv = '';
        if (st.type === 'file' && !st.blob) { var t = String(K.fs.read(st.path) || ''); pv = '<pre class="kfm-pv">' + esc(t.slice(0, 1600)) + (t.length > 1600 ? '\n…' : '') + '</pre>'; }
        else if (st.blob && /^image/.test(st.mime)) pv = '<img class="kfm-pvimg" data-pvimg alt="">';
        prevEl.innerHTML = '<div class="kfm-pvh">' + icon(ficon(st)) + '<b>' + esc(st.name) + '</b></div>' + pv +
          '<dl class="kdl small"><dt>Kind</dt><dd>' + kindOf(st) + '</dd><dt>' + (st.type === 'dir' ? 'Items' : 'Size') + '</dt><dd>' + (st.type === 'dir' ? st.size : bytes(st.size)) + '</dd>' + (st.mtime ? '<dt>Modified</dt><dd>' + new Date(st.mtime).toLocaleString('en-CA') + '</dd>' : '') + (st.ctime ? '<dt>Created</dt><dd>' + new Date(st.ctime).toLocaleString('en-CA') + '</dd>' : '') + '<dt>Path</dt><dd class="kpath">' + esc(st.path.replace(H, '~')) + '</dd>' + (st.ro ? '<dt>Access</dt><dd>read-only (generated by KSAN)</dd>' : '') + '</dl>' +
          '<div class="actions col"><button class="btn small primary" type="button" data-a="open">Open</button>' + (st.type === 'file' ? '<button class="btn small" type="button" data-a="dl">Download</button>' : '') + '<button class="btn small" type="button" data-a="copy">Copy</button>' + (st.ro ? '' : '<button class="btn small" type="button" data-a="cut">Cut</button><button class="btn small" type="button" data-a="ren">Rename</button>') + '<button class="btn small" type="button" data-a="zip">Compress to zip</button>' + (st.ro ? '' : '<button class="btn small danger" type="button" data-a="del">Move to trash</button>') + '</div>';
        var pi = $('[data-pvimg]', prevEl); if (pi) K.fs.readBlob(st.path).then(function (b) { pi.src = URL.createObjectURL(b); }).catch(function () {});
        bindActs();
      }
      function bindActs() { $$('[data-a]', prevEl).forEach(function (b) { b.addEventListener('click', function () { act(b.dataset.a); }); }); }
      function act(a) {
        var p = sel[0];
        if (a === 'open') openItem(p);
        else if (a === 'dl') K.fs.readBlob(p).then(function (b) { download(p.split('/').pop(), b); });
        else if (a === 'copy' || a === 'cut') { clipb = { mode: a, paths: sel.slice() }; draw(); }
        else if (a === 'ren') K.ask('Rename', 'New name', p.split('/').pop(), 'Rename').then(function (n) { n = clean(n, 120).replace(/\//g, '-'); if (!n) return; try { K.fs.move(p, p.split('/').slice(0, -1).join('/') + '/' + n); sel = [p.split('/').slice(0, -1).join('/') + '/' + n]; draw(); } catch (e) { notify('Couldn\'t rename', e.message, 'files'); } });
        else if (a === 'del') { var ps = sel.slice(); ps.reduce(function (pr, x) { return pr.then(function () { return K.fs.remove(x); }); }, Promise.resolve()).then(function () { sel = []; draw(); }).catch(function (e) { notify('Couldn\'t delete', e.message, 'files'); draw(); }); }
        else if (a === 'zip') {
          var items2 = [], jobs = [], enc = new TextEncoder();
          sel.forEach(function (sp) { (function walk(x, rel, depth) { if (depth > 8) return; var st = K.fs.stat(x); if (!st) return; if (st.type === 'dir') (K.fs.list(x) || []).forEach(function (c) { walk(c.path, rel + st.name + '/', depth + 1); }); else if (st.blob) jobs.push(K.fs.readBlob(x).then(function (b) { return b.arrayBuffer(); }).then(function (ab) { items2.push({ name: rel + st.name, data: new Uint8Array(ab) }); })); else items2.push({ name: rel + st.name, data: enc.encode(String(K.fs.read(x) || '')) }); })(sp, '', 0); });
          var dest = K.fs.stat(cwd).canCreate ? cwd : H + '/downloads';
          Promise.all(jobs).then(function () { if (!items2.length) throw new Error('Nothing to compress'); return K.zip.make(items2); }).then(function (blob) { var zp = K.fs.unique(dest, (sel.length === 1 ? sel[0].split('/').pop() : 'archive') + '.zip'); return K.fs.writeBlob(zp, blob).then(function () { notify('Zip created', zp.replace(H, '~'), 'archive'); if (dest !== cwd) go(dest); else draw(); }); }).catch(function (e) { notify('Couldn\'t compress', e.message, 'files'); });
        }
      }
      function rowMenu(x, y) {
        var st = K.fs.stat(sel[0]) || {}, items3 = [['Open', 'page', function () { act('open'); }], ['Copy', 'files', function () { act('copy'); }]];
        if (!st.ro) items3.push(['Cut', 'files', function () { act('cut'); }], ['Rename', 'pen', function () { act('ren'); }]);
        if (st.type === 'file') items3.push(['Download', 'down', function () { act('dl'); }]);
        if (st.type === 'file' && !st.blob && K.fs.isText(st.mime)) items3.push(['Edit in Text Editor', 'pen', function () { openApp('editor', st.path); }]);
        items3.push(['Compress to zip', 'archive', function () { act('zip'); }]);
        if (!st.ro) items3.push(['Move to trash', 'trash', function () { act('del'); }]);
        showMenu(items3, x, y, [items3.length - 1]);
      }
      function paste() {
        if (!clipb) return; var c = clipb;
        c.paths.reduce(function (pr, p) { return pr.then(function () { var dst = K.fs.unique(cwd, p.split('/').pop()); return c.mode === 'cut' ? K.fs.move(p, dst) : K.fs.copy(p, dst); }); }, Promise.resolve())
          .then(function () { if (c.mode === 'cut') clipb = null; draw(); }).catch(function (e) { notify('Couldn\'t paste', e.message, 'files'); draw(); });
      }
      function importTo(files, dir) { K.fs.importFiles(files, dir).then(function (ps) { notify('Imported', ps.length + ' file' + (ps.length > 1 ? 's' : '') + ' → ' + dir.replace(H, '~'), 'files'); draw(); }).catch(function (e) { notify('Import failed', e.message, 'files'); draw(); }); }
      $$('[data-pl]', body).forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.pl); }); if (b.dataset.pl.charAt(0) === '/' && b.dataset.pl.indexOf(H) === 0) dropTarget(b, b.dataset.pl); });
      $('[data-back]', body).addEventListener('click', function () { var p = hist.pop(); if (p) go(p, true); });
      $('[data-up]', body).addEventListener('click', function () { if (place) { go(cwd); return; } if (cwd !== '/') go(cwd.split('/').slice(0, -1).join('/') || '/'); });
      $('[data-q]', body).addEventListener('input', function () { q = clean(this.value, 40).toLowerCase(); draw(); });
      $('[data-sort]', body).addEventListener('change', function () { sortK = this.value; draw(); });
      $('[data-dir]', body).addEventListener('click', function () { sortD = -sortD; this.classList.toggle('flip', sortD < 0); draw(); });
      $$('[data-view]', body).forEach(function (b) { b.addEventListener('click', function () { view = b.dataset.view; S.filesView = view; store('ksan.settings', S); draw(); }); });
      $('[data-nf]', body).addEventListener('click', function () { K.ask('New folder', 'Folder name', 'New folder', 'Create').then(function (n) { n = clean(n, 80).replace(/\//g, '-'); if (!n) return; try { K.fs.mkdir(cwd + '/' + n); sel = [K.fs.norm(cwd + '/' + n)]; draw(); } catch (e) { notify('Couldn\'t create folder', e.message, 'files'); } }); });
      $('[data-nt]', body).addEventListener('click', function () { K.ask('New file', 'File name', 'untitled.md', 'Create').then(function (n) { n = clean(n, 80).replace(/\//g, '-'); if (!n) return; var p = K.fs.unique(cwd, n); try { K.fs.write(p, ''); openApp('editor', p); draw(); } catch (e) { notify('Couldn\'t create file', e.message, 'files'); } }); });
      var fi = $('[data-file]', body); $('[data-imp]', body).addEventListener('click', function () { fi.click(); });
      fi.addEventListener('change', function () { importTo(fi.files, cwd); fi.value = ''; });
      $('[data-paste]', body).addEventListener('click', paste);
      var bodyEl = $('.kfm-body', body);
      bodyEl.addEventListener('dragover', function (e) { if (e.dataTransfer.types.indexOf('Files') > -1 && !place) { e.preventDefault(); bodyEl.classList.add('drop'); } });
      bodyEl.addEventListener('dragleave', function (e) { if (!bodyEl.contains(e.relatedTarget)) bodyEl.classList.remove('drop'); });
      bodyEl.addEventListener('drop', function (e) { bodyEl.classList.remove('drop'); if (e.dataTransfer.files.length && !place) { e.preventDefault(); var st = K.fs.stat(cwd); importTo(e.dataTransfer.files, st && st.canCreate ? cwd : H + '/downloads'); } });
      listEl.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-p]') || place) return; e.preventDefault(); e.stopPropagation(); sel = []; draw(); var st = K.fs.stat(cwd); var its = [['New folder', 'files', function () { $('[data-nf]', body).click(); }], ['New file', 'page', function () { $('[data-nt]', body).click(); }], ['Import files…', 'down', function () { fi.click(); }]]; if (clipb) its.push(['Paste', 'files', paste]); if (st && st.canCreate) showMenu(its, e.clientX, e.clientY); });
      listEl.addEventListener('keydown', function (e) {
        var rows = $$('[data-p]', listEl).map(function (x) { return x.dataset.p; }), i = rows.indexOf(sel[sel.length - 1]);
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight' && view === 'grid') { e.preventDefault(); sel = [rows[Math.min(rows.length - 1, i + 1)]].filter(Boolean); draw(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' && view === 'grid') { e.preventDefault(); sel = [rows[Math.max(0, i - 1)]].filter(Boolean); draw(); }
        else if (e.key === 'Enter' && sel[0]) { e.preventDefault(); openItem(sel[0]); }
        else if (e.key === 'Backspace') { e.preventDefault(); $('[data-up]', body).click(); }
        else if (e.key === 'Delete' && sel.length) { e.preventDefault(); act('del'); }
        else if (e.key === 'F2' && sel.length === 1) { e.preventDefault(); act('ren'); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && sel.length) { e.preventDefault(); act('copy'); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && sel.length) { e.preventDefault(); act('cut'); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); paste(); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); sel = rows; draw(); }
      });
      body._go = function (p) { go(p || H); };
      go(arg || H, true);
      lifetime(body, 'vfs', function () { if (!K.fs.stat(cwd)) cwd = H; sel = sel.filter(function (p) { return K.fs.exists(p); }); draw(); });
    } });

  /* ---------- Finance ---------- */
  function monthName(ym) { var p = ym.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function addMonths(ym, n) { var p = ym.split('-'), d = new Date(+p[0], +p[1] - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function incomeIn(B, ym) { var p = ym.split('-'), days = new Date(+p[0], +p[1], 0).getDate(); return window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, days - 1, ym + '-01').reduce(function (a, o) { return a + o.amount; }, 0) : 0; }
  app({ id: 'finance', title: 'Finance', file: 'finance.app', icon: 'wallet', w: 820, h: 600, dock: true, desk: true, cat: 'Productivity', keys: 'money budget expenses spending savings bills income goals ledger',
    onArg: function (body, arg) { var m = { overview: 0, transactions: 1, budgets: 2, bills: 3, goals: 4, income: 5 }; var b = $('[data-tab="' + (m[arg] || 0) + '"]', body); if (b) b.click(); },
    render: function (body, arg) {
      var view = 0, ym = today().slice(0, 7), fcat = '', fq = '';
      var t = tabs(body, ['Overview', 'Transactions', 'Budgets', 'Bills', 'Goals', 'Income'], function (i) { view = i; draw(); });
      body.innerHTML = appShell('k-fin', t.html + '<span class="kgrow"></span><button class="icon-btn" type="button" data-pm aria-label="Previous month">' + icon('left') + '</button><b class="kmonth" data-mon></b><button class="icon-btn" type="button" data-nm aria-label="Next month">' + icon('right') + '</button>', '<div data-v></div>');
      var v = $('[data-v]', body);
      $('[data-pm]', body).addEventListener('click', function () { ym = addMonths(ym, -1); draw(); });
      $('[data-nm]', body).addEventListener('click', function () { ym = addMonths(ym, 1); draw(); });
      function expForm() {
        return '<form class="kadd wrap" data-ex novalidate><input class="input" type="date" name="date" value="' + (ym === today().slice(0, 7) ? today() : ym + '-01') + '" aria-label="Date"><input class="input" name="amount" type="number" step="0.01" min="0.01" placeholder="Amount" aria-label="Amount" required>' +
          '<select class="input" name="cat" aria-label="Category">' + K.ui.opts(K.fin.CATS, 'Other') + '</select><input class="input" name="note" maxlength="80" placeholder="What for?" aria-label="Note">' +
          '<select class="input" name="vehicle" aria-label="Vehicle">' + K.ui.vehicleOpts('') + '</select><select class="input" name="project" aria-label="Project">' + K.ui.projectOpts('') + '</select><button class="btn primary" type="submit">Add expense</button></form>';
      }
      function bindExp() { var f = $('[data-ex]', v); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); if (!K.fin.addExpense({ date: f.date.value || today(), amount: f.amount.value, cat: f.cat.value, note: f.note.value, vehicle: f.vehicle.value, project: f.project.value })) { f.amount.focus(); return; } draw(); }); }
      function draw() {
        $('[data-mon]', body).textContent = monthName(ym);
        var B = K.fin.load(), spent = K.fin.spentIn(ym, '', B), budgetTot = B.budget.reduce(function (a, b) { return a + (+b.limit || 0); }, 0), inc = incomeIn(B, ym);
        if (view === 0) {
          var cats = {}; K.fin.month(ym, B).forEach(function (s) { cats[s.cat] = (cats[s.cat] || 0) + s.amount; });
          var rows = []; for (var k = 5; k >= 0; k--) { var m = addMonths(ym, -k); rows.push({ label: MONTHS[+m.split('-')[1] - 1].slice(0, 3), value: K.fin.spentIn(m, '', B), value2: incomeIn(B, m) }); }
          var veh = {}; K.fin.month(ym, B).forEach(function (s) { if (s.vehicle) veh[s.vehicle] = (veh[s.vehicle] || 0) + s.amount; });
          var nx = window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, 60)[0] : null;
          v.innerHTML = '<div class="kstats"><div><small>Spent</small><b>' + kfmt(spent) + '</b></div><div><small>Expected income</small><b>' + kfmt(inc) + '</b></div><div><small>Budget left</small><b class="' + (budgetTot && spent > budgetTot ? 'k-bad' : '') + '">' + (budgetTot ? kfmt(budgetTot - spent) : '—') + '</b></div><div><small>Net</small><b class="' + (inc - spent < 0 ? 'k-bad' : 'k-ok') + '">' + kfmt(inc - spent) + '</b></div></div>' +
            '<div class="kcols"><section><h4 class="ksub">Six months · <span class="kkey b1"></span> spent <span class="kkey b2"></span> income</h4>' + K.ui.bars(rows, { label: 'Spending and income, last six months', fmt: kfmt }) + '</section>' +
            '<section><h4 class="ksub">By category</h4>' + (Object.keys(cats).length ? '<ul class="kcat">' + Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }).map(function (c) { var bud = B.budget.filter(function (x) { return x.cat === c; })[0]; return '<li><span>' + esc(c) + '</span><b>' + kfmt(cats[c]) + '</b>' + K.ui.bar(100 * cats[c] / (bud && bud.limit ? bud.limit : spent || 1), bud && cats[c] > bud.limit ? 'bad' : '') + '</li>'; }).join('') + '</ul>' : empty('No spending recorded for ' + monthName(ym) + '.')) + '</section></div>' +
            (Object.keys(veh).length ? '<h4 class="ksub">Vehicles this month</h4><ul class="kcat">' + Object.keys(veh).map(function (id) { var c = K.garage.get(id); return '<li><span>' + esc(c ? c.year + ' ' + c.model : id) + '</span><b>' + kfmt(veh[id]) + '</b></li>'; }).join('') + '</ul>' : '') +
            '<p class="kmeta">' + (nx ? 'Next money in: <b>' + esc(nx.label) + '</b> · ' + kfmt(nx.amount) + ' on ' + esc(nx.date) + '. ' : '') + 'Accounts and card balances live in the private eBank: type <code>ebank</code> in the terminal.</p>' + expForm();
          bindExp();
        } else if (view === 1) {
          var list = K.fin.month(ym, B).filter(function (s) { return (!fcat || s.cat === fcat) && (!fq || (s.note + ' ' + s.cat).toLowerCase().indexOf(fq) > -1); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          v.innerHTML = expForm() + '<div class="ktool sub"><select class="input small" data-fc aria-label="Filter category"><option value="">All categories</option>' + K.ui.opts(K.fin.CATS, fcat) + '</select><input class="input ksearch" data-fq placeholder="Search" value="' + esc(fq) + '" aria-label="Search transactions"><span class="kgrow kmeta">' + list.length + ' · ' + kfmt(list.reduce(function (a, s) { return a + s.amount; }, 0)) + '</span><button class="btn small" type="button" data-csv>Export CSV</button></div>' +
            (list.length ? '<table class="ktable"><thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Linked</th><th class="r">Amount</th><th></th></tr></thead><tbody>' + list.map(function (s) { var c = s.vehicle ? K.garage.get(s.vehicle) : null, p = s.project ? K.proj.get(s.project) : null; return '<tr><td>' + esc(s.date) + '</td><td>' + esc(s.cat) + '</td><td>' + esc(s.note || '') + (s.rec ? ' <i class="ktag">bill</i>' : '') + '</td><td>' + esc([c ? c.model : '', p ? p.name : ''].filter(Boolean).join(' · ')) + '</td><td class="r">' + kfmt(s.amount) + '</td><td><button class="icon-btn" type="button" data-del="' + s.id + '" aria-label="Delete">' + icon('trash') + '</button></td></tr>'; }).join('') + '</tbody></table>' : empty('No transactions match.'));
          bindExp();
          $('[data-fc]', v).addEventListener('change', function () { fcat = this.value; draw(); });
          $('[data-fq]', v).addEventListener('input', function () { fq = clean(this.value, 40).toLowerCase(); var c = this.selectionStart; draw(); var n = $('[data-fq]', v); n.focus(); n.setSelectionRange(c, c); });
          $$('[data-del]', v).forEach(function (b) { b.addEventListener('click', function () { K.fin.removeExpense(b.dataset.del); }); });
          $('[data-csv]', v).addEventListener('click', function () { download('ksan-expenses-' + ym + '.csv', 'date,category,note,amount,vehicle,project\n' + list.map(function (s) { return [s.date, s.cat, '"' + String(s.note || '').replace(/"/g, '""') + '"', s.amount, s.vehicle || '', s.project || ''].join(','); }).join('\n'), 'text/csv'); });
        } else if (view === 2) {
          v.innerHTML = '<form class="kadd" data-bf><select class="input" name="cat" aria-label="Category">' + K.ui.opts(K.fin.CATS, 'Food') + '</select><input class="input" type="number" name="lim" min="0" step="1" placeholder="Monthly limit" aria-label="Monthly limit" required><button class="btn primary" type="submit">Set budget</button></form>' +
            (B.budget.length ? '<ul class="kbud">' + B.budget.map(function (b) { var u = K.fin.spentIn(ym, b.cat, B), pc = b.limit ? 100 * u / b.limit : 0; return '<li><div class="kgrow"><b>' + esc(b.cat) + '</b><small>' + kfmt(u) + ' of ' + kfmt(b.limit) + ' · ' + (b.limit - u >= 0 ? kfmt(b.limit - u) + ' left' : '<span class="k-bad">' + kfmt(u - b.limit) + ' over</span>') + '</small>' + K.ui.bar(pc, pc > 100 ? 'bad' : pc > 85 ? 'warn' : '') + '</div><button class="icon-btn" type="button" data-bd="' + b.id + '" aria-label="Remove budget">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No budgets yet. Set a monthly limit per category; KSAN warns you at 85% and when you go over.'));
          $('[data-bf]', v).addEventListener('submit', function (e) { e.preventDefault(); var l = parseFloat(this.lim.value), c = this.cat.value; if (!(l >= 0)) return; var B2 = K.fin.load(); B2.budget = B2.budget.filter(function (x) { return x.cat !== c; }); B2.budget.push({ id: uid(), cat: c, limit: Math.round(l) }); K.fin.save(B2); K.log('finance', 'Budget set: ' + c + ' ' + kfmt(l), 'wallet'); });
          $$('[data-bd]', v).forEach(function (b) { b.addEventListener('click', function () { var B2 = K.fin.load(); B2.budget = B2.budget.filter(function (x) { return x.id !== b.dataset.bd; }); K.fin.save(B2); }); });
        } else if (view === 3) {
          var nexts = window.KSANEbankSchedule ? window.KSANEbankSchedule(B.recurring.map(function (r) { return { id: r.id, label: r.label, amount: r.amount, start: r.start, repeat: r.repeat }; }), 45) : [];
          var monthly = B.recurring.reduce(function (a, r) { var f = { weekly: 52 / 12, biweekly: 26 / 12, semimonthly: 2, monthly: 1, once: 0 }[r.repeat] || 0; return a + r.amount * f; }, 0);
          v.innerHTML = '<form class="kadd wrap" data-rf novalidate><input class="input" name="label" maxlength="40" placeholder="Bill, e.g. Insurance" aria-label="Bill" required><input class="input" type="number" name="amount" step="0.01" min="0.01" placeholder="Amount" aria-label="Amount" required><select class="input" name="cat" aria-label="Category">' + K.ui.opts(K.fin.CATS, 'Utilities') + '</select><select class="input" name="rep" aria-label="Repeats">' + K.ui.opts([['monthly', 'Monthly'], ['biweekly', 'Every 2 weeks'], ['weekly', 'Weekly'], ['semimonthly', '15th & month-end']], 'monthly') + '</select><input class="input" type="date" name="start" value="' + today() + '" aria-label="First due date"><select class="input" name="vehicle" aria-label="Vehicle">' + K.ui.vehicleOpts('') + '</select><button class="btn primary" type="submit">Add bill</button></form>' +
            '<p class="kmeta">Bills post themselves to Transactions on their due date. About <b>' + kfmt(monthly) + '</b> a month in bills.</p>' +
            (B.recurring.length ? '<ul class="klist">' + B.recurring.map(function (r) { var n = nexts.filter(function (o) { return o.id === r.id; })[0]; return '<li class="krow">' + icon('clock') + '<div class="kgrow"><b>' + esc(r.label) + ' · ' + kfmt(r.amount) + '</b><small>' + esc(r.cat + ' · ' + r.repeat + (n ? ' · next ' + n.date : '')) + '</small></div><button class="icon-btn" type="button" data-rd="' + r.id + '" aria-label="Delete bill">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No recurring bills.'));
          $('[data-rf]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, a = parseFloat(f.amount.value), l = clean(f.label.value, 40); if (!l || !(a > 0)) return; var B2 = K.fin.load(); B2.recurring.push({ id: uid(), label: l, amount: Math.round(a * 100) / 100, cat: f.cat.value, repeat: f.rep.value, start: f.start.value || today(), vehicle: f.vehicle.value }); K.fin.save(B2); K.log('finance', 'Bill added: ' + l, 'wallet'); K.fin.postRecurring(); });
          $$('[data-rd]', v).forEach(function (b) { b.addEventListener('click', function () { var B2 = K.fin.load(); B2.recurring = B2.recurring.filter(function (x) { return x.id !== b.dataset.rd; }); K.fin.save(B2); }); });
        } else if (view === 4) {
          var targets = K.garage.list().filter(function (c) { return c.category === 'target' && c.price; });
          v.innerHTML = '<form class="kadd" data-gf><input class="input" name="name" maxlength="40" placeholder="Goal, e.g. Emergency fund" aria-label="Goal" required><input class="input" type="number" name="target" min="1" step="1" placeholder="Target" aria-label="Target amount" required><input class="input" type="date" name="by" aria-label="Target date"><button class="btn primary" type="submit">Add goal</button></form>' +
            '<ul class="kbud">' + B.goals.map(function (g) { var pc = 100 * g.saved / g.target, left = g.target - g.saved, per = ''; if (g.by && left > 0) { var mo = Math.max(1, Math.round((parseDay(g.by) - new Date()) / (30.4 * 864e5))); per = ' · ' + kfmt(left / mo) + '/month to hit ' + g.by; } return '<li><div class="kgrow"><b>' + esc(g.name) + '</b><small>' + kfmt(g.saved) + ' of ' + kfmt(g.target) + per + '</small>' + K.ui.bar(pc, pc >= 100 ? 'ok' : '') + '</div><form class="kmini" data-gc="' + g.id + '"><input class="input small" type="number" name="a" step="1" placeholder="+ amount" aria-label="Add to ' + esc(g.name) + '"><button class="btn small" type="submit">Add</button></form><button class="icon-btn" type="button" data-gd="' + g.id + '" aria-label="Delete goal">' + icon('trash') + '</button></li>'; }).join('') +
            targets.map(function (c) { var sv = K.garage.saved(c.id), pc = 100 * sv / c.price; return '<li><div class="kgrow"><b>' + icon('lock') + ' ' + esc(c.make + ' ' + c.model) + ' <small class="ktag">garage target</small></b><small>' + kfmt(sv) + ' of ' + kfmt(c.price) + '</small>' + K.ui.bar(pc) + '</div><form class="kmini" data-gv="' + esc(c.id) + '"><input class="input small" type="number" name="a" step="1" placeholder="+ amount" aria-label="Save toward ' + esc(c.model) + '"><button class="btn small" type="submit">Add</button></form></li>'; }).join('') + '</ul>' +
            (!B.goals.length && !targets.length ? empty('No goals yet.') : '');
          $('[data-gf]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, n = clean(f.name.value, 40), tg = parseFloat(f.target.value); if (!n || !(tg > 0)) return; var B2 = K.fin.load(); B2.goals.push({ id: uid(), name: n, target: Math.round(tg), saved: 0, by: f.by.value }); K.fin.save(B2); K.log('finance', 'Savings goal: ' + n, 'wallet'); });
          $$('[data-gc]', v).forEach(function (f) { f.addEventListener('submit', function (e) { e.preventDefault(); var a = parseFloat(f.a.value); if (!a) return; var B2 = K.fin.load(); B2.goals.forEach(function (g) { if (g.id === f.dataset.gc) { g.saved = Math.max(0, Math.round((g.saved + a) * 100) / 100); if (g.saved >= g.target) notify('Goal reached', g.name, 'star', 'finance'); } }); K.fin.save(B2); K.log('finance', 'Saved ' + kfmt(a) + ' toward a goal', 'wallet'); }); });
          $$('[data-gd]', v).forEach(function (b) { K.ui.confirmBtn(b, '×?', function () { var B2 = K.fin.load(); B2.goals = B2.goals.filter(function (g) { return g.id !== b.dataset.gd; }); K.fin.save(B2); }); });
          $$('[data-gv]', v).forEach(function (f) { f.addEventListener('submit', function (e) { e.preventDefault(); var a = parseFloat(f.a.value); if (!a) return; K.garage.addSaving(f.dataset.gv, a); K.log('finance', 'Saved ' + kfmt(a) + ' toward ' + f.dataset.gv, 'garage'); draw(); }); });
        } else {
          var sch = window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, 60) : [];
          v.innerHTML = '<form class="kadd wrap" data-if novalidate><input class="input" name="label" maxlength="40" placeholder="Source, e.g. Paycheque" aria-label="Income source" required><input class="input" type="number" name="amount" step="0.01" min="0.01" placeholder="Amount" aria-label="Amount" required><input class="input" type="date" name="start" value="' + today() + '" aria-label="Next date"><select class="input" name="rep" aria-label="Repeats">' + K.ui.opts([['biweekly', 'Every 2 weeks'], ['weekly', 'Weekly'], ['semimonthly', '15th & month-end'], ['monthly', 'Monthly'], ['once', 'Once']], 'biweekly') + '</select><button class="btn primary" type="submit">Add income</button></form>' +
            (B.income.length ? '<ul class="klist">' + B.income.map(function (it) { return '<li class="krow">' + icon('wallet') + '<div class="kgrow"><b>' + esc(it.label) + ' · ' + kfmt(it.amount) + '</b><small>' + esc(it.repeat + ' from ' + it.start) + '</small></div><button class="icon-btn" type="button" data-id="' + it.id + '" aria-label="Delete income">' + icon('trash') + '</button></li>'; }).join('') + '</ul><h4 class="ksub">Next 60 days</h4><ul class="kcat">' + sch.slice(0, 10).map(function (o) { return '<li><span>' + esc(o.date + ' · ' + o.label) + '</span><b class="k-ok">' + kfmt(o.amount) + '</b></li>'; }).join('') + '</ul>' : empty('Add your paydays to see expected income on the calendar and dashboard.'));
          $('[data-if]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, a = parseFloat(f.amount.value), l = clean(f.label.value, 40); if (!l || !(a > 0)) return; var B2 = K.fin.load(); B2.income.push({ id: uid(), label: l, amount: Math.round(a * 100) / 100, start: f.start.value || today(), repeat: f.rep.value }); K.fin.save(B2); K.log('finance', 'Income added: ' + l, 'wallet'); });
          $$('[data-id]', v).forEach(function (b) { b.addEventListener('click', function () { var B2 = K.fin.load(); B2.income = B2.income.filter(function (x) { return x.id !== b.dataset.id; }); K.fin.save(B2); }); });
        }
      }
      t.bind(); if (arg) APPS.finance.onArg(body, arg);
      lifetime(body, 'finance', draw); lifetime(body, 'garage', function () { if (view === 4) draw(); });
    } });

  /* ---------- Garage (vehicle management) ---------- */
  var PLAN_PRESETS = [['Oil & filter', 8000, 6], ['Tire rotation', 10000, 0], ['Engine air filter', 24000, 24], ['Cabin air filter', 24000, 12], ['Brake fluid', 0, 24], ['Coolant', 0, 60], ['Spark plugs', 100000, 0], ['Transmission fluid', 60000, 0], ['Winter / summer tire swap', 0, 6], ['Battery test', 0, 12]];
  var PART_ST = [['needed', 'Needed'], ['ordered', 'Ordered'], ['stock', 'In stock'], ['installed', 'Installed']];
  app({ id: 'garage', title: 'Garage', file: 'garage.sys', icon: 'garage', w: 900, h: 620, flush: true, dock: true, desk: true, cat: 'Specialised', keys: 'cars vehicles maintenance service oil mods parts acquisition wishlist camry civic bmw mercedes',
    onArg: function (body, arg) { if (body._pick) body._pick(arg); },
    render: function (body, arg) {
      var sel = arg || null, tab = 0, cmp = [];
      body.innerHTML = '<div class="ksplit wide"><aside class="kside"><div class="ktool"><b class="kgrow">Vehicles</b><button class="btn small" type="button" data-fleet>Fleet</button><button class="btn small" type="button" data-cmp>Compare</button></div><nav class="knav" data-list></nav><div class="ktool foot"><button class="btn small" type="button" data-add>Add vehicle</button><a class="btn small" href="garage.html">Showroom ↗</a></div></aside><section class="kdetail" data-d></section></div>';
      var listEl = $('[data-list]', body), d = $('[data-d]', body);
      function groups() { var all = K.garage.list(); return [['Owned', all.filter(function (c) { return c.category === 'owned'; })], ['Acquiring', all.filter(function (c) { return c.category === 'target'; })], ['Wishlist', all.filter(function (c) { return c.category === 'dream'; })]]; }
      function dot(c) { if (c.category !== 'owned') return '<span class="kst locked">' + icon(c.category === 'dream' ? 'star' : 'lock') + '</span>'; var due = c.rec.plans.some(function (p) { return K.garage.planStatus(c, p).state === 'due'; }); return '<span class="kst ' + (c.status === 'operational' ? (due ? 'warn' : 'ok') : 'bad') + '"></span>'; }
      function drawList() {
        listEl.innerHTML = groups().map(function (g) { return '<h4 class="ksub">' + g[0] + ' · ' + g[1].length + '</h4><ul>' + g[1].map(function (c) { return '<li><button type="button" data-v="' + esc(c.id) + '" aria-current="' + (c.id === sel) + '">' + dot(c) + '<span><b>' + esc(c.year + ' ' + c.make + ' ' + c.model) + '</b><small>' + esc(c.category === 'owned' ? (c.status === 'operational' ? 'Operational' : 'Out of service') + (K.garage.odometer(c.id) ? ' · ' + K.garage.odometer(c.id).toLocaleString('en-CA') + ' km' : '') : c.category === 'target' ? 'Locked · ' + Math.round(100 * K.garage.saved(c.id) / (c.price || 1)) + '% saved' : 'Dream') + '</small></span></button></li>'; }).join('') + '</ul>'; }).join('');
        $$('[data-v]', listEl).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.v; tab = 0; drawList(); drawD(); }); });
      }
      function fleet() {
        var own = K.garage.owned(), due = K.garage.dueList(), tco = own.reduce(function (a, c) { return a + K.garage.tco(c.id); }, 0), val = own.reduce(function (a, c) { return a + (+c.rec.value || 0); }, 0);
        var ym = today().slice(0, 7), mspend = K.fin.month(ym).filter(function (s) { return s.vehicle; }).reduce(function (a, s) { return a + s.amount; }, 0);
        d.innerHTML = '<div class="kpad"><h3>Fleet</h3>' + (window.KSANCarSketch ? '<div class="kfleet">' + own.map(function (c) { return '<button type="button" class="kfleet-car' + (c.status === 'operational' ? '' : ' down') + '" data-goto="' + esc(c.id) + '" style="--paint:' + esc(c.color || '#8a8f98') + '">' + window.KSANCarSketch(c) + '<b>' + esc(c.year + ' ' + c.model) + '</b><small>' + (c.status === 'operational' ? 'Operational' : 'Out of service') + '</small></button>'; }).join('') + '</div>' : '') + '<div class="kstats"><div><small>Owned</small><b>' + own.length + '</b></div><div><small>Operational</small><b>' + own.filter(function (c) { return c.status === 'operational'; }).length + '</b></div><div><small>Est. value</small><b>' + (val ? kfmt(val) : '—') + '</b></div><div><small>Cost of ownership</small><b>' + kfmt(tco) + '</b></div><div><small>Vehicle spend · ' + MONTHS[new Date().getMonth()].slice(0, 3) + '</small><b>' + kfmt(mspend) + '</b></div></div>' +
          '<h4 class="ksub">Maintenance due</h4>' + (due.length ? '<ul class="klist">' + due.map(function (x) { return '<li class="krow">' + '<span class="kst ' + (x.st.state === 'due' ? 'bad' : 'warn') + '"></span><div class="kgrow"><b>' + esc(x.car.model + ' · ' + x.plan.item) + '</b><small>' + esc(x.st.left) + '</small></div><button class="btn small" type="button" data-goto="' + esc(x.car.id) + '">Open</button></li>'; }).join('') + '</ul>' : empty('Nothing due. Add maintenance schedules on each vehicle to get reminders here, on the calendar and on the dock badge.')) +
          '<h4 class="ksub">Open issues</h4><ul class="klist">' + own.map(function (c) { return (c.needs || []).map(function (n, i) { return n.done || c.rec.needsDone[i] ? '' : '<li class="krow"><span class="kst bad"></span><div class="kgrow"><b>' + esc(n.item) + '</b><small>' + esc(c.year + ' ' + c.make + ' ' + c.model + (c.location ? ' · ' + c.location : '')) + '</small></div><button class="btn small" type="button" data-goto="' + esc(c.id) + '">Open</button></li>'; }).join(''); }).join('') + '</ul></div>';
        $$('[data-goto]', d).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.goto; tab = b.textContent === 'Open' && due.length ? 1 : 0; drawList(); drawD(); }); });
      }
      function compare() {
        var all = K.garage.list(); if (!cmp.length) cmp = all.filter(function (c) { return c.category === 'owned'; }).slice(0, 1).concat(all.filter(function (c) { return c.category === 'target'; }).slice(0, 2)).map(function (c) { return c.id; });
        var cs = cmp.map(function (id) { return K.garage.get(id); }).filter(Boolean), keys = {};
        cs.forEach(function (c) { Object.keys(c.specs || {}).forEach(function (k) { keys[k] = 1; }); });
        d.innerHTML = '<div class="kpad"><h3>Compare</h3><div class="kchips">' + all.map(function (c) { return '<label class="kchip"><input type="checkbox" data-cc="' + esc(c.id) + '"' + (cmp.indexOf(c.id) > -1 ? ' checked' : '') + '>' + esc(c.make + ' ' + c.model) + '</label>'; }).join('') + '</div>' +
          (cs.length ? '<div class="kscroll"><table class="ktable cmp"><thead><tr><th></th>' + cs.map(function (c) { return '<th>' + (window.KSANCarSketch ? '<div class="kcmp-art" style="--paint:' + esc(c.color || '#8a8f98') + '">' + window.KSANCarSketch(c, { mini: true, blueprint: c.category === 'target' }) + '</div>' : '') + esc(c.year + ' ' + c.make + ' ' + c.model) + '<small>' + esc(c.category === 'owned' ? 'owned' : c.category === 'target' ? 'acquiring' : 'wishlist') + '</small></th>'; }).join('') + '</tr></thead><tbody>' +
            Object.keys(keys).map(function (k) { return '<tr><th>' + esc(k) + '</th>' + cs.map(function (c) { return '<td>' + esc((c.specs || {})[k] || '—') + '</td>'; }).join('') + '</tr>'; }).join('') +
            '<tr><th>Price / purchase</th>' + cs.map(function (c) { return '<td>' + (c.category === 'owned' ? (c.rec.purchase ? kfmt(c.rec.purchase) : '—') : c.price ? kfmt(c.price) : '—') + '</td>'; }).join('') + '</tr>' +
            '<tr><th>Interior</th>' + cs.map(function (c) { return '<td>' + esc(c.rec.intColor || c.interior || '—') + '</td>'; }).join('') + '</tr>' +
            '<tr><th>Planned build</th>' + cs.map(function (c) { return '<td>' + esc(c.sitsAt ? c.sitsAt.output + ' (' + c.sitsAt.stage + ')' : '—') + '</td>'; }).join('') + '</tr>' +
            '<tr><th>Spent so far</th>' + cs.map(function (c) { return '<td>' + kfmt(K.garage.tco(c.id)) + '</td>'; }).join('') + '</tr></tbody></table></div>' : empty('Tick two or three vehicles.')) + '</div>';
        $$('[data-cc]', d).forEach(function (c) { c.addEventListener('change', function () { if (c.checked) cmp.push(c.dataset.cc); else cmp = cmp.filter(function (x) { return x !== c.dataset.cc; }); if (cmp.length > 4) cmp.shift(); compare(); }); });
      }
      function drawD() {
        if (sel === '#cmp') return compare();
        var c = sel ? K.garage.get(sel) : null; if (!c) return fleet();
        var owned = c.category === 'owned', r = c.rec;
        var TABS = owned ? ['Overview', 'Maintenance', 'Modifications', 'Parts', 'Costs'] : ['Overview', 'Acquisition', 'Build plan'];
        tab = Math.min(tab, TABS.length - 1);
        d.innerHTML = '<header class="kveh-h"><div class="kveh-pic' + (window.KSANCarSketch ? ' sk' : '') + '" data-pic style="--paint:' + esc(c.color || '#8a8f98') + '">' + (window.KSANCarSketch ? window.KSANCarSketch(c, { mini: true, blueprint: c.category !== 'owned' }) : icon('garage')) + '</div><div class="kgrow"><small class="kmeta">' + esc(c.category === 'owned' ? 'Owned' : c.category === 'target' ? 'Acquisition target · locked until bought' : 'Wishlist · locked') + '</small><h3>' + esc(c.year + ' ' + c.make + ' ' + c.model) + '</h3><p class="muted">' + esc(c.trim || '') + '</p></div>' +
          (owned ? '<span class="kpill ' + (c.status === 'operational' ? 'ok' : 'bad') + '">' + (c.status === 'operational' ? 'Operational' : 'Out of service') + '</span>' : '<span class="kpill locked">' + icon('lock') + ' Not owned</span>') + '</header>' +
          '<div class="ktool sub"><div class="seg" role="tablist">' + TABS.map(function (n, i) { return '<button type="button" role="tab" aria-selected="' + (i === tab) + '" data-gt="' + i + '">' + n + '</button>'; }).join('') + '</div></div><div class="kpad" data-gv></div>';
        if (r.photos && r.photos[0]) K.fs.readBlob(r.photos[0]).then(function (b) { var p = $('[data-pic]', d); if (p) p.innerHTML = '<img alt="" src="' + URL.createObjectURL(b) + '">'; }).catch(function () {});
        $$('[data-gt]', d).forEach(function (b) { b.addEventListener('click', function () { tab = +b.dataset.gt; drawD(); }); });
        var v = $('[data-gv]', d), name = TABS[tab];
        if (name === 'Overview') overview(c, v);
        else if (name === 'Maintenance') maint(c, v);
        else if (name === 'Modifications') mods(c, v);
        else if (name === 'Parts') parts(c, v);
        else if (name === 'Costs') costs(c, v);
        else if (name === 'Acquisition') acquisition(c, v);
        else buildPlan(c, v);
      }
      function overview(c, v) {
        var r = c.rec, owned = c.category === 'owned';
        v.innerHTML = '<div class="kcols"><section><h4 class="ksub">Specifications</h4><dl class="kdl">' + Object.keys(c.specs || {}).map(function (k) { return '<dt>' + esc(k) + '</dt><dd>' + esc(c.specs[k]) + '</dd>'; }).join('') + (c.interior ? '<dt>Interior</dt><dd>' + esc(c.interior) + '</dd>' : '') + '</dl>' + (c.note ? '<p class="kmeta">' + esc(c.note) + '</p>' : '') +
          ((c.mods || []).length ? '<h4 class="ksub">Done before KSAN</h4><ul class="kchk">' + c.mods.map(function (m) { return '<li class="done">' + esc(m) + '</li>'; }).join('') + '</ul>' : '') +
          ((c.needs || []).length ? '<h4 class="ksub">Open issues</h4><ul class="kchecks">' + c.needs.map(function (n, i) { return '<li><label><input type="checkbox" data-need="' + i + '"' + (n.done || r.needsDone[i] ? ' checked' : '') + (n.done ? ' disabled' : '') + '> ' + esc(n.item) + '</label></li>'; }).join('') + '</ul>' : '') + '</section>' +
          '<section><h4 class="ksub">' + (owned ? 'Vehicle profile' : 'Research notes') + '</h4><form class="kform" data-prof>' +
          (owned ? '<div class="k2">' + K.ui.field('Status', '<select class="input" name="status">' + K.ui.opts([['operational', 'Operational'], ['down', 'Out of service']], c.status) + '</select>') + K.ui.field('Location', '<input class="input" name="location" maxlength="60" value="' + esc(c.location === 'Not set' ? '' : c.location) + '" placeholder="Driveway, shop…">') + '</div>' +
            '<div class="k2">' + K.ui.field('Odometer (km)', '<input class="input" type="number" name="odometer" min="0" value="' + esc(K.garage.odometer(c.id) || '') + '">') + K.ui.field('VIN', '<input class="input" name="vin" maxlength="17" value="' + esc(r.vin || '') + '" pattern="[A-HJ-NPR-Z0-9]{17}" title="17 characters, no I, O or Q">') + '</div>' +
            '<div class="k2">' + K.ui.field('Purchase price', '<input class="input" type="number" name="purchase" min="0" step="1" value="' + esc(r.purchase || '') + '">') + K.ui.field('Estimated value', '<input class="input" type="number" name="value" min="0" step="1" value="' + esc(r.value || '') + '">') + '</div>' +
            '<div class="k2">' + K.ui.field('Exterior colour', '<input class="input" name="extColor" maxlength="40" value="' + esc(r.extColor || '') + '">') + K.ui.field('Interior colour', '<input class="input" name="intColor" maxlength="40" value="' + esc(r.intColor || '') + '">') + '</div>' : '') +
          K.ui.field('Notes', '<textarea class="input" name="notes" rows="4" maxlength="3000">' + esc(r.notes || '') + '</textarea>') + '<div class="actions"><button class="btn primary" type="submit">Save</button><span class="kmeta" data-saved></span></div></form>' +
          '<h4 class="ksub">Photos</h4><div class="kphotos-row" data-ph></div><button class="btn small" type="button" data-addph>Add photos…</button><input type="file" accept="image/*" multiple hidden data-phf>' +
          (c.custom ? '<p><button class="btn small danger" type="button" data-rmv>Remove this vehicle</button></p>' : '') + '</section></div>';
        $$('[data-need]', v).forEach(function (cb) { cb.addEventListener('change', function () { r.needsDone[cb.dataset.need] = cb.checked; K.garage.save(); if (cb.checked) K.log('garage', 'Resolved: ' + c.needs[+cb.dataset.need].item + ' · ' + c.model, 'garage', c.id); drawList(); }); });
        $('[data-prof]', v).addEventListener('submit', function (e) {
          e.preventDefault(); var f = this;
          if (owned) { if (f.vin.value && !f.vin.checkValidity()) { f.vin.reportValidity(); return; } r.status = f.status.value; r.location = clean(f.location.value, 60); r.odometer = Math.max(+f.odometer.value || 0, 0); r.vin = clean(f.vin.value, 17).toUpperCase(); r.purchase = +f.purchase.value || 0; r.value = +f.value.value || 0; r.extColor = clean(f.extColor.value, 40); r.intColor = clean(f.intColor.value, 40); }
          r.notes = String(f.notes.value).slice(0, 3000); K.garage.save(); $('[data-saved]', v).textContent = 'Saved'; K.log('garage', 'Updated ' + c.model + ' profile', 'garage', c.id); drawList();
        });
        var ph = $('[data-ph]', v); (r.photos || []).forEach(function (p, i) { K.fs.readBlob(p).then(function (b) { var im = document.createElement('button'); im.type = 'button'; im.className = 'kthumb'; im.title = p.replace(K.fs.HOME, '~'); im.innerHTML = '<img alt="" src="' + URL.createObjectURL(b) + '">'; im.addEventListener('click', function () { openApp('photos', p); }); ph.appendChild(im); }).catch(function () { r.photos.splice(i, 1); }); });
        var pf = $('[data-phf]', v); $('[data-addph]', v).addEventListener('click', function () { pf.click(); });
        pf.addEventListener('change', function () { var dir = K.fs.HOME + '/pictures/garage-' + c.id; try { if (!K.fs.exists(dir)) K.fs.mkdir(dir); } catch (e) {} K.fs.importFiles(pf.files, dir).then(function (ps) { r.photos = (r.photos || []).concat(ps); K.garage.save(); drawD(); }).catch(function (e) { notify('Import failed', e.message, 'garage'); }); });
        var rm = $('[data-rmv]', v); if (rm) K.ui.confirmBtn(rm, 'Click again to remove', function () { K.garage.raw.custom = K.garage.raw.custom.filter(function (x) { return x.id !== c.id; }); delete K.garage.raw.cars[c.id]; K.garage.save(); sel = null; drawList(); drawD(); });
      }
      function maint(c, v) {
        var r = c.rec, odo = K.garage.odometer(c.id);
        v.innerHTML = '<p class="kmeta">Odometer ' + (odo ? '<b>' + odo.toLocaleString('en-CA') + ' km</b>' : 'not logged yet: set it on Overview or when logging a service') + '. Schedules count from the last time each job was logged.</p>' +
          '<h4 class="ksub">Schedule</h4>' + (r.plans.length ? '<ul class="klist">' + r.plans.map(function (p) { var st = K.garage.planStatus(c, p); return '<li class="krow"><span class="kst ' + ({ due: 'bad', soon: 'warn', ok: 'ok', unknown: '' }[st.state]) + '"></span><div class="kgrow"><b>' + esc(p.item) + '</b><small>' + esc([p.everyKm ? 'every ' + (+p.everyKm).toLocaleString('en-CA') + ' km' : '', p.everyMonths ? 'every ' + p.everyMonths + ' months' : ''].filter(Boolean).join(' or ')) + ' · ' + esc(st.state === 'unknown' ? 'never logged' : st.state === 'due' ? 'due now · ' + st.left : st.left + ' left') + '</small></div><button class="btn small primary" type="button" data-log="' + p.id + '">Log done</button><button class="icon-btn" type="button" data-pd="' + p.id + '" aria-label="Delete schedule">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No schedules yet. Add one below, or start from a preset.')) +
          '<div class="kchips">' + PLAN_PRESETS.filter(function (pp) { return !r.plans.some(function (p) { return p.item === pp[0]; }); }).map(function (pp, i) { return '<button type="button" class="kchip" data-pre="' + i + '">+ ' + esc(pp[0]) + '</button>'; }).join('') + '</div>' +
          '<form class="kadd wrap" data-pf><input class="input" name="item" maxlength="60" placeholder="Job, e.g. Oil & filter" aria-label="Job" required><input class="input" type="number" name="km" min="0" placeholder="Every km" aria-label="Every km"><input class="input" type="number" name="mo" min="0" max="120" placeholder="Every months" aria-label="Every months"><button class="btn" type="submit">Add schedule</button></form>' +
          '<div data-logform></div><h4 class="ksub">Service history</h4>' + (r.services.length ? '<table class="ktable"><thead><tr><th>Date</th><th>Job</th><th>Km</th><th class="r">Parts</th><th class="r">Labour</th><th></th></tr></thead><tbody>' + r.services.map(function (s) { return '<tr><td>' + esc(s.date) + '</td><td>' + esc(s.item) + (s.notes ? '<small>' + esc(s.notes) + '</small>' : '') + '</td><td>' + esc(s.odo ? (+s.odo).toLocaleString('en-CA') : '') + '</td><td class="r">' + (s.parts ? kfmt(s.parts) : '') + '</td><td class="r">' + (s.labour ? kfmt(s.labour) : '') + '</td><td><button class="icon-btn" type="button" data-sd="' + s.id + '" aria-label="Delete record">' + icon('trash') + '</button></td></tr>'; }).join('') + '</tbody></table>' : empty('No services logged.')) +
          '<div class="actions"><button class="btn" type="button" data-adhoc>Log another service</button></div>';
        var presets = PLAN_PRESETS.filter(function (pp) { return !r.plans.some(function (p) { return p.item === pp[0]; }); });
        $$('[data-pre]', v).forEach(function (b) { b.addEventListener('click', function () { var pp = presets[+b.dataset.pre]; r.plans.push({ id: uid(), item: pp[0], everyKm: pp[1], everyMonths: pp[2], lastKm: 0, lastDate: '' }); K.garage.save(); drawD(); }); });
        $('[data-pf]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, it = clean(f.item.value, 60); if (!it || !(+f.km.value || +f.mo.value)) { f.km.focus(); return; } r.plans.push({ id: uid(), item: it, everyKm: +f.km.value || 0, everyMonths: +f.mo.value || 0, lastKm: 0, lastDate: '' }); K.garage.save(); drawD(); });
        $$('[data-pd]', v).forEach(function (b) { b.addEventListener('click', function () { r.plans = r.plans.filter(function (p) { return p.id !== b.dataset.pd; }); K.garage.save(); drawD(); }); });
        $$('[data-sd]', v).forEach(function (b) { K.ui.confirmBtn(b, '×?', function () { r.services = r.services.filter(function (s) { return s.id !== b.dataset.sd; }); K.garage.save(); drawD(); }); });
        function logForm(plan) {
          var lf = $('[data-logform]', v);
          lf.innerHTML = '<form class="kform boxed" data-lf><h4>' + esc(plan ? 'Log: ' + plan.item : 'Log a service') + '</h4><div class="k3">' + (plan ? '' : K.ui.field('Job', '<input class="input" name="item" maxlength="80" required>')) + K.ui.field('Date', '<input class="input" type="date" name="date" value="' + today() + '">') + K.ui.field('Odometer km', '<input class="input" type="number" name="odo" min="0" value="' + (odo || '') + '">') + '</div>' +
            '<div class="k3">' + K.ui.field('Parts cost', '<input class="input" type="number" name="parts" min="0" step="0.01">') + K.ui.field('Labour cost', '<input class="input" type="number" name="labour" min="0" step="0.01">') + K.ui.field('Notes', '<input class="input" name="notes" maxlength="160">') + '</div>' +
            '<p class="kmeta">Costs are added to Finance under Vehicle and count toward this car\'s cost of ownership.</p><div class="actions"><button class="btn primary" type="submit">Save record</button><button class="btn" type="button" data-x>Cancel</button></div></form>';
          var f = $('[data-lf]', lf); (f.item || f.date).focus();
          $('[data-x]', f).addEventListener('click', function () { lf.innerHTML = ''; });
          f.addEventListener('submit', function (e) { e.preventDefault(); var s = K.garage.logService(c.id, { item: plan ? plan.item : f.item.value, plan: plan ? plan.id : '', date: f.date.value || today(), odo: +f.odo.value || '', parts: f.parts.value, labour: f.labour.value, notes: clean(f.notes.value, 160) }); if (!s) return; notify('Service logged', c.model + ' · ' + s.item, 'wrench', 'garage'); drawList(); drawD(); });
        }
        $$('[data-log]', v).forEach(function (b) { b.addEventListener('click', function () { logForm(r.plans.filter(function (p) { return p.id === b.dataset.log; })[0]); }); });
        $('[data-adhoc]', v).addEventListener('click', function () { logForm(null); });
      }
      function mods(c, v) {
        var r = c.rec, plannedCost = r.mods.filter(function (m) { return m.status !== 'done'; }).reduce(function (a, m) { return a + (+m.cost || 0); }, 0), doneCost = r.mods.filter(function (m) { return m.status === 'done'; }).reduce(function (a, m) { return a + (+m.cost || 0); }, 0);
        v.innerHTML = '<div class="kstats"><div><small>Planned</small><b>' + r.mods.filter(function (m) { return m.status !== 'done'; }).length + '</b></div><div><small>Done</small><b>' + r.mods.filter(function (m) { return m.status === 'done'; }).length + '</b></div><div><small>Still to spend</small><b>' + kfmt(plannedCost) + '</b></div><div><small>Spent on mods</small><b>' + kfmt(doneCost) + '</b></div>' + (r.modBudget ? '<div><small>Mod budget</small><b class="' + (plannedCost + doneCost > r.modBudget ? 'k-bad' : '') + '">' + kfmt(r.modBudget) + '</b></div>' : '') + '</div>' +
          '<form class="kadd wrap" data-mf><input class="input" name="item" maxlength="80" placeholder="Modification" aria-label="Modification" required><input class="input" name="stage" maxlength="30" placeholder="Stage / group" aria-label="Stage"><input class="input" type="number" name="cost" min="0" step="1" placeholder="Est. cost" aria-label="Estimated cost"><button class="btn primary" type="submit">Add</button></form>' +
          (r.mods.length ? '<ul class="klist">' + r.mods.map(function (m) { return '<li class="krow' + (m.status === 'done' ? ' done' : '') + '"><select class="input small" data-ms="' + m.id + '" aria-label="Status">' + K.ui.opts([['planned', 'Planned'], ['progress', 'In progress'], ['done', 'Done']], m.status) + '</select><div class="kgrow"><b>' + esc(m.item) + '</b><small>' + esc([m.stage, m.cost ? kfmt(m.cost) : ''].filter(Boolean).join(' · ')) + '</small></div><button class="icon-btn" type="button" data-md="' + m.id + '" aria-label="Delete">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : empty('No modifications tracked. Plan upgrades here; marking one done records its cost in Finance.')) +
          '<form class="kadd" data-mb><label class="kmeta">Mod budget <input class="input small" type="number" name="b" min="0" step="50" value="' + esc(r.modBudget || '') + '" aria-label="Modification budget"></label><button class="btn small" type="submit">Set</button></form>';
        $('[data-mf]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, it = clean(f.item.value, 80); if (!it) return; r.mods.push({ id: uid(), item: it, stage: clean(f.stage.value, 30), cost: +f.cost.value || 0, status: 'planned' }); K.garage.save(); drawD(); });
        $('[data-mb]', v).addEventListener('submit', function (e) { e.preventDefault(); r.modBudget = +this.b.value || 0; K.garage.save(); drawD(); });
        $$('[data-md]', v).forEach(function (b) { b.addEventListener('click', function () { r.mods = r.mods.filter(function (m) { return m.id !== b.dataset.md; }); K.garage.save(); drawD(); }); });
        $$('[data-ms]', v).forEach(function (s) { s.addEventListener('change', function () {
          var m = r.mods.filter(function (x) { return x.id === s.dataset.ms; })[0], was = m.status; m.status = s.value;
          if (s.value === 'done' && was !== 'done') { m.doneAt = today(); K.log('garage', 'Mod done: ' + m.item + ' · ' + c.model, 'wrench', c.id); if (m.cost && !m.paid) { m.paid = true; K.fin.addExpense({ cat: 'Parts', amount: m.cost, note: m.item + ' · ' + c.model, vehicle: c.id }); } }
          K.garage.save(); drawD(); }); });
      }
      function parts(c, v) {
        var r = c.rec;
        v.innerHTML = '<form class="kadd wrap" data-ptf><input class="input" name="name" maxlength="60" placeholder="Part, e.g. Alternator" aria-label="Part" required><input class="input" name="pn" maxlength="30" placeholder="Part #" aria-label="Part number"><input class="input" type="number" name="qty" min="1" value="1" aria-label="Quantity"><input class="input" type="number" name="cost" min="0" step="0.01" placeholder="Cost" aria-label="Cost"><button class="btn primary" type="submit">Add part</button></form>' +
          (r.parts.length ? '<table class="ktable"><thead><tr><th>Part</th><th>Part #</th><th>Qty</th><th class="r">Cost</th><th>Status</th><th></th></tr></thead><tbody>' + r.parts.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.pn || '') + '</td><td>' + p.qty + '</td><td class="r">' + (p.cost ? kfmt(p.cost * p.qty) : '') + '</td><td><select class="input small" data-pst="' + p.id + '" aria-label="Status">' + K.ui.opts(PART_ST, p.status) + '</select></td><td><button class="icon-btn" type="button" data-pdel="' + p.id + '" aria-label="Delete">' + icon('trash') + '</button></td></tr>'; }).join('') + '</tbody></table><p class="kmeta">Moving a part to Ordered or In stock records its cost in Finance once.</p>' : empty('No parts tracked for this vehicle.'));
        $('[data-ptf]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, n = clean(f.name.value, 60); if (!n) return; r.parts.push({ id: uid(), name: n, pn: clean(f.pn.value, 30), qty: Math.max(1, +f.qty.value || 1), cost: +f.cost.value || 0, status: 'needed' }); K.garage.save(); drawD(); });
        $$('[data-pst]', v).forEach(function (s) { s.addEventListener('change', function () { var p = r.parts.filter(function (x) { return x.id === s.dataset.pst; })[0]; p.status = s.value; if (/ordered|stock/.test(s.value) && p.cost && !p.paid) { p.paid = true; K.fin.addExpense({ cat: 'Parts', amount: p.cost * p.qty, note: p.name + ' · ' + c.model, vehicle: c.id }); } if (s.value === 'installed') K.log('garage', 'Installed ' + p.name + ' · ' + c.model, 'wrench', c.id); K.garage.save(); drawD(); }); });
        $$('[data-pdel]', v).forEach(function (b) { b.addEventListener('click', function () { r.parts = r.parts.filter(function (x) { return x.id !== b.dataset.pdel; }); K.garage.save(); drawD(); }); });
      }
      function costs(c, v) {
        var sp = K.fin.forVehicle(c.id).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), by = {}; sp.forEach(function (s) { by[s.cat] = (by[s.cat] || 0) + s.amount; });
        var total = K.garage.tco(c.id), purchase = +c.rec.purchase || 0, odo = K.garage.odometer(c.id), yr = today().slice(0, 4), ytd = sp.filter(function (s) { return s.date.slice(0, 4) === yr; }).reduce(function (a, s) { return a + s.amount; }, 0);
        v.innerHTML = '<div class="kstats"><div><small>Total cost of ownership</small><b>' + kfmt(total) + '</b></div><div><small>Purchase</small><b>' + (purchase ? kfmt(purchase) : '—') + '</b></div><div><small>Running costs</small><b>' + kfmt(total - purchase) + '</b></div><div><small>This year</small><b>' + kfmt(ytd) + '</b></div>' + (c.rec.value ? '<div><small>Est. value</small><b>' + kfmt(c.rec.value) + '</b></div>' : '') + '</div>' +
          (Object.keys(by).length ? '<ul class="kcat">' + Object.keys(by).map(function (k) { return '<li><span>' + esc(k) + '</span><b>' + kfmt(by[k]) + '</b>' + K.ui.bar(100 * by[k] / (total - purchase || 1)) + '</li>'; }).join('') + '</ul>' : '') +
          '<h4 class="ksub">Expenses linked to this vehicle</h4>' + (sp.length ? '<table class="ktable"><tbody>' + sp.slice(0, 40).map(function (s) { return '<tr><td>' + esc(s.date) + '</td><td>' + esc(s.cat) + '</td><td>' + esc(s.note || '') + '</td><td class="r">' + kfmt(s.amount) + '</td></tr>'; }).join('') + '</tbody></table>' : empty('Nothing linked yet. Services, parts, mods and any expense tagged with this vehicle in Finance show up here.')) +
          '<div class="actions"><button class="btn" type="button" data-fin>Add an expense in Finance</button></div>' + (odo && total - purchase > 0 ? '<p class="kmeta">Odometer ' + odo.toLocaleString('en-CA') + ' km.</p>' : '');
        $('[data-fin]', v).addEventListener('click', function () { openApp('finance', 'transactions'); });
      }
      function acquisition(c, v) {
        var r = c.rec, saved = K.garage.saved(c.id), price = +c.price || 0, tax = Math.round(price * (r.taxRate != null ? r.taxRate : 5) / 100), extra = +r.extra || 0, need = price + tax + extra, pc = need ? 100 * saved / need : 0;
        v.innerHTML = '<div class="kstats"><div><small>Target price</small><b>' + (price ? kfmt(price) : '—') + '</b></div><div><small>Tax + fees</small><b>' + kfmt(tax + extra) + '</b></div><div><small>Total needed</small><b>' + kfmt(need) + '</b></div><div><small>Saved</small><b class="k-ok">' + kfmt(saved) + '</b></div><div><small>Still to save</small><b>' + kfmt(Math.max(0, need - saved)) + '</b></div></div>' + K.ui.bar(pc, pc >= 100 ? 'ok' : '') +
          '<p class="kmeta">' + Math.round(pc) + '% of the all-in cost · priority ' + esc(c.priority || '—') + ' · ' + esc(c.timeline || 'no timeline') + '. Savings here are shared with the showroom page and Finance → Goals.</p>' +
          '<form class="kadd" data-sv><input class="input" type="number" name="a" step="1" placeholder="Amount" aria-label="Add savings" required><button class="btn primary" type="submit">Add to savings</button></form>' +
          '<form class="kform boxed" data-acq><h4>Acquisition costs</h4><div class="k3">' + K.ui.field('Tax rate %', '<input class="input" type="number" name="tax" min="0" max="20" step="0.5" value="' + esc(r.taxRate != null ? r.taxRate : 5) + '">') + K.ui.field('Registration, insurance, inspection', '<input class="input" type="number" name="extra" min="0" step="10" value="' + esc(r.extra || '') + '">') + '</div><div class="actions"><button class="btn small" type="submit">Update</button></div></form>' +
          (c.category === 'target' ? '<div class="kgate"><b>' + icon('lock') + ' Locked until bought</b><p class="kmeta">KSAN never shows this car as owned until you mark it acquired. Marking it acquired moves it into Owned so maintenance and costs start tracking.</p><button class="btn" type="button" data-own>Mark as acquired…</button></div>' : '');
        $('[data-sv]', v).addEventListener('submit', function (e) { e.preventDefault(); var a = parseFloat(this.a.value); if (!a) return; K.garage.addSaving(c.id, a); K.log('garage', 'Saved ' + kfmt(a) + ' toward ' + c.model, 'wallet', c.id); drawList(); drawD(); });
        $('[data-acq]', v).addEventListener('submit', function (e) { e.preventDefault(); r.taxRate = Math.max(0, +this.tax.value || 0); r.extra = Math.max(0, +this.extra.value || 0); K.garage.save(); drawD(); });
        var ow = $('[data-own]', v); if (ow) ow.addEventListener('click', function () { K.confirm('Mark as acquired?', 'This moves the ' + c.year + ' ' + c.make + ' ' + c.model + ' into Owned. You can set the purchase price on its Overview.', 'It\'s mine').then(function (ok) { if (!ok) return; K.garage.acquire(c.id); tab = 0; drawList(); drawD(); }); });
      }
      function buildPlan(c, v) {
        v.innerHTML = (c.about ? String(c.about).split('\n\n').map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') : '') +
          ((c.build || []).length ? '<h4 class="ksub">Stages' + (c.sitsAt ? ' · sits at ' + esc(c.sitsAt.output) : '') + '</h4><ol class="kstages">' + c.build.map(function (b) { return '<li' + (c.sitsAt && c.sitsAt.stage === b.stage ? ' class="final"' : '') + '><b>' + esc(b.stage) + '</b><span class="kmeta">' + esc(b.output || '') + '</span><ul>' + (b.parts || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></li>'; }).join('') + '</ol>' + (c.buildNote ? '<p class="kmeta">' + esc(c.buildNote) + '</p>' : '') : empty('No build plan in garage-data.js for this car.')) +
          '<p class="kmeta">Edit write-ups and stages in garage-data.js. Once the car is acquired, its stages can be tracked under Modifications.</p>';
      }
      $('[data-fleet]', body).addEventListener('click', function () { sel = null; drawList(); drawD(); });
      $('[data-cmp]', body).addEventListener('click', function () { sel = '#cmp'; drawList(); drawD(); });
      $('[data-add]', body).addEventListener('click', function () {
        d.innerHTML = '<form class="kform kpad" data-nv><h3>Add a vehicle</h3><div class="k3">' + K.ui.field('Year', '<input class="input" name="year" maxlength="9" required>') + K.ui.field('Make', '<input class="input" name="make" maxlength="30" required>') + K.ui.field('Model', '<input class="input" name="model" maxlength="40" required>') + '</div>' +
          '<div class="k3">' + K.ui.field('Trim', '<input class="input" name="trim" maxlength="60">') + K.ui.field('Engine', '<input class="input" name="engine" maxlength="60">') + K.ui.field('Output', '<input class="input" name="output" maxlength="40" placeholder="e.g. 180 hp · 200 lb-ft">') + '</div>' +
          '<div class="k3">' + K.ui.field('Transmission', '<input class="input" name="gear" maxlength="40">') + K.ui.field('Drivetrain', '<input class="input" name="drive" maxlength="20">') + K.ui.field('Category', '<select class="input" name="cat">' + K.ui.opts([['owned', 'Owned'], ['target', 'Acquisition target'], ['dream', 'Wishlist']], 'owned') + '</select>') + '</div>' +
          K.ui.field('Target price (for targets)', '<input class="input" type="number" name="price" min="0" step="100">') + '<div class="actions"><button class="btn primary" type="submit">Add vehicle</button></div><p class="kmeta">Vehicles added here are saved in this browser. To make one permanent on the website, add it to garage-data.js.</p></form>';
        $('[data-nv]', d).addEventListener('submit', function (e) {
          e.preventDefault(); var f = this; if (!clean(f.make.value) || !clean(f.model.value)) return;
          var specs = {}; if (f.engine.value) specs.Engine = clean(f.engine.value, 60); if (f.output.value) specs.Output = clean(f.output.value, 40); if (f.gear.value) specs.Gearbox = clean(f.gear.value, 40); if (f.drive.value) specs.Drive = clean(f.drive.value, 20);
          var nv = { id: 'v-' + uid(), category: f.cat.value, status: f.cat.value === 'owned' ? 'operational' : '', year: clean(f.year.value, 9), make: clean(f.make.value, 30), model: clean(f.model.value, 40), trim: clean(f.trim.value, 60), body: 'sedan', specs: specs, price: +f.price.value || 0, needs: [] };
          K.garage.raw.custom.push(nv); K.garage.save(); K.log('garage', 'Added ' + nv.year + ' ' + nv.make + ' ' + nv.model, 'garage', nv.id); sel = nv.id; tab = 0; drawList(); drawD();
        });
      });
      body._pick = function (id) { if (id) { sel = id; tab = 0; } drawList(); drawD(); };
      drawList(); drawD();
      lifetime(body, 'garage', drawList); lifetime(body, 'finance', function () { if (sel && sel !== '#cmp') { var c = K.garage.get(sel); if (c && (tab === 4 || c.category !== 'owned')) drawD(); } });
    } });

  /* ---------- Projects ---------- */
  var PST = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];
  app({ id: 'projects', title: 'Projects', file: 'projects.hub', icon: 'projects', w: 920, h: 620, flush: true, dock: true, desk: true, cat: 'Productivity', keys: 'builds work kanban board milestones timeline gantt tasks project manager engineering esp32 electronics',
    onArg: function (body, arg) { if (body._pick) body._pick(arg); },
    render: function (body, arg) {
      var sel = arg || null, tab = 0, fcat = '', editTask = null;
      body.innerHTML = '<div class="ksplit wide"><aside class="kside"><div class="ktool"><select class="input small" data-fc aria-label="Category"><option value="">All projects</option>' + K.ui.opts(Object.keys(K.proj.CATS).map(function (k) { return [k, K.proj.CATS[k]]; }), '') + '</select><button class="btn small primary" type="button" data-new>New</button></div><nav class="knav" data-list></nav></aside><section class="kdetail" data-d></section></div>';
      var listEl = $('[data-list]', body), d = $('[data-d]', body);
      $('[data-fc]', body).addEventListener('change', function () { fcat = this.value; drawList(); });
      function drawList() {
        var ps = K.proj.list().filter(function (p) { return !fcat || p.cat === fcat; }), grp = { active: [], other: [], done: [] };
        ps.forEach(function (p) { (p.status === 'done' ? grp.done : p.status === 'active' ? grp.active : grp.other).push(p); });
        listEl.innerHTML = [['Active', grp.active], ['Planned & paused', grp.other], ['Done', grp.done]].filter(function (g) { return g[1].length; }).map(function (g) {
          return '<h4 class="ksub">' + g[0] + '</h4><ul>' + g[1].map(function (p) { var pc = K.proj.progress(p); return '<li><button type="button" data-p="' + esc(p.id) + '" aria-current="' + (p.id === sel) + '"><span class="pdot p-' + esc(p.prio || 'normal') + '"></span><span class="kgrow"><b>' + esc(p.name) + '</b><small>' + esc((K.proj.CATS[p.cat] || '') + ' · ' + pc + '%') + '</small>' + K.ui.bar(pc, pc === 100 ? 'ok' : '') + '</span></button></li>'; }).join('') + '</ul>';
        }).join('') || '<p class="kmeta kpad">No projects in this category.</p>';
        $$('[data-p]', listEl).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.p; tab = 0; editTask = null; drawList(); drawD(); }); });
      }
      function dashboard() {
        var ps = K.proj.list(), act = ps.filter(function (p) { return p.status === 'active'; }), tasksAll = [];
        ps.forEach(function (p) { p.m.tasks.forEach(function (t) { if (t.status !== 'done') tasksAll.push({ p: p, t: t }); }); });
        var dueSoon = tasksAll.filter(function (x) { return x.t.due; }).sort(function (a, b) { return a.t.due < b.t.due ? -1 : 1; }).slice(0, 8);
        d.innerHTML = '<div class="kpad"><h3>Projects</h3><div class="kstats"><div><small>Active</small><b>' + act.length + '</b></div><div><small>Open tasks</small><b>' + tasksAll.length + '</b></div><div><small>Done</small><b>' + ps.filter(function (p) { return p.status === 'done'; }).length + '</b></div><div><small>Spent on projects</small><b>' + kfmt(ps.reduce(function (a, p) { return a + K.proj.spent(p.id); }, 0)) + '</b></div></div>' +
          '<h4 class="ksub">Progress</h4><ul class="kcat">' + ps.map(function (p) { var pc = K.proj.progress(p); return '<li><button class="linkbtn" type="button" data-p2="' + esc(p.id) + '">' + esc(p.name) + '</button><b>' + pc + '%</b>' + K.ui.bar(pc, pc === 100 ? 'ok' : '') + '</li>'; }).join('') + '</ul>' +
          '<h4 class="ksub">Coming up</h4>' + (dueSoon.length ? '<ul class="klist">' + dueSoon.map(function (x) { return '<li class="krow"><span class="pdot p-' + esc(x.t.prio || 'normal') + '"></span><div class="kgrow"><b>' + esc(x.t.text) + '</b><small>' + esc(x.p.name + ' · ' + dueLabel(x.t.due)) + '</small></div></li>'; }).join('') + '</ul>' : empty('No dated tasks. Give tasks a due date to see them here and on the calendar.')) + '</div>';
        $$('[data-p2]', d).forEach(function (b) { b.addEventListener('click', function () { sel = b.dataset.p2; tab = 0; drawList(); drawD(); }); });
      }
      function drawD() {
        var p = sel ? K.proj.get(sel) : null; if (!p) return dashboard();
        var TABS = ['Overview', 'Board', 'List', 'Timeline', 'Budget', 'Notes', 'Files', 'Activity'];
        if (p.cat === 'electronics') TABS.splice(5, 0, 'Parts');
        tab = Math.min(tab, TABS.length - 1);
        d.innerHTML = '<header class="kveh-h"><div class="kgrow"><small class="kmeta">' + esc(p.code + ' · ' + (K.proj.CATS[p.cat] || '')) + '</small><h3>' + esc(p.name) + '</h3></div><span class="kpill ' + (p.status === 'done' ? 'ok' : p.status === 'active' ? 'acc' : '') + '">' + esc(p.status) + '</span></header>' +
          '<div class="ktool sub"><div class="seg" role="tablist">' + TABS.map(function (n, i) { return '<button type="button" role="tab" aria-selected="' + (i === tab) + '" data-pt="' + i + '">' + n + '</button>'; }).join('') + '</div></div><div class="kpad" data-pv></div>';
        $$('[data-pt]', d).forEach(function (b) { b.addEventListener('click', function () { tab = +b.dataset.pt; editTask = null; drawD(); }); });
        var v = $('[data-pv]', d), m = p.m, name = TABS[tab];
        function save(what) { if (what) { K.proj.note(p.id, what); } K.proj.save(); }
        if (name === 'Overview') {
          var pc = K.proj.progress(p), open = m.tasks.filter(function (t) { return t.status !== 'done'; }).length;
          v.innerHTML = '<div class="kprog"><div class="kring" style="--p:' + pc + '"><b>' + pc + '%</b></div><div class="kgrow"><p>' + esc(p.summary || 'No summary yet.') + '</p><p class="kmeta">' + (m.milestones || []).filter(function (x) { return x.done; }).length + '/' + (m.milestones || []).length + ' milestones · ' + open + ' open tasks' + (p.page ? ' · <a href="' + esc(p.page) + '">write-up page ↗</a>' : '') + '</p></div></div>' +
            '<form class="kform" data-meta><div class="k3">' + K.ui.field('Status', '<select class="input" name="status">' + K.ui.opts([['active', 'Active'], ['planned', 'Planned'], ['paused', 'Paused'], ['done', 'Done']], p.status) + '</select>') + K.ui.field('Priority', '<select class="input" name="prio">' + K.ui.opts(PRIO, p.prio || 'normal') + '</select>') + K.ui.field('Category', '<select class="input" name="cat">' + K.ui.opts(Object.keys(K.proj.CATS).map(function (k) { return [k, K.proj.CATS[k]]; }), p.cat) + '</select>') + '</div>' +
            '<div class="k3">' + K.ui.field('Deadline', '<input class="input" type="date" name="due" value="' + esc(p.due || '') + '">') + (p.cat === 'automotive' ? K.ui.field('Vehicle', '<select class="input" name="vehicle">' + K.ui.vehicleOpts(p.vehicle || m.vehicle || '') + '</select>') : '') + '</div>' +
            (p.builtin ? '' : K.ui.field('Summary', '<textarea class="input" name="summary" rows="2" maxlength="240">' + esc(p.summary || '') + '</textarea>')) + '</form>' +
            '<h4 class="ksub">Milestones</h4><ul class="kmiles">' + (m.milestones || []).map(function (x, i) { return '<li><label class="kcheck"><input type="checkbox" data-mi="' + i + '"' + (x.done ? ' checked' : '') + '><span></span></label><span class="kgrow' + (x.done ? ' done' : '') + '">' + esc(x.title) + '</span><input class="input small" type="date" data-md="' + i + '" value="' + esc(x.due || '') + '" aria-label="Due date for ' + esc(x.title) + '"><button class="icon-btn" type="button" data-mx="' + i + '" aria-label="Remove milestone">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' +
            '<form class="kadd" data-ma><input class="input" name="t" maxlength="60" placeholder="Add a milestone" aria-label="Milestone"><button class="btn small" type="submit">Add</button></form>' +
            (p.builtin ? '' : '<p><button class="btn small danger" type="button" data-pdel>Delete project</button></p>');
          $('[data-meta]', v).addEventListener('change', function () { var f = this, patch = { status: f.status.value, prio: f.prio.value, cat: f.cat.value, due: f.due.value }; if (f.vehicle) { patch.vehicle = f.vehicle.value; m.vehicle = f.vehicle.value; } if (f.summary) patch.summary = clean(f.summary.value, 240); var was = p.status; K.proj.update(p.id, patch); if (was !== patch.status) { K.proj.note(p.id, 'Status → ' + patch.status); K.log('projects', p.name + ': ' + patch.status, 'projects', p.id); if (patch.status === 'done') notify('Project complete', p.name, 'star', 'projects'); } K.proj.save(); drawList(); drawD(); });
          $$('[data-mi]', v).forEach(function (c) { c.addEventListener('change', function () { var x = m.milestones[+c.dataset.mi]; x.done = c.checked; if (c.checked) { save('Milestone done: ' + x.title); K.log('projects', p.name + ' · milestone: ' + x.title, 'flag', p.id); } else save(); drawList(); drawD(); }); });
          $$('[data-md]', v).forEach(function (c) { c.addEventListener('change', function () { m.milestones[+c.dataset.md].due = c.value; save(); }); });
          $$('[data-mx]', v).forEach(function (b) { b.addEventListener('click', function () { m.milestones.splice(+b.dataset.mx, 1); save(); drawList(); drawD(); }); });
          $('[data-ma]', v).addEventListener('submit', function (e) { e.preventDefault(); var t2 = clean(this.t.value, 60); if (!t2) return; m.milestones.push({ id: uid(), title: t2, done: false, due: '' }); save('Milestone added: ' + t2); drawD(); });
          var pd = $('[data-pdel]', v); if (pd) K.ui.confirmBtn(pd, 'Click again to delete', function () { K.proj.remove(p.id); sel = null; drawList(); drawD(); });
        } else if (name === 'Board' || name === 'List') {
          var addF = '<form class="kadd wrap" data-ta><input class="input" name="text" maxlength="120" placeholder="Add a task" aria-label="Task" required><select class="input" name="prio" aria-label="Priority">' + K.ui.opts(PRIO, 'normal') + '</select><input class="input" type="date" name="due" aria-label="Due"><button class="btn primary" type="submit">Add</button></form>';
          if (name === 'Board') {
            v.innerHTML = addF + '<div class="kboard">' + PST.map(function (s) { var ts = m.tasks.filter(function (t) { return t.status === s[0]; }); return '<section class="kcol" data-col="' + s[0] + '"><h4>' + s[1] + ' <small>' + ts.length + '</small></h4>' + ts.map(function (t) { var bl = K.proj.blocked(m, t); return '<article class="kcard' + (bl ? ' blocked' : '') + '" draggable="true" data-t="' + t.id + '" tabindex="0"><span class="pdot p-' + esc(t.prio || 'normal') + '"></span><b>' + esc(t.text) + '</b><small>' + [t.due ? dueLabel(t.due) : '', bl ? '🔒 waiting on ' + (t.deps || []).length : '', t.est ? t.est + 'h' : ''].filter(Boolean).join(' · ') + '</small></article>'; }).join('') + '</section>'; }).join('') + '</div><div data-ed></div>';
            $$('[data-t]', v).forEach(function (c) {
              c.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/ksan-task', c.dataset.t); c.classList.add('dragging'); });
              c.addEventListener('dragend', function () { c.classList.remove('dragging'); });
              c.addEventListener('click', function () { editTask = c.dataset.t; editor(); });
              c.addEventListener('keydown', function (e) { var t = m.tasks.filter(function (x) { return x.id === c.dataset.t; })[0], i = PST.map(function (s) { return s[0]; }).indexOf(t.status); if (e.key === 'ArrowRight' && i < 2) { e.preventDefault(); moveTask(t, PST[i + 1][0]); } else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); moveTask(t, PST[i - 1][0]); } else if (e.key === 'Enter') c.click(); });
            });
            $$('[data-col]', v).forEach(function (col) {
              col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('drop'); });
              col.addEventListener('dragleave', function (e) { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
              col.addEventListener('drop', function (e) { e.preventDefault(); col.classList.remove('drop'); var id = e.dataTransfer.getData('text/ksan-task'), t = m.tasks.filter(function (x) { return x.id === id; })[0]; if (t) moveTask(t, col.dataset.col); });
            });
          } else {
            v.innerHTML = addF + (m.tasks.length ? '<table class="ktable"><thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due</th><th>Depends on</th><th></th></tr></thead><tbody>' + m.tasks.map(function (t) { return '<tr class="' + (t.status === 'done' ? 'done' : '') + '"><td><button class="linkbtn" type="button" data-et="' + t.id + '">' + esc(t.text) + '</button></td><td><select class="input small" data-ts="' + t.id + '" aria-label="Status">' + K.ui.opts(PST, t.status) + '</select></td><td>' + esc(t.prio || 'normal') + '</td><td>' + esc(t.due ? dueLabel(t.due) : '') + '</td><td>' + esc((t.deps || []).map(function (id) { var x = m.tasks.filter(function (y) { return y.id === id; })[0]; return x ? x.text : ''; }).filter(Boolean).join(', ')) + '</td><td><button class="icon-btn" type="button" data-tx="' + t.id + '" aria-label="Delete task">' + icon('trash') + '</button></td></tr>'; }).join('') + '</tbody></table>' : empty('No tasks yet.')) + '<div data-ed></div>';
            $$('[data-ts]', v).forEach(function (s) { s.addEventListener('change', function () { moveTask(m.tasks.filter(function (x) { return x.id === s.dataset.ts; })[0], s.value); }); });
            $$('[data-et]', v).forEach(function (b) { b.addEventListener('click', function () { editTask = b.dataset.et; editor(); }); });
            $$('[data-tx]', v).forEach(function (b) { b.addEventListener('click', function () { m.tasks = m.tasks.filter(function (x) { return x.id !== b.dataset.tx; }); m.tasks.forEach(function (x) { x.deps = (x.deps || []).filter(function (dd) { return dd !== b.dataset.tx; }); }); save(); drawD(); }); });
          }
          $('[data-ta]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, t2 = clean(f.text.value, 120); if (!t2) return; m.tasks.push({ id: uid(), text: t2, status: 'todo', prio: f.prio.value, due: f.due.value, deps: [], created: Date.now() }); save('Task added: ' + t2); drawList(); drawD(); $('[data-ta] [name=text]', v).focus(); });
          if (editTask) editor();
        } else if (name === 'Timeline') {
          var pts = []; (m.milestones || []).forEach(function (x) { if (x.due) pts.push({ d: x.due, t: x.title, k: 'm', done: x.done }); }); m.tasks.forEach(function (t) { if (t.due) pts.push({ d: t.due, t: t.text, k: 't', done: t.status === 'done' }); }); if (p.due) pts.push({ d: p.due, t: 'Deadline', k: 'dl' });
          if (!pts.length) { v.innerHTML = empty('Give milestones (on Overview) or tasks a date to build a timeline.'); }
          else {
            pts.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
            var a0 = parseDay(pts[0].d < today() ? pts[0].d : today()), a1 = parseDay(pts[pts.length - 1].d > today() ? pts[pts.length - 1].d : today()); a0.setDate(a0.getDate() - 3); a1.setDate(a1.getDate() + 3);
            var span = Math.max(1, a1 - a0), x = function (ds) { return (100 * (parseDay(ds) - a0) / span).toFixed(2); };
            var months = [], mm = new Date(a0.getFullYear(), a0.getMonth() + 1, 1); while (mm < a1) { months.push(mm); mm = new Date(mm.getFullYear(), mm.getMonth() + 1, 1); }
            v.innerHTML = '<div class="ktl"><div class="ktl-axis">' + months.map(function (mo) { return '<span style="left:' + x(ymd(mo)) + '%">' + MONTHS[mo.getMonth()].slice(0, 3) + '</span>'; }).join('') + '<i class="ktl-now" style="left:' + x(today()) + '%" title="Today"></i></div>' +
              '<ol class="ktl-rows">' + pts.map(function (pt) { return '<li class="' + pt.k + (pt.done ? ' done' : '') + '"><span class="ktl-mark" style="left:' + x(pt.d) + '%"></span><span class="ktl-lab" style="left:' + x(pt.d) + '%">' + esc(pt.t) + ' <small>' + esc(pt.d) + '</small></span></li>'; }).join('') + '</ol></div>' +
              '<p class="kmeta"><span class="kkey m"></span> milestone <span class="kkey t"></span> task <span class="kkey dl"></span> deadline · the line marks today.</p>';
          }
        } else if (name === 'Budget') {
          var spent = K.proj.spent(p.id), sp = K.fin.forProject(p.id).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          v.innerHTML = '<div class="kstats"><div><small>Budget</small><b>' + (m.budget ? kfmt(m.budget) : '—') + '</b></div><div><small>Spent</small><b class="' + (m.budget && spent > m.budget ? 'k-bad' : '') + '">' + kfmt(spent) + '</b></div><div><small>Left</small><b>' + (m.budget ? kfmt(m.budget - spent) : '—') + '</b></div></div>' + (m.budget ? K.ui.bar(100 * spent / m.budget, spent > m.budget ? 'bad' : '') : '') +
            '<form class="kadd" data-bud><label class="kmeta">Budget <input class="input small" type="number" name="b" min="0" step="10" value="' + esc(m.budget || '') + '" aria-label="Project budget"></label><button class="btn small" type="submit">Set</button></form>' +
            '<form class="kadd wrap" data-pex><input class="input" type="number" name="amount" step="0.01" min="0.01" placeholder="Amount" aria-label="Amount" required><select class="input" name="cat" aria-label="Category">' + K.ui.opts(K.fin.CATS, p.cat === 'electronics' ? 'Electronics' : p.cat === 'automotive' ? 'Parts' : 'Other') + '</select><input class="input" name="note" maxlength="80" placeholder="What for?" aria-label="Note"><button class="btn primary" type="submit">Add expense</button></form>' +
            (sp.length ? '<table class="ktable"><tbody>' + sp.map(function (s) { return '<tr><td>' + esc(s.date) + '</td><td>' + esc(s.cat) + '</td><td>' + esc(s.note || '') + '</td><td class="r">' + kfmt(s.amount) + '</td></tr>'; }).join('') + '</tbody></table>' : empty('No expenses linked. Expenses added here also appear in Finance.'));
          $('[data-bud]', v).addEventListener('submit', function (e) { e.preventDefault(); m.budget = Math.max(0, +this.b.value || 0); save('Budget set to ' + kfmt(m.budget)); drawD(); });
          $('[data-pex]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this; if (!K.fin.addExpense({ amount: f.amount.value, cat: f.cat.value, note: (clean(f.note.value, 60) || 'Project expense') + ' · ' + p.name, project: p.id, vehicle: p.vehicle || m.vehicle || '' })) return; save('Expense ' + kfmt(+f.amount.value)); if (m.budget && K.proj.spent(p.id) > m.budget) notify('Project over budget', p.name, 'projects', 'projects'); drawD(); });
        } else if (name === 'Parts') {
          v.innerHTML = '<form class="kadd wrap" data-bom><input class="input" name="name" maxlength="60" placeholder="Component, e.g. ESP32-WROOM" aria-label="Component" required><input class="input" name="ref" maxlength="20" placeholder="Ref, e.g. U1" aria-label="Reference"><input class="input" type="number" name="qty" min="1" value="1" aria-label="Quantity"><input class="input" type="number" name="cost" min="0" step="0.01" placeholder="Unit cost" aria-label="Unit cost"><button class="btn primary" type="submit">Add</button></form>' +
            (m.parts.length ? '<table class="ktable"><thead><tr><th>Component</th><th>Ref</th><th>Qty</th><th class="r">Cost</th><th>Have it</th><th></th></tr></thead><tbody>' + m.parts.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.ref || '') + '</td><td>' + x.qty + '</td><td class="r">' + (x.cost ? kfmt(x.cost * x.qty) : '') + '</td><td><input type="checkbox" data-have="' + x.id + '"' + (x.have ? ' checked' : '') + ' aria-label="Have ' + esc(x.name) + '"></td><td><button class="icon-btn" type="button" data-bx="' + x.id + '" aria-label="Delete">' + icon('trash') + '</button></td></tr>'; }).join('') + '</tbody></table><p class="kmeta">' + m.parts.filter(function (x) { return x.have; }).length + '/' + m.parts.length + ' in hand · BOM total ' + kfmt(m.parts.reduce(function (a, x) { return a + (x.cost || 0) * x.qty; }, 0)) + '</p>' : empty('Bill of materials is empty.'));
          $('[data-bom]', v).addEventListener('submit', function (e) { e.preventDefault(); var f = this, n = clean(f.name.value, 60); if (!n) return; m.parts.push({ id: uid(), name: n, ref: clean(f.ref.value, 20), qty: Math.max(1, +f.qty.value || 1), cost: +f.cost.value || 0, have: false }); save(); drawD(); });
          $$('[data-have]', v).forEach(function (c) { c.addEventListener('change', function () { m.parts.forEach(function (x) { if (x.id === c.dataset.have) x.have = c.checked; }); save(); drawD(); }); });
          $$('[data-bx]', v).forEach(function (b) { b.addEventListener('click', function () { m.parts = m.parts.filter(function (x) { return x.id !== b.dataset.bx; }); save(); drawD(); }); });
        } else if (name === 'Notes') {
          var nt = null;
          v.innerHTML = '<div class="ktool sub"><span class="kmeta kgrow" data-ns>Autosaves · Markdown supported</span><button class="btn small" type="button" data-np aria-pressed="false">Preview</button></div><textarea class="input knotes-ta" data-nb rows="16" aria-label="Project notes">' + esc(m.notes || '') + '</textarea><div class="kdoc" data-nprev hidden></div>';
          $('[data-nb]', v).addEventListener('input', function () { var ta = this; $('[data-ns]', v).textContent = 'Saving…'; clearTimeout(nt); nt = setTimeout(function () { m.notes = ta.value.slice(0, 50000); K.proj.save(); $('[data-ns]', v).textContent = 'Saved'; }, 500); });
          $('[data-np]', v).addEventListener('click', function () { var on2 = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on2); $('[data-nprev]', v).hidden = !on2; $('[data-nb]', v).hidden = on2; if (on2) $('[data-nprev]', v).innerHTML = K.md($('[data-nb]', v).value); });
        } else if (name === 'Files') {
          var dir = K.fs.HOME + '/documents/projects/' + slug(p.name), has = K.fs.exists(dir), fl = has ? K.fs.list(dir) || [] : [];
          v.innerHTML = '<p class="kmeta">Project folder: <code>' + esc(dir.replace(K.fs.HOME, '~')) + '</code></p><div class="actions"><button class="btn small" type="button" data-mkdir>' + (has ? 'Open folder in Files' : 'Create project folder') + '</button>' + (has ? '<button class="btn small" type="button" data-newdoc>New document</button><button class="btn small" type="button" data-attach>Attach files…</button><input type="file" multiple hidden data-af>' : '') + '</div>' +
            (fl.length ? '<ul class="klist">' + fl.map(function (st) { return '<li class="krow">' + icon(ficon(st)) + '<div class="kgrow"><b>' + esc(st.name) + '</b><small>' + kindOf(st) + ' · ' + (st.type === 'dir' ? st.size + ' items' : bytes(st.size)) + '</small></div><button class="btn small" type="button" data-of="' + esc(st.path) + '">Open</button></li>'; }).join('') + '</ul>' : has ? empty('No files yet. Drop documents, datasheets or photos here.') : '');
          $('[data-mkdir]', v).addEventListener('click', function () { if (!has) { var acc = K.fs.HOME + '/documents'; ['projects', slug(p.name)].forEach(function (s) { acc += '/' + s; if (!K.fs.exists(acc)) K.fs.mkdir(acc); }); save('Project folder created'); drawD(); } else openApp('files', dir); });
          var nd = $('[data-newdoc]', v); if (nd) nd.addEventListener('click', function () { var fp = K.fs.unique(dir, 'notes.md'); K.fs.write(fp, '# ' + p.name + '\n\n'); openApp('editor', fp); drawD(); });
          var at = $('[data-attach]', v); if (at) { var af = $('[data-af]', v); at.addEventListener('click', function () { af.click(); }); af.addEventListener('change', function () { K.fs.importFiles(af.files, dir).then(function (ps) { save(ps.length + ' file(s) attached'); drawD(); }); }); }
          $$('[data-of]', v).forEach(function (b) { b.addEventListener('click', function () { K.fs.open(b.dataset.of); }); });
          if (has) { v.addEventListener('dragover', function (e) { e.preventDefault(); }); v.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files.length) K.fs.importFiles(e.dataTransfer.files, dir).then(function () { drawD(); }); }); }
        } else {
          v.innerHTML = m.log.length ? '<ul class="ktimeline">' + m.log.map(function (l) { var dt = new Date(l.t); return '<li><time>' + esc(ymd(dt) + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes())) + '</time><span>' + esc(l.text) + '</span></li>'; }).join('') + '</ul>' : empty('Project history appears here as you work.');
        }
        function moveTask(t, st) {
          if (st === 'done' && K.proj.blocked(m, t)) { notify('Task is blocked', '“' + t.text + '” waits on tasks that are not done yet.', 'lock'); drawD(); return; }
          var was = t.status; t.status = st; if (st === 'done' && was !== 'done') { t.doneAt = Date.now(); K.log('projects', p.name + ' · done: ' + t.text, 'check', p.id); }
          save(was !== st ? '“' + t.text + '” → ' + st : ''); drawList(); drawD();
        }
        function editor() {
          var t = m.tasks.filter(function (x) { return x.id === editTask; })[0], host = $('[data-ed]', v); if (!t || !host) return;
          host.innerHTML = '<form class="kform boxed" data-te><h4>Edit task</h4>' + K.ui.field('Task', '<input class="input" name="text" maxlength="120" value="' + esc(t.text) + '">') + '<div class="k3">' + K.ui.field('Priority', '<select class="input" name="prio">' + K.ui.opts(PRIO, t.prio || 'normal') + '</select>') + K.ui.field('Due', '<input class="input" type="date" name="due" value="' + esc(t.due || '') + '">') + K.ui.field('Estimate (hours)', '<input class="input" type="number" name="est" min="0" step="0.5" value="' + esc(t.est || '') + '">') + '</div>' +
            '<fieldset class="kdeps"><legend>Depends on</legend>' + (m.tasks.filter(function (x) { return x.id !== t.id; }).map(function (x) { return '<label><input type="checkbox" name="dep" value="' + x.id + '"' + ((t.deps || []).indexOf(x.id) > -1 ? ' checked' : '') + '> ' + esc(x.text) + '</label>'; }).join('') || '<span class="kmeta">No other tasks.</span>') + '</fieldset>' +
            '<div class="actions"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-cx>Close</button><button class="btn danger" type="button" data-dx>Delete</button></div></form>';
          var f = $('[data-te]', host); f.text.focus();
          f.addEventListener('submit', function (e) { e.preventDefault(); var deps = $$('[name=dep]:checked', f).map(function (c) { return c.value; }); if (deps.some(function (dd) { var x = m.tasks.filter(function (y) { return y.id === dd; })[0]; return x && (x.deps || []).indexOf(t.id) > -1; })) { notify('Circular dependency', 'Two tasks can\'t wait on each other.', 'lock'); return; } t.text = clean(f.text.value, 120) || t.text; t.prio = f.prio.value; t.due = f.due.value; t.est = +f.est.value || 0; t.deps = deps; editTask = null; save(); drawD(); });
          $('[data-cx]', f).addEventListener('click', function () { editTask = null; host.innerHTML = ''; });
          $('[data-dx]', f).addEventListener('click', function () { m.tasks = m.tasks.filter(function (x) { return x.id !== t.id; }); m.tasks.forEach(function (x) { x.deps = (x.deps || []).filter(function (dd) { return dd !== t.id; }); }); editTask = null; save(); drawD(); });
        }
      }
      $('[data-new]', body).addEventListener('click', function () {
        sel = null; drawList();
        d.innerHTML = '<form class="kform kpad" data-np><h3>New project</h3>' + K.ui.field('Name', '<input class="input" name="name" maxlength="60" required>') + '<div class="k3">' + K.ui.field('Type', '<select class="input" name="cat">' + K.ui.opts(Object.keys(K.proj.CATS).map(function (k) { return [k, K.proj.CATS[k]]; }), 'engineering') + '</select>') + K.ui.field('Priority', '<select class="input" name="prio">' + K.ui.opts(PRIO, 'normal') + '</select>') + K.ui.field('Deadline', '<input class="input" type="date" name="due">') + '</div>' +
          K.ui.field('Summary', '<textarea class="input" name="summary" rows="3" maxlength="240"></textarea>') + '<p class="kmeta" data-tpl></p><div class="actions"><button class="btn primary" type="submit">Create project</button></div></form>';
        var f = $('[data-np]', d), tpl = function () { $('[data-tpl]', d).textContent = 'Starts with milestones: ' + K.proj.TEMPLATES[f.cat.value].join(' → ') + (f.cat.value === 'electronics' ? ' · includes a parts list' : f.cat.value === 'automotive' ? ' · can link a vehicle' : ''); };
        f.cat.addEventListener('change', tpl); tpl(); f.name.focus();
        f.addEventListener('submit', function (e) { e.preventDefault(); if (!clean(f.name.value)) { f.name.focus(); return; } var p = K.proj.create({ name: f.name.value, cat: f.cat.value, prio: f.prio.value, due: f.due.value, summary: f.summary.value }); sel = p.id; tab = 0; drawList(); drawD(); });
      });
      body._pick = function (id) { sel = id || null; tab = 0; drawList(); drawD(); };
      drawList(); drawD();
      lifetime(body, 'finance', function () { if (tab === 4) drawD(); });
    } });

  /* ---------- Settings ---------- */
  var FONTS = [['geist', 'Geist (default)'], ['system', 'System UI'], ['mono', 'Monospace']];
  app({ id: 'settings', title: 'Settings', file: 'settings.app', icon: 'settings', w: 820, h: 600, flush: true, dock: true, desk: true, cat: 'System', keys: 'preferences theme wallpaper accent widgets weather location dock shortcuts backup privacy storage reset',
    onArg: function (body, arg) { if (body._go) body._go(arg); },
    render: function (body, arg) {
      var SECS = [['appearance', 'Appearance', 'sliders'], ['desktop', 'Desktop', 'grid'], ['widgets', 'Widgets', 'command'], ['notifications', 'Notifications', 'bell'], ['shortcuts', 'Shortcuts', 'keyboard'], ['apps', 'Apps', 'command'], ['storage', 'Storage', 'archive'], ['data', 'Privacy & data', 'shield'], ['weather', 'Weather', 'cloud'], ['about', 'About', 'about']];
      var sec = SECS.some(function (s) { return s[0] === arg; }) ? arg : 'appearance';
      body.innerHTML = '<div class="ksplit"><nav class="kside knav set-nav" aria-label="Settings sections"><ul>' + SECS.map(function (s) { return '<li><button type="button" data-s="' + s[0] + '">' + icon(s[2]) + esc(s[1]) + '</button></li>'; }).join('') + '</ul></nav><section class="kdetail kpad set" data-v></section></div>';
      var v = $('[data-v]', body);
      function sw(k, label, hint) { return '<label class="switch"><input type="checkbox" data-set="' + k + '"' + (S[k] ? ' checked' : '') + '><span></span>' + esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>'; }
      function seg(k, list, cur, lab) { return '<div class="seg" role="radiogroup" aria-label="' + esc(lab) + '">' + list.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (String(cur) === String(o[0])) + '" data-seg="' + k + '" data-val="' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; }
      function row(label, ctl) { return '<div class="row"><span>' + esc(label) + '</span>' + ctl + '</div>'; }
      function draw() {
        $$('[data-s]', body).forEach(function (b) { b.setAttribute('aria-current', b.dataset.s === sec ? 'true' : 'false'); });
        var h = '';
        if (sec === 'appearance') {
          h = '<h3>Appearance</h3>' + row('Theme', seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], html.dataset.theme && localStorage.getItem('archive-theme') ? html.dataset.theme : 'auto', 'Theme')) +
            row('Accent', '<div class="swatches" role="radiogroup" aria-label="Accent colour">' + ACCENTS.map(function (a) { return '<button type="button" role="radio" aria-checked="' + (S.accent === a[0]) + '" data-accent-set="' + a[0] + '" style="--sw:' + a[1] + '" title="' + esc(a[2]) + '" aria-label="' + esc(a[2]) + '"></button>'; }).join('') + '</div>') +
            '<div class="row col"><span>Wallpaper</span><div class="walls" role="radiogroup" aria-label="Wallpaper">' + WALLS.map(function (w) { return '<button type="button" role="radio" aria-checked="' + (S.wallpaper === w[0]) + '" data-wall-set="' + w[0] + '" class="wall-' + w[0] + '"><span>' + esc(w[1]) + '</span></button>'; }).join('') + '</div></div>' +
            row('Font', seg('font', FONTS, S.font || 'geist', 'Font')) + row('Text size', seg('scale', [['90', 'Small'], ['100', 'Default'], ['110', 'Large'], ['120', 'Larger']], S.scale || '100', 'Text size')) +
            row('Window corners', seg('corners', [['round', 'Rounded'], ['square', 'Square']], S.corners || 'round', 'Window corners')) +
            sw('glass', 'Translucent panels', 'Frosted dock, menus and panels') + row('Animations', seg('motion', [['auto', 'Follow system'], ['reduce', 'Reduce']], S.motion, 'Animations'));
        } else if (sec === 'desktop') {
          h = '<h3>Desktop</h3>' + row('Dock position', seg('dockPos', [['bottom', 'Bottom'], ['left', 'Left']], S.dockPos || 'bottom', 'Dock position')) + sw('dockHide', 'Auto-hide the dock', 'Shows when you move to the edge') +
            sw('bigClock', 'Large desktop clock') + sw('icons', 'Desktop icons') + sw('plane', 'Paper plane follows the cursor') + sw('clock24', '24-hour clock') + sw('idleLock', 'Lock after 10 minutes idle') + sw('openTerm', 'Open the terminal at startup') +
            '<h4 class="ksub">Workspace layouts</h4><p class="kmeta">Save which apps are open on workspace ' + curWs + ' and where, then bring the whole layout back later.</p><div class="actions"><button class="btn" type="button" data-lsave>Save layout for workspace ' + curWs + '</button>' + ((S.layouts || {})[curWs] ? '<button class="btn" type="button" data-lload>Restore saved layout (' + S.layouts[curWs].length + ' apps)</button><button class="btn small" type="button" data-lclr>Forget</button>' : '') + '</div>';
        } else if (sec === 'widgets') {
          var order = widgetOrder();
          h = '<h3>Widgets</h3><p class="kmeta">Turn widgets on and off and set their order. You can also drag them by their title on the desktop.</p><ul class="kwlist">' + order.map(function (o, i) { var wd = WIDGETS[o.id]; return wd ? '<li><label class="switch"><input type="checkbox" data-wtoggle="' + o.id + '"' + (o.on ? ' checked' : '') + '><span></span>' + icon(wd.icon) + esc(wd.title) + '</label><span class="kgrow"></span><button class="icon-btn" type="button" data-wup="' + i + '" aria-label="Move ' + esc(wd.title) + ' up">' + icon('up') + '</button><button class="icon-btn" type="button" data-wdn="' + i + '" aria-label="Move ' + esc(wd.title) + ' down">' + icon('down') + '</button></li>' : ''; }).join('') + '</ul>';
        } else if (sec === 'notifications') {
          h = '<h3>Notifications</h3>' + sw('dnd', 'Do Not Disturb', 'Notifications still collect in the centre, silently') +
            '<h4 class="ksub">Mute apps</h4><div class="kchips">' + Object.keys(APPS).filter(function (k) { return !APPS[k].hidden && ['tasks', 'finance', 'garage', 'projects', 'clock', 'focus', 'music'].indexOf(k) > -1; }).map(function (k) { return '<label class="kchip"><input type="checkbox" data-mute="' + k + '"' + ((S.muted || []).indexOf(k) > -1 ? ' checked' : '') + '>' + icon(APPS[k].icon) + esc(APPS[k].title) + '</label>'; }).join('') + '</div>' +
            '<p class="kmeta">' + notifs.length + ' notifications stored. Reminders and alarms only ring while KSAN is open in a tab or as an installed app.</p><div class="actions"><button class="btn" type="button" data-nclr>Clear notifications</button><button class="btn" type="button" data-ntest>Send a test notification</button></div>';
        } else if (sec === 'shortcuts') {
          var KS = S.keys || [];
          h = '<h3>Keyboard shortcuts</h3><h4 class="ksub">Your shortcuts</h4>' + (KS.length ? '<ul class="klist">' + KS.map(function (k, i) { return '<li class="krow"><kbd>' + esc(k.combo) + '</kbd><div class="kgrow">Open ' + esc(APPS[k.app] ? APPS[k.app].title : k.app) + '</div><button class="icon-btn" type="button" data-kx="' + i + '" aria-label="Remove shortcut">' + icon('trash') + '</button></li>'; }).join('') + '</ul>' : '<p class="kmeta">None yet.</p>') +
            '<form class="kadd" data-kf><input class="input" data-cap placeholder="Click, then press keys" readonly aria-label="Shortcut keys" required><select class="input" name="app" aria-label="App">' + K.ui.opts(Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).sort().map(function (k) { return [k, APPS[k].title]; }), 'tasks') + '</select><button class="btn primary" type="submit">Add</button></form><p class="kmeta">Use Alt or Ctrl + Alt with a letter or number, e.g. Alt+Shift+T.</p>' +
            '<h4 class="ksub">Built in</h4><dl class="kdl">' + [['Ctrl K  or  /', 'Search everything'], ['Alt Space', 'Start / all apps'], ['F3', 'Window overview'], ['Alt `', 'Switch windows'], ['Ctrl Alt ← →  / 1–4', 'Workspaces'], ['Ctrl Alt L', 'Lock'], ['Alt Shift N', 'New quick note'], ['Ctrl Alt Q', 'Quick settings'], ['Esc', 'Close the front window'], ['?', 'Shortcut sheet']].map(function (k) { return '<dt><kbd>' + esc(k[0]) + '</kbd></dt><dd>' + esc(k[1]) + '</dd>'; }).join('') + '</dl>';
        } else if (sec === 'apps') {
          var dockOn = S.dockApps || DOCK;
          h = '<h3>Apps</h3><p class="kmeta">Pick what sits in the dock, and which app opens each file type.</p><table class="ktable"><thead><tr><th>App</th><th>Category</th><th>In dock</th><th></th></tr></thead><tbody>' + Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).sort(function (a, b) { return APPS[a].title.localeCompare(APPS[b].title); }).map(function (k) { return '<tr><td>' + icon(APPS[k].icon) + ' ' + esc(APPS[k].title) + '</td><td>' + esc(APPS[k].cat || 'Apps') + '</td><td><input type="checkbox" data-dock="' + k + '"' + (dockOn.indexOf(k) > -1 ? ' checked' : '') + ' aria-label="Show ' + esc(APPS[k].title) + ' in the dock"></td><td><button class="btn small" type="button" data-open-app="' + k + '">Open</button></td></tr>'; }).join('') + '</tbody></table>' +
            '<h4 class="ksub">Default apps</h4>' + row('Markdown files', seg('openMd', [['editor', 'Text Editor'], ['viewer', 'Document Viewer']], S.openMd || 'viewer', 'Markdown opens in')) + row('Images', seg('openImg', [['photos', 'Photos'], ['viewer', 'Document Viewer']], S.openImg || 'photos', 'Images open in'));
        } else if (sec === 'storage') {
          h = '<h3>Storage</h3><div data-store><p class="kmeta">Measuring…</p></div><div class="actions"><button class="btn" type="button" data-trash>Empty trash (' + K.fs.trash().length + ')</button><button class="btn" type="button" data-actclr>Clear activity timeline</button><button class="btn" type="button" data-clipclr>Clear clipboard history</button></div>';
        } else if (sec === 'data') {
          h = '<h3>Privacy & data</h3><p class="muted">Everything you create in KSAN stays in this browser on this device: records in local storage, imported files and backups in IndexedDB. Nothing is sent anywhere except the optional weather lookup.</p>' +
            '<p class="kmeta">The sign-in screen is a front door, not a vault: anyone with access to this device and browser can read local data. For real protection, use your device lock and put the site behind proper access control.</p>' +
            sw('clipOff', 'Pause clipboard history') +
            '<h4 class="ksub">Backups</h4><p class="kmeta">KSAN takes an automatic snapshot every day and before upgrades, imports and restores (last 12 kept).</p><div class="actions"><button class="btn primary" type="button" data-snap>Back up now</button><button class="btn" type="button" data-exp>Export everything</button><button class="btn" type="button" data-expf>Export with files</button><button class="btn" type="button" data-imp>Import a backup…</button><input type="file" accept=".json,application/json" hidden data-impf></div><ul class="klist" data-snaps><li class="kmeta">Loading snapshots…</li></ul>' +
            '<h4 class="ksub">Erase</h4><p class="kmeta">Removes every KSAN record and imported file from this browser. A snapshot is taken first.</p><button class="btn danger" type="button" data-wipe>Erase all KSAN data</button>';
        } else if (sec === 'weather') {
          h = '<h3>Weather</h3><p class="muted">' + (S.weather ? 'Showing weather for <b>' + esc(S.weather.name) + '</b>.' : 'No location set. Weather comes from Open-Meteo; nothing else is shared.') + '</p>' +
            '<form class="kadd" data-geo novalidate><input class="input" name="q" maxlength="60" placeholder="Search a city" aria-label="City"><button class="btn" type="submit">Search</button><button class="btn" type="button" data-loc>Use my location</button></form><ul class="geo-list" data-geo-list></ul>' +
            row('Units', seg('units', [['metric', 'Metric'], ['imperial', 'Imperial']], S.units, 'Units')) + (S.weather ? '<button class="btn small" type="button" data-wx-clear>Remove location</button>' : '');
        } else {
          h = '<h3>About KSAN OS</h3><dl class="kdl"><dt>Version</dt><dd>' + esc(K.version) + ' · data schema ' + K.data.schema + '</dd><dt>Apps</dt><dd>' + Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).length + '</dd><dt>Engine</dt><dd>HTML, CSS and plain JavaScript · no frameworks</dd><dt>Storage</dt><dd>localStorage + IndexedDB, on this device only</dd><dt>Offline</dt><dd data-swst>checking…</dd><dt>Browser</dt><dd>' + esc(navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 120)) + '</dd><dt>Uptime</dt><dd>' + esc(uptime()) + '</dd></dl><div class="actions"><button class="btn" type="button" data-open-app="sysmon">System Monitor</button><button class="btn" type="button" data-open-app="readme">Readme</button><a class="btn" href="demo.html">Product demo ↗</a></div>';
        }
        v.innerHTML = h; bind();
      }
      function bind() {
        $$('[data-set]', v).forEach(function (c) { c.addEventListener('change', function () { S[c.dataset.set] = c.checked; saveSettings(); if (c.dataset.set === 'dnd') K.qsSync && K.qsSync(); }); });
        $$('[data-seg]', v).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.seg, val = b.dataset.val; if (k === 'theme') setTheme(val); else { S[k] = val; saveSettings(); if (k === 'units') fetchWeather(true); } draw(); }); });
        $$('[data-accent-set]', v).forEach(function (b) { b.addEventListener('click', function () { S.accent = b.dataset.accentSet; saveSettings(); draw(); }); });
        $$('[data-wall-set]', v).forEach(function (b) { b.addEventListener('click', function () { S.wallpaper = b.dataset.wallSet; saveSettings(); award('decor'); draw(); }); });
        $$('[data-open-app]', v).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.openApp); }); });
        $$('[data-wtoggle]', v).forEach(function (c) { c.addEventListener('change', function () { setWidget(c.dataset.wtoggle, c.checked); }); });
        $$('[data-wup]', v).forEach(function (b) { b.addEventListener('click', function () { moveWidget(+b.dataset.wup, -1); draw(); }); });
        $$('[data-wdn]', v).forEach(function (b) { b.addEventListener('click', function () { moveWidget(+b.dataset.wdn, 1); draw(); }); });
        $$('[data-mute]', v).forEach(function (c) { c.addEventListener('change', function () { var m = (S.muted || []).filter(function (x) { return x !== c.dataset.mute; }); if (c.checked) m.push(c.dataset.mute); S.muted = m; saveSettings(); }); });
        $$('[data-dock]', v).forEach(function (c) { c.addEventListener('change', function () { var l = (S.dockApps || DOCK).filter(function (x) { return x !== c.dataset.dock; }); if (c.checked) l.push(c.dataset.dock); S.dockApps = l; saveSettings(); K.drawDock && K.drawDock(); }); });
        var q;
        if ((q = $('[data-lsave]', v))) q.addEventListener('click', function () { K.layout.save(curWs); draw(); });
        if ((q = $('[data-lload]', v))) q.addEventListener('click', function () { K.layout.restore(curWs); });
        if ((q = $('[data-lclr]', v))) q.addEventListener('click', function () { delete S.layouts[curWs]; saveSettings(); draw(); });
        if ((q = $('[data-nclr]', v))) q.addEventListener('click', function () { notifs = []; store('ksan.notifs', notifs); renderNotifs(); draw(); });
        if ((q = $('[data-ntest]', v))) q.addEventListener('click', function () { notify('Test notification', S.dnd ? 'Do Not Disturb is on, so this arrived silently.' : 'Notifications are working.', 'bell'); });
        if ((q = $('[data-kf]', v))) {
          var cap = $('[data-cap]', v), combo = '';
          cap.addEventListener('keydown', function (e) { e.preventDefault(); if (/^(Shift|Control|Alt|Meta)$/.test(e.key)) return; if (!e.altKey && !(e.ctrlKey && e.altKey)) { cap.value = 'Include Alt'; combo = ''; return; } combo = (e.ctrlKey ? 'Ctrl+' : '') + 'Alt+' + (e.shiftKey ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toUpperCase() : e.key); cap.value = combo; });
          q.addEventListener('submit', function (e) { e.preventDefault(); if (!combo) { cap.focus(); return; } var l = (S.keys || []).filter(function (k) { return k.combo !== combo; }); l.push({ combo: combo, app: this.app.value }); S.keys = l; saveSettings(); draw(); });
        }
        $$('[data-kx]', v).forEach(function (b) { b.addEventListener('click', function () { S.keys.splice(+b.dataset.kx, 1); saveSettings(); draw(); }); });
        if ($('[data-store]', v)) {
          var by = {}; K.data.keys().forEach(function (k) { var o = K.keyOwner(k); by[o] = (by[o] || 0) + (localStorage.getItem(k) || '').length * 2; });
          var u = K.fs.usage(); K.data.estimate().then(function (est) {
            var tot = Object.keys(by).reduce(function (a, k) { return a + by[k]; }, 0), ks = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; });
            $('[data-store]', v).innerHTML = '<div class="kstats"><div><small>Records</small><b>' + bytes(tot) + '</b></div><div><small>Imported files</small><b>' + bytes(u.binary) + '</b></div><div><small>Your files</small><b>' + u.files + '</b></div>' + (est ? '<div><small>Browser quota</small><b>' + bytes(est.quota || 0) + '</b></div>' : '') + '</div>' +
              '<p class="kmeta">Records have about 5 MB available (' + Math.round(100 * tot / 5e6) + '% used).</p>' + K.ui.bar(100 * tot / 5e6, tot > 4e6 ? 'bad' : tot > 3e6 ? 'warn' : '') +
              '<div class="kstack">' + ks.map(function (k, i) { return '<i class="c' + (i % 6) + '" style="width:' + (100 * by[k] / (tot || 1)).toFixed(2) + '%"></i>'; }).join('') + '</div><ul class="klegend">' + ks.map(function (k, i) { return '<li><i class="c' + (i % 6) + '"></i>' + esc(k) + '<b>' + bytes(by[k]) + '</b></li>'; }).join('') + '</ul>';
          });
          $('[data-trash]', v).addEventListener('click', function () { K.fs.emptyTrash().then(draw); });
          K.ui.confirmBtn($('[data-actclr]', v), 'Click again to clear', function () { K.clearActivity(); draw(); });
          $('[data-clipclr]', v).addEventListener('click', function () { K.clip.clear(); draw(); });
        }
        if ($('[data-snaps]', v)) {
          K.data.snapshots().then(function (list) {
            var ul = $('[data-snaps]', v); if (!ul) return;
            ul.innerHTML = list.length ? list.map(function (s) { return '<li class="krow">' + icon('archive') + '<div class="kgrow"><b>' + esc(new Date(s.t).toLocaleString('en-CA')) + '</b><small>' + esc(s.reason) + ' · ' + bytes(s.bytes || 0) + '</small></div><button class="btn small" type="button" data-rest="' + esc(s.id) + '">Restore</button></li>'; }).join('') : '<li class="kmeta">No snapshots yet.</li>';
            $$('[data-rest]', ul).forEach(function (b) { b.addEventListener('click', function () { K.confirm('Restore this snapshot?', 'Your current data is saved as a new snapshot first, then KSAN reloads with the data from ' + new Date(list.filter(function (s) { return s.id === b.dataset.rest; })[0].t).toLocaleString('en-CA') + '.', 'Restore').then(function (ok) { if (ok) K.data.restore(b.dataset.rest).then(function () { location.reload(); }).catch(function (e) { notify('Restore failed', e.message, 'shield'); }); }); }); });
          });
          $('[data-snap]', v).addEventListener('click', function () { var b = this; b.disabled = true; K.data.snapshot('Manual backup').then(function () { notify('Backed up', 'Snapshot saved in this browser.', 'shield'); draw(); }).catch(function (e) { b.disabled = false; notify('Backup failed', e.message, 'shield'); }); });
          $('[data-exp]', v).addEventListener('click', function () { K.data.exportAll(false); });
          $('[data-expf]', v).addEventListener('click', function () { K.data.exportAll(true); });
          var fi = $('[data-impf]', v); $('[data-imp]', v).addEventListener('click', function () { fi.click(); });
          fi.addEventListener('change', function () { var f = fi.files[0]; if (!f) return; f.text().then(function (t) { return K.confirm('Import this backup?', 'Records in the backup replace the matching ones here. A snapshot of your current data is taken first. KSAN reloads afterwards.', 'Import').then(function (ok) { if (ok) return K.data.importAll(t).then(function () { location.reload(); }); }); }).catch(function (e) { notify('Import failed', e.message, 'shield'); }); fi.value = ''; });
          K.ui.confirmBtn($('[data-wipe]', v), 'Click again to erase everything', function () { K.data.wipe().then(function () { location.reload(); }); });
        }
        var geo = $('[data-geo]', v);
        if (geo) {
          var gl = $('[data-geo-list]', v);
          geo.addEventListener('submit', function (e) {
            e.preventDefault(); var qq = clean(geo.q.value, 60); if (qq.length < 2) { gl.innerHTML = '<li class="empty-note">Type at least two letters.</li>'; return; }
            gl.innerHTML = '<li class="empty-note">Searching…</li>';
            geocode(qq).then(function (rs) { gl.innerHTML = rs.map(function (r, i) { return '<li><button type="button" class="btn small" data-g="' + i + '">' + esc(r.name) + '</button></li>'; }).join('') || '<li class="empty-note">No matches.</li>'; $$('[data-g]', gl).forEach(function (b) { b.addEventListener('click', function () { S.weather = rs[+b.dataset.g]; saveSettings(); fetchWeather(true); draw(); }); }); }).catch(function () { gl.innerHTML = '<li class="empty-note">Weather service unreachable right now.</li>'; });
          });
          $('[data-loc]', v).addEventListener('click', function () { useMyLocation(function (err) { if (err) gl.innerHTML = '<li class="empty-note">' + esc(err) + '</li>'; else draw(); }); });
          var wc = $('[data-wx-clear]', v); if (wc) wc.addEventListener('click', function () { S.weather = null; store('ksan.wx', null); wx.data = null; saveSettings(); fetchWeather(); draw(); });
        }
        var sws = $('[data-swst]', v); if (sws) { if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) { sws.textContent = r && r.active ? 'ready: works without internet' : 'not active (needs https or an installed app)'; }); else sws.textContent = 'not supported'; }
      }
      $$('[data-s]', body).forEach(function (b) { b.addEventListener('click', function () { sec = b.dataset.s; draw(); v.scrollTop = 0; }); });
      body._go = function (s) { if (SECS.some(function (x) { return x[0] === s; })) { sec = s; draw(); } };
      draw(); lifetime(body, 'settings', function () { if (sec !== 'shortcuts') draw(); });
    } });

  /* ---------- Dashboard (replaces Command Center) ---------- */
  app({ id: 'command', title: 'Dashboard', file: 'dashboard.app', icon: 'command', w: 880, h: 620, dock: true, desk: true, cat: 'Productivity', keys: 'home overview today daily agenda summary command center',
    render: function (body) {
      function draw() {
        var now = new Date(), hr = now.getHours(), t0 = today(), tom = ymd(new Date(Date.now() + 864e5));
        var evs = allEvents().filter(function (e) { return e.date === t0 || e.date === tom; }), due = K.tasks.dueSoon(0), rem = K.rem.upcoming().filter(function (r) { return r.at.slice(0, 10) <= tom; });
        var B = K.fin.load(), ym = t0.slice(0, 7), spent = K.fin.spentIn(ym, '', B), bud = B.budget.reduce(function (a, b) { return a + (+b.limit || 0); }, 0), nx = window.KSANEbankSchedule ? window.KSANEbankSchedule(B.income, 45)[0] : null;
        var maint = K.garage.dueList(), hab = K.habits.all(), ps = K.proj.list().filter(function (p) { return p.status === 'active'; }).slice(0, 4), acts = K.activity().slice(0, 6), last = +store('ksan.lastsnap') || 0;
        body.innerHTML = '<div class="kdash"><header class="kdash-h"><div><h2>' + (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + '</h2><p class="muted">' + esc(now.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })) + ' · ' + (due.length ? due.length + ' task' + (due.length > 1 ? 's' : '') + ' due' : 'nothing due today') + (maint.length ? ' · ' + maint.length + ' maintenance item' + (maint.length > 1 ? 's' : '') : '') + '</p></div><button class="btn small" type="button" data-o="tasks">+ Task</button><button class="btn small" type="button" data-qx>+ Expense</button><button class="btn small" type="button" data-o="journal">Journal</button></header>' +
          '<div class="kdash-grid">' +
          '<section class="kd prio">' + prioHTML(false) + '</section>' +
          '<section class="kd"><h4 class="ksub">Today & tomorrow</h4>' + (evs.length || due.length || rem.length ? '<ul class="kag">' + rem.map(function (r) { return '<li><time>' + esc(r.at.slice(11)) + '</time>' + icon('bell') + '<span>' + esc(r.text) + '</span></li>'; }).join('') + due.map(function (t) { return '<li><time>' + (t.due < t0 ? 'late' : 'today') + '</time><label class="kcheck"><input type="checkbox" data-td="' + t.id + '"><span></span></label><span>' + esc(t.text) + '</span></li>'; }).join('') + evs.filter(function (e) { return e.kind !== 'task' && e.kind !== 'reminder'; }).map(function (e) { return '<li><time>' + (e.date === t0 ? 'today' : 'tmrw') + '</time>' + icon('planner') + '<span>' + esc(e.title) + '</span></li>'; }).join('') + '</ul>' : '<p class="kmeta">Clear schedule.</p>') + '<button class="linkbtn" type="button" data-o="planner">Calendar →</button></section>' +
          '<section class="kd"><h4 class="ksub">Money · ' + MONTHS[now.getMonth()] + '</h4><b class="kbig2">' + kfmt(spent) + '</b><small class="kmeta">' + (bud ? 'of ' + kfmt(bud) + ' budget' : 'spent this month') + '</small>' + (bud ? K.ui.bar(100 * spent / bud, spent > bud ? 'bad' : spent > bud * .85 ? 'warn' : '') : '') + (nx ? '<p class="kmeta">Next in: ' + esc(nx.label) + ' · ' + kfmt(nx.amount) + ' · ' + esc(dueLabel(nx.date)) + '</p>' : '') + '<button class="linkbtn" type="button" data-o="finance">Finance →</button></section>' +
          '<section class="kd"><h4 class="ksub">Garage</h4>' + (maint.length ? '<ul class="kag">' + maint.slice(0, 4).map(function (x) { return '<li><span class="kst ' + (x.st.state === 'due' ? 'bad' : 'warn') + '"></span><span>' + esc(x.car.model + ' · ' + x.plan.item) + '</span><small>' + esc(x.st.left) + '</small></li>'; }).join('') + '</ul>' : '<ul class="kag">' + K.garage.owned().map(function (c) { return '<li><span class="kst ' + (c.status === 'operational' ? 'ok' : 'bad') + '"></span><span>' + esc(c.year + ' ' + c.model) + '</span><small>' + (c.status === 'operational' ? 'ok' : 'down') + '</small></li>'; }).join('') + '</ul>') + '<button class="linkbtn" type="button" data-o="garage">Garage →</button></section>' +
          '<section class="kd"><h4 class="ksub">Projects</h4><ul class="kcat">' + ps.map(function (p) { var pc = K.proj.progress(p); return '<li><button class="linkbtn" type="button" data-op="' + esc(p.id) + '">' + esc(p.name) + '</button><b>' + pc + '%</b>' + K.ui.bar(pc) + '</li>'; }).join('') + '</ul><button class="linkbtn" type="button" data-o="projects">Projects →</button></section>' +
          '<section class="kd"><h4 class="ksub">Habits today</h4>' + (hab.length ? '<div class="kchips">' + hab.map(function (h) { return '<button type="button" class="kchip' + (h.days[t0] ? ' on' : '') + '" data-hb="' + h.id + '" aria-pressed="' + !!h.days[t0] + '">' + (h.days[t0] ? '✓ ' : '') + esc(h.name) + '</button>'; }).join('') + '</div>' : '<p class="kmeta">No habits yet.</p>') + '<button class="linkbtn" type="button" data-o="habits">Habits →</button></section>' +
          '<section class="kd wide"><h4 class="ksub">Recent activity</h4>' + (acts.length ? '<ul class="ktimeline compact">' + acts.map(function (a) { return '<li><time>' + ago(a.t) + '</time>' + icon(a.ic) + '<span>' + esc(a.text) + '</span></li>'; }).join('') + '</ul>' : '<p class="kmeta">Your activity across apps shows up here.</p>') + '<button class="linkbtn" type="button" data-o="activity">Activity Centre →</button></section>' +
          '<section class="kd"><h4 class="ksub">System</h4><ul class="kag"><li><span class="kst ' + (navigator.onLine ? 'ok' : 'warn') + '"></span><span>' + (navigator.onLine ? 'Online' : 'Offline') + '</span></li><li><span class="kst ' + (Date.now() - last < 2 * 864e5 ? 'ok' : 'warn') + '"></span><span>Backup ' + (last ? ago(last) : 'never') + '</span></li><li><span class="kst ' + (K.data.usage() < 4e6 ? 'ok' : 'bad') + '"></span><span>Storage ' + Math.round(100 * K.data.usage() / 5e6) + '% used</span></li></ul><button class="linkbtn" type="button" data-o="sysmon">System Monitor →</button></section>' +
          '</div><div data-qxf></div></div>';
        $$('[data-o]', body).forEach(function (b) { b.addEventListener('click', function () { openApp(b.dataset.o); }); });
        $$('[data-op]', body).forEach(function (b) { b.addEventListener('click', function () { openApp('projects', b.dataset.op); }); });
        $$('[data-td]', body).forEach(function (c) { c.addEventListener('change', function () { K.tasks.update(c.dataset.td, { done: c.checked }); }); });
        $$('[data-hb]', body).forEach(function (b) { b.addEventListener('click', function () { var h = K.habits.all().filter(function (x) { return x.id === b.dataset.hb; })[0], dd = Object.assign({}, h.days); if (dd[t0]) delete dd[t0]; else { dd[t0] = 1; K.log('habits', 'Did: ' + h.name, 'habit'); } K.habits.update(h.id, { days: dd }); }); });
        $('[data-qx]', body).addEventListener('click', function () {
          var host = $('[data-qxf]', body); host.innerHTML = '<form class="kadd wrap boxed" data-qf><input class="input" name="amount" type="number" step="0.01" min="0.01" placeholder="Amount" aria-label="Amount" required><select class="input" name="cat" aria-label="Category">' + K.ui.opts(K.fin.CATS, 'Food') + '</select><input class="input" name="note" maxlength="80" placeholder="What for?" aria-label="Note"><select class="input" name="vehicle" aria-label="Vehicle">' + K.ui.vehicleOpts('') + '</select><button class="btn primary" type="submit">Add expense</button></form>';
          var f = $('[data-qf]', host); f.amount.focus(); f.addEventListener('submit', function (e) { e.preventDefault(); if (K.fin.addExpense({ amount: f.amount.value, cat: f.cat.value, note: f.note.value, vehicle: f.vehicle.value })) { notify('Expense added', kfmt(+f.amount.value) + ' · ' + f.cat.value, 'wallet'); host.innerHTML = ''; } });
        });
      }
      draw();
      ['tasks', 'finance', 'garage', 'projects', 'ksan.habits', 'activity', 'reminders'].forEach(function (ev) { lifetime(body, ev, function () { if (!body.querySelector(':focus')) draw(); }); });
    } });
