/* =====================================================================
   KSAN OS — editable content.
   Everything the OS apps display lives here. Edit text freely; keep the
   quotes, commas and brackets. Anything marked example: true shows an
   EXAMPLE label in the interface.
   ===================================================================== */
window.KSAN_DATA = {

  profile: {
    handle: 'operator',
    tagline: 'Avionics · embedded systems · machines',
    bio: 'Avionics technology student, former flight attendant and habitual tinkerer. KSAN is the workspace: builds, repairs, notes and the long list of things still to learn.',
    facts: [
      ['Focus', 'Avionics, embedded systems'],
      ['Background', 'Five years of cabin crew'],
      ['Off-hours', 'Cars, repairs, 3D printing'],
    ],
    email: '',            /* put a public contact address here, e.g. 'hello@yourdomain.com' */
    links: [],            /* e.g. [['GitHub', 'https://github.com/yourname']] */
  },

  /* ---------- Projects Hub ---------- */
  projects: [
    {
      id: 'majin-cb', code: 'PRJ-003', name: 'M.A.J.I.N CB', status: 'active', page: 'project-majin-cb.html',
      summary: 'ESP32 landing gear position, actuation and warning system in a 3D-printed F-22 model.',
      tags: ['ESP32', 'C++', 'servos', '3D print'],
      phases: [['Proposal & logic', 'done'], ['Breadboard', 'done'], ['Firmware v1', 'done'], ['Airframe print', 'done'], ['Upgrade build', 'done'], ['Competition: 1st place', 'done']],
      docs: [
        ['Concept', 'A selector commands the gear, two mirrored SG90 servos move it, micro limit switches confirm it, and LEDs plus a buzzer report it.'],
        ['Logic', 'GEAR_UNSAFE = S · ~N~: DOWN selected but not confirmed down.'],
        ['Firmware', 'v1 final: mirrored servos, two position switches, read-only Wi-Fi dashboard, power-up self-test.'],
        ['Upgrade', 'Three ESP32s: U1 hub, U2 2.8" touch display with a cross-bar menu, U3 camera. Three gear servos, six lamps, fault injection, ESP-NOW link.'],
        ['Result', 'Won 1st place in the competition, December 2026. Try the virtual copy at majin.html.'],
      ],
      gallery: ['Breadboard', 'Airframe', 'Control panel'],
    },
    {
      id: 'esp32-radar', code: 'PRJ-004', name: 'ESP32 sweeping radar + Wi-Fi dashboard', status: 'active', page: 'project-esp32-radar.html',
      summary: 'A servo sweeps a distance sensor across an arc; the ESP32 hosts its own Wi-Fi network and streams each reading to a live radar dashboard in any browser.',
      tags: ['ESP32', 'servo', 'sensor', 'Wi-Fi', 'dashboard'],
      phases: [['Concept', 'done'], ['Hardware', 'now'], ['Firmware', ''], ['Dashboard', ''], ['Polish', '']],
      docs: [['Concept', 'Angle + distance per servo step, plotted as a sweeping radar scope.'], ['Now', 'Hardware phase: settle the sensor, servo pins and sweep step.'], ['Preview', 'Open the Radar app for a simulated dashboard.']],
      gallery: ['Sensor mount', 'Dashboard'],
    }
  ],

  /* ---------- Planner (built-in dates; your own events are saved in the browser) ---------- */
  events: [
    { date: '2026-12-25', title: 'Christmas Day', type: 'event' },
    { date: '2026-12-26', title: 'Boxing Day', type: 'event' },
    { date: '2027-01-01', title: "New Year's Day", type: 'event' },
    { date: '2027-02-15', title: 'Example: project demo milestone', type: 'milestone', example: true },
  ],
  countdowns: [
    { title: 'New Year 2027', date: '2027-01-01T00:00' },
  ],

  /* ---------- Goals & achievements ---------- */
  milestones: [
    { title: 'Five years as cabin crew', state: 'done', note: 'Completed before moving into avionics.' },
    { title: 'Avionics Technology diploma', state: 'progress', note: 'In progress.' },
    { title: 'M.A.J.I.N CB firmware v1', state: 'done', note: 'Final firmware working.' },
    { title: 'CompTIA Security+', state: 'locked', note: 'Planned.' },
    { title: 'CompTIA CySA+', state: 'locked', note: 'Planned, after Security+.' },
    { title: 'Gas Turbine Technician program', state: 'locked', note: 'Planned.' },
    { title: 'AME-E licence', state: 'locked', note: 'Requires logged experience and exams.' },
    { title: 'FAA A&P certificate', state: 'locked', note: 'Long-term, for international work.' },
  ],

  /* ---------- Knowledge Library ---------- */
  library: [
    { cat: 'Electrical', title: "Ohm's law & power", body: 'V = I × R. Power P = V × I = I² × R = V² / R. Series resistances add; parallel: 1/Rt = 1/R1 + 1/R2 + …' },
    { cat: 'Electrical', title: 'Kirchhoff\'s laws', body: 'KCL: currents into a node sum to zero. KVL: voltage drops around any closed loop sum to zero.' },
    { cat: 'Digital', title: 'Boolean basics', body: 'AND: A·B. OR: A + B. NOT: ~A~ (overbar). De Morgan: ~A·B~ = ~A~ + ~B~ and ~A + B~ = ~A~ · ~B~. A gear-unsafe warning is S · ~N~: selected down, not confirmed down.' },
    { cat: 'Digital', title: 'Pull-up resistors', body: 'A pull-up holds an input HIGH until a switch pulls it to ground, so an open switch never floats. Many MCUs have internal pull-ups (e.g. INPUT_PULLUP on ESP32).' },
    { cat: 'Avionics', title: 'ARINC 429 at a glance', body: 'One-way serial bus: one transmitter, up to 20 receivers. 32-bit words with an 8-bit label, SDI, data, SSM and odd parity. High speed 100 kbit/s, low speed 12.5 kbit/s.' },
    { cat: 'Avionics', title: 'Three greens', body: 'A green light per gear leg confirms down-and-locked. Red means a leg is in transit or disagrees with the handle. No lights with the gear up and locked.' },
    { cat: 'Embedded', title: 'I²C vs SPI', body: 'I²C: two wires (SDA, SCL), addressed devices, slower. SPI: four wires (MOSI, MISO, SCK, CS), one chip-select per device, faster, full duplex.' },
    { cat: 'Embedded', title: 'Hobby servo signal', body: 'Standard servos read a pulse about every 20 ms (50 Hz). Pulse width of roughly 1–2 ms sets the position; many SG90s accept a wider range.' },
    { cat: 'Automotive', title: 'Add-a-circuit fuse taps', body: 'Plugs into a fuse slot and adds a second fused circuit. The original fuse goes in the lower slot, the new circuit\'s fuse in the upper slot. Orientation matters.' },
    { cat: 'Security', title: 'CIA triad', body: 'Confidentiality, integrity, availability: the three properties most security controls exist to protect.' },
  ],
  resources: [
    ['FAA handbooks & manuals', 'https://www.faa.gov/regulations_policies/handbooks_manuals'],
    ['Transport Canada · aviation', 'https://tc.canada.ca/en/aviation'],
    ['Espressif ESP32 docs', 'https://docs.espressif.com/'],
    ['CompTIA certifications', 'https://www.comptia.org/certifications'],
  ],

  /* ---------- Aviation Center: ATA 100 chapter reference ---------- */
  ata: [
    ['21', 'Air conditioning', 'Pressurization, cooling, heating and distribution.'],
    ['22', 'Auto flight', 'Autopilot, flight director, autothrottle and yaw damper.'],
    ['23', 'Communications', 'VHF/HF radios, interphone, cockpit voice recorder.'],
    ['24', 'Electrical power', 'Generation, distribution, batteries and external power.'],
    ['31', 'Indicating & recording', 'Instrument panels, warnings, flight data recorder.'],
    ['32', 'Landing gear', 'Extension, retraction, brakes, steering, position and warning.'],
    ['33', 'Lights', 'Flight deck, cabin, exterior and emergency lighting.'],
    ['34', 'Navigation', 'Air data, inertial, radio nav, GPS and weather radar.'],
    ['73', 'Engine fuel & control', 'Fuel distribution and controls, including FADEC.'],
  ],

  /* ---------- Media Gallery (add src: 'images/file.jpg' when you have photos) ---------- */
  media: [
    { cat: 'Projects', title: 'Gear system breadboard', src: '' },
    { cat: 'Projects', title: 'Indication panel', src: '' },
    { cat: 'Projects', title: 'Radar sensor mount', src: '' },
    { cat: 'Renders', title: 'Airframe render', src: '' },
    { cat: 'Renders', title: 'Console enclosure concept', src: '' },
    { cat: 'Vehicles', title: '1998 Camry LE', src: '' },
    { cat: 'Vehicles', title: '2009 328i', src: '' },
    { cat: 'Vehicles', title: 'Civic, side profile', src: '' },
    { cat: 'Vehicles', title: 'Switch panel install', src: '' },
    { cat: 'Workshop', title: 'Bench setup', src: '' },
    { cat: 'Workshop', title: 'Printer, first layers', src: '' },
  ],

  /* ---------- Quote widget: unattributed working maxims ---------- */
  maxims: [
    'Aviate, navigate, communicate.',
    'Measure twice, cut once.',
    'If it isn\'t written down, it didn\'t happen.',
    'Slow is smooth. Smooth is fast.',
    'Leave it better than you found it.',
    'Trust, then verify.',
    'Fix the cause, not the symptom.',
    'Every wire tells a story; label it.',
  ],

  /* Resume: placeholder rows. Replace each [when, title, line] with your own. */
  resume: [
    ['Profile', [['—', 'Your headline here', 'One or two sentences on who you are and what you are looking for.']]],
    ['Education', [['20XX — 20XX', 'Program name', 'School · key courses or achievements.'], ['20XX — 20XX', 'Program name', 'School · key courses or achievements.']]],
    ['Experience', [['20XX — 20XX', 'Role title', 'Company · one line on what you did and the result.'], ['20XX — 20XX', 'Role title', 'Company · one line on what you did and the result.'], ['20XX — 20XX', 'Role title', 'Company · one line on what you did and the result.']]],
    ['Certifications', [['20XX', 'Certification name', 'Issuing body.'], ['planned', 'Certification name', 'Issuing body.']]],
    ['Skills', [['tools', 'Skill · skill · skill', 'Add the tools, systems and techniques you want highlighted.']]],
  ],
};
