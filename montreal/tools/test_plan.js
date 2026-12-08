// The Montréal example plan, opened in the BEP Builder from the case study's link (?plan=...):
//   1. it opens with 0 blocking issues (rule: example plans never open with a blocking issue);
//   2. the requirement file the Builder exports from it equals montreal/plan/OpenBEP-requirements-montreal.json
//      (all but the "generated" time and the Builder version number), so the dashboards are built from what the Builder really writes.
// --write saves the exported requirement file (after a legitimate change to the Builder or the plan).
// Needs Playwright + Chromium, like the other CI browser tests.
'use strict';
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..');
// --plan bibliotheque checks the Saint-Michel library renovation; the default is the aquatic centre.
const WHICH = process.argv.includes('--plan') ? process.argv[process.argv.indexOf('--plan') + 1] : 'aquatic-centre';
const PLANS = { 'aquatic-centre': ['montreal-aquatic-centre.openbep.json', 'OpenBEP-requirements-montreal.json'],
                'bibliotheque': ['montreal-bibliotheque.openbep.json', 'OpenBEP-requirements-bibliotheque.json'] };
if (!PLANS[WHICH]) { console.error('unknown --plan ' + WHICH); process.exit(1); }
const PLAN = PLANS[WHICH][0], REQ = path.join(root, 'montreal', 'plan', PLANS[WHICH][1]);
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}`;
  const launch = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const b = await pw.chromium.launch({ headless: true, ...launch }); const errors = [];
  try {
    const p = await (await b.newContext({ acceptDownloads: true })).newPage();
    p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await p.goto(base + '/app/bep-builder.html'); await p.evaluate(() => localStorage.clear());
    await p.goto(base + '/app/bep-builder.html?lang=en&plan=/montreal/plan/' + PLAN); await p.waitForTimeout(1500);
    if (!(await p.evaluate(() => document.body.innerText.includes('Project opened.') && [...document.querySelectorAll('input,textarea')].some(i => /Montr/.test(i.value))))) throw new Error('the plan did not open');
    // 1. open issues, as listed in the BEP draft
    await p.locator('#steps [data-step="13"]').click(); await p.waitForTimeout(600);
    const t = await p.evaluate(() => (document.querySelector('#doc') || document.body).innerText);
    const m = t.match(/Open issues \((\d+): (\d+) blocking, (\d+) to review\)/);
    if (!m) throw new Error('no "Open issues" line in the BEP draft');
    if (+m[2] !== 0) throw new Error(`the Montréal plan opens with ${m[2]} blocking issue(s):\n` + t.split('\n').filter(l => /^Blocking:/.test(l)).join('\n'));
    // 2. the requirement file
    await p.locator('#steps [data-step="6"]').click(); await p.waitForTimeout(300);
    await p.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('[data-fall="1"]').forEach(x => x.click()); }); await p.waitForTimeout(200);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#reqBtn').click()]);
    const got = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    if (process.argv.includes('--write') || !fs.existsSync(REQ)) { fs.writeFileSync(REQ, JSON.stringify(got)); console.log('wrote ' + REQ); }
    const want = JSON.parse(fs.readFileSync(REQ, 'utf8')); for (const k of ["generated", "builderVersion"]) { delete got.plan[k]; delete want.plan[k]; }
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(path.relative(root, REQ) + ' differs from what the Builder exports: run node montreal/tools/test_plan.js --plan ' + WHICH + ' --write' + (WHICH === 'aquatic-centre' ? ', then node montreal/tools/simulate.js' : ''));
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(`MONTREAL PLAN (${WHICH}) OK: ${m[1]} open issues, 0 blocking; requirement file equals the Builder's export`);
  } catch (e) { console.error('MONTREAL PLAN FAILED: ' + e.message); process.exitCode = 1; }
  finally { await b.close(); srv.close(); }
})();
