/* minify every css file from css/ into $OUT (keeps the readable copies in css/) */
const fs = require('fs'), path = require('path');
const csso = require(process.env.CSSO || 'csso');
const src = path.join(__dirname, 'css'), out = process.env.OUT || path.join(__dirname, '..');
let before = 0, after = 0;
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.css'))) {
  const c = fs.readFileSync(path.join(src, f), 'utf8'), m = csso.minify(c, { restructure: false }).css;
  before += c.length; after += m.length; fs.writeFileSync(path.join(out, f), m);
}
console.log('css', before, '→', after);
