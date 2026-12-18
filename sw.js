/* KSAN offline cache (service worker). Lets KSAN install as an app and
   run without internet. The version below changes on every rebuild, so
   visitors pick up new files on their next visit. */
var VERSION = 'ksan-cb7f9b4de0';
var FILES = [
"./",
"404.html",
"academics-page.js",
"academics.css",
"academics.html",
"academics.js",
"admin.css",
"admin.html",
"admin.js",
"apple-touch-icon.png",
"assistant.js",
"car-sketch.js",
"chess.html",
"chess.js",
"counter.js",
"demo.css",
"demo.html",
"demo.js",
"desktop.html",
"desktop.js",
"entrance.css",
"entrance.js",
"favicon.svg",
"games.css",
"games.js",
"gaming.css",
"gaming.html",
"gaming.js",
"garage-data.js",
"garage.css",
"garage.html",
"garage.js",
"guest.css",
"guest.html",
"guest.js",
"home.css",
"icon-192.png",
"icon-512.png",
"icon-maskable-512.png",
"index.html",
"journal-data.js",
"journal.html",
"journal.js",
"klinux-avdojo.js",
"klinux-dojo.js",
"klinux.css",
"klinux.html",
"klinux.js",
"ksan-config.js",
"linux.html",
"majin.css",
"majin.html",
"majin.js",
"manifest.webmanifest",
"os-data.js",
"os.css",
"os.html",
"os.js",
"os3.css",
"project-esp32-radar.html",
"project-majin-cb.html",
"projects.html",
"radar.js",
"range-counter.js",
"script.js",
"shop.css",
"shop.html",
"shop.js",
"style.css",
"term.css",
"terminal.js",
"tv.css",
"tv.html",
"tv.js",
"apps/casino/casino.css",
"apps/casino/casino.js",
"apps/casino/index.html",
"apps/casino/components/animations.js",
"apps/casino/components/betting.js",
"apps/casino/components/leaderboard.js",
"apps/casino/components/statistics.js",
"apps/casino/components/wallet.js",
"apps/casino/assets/images/damask.svg",
"apps/casino/assets/images/felt.svg",
"apps/casino/assets/icons/baccarat.svg",
"apps/casino/assets/icons/blackjack.svg",
"apps/casino/assets/icons/chip.svg",
"apps/casino/assets/icons/dominoes.svg",
"apps/casino/assets/icons/logo.svg",
"apps/casino/assets/icons/mahjong.svg",
"apps/casino/assets/icons/pet.svg",
"apps/casino/assets/icons/plinko.svg",
"apps/casino/assets/icons/roulette.svg",
"apps/casino/assets/icons/slots.svg",
"apps/casino/assets/icons/tongits.svg",
"apps/casino/assets/sounds/big.wav",
"apps/casino/assets/sounds/card.wav",
"apps/casino/assets/sounds/chip.wav",
"apps/casino/assets/sounds/lose.wav",
"apps/casino/assets/sounds/spin.wav",
"apps/casino/assets/sounds/tick.wav",
"apps/casino/assets/sounds/win.wav",
"apps/casino/games/baccarat.js",
"apps/casino/games/blackjack.js",
"apps/casino/games/dominoes.js",
"apps/casino/games/mahjong.js",
"apps/casino/games/pet.js",
"apps/casino/games/plinko.js",
"apps/casino/games/roulette.js",
"apps/casino/games/slots.js",
"apps/casino/games/tongits.js"
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('ksan-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  var fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !fonts) return;           /* weather etc. go straight to the network */
  if (req.mode === 'navigate') {                                   /* pages: fresh when online, cached when not */
    e.respondWith(fetch(req).then(function (r) {
      var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); return r;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('./index.html'); });
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: !fonts }).then(function (hit) {   /* files: cached first, refreshed in the background */
    var net = fetch(req).then(function (r) {
      if (r && (r.ok || r.type === 'opaque')) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return r;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
