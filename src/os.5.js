
  /* =====================================================================
     KSAN CORE 3 — the shared system layer every app talks to.
       K.data      schema version, migrations, snapshots (IndexedDB), export/import
       K.fs        one virtual file system for Files, Editor, Viewer, Archive and ksh
       K.log       activity timeline        K.search   universal search registry
       K.rem       reminders and alarms     K.clip     clipboard history
       K.garage    vehicle records          K.proj     project workspaces
       K.fin       money ledger (shared with the terminal-only eBank)
     Everything stays in this browser: localStorage for records, IndexedDB
     for imported files and snapshots.
     ===================================================================== */
  var K = window.KSAN_CORE = { version: '3.1' };
  var HOME = '/home/operator';
  function kfmt(v) { v = +v || 0; return (v < 0 ? '-' : '') + 'CA$' + Math.abs(v).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function today() { return ymd(new Date()); }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'; }
  function bytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function download(name, data, mime) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  K.money = kfmt; K.bytes = bytes; K.download = download; K.slug = slug; K.today = today;

  /* ---------------------------------------------------------- IndexedDB */
  var IDB = K.idb = (function () {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('IndexedDB unavailable')); return; }
        var r = indexedDB.open('ksan', 1);
        r.onupgradeneeded = function () { var db = r.result; if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs'); if (!db.objectStoreNames.contains('snaps')) db.createObjectStore('snaps', { keyPath: 'id' }); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function tx(name, mode, fn) {
      return open().then(function (db) {
        return new Promise(function (res, rej) {
          var t = db.transaction(name, mode), req = fn(t.objectStore(name));
          t.oncomplete = function () { res(req ? req.result : undefined); };
          t.onerror = t.onabort = function () { rej(t.error || new Error('IndexedDB error')); };
        });
      });
    }
    return {
      get: function (s, k) { return tx(s, 'readonly', function (o) { return o.get(k); }); },
      put: function (s, v, k) { return tx(s, 'readwrite', function (o) { return k === undefined ? o.put(v) : o.put(v, k); }); },
      del: function (s, k) { return tx(s, 'readwrite', function (o) { return o.delete(k); }); },
      all: function (s) { return tx(s, 'readonly', function (o) { return o.getAll(); }); },
      keys: function (s) { return tx(s, 'readonly', function (o) { return o.getAllKeys(); }); },
      clear: function (s) { return tx(s, 'readwrite', function (o) { return o.clear(); }); },
    };
  })();

  /* ---------------------------------------------------------- data: schema, snapshots, export */
  var SCHEMA = 3;
  function ksKeys() { try { return Object.keys(localStorage).filter(function (k) { return k.indexOf('ksan.') === 0 || k === 'archive-theme'; }); } catch (e) { return []; } }
  function rawData() { var d = {}; ksKeys().forEach(function (k) { d[k] = localStorage.getItem(k); }); return d; }
  function localUsage() { var n = 0; ksKeys().forEach(function (k) { n += (localStorage.getItem(k) || '').length + k.length; }); return n * 2; }
  K.data = {
    schema: SCHEMA, keys: ksKeys, usage: localUsage,
    snapshot: function (reason, data) {
      var snap = { id: new Date().toISOString(), t: Date.now(), reason: reason || 'Manual backup', schema: SCHEMA, data: data || rawData() };
      snap.bytes = JSON.stringify(snap.data).length;
      return IDB.put('snaps', snap).then(function () { return IDB.all('snaps'); }).then(function (all) {
        all.sort(function (a, b) { return b.t - a.t; });
        return Promise.all(all.slice(12).map(function (s) { return IDB.del('snaps', s.id); }));
      }).then(function () { store('ksan.lastsnap', snap.t); emit('snaps'); return snap; });
    },
    snapshots: function () { return IDB.all('snaps').then(function (a) { return a.sort(function (x, y) { return y.t - x.t; }); }).catch(function () { return []; }); },
    restore: function (id) {
      return IDB.get('snaps', id).then(function (s) {
        if (!s || !s.data) throw new Error('Snapshot not found');
        return K.data.snapshot('Before restoring ' + new Date(s.t).toLocaleString('en-CA')).then(function () {
          ksKeys().forEach(function (k) { if (k !== 'ksan.lastsnap') localStorage.removeItem(k); });
          Object.keys(s.data).forEach(function (k) { localStorage.setItem(k, s.data[k]); });
        });
      });
    },
    exportAll: function (withFiles) {
      var out = { app: 'KSAN OS', schema: SCHEMA, exported: new Date().toISOString(), data: rawData(), files: [] };
      var p = withFiles ? IDB.keys('blobs').then(function (keys) {
        return Promise.all(keys.map(function (k) { return IDB.get('blobs', k).then(function (b) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { out.files.push({ path: k, url: r.result }); res(); }; r.onerror = function () { res(); }; r.readAsDataURL(b); }); }); }));
      }).catch(function () {}) : Promise.resolve();
      return p.then(function () { download('ksan-backup-' + today() + '.json', JSON.stringify(out), 'application/json'); K.log('settings', 'Exported a full backup' + (withFiles ? ' with files' : ''), 'files'); });
    },
    importAll: function (text) {
      var j; try { j = JSON.parse(text); } catch (e) { return Promise.reject(new Error('That file is not valid JSON.')); }
      if (!j || j.app !== 'KSAN OS' || typeof j.data !== 'object') {
        /* older exports (v2) were a plain {settings, tasks, …} object */
        if (j && (j.settings || j.tasks || j.notes)) { var d = {}; Object.keys(j).forEach(function (k) { if (j[k] != null) d['ksan.' + k] = JSON.stringify(j[k]); }); j = { app: 'KSAN OS', data: d, files: [] }; }
        else return Promise.reject(new Error('That file is not a KSAN backup.'));
      }
      return K.data.snapshot('Before importing a backup').catch(function () {}).then(function () {
        Object.keys(j.data).forEach(function (k) { if (/^(ksan\.|archive-theme$)/.test(k) && typeof j.data[k] === 'string') localStorage.setItem(k, j.data[k]); });
        return Promise.all((j.files || []).map(function (f) { return fetch(f.url).then(function (r) { return r.blob(); }).then(function (b) { return IDB.put('blobs', b, f.path); }).catch(function () {}); }));
      });
    },
    wipe: function () {
      return K.data.snapshot('Before erasing everything').catch(function () {}).then(function () {
        ksKeys().forEach(function (k) { if (k !== 'archive-theme') localStorage.removeItem(k); });
        return IDB.clear('blobs').catch(function () {});
      });
    },
    estimate: function () { return navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null); },
  };
  /* which app owns which storage key (for the storage map in Settings and System Monitor) */
  K.keyOwner = function (k) {
    var m = { 'ksan.tasks': 'Tasks', 'ksan.reminders': 'Tasks', 'ksan.notes': 'Notes', 'ksan.events': 'Calendar', 'ksan.countdowns': 'Calendar', 'ksan.ebank': 'Finance', 'ksan.garage': 'Garage', 'ksan.garage.saved': 'Garage',
      'ksan.projects': 'Projects', 'ksan.vfs': 'Files', 'ksan.contacts': 'Contacts', 'ksan.habits': 'Habits', 'ksan.journal': 'Journal', 'ksan.study': 'Study', 'ksan.activity': 'Activity', 'ksan.clip': 'Activity',
      'ksan.history': 'Terminal', 'ksan.env': 'Terminal', 'ksan.aliases': 'Terminal', 'ksan.term': 'Terminal', 'ksan.marks': 'Terminal', 'ksan.sketch': 'Sketch', 'ksan.clock': 'Clock' };
    return m[k] || (k.indexOf('ksan.term') === 0 ? 'Terminal' : 'System');
  };

  /* ---------------------------------------------------------- migration v2 → v3 (additive, nothing is deleted) */
  (function migrate() {
    var from = +store('ksan.schema') || 2;
    if (from >= SCHEMA) return;
    var before = rawData(), hadData = Object.keys(before).length > 1;
    tasks.forEach(function (t) { if (!t.created) t.created = Date.now(); if (!t.prio) t.prio = 'normal'; if (t.due === undefined) t.due = ''; });
    if (store('ksan.tasks')) store('ksan.tasks', tasks);
    var B = store('ksan.ebank'); if (B) { B.goals = B.goals || []; B.recurring = B.recurring || []; store('ksan.ebank', B); }
    var V = store('ksan.vfs') || { files: {}, dirs: [] };
    ['documents', 'pictures', 'downloads', 'desktop'].forEach(function (d) { var p = HOME + '/' + d; if (V.dirs.indexOf(p) < 0) V.dirs.push(p); });
    if (!V.files[HOME + '/documents/welcome.md']) V.files[HOME + '/documents/welcome.md'] = '# Welcome to KSAN OS 3\n\nThis is a real file in your KSAN file system. Edit it in **Text Editor**, open it from **Files**, or `cat ~/documents/welcome.md` in the terminal.\n\nEverything you create here stays in this browser. Use Settings → Privacy & data to export a backup.\n';
    store('ksan.vfs', V);
    store('ksan.schema', SCHEMA);
    if (hadData) setTimeout(function () { K.data.snapshot('Before upgrade to KSAN OS 3', before).catch(function () {}); }, 1500);
  })();
  /* automatic daily snapshot */
  setTimeout(function () { var last = +store('ksan.lastsnap') || 0; if (Date.now() - last > 864e5) K.data.snapshot('Automatic daily backup').catch(function () {}); }, 8000);

  /* ---------------------------------------------------------- activity timeline */
  var activity = store('ksan.activity') || [];
  K.log = function (appId, text, ic, ref) {
    var a = { t: Date.now(), app: appId, text: clean(text, 140), ic: ic || (APPS[appId] && APPS[appId].icon) || 'pulse', ref: ref || null };
    var last = activity[0];
    if (last && last.app === a.app && last.text === a.text && a.t - last.t < 60e3) { last.t = a.t; } else activity.unshift(a);
    activity = activity.slice(0, 400); store('ksan.activity', activity); emit('activity');
  };
  K.activity = function () { return activity; };
  K.clearActivity = function () { activity = []; store('ksan.activity', activity); emit('activity'); };

  /* ---------------------------------------------------------- notifications: Do Not Disturb + per-app mute */
  var _notifyRaw = notify;
  notify = function (title, body, ic, appId) {
    if (S.dnd || (appId && (S.muted || []).indexOf(appId) > -1)) {
      notifs.unshift({ id: uid(), title: clean(title, 80), body: clean(body, 160), icon: ic || 'bell', t: Date.now(), read: false, quiet: true });
      notifs = notifs.slice(0, 40); store('ksan.notifs', notifs); emit('notifs'); return;
    }
    _notifyRaw(title, body, ic);
  };
  K.notify = function () { notify.apply(null, arguments); };

  /* ---------------------------------------------------------- badges on dock / desktop icons */
  var badges = {};
  K.badge = function (id, n) { badges[id] = n || 0; $$('[data-open="' + id + '"]').forEach(function (b) { var s = $('.badge', b); if (!n) { if (s) s.remove(); return; } if (!s) { s = document.createElement('b'); s.className = 'badge'; b.appendChild(s); } s.textContent = n > 99 ? '99+' : n; }); };
  K.badges = function () { return badges; };

  /* ---------------------------------------------------------- clipboard history (copies made inside KSAN) */
  var clips = store('ksan.clip') || [];
  document.addEventListener('copy', function () {
    setTimeout(function () {
      var s = String(window.getSelection ? window.getSelection() : '').trim();
      var a = document.activeElement; if (!s && a && /input|textarea/i.test(a.tagName) && a.selectionEnd > a.selectionStart) s = a.value.slice(a.selectionStart, a.selectionEnd);
      if (!s || S.clipOff) return;
      clips = clips.filter(function (c) { return c.text !== s; }); clips.unshift({ text: s.slice(0, 4000), t: Date.now() });
      clips = clips.slice(0, 30); store('ksan.clip', clips); emit('clip');
    }, 0);
  });
  K.clip = { list: function () { return clips; }, clear: function () { clips = []; store('ksan.clip', clips); emit('clip'); },
    copy: function (text) { var done = function () { clips = clips.filter(function (c) { return c.text !== text; }); clips.unshift({ text: text, t: Date.now() }); clips = clips.slice(0, 30); store('ksan.clip', clips); emit('clip'); };
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(done, function () { done(); });
      done(); return Promise.resolve(); } };

  /* ---------------------------------------------------------- tasks (shared by Tasks, Calendar, Projects, widgets, ksh) */
  K.tasks = {
    all: function () { return tasks; },
    add: function (t) {
      var x = Object.assign({ id: uid(), text: '', done: false, prio: 'normal', due: '', created: Date.now(), project: '', vehicle: '' }, t);
      x.text = clean(x.text, 160); if (!x.text) return null;
      tasks.unshift(x); saveTasks(); K.log('tasks', 'Added task: ' + x.text, 'check'); return x;
    },
    update: function (id, patch) {
      var t = tasks.filter(function (x) { return x.id === id; })[0]; if (!t) return;
      var wasDone = t.done; Object.assign(t, patch);
      if (!wasDone && t.done) { t.doneAt = Date.now(); K.log('tasks', 'Completed: ' + t.text, 'check'); if (tasks.filter(function (x) { return x.done; }).length >= 3) award('checklist'); }
      saveTasks();
    },
    remove: function (id) { tasks = tasks.filter(function (x) { return x.id !== id; }); saveTasks(); },
    open: function () { return tasks.filter(function (t) { return !t.done; }); },
    dueSoon: function (days) { var lim = ymd(new Date(Date.now() + (days || 0) * 864e5)); return tasks.filter(function (t) { return !t.done && t.due && t.due <= lim; }); },
  };

  /* ---------------------------------------------------------- reminders + alarms */
  var reminders = store('ksan.reminders') || [];
  function saveRem() { store('ksan.reminders', reminders); emit('reminders'); }
  var clockData = Object.assign({ zones: ['America/Edmonton', 'UTC', 'Europe/London', 'Asia/Tokyo'], alarms: [] }, store('ksan.clock') || {});
  function saveClock() { store('ksan.clock', clockData); emit('clock'); }
  K.rem = {
    all: function () { return reminders; },
    add: function (text, at, repeat) {
      var r = { id: uid(), text: clean(text, 120), at: at, repeat: /^(none|daily|weekly|monthly)$/.test(repeat) ? repeat : 'none', done: false, created: Date.now() };
      if (!r.text || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at)) return null;
      reminders.push(r); reminders.sort(function (a, b) { return a.at < b.at ? -1 : 1; }); saveRem(); K.log('tasks', 'Reminder set: ' + r.text, 'bell'); return r;
    },
    remove: function (id) { reminders = reminders.filter(function (r) { return r.id !== id; }); saveRem(); },
    done: function (id) { reminders.forEach(function (r) { if (r.id === id) r.done = true; }); saveRem(); },
    upcoming: function () { return reminders.filter(function (r) { return !r.done; }); },
  };
  K.clock = { data: clockData, save: saveClock };
  function nextAt(at, rep) {
    var d = new Date(at); if (rep === 'daily') d.setDate(d.getDate() + 1); else if (rep === 'weekly') d.setDate(d.getDate() + 7); else if (rep === 'monthly') d.setMonth(d.getMonth() + 1); else return null;
    return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function localStamp(d) { return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var lastAlarmKey = '';
  function checkTimers() {
    var now = localStamp(new Date()), changed = false;
    reminders.forEach(function (r) {
      if (r.done || r.at > now) return;
      notify('Reminder', r.text, 'bell', 'tasks'); K.log('tasks', 'Reminder: ' + r.text, 'bell');
      var n = nextAt(r.at, r.repeat); if (n) { while (n && n <= now) n = nextAt(n, r.repeat); r.at = n; } else r.done = true;
      changed = true;
    });
    if (changed) saveRem();
    var d = new Date(), hm = pad(d.getHours()) + ':' + pad(d.getMinutes()), key = today() + hm;
    if (key !== lastAlarmKey) {
      lastAlarmKey = key;
      clockData.alarms.forEach(function (a) { if (a.on && a.time === hm && (!a.days || !a.days.length || a.days.indexOf(d.getDay()) > -1)) { notify('Alarm · ' + a.time, a.label || 'Alarm', 'clock', 'clock'); if (K.chime) K.chime(); } });
    }
    K.fin.postRecurring();
    K.refreshBadges();
  }

  /* ---------------------------------------------------------- finance ledger (same store as eBank) */
  function finLoad() { return Object.assign({ accounts: [], budget: [], spend: [], income: [], goals: [], recurring: [], received: [] }, store('ksan.ebank') || {}); }
  K.fin = {
    load: finLoad,
    save: function (B) { store('ksan.ebank', B); emit('ebank'); emit('finance'); },
    CATS: ['Vehicle', 'Parts', 'Fuel', 'Insurance', 'Food', 'Groceries', 'Housing', 'Utilities', 'Phone', 'School', 'Tools', 'Electronics', 'Entertainment', 'Health', 'Travel', 'Subscriptions', 'Other'],
    addExpense: function (e) {
      var B = finLoad(), x = Object.assign({ id: uid(), date: today(), cat: 'Other', amount: 0, note: '', vehicle: '', project: '' }, e);
      x.amount = Math.round((+x.amount || 0) * 100) / 100; if (!(x.amount > 0)) return null;
      x.cat = clean(x.cat, 30) || 'Other'; x.note = clean(x.note, 80);
      B.spend.push(x); K.fin.save(B); K.log('finance', 'Expense ' + kfmt(x.amount) + ' · ' + x.cat + (x.note ? ' · ' + x.note : ''), 'bank');
      K.fin.checkBudget(x.cat, x.date); return x;
    },
    removeExpense: function (id) { var B = finLoad(); B.spend = B.spend.filter(function (s) { return s.id !== id; }); K.fin.save(B); },
    month: function (ym, B) { B = B || finLoad(); return B.spend.filter(function (s) { return String(s.date).slice(0, 7) === ym; }); },
    spentIn: function (ym, cat, B) { return K.fin.month(ym, B).filter(function (s) { return !cat || s.cat === cat; }).reduce(function (a, s) { return a + (+s.amount || 0); }, 0); },
    forVehicle: function (id) { return finLoad().spend.filter(function (s) { return s.vehicle === id; }); },
    forProject: function (id) { return finLoad().spend.filter(function (s) { return s.project === id; }); },
    checkBudget: function (cat, date) {
      var B = finLoad(), b = B.budget.filter(function (x) { return x.cat === cat; })[0]; if (!b || !(b.limit > 0)) return;
      var used = K.fin.spentIn(String(date).slice(0, 7), cat, B);
      if (used > b.limit) notify('Over budget', cat + ': ' + kfmt(used) + ' of ' + kfmt(b.limit) + ' this month', 'bank', 'finance');
      else if (used > b.limit * .85) notify('Budget nearly used', cat + ': ' + Math.round(100 * used / b.limit) + '% this month', 'bank', 'finance');
    },
    /* recurring expenses post themselves on their due date, once */
    postRecurring: function () {
      var B = finLoad(); if (!B.recurring.length || !window.KSANEbankSchedule) return;
      var posted = false, seen = {};
      B.spend.forEach(function (s) { if (s.rec) seen[s.rec + '@' + s.date] = 1; });
      var from = ymd(new Date(Date.now() - 31 * 864e5));
      B.recurring.forEach(function (r) {
        window.KSANEbankSchedule([{ id: r.id, label: r.label, amount: r.amount, start: r.start, repeat: r.repeat }], 31, from).forEach(function (o) {
          if (o.date > today() || o.date < r.start || seen[r.id + '@' + o.date]) return;
          B.spend.push({ id: uid(), date: o.date, cat: r.cat || 'Other', amount: +r.amount, note: r.label, rec: r.id, vehicle: r.vehicle || '', project: '' });
          seen[r.id + '@' + o.date] = 1; posted = true;
        });
      });
      if (posted) { K.fin.save(B); K.log('finance', 'Recurring bills posted', 'bank'); }
    },
  };

  /* ---------------------------------------------------------- garage records (overlay on garage-data.js) */
  var GX = Object.assign({ cars: {}, custom: [] }, store('ksan.garage') || {});
  function saveGX() { store('ksan.garage', GX); emit('garage'); }
  function gxCar(id) { var r = GX.cars[id] || (GX.cars[id] = {}); ['services', 'plans', 'mods', 'parts', 'photos'].forEach(function (k) { if (!Array.isArray(r[k])) r[k] = []; }); if (!r.needsDone) r.needsDone = {}; return r; }
  function specNum(v) { var m = String(v || '').match(/(\d[\d,]*)\s*hp/i); return m ? +m[1].replace(/,/g, '') : 0; }
  K.garage = {
    raw: GX, save: saveGX, rec: gxCar,
    list: function () {
      var base = (window.GARAGE || []).concat(GX.custom || []);
      return base.map(function (c) {
        var o = GX.cars[c.id] || {};
        var v = Object.assign({}, c, { category: o.category || c.category || 'owned', status: o.status || c.status || (c.category === 'owned' ? 'operational' : ''), location: o.location || c.location || '' });
        v.rec = gxCar(c.id); v.custom = (GX.custom || []).some(function (x) { return x.id === c.id; });
        v.hp = specNum((c.specs || {}).Output || (c.specs || {})['Stock output'] || '');
        return v;
      });
    },
    get: function (id) { return K.garage.list().filter(function (c) { return c.id === id; })[0]; },
    owned: function () { return K.garage.list().filter(function (c) { return c.category === 'owned'; }); },
    saved: function (id) { var l = store('ksan.garage.saved') || {}, c = (window.GARAGE || []).concat(GX.custom).filter(function (x) { return x.id === id; })[0]; return (+(c && c.saved) || 0) + (+l[id] || 0); },
    addSaving: function (id, amt) { var l = store('ksan.garage.saved') || {}; l[id] = Math.round(((+l[id] || 0) + amt) * 100) / 100; store('ksan.garage.saved', l); emit('garage'); },
    odometer: function (id) { var r = gxCar(id), m = +r.odometer || 0; r.services.forEach(function (s) { if (+s.odo > m) m = +s.odo; }); return m; },
    /* maintenance plan status: due by distance or time, whichever first */
    planStatus: function (car, p) {
      var odo = K.garage.odometer(car.id), lastKm = +p.lastKm || 0, lastDate = p.lastDate || '', out = { dueKm: null, dueDate: null, state: 'ok', left: '' };
      if (+p.everyKm) { out.dueKm = lastKm + (+p.everyKm); var kmLeft = out.dueKm - odo; out.left = kmLeft + ' km'; if (kmLeft <= 0) out.state = 'due'; else if (kmLeft <= Math.max(500, p.everyKm * .1)) out.state = 'soon'; }
      if (+p.everyMonths && lastDate) {
        var d = parseDay(lastDate); d.setMonth(d.getMonth() + (+p.everyMonths)); out.dueDate = ymd(d);
        var days = Math.ceil((d - new Date()) / 864e5); if (days <= 0) out.state = 'due'; else if (days <= 21 && out.state !== 'due') out.state = 'soon';
        out.left = (out.left ? out.left + ' · ' : '') + (days <= 0 ? Math.abs(days) + 'd overdue' : days + 'd');
      }
      if (!lastKm && !lastDate) { out.state = 'unknown'; out.left = 'no service logged'; }
      return out;
    },
    dueList: function () {
      var out = [];
      K.garage.owned().forEach(function (c) { c.rec.plans.forEach(function (p) { var st = K.garage.planStatus(c, p); if (st.state === 'due' || st.state === 'soon') out.push({ car: c, plan: p, st: st }); }); });
      return out.sort(function (a, b) { return a.st.state === b.st.state ? 0 : a.st.state === 'due' ? -1 : 1; });
    },
    /* logging a service updates the vehicle, the matching plan, the ledger and the timeline */
    logService: function (id, s) {
      var r = gxCar(id), car = K.garage.get(id), x = Object.assign({ id: uid(), date: today(), odo: '', item: '', parts: 0, labour: 0, notes: '', plan: '' }, s);
      x.item = clean(x.item, 80); if (!x.item) return null;
      x.parts = Math.round((+x.parts || 0) * 100) / 100; x.labour = Math.round((+x.labour || 0) * 100) / 100;
      r.services.unshift(x);
      if (+x.odo > (+r.odometer || 0)) r.odometer = +x.odo;
      r.plans.forEach(function (p) { if (p.id === x.plan || (!x.plan && p.item.toLowerCase() === x.item.toLowerCase())) { p.lastKm = +x.odo || p.lastKm || 0; p.lastDate = x.date; } });
      saveGX();
      var total = x.parts + x.labour, nm = car ? car.year + ' ' + car.make + ' ' + car.model : id;
      if (total > 0) K.fin.addExpense({ date: x.date, cat: 'Vehicle', amount: total, note: x.item + ' · ' + (car ? car.model : id), vehicle: id });
      K.log('garage', 'Service logged · ' + nm + ' · ' + x.item, 'garage', id);
      return x;
    },
    acquire: function (id) {
      var r = gxCar(id), car = K.garage.get(id); r.category = 'owned'; r.status = 'operational'; r.acquired = today(); saveGX();
      K.log('garage', 'Acquired: ' + (car ? car.make + ' ' + car.model : id), 'garage', id); notify('Welcome to the garage', car ? car.year + ' ' + car.make + ' ' + car.model + ' is now owned.' : 'Vehicle marked owned.', 'garage', 'garage');
    },
    tco: function (id) { var c = K.garage.get(id) || {}, purchase = +(c.rec && c.rec.purchase) || 0; return purchase + K.fin.forVehicle(id).reduce(function (a, s) { return a + (+s.amount || 0); }, 0); },
  };

  /* ---------------------------------------------------------- projects (overlay on os-data.js + user projects) */
  var PX = Object.assign({ list: [], meta: {} }, store('ksan.projects') || {});
  function savePX() { store('ksan.projects', PX); emit('projects'); }
  var PCATS = { automotive: 'Automotive', engineering: 'Engineering', electronics: 'Electronics', business: 'Business', personal: 'Personal', academic: 'Academic' };
  var TEMPLATES = {
    automotive: ['Diagnose', 'Order parts', 'Repair / install', 'Test drive', 'Document'],
    engineering: ['Requirements', 'Design', 'Build', 'Test', 'Review'],
    electronics: ['Schematic', 'Breadboard', 'Firmware', 'Enclosure', 'Test'],
    business: ['Idea', 'Research', 'Plan', 'Launch', 'Review'],
    personal: ['Plan', 'Do', 'Review'],
    academic: ['Read the brief', 'Research', 'Draft', 'Revise', 'Submit'],
  };
  function pmeta(id) { var m = PX.meta[id] || (PX.meta[id] = {}); ['tasks', 'files', 'log', 'parts'].forEach(function (k) { if (!Array.isArray(m[k])) m[k] = []; }); if (m.milestones === undefined) m.milestones = null; if (m.notes === undefined) m.notes = ''; if (m.budget === undefined) m.budget = 0; return m; }
  function guessCat(p) { var t = ((p.tags || []).join(' ') + ' ' + p.name + ' ' + (p.summary || '')).toLowerCase(); return /car|civic|audio|alternator|vehicle/.test(t) ? 'automotive' : /esp32|arduino|circuit|radar|pcb|electronic/.test(t) ? 'electronics' : /course|class|sait|assignment|term/.test(t) ? 'academic' : 'engineering'; }
  K.proj = {
    CATS: PCATS, TEMPLATES: TEMPLATES, raw: PX, save: savePX, meta: pmeta,
    list: function () {
      var built = (D.projects || []).map(function (p) {
        var m = pmeta(p.id);
        if (!m.milestones) m.milestones = p.phases.map(function (ph, i) { return { id: p.id + '-m' + i, title: ph[0], done: ph[1] === 'done', due: '' }; });
        return Object.assign({ builtin: true, cat: m.cat || guessCat(p), prio: m.prio || (p.status === 'active' ? 'high' : 'normal'), due: m.due || '' }, p, { status: m.status || p.status, m: m });
      });
      var mine = PX.list.map(function (p) { return Object.assign({}, p, { m: pmeta(p.id) }); });
      return built.concat(mine);
    },
    get: function (id) { return K.proj.list().filter(function (p) { return p.id === id; })[0]; },
    create: function (o) {
      var p = { id: 'p-' + uid(), code: 'PRJ-' + (100 + PX.list.length + (D.projects || []).length + 1), name: clean(o.name, 60) || 'Untitled project', cat: PCATS[o.cat] ? o.cat : 'personal', prio: o.prio || 'normal', status: 'active', summary: clean(o.summary, 240), due: o.due || '', tags: [], created: Date.now(), vehicle: o.vehicle || '' };
      PX.list.push(p);
      var m = pmeta(p.id); m.milestones = (TEMPLATES[p.cat] || TEMPLATES.personal).map(function (t, i) { return { id: p.id + '-m' + i, title: t, done: false, due: '' }; });
      m.log.unshift({ t: Date.now(), text: 'Project created' }); savePX(); K.log('projects', 'New project: ' + p.name, 'projects', p.id); return p;
    },
    update: function (id, patch) {
      var p = PX.list.filter(function (x) { return x.id === id; })[0], m = pmeta(id);
      if (p) Object.assign(p, patch); else ['cat', 'prio', 'status', 'due'].forEach(function (k) { if (patch[k] !== undefined) m[k] = patch[k]; });
      savePX();
    },
    remove: function (id) { PX.list = PX.list.filter(function (x) { return x.id !== id; }); delete PX.meta[id]; savePX(); },
    note: function (id, text) { var m = pmeta(id); m.log.unshift({ t: Date.now(), text: clean(text, 140) }); m.log = m.log.slice(0, 200); },
    progress: function (p) {
      var m = p.m || pmeta(p.id), items = (m.milestones || []).map(function (x) { return x.done; }).concat(m.tasks.map(function (t) { return t.status === 'done'; }));
      if (!items.length) return p.status === 'done' ? 100 : 0;
      return Math.round(100 * items.filter(Boolean).length / items.length);
    },
    blocked: function (m, t) { return (t.deps || []).some(function (d) { var x = m.tasks.filter(function (y) { return y.id === d; })[0]; return x && x.status !== 'done'; }); },
    spent: function (id) { return K.fin.forProject(id).reduce(function (a, s) { return a + (+s.amount || 0); }, 0); },
  };

  /* ---------------------------------------------------------- simple collections */
  function collection(key) {
    var list = store(key) || [];
    return {
      all: function () { return list; },
      add: function (x) { x.id = x.id || uid(); x.created = x.created || Date.now(); list.unshift(x); store(key, list); emit(key); return x; },
      update: function (id, patch) { list.forEach(function (x) { if (x.id === id) Object.assign(x, patch, { updated: Date.now() }); }); store(key, list); emit(key); },
      remove: function (id) { list = list.filter(function (x) { return x.id !== id; }); store(key, list); emit(key); },
      set: function (l) { list = l; store(key, list); emit(key); },
    };
  }
  K.contacts = collection('ksan.contacts');
  K.habits = collection('ksan.habits');
  K.journal = collection('ksan.journal');

  /* ---------------------------------------------------------- virtual file system (shared with ksh) */
  function ovLoad() { var o = store('ksan.vfs') || {}; o.files = o.files || {}; o.dirs = o.dirs || []; o.blobs = o.blobs || {}; o.meta = o.meta || {}; o.trash = o.trash || []; return o; }
  function F(content, o) { return Object.assign({ type: 'file', content: content }, o || {}); }
  function Dir(children, o) { return Object.assign({ type: 'dir', children: children || {} }, o || {}); }
  function mkdirp(root, p) {
    var node = root;
    p.split('/').filter(Boolean).forEach(function (seg) { if (!node || node.type !== 'dir') { node = null; return; } if (!node.children[seg]) node.children[seg] = Dir({}, { user: true }); node = node.children[seg]; });
    return node && node.type === 'dir' ? node : null;
  }
  /* builds the whole tree: generated (read-only) views of KSAN data + the user's own files */
  function buildTree(ov) {
    ov = ov || ovLoad();
    var projects = {}, garage = {}, notesDir = {}, lib = {}, apps = {}, proc = {};
    K.proj.list().forEach(function (p) {
      var m = p.m;
      projects[slug(p.id) + '.md'] = F('# ' + p.name + '\n' + p.code + ' · ' + p.status + ' · ' + K.proj.progress(p) + '% complete · ' + (PCATS[p.cat] || '') + '\n\n' + (p.summary || '') + '\n\n## Milestones\n' +
        (m.milestones || []).map(function (x) { return (x.done ? '[x] ' : '[ ] ') + x.title; }).join('\n') + '\n\n## Tasks\n' + (m.tasks.map(function (t) { return (t.status === 'done' ? '[x] ' : t.status === 'doing' ? '[>] ' : '[ ] ') + t.text; }).join('\n') || '(none)') + '\n' +
        (m.notes ? '\n## Notes\n' + m.notes + '\n' : '') + (p.page ? '\nPage: ' + p.page + '\n' : ''), { ro: true, app: 'projects', ref: p.id });
    });
    K.garage.list().forEach(function (c) {
      var r = c.rec, lines = [c.year + ' ' + c.make + ' ' + c.model + (c.trim ? ' (' + c.trim + ')' : ''), 'category: ' + c.category + (c.status ? ' · status: ' + c.status : '')];
      if (c.category === 'owned') lines.push('odometer: ' + (K.garage.odometer(c.id) ? K.garage.odometer(c.id).toLocaleString('en-CA') + ' km' : 'not logged'));
      if (c.status && c.status !== 'operational' && c.category === 'owned') lines.push('location: ' + (c.location || 'not set'));
      Object.keys(c.specs || {}).forEach(function (k) { lines.push(k.toLowerCase() + ': ' + c.specs[k]); });
      if (c.price) lines.push('target price: CA$' + c.price.toLocaleString('en-CA'));
      if (c.interior) lines.push('interior: ' + c.interior);
      (c.needs || []).forEach(function (n, i) { lines.push((n.done || r.needsDone[i] ? '[x] ' : '[ ] ') + n.item); });
      if (r.services.length) { lines.push('', 'service history:'); r.services.slice(0, 20).forEach(function (s) { lines.push('  ' + s.date + '  ' + s.item + (s.odo ? ' @ ' + s.odo + ' km' : '')); }); }
      garage[c.id + '.txt'] = F(lines.join('\n') + '\n', { ro: true, app: 'garage', ref: c.id });
    });
    notes.forEach(function (n) { notesDir[slug(n.title) + '.txt'] = F(n.body, { note: n.id, app: 'notes' }); });
    (D.library || []).forEach(function (n) { var k = slug(n.cat); lib[k] = lib[k] || Dir({}, { ro: true }); lib[k].children[slug(n.title) + '.txt'] = F(n.title + '\n\n' + n.body.replace(/~([^~]+)~/g, 'NOT $1') + '\n', { ro: true, app: 'library' }); });
    Object.keys(APPS).filter(function (k) { return !APPS[k].hidden; }).forEach(function (k) { apps[k] = F('#!/bin/ksh\n# ' + APPS[k].title + '\nopen ' + k + '\n', { ro: true, exec: k }); });
    proc.uptime = F(function () { return uptime() + '\n'; }, { ro: true });
    proc.windows = F(function () { return Object.keys(W).map(function (k) { return k + ' ws' + W[k].el.dataset.ws + (W[k].el.hidden ? ' minimized' : ''); }).join('\n') + '\n'; }, { ro: true });
    proc.meminfo = F(function () { return 'JSHeapUsed: ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : 'n/a') + '\nLocalData: ' + bytes(localUsage()) + '\n'; }, { ro: true });
    var CFG0 = window.KSAN_CONFIG || {}, P0 = CFG0.priority || {};
    var home = {
      'readme.txt': F('Welcome to ksh on KSAN OS.\n\nType `help` for every command, `tour` for a walkthrough,\nand `man <command>` for details on any one of them.\n', { ro: true }),
      'priority.txt': F((P0.title ? 'TOP PRIORITY: ' + P0.title + '\n' + (P0.detail || '') + '\n' : 'No priority set.\n') + ((CFG0.next || []).length ? '\nAfter that:\n' + CFG0.next.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n' : ''), { ro: true }),
      'todo.txt': F(function () { return tasks.map(function (t) { return (t.done ? '[x] ' : '[ ] ') + t.text + (t.due ? '  (due ' + t.due + ')' : ''); }).join('\n') + '\n'; }, { ro: true, app: 'tasks' }),
      projects: Dir(projects, { ro: true }), garage: Dir(garage, { ro: true }), notes: Dir(notesDir, { notes: true }), library: Dir(lib, { ro: true }),
      scripts: Dir({ 'morning.sh': F('# a sample script: run it with `source ~/scripts/morning.sh`\necho "Good morning, $USER."\ndate\npriority\ntodo\nagenda\n', { ro: true }) }, {}),
    };
    var root = Dir({
      home: Dir({ operator: Dir(home) }, { ro: true }), apps: Dir(apps, { ro: true }),
      etc: Dir({ hostname: F('ksan\n', { ro: true }), motd: F('KSAN OS 3 · ksh\n', { ro: true }), 'os-release': F('NAME="KSAN OS"\nVERSION="3.0"\nID=ksan\nPRETTY_NAME="KSAN OS 3.0"\n', { ro: true }) }, { ro: true }),
      proc: Dir(proc, { ro: true }),
      var: Dir({ log: Dir({ 'ksan.log': F(function () { return activity.slice().reverse().map(function (a) { return new Date(a.t).toISOString().slice(0, 19).replace('T', ' ') + '  [' + a.app + '] ' + a.text; }).join('\n') + '\n'; }, { ro: true }) }, { ro: true }) }, { ro: true }),
      tmp: Dir({}),
    }, { ro: true });
    ov.dirs.forEach(function (p) { mkdirp(root, p); });
    Object.keys(ov.files).forEach(function (p) {
      var parts = p.split('/').filter(Boolean), name = parts.pop(), d = mkdirp(root, '/' + parts.join('/'));
      if (d && !d.children[name]) d.children[name] = F(ov.files[p], { user: true, path: p });
      else if (d && d.children[name] && d.children[name].user) d.children[name].content = ov.files[p];
    });
    Object.keys(ov.blobs).forEach(function (p) {
      var parts = p.split('/').filter(Boolean), name = parts.pop(), d = mkdirp(root, '/' + parts.join('/')), b = ov.blobs[p];
      if (d) d.children[name] = F('[binary file · ' + b.mime + ' · ' + bytes(b.size) + '] open it in Files', { user: true, path: p, blob: true, mime: b.mime, size: b.size, ro: true });
    });
    return root;
  }
  function norm(p) {
    var out = [];
    String(p || '/').replace(/^~(?=\/|$)/, HOME).split('/').forEach(function (s) { if (!s || s === '.') return; if (s === '..') out.pop(); else out.push(s); });
    return '/' + out.join('/');
  }
  /* the generated tree is cached and rebuilt only after something changes */
  var treeCache = null, treeAt = 0;
  function tree() { if (!treeCache || Date.now() - treeAt > 4000) { treeCache = buildTree(); treeAt = Date.now(); } return treeCache; }
  function dropTree() { treeCache = null; }
  ['vfs', 'notes', 'tasks', 'projects', 'garage', 'finance', 'ksan.journal'].forEach(function (ev) { on(ev, dropTree); });
  function nodeAt(root, p) { var n = root; norm(p).split('/').filter(Boolean).forEach(function (s) { n = n && n.type === 'dir' ? n.children[s] : null; }); return n || null; }
  function mimeOf(name) {
    var e = (name.split('.').pop() || '').toLowerCase();
    return { md: 'text/markdown', txt: 'text/plain', json: 'application/json', csv: 'text/csv', js: 'text/javascript', html: 'text/html', css: 'text/css', sh: 'text/x-sh', ino: 'text/x-c', c: 'text/x-c', h: 'text/x-c', py: 'text/x-python', log: 'text/plain', xml: 'text/xml', yml: 'text/yaml', yaml: 'text/yaml',
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4' }[e] || 'application/octet-stream';
  }
  function isText(mime) { return /^text\/|json|svg|xml|javascript/.test(mime); }
  function ovSave(ov, quiet) { store('ksan.vfs', ov); dropTree(); if (!quiet) emit('vfs'); }
  function touch(ov, p, created) { ov.meta[p] = { c: created || (ov.meta[p] && ov.meta[p].c) || Date.now(), m: Date.now() }; }
  function userPath(p) { return p.indexOf(HOME + '/') === 0 || p.indexOf('/tmp/') === 0; }
  var recentFiles = store('ksan.recentfiles') || [];
  K.fs = {
    HOME: HOME, norm: norm, mime: mimeOf, isText: isText, tree: function () { return tree(); },
    stat: function (p) {
      p = norm(p); var ov = ovLoad(), n = nodeAt(tree(), p); if (!n) return null;
      var name = p.split('/').pop() || '/', content = n.type === 'file' && typeof n.content === 'function' ? n.content() : n.content;
      var meta = ov.meta[p] || {};
      return { path: p, name: name, type: n.type, ro: !n.user && !n.note, canCreate: n.type === 'dir' && !n.notes && (p === HOME || (userPath(p) && !n.ro)), user: !!n.user, blob: !!n.blob, note: n.note || null, app: n.app || null, ref: n.ref || null, exec: n.exec || null,
        mime: n.type === 'dir' ? 'inode/directory' : n.mime || mimeOf(name), size: n.type === 'dir' ? Object.keys(n.children).length : n.blob ? n.size : String(content || '').length, mtime: meta.m || 0, ctime: meta.c || 0 };
    },
    list: function (p) {
      p = norm(p); var n = nodeAt(tree(), p); if (!n || n.type !== 'dir') return null;
      return Object.keys(n.children).filter(function (k) { return k.charAt(0) !== '.' || S.hidden; }).map(function (k) { return K.fs.stat(p === '/' ? '/' + k : p + '/' + k); }).filter(Boolean);
    },
    exists: function (p) { return !!nodeAt(tree(), p); },
    read: function (p) { var n = nodeAt(tree(), p); if (!n || n.type !== 'file') return null; K.fs.touchRecent(norm(p)); return typeof n.content === 'function' ? n.content() : n.content; },
    readBlob: function (p) {
      p = norm(p); var ov = ovLoad();
      if (ov.blobs[p]) return IDB.get('blobs', p).then(function (b) { if (!b) throw new Error('File data missing'); K.fs.touchRecent(p); return b; });
      var t = K.fs.read(p); return t == null ? Promise.reject(new Error('Not found')) : Promise.resolve(new Blob([t], { type: mimeOf(p) }));
    },
    write: function (p, content) {
      p = norm(p); var n = nodeAt(buildTree(), p);
      if (n && n.note) { notes.forEach(function (x) { if (x.id === n.note) { x.body = String(content); x.t = Date.now(); } }); saveNotes(); emit('vfs'); return true; }
      if (!userPath(p)) throw new Error('Read-only location: save inside your home folder.');
      if (n && n.type === 'dir') throw new Error('A folder has that name.');
      var ov = ovLoad(), parent = p.split('/').slice(0, -1).join('/');
      if (!nodeAt(buildTree(ov), parent)) throw new Error('Folder does not exist: ' + parent);
      if (ov.blobs[p]) { delete ov.blobs[p]; IDB.del('blobs', p).catch(function () {}); }
      var isNew = ov.files[p] === undefined; ov.files[p] = String(content); touch(ov, p); ovSave(ov);
      if (isNew) K.log('files', 'Created ' + p.replace(HOME, '~'), 'files');
      return true;
    },
    writeBlob: function (p, blob) {
      p = norm(p); if (!userPath(p)) return Promise.reject(new Error('Read-only location.'));
      return IDB.put('blobs', blob, p).then(function () { var ov = ovLoad(); delete ov.files[p]; ov.blobs[p] = { mime: blob.type || mimeOf(p), size: blob.size }; touch(ov, p); ovSave(ov); return p; });
    },
    mkdir: function (p) {
      p = norm(p); if (!userPath(p)) throw new Error('Folders can only be created inside your home folder.');
      if (nodeAt(buildTree(), p)) throw new Error('Something with that name already exists.');
      var ov = ovLoad(); ov.dirs.push(p); touch(ov, p); ovSave(ov); return true;
    },
    /* every path under p (inclusive) that belongs to the user */
    _under: function (ov, p) { var pre = p + '/'; return { files: Object.keys(ov.files).filter(function (f) { return f === p || f.indexOf(pre) === 0; }), blobs: Object.keys(ov.blobs).filter(function (f) { return f === p || f.indexOf(pre) === 0; }), dirs: ov.dirs.filter(function (d) { return d === p || d.indexOf(pre) === 0; }) }; },
    move: function (src, dst) {
      src = norm(src); dst = norm(dst); if (!userPath(src) || !userPath(dst)) throw new Error('Only your own files can be moved.');
      if (dst === src || dst.indexOf(src + '/') === 0) throw new Error('Cannot move a folder into itself.');
      if (nodeAt(buildTree(), dst)) throw new Error('Something already exists at ' + dst.replace(HOME, '~'));
      var ov = ovLoad(), u = K.fs._under(ov, src), jobs = [];
      if (!u.files.length && !u.blobs.length && !u.dirs.length) throw new Error('Only your own files can be moved.');
      u.files.forEach(function (f) { var t = dst + f.slice(src.length); ov.files[t] = ov.files[f]; delete ov.files[f]; ov.meta[t] = ov.meta[f]; delete ov.meta[f]; });
      u.dirs.forEach(function (d) { ov.dirs[ov.dirs.indexOf(d)] = dst + d.slice(src.length); });
      u.blobs.forEach(function (f) { var t = dst + f.slice(src.length); ov.blobs[t] = ov.blobs[f]; delete ov.blobs[f]; ov.meta[t] = ov.meta[f]; delete ov.meta[f];
        jobs.push(IDB.get('blobs', f).then(function (b) { return IDB.put('blobs', b, t); }).then(function () { return IDB.del('blobs', f); })); });
      var parent = dst.split('/').slice(0, -1).join('/'); if (parent !== HOME && ov.dirs.indexOf(parent) < 0 && !nodeAt(buildTree(ov), parent)) ov.dirs.push(parent);
      ovSave(ov); return Promise.all(jobs);
    },
    copy: function (src, dst) {
      src = norm(src); dst = norm(dst); var root = buildTree(), n = nodeAt(root, src);
      if (!n) throw new Error('Not found'); if (!userPath(dst)) throw new Error('Copies go inside your home folder.');
      if (nodeAt(root, dst)) throw new Error('Something already exists at ' + dst.replace(HOME, '~'));
      var ov = ovLoad(), jobs = [];
      (function walk(node, from, to) {
        if (node.type === 'dir') { ov.dirs.push(to); Object.keys(node.children).forEach(function (k) { walk(node.children[k], from + '/' + k, to + '/' + k); }); return; }
        if (node.blob) { ov.blobs[to] = { mime: node.mime, size: node.size }; jobs.push(IDB.get('blobs', from).then(function (b) { return IDB.put('blobs', b, to); })); }
        else ov.files[to] = typeof node.content === 'function' ? node.content() : String(node.content || '');
        touch(ov, to, Date.now());
      })(n, src, dst);
      ovSave(ov); return Promise.all(jobs);
    },
    /* delete goes to the trash first (restorable); deleting from the trash is permanent */
    remove: function (p, permanent) {
      p = norm(p); var n = nodeAt(buildTree(), p);
      if (n && n.note) { notes = notes.filter(function (x) { return x.id !== n.note; }); saveNotes(); emit('vfs'); return Promise.resolve(); }
      if (!userPath(p)) return Promise.reject(new Error('That is read-only.'));
      var ov = ovLoad(), u = K.fs._under(ov, p);
      if (!u.files.length && !u.blobs.length && !u.dirs.length) return Promise.reject(new Error('Not found'));
      if (!permanent && p.indexOf(HOME + '/.trash/') !== 0) {
        var id = uid(), tp = HOME + '/.trash/' + id + '-' + p.split('/').pop();
        if (ov.dirs.indexOf(HOME + '/.trash') < 0) ov.dirs.push(HOME + '/.trash');
        ovSave(ov, true);
        return K.fs.move(p, tp).then(function () { var o2 = ovLoad(); o2.trash.push({ id: id, from: p, at: tp, t: Date.now() }); ovSave(o2); K.log('files', 'Moved to trash: ' + p.replace(HOME, '~'), 'trash'); });
      }
      u.files.forEach(function (f) { delete ov.files[f]; delete ov.meta[f]; });
      u.blobs.forEach(function (f) { delete ov.blobs[f]; delete ov.meta[f]; IDB.del('blobs', f).catch(function () {}); });
      ov.dirs = ov.dirs.filter(function (d) { return u.dirs.indexOf(d) < 0; });
      ov.trash = ov.trash.filter(function (t) { return t.at !== p; });
      ovSave(ov); return Promise.resolve();
    },
    trash: function () { return ovLoad().trash; },
    restore: function (id) {
      var ov = ovLoad(), t = ov.trash.filter(function (x) { return x.id === id; })[0]; if (!t) return Promise.reject(new Error('Not in trash'));
      var dst = t.from; if (nodeAt(buildTree(ov), dst)) dst = dst.replace(/(\.[^./]+)?$/, ' (restored)$1');
      return K.fs.move(t.at, dst).then(function () { var o2 = ovLoad(); o2.trash = o2.trash.filter(function (x) { return x.id !== id; }); ovSave(o2); return dst; });
    },
    emptyTrash: function () { var ov = ovLoad(); return Promise.all(ov.trash.map(function (t) { return K.fs.remove(t.at, true).catch(function () {}); })).then(function () { var o2 = ovLoad(); o2.trash = []; ovSave(o2); }); },
    usage: function () { var ov = ovLoad(), txt = 0, bin = 0; Object.keys(ov.files).forEach(function (k) { txt += ov.files[k].length * 2; }); Object.keys(ov.blobs).forEach(function (k) { bin += ov.blobs[k].size || 0; }); return { text: txt, binary: bin, files: Object.keys(ov.files).length + Object.keys(ov.blobs).length }; },
    touchRecent: function (p) { if (!userPath(p) && p.indexOf(HOME) !== 0) return; recentFiles = recentFiles.filter(function (r) { return r.p !== p; }); recentFiles.unshift({ p: p, t: Date.now() }); recentFiles = recentFiles.slice(0, 20); store('ksan.recentfiles', recentFiles); },
    recent: function () { return recentFiles; },
    unique: function (dir, name) { var p = norm(dir + '/' + name), i = 2, m = name.match(/^(.*?)(\.[^.]*)?$/); while (nodeAt(tree(), p)) p = norm(dir + '/' + m[1] + ' ' + (i++) + (m[2] || '')); return p; },
    /* which app opens a file */
    opener: function (st) {
      if (!st) return null; if (st.type === 'dir') return 'files'; if (st.exec) return st.exec; if (st.note) return 'notes'; if (st.app && st.app !== 'notes' && st.app !== 'library') return st.app;
      if (/^image\//.test(st.mime)) return S.openImg || 'photos'; if (st.mime === 'application/zip') return 'archive'; if (/markdown/.test(st.mime) && !st.ro) return S.openMd || 'viewer'; if (/pdf|csv|markdown|json/.test(st.mime) || st.ro) return 'viewer'; if (isText(st.mime)) return 'editor'; return 'viewer';
    },
    open: function (p) { var st = K.fs.stat(p), a = K.fs.opener(st); if (!a) return; K.fs.touchRecent(st.path); if (a === 'garage' || a === 'projects') openApp(a, st.ref); else if (a === 'notes') openApp('notes'); else if (APPS[a] && !APPS[a].fileArg) openApp(a); else openApp(a, st.path); },
    importFiles: function (fileList, dir) {
      dir = norm(dir || HOME + '/downloads');
      return Promise.all(Array.prototype.map.call(fileList, function (f) {
        var p = K.fs.unique(dir, f.name.replace(/[\\/]/g, '_')), mime = f.type || mimeOf(f.name);
        if (isText(mime) && f.size < 400000) return f.text().then(function (t) { K.fs.write(p, t); return p; });
        if (f.size > 50 * 1048576) return Promise.reject(new Error(f.name + ' is over 50 MB'));
        return K.fs.writeBlob(p, f.slice(0, f.size, mime));
      })).then(function (ps) { K.log('files', 'Imported ' + ps.length + ' file' + (ps.length > 1 ? 's' : ''), 'files'); return ps; });
    },
  };

  /* ---------------------------------------------------------- calendar feed: tasks, reminders, maintenance and bills join events */
  var _allEvents = allEvents;
  allEvents = function () {
    var extra = [];
    tasks.forEach(function (t) { if (t.due && !t.done) extra.push({ date: t.due, title: '☐ ' + t.text, builtin: true, kind: 'task' }); });
    reminders.forEach(function (r) { if (!r.done) extra.push({ date: r.at.slice(0, 10), title: '⏰ ' + r.text + ' · ' + r.at.slice(11), builtin: true, kind: 'reminder' }); });
    K.proj.list().forEach(function (p) { (p.m.milestones || []).forEach(function (m) { if (m.due && !m.done) extra.push({ date: m.due, title: '◆ ' + p.name + ': ' + m.title, builtin: true, kind: 'milestone' }); }); });
    K.garage.owned().forEach(function (c) { c.rec.plans.forEach(function (p) { var st = K.garage.planStatus(c, p); if (st.dueDate) extra.push({ date: st.dueDate, title: '🔧 ' + c.model + ': ' + p.item, builtin: true, kind: 'maintenance' }); }); });
    var B = finLoad(); if (window.KSANEbankSchedule) window.KSANEbankSchedule(B.recurring.map(function (r) { return { id: r.id, label: r.label, amount: r.amount, start: r.start, repeat: r.repeat }; }), 60).forEach(function (o) { extra.push({ date: o.date, title: '$ ' + o.label + ' · ' + kfmt(o.amount), builtin: true, kind: 'bill' }); });
    return _allEvents().concat(extra).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };

  /* ---------------------------------------------------------- universal search */
  var searchers = [];
  K.searcher = function (fn) { searchers.push(fn); };
  K.search = function (q) {
    q = String(q || '').toLowerCase().trim(); if (q.length < 2) return [];
    var out = [];
    searchers.forEach(function (fn) { try { (fn(q) || []).forEach(function (x) { out.push(x); }); } catch (e) { console.error(e); } });
    return out;
  };
  function hit(q, s) { return String(s || '').toLowerCase().indexOf(q) > -1; }
  K.searcher(function (q) { return tasks.filter(function (t) { return hit(q, t.text); }).slice(0, 6).map(function (t) { return { kind: t.done ? 'Done task' : 'Task', label: t.text, ic: 'check', keys: t.text, run: function () { openApp('tasks'); } }; }); });
  K.searcher(function (q) { return reminders.filter(function (r) { return !r.done && hit(q, r.text); }).slice(0, 4).map(function (r) { return { kind: 'Reminder', label: r.text, ic: 'bell', keys: r.text, run: function () { openApp('tasks', 'reminders'); } }; }); });
  K.searcher(function (q) { return notes.filter(function (n) { return hit(q, n.title + ' ' + n.body); }).slice(0, 5).map(function (n) { return { kind: 'Note', label: n.title, ic: 'notes', keys: n.body, run: function () { openApp('notes', n.id); } }; }); });
  K.searcher(function (q) { return K.contacts.all().filter(function (c) { return hit(q, [c.name, c.org, c.role, c.email, c.phone, c.tags].join(' ')); }).slice(0, 5).map(function (c) { return { kind: 'Contact', label: c.name, ic: 'about', keys: c.org || '', run: function () { openApp('contacts', c.id); } }; }); });
  K.searcher(function (q) { return K.journal.all().filter(function (j) { return hit(q, j.title + ' ' + j.body); }).slice(0, 4).map(function (j) { return { kind: 'Journal', label: j.title || j.date, ic: 'resume', keys: j.body, run: function () { openApp('journal', j.id); } }; }); });
  K.searcher(function (q) { var B = finLoad(); return B.spend.filter(function (s) { return hit(q, s.note + ' ' + s.cat); }).slice(-4).map(function (s) { return { kind: 'Expense', label: kfmt(s.amount) + ' · ' + (s.note || s.cat) + ' · ' + s.date, ic: 'bank', keys: s.cat, run: function () { openApp('finance', 'transactions'); } }; }); });
  K.searcher(function (q) {
    var out = []; K.garage.list().forEach(function (c) { c.rec.services.forEach(function (s) { if (hit(q, s.item + ' ' + s.notes)) out.push({ kind: 'Service', label: c.model + ' · ' + s.item + ' · ' + s.date, ic: 'garage', keys: '', run: function () { openApp('garage', c.id); } }); }); }); return out.slice(0, 4);
  });
  K.searcher(function (q) {
    var out = []; K.proj.list().forEach(function (p) { p.m.tasks.forEach(function (t) { if (hit(q, t.text)) out.push({ kind: 'Project task', label: p.name + ' · ' + t.text, ic: 'projects', keys: '', run: function () { openApp('projects', p.id); } }); }); }); return out.slice(0, 5);
  });
  K.searcher(function (q) {
    var out = [];
    (function walk(dir, depth) {
      if (depth > 6 || out.length >= 8) return;
      (K.fs.list(dir) || []).forEach(function (st) {
        if (st.path.indexOf('/proc') === 0 || st.path.indexOf('/apps') === 0) return;
        if (hit(q, st.name)) out.push({ kind: st.type === 'dir' ? 'Folder' : 'File', label: st.path.replace(HOME, '~'), ic: st.type === 'dir' ? 'files' : 'page', keys: st.name, run: function () { if (st.type === 'dir') openApp('files', st.path); else K.fs.open(st.path); } });
        if (st.type === 'dir') walk(st.path, depth + 1);
      });
    })(HOME, 0);
    return out;
  });

  /* ---------------------------------------------------------- badges + periodic checks */
  K.refreshBadges = function () {
    var due = K.tasks.dueSoon(0).length;
    K.badge('tasks', due); K.badge('garage', K.garage.dueList().filter(function (x) { return x.st.state === 'due'; }).length);
  };
  on('tasks', function () { K.refreshBadges(); });
  on('garage', function () { K.refreshBadges(); });
  setInterval(checkTimers, 15000);
  setTimeout(checkTimers, 1200);

  /* ---------------------------------------------------------- small shared UI helpers for apps */
  K.ui = {
    field: function (label, inner) { return '<label class="kf"><span>' + esc(label) + '</span>' + inner + '</label>'; },
    opts: function (list, cur) { return list.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); },
    bar: function (pct, cls) { pct = clamp(Math.round(pct || 0), 0, 100); return '<span class="kbar ' + (cls || '') + '"><i style="width:' + pct + '%"></i></span>'; },
    confirmBtn: function (btn, label, fn) { btn.addEventListener('click', function () { if (btn.dataset.armed === '1') { fn(); return; } btn.dataset.armed = '1'; var old = btn.innerHTML; btn.textContent = label || 'Click again to confirm'; setTimeout(function () { if (btn.isConnected) { btn.dataset.armed = ''; btn.innerHTML = old; } }, 3000); }); },
    vehicleOpts: function (cur) { return '<option value="">— none —</option>' + K.garage.list().filter(function (c) { return c.category === 'owned'; }).map(function (c) { return '<option value="' + esc(c.id) + '"' + (cur === c.id ? ' selected' : '') + '>' + esc(c.year + ' ' + c.make + ' ' + c.model) + '</option>'; }).join(''); },
    projectOpts: function (cur) { return '<option value="">— none —</option>' + K.proj.list().map(function (p) { return '<option value="' + esc(p.id) + '"' + (cur === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); },
    /* tiny SVG bar chart: [{label, value, value2?}] */
    bars: function (rows, opt) {
      opt = opt || {}; var w = 100 / Math.max(1, rows.length), max = Math.max.apply(null, rows.map(function (r) { return Math.max(r.value || 0, r.value2 || 0); }).concat([1]));
      return '<svg class="kchart" viewBox="0 0 100 52" preserveAspectRatio="none" role="img" aria-label="' + esc(opt.label || 'Chart') + '">' + rows.map(function (r, i) {
        var h = 40 * (r.value || 0) / max, h2 = 40 * (r.value2 || 0) / max, x = i * w + w * .18, bw = w * (r.value2 !== undefined ? .3 : .64);
        return (r.value2 !== undefined ? '<rect class="b2" x="' + (x + bw + w * .04).toFixed(2) + '" y="' + (42 - h2).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h2.toFixed(2) + '"><title>' + esc(r.label + ': ' + (opt.fmt2 || opt.fmt || String)(r.value2)) + '</title></rect>' : '') +
          '<rect class="b1" x="' + x.toFixed(2) + '" y="' + (42 - h).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '"><title>' + esc(r.label + ': ' + (opt.fmt || String)(r.value)) + '</title></rect>' +
          '<text x="' + (i * w + w / 2).toFixed(2) + '" y="50">' + esc(r.label) + '</text>';
      }).join('') + '<line x1="0" y1="42" x2="100" y2="42"/></svg>';
    },
  };
  /* soft chime for alarms/timers */
  K.chime = function () {
    try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; var c = K._ac = K._ac || new AC(), t = c.currentTime;
      [880, 1320].forEach(function (f, i) { var o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .18); g.gain.linearRampToValueAtTime(.12, t + i * .18 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .18 + .6); o.connect(g); g.connect(c.destination); o.start(t + i * .18); o.stop(t + i * .18 + .7); });
    } catch (e) {}
  };

  /* ---------------------------------------------------------- in-system dialogs (no browser pop-ups) */
  K.ask = function (title, label, value, okText) {
    return new Promise(function (res) {
      var m = document.createElement('div'); m.className = 'kmodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', title);
      m.innerHTML = '<form class="kmodal-box"><h3>' + esc(title) + '</h3>' + (label !== null ? '<label class="kf"><span>' + esc(label || '') + '</span><input class="input" name="v" maxlength="200" value="' + esc(value || '') + '"></label>' : '<p>' + esc(value || '') + '</p>') +
        '<div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn primary" type="submit">' + esc(okText || 'OK') + '</button></div></form>';
      document.body.appendChild(m);
      var f = $('form', m), inp = $('input', m), back = document.activeElement;
      function done(v) { m.remove(); if (back && back.focus) back.focus(); res(v); }
      f.addEventListener('submit', function (e) { e.preventDefault(); done(label !== null ? inp.value.trim() : true); });
      $('[data-x]', m).addEventListener('click', function () { done(label !== null ? null : false); });
      m.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(label !== null ? null : false); } });
      m.addEventListener('pointerdown', function (e) { if (e.target === m) done(label !== null ? null : false); });
      setTimeout(function () { if (inp) { inp.focus(); inp.select(); } else $('[type=submit]', m).focus(); }, 20);
    });
  };
  K.confirm = function (title, text, okText) { return K.ask(title, null, text, okText || 'Continue'); };

  /* ---------------------------------------------------------- extra icons for the new apps */
  Object.assign(I, {
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5v3M8.5 18h.01M12 18h.01"/>',
    wallet: '<path d="M4 7.5V18a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18v-8.5A1.5 1.5 0 0 0 18.5 8H5.5A1.5 1.5 0 0 1 4 6.5 1.5 1.5 0 0 1 5.5 5H17"/><circle cx="16" cy="13.75" r="1.2" fill="currentColor"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2z"/><path d="m17 4-2.5 2.5"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.3-3.6 4-5.4 7-5.4s5.7 1.8 7 5.4"/>',
    archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1"/><path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 12.5h4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M6.5 12l2.5-3 2.5 2 3.5-4 2.5 3"/>',
    habit: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    cap: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5V16c3 2 8 2 11 0v-4.5M21.5 9.5V15"/>',
    book: '<path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16z"/><path d="M5 16a3 3 0 0 1 3-3h11"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 3 7.7 7 9.5 4-1.8 7-5.2 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h6M14 12h6"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/><circle cx="12" cy="12" r="2"/>',
    kanban: '<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="16.5" y="4" width="4" height="13" rx="1.5"/>',
    timeline: '<path d="M4 12h16"/><circle cx="7" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><path d="M17 8v8M7 6v4M13 14v4"/>',
  });
