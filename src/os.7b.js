
  /* =====================================================================
     KSAN 3.1 — games. The code loads on first open (lazy), so the OS
     itself stays light: chess.js (engine + UI) and games.js (arcade).
     ===================================================================== */
  var loaded = {};
  K.load = function (src) {
    if (loaded[src]) return loaded[src];
    return (loaded[src] = new Promise(function (res, rej) {
      var el;
      if (/\.css$/.test(src)) { el = document.createElement('link'); el.rel = 'stylesheet'; el.href = src; el.onload = res; el.onerror = function () { rej(new Error('Could not load ' + src)); }; }
      else { el = document.createElement('script'); el.src = src; el.async = true; el.onload = res; el.onerror = function () { loaded[src] = null; rej(new Error('Could not load ' + src)); }; }
      document.head.appendChild(el);
    }));
  };
  Object.assign(I, {
    chess: '<path d="M9 20h6M8 17h8l-1-5h-6zM10 12V9.5L8.5 7.5 10 5h4l1.5 2.5L14 9.5V12"/><path d="M12 3v2"/>',
    games: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.5" r="1" fill="currentColor"/><circle cx="18" cy="13.5" r="1" fill="currentColor"/>',
  });
  [['checkmate', 'Checkmate', 'Beat the chess bot.', 'chess'], ['grandmaster', 'Grandmaster', 'Beat the Strong bot.', 'chess'], ['arcade', 'Arcade regular', 'Play every arcade game.', 'games'],
   ['greaser', 'Greaser', 'Land under 120 fpm in Final Approach.', 'plane'], ['sweeper', 'Sweeper', 'Clear a Medium or Hard minefield.', 'games'], ['serpent', 'Serpent', 'Score 300 in Snake.', 'games'], ['2048', 'Two thousand and forty-eight', 'Make a 2048 tile.', 'games']].forEach(function (a) { ACH.push(a); });
  function gameCtx(appId) { return { store: store, notify: function (t, b, ic) { notify(t, b, ic || appId, appId); }, award: award, log: function (t) { K.log(appId, t, 'games'); }, shareBase: location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'chess.html' }; }
  function lazyApp(body, files, mount) {
    body.innerHTML = '<div class="kempty">' + icon('games') + '<b>Loading…</b></div>';
    Promise.all(files.map(K.load)).then(function () { if (body.isConnected) mount(); }).catch(function (e) { body.innerHTML = '<div class="kempty"><b>Couldn\'t load the game</b><p>' + esc(e.message) + '. Check your connection, or open KSAN once while online so it can be cached.</p></div>'; });
  }
  app({ id: 'chess', title: 'Chess', file: 'chess.app', icon: 'chess', w: 1120, h: 720, flush: true, dock: false, desk: true, cat: 'Games', keys: 'chess bot engine board game play friend online multiplayer',
    render: function (body) { lazyApp(body, ['games.css', 'chess.js'], function () { window.KSANChess(body, gameCtx('chess')); K.log('chess', 'Opened Chess', 'chess'); }); } });
  app({ id: 'arcade', title: 'Arcade', file: 'arcade.app', icon: 'games', w: 820, h: 640, flush: true, desk: true, cat: 'Games', keys: 'games stack blocks 2048 mines minesweeper snake landing approach play',
    onArg: function (body, arg) { if (body._arc && arg) body._arc.start(arg); },
    render: function (body, arg) { lazyApp(body, ['games.css', 'games.js'], function () { body._arc = window.KSANArcade(body, Object.assign(gameCtx('arcade'), { start: arg })); }); } });
