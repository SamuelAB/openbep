// One drawing per parameter on /names/: what the value means.
// gen-1.js … gen-4.js draw the parameters listed in params-1.json … params-4.json with the shared kit (kit.js, kit.css),
// each writing out-<n>.json. This script runs them and writes what the page loads:
//   assets/param-drawings.json  { "<Revit name>": "<svg …>" }
//   assets/param-drawings.css   the kit's stylesheet
// node names/drawings/build.js          rebuild
// node names/drawings/build.js --check  fail if the committed files are stale
// KEEP_PREVIEWS=1 node names/drawings/build.js   keep names/drawings/preview-<n>.html to look at every drawing
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const here = __dirname, assets = path.join(here, '..', '..', 'assets');
const art = {};
for (const n of [1, 2, 3, 4]) {
  execFileSync(process.execPath, [path.join(here, `gen-${n}.js`)], { stdio: ['ignore', 'ignore', 'inherit'] });
  Object.assign(art, JSON.parse(fs.readFileSync(path.join(here, `out-${n}.json`), 'utf8')));
  // The generators also write a preview page for checking drawings by eye; it is not part of the site.
  for (const f of [`out-${n}.json`, `preview-${n}.html`]) if (!process.env.KEEP_PREVIEWS) fs.rmSync(path.join(here, f), { force: true });
}
const sorted = Object.fromEntries(Object.keys(art).sort().map(k => [k, art[k].replace(/\n\s*/g, '')]));
const files = {
  'param-drawings.json': JSON.stringify(sorted) + '\n',
  'param-drawings.css': fs.readFileSync(path.join(here, 'kit.css'), 'utf8'),
};
const stale = [];
for (const [f, text] of Object.entries(files)) {
  const p = path.join(assets, f), old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (old === text) continue;
  if (process.argv.includes('--check')) stale.push(f); else fs.writeFileSync(p, text);
}
if (stale.length) { console.error('Stale: ' + stale.join(', ') + '. Run node names/drawings/build.js'); process.exit(1); }
console.log(Object.keys(sorted).length + ' parameter drawings' + (process.argv.includes('--check') ? ' up to date' : ' written'));
