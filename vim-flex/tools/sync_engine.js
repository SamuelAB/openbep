// The Compliance dashboard workflow for VIM Flex (vim-flex/ComplianceDashboard/) carries copies of OpenBEP's own checking
// code, so VIM Flex counts exactly as openbep.com/compliance/check/ does. This keeps the copies equal to the source.
// node vim-flex/tools/sync_engine.js           copy compliance/tools/ into the workflow
// node vim-flex/tools/sync_engine.js --check   fail if a copy differs (CI)
// The building code files (engine/code-*.js) come from Open Building Code and are copied from there, not here.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..'), FILES = ['reqeval.js', 'snapshots_to_series.js', 'read_plan.js', 'auto_header.js', 'vim_snapshot.js'];
const check = process.argv.includes('--check'); let bad = 0;
for (const f of FILES) {
  const src = path.join(root, 'compliance/tools', f), dst = path.join(root, 'vim-flex/ComplianceDashboard/engine', f);
  const same = fs.existsSync(dst) && fs.readFileSync(src).equals(fs.readFileSync(dst));
  if (same) continue;
  if (check) { console.error(`vim-flex/ComplianceDashboard/engine/${f} differs from compliance/tools/${f}: run node vim-flex/tools/sync_engine.js`); bad++; }
  else { fs.copyFileSync(src, dst); console.log('copied ' + f); }
}
if (bad) process.exit(1);
console.log(check ? 'VIM Flex engine copies up to date' : 'done');
