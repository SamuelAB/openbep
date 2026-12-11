// Region guard: a plan made for one country must not print another region's rules.
// Loads each example under each country and language, opens the BEP draft (step 13) and the team step (7),
// and fails if text from the wrong region appears (Canadian contract forms or Quebec law in a Japan or US plan,
// Japan's overtime rules in a Canadian plan). Needs Playwright + Chromium, like the other CI browser tests.
'use strict';
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
// [country, language, example, step, forbidden pattern, what it means]
const CASES = [
  ['jp', 'ja', 'school', 13, /CCDC|RAIC|Pro-Demnity|RCTC|SEAO|PSPC|SPAC/, 'Canadian contract forms or Quebec procurement law in a Japan plan'],
  ['us', 'en', 'school', 13, /CCDC|RAIC|Pro-Demnity|RCTC|SEAO|PSPC/, 'Canadian contract forms or Quebec procurement law in a US plan'],
  ['jp', 'ja', 'school', 7, /PSPC|Facility Security Clearance/, 'Canadian federal security programme in a Japan plan'],
  ['ca', 'fr', 'school', 7, /Limites d.heures suppl|Overtime limits/, "Japan's overtime rules in a Canadian plan"],
  ['ca', 'en', 'rail', 7, /Overtime limits/, "Japan's overtime rules in a Canadian plan"],
];
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}`;
  const launch = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const b = await pw.chromium.launch({ headless: true, ...launch }); const fails = [];
  try {
    for (const [ctry, lang, ex, step, bad, why] of CASES) {
      const p = await b.newPage(); p.on('dialog', d => d.dismiss());
      await p.goto(base + '/app/bep-builder.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
      await p.selectOption('#ctrySel', ctry); await p.selectOption('#langSel', lang, { force: true }); await p.waitForTimeout(150);
      await p.locator(`[data-ex="${ex}"]`).first().click(); await p.waitForTimeout(300);
      await p.locator(`#steps [data-step="${step}"]`).click(); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
      const t = await p.evaluate(() => (document.querySelector('#main') || document.body).innerText);
      const m = t.match(bad);
      if (m) { const i = t.indexOf(m[0]); fails.push(`${ctry}/${lang}/${ex} step ${step}: ${why}: "…${t.slice(Math.max(0, i - 60), i + 60).replace(/\s+/g, ' ')}…"`); }
      await p.close();
    }
  } finally { await b.close(); srv.close(); }
  if (fails.length) { console.error('REGION GUARD FAILED\n' + fails.join('\n')); process.exit(1); }
  console.log(`REGION GUARD OK: ${CASES.length} cases`);
})().catch(e => { console.error(e); process.exit(1); });
