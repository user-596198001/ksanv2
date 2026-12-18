# KSAN: architecture (v4)

KSAN is a static site. There is no server, framework or build step on the host.
`os.html` loads one script bundle (`os.js`) that runs the whole operating system
in the browser, plus `terminal.js` for the shell.

## Files

| File | Role |
|---|---|
| `os.html` | Shell markup: top bar, desktop layer, dock, palette, notification panel |
| `os.js` | The OS: window manager, apps, widgets, shell, core layer (generated, see below) |
| `terminal.js` | ksh: parser, pipes/redirects, 200+ commands, editor, tabs |
| `os.css`, `term.css`, `os3.css` | Base OS styles, terminal styles, KSAN 3 design layer |
| `os-data.js`, `garage-data.js`, `ksan-config.js` | Content you edit on GitHub |
| `sw.js`, `manifest.webmanifest` | Offline cache and installable-app metadata |
| `car-sketch.js` | Parametric vehicle drawings used by the showroom, Garage app and demo |
| `chess.js` | Chess engine (also runs in a Web Worker) and board UI; `chess.html` is the public page |
| `games.js`, `games.css` | Arcade; loaded only when the Arcade or Chess app opens |

`os.js` is assembled from source parts, in this order:

| Part | Contents |
|---|---|
| `os.1` | Helpers, settings, icons, notifications, achievements |
| `os.2` | Window manager, workspaces, snapping, shared task/note/event stores, music, weather |
| `os.3`, `os.3b`, `os.3c` | v2 apps (Library, Aviation, Terminal host, Radar, Bench, Focus, Sketch, eBank…) |
| `os.5` | **KSAN core**: data layer, VFS, activity, search, reminders, finance, garage, projects |
| `os.6` | Everyday apps: Tasks, Calculator, Clock, Contacts, Monitor, Activity, Editor, Viewer, Photos, Archive, Habits, Journal, Study |
| `os.7` | Major apps: Files, Finance, Garage, Projects, Settings, Dashboard |
| `os.7b` | Lazy loader (`K.load`) plus the Chess and Arcade apps |
| `os.4` | Desktop shell: widgets, palette, context menu, dock, keyboard, lock, launcher, boot |
| `os.8` | KSAN 3 shell upgrades: Start menu, quick settings, search, shortcuts, layouts, new widgets |

Everything runs inside one closure, so apps share helpers directly. The core is
also exposed as `window.KSAN_CORE` and is handed to ksh as `api.K`.

## Core services (`K`)

- **`K.data`**: schema version (3), migration from v2 (additive only), snapshots in
  IndexedDB (daily, before upgrade/import/restore/erase, last 12 kept), export,
  import (v2 and v3 formats), wipe, storage estimate.
- **`K.fs`**: virtual file system. Generated read-only views (`~/projects`,
  `~/garage`, `~/library`, `/apps`, `/proc`, `/var/log`) are rebuilt from live
  data. Your files live under `/home/operator` (text in `ksan.vfs`, binary
  files in IndexedDB). It supports read, write, mkdir, move, copy, trash/restore,
  import and an opener registry that picks the app for each file type. Files and
  ksh use the same tree, so a file written in one shows up in the other.
- **`K.log`**: the activity timeline (Activity Centre, Dashboard, `/var/log/ksan.log`).
- **`K.search`**: registry of searchers (tasks, reminders, notes, contacts, journal,
  expenses, services, project tasks, files). It feeds the command palette, Start and `lookup`.
- **`K.tasks`, `K.rem`, `K.clock`**: tasks with due dates and priorities;
  reminders and alarms, checked every 15 seconds.
- **`K.fin`**: one ledger shared with the terminal-only eBank. Expenses can link to
  a vehicle or project. The ledger also handles budgets with warnings, recurring
  bills that post once when due, savings goals and income schedules.
- **`K.garage`**: overlay on `garage-data.js`: profile, odometer, maintenance plans
  (due by km or months), service history, mods, parts, photos, acquisition costs
  and cost of ownership. Targets stay locked until marked acquired.
- **`K.proj`**: overlay on `os-data.js` projects plus your own: milestones, tasks with
  status, priority, due date and dependencies, budget, notes, parts, activity.
- **`K.contacts`, `K.habits`, `K.journal`**: simple collections.
- **`allEvents()`**: the calendar feed. It merges events, task due dates, reminders,
  milestones, maintenance due dates and bills.

Apps never write each other's storage directly. They call the core, and the core
emits events (`tasks`, `finance`, `garage`, `projects`, `vfs`, `activity`…) that
apps, widgets, badges and ksh listen to.

## Storage keys

All records live in `localStorage` under `ksan.*` (about 5 MB available).
Settings → Storage shows the breakdown per app. IndexedDB database `ksan`
holds `blobs` (imported files) and `snaps` (snapshots).

## Security and honesty

- The sign-in is a client-side gate, not protection. Data stays on the device.
- Nothing leaves the browser except the optional Open-Meteo weather lookup.
- ksh is a simulated shell over KSAN data. It has no access to the computer
  beyond what the browser allows (downloads, file pickers, the clipboard on request).

## Performance notes

