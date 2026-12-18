/* =====================================================================
   KSAN Assistant — a small agent for the OS home screen.
   Local mode (default, offline): understands plain requests about your
   own KSAN data and acts on them — tasks, reminders, expenses, notes,
   grades, deadlines, apps, search.
   Claude mode (optional): uses YOUR Anthropic API key, stored only in
   this browser, and the same actions as tools. Nothing is built in.
   window.KSANAssistant(host, ctx) mounts it inside KSAN OS.
   ===================================================================== */
(function () {
  'use strict';
  var CFG_KEY = 'ksan.assistant', LOG_KEY = 'ksan.assistant.log';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function md(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>'); }
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  /* pull a date phrase out of text → { date: 'YYYY-MM-DD', rest } */
  function takeDate(t) {
    var now = new Date(), d = null, m;
    var rx = [
      [/\b(?:due |on |by )?today\b/i, function () { return now; }],
      [/\b(?:due |on |by )?tomorrow\b/i, function () { return new Date(now.getTime() + 864e5); }],
      [/\b(?:due |on |by )?in (\d{1,3}) days?\b/i, function (x) { return new Date(now.getTime() + +x[1] * 864e5); }],
      [/\b(?:due |on |by )?next week\b/i, function () { return new Date(now.getTime() + 7 * 864e5); }],
      [/\b(?:due |on |by )?(\d{4}-\d{2}-\d{2})\b/i, function (x) { return new Date(x[1] + 'T12:00'); }],
      [/\b(?:due |on |by )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})\b/i, function (x) { var y = new Date(now.getFullYear(), MON.indexOf(x[1].toLowerCase().slice(0, 3)), +x[2], 12); if (y < new Date(now.getTime() - 864e5)) y.setFullYear(y.getFullYear() + 1); return y; }],
      [/\b(?:due |on |by |this |next )?(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?\b/i, function (x) { var k = DAYS.map(function (n) { return n.slice(0, 3); }).indexOf(x[1].toLowerCase().slice(0, 3)), dd = (k - now.getDay() + 7) % 7 || 7; return new Date(now.getTime() + dd * 864e5); }],
    ];
    for (var i = 0; i < rx.length; i++) { m = t.match(rx[i][0]); if (m) { d = rx[i][1](m); t = (t.slice(0, m.index) + t.slice(m.index + m[0].length)).replace(/\s{2,}/g, ' ').trim(); break; } }
    return { date: d ? ymd(d) : '', rest: t };
  }

  window.KSANAssistant = function (host, ctx) {
    var K = ctx.K, store = ctx.store;
    var cfg = Object.assign({ mode: 'local', key: '', model: 'claude-sonnet-5-5', share: true }, store(CFG_KEY) || {});
    var log = (store(LOG_KEY) || []).slice(-40), busy = false, convo = [];
    function saveCfg() { store(CFG_KEY, cfg); drawHead(); }
    host.classList.add('as');
    host.innerHTML = '<header class="as-head"><span class="as-orb" aria-hidden="true"><i></i></span><div><b>Assistant</b><small data-mode></small></div><button type="button" class="as-ico" data-clear title="Clear conversation" aria-label="Clear conversation">⌫</button><button type="button" class="as-ico" data-set title="Assistant settings" aria-label="Assistant settings">⚙</button></header>' +
      '<div class="as-set" data-panel hidden></div><ol class="as-log" data-log aria-live="polite"></ol>' +
      '<div class="as-chips" data-chips></div><form class="as-in" data-form><textarea rows="1" maxlength="2000" placeholder="Ask or tell me something…" aria-label="Message the assistant"></textarea><button aria-label="Send">↑</button></form>';
    var $ = function (s) { return host.querySelector(s); }, list = $('[data-log]'), ta = $('textarea');

    function drawHead() { $('[data-mode]').textContent = cfg.mode === 'claude' && cfg.key ? 'Claude · ' + cfg.model : 'Local · works offline'; host.dataset.mode = cfg.mode === 'claude' && cfg.key ? 'claude' : 'local'; }
    function chips() {
      var c = ['What\'s due this week?', 'My GPA', 'Add task …', 'Spent $ on …', 'Remind me in 30 min to …', 'Open Academics', 'Help'];
      $('[data-chips]').innerHTML = c.map(function (x) { return '<button type="button">' + esc(x) + '</button>'; }).join('');
      host.querySelectorAll('[data-chips] button').forEach(function (b) { b.addEventListener('click', function () { var t = b.textContent; if (/…/.test(t)) { ta.value = t.replace(' …', ' ').replace('$ on …', '$').replace('…', ''); ta.focus(); } else send(t); }); });
    }
    function add(role, html, extra) {
      var li = document.createElement('li'); li.className = 'as-m ' + role; li.innerHTML = html; list.appendChild(li);
      if (extra) extra(li); list.scrollTop = list.scrollHeight; return li;
    }
    function remember(role, text) { log.push({ r: role, t: text }); log = log.slice(-40); store(LOG_KEY, log); }
    function say(text, actions) {
      remember('a', text);
      return add('bot', md(text), function (li) {
        if (!actions || !actions.length) return;
        var row = document.createElement('div'); row.className = 'as-acts';
        actions.forEach(function (a) { var b = document.createElement('button'); b.type = 'button'; b.textContent = a[0]; b.addEventListener('click', a[1]); row.appendChild(b); }); li.appendChild(row);
      });
    }

    /* ---------------------------------------------------------------- shared actions (local + Claude tools) */
    var ACT = {
      add_task: function (a) { var t = K.tasks.add({ text: a.text, due: a.due || '', prio: a.priority || 'normal' }); return t ? 'Added task "' + t.text + '"' + (t.due ? ' due ' + t.due : '') : 'Could not add that task.'; },
      add_reminder: function (a) { var at = a.at; if (!at && a.minutes) { var d = new Date(Date.now() + a.minutes * 6e4); at = ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); } var r = K.rem.add(a.text, at, 'none'); return r ? 'Reminder set for ' + at.replace('T', ' ') + ': ' + r.text : 'Could not set that reminder (check the time).'; },
      log_expense: function (a) { var cat = K.fin.CATS.filter(function (c) { return c.toLowerCase() === String(a.category || '').toLowerCase(); })[0] || guessCat(a.note || a.category || ''); var x = K.fin.addExpense({ amount: a.amount, cat: cat, note: a.note || '' }); return x ? 'Logged ' + K.money(x.amount) + ' under ' + x.cat + (x.note ? ' (' + x.note + ')' : '') + '.' : 'That amount did not look right.'; },
      add_note: function (a) { var n = ctx.addNote(a.title || 'Note', a.body || ''); return n ? 'Saved a note: "' + (a.title || 'Note') + '".' : 'Could not save the note.'; },
      add_deadline: function (a) { var D = window.KSANAcademics && window.KSANAcademics.ensure ? window.KSANAcademics.ensure(store) : store('ksan.academics'); if (!D) return 'Open Academics once first.'; D.deadlines = D.deadlines || []; D.deadlines.push({ id: Math.random().toString(36).slice(2, 9), title: a.title, course: (a.course || '').toUpperCase(), kind: a.kind || 'assignment', due: a.due, done: false }); store('ksan.academics', D); try { dispatchEvent(new CustomEvent('ksan:academics')); } catch (e) {} return 'Added ' + (a.kind || 'deadline') + ' "' + a.title + '" due ' + a.due + '.'; },
      open_app: function (a) { var id = findApp(a.app); if (!id) return 'No app called ' + a.app + '.'; ctx.openApp(id, a.arg); return 'Opened ' + ctx.apps[id].title + '.'; },
      get_overview: function () { return overview(); },
      search: function (a) { var r = K.search(a.query).slice(0, 8); return r.length ? r.map(function (x) { return '- ' + x.kind + ': ' + x.label; }).join('\n') : 'Nothing found for "' + a.query + '".'; },
    };
    function guessCat(s) { s = s.toLowerCase(); var map = [['Fuel', /gas|fuel|petro|esso|shell/], ['Food', /lunch|dinner|coffee|food|tim|burger|pizza|restaurant/], ['Groceries', /grocer|superstore|costco|walmart|safeway/], ['Parts', /part|alternator|brake|filter|oil|rockauto/], ['School', /book|school|sait|tuition|course|lab kit/], ['Electronics', /esp32|servo|arduino|resistor|led|sensor|electronic/], ['Tools', /tool|wrench|socket|multimeter|solder/], ['Phone', /phone|cell|plan/], ['Subscriptions', /subscri|netflix|spotify|icloud/]]; for (var i = 0; i < map.length; i++) if (map[i][1].test(s)) return map[i][0]; return 'Other'; }
    function findApp(q) { q = String(q || '').toLowerCase().trim(); if (!q) return null; var ids = Object.keys(ctx.apps).filter(function (k) { return !ctx.apps[k].hidden; }); return ids.filter(function (k) { return k === q || ctx.apps[k].title.toLowerCase() === q; })[0] || ids.filter(function (k) { return ctx.apps[k].title.toLowerCase().indexOf(q) > -1 || (ctx.apps[k].keys || '').toLowerCase().split(' ').indexOf(q) > -1; })[0] || null; }
    function academics() { return window.KSANAcademics && window.KSANAcademics.summary ? window.KSANAcademics.summary(store) : (function () { var D = store('ksan.academics'); return D ? { gpa: null, courses: [], deadlines: (D.deadlines || []).filter(function (d) { return !d.done; }) } : null; })(); }
    function overview() {
      var due = K.tasks.dueSoon(7), A = academics(), ev = ctx.events().filter(function (e) { return e.date >= ymd(new Date()) && e.date <= ymd(new Date(Date.now() + 7 * 864e5)); }).slice(0, 8), rem = K.rem.upcoming().slice(0, 3), out = [];
      out.push('**Tasks due within 7 days:** ' + (due.length ? '\n' + due.map(function (t) { return '- ' + t.text + (t.due ? ' (' + t.due + ')' : ''); }).join('\n') : 'none'));
      if (A) out.push('**School deadlines:** ' + (A.deadlines.length ? '\n' + A.deadlines.slice(0, 6).map(function (d) { return '- ' + d.due + ' · ' + (d.course ? d.course + ' ' : '') + d.title + ' (' + d.kind + ')'; }).join('\n') : 'none'));
      if (ev.length) out.push('**Calendar:**\n' + ev.map(function (e) { return '- ' + e.date + ' · ' + e.title; }).join('\n'));
      if (rem.length) out.push('**Reminders:**\n' + rem.map(function (r) { return '- ' + r.at.replace('T', ' ') + ' · ' + r.text; }).join('\n'));
      return out.join('\n\n');
    }
    function gpaText(code) {
      var A = academics(); if (!A) return 'Open **Academics** once and enter your grades, then ask again.';
      if (code) { var c = A.courses.filter(function (x) { return x.code.replace(/\s/g, '') === code.replace(/\s/g, '').toUpperCase(); })[0]; if (!c) return 'I could not find ' + code.toUpperCase() + ' in Academics.'; return c.pct == null ? c.code + ' has no grades entered yet.' : '**' + c.code + '**' + (c.name ? ' (' + c.name + ')' : '') + ': ' + c.pct.toFixed(1) + '% · ' + c.letter + (c.final ? '' : ' so far'); }
      if (A.gpa == null) return 'No grades are entered yet. Open **Academics → Grades** and type them in; I will work out your GPA from there.';
      var graded = A.courses.filter(function (c) { return c.pct != null; });
      return 'Cumulative GPA **' + A.gpa.toFixed(2) + '** / 4.00 · average ' + A.avg.toFixed(1) + '% over ' + A.credits + ' credits.\n' + graded.map(function (c) { return '- ' + c.code + ': ' + c.pct.toFixed(1) + '% (' + c.letter + ')'; }).join('\n');
    }

    /* ---------------------------------------------------------------- local intent engine */
    function local(q) {
      var t = q.trim(), l = t.toLowerCase(), m;
      if (/^(hi|hey|hello|yo|good (morning|afternoon|evening))\b/.test(l)) return say('Hi. ' + quick());
      if (/^(help|what can you do|\?)/.test(l)) return say('Here is what I can do offline:\n- **add task** finish DFTG panel **friday**\n- **remind me in 20 min to** check the printer · **remind me at 18:30 to** call\n- **spent $45 on** fuel · **log expense** 12.50 coffee\n- **note:** torque spec is 25 in-lb\n- **exam** DIGI 235 final **dec 15** · **quiz** AREG 250 quiz 2 friday\n- **what\'s due** · **my gpa** · **grade in ELTR 260**\n- **open** garage · **find** alternator · **cars**\n' + (cfg.key ? 'Anything else goes to Claude.' : 'For open-ended questions, add your own Claude API key in ⚙.'));
      if ((m = l.match(/^(?:add |new |create )?(?:a )?(?:task|todo|to-do)[:\s]+(.+)/))) { var d = takeDate(t.slice(t.length - m[1].length)); var hi = /!|\burgent\b|\bhigh\b/.test(d.rest); return say(ACT.add_task({ text: d.rest.replace(/\s*(!+|\burgent\b|\bhigh priority\b)\s*/g, ' ').trim(), due: d.date, priority: hi ? 'high' : 'normal' }), [['Open Tasks', function () { ctx.openApp('tasks'); }]]); }
      if ((m = l.match(/^remind me in (\d{1,4}) ?(m|min|mins|minutes?|h|hr|hrs|hours?) (?:to )?(.+)/))) { var mins = +m[1] * (/^h/.test(m[2]) ? 60 : 1); return say(ACT.add_reminder({ text: t.slice(t.length - m[3].length), minutes: mins })); }
      if ((m = l.match(/^remind me (?:at|@) (\d{1,2}):(\d{2}) ?(am|pm)? (?:to )?(.+)/))) { var h = +m[1] % 12 + (m[3] === 'pm' ? 12 : m[3] === 'am' ? 0 : (+m[1] === 12 ? 12 : 0)); if (!m[3]) h = +m[1]; var at = new Date(); at.setHours(h, +m[2], 0, 0); if (at < new Date()) at = new Date(at.getTime() + 864e5); return say(ACT.add_reminder({ text: t.slice(t.length - m[4].length), at: ymd(at) + 'T' + pad(at.getHours()) + ':' + pad(at.getMinutes()) })); }
      if ((m = l.match(/^(?:i )?(?:spent|paid|log(?: an)? expense|expense)\s*\$?(\d+(?:\.\d{1,2})?)\s*(?:on|for|at)?\s*(.*)$/))) { var note = t.slice(t.length - m[2].length).trim(); return say(ACT.log_expense({ amount: +m[1], note: note, category: note.split(' ')[0] }), [['Open Finance', function () { ctx.openApp('finance'); }]]); }
      if ((m = t.match(/^(?:take a )?note[:\s]+([\s\S]+)/i))) { var body = m[1].trim(), title = body.split(/[.\n]/)[0].slice(0, 40); return say(ACT.add_note({ title: title, body: body }), [['Open Notes', function () { ctx.openApp('notes'); }]]); }
      if ((m = t.match(/^(exam|quiz|assignment|lab|project)\s+([A-Za-z]{3,4}\s?\d{3})\s+(.+)/i))) { var dd = takeDate(m[3]); if (!dd.date) return say('When is it due? Try: ' + m[1] + ' ' + m[2] + ' ' + m[3] + ' **dec 15**'); return say(ACT.add_deadline({ kind: m[1].toLowerCase(), course: m[2].replace(/\s/, ' '), title: dd.rest || m[1], due: dd.date }), [['Open Academics', function () { ctx.openApp('academics', 'deadlines'); }]]); }
      if (/\b(gpa|grade point)\b/.test(l) || /\bmy grades?\b/.test(l)) return say(gpaText(), [['Open Academics', function () { ctx.openApp('academics', 'grades'); }]]);
      if ((m = l.match(/\b(?:grade|mark|doing) in ([a-z]{3,4} ?\d{3})/))) return say(gpaText(m[1]));
      if (/\b(due|agenda|this week|today|schedule|what'?s (up|next)|deadlines?|upcoming)\b/.test(l)) return say(overview(), [['Open Planner', function () { ctx.openApp('planner'); }]]);
      if (/\b(how much|spent|spending)\b.*\b(month|this month)\b/.test(l)) { var ym = ymd(new Date()).slice(0, 7); return say('You have spent **' + K.money(K.fin.spentIn(ym)) + '** so far this month.', [['Open Finance', function () { ctx.openApp('finance'); }]]); }
      if (/\b(cars?|garage|vehicles?)\b/.test(l) && !/^open/.test(l)) { var cars = K.garage.owned(); return say(cars.length ? cars.map(function (c) { var open = (c.needs || []).filter(function (n) { return !n.done; }); return '- **' + [c.year, c.make, c.model].filter(Boolean).join(' ') + '** · ' + (c.status || 'unknown') + (open.length ? ' · needs: ' + open.map(function (n) { return n.item; }).join(', ') : ''); }).join('\n') : 'No owned vehicles in the garage yet.', [['Open Garage', function () { ctx.openApp('garage'); }]]); }
      if ((m = l.match(/^(?:open|launch|start|show)\s+(?:the |my )?(.+?)(?: app)?$/))) { var id = findApp(m[1]); if (id) { ctx.openApp(id); return say('Opening ' + ctx.apps[id].title + '.'); } }
      if ((m = l.match(/^(?:find|search(?: for)?|look up)\s+(.+)/))) { var res = K.search(m[1]).slice(0, 8); return say(res.length ? 'Found ' + res.length + ':' : 'Nothing found for "' + m[1] + '".', res.map(function (r) { return [r.kind + ' · ' + r.label.slice(0, 40), r.run]; })); }
      if (/\b(time|date|day is it)\b/.test(l)) return say(new Date().toLocaleString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }));
      return null;
    }
    function quick() { var due = K.tasks.dueSoon(0).length, A = academics(), next = A && A.deadlines[0]; return (due ? due + ' task' + (due > 1 ? 's' : '') + ' due today. ' : 'Nothing due today. ') + (next ? 'Next school deadline: ' + next.title + ' on ' + next.due + '.' : ''); }

    /* ---------------------------------------------------------------- Claude mode (your own key) */
    var TOOLS = [
      { name: 'add_task', description: 'Add a task to the user\'s KSAN task list.', input_schema: { type: 'object', properties: { text: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD, optional' }, priority: { type: 'string', enum: ['low', 'normal', 'high'] } }, required: ['text'] } },
      { name: 'add_reminder', description: 'Set a reminder. Give either minutes from now or an absolute local time.', input_schema: { type: 'object', properties: { text: { type: 'string' }, minutes: { type: 'number' }, at: { type: 'string', description: 'YYYY-MM-DDTHH:MM local' } }, required: ['text'] } },
      { name: 'log_expense', description: 'Log an expense in KSAN Finance (CAD).', input_schema: { type: 'object', properties: { amount: { type: 'number' }, category: { type: 'string' }, note: { type: 'string' } }, required: ['amount'] } },
      { name: 'add_note', description: 'Save a quick note.', input_schema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' } }, required: ['body'] } },
      { name: 'add_deadline', description: 'Add a school deadline (exam, quiz, assignment, lab, project) to Academics.', input_schema: { type: 'object', properties: { title: { type: 'string' }, course: { type: 'string' }, kind: { type: 'string', enum: ['exam', 'quiz', 'assignment', 'lab', 'project'] }, due: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['title', 'due'] } },
      { name: 'open_app', description: 'Open a KSAN OS app window by name.', input_schema: { type: 'object', properties: { app: { type: 'string' } }, required: ['app'] } },
      { name: 'get_overview', description: 'Read the user\'s upcoming tasks, school deadlines, calendar and reminders.', input_schema: { type: 'object', properties: {} } },
      { name: 'search', description: 'Search the user\'s KSAN data (tasks, notes, journal, expenses, files…).', input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
    ];
    function system() {
      var s = 'You are the assistant built into KSAN OS, a personal operating system website. Be brief and practical; plain text, short lists. Today is ' + new Date().toDateString() + ' (local time). Use the tools to act on the user\'s KSAN data when asked. The user studies Avionics Technology.';
      if (cfg.share) { s += '\n\nCurrent KSAN snapshot:\n' + overview() + '\n\nGrades: ' + gpaText(); }
      return s;
    }
    function claude(q) {
      convo.push({ role: 'user', content: q }); convo = convo.slice(-16);
      var thinking = add('bot pending', '<span class="as-dots"><i></i><i></i><i></i></span>'), steps = 0;
      function call() {
        return fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: cfg.model, max_tokens: 1024, system: system(), tools: TOOLS, messages: convo }),
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status)); return j; }); })
          .then(function (j) {
            convo.push({ role: 'assistant', content: j.content });
            var uses = j.content.filter(function (c) { return c.type === 'tool_use'; });
            if (j.stop_reason === 'tool_use' && uses.length && steps++ < 4) {
              var results = uses.map(function (u) { var out; try { out = ACT[u.name] ? ACT[u.name](u.input || {}) : 'Unknown tool'; } catch (e) { out = 'Error: ' + e.message; } add('tool', '⚙ ' + esc(u.name.replace('_', ' ')) + ' · ' + esc(String(out).split('\n')[0])); return { type: 'tool_result', tool_use_id: u.id, content: String(out) }; });
              convo.push({ role: 'user', content: results }); return call();
            }
            var text = j.content.filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('\n').trim();
            thinking.remove(); say(text || 'Done.');
          });
      }
      return call().catch(function (e) { thinking.remove(); convo.pop(); say('Claude request failed: ' + e.message + '\nCheck the key and model in ⚙. Local commands still work.'); });
    }

    function send(q) {
      q = String(q || '').trim(); if (!q || busy) return;
      add('me', esc(q)); remember('u', q); ta.value = ''; ta.style.height = '';
      var handled = null; try { handled = local(q); } catch (e) { handled = say('That broke: ' + e.message); }
      if (handled) return;
      if (cfg.mode === 'claude' && cfg.key) { busy = true; host.classList.add('busy'); claude(q).then(function () { busy = false; host.classList.remove('busy'); }); return; }
      say('I can\'t answer that offline. Try **help** to see what I can do here' + (cfg.key ? '.' : ', or add your own Claude API key in ⚙ for open-ended questions.'));
    }

    function settings() {
      var p = $('[data-panel]'); p.hidden = !p.hidden; if (p.hidden) return;
      p.innerHTML = '<label class="as-row"><input type="checkbox" data-c="mode"' + (cfg.mode === 'claude' ? ' checked' : '') + '> Use Claude for anything local mode can\'t handle</label>' +
        '<label>Anthropic API key<input type="password" data-c="key" value="' + esc(cfg.key) + '" placeholder="sk-ant-…" autocomplete="off" spellcheck="false"></label>' +
        '<label>Model<input data-c="model" value="' + esc(cfg.model) + '" spellcheck="false"></label>' +
        '<label class="as-row"><input type="checkbox" data-c="share"' + (cfg.share ? ' checked' : '') + '> Send a short snapshot (due tasks, deadlines, grades) with each question</label>' +
        '<p class="as-warn">The key is saved in this browser\'s storage on this device only and is sent directly to Anthropic when you ask something. Anyone who can use this browser can read it, so only add it on your own device, and set a spending limit in the Anthropic Console. KSAN\'s sign-in does not protect it.</p>' +
        '<div class="as-row"><button type="button" class="btn small" data-save>Save</button><button type="button" class="btn small" data-forget>Forget key</button></div>';
      p.querySelector('[data-save]').addEventListener('click', function () { cfg.mode = p.querySelector('[data-c=mode]').checked ? 'claude' : 'local'; cfg.key = p.querySelector('[data-c=key]').value.trim(); cfg.model = p.querySelector('[data-c=model]').value.trim() || 'claude-sonnet-5-5'; cfg.share = p.querySelector('[data-c=share]').checked; saveCfg(); p.hidden = true; say(cfg.mode === 'claude' && cfg.key ? 'Claude mode is on (' + cfg.model + '). Local commands still run first, offline.' : 'Local mode. Everything stays on this device.'); });
      p.querySelector('[data-forget]').addEventListener('click', function () { cfg.key = ''; cfg.mode = 'local'; saveCfg(); p.hidden = true; say('Key removed from this browser.'); });
    }

    $('[data-set]').addEventListener('click', settings);
    $('[data-clear]').addEventListener('click', function () { log = []; convo = []; store(LOG_KEY, log); list.innerHTML = ''; greet(); });
    $('[data-form]').addEventListener('submit', function (e) { e.preventDefault(); send(ta.value); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ta.value); } });
    ta.addEventListener('input', function () { ta.style.height = ''; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
    function greet() { add('bot', md('Hi, I\'m your KSAN assistant. ' + quick() + '\nType **help** for what I can do.')); }
    drawHead(); chips();
    if (log.length) log.slice(-12).forEach(function (x) { add(x.r === 'u' ? 'me' : 'bot', x.r === 'u' ? esc(x.t) : md(x.t)); }); else greet();
    return { send: send, focus: function () { ta.focus(); } };
  };
  window.KSANAssistant.takeDate = takeDate;
})();
