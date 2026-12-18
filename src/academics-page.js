/* academics.html: mount the hub, honour #grades / #deadlines / #counter … */
(function () {
  var host = document.querySelector('[data-academics-page]'); if (!host || !window.KSANAcademics) return;
  var v = location.hash.slice(1), ok = /^(map|planner|overview|grades|deadlines|tools|counter|resume)$/.test(v);
  var A = window.KSANAcademics(host, { view: ok ? v : "map" });
  addEventListener('hashchange', function () { var h = location.hash.slice(1); if (/^(map|planner|overview|grades|deadlines|tools|counter|resume)$/.test(h)) A.go(h); });
})();
