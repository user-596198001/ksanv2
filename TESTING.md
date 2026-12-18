# KSAN v4: test summary

Automated browser tests (headless Chromium, Dec 17 2026) on a local static server.
The only failed requests were Google Fonts and the Python download (cdn.jsdelivr.net),
both blocked by the test sandbox's network. Python was tested with the same
Pyodide 0.26.4 files served locally.

| Area | What was checked | Result |
|---|---|---|
| KSAN OS | All 42 apps open and close; 44 functional checks; 19 misc checks | ✓ |
| Offline | os, garage, demo and sign-in pages load with the network off | ✓ |
| Arcade | All five games run | ✓ |
| Lounge | Wallet deposit; Dominoes, Tongits, Mahjong vs bots; Byte hatches, feeds, plays the guessing game; blade lobby switches with Q / E | ✓ |
| Casino | Provably fair rounds verify after reveal | ✓ |
| Chess | Settings, themes, flip, 8-ply coach line, play-out preview | ✓ |
| MAJIN CB | Lever → DOWN AND LOCKED; injected fault → UNSAFE on the sim, handheld UI and dashboard | ✓ |
| Garage | Desktop and mobile layouts, no errors | ✓ |
| Academics | GPA 3.89, average 88.0%, 31.5 / 63 credits, 17 graded courses | ✓ |
| Journal | Add → delete → undo (2 → 1 → 2 entries) | ✓ |
| KLinux | Terminal, files and editor share the file system; blackbox lab | ✓ |
| Dojo | Files seeded; flag submit unlocks the next challenge; every shell answer reproduced in ksh (pipes, git, script, brute-force count, checksums); Python tests pass in the worker | ✓ |
| Guest | Guest button → guest.html; projects, MAJIN, lounge and chess allowed; garage, academics, admin, OS and KLinux bounce to guest.html; nav trimmed; inline arcade mounts | ✓ |
| Admin | Stats, data table, backup, publish and system tabs, no errors | ✓ |
| Skins | All five apply and persist across pages | ✓ |
| Privacy | No personal name, address, phone or email in any file; no keys or Wi-Fi passwords; no plain-text sign-in credentials | ✓ |

KLinux before/after performance numbers are in `KLINUX-AUDIT.md`.

---

# KSAN OS 3: test summary

Automated browser tests (headless Chromium, Dec 8 2026) on a local static server,
desktop 1440×900 and mobile 390×844. Results: all passing, no page errors.
The only console messages were Google Fonts requests that the sandbox's network
blocked, which is expected offline.

| Area | What was checked | Result |
|---|---|---|
| Every app | All 35 apps open and close with no errors | ✓ |
| Tasks & Calendar | Add a task from the UI; it shows on the calendar and on the dock badge | ✓ |
| Reminders | A due reminder fires a notification while KSAN is open | ✓ |
| Finance | Add an expense from the UI; recurring bill posts once and only once | ✓ |
| Garage | Preset schedule; logging a service updates the odometer, plan status, Finance (linked to the car) and cost of ownership; targets stay locked until marked acquired | ✓ |
| Projects | Kanban add/move by keyboard; dependencies block completion until unblocked; progress and budget update | ✓ |
| File system | Write, read, rename, copy a folder, delete to Trash, restore, binary import to IndexedDB | ✓ |
| Archive | Zip make/read round trip; zip a folder from the UI and extract it | ✓ |
| Editor / Viewer | Ctrl+S saves; CSV table and Markdown render | ✓ |
| Terminal | Reads the shared file system; `task`, `fin`, `maint`, `lookup`, `backup`, `touch` (visible in Files) | ✓ |
| Search | Command palette and Start menu find records across apps | ✓ |
| Notifications | Do Not Disturb silences toasts but keeps them in the centre | ✓ |
| Settings | Dock position persists after reload; custom shortcut opens its app; saved window layout restores | ✓ |
| Backups | Snapshot → change → restore rolls data back; export with files → import in a fresh browser restores records and files | ✓ |
| Migration | Simulated v2 data (tasks, notes, eBank, garage savings, settings, files) is preserved, upgraded and snapshotted first | ✓ |
| Other apps | Calculator (scientific, SI suffixes), alarms, stopwatch, contacts with email validation, habits, journal autosave, flashcards, System Monitor | ✓ |
| Regression | Sign-in, OS opens to the terminal, terminal tabs and F1 command list, demo page sandbox | ✓ |
| PWA / offline | Installable (no manifest errors); OS, garage, demo and sign-in pages load offline | ✓ |

### 3.1 additions

| Area | What was checked | Result |
|---|---|---|
| Chess rules | Move-generation counts match the standard reference values for 4 test positions to depth 3–4 (e.g. 197,281 from the start position); FEN round trip | ✓ |
| Chess bot | Replies after a click move; drag-and-drop move; undo takes back a full turn; finds mate in one | ✓ |
| Chess by link | Link created after a move; friend opens it on chess.html without signing in; reply link continues the game | ✓ |
| Chess live | Two separate browsers connect peer-to-peer with invite/reply codes; moves travel both ways | ✓ |
| Arcade | Stack, 2048, Mines, Snake and Final Approach start and respond to input with no errors | ✓ |
| Regression | All 37 apps open; the 44 integration checks and 19 app checks above pass again on the minified build | ✓ |

Not covered by automation: real installs on iPhone/Android, screen-reader
walk-throughs, and storage-quota exhaustion on a full device.
