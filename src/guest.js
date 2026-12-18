/* KSAN guest home: blade sections and the inline arcade (lite session). */
(function () {
  'use strict';
  var root = document.querySelector('[data-guest-home]'); if (!root) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var track = $('[data-gtrack]'), N = 3, k = 0;
  try { k = Math.max(0, Math.min(N - 1, +sessionStorage.getItem('gx.blade') || 0)); } catch (e) {}
  function go(i) {
    k = (i + N) % N; track.style.setProperty('--k', k);
    try { sessionStorage.setItem('gx.blade', k); } catch (e) {}
    $$('[data-gb]').forEach(function (b) { b.setAttribute('aria-selected', String(+b.dataset.gb === k)); });
    $$('.gx-panel').forEach(function (p, j) { if (j === k) p.removeAttribute('aria-hidden'); else p.setAttribute('aria-hidden', 'true'); });
  }
  go(k);
  $$('[data-gb]').forEach(function (b) { b.addEventListener('click', function () { go(+b.dataset.gb); }); });
  document.addEventListener('keydown', function (e) {
    if (e.target.closest('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || !win.hidden) return;
    var key = e.key.toLowerCase();
    if (key === 'arrowright' || key === 'e') { go(k + 1); e.preventDefault(); } else if (key === 'arrowleft' || key === 'q') { go(k - 1); e.preventDefault(); }
  });
  var sx = null;
  $('.gx-view').addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') sx = e.clientX; }, { passive: true });
  $('.gx-view').addEventListener('pointerup', function (e) { if (sx == null) return; var dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 60) go(k + (dx < 0 ? 1 : -1)); }, { passive: true });

  /* arcade: load games.css + games.js on first open, mount once, pause when closed */
  var win = $('[data-arcade-win]'), host = $('[data-arcade-host]'), arc = null, loading = false;
  function load(cb) {
    if (window.KSANArcade) return cb();
    if (loading) return; loading = true;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'games.css'; document.head.appendChild(l);
    var s = document.createElement('script'); s.src = 'games.js'; s.onload = cb; s.onerror = function () { host.innerHTML = '<p style="padding:20px">The arcade could not load. Check your connection and try again.</p>'; loading = false; }; document.head.appendChild(s);
  }
  function open() {
    win.hidden = false; document.body.classList.add('gx-arc-open');
    load(function () { if (!arc) arc = window.KSANArcade(host, {}); });
    $('[data-arcade-close]').focus();
  }
  function close() { win.hidden = true; document.body.classList.remove('gx-arc-open'); if (arc && arc.stop) arc.stop(); arc = null; host.innerHTML = ''; $('[data-arcade]').focus(); }
  $('[data-arcade]').addEventListener('click', open);
  $('[data-arcade-close]').addEventListener('click', function (e) { e.stopPropagation(); close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !win.hidden) close(); });
})();
