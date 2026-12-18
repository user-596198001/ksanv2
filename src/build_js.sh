#!/bin/sh
# Rebuild the site scripts from the readable sources in this folder.
# If terser is installed (npm i -g terser) the output is minified.
cd "$(dirname "$0")"
OUT=${OUT:-..}
cat os.1.js os.2.js os.3.js os.3b.js os.3c.js os.5.js os.6.js os.7.js os.7b.js os.4.js os.8.js os.10.js os.9.js > "$OUT/os.js"
cat term.1.js term.2.js term.3.js term.3b.js term.3c.js term.4.js > "$OUT/terminal.js"
cp chess.js games.js garage.js journal.js majin.js klinux-dojo.js klinux-avdojo.js guest.js admin.js entrance.js shop.js gaming.js car-sketch.js academics.js academics-page.js desktop.js counter.js range-counter.js klinux.js tv.js assistant.js "$OUT/"
TERSER=${TERSER:-$(command -v terser)}
if [ -n "$TERSER" ]; then
  for f in os.js terminal.js chess.js games.js garage.js journal.js majin.js klinux-dojo.js klinux-avdojo.js guest.js admin.js entrance.js shop.js gaming.js car-sketch.js academics.js counter.js range-counter.js klinux.js tv.js assistant.js; do
    "$TERSER" "$OUT/$f" -c passes=2 -m --comments '/^!/' -o "$OUT/$f.min" && mv "$OUT/$f.min" "$OUT/$f"
  done
  echo "built and minified"
else
  echo "built (install terser to minify)"
fi
# stylesheets: readable copies live in css/, minified copies are written to the site
CSSO=${CSSO:-$(node -e "try{console.log(require.resolve('csso').replace(/\/lib\/.*$|\/cjs\/.*$/,''))}catch(e){}" 2>/dev/null)}
if [ -n "$CSSO" ]; then CSSO="$CSSO" OUT="$OUT" node mincss.js; else cp css/*.css "$OUT/"; echo "css copied (npm i csso to minify)"; fi
