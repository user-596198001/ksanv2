/* =====================================================================
   KSAN garage — your vehicles. Used by garage.html and the Garage app
   in KSAN OS. Edit on GitHub; keep the quotes and commas.

   category: "owned"  = yours now
             "target" = want to buy (always shown locked, never as owned)
             "dream"  = long-term dream collection
   status (owned only): "operational" | "down"
   location: where a non-operational car is sitting (shown when down)
   example: true adds an EXAMPLE label (for ideas not yet confirmed)
   body: "sedan" | "hatch" | "suv" | "coupe"
   photos: ["images/garage/camry-1.jpg", ...]  pictures everyone can see
           (upload them to the repo). Photos added on the Garage page itself
           are kept in that browser only.
   color: paint colour for the drawing, e.g. "#c9ccd1"
   price / saved: CAD. Savings logged on the page stay in that browser.
   ===================================================================== */
window.GARAGE = [
  /* ---------- OPERATIONAL ---------- */
  {
    id: "camry", category: "owned", status: "operational",
    year: "1998", make: "Toyota", model: "Camry LE", trim: "XV20 · 2.2L sedan",
    body: "sedan", photo: "", color: "#c8c3b8",
    note: "Current daily driver, standing in while the Civic is down.",
    specs: { "Engine": "2.2L i4 (5S-FE)", "Output": "133 hp", "Generation": "XV20 (1997–2001)", "Role": "Daily driver" },
    mods: [],
    needs: []
  },

  /* ---------- NON-OPERATIONAL ---------- */
  {
    id: "civic", category: "owned", status: "down",
    location: "Not set",
    year: "2007", make: "Honda", model: "Civic", trim: "8th gen · 1.8L sedan",
    body: "sedan", photo: "", color: "",
    note: "Out of service with a failed alternator.",
    specs: { "Engine": "1.8L R18 i4, SOHC i-VTEC", "Output": "140 hp", "Odometer": "~330,000 km", "Fault": "Alternator" },
    mods: ["FM transmitter hardwired via add-a-circuit fuse tap", "Ignition switch replaced with toggle switches"],
    needs: [{ item: "Replace the alternator", done: false }, { item: "Check battery and charging after the swap", done: false }]
  },
  {
    id: "328i", category: "owned", status: "down",
    location: "Not set",
    year: "2009", make: "BMW", model: "328i", trim: "E9x · 3.0L inline-6",
    body: "sedan", photo: "", color: "#2b3440",
    note: "Off the road until the oil leak and steering are sorted.",
    specs: { "Engine": "3.0L i6 (N52)", "Output": "230 hp", "Generation": "E9x 3 Series" },
    mods: [],
    needs: [{ item: "Valve cover gasket replacement", done: false }, { item: "Steering rack repair", done: false }]
  },

  /* ---------- TARGETS (short term) ----------
     about:   description (blank line = new paragraph)
     build:   stages in order; output = "hp · lb-ft" (first number drives the bar)
     sitsAt:  the stage the finished car will sit at
     Power figures are estimates from published tuner claims (crank, 91–93
     octane); real numbers vary by tuner, fuel, weather and the car. */
  {
    id: "c300", category: "target",
    year: "2015–2021", make: "Mercedes-Benz", model: "C300", trim: "W205 · 2.0T sedan · AMG Line",
    body: "sedan", color: "#d9dadc", interior: "Cream / white interior",
    price: 28000, saved: 0, priority: "Short term", timeline: "Next 1–2 years",
    about: "The W205 is the C-Class that finally looked like a small S-Class: long hood, short overhangs and a cabin that still feels expensive years later. The target is an AMG Line sedan in white or polar silver over a cream interior (Silk Beige or Macchiato Beige leather), with the open-pore wood trim and the floating centre screen. A 2019+ facelift adds the M264 engine, the 9G-TRONIC everywhere, the digital cluster and the newer steering wheel, so it's worth the stretch if the budget allows.\n\nUnder the hood is a 2.0L twin-scroll turbo four (M274 to 2018, M264 from 2019) that Mercedes tuned for smoothness rather than power. That leaves easy headroom: a flash alone wakes up the mid-range, and a downpipe, intake and intercooler let it hold boost on hot days and up long Alberta grades. RWD is the purer drive; 4MATIC is the smart pick for Calgary winters.\n\nThe finished car stays a clean, OEM-plus daily: Stage 2 on 93 octane, lowered slightly, on AMG-style 19s with proper winter tires on a second set of wheels. Quick, quiet when it needs to be, and still comfortable on a long drive.",
    sitsAt: { stage: "Stage 2", label: "Stage 2 · 93 octane · OEM-plus daily", output: "~290 hp · ~330 lb-ft" },
    build: [
      { stage: "Stock", output: "241 hp · 273 lb-ft", parts: ["2015–2018 M274 (2019+ M264: 255 hp · 273 lb-ft)", "Baseline service: plugs, oil, transmission fluid, carbon check"] },
      { stage: "Stage 1", output: "~270 hp · ~310 lb-ft", parts: ["ECU flash tune on stock hardware (91–93 octane)", "Throttle mapping and top-speed limiter removed", "Fresh spark plugs one step colder"] },
      { stage: "Stage 2", output: "~290 hp · ~330 lb-ft", parts: ["Catted downpipe", "Cold-air intake", "Upgraded front-mount intercooler", "Stage 2 tune matched to the hardware"] },
      { stage: "Chassis & look", output: "~290 hp · ~330 lb-ft", parts: ["Lowering springs (~1 in drop)", "19 in AMG-style wheels, staggered", "Gloss black grille, mirror caps and badges", "Separate winter wheel and tire set"] }
    ],
    buildNote: "Estimates from published tuner figures for the W205 C300. Expect differences between tuners, fuel quality and RWD vs 4MATIC. A downpipe may affect emissions compliance; check local rules.",
    specs: { "Engine": "2.0L turbo i4 (M274 / M264 from 2019)", "Stock output": "241 hp (to 2018) · 255 hp (2019+)", "Planned output": "~290 hp · ~330 lb-ft (Stage 2)", "Gearbox": "7G-TRONIC (2015) · 9G-TRONIC (2016+)", "Drive": "RWD or 4MATIC AWD" }
  },
  {
    id: "320i", category: "target",
    year: "2012–2019", make: "BMW", model: "320i", trim: "F30 · 2.0T sedan · M Sport",
    body: "sedan", color: "#e4e6e9", interior: "Cream / white interior",
    price: 20000, saved: 0, priority: "Short term", timeline: "Next 1–2 years",
    about: "The F30 is the 3 Series at its most balanced: near 50/50 weight, a low seating position and hydraulic-feeling steering in M Sport form. The target is an M Sport sedan in Alpine White or Mineral Grey over Ivory White or Venetian Beige Dakota leather, ideally with the sport seats and the 8-speed ZF.\n\nThe 320i is the sleeper of the range. Up to 2016 it uses the same N20 2.0L turbo as the 328i, just detuned in software to 180 hp. A flash tune unlocks most of the gap straight away, which makes it one of the best value tuning platforms BMW ever built. 2017+ cars get the B46/B48, which is even stronger. Watch the N20's timing chain guides on earlier cars and buy one with service history.\n\nThe finished car sits at Stage 2: tuned past a stock 328i, sharper on M Sport suspension with an M Performance-style exhaust, on 19s, with a separate winter set. A proper driver's car for the price of a used compact.",
    sitsAt: { stage: "Stage 2", label: "Stage 2 · 93 octane · M Sport daily", output: "~250 hp · ~290 lb-ft" },
    build: [
      { stage: "Stock", output: "180 hp · 200 lb-ft", parts: ["N20 2.0L turbo, detuned from the 328i's 240 hp", "Baseline: timing chain check, valve cover, oil filter housing gasket"] },
      { stage: "Stage 1", output: "~235 hp · ~260 lb-ft", parts: ["Flash tune (bootmod3 / MHD class) on stock hardware", "Colder spark plugs, fresh ignition coils", "8-speed transmission flash for quicker shifts"] },
      { stage: "Stage 2", output: "~250 hp · ~290 lb-ft", parts: ["Catted downpipe", "Upgraded front-mount intercooler", "Intake / chargepipe upgrade (the plastic stock one cracks under boost)", "Stage 2 tune matched to the hardware"] },
      { stage: "Chassis & look", output: "~250 hp · ~290 lb-ft", parts: ["M Sport suspension or quality coilovers", "19 in M-style staggered wheels", "Gloss black kidneys and M Performance-style exhaust", "Separate winter wheel and tire set"] }
    ],
    buildNote: "Estimates from published tuner figures for the N20 320i. 2017+ B46/B48 cars start higher and tune further. A downpipe may affect emissions compliance; check local rules.",
    specs: { "Engine": "2.0L turbo i4 (N20 to 2016 · B46/B48 2017+)", "Stock output": "180 hp · 200 lb-ft", "Planned output": "~250 hp · ~290 lb-ft (Stage 2)", "Gearbox": "8-speed auto or 6-speed manual", "Drive": "RWD or xDrive AWD" }
  },

  {
    id: "a3", category: "target",
    year: "2017+", make: "Audi", model: "A3", trim: "8V facelift · 2.0T sedan",
    body: "sedan", color: "#8a1c22",
    price: 0, saved: 0, priority: "Short term", timeline: "Next 1–2 years",
    about: "The facelifted 8V A3 sedan is the compact Audi done properly: a tight 4.46 m body on a 2.64 m wheelbase, a cabin that feels a class above, and the option of the virtual cockpit. Canadian cars came as a front-drive 2.0 TFSI or a quattro with more power.",
    specs: { "Engine": "2.0L turbo i4 (2.0 TFSI)", "Output": "186 hp (FWD) · 220 hp, 258 lb-ft (quattro)", "Gearbox": "7-speed S tronic (FWD) · 6-speed (quattro)", "Drive": "FWD or quattro AWD", "Size": "4,458 mm long · 2,637 mm wheelbase" }
  },

  /* ---------- DREAM COLLECTION ---------- */
  {
    id: "m2", category: "dream",
    year: "2023+", make: "BMW", model: "M2", trim: "G87 · coupe",
    body: "coupe", color: "#2f6fed",
    price: 95000, saved: 0, priority: "Long term", timeline: "5+ years",
    about: "The G87 M2 is the smallest M car with the full M engine: the S58 twin-turbo straight-six from the M3 and M4 in a short, rear-drive coupe, with a six-speed manual still on the menu.",
    specs: { "Engine": "3.0L twin-turbo i6 (S58)", "Output": "453 hp (2023–24) · 473 hp (2025+)", "Gearbox": "6-speed manual or 8-speed M Steptronic", "Drive": "RWD" }
  },
  {
    id: "911", category: "dream",
    year: "2020+", make: "Porsche", model: "911 Carrera S", trim: "992 · coupe",
    body: "coupe", color: "#c9ccd1",
    price: 180000, saved: 0, priority: "Long term", timeline: "5+ years",
    about: "The 992 is the eighth generation of the 911: rear-engined, twin-turbo flat-six, and every Carrera now shares the wide rear body that used to be reserved for all-wheel-drive models.",
    specs: { "Engine": "3.0L twin-turbo flat-6", "Output": "443 hp (992.1 Carrera S)", "Gearbox": "8-speed PDK or 7-speed manual", "Drive": "RWD (Carrera 4S: AWD)" }
  }
];
