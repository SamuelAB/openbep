// The Compliance dashboard workflow for VIM Flex (vim-flex/ComplianceDashboard/) carries copies of OpenBEP's own checking
// code, so VIM Flex counts exactly as openbep.com/compliance/check/ does. This keeps the copies equal to the source.
// node vim-flex/tools/sync_engine.js           copy compliance/tools/ into the workflow
// node vim-flex/tools/sync_engine.js --check   fail if a copy differs (CI)
// The same goes for what the two hosts share: view.js, view.css and floor-plan.js live in the workflow, and the web page
// (docs/compliance-dashboard/web/site/) carries copies.
// The building code files (engine/code-*.js) come from Open Building Code and are copied from there, not here.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..'), FILES = ['reqeval.js', 'snapshots_to_series.js', 'read_plan.js', 'auto_header.js', 'room_check.js', 'vim_snapshot.js'];
const COPIES = [...FILES.map(f => ['compliance/tools/' + f, 'vim-flex/ComplianceDashboard/engine/' + f]),
  ...['view.js', 'view.css', 'floor-plan.js'].map(f => ['vim-flex/ComplianceDashboard/' + f, 'docs/compliance-dashboard/web/site/' + f])];
const check = process.argv.includes('--check'); let bad = 0;
for (const [from, to] of COPIES) {
  const src = path.join(root, from), dst = path.join(root, to);
  if (fs.existsSync(dst) && fs.readFileSync(src).equals(fs.readFileSync(dst))) continue;
  if (check) { console.error(`${to} differs from ${from}: run node vim-flex/tools/sync_engine.js`); bad++; }
  else { fs.copyFileSync(src, dst); console.log('copied ' + from); }
}
if (bad) process.exit(1);
console.log(check ? 'VIM Flex copies up to date' : 'done');
