// The execution plan dashboard (compliance/plan/): the published histories agree with their plan and hold nothing private, a room that
// a .vim repeats in a second document is counted once, and the page draws both projects with no script error.
// Run: node compliance/test/test_plan.js   (needs playwright)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const root = path.resolve(__dirname, '../..'), { vimSnapshots } = require('../tools/vim_snapshot.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
(async () => {
  for (const [id, plan, files] of [['walkup', 'compliance/plan/requirements/walkup.json', 5], ['triplex', 'compliance/plan/requirements/triplex.json', 5], ['harbour', 'docs/compliance-dashboard/harbour-street/requirements.json', 9]]) {
    const text = fs.readFileSync(path.join(root, 'compliance/plan/data', id + '.json'), 'utf8'), h = JSON.parse(text), F = JSON.parse(fs.readFileSync(path.join(root, plan), 'utf8'));
    ok(!/[A-Z]:\\\\|\\\\Users|\.rvt|autodesk/i.test(text), id + ': no path or account of the computer that made the models');
    ok(h.plan.fingerprint === F.plan.fingerprint, id + ': checked against the plan published beside it');
    ok(h.versions.length === files && h.versions.every((v, i) => !i || v.date > h.versions[i - 1].date), id + ': every version, in date order');
    ok(JSON.stringify(h.milestones.map(m => [m.id, m.date, m.target])) === JSON.stringify(F.milestones.map(m => [m.id, m.date, m.targetPercent])), id + ': the milestones of the plan');
    for (const v of h.versions) { const keys = v.elements.map(e => e.k); ok(new Set(keys).size === keys.length, `${id} ${v.id}: each element once`); }
    ok(h.versions.every(v => v.elements.every(e => h.firms[h.owner[e.t]] && h.strings[e.c] && h.strings[e.m])), id + ': every part has a firm, a category and a model');
    ok(h.versions.every(v => v.rules['no-imported-cad'][0] === null), id + ': what a .vim does not say is not shown as met');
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
      // down to the Revit ID and back, with the plan following
      await p.click('[data-list=type]').catch(() => {}); await p.click('#pd-part [data-type=door]'); ok(await p.locator('#pd-plan .hot').count() > 0 && await p.locator('#pd-plan .room[class*=" m"]').count() === 0, 'the plan shows the doors only');
      await p.click('#pd-part [data-param]'); ok(/^\d+$/.test(await p.innerText('#pd-part [data-e] b >> nth=0')), 'the parts are listed by Revit ID'); await p.click('#pd-part [data-e]'); ok(/Family/.test(await p.innerText('.pd-id')), 'a part names its family and type');
      for (let i = 0; i < 3; i++) await p.click('.pd-crumbs .up'); ok(await p.innerText('.pd-crumbs') === 'All element types', 'Back leads to the start');
      await p.click('#pd-strip button:last-child'); ok(/OB-EXPORT-3D/.test(await p.innerText('#pd-rules')) && await p.locator('#pd-rules details.ok').count() > 3, 'the model rules name the missing view, and mark what is met');
      ok(/8 of 48/.test(await p.innerText('#pd-room-by')) && await p.locator('#pd-none li').count() === 4, 'rooms without a light and types with no part are found');
      await p.click('[data-p=harbour]'); await p.waitForFunction(() => /Harbour/.test(document.querySelector('#pd-title').textContent)); ok(await p.locator('#pd-ms .past').count() === 1 && await p.locator('#pd-ms .now').count() === 1 && /Today/.test(await p.textContent('#pd-chart')), 'past, next and today are told apart');
      const all = await p.innerText('#pd-figs .ds-fig b'); await p.click('#pd-firms [data-firm="3"]'); ok(await p.innerText('#pd-figs .ds-fig b') !== all && /\/3$/.test(p.url()), 'a firm can be looked at alone');
      await p.click('#pd-filter button'); await p.click('[data-gap=b]'); await p.click('#pd-part [data-type=space]'); await p.click('#pd-part [data-param]'); ok(await p.locator('#pd-part em.b').count() === 6 && /One of: Bathroom/.test(await p.innerText('.pd-want')), 'incorrect values are kept apart, with what is accepted');
      await p.click('[data-p=triplex]'); await p.waitForFunction(() => /Marquette/.test(document.querySelector('#pd-title').textContent)); ok(!errs.length, errs.join('; ')); await p.close();
    }
  } finally { await b.close(); srv.close(); }
  console.log(`test_plan: ${n} checks pass`);
})().catch(e => { console.error(e.message || e); process.exit(1); });
