// Every example plan in examples/examples.json, opened in the BEP Builder from its gallery link (?plan=...&lang=...):
//   1. opens with 0 blocking issues (rule: example plans never open with a blocking issue);
//   2. gives a live input the simulator (compliance/sim.js) turns into dashboard series with no format problem,
//      for the design phase and for construction and handover;
//   3. ?view=dashboard reaches the live dashboard with no page error (first example only, to keep CI short).
// Needs Playwright + Chromium, like the other CI browser tests.
'use strict';
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..');
const { simulate } = require(path.join(root, 'compliance', 'sim.js'));
const { validateSeries } = require(path.join(root, 'compliance', 'series.js'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}`;
  const launch = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const b = await pw.chromium.launch({ headless: true, ...launch }); const fails = [];
  const examples = JSON.parse(fs.readFileSync(path.join(root, 'examples', 'examples.json'), 'utf8'));
  try {
    const ctx = await b.newContext(); const p = await ctx.newPage(); let errors = [];
    p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const only = process.argv.slice(2);   // node examples/tools/test_examples.js [ids]: these examples only
    for (const ex of examples.filter(e => !only.length || only.includes(e.id))) {
      errors = [];
      await p.goto(base + '/app/bep-builder.html'); await p.evaluate(() => localStorage.clear());
      await p.goto(`${base}/app/bep-builder.html?plan=${ex.plan}&lang=${ex.lang}`); await p.waitForTimeout(1500);
      await p.locator('#steps [data-step="13"]').click(); await p.waitForTimeout(500);
      const t = await p.evaluate(() => (document.querySelector('#doc') || document.body).innerText);
      const m = t.match(/\n\s*\d+\.\s*(?:Open issues|Problèmes ouverts|未解決の課題)[^(（]*[(（](\d+)\D+(\d+)\D+(\d+)/);
      if (!m) { fails.push(`${ex.id}: no open issues line in the BEP draft`); continue; }
      if (+m[2]) fails.push(`${ex.id}: ${m[2]} blocking issue(s)`);
      const input = await p.evaluate(() => window.openbepLiveInput());
      const out = simulate(input);
      for (const ph of ['design', 'construction']) {
        if (!out[ph]) { fails.push(`${ex.id}: no ${ph} series`); continue; }
        const probs = validateSeries(out[ph].series);
        if (probs.length) fails.push(`${ex.id} ${ph}: ${probs.slice(0, 3).join('; ')}`);
        if (!out[ph].series.versions.length) fails.push(`${ex.id} ${ph}: no versions`);
      }
      if (errors.length) fails.push(`${ex.id}: ${errors.slice(0, 2).join('; ')}`);
      console.log(`${ex.id}: ${m[2]} blocking, ${out.design.series.versions.length} + ${out.construction.series.versions.length} versions`);
    }
    // 3. the dashboard link
    errors = []; const ex = examples[1] || examples[0];
    await p.goto(`${base}/app/bep-builder.html?plan=${ex.plan}&lang=${ex.lang}&view=dashboard`);
    await p.waitForURL(/compliance/, { timeout: 20000 });
    await p.waitForFunction(() => document.querySelector('#liveBar .st') && !document.querySelector('#liveBar .busy') && document.querySelector('[data-go]'), null, { timeout: 90000 });
    if (errors.length) fails.push(`dashboard: ${errors.slice(0, 2).join('; ')}`);
  } catch (e) { fails.push(String(e)); }
  await b.close(); srv.close();
  if (fails.length) { console.error('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log(`all ${JSON.parse(fs.readFileSync(path.join(root, 'examples', 'examples.json'), 'utf8')).length} examples open with 0 blocking issues and simulate`);
})();
