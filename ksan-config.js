/* =====================================================================
   KSAN — site-wide status. Edit this file on GitHub to change what the
   desktop and KSAN OS show as your current top priority.
   (Things typed inside the site save only in that one browser; this
   file is the one place that updates everywhere.)
   ===================================================================== */
window.KSAN_CONFIG = {
  priority: {
    title: 'M.A.J.I.N CB v2 build',
    detail: 'Upgrade build from the working v1: desk console and a camera watching the whole undercarriage.',
    category: 'Project',          /* e.g. Project, School, Vehicle, Personal */
    level: 'high',                /* high | medium | low  (sets the colour) */
    due: '',                      /* optional, YYYY-MM-DD, shows a countdown */
    link: 'project-majin-cb.html' /* optional page to open */
  },
  next: [                         /* up to three "after that" items */
    'Civic: replace the alternator',
    '328i: valve cover gasket + steering rack',
    'ESP32 radar: finish the hardware',
  ],
  status: 'nominal',              /* shown in the top bar */
  updated: '2026-12-06',
};
