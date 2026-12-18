
    /* ============================================================ start-up */
    function motd() {   /* minimal, unbranded welcome (run `motd` to see it) */
      var CF = api.cfg() || {}, P = CF.priority, open = api.tasks().filter(function (t) { return !t.done; }).length;
      line(C.dim(new Date().toLocaleString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · ' + Object.keys(CMD).length + ' commands') +
        (P ? '\n' + C.acc('▲ ') + esc(P.title) : '') + '\n' + C.dim(open + ' open tasks · ') + C.link('help', 'help') + C.dim(' · ') + C.link('tour', 'tour') + C.dim(' · F1 command list'));
    }
    /* v3.2: a host page can add its own commands (the Linux page uses this) */
    if (typeof api.extend === 'function') { try { api.extend({ def: def, C: C, line: line, fail: fail, need: need, table: table, esc: esc, pad: pad, lpad: lpad, flags: flags, num: num, run: function (c) { return submit(c); } }); } catch (e) { console.error(e); } }
    drawPrompt();
    if (opts.motd) motd();
    if (!opts.noFocus) setTimeout(function () { if (body.isConnected) input.focus(); }, 60);
    return { run: submit, count: Object.keys(CMD).length, focus: function () { input.focus(); } };
  };
})();
