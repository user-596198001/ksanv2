/* desktop.html: live school + garage snapshots */
(function () {
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var s = document.querySelector('[data-dschool]');
  if (s && window.KSANAcademics) {
    var A = window.KSANAcademics.summary(), next = A && A.deadlines[0];
    var days = next ? Math.round((new Date(next.due + 'T00:00') - new Date(new Date().toDateString())) / 864e5) : null;
    s.innerHTML = '<div class="snap-big"><b>' + (A && A.gpa != null ? A.gpa.toFixed(2) : '—') + '</b><span>cumulative GPA</span></div>' +
      '<dl class="kv"><dt>Average</dt><dd>' + (A && A.avg != null ? A.avg.toFixed(1) + '%' : 'enter grades') + '</dd><dt>Graded</dt><dd>' + (A ? A.graded + ' of ' + A.courses.length + ' courses' : '—') + '</dd><dt>Next up</dt><dd>' + (next ? esc(next.title) + ' · ' + (days === 0 ? 'today' : days < 0 ? Math.abs(days) + 'd late' : 'in ' + days + 'd') : 'nothing due') + '</dd></dl>';
  }
  var g = document.querySelector('[data-dgarage]'), G = window.GARAGE || [];
  if (g && G.length) {
    var own = G.filter(function (c) { return c.category === 'owned'; }), op = own.filter(function (c) { return c.status === 'operational'; }), car = op[0] || own[0] || G[0];
    var paint = {}; try { paint = JSON.parse(localStorage.getItem('ksan.garage.paint') || '{}'); } catch (e) {}
    g.innerHTML = '<div class="snap-car" style="--paint:' + esc(paint[car.id] || car.color || '#c8c3b8') + '">' + (window.KSANCarSketch ? window.KSANCarSketch(car, { mini: true }) : '') + '</div><div class="snap-name"><b>' + esc(car.year + ' ' + car.make + ' ' + car.model) + '</b><span class="pill ' + (car.status === 'operational' ? 'active' : 'down') + '">' + (car.status === 'operational' ? 'Daily driver' : 'In the shop') + '</span></div>';
    var sum = document.querySelector('[data-dgsum]'); if (sum) sum.textContent = op.length + ' running · ' + (own.length - op.length) + ' in the shop';
  }
})();
