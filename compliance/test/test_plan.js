// The execution plan dashboard (compliance/plan/): the published histories agree with their plan and hold nothing private, a room that
// a .vim repeats in a second document is counted once, and the page draws both projects with no script error.
// Run: node compliance/test/test_plan.js   (needs playwright)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const root = path.resolve(__dirname, '../..'), { vimSnapshots } = require('../tools/vim_snapshot.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
(async () => {
  for (const id of ['walkup', 'triplex']) {
    const text = fs.readFileSync(path.join(root, 'compliance/plan/data', id + '.json'), 'utf8'), h = JSON.parse(text), F = JSON.parse(fs.readFileSync(path.join(root, 'compliance/plan/requirements', id + '.json'), 'utf8'));
    ok(!/[A-Z]:\\\\|\\\\Users|\.rvt|autodesk/i.test(text), id + ': no path or account of the computer that made the models');
    ok(h.plan.fingerprint === F.plan.fingerprint, id + ': checked against the plan published beside it');
    ok(h.versions.length === 5 && h.versions.every((v, i) => !i || v.date > h.versions[i - 1].date), id + ': five versions in date order');
    ok(JSON.stringify(h.milestones.map(m => [m.id, m.date, m.target])) === JSON.stringify(F.milestones.map(m => [m.id, m.date, m.targetPercent])), id + ': the milestones of the plan');
    for (const v of h.versions) { const keys = v.elements.map(e => e.k); ok(new Set(keys).size === keys.length, `${id} ${v.id}: each element once`); }
  }
  // the same room in two documents of one file (Revit 2027's exporter)
  const tab = rows => ({ getAll: async () => rows }), el = (i, uid, doc, cat) => ({ index: i, id: 100 + i, uniqueId: uid, name: 'x', familyName: '', categoryIndex: cat, bimDocumentIndex: doc, levelIndex: -1, worksetIndex: -1 });
  const F = JSON.parse(fs.readFileSync(path.join(root, 'compliance/plan/requirements/walkup.json'), 'utf8'));
  const s = await vimSnapshots({ element: tab([el(0, 'r1', 0, 0), el(1, 'r1', 1, 0), el(2, 'd1', 1, 1)]), category: tab([{ name: 'Rooms', categoryType: 'Model' }, { name: 'Doors', categoryType: 'Model' }]), bimDocument: tab([{ title: 'a' }, { title: 'a' }]) }, F, { role: () => 'A' });
  ok(s.length === 1 && s[0].elements.length === 2, 'a room repeated in a second document is counted once');

  const { chromium } = require('playwright'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };
  const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
  const at = `http://localhost:${srv.address().port}/compliance/plan/`, b = await chromium.launch();
  try {
    for (const width of [1280, 390]) {
      const p = await b.newPage({ viewport: { width, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(at + '#walkup/2027-06-18/final50'); await p.waitForSelector('.ds-plan');
      ok(/^37\.9/.test(await p.innerText('#pd-figs .ds-fig b')), 'the first figure is the share filled');
      ok(await p.evaluate(() => getComputedStyle(document.querySelector('.ob-site .ob-links') || document.body).display === 'flex' || innerWidth < 700), 'the site menu that langlinks.js adds is styled');
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + ' px: nothing sticks out sideways');
      await p.click('#pd-strip button:first-child'); ok(/2027-04-23\/final50$/.test(p.url()), 'the link follows the version');
      for (const by of ['param', 'check', 'type']) { await p.click(`[data-b=${by}]`); ok(await p.locator('#pd-grid tbody tr').count() > 5, 'grouped by ' + by); }
      await p.locator('#pd-grid .ds-open').first().click(); ok(await p.locator('#pd-grid tr.kid:visible').count() > 0, 'a row opens');
      await p.click('[data-p=triplex]'); await p.waitForFunction(() => /Marquette/.test(document.querySelector('#pd-title').textContent)); ok(!errs.length, errs.join('; ')); await p.close();
    }
  } finally { await b.close(); srv.close(); }
  console.log(`test_plan: ${n} checks pass`);
})().catch(e => { console.error(e.message || e); process.exit(1); });