- `os.js`, `terminal.js`, `chess.js`, `games.js` and `car-sketch.js` are minified copies of `src/`.
- Games load on first open. The chess bot searches in a Web Worker.
- The VFS tree is cached and rebuilt only after a change event (or every 4 s for live `/proc` views).

## Rebuilding `os.js` (only if you edit the source parts)

```
sh src/build_js.sh      # rebuilds os.js, terminal.js and the game files (minified if terser is installed)
python3 src/make_sw.py  # refreshes the offline cache list in sw.js
```


## v3.2 additions
| File | Role |
|---|---|
| academics.js / academics.css / academics.html | `KSANAcademics(host, ctx)`; data in `ksan.academics`; `.summary()` / `.ensure()` for other modules |
| counter.js | `KSANCounter(host)`, loaded by Academics on demand |
| assistant.js | `KSANAssistant(host, ctx)`, OS-only; settings in `ksan.assistant` |
| tv.js / tv.css / tv.html | `KSANTV(host, ctx)`; IndexedDB `ksan-tv` (meta + blobs); channel prefs in `ksan.tv` |
| linux.html / linux.js / linux.css | standalone tiling environment; storage prefixed `ksan.lx.` |
| src/os.10.js | registers academics, tv, assistant, linux apps; desk/dock; ask bar; calendar + search hooks; `os.html#app=<id>&arg=<x>` deep links |


## v3.3 additions
| File | Role |
|---|---|
| klinux.html / klinux.js / klinux.css | KLinux desktop; storage prefixed `ksan.lx.`; `window.KLinux` test hooks |
| engine/stockfish-18-lite-single.{js,wasm} | Stockfish 18 lite (GPLv3, see engine/Copying.txt), loaded lazily by chess.js in a worker |
| range-counter.js | `KSANRangeCounter(host)`, the DIGI 235 any-range counter |
| desktop.js | desktop.html school and garage snapshots |
| src/css/ + src/mincss.js | readable stylesheets, minified into the root by build_js.sh |

## v3.4 additions
| File | Role |
|---|---|
| apps/casino/index.html | High Limit Room shell (gated like the other pages; `?embed=1` hides the site bar for the OS window) |
| apps/casino/casino.js | `KC.fair` (commit/reveal RNG), `KC.cards` (shoes, Fisher-Yates), lobby, routing, drawers |
| apps/casino/components/*.js | wallet (`ksan.casino.wallet`), betting (chips, bet books), animations + sound, statistics (`ksan.casino.stats`), leaderboard |
| apps/casino/games/*.js | blackjack, baccarat, roulette, slots, plinko; each calls `KC.register(id, { mount })` and adds a verifier to `KC.fair.verifiers` |
| apps/casino/assets/ | original SVG icons and textures, synthesised WAV sounds |

Casino storage keys: `ksan.casino.wallet`, `ksan.casino.fair`, `ksan.casino.stats`, `ksan.casino.mute`, `ksan.casino.rou`.
The casino files are plain (not minified) and are served as-is; `src/make_sw.py` adds everything under `apps/` to the offline cache.


## v4.0 additions
| File | Role |
|---|---|
| guest.html / guest.js / guest.css | Lite home for `sessionStorage['archive-auth'] === 'guest'`. Every gated page's head script lets a guest stay only on guest, projects, project-majin-cb, project-esp32-radar and majin (built by `src/extra_pages.py`) |
| admin.html / admin.js / admin.css | Local console: storage browser and editor, backup export/import (`kind: "ksan-backup"`), publish guide, service-worker cache reset |
| majin.html / majin.js / majin.css / majin/ | MAJIN CB virtual copy (U1 hub logic port, U2 canvas UI, dashboard iframe with a `/status` shim) and redacted firmware |
| journal.js / journal-data.js | Journal editor; local copy in `ksan.journal.page`, published entries in `window.JOURNAL` |
| garage.js | Garage v4; photos in IndexedDB `ksan-garage` / `photos` (index `car`) |
| klinux-dojo.js | `window.KLDojo`: challenges, seeded `~/dojo` files, Pyodide worker runner, ksh commands; progress in `ksan.lx.dojo` |
| apps/casino/games/{tongits,mahjong,dominoes,pet}.js | Head-to-head games and Byte (`ksan.lounge.pet`) |
| src/extra_pages.py | Writes guest.html and admin.html, then rewrites every page's guard and adds the skin loader (idempotent) |
| src/klbench.py | KLinux before/after benchmark (Playwright + DevTools counters) |

Sign-in states (all client-side, a door rather than a lock): `'1'` = admin, `'guest'` = lite.

## v5.0 additions
| File | Role |
|---|---|
| entrance.js / entrance.css | Runway splash, sign-in card, hidden-command terminal (uses `window.KSANAuth` from script.js) |
| home.css | Home hub layout; nav menus and the Go to… palette live in style.css + script.js (`[data-goto]`) |
| shop.html / shop.js / shop.css | Shopping list, key `ksan.shop` |
| gaming.html / gaming.js / gaming.css | Gaming hub WIP and the cat, key `ksan.cat` |
| klinux-dojo.js | Dojo engine (`KLDojoMake`) + Cyber Dojo (`ksan.lx.dojo`) |
| klinux-avdojo.js | Avionics Dojo (`ksan.lx.avdojo`), files in `~/avdojo` |
