# KSAN: maintenance manual

A personal operating system for notes, builds and machines: plain HTML, CSS
and JavaScript, no build step. Works on GitHub Pages, Neocities or any static host.

## Put it on GitHub Pages

1. **Create a repository.** On github.com: **+ → New repository**, name it
   (e.g. `ksan`), leave it **Public** (Pages on a private repo needs GitHub Pro),
   and don't add a README (this one is included).
2. **Upload the files.** In the new repo click **uploading an existing file**.
   Drag in **everything inside this folder** (not the folder itself):
   `index.html` must sit at the top level of the repo, next to `style.css`.
   Click **Commit changes**.
3. **Turn on Pages.** **Settings → Pages → Build and deployment**:
   Source **Deploy from a branch**, Branch **main**, folder **/ (root)**, **Save**.
4. **Wait 1–2 minutes**, refresh the Pages settings, and open the link it shows:
   `https://YOUR-USERNAME.github.io/ksan/`

## Use your own domain (Namecheap)

1. In the repo: **Settings → Pages → Custom domain**, enter `yourdomain.com`, **Save**.
2. In Namecheap: **Domain List → Manage → Advanced DNS**. Delete the default
   parking records, then add:

   | Type  | Host | Value                      |
   |-------|------|----------------------------|
   | A     | @    | 185.199.108.153            |
   | A     | @    | 185.199.109.153            |
   | A     | @    | 185.199.110.153            |
   | A     | @    | 185.199.111.153            |
   | CNAME | www  | YOUR-USERNAME.github.io.   |

3. When the DNS check passes (can take up to a day), tick **Enforce HTTPS**.

## At a glance

Sign in, then open **OS**. Press **Alt Space** for Start, **Ctrl K** to search
everything, **Ctrl Alt Q** for quick settings. Your own records (tasks,
expenses, services, projects, files) stay in your browser; back them up from
**Settings → Privacy & data**. See `ARCHITECTURE.md` for how it works.

The **1337(c) Gambling Lounge** (`apps/casino/`) is a play-money lounge: five
provably fair casino tables, Tongits, Mahjong, Dominoes and a pocket pet.
Chips have no cash value and can't be bought or cashed out.

Visitors can press **Guest** on the sign-in screen for a lite session (games,
projects, the MAJIN CB showcase). `admin.html` is a local console for
everything stored in your browser: inspect, back up, restore.

## What to edit

- `ksan-config.js`: your top priority (shows on both desktops)
- `garage-data.js`: your vehicles, status and locations
- `os-data.js`: everything the OS apps show (projects, resume, notes…)

## Updating

Edit a file on github.com (pencil icon) or upload a replacement with the same
name. Pages republishes automatically within a minute or two.
See `HOW-TO-UPDATE.txt` for what each file does.

## Privacy note

A public repository means **every file is public**: anyone can read the
journal, notes and code here on GitHub, sign-in or not. The sign-in screen
runs in the browser: it's decoration, not protection. Keep anything private
off this repo.


## Third-party
Chess analysis uses Stockfish.js 18 (lite, single-threaded), licensed under the GNU GPL v3; the licence text is in `engine/Copying.txt` and the source is at https://github.com/nmrugg/stockfish.js. The Ubuntu font family is loaded from Google Fonts under the Ubuntu Font Licence.
