# KLinux audit (v4)

KLinux is the desktop at `klinux.html`. It's a single script (`klinux.js`) on top of the shared ksh shell (`term.*.js`).
The audit looked at what it does while you're **not** doing anything, and at the three things you do most: moving windows, browsing files and typing in the editor.

## How it was measured

`src/klbench.py` (Playwright and Chrome DevTools performance counters) runs the same script twice: once against the old `klinux.js`, once against the new one.

The test setup:
- A desktop at 1440×900.
- A filesystem seeded with 800 files, about 2 MB, because a filesystem that has been used for a while gets big.

The four measurements:
1. Idle frames: how many animation frames the page asks for per second with no windows open.
2. Drag: one window dragged 400 px across 120 pointer events.
3. Files: 25 trips around the sidebar places.
4. Editor: 150 keystrokes into a 3,000-line document.

Two runs each, both shown. These are numbers from a headless browser on a 2-core machine, so read them as ratios rather than as what your PC will show.

| What | Before | After | Change |
|---|---|---|---|
| Idle animation frames per second | 60 · 60 | 0 · 0 | page sleeps when idle |
| Drag: layouts | 121 · 121 | 2 · 2 | −98% |
| Drag: layout time | 11.4 · 8.7 ms | 0.5 · 0.5 ms | −95% |
| Files: script time (25 trips) | 1,002 · 610 ms | 316 · 299 ms | about −60% |
| Editor: script time (150 keys) | 729 · 562 ms | 44 · 33 ms | −94% |
| Editor: layout time (150 keys) | 1,860 · 1,407 ms | 186 · 168 ms | −88% |

## The fixes, the trade-offs, and how to undo each one

Every fix is marked in `src/klinux.js` with a `PERF (audit #n)` comment.
To undo one, swap that block back for the "before" line shown below.
To undo all of them, restore `klinux.js` from the previous release; nothing else depends on these changes.

1. **The frame meter only runs when something shows it.**
   - Before: a `requestAnimationFrame` loop ran for the whole session, 60 or more wake-ups a second, even on an idle or hidden tab. That costs laptop battery.
   - Now it starts when System Monitor (or `top`) opens, stops when the last one closes, and pauses while the tab is hidden.
   - Trade-off: the first second after you open System Monitor shows the default 60 fps until real samples arrive.
   - Undo: make `meterOn()` start the loop at load and never decrement `meterUsers`.
2. **Window drag uses a GPU transform, one move per frame.**
   - Before: every `pointermove` wrote `left/top`, which forces a layout and repaint, often several times per frame.
   - Now moves are coalesced with `requestAnimationFrame` and applied as `translate3d` (composited on the GPU). `left/top` are written once, on release. Resizing is coalesced the same way.
   - Trade-off: the window lags the pointer by at most one frame (about 16 ms), which you won't feel.
   - Undo: in `move()`, set `w.el.style.left/top` instead of `transform`.
3. **One cached copy of the filesystem.**
   - Before: every read did `JSON.parse` of the entire `ksan.lx.ksan.vfs` from localStorage, so with a 2 MB filesystem each folder view parsed 2 MB.
   - Now reads come from memory. The cache is dropped whenever anything saves (`vfs` event), or another tab changes it (`storage` event).
   - Trade-off: about 2× the filesystem size in memory, and a change made outside these two paths (by hand in DevTools) needs a reload.
   - Undo: make `vfs()` always re-read localStorage.
4. **The editor gutter only redraws when the line count changes.**
   - Before: every keystroke rebuilt every line number, which is O(lines) DOM work per key.
   - Now it counts newlines (no array allocation) and only rebuilds when the count differs.
   - Trade-off: none found.
   - Undo: remove the `if (n === lnN) return;` line.
5. **Window resize is handled once per frame.** Re-tiling maximised or snapped windows on every `resize` event, dozens per drag of the browser edge, is now coalesced.
6. **Monitors skip work when you can't see them.** The two 1-second timers in System Monitor skip drawing while the window is minimised or the tab is hidden, and release the frame meter when closed.

Left alone on purpose:
- The window `backdrop-filter` blur: it's the look, and it's cheap when windows aren't moving.
- The terminal output buffer: it's already capped.

## The Dojo (new CTF + coding lab)

The **Dojo** app (in the dock, or run `dojo` in the terminal) sits next to the original Blackbox CTF; it doesn't replace it.

| Track | Challenges | How you work |
|---|---|---|
| Linux fundamentals | 4 | Terminal: `cd`, `ls -a`, `grep`, `find` in `~/dojo/01-linux` |
| Pipes & Bash | 4 | Pipelines on real logs, a decoding chain, and your first script |
| Python | 4 | Write a function; real tests run in your browser |
| C & C++ reading | 4 | Predict output: off-by-one, integer division, overflow, pointers |
| Git forensics | 3 | `git log -p`, `git show branch:file` on a lab repo |
| Debugging | 3 | Fix Python bugs: edge case, mutable default, infinite loop |
| Networking | 3 | Subnetting, reading HTTP, recon of the simulated lab |
| Permissions | 3 | Octal, setuid, umask |
| Secure coding | 3 | Fix SQL injection and path traversal; hash passwords properly |
| Defensive security | 3 | Find a brute force in `auth.log`, verify firmware checksums, block with `ufw` |

How it works:
- **Each challenge**: a short *Learn* note, an *Objective*, hints that unlock one at a time (−2 XP each), and a solution you can reveal (half XP). Within a track, a challenge unlocks when you solve the one before it.
- **Python runs for real** in a sandboxed Web Worker using Pyodide. The first run downloads about 10 MB from cdn.jsdelivr.net; after that it's cached. Anything running longer than 10 seconds is stopped, so an infinite loop can't freeze the page.
- **Answers are stored as SHA-256 checks**, not plain text. It's a lab, so reading the source will spoil it; that's fine.
- **Progress** is in `localStorage` key `ksan.lx.dojo`, on this browser only.
- **New terminal commands**: `git` (read-only, for the lab repo), `ufw` (simulated), `dojo`.
- **Reset**: delete the `ksan.lx.dojo` key (DevTools → Application → Local storage). To re-seed the files, delete `~/dojo` and reload.

### Things I need from you to take this further
- Do you want the Dojo to grow into a real C toolchain (compile and run C in the browser)? It's possible, but it's a large download (about 30 MB).
- Is there a specific course outline, for example a Linux+ or Security+ objective list, that you'd like the tracks to map to?
