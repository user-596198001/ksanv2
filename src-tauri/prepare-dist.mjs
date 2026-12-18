// Copies the site files into dist/ so Tauri can bundle them into the app.
// Runs automatically before every build.
import { readdirSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
const keep = /\.(html|css|js|svg|png|webmanifest)$/i;
const skip = new Set(['sw.js', 'not_found.html']);
let n = 0;
for (const f of readdirSync(root)) {
  if (keep.test(f) && !skip.has(f)) { copyFileSync(join(root, f), join(dist, f)); n++; }
}
console.log(`prepare-dist: copied ${n} files to dist/`);
