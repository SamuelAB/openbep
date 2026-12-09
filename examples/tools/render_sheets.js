// Reads every example plan, in each of its languages, in the BEP Builder and writes what its page shows (examples/sheets/<lang>/<id>.json): the facts of the plan,
// the two timelines as drawings, the LOD matrix with who models what, and one line per team. The Builder works it out
// (window.openbepSheet), so a page never says something the plan does not. examples/tools/make_examples.py writes the pages.
// Usage: node examples/tools/render_sheets.js            writes the sheets
//        node examples/tools/render_sheets.js --check    fails when a committed sheet no longer matches its plan (CI)
//        node examples/tools/render_sheets.js <id> ...   only these examples
// Needs Playwright + Chromium, like the other CI browser tests.
'use strict';
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..'), out = path.join(root, 'examples', 'sheets');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  const check = process.argv.includes('--check'), only = process.argv.slice(2).filter(a => !a.startsWith('--'));
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}`;
  const launch = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const b = await pw.chromium.launch({ headless: true, ...launch }); const fails = [];
  const examples = JSON.parse(fs.readFileSync(path.join(root, 'examples', 'examples.json'), 'utf8')).filter(ex => !only.length || only.includes(ex.id));
  try {
    // A fixed window and a fixed day, so the drawings are the same on every machine and every day.
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'UTC', locale: 'en-CA' });
    const p = await ctx.newPage(); let errors = [];
    await p.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'));
    p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    for (const ex0 of examples) for (const L of Object.keys(ex0.plans)) {
      const ex = { id: `${ex0.id} (${L})`, file: path.join(L, ex0.id + '.json') };
      errors = [];
      await p.goto(base + '/app/bep-builder.html'); await p.evaluate(() => localStorage.clear());
      await p.goto(`${base}/app/bep-builder.html?plan=${ex0.plans[L]}&lang=${L}`); await p.waitForTimeout(1200);
      await p.evaluate(() => document.fonts.ready);
      const sheet = await p.evaluate(() => window.openbepSheet());
      if (errors.length) { fails.push(`${ex.id}: ${errors.slice(0, 2).join('; ')}`); continue; }
      if (sheet.blocking) fails.push(`${ex.id}: ${sheet.blocking} blocking issue(s)`);
      if (!sheet.timeline || !sheet.project || !sheet.firms.length) fails.push(`${ex.id}: the sheet has no timeline or no team`);
      const text = JSON.stringify(sheet, null, 1) + '\n', file = path.join(out, ex.file);
      // The drawings depend on the machine's fonts, so the check compares everything but them.
      const bare = t => { const o = JSON.parse(t); delete o.timeline; delete o.project; return JSON.stringify(o); };
      if (check) { if (!fs.existsSync(file) || bare(fs.readFileSync(file, 'utf8')) !== bare(text)) fails.push(`${ex.id}: sheet out of date, run node examples/tools/render_sheets.js then python3 examples/tools/make_examples.py`); }
      else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); }
      console.log(`${ex.id}: ${sheet.firms.length} teams, ${sheet.facts.length} facts, ${Math.round(text.length / 1024)} KB`);
    }
  } catch (e) { fails.push(String(e)); }
  await b.close(); srv.close();
  if (fails.length) { console.error('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  const n = examples.reduce((k, ex) => k + Object.keys(ex.plans).length, 0);
  console.log(check ? `all ${n} sheets match their plans` : `wrote ${n} sheets`);
})();
