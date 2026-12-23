// "Check your own model" (compliance/check/): a .vim file read into a snapshot gives the values Revit holds, model facts
// in mm, one snapshot per Revit document; the page turns snapshot files into the dashboard and the model page with no
// upload. Usage: node compliance/test/test_check.js   (the page part needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const root = path.resolve(__dirname, '..', '..');
const { vimSnapshots, shown } = require(path.join(root, 'compliance/tools/vim_snapshot.js'));
const { buildSeries } = require(path.join(root, 'compliance/tools/snapshots_to_series.js'));
const { fromFile } = require(path.join(root, 'compliance/tools/auto_header.js'));
const { validateSeries } = require(path.join(root, 'compliance/series.js'));
const F = JSON.parse(fs.readFileSync(path.join(root, 'montreal/plan/OpenBEP-requirements-montreal.json'), 'utf8'));

// ---- 1. A small .vim, as the vim-format reader returns its tables (two documents: a host model and a linked one).
const T = {
  bimDocument: [{ index: 0, title: 'HOST-ARCH', isWorkshared: true, version: 'Autodesk Revit 2027' }, { index: 1, title: 'LINK-STRUCT', isLinked: true, isWorkshared: false, version: 'Autodesk Revit 2027' }],
  category: [{ index: 0, name: 'Portes', builtInCategory: 'OST_Doors', categoryType: 'Model' }, { index: 1, name: 'Walls', builtInCategory: 'OST_Walls', categoryType: 'Model' },
    { index: 2, name: 'Levels', builtInCategory: 'OST_Levels', categoryType: 'Annotation' }, { index: 3, name: 'Views', builtInCategory: 'OST_Views', categoryType: 'Internal' }],
  element: [
    { index: 0, id: 100n, name: 'D1 900x2100', familyName: 'Single door', type: 'FamilyInstance', categoryIndex: 0, levelIndex: 0, worksetIndex: 0, bimDocumentIndex: 0, uniqueId: 'u100' },
    { index: 1, id: 101n, name: 'D1 900x2100', familyName: 'Single door', type: 'FamilyInstance', categoryIndex: 0, levelIndex: -1, worksetIndex: 0, bimDocumentIndex: 0, uniqueId: 'u101' },
    { index: 2, id: 90n, name: 'D1 900x2100', familyName: 'Single door', type: 'FamilySymbol', categoryIndex: 0, levelIndex: -1, worksetIndex: -1, bimDocumentIndex: 0 },
    { index: 3, id: 200n, name: 'Ext - 300 brick', familyName: 'Basic Wall', type: 'Wall', categoryIndex: 1, levelIndex: 0, worksetIndex: 0, bimDocumentIndex: 0, uniqueId: 'u200' },
    { index: 4, id: 91n, name: 'Ext - 300 brick', familyName: 'Basic Wall', type: 'WallType', categoryIndex: 1, levelIndex: -1, worksetIndex: -1, bimDocumentIndex: 0 },
    { index: 5, id: 10n, name: '1ST-FLR', categoryIndex: 2, bimDocumentIndex: 0 },
    { index: 6, id: 11n, name: 'OB-EXPORT-3D', categoryIndex: 3, bimDocumentIndex: 0 },
    { index: 7, id: 300n, name: 'Core wall', familyName: 'Basic Wall', type: 'Wall', categoryIndex: 1, levelIndex: -1, worksetIndex: -1, bimDocumentIndex: 1, uniqueId: 'u300' },
  ],
  familyType: [{ index: 0, elementIndex: 2 }, { index: 1, elementIndex: 4 }],
  familyInstance: [{ index: 0, elementIndex: 0, familyTypeIndex: 0 }, { index: 1, elementIndex: 1, familyTypeIndex: 0 }],
  family: [{ index: 0, isInPlace: true, elementIndex: -1 }],
  level: [{ index: 0, elementIndex: 5, elevation: 10 }],
  workset: [{ index: 0, name: 'Shell', kind: 'UserWorkset', bimDocumentIndex: 0 }, { index: 1, name: 'Views "Default"', kind: 'ViewWorkset', bimDocumentIndex: 0 }],
  parameterDescriptor: [{ index: 0, name: 'Mark', storageType: 3 }, { index: 1, name: 'Assembly Code', storageType: 3 }, { index: 2, name: 'OB_Door_BarrierFree', storageType: 1 },
    { index: 3, name: 'Width', storageType: 2 }, { index: 4, name: 'Comments', storageType: 3 }, { index: 5, name: 'Description', storageType: 3 }],
  parameter: [
    { elementIndex: 0, parameterDescriptorIndex: 0, value: 'D-101' }, { elementIndex: 1, parameterDescriptorIndex: 0, value: '' },
    { elementIndex: 0, parameterDescriptorIndex: 2, value: '1|Yes' }, { elementIndex: 1, parameterDescriptorIndex: 2, value: '0|No' },
    { elementIndex: 2, parameterDescriptorIndex: 1, value: 'C1020' }, { elementIndex: 2, parameterDescriptorIndex: 3, value: '2.953|900 mm' },
    { elementIndex: 2, parameterDescriptorIndex: 5, value: 'a|b text with a bar' },
    { elementIndex: 4, parameterDescriptorIndex: 1, value: 'B2010' }, { elementIndex: 0, parameterDescriptorIndex: 4, value: 'not asked by the plan' },
  ],
  view: [{ index: 0, title: '3D View: OB-EXPORT-3D', viewType: 'ThreeD', elementIndex: 6 }],
  warning: [{ index: 0, description: 'There are identical instances in the same place. This will result in double counting in schedules.', bimDocumentIndex: 0 }, { index: 1, description: 'Walls overlap.', bimDocumentIndex: 0 }],
  elementInWarning: [{ warningIndex: 0, elementIndex: 0 }, { warningIndex: 0, elementIndex: 1 }, { warningIndex: 1, elementIndex: 3 }],
  grid: [], materialInElement: [{ elementIndex: 3, materialIndex: 0, volume: 2, isPaint: false }, { elementIndex: 3, materialIndex: 1, volume: 9, isPaint: true }],
  material: [{ index: 0, name: 'Brick' }, { index: 1, name: 'Paint' }],
};
const doc = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, { getAll: async () => v.map((x, i) => ({ index: i, ...x })) }]));

(async () => {
  assert.strictEqual(shown('1|Yes', 1), 'Yes'); assert.strictEqual(shown('a|b', 3), 'a|b'); assert.strictEqual(shown(null, 3), '');
  const snaps = await vimSnapshots(doc, F, { exported: '2027-09-03T15:00:00-04:00', role: t => t === 'HOST-ARCH' ? 'ARCH' : 'STRUCT', file: 'test.vim' });
  assert.strictEqual(snaps.length, 2, 'one snapshot per Revit document');
  const [a, s] = snaps;
  assert.deepStrictEqual(a.document, { title: 'HOST-ARCH', role: 'ARCH', workshared: true, revitVersion: '2027' });
  assert.strictEqual(s.document.linked, true); assert.strictEqual(s.document.role, 'STRUCT'); assert.strictEqual(s.elements.length, 1);
  assert.deepStrictEqual(a.elements.map(e => e.id), [100, 101, 200], 'types, levels and views are not elements');
  const d = a.elements[0], w = a.elements[2];
  assert.strictEqual(d.categoryId, 'OST_Doors'); assert.strictEqual(d.category, 'Portes', 'the category as Revit shows it; matched on its id');
  assert.strictEqual(d.type, 'D1 900x2100'); assert.strictEqual(d.values['Type Name'], 'D1 900x2100');
  assert.strictEqual(d.values.Mark, 'D-101'); assert.strictEqual(a.elements[1].values.Mark, '', 'an empty value is written as ""');
  assert.strictEqual(d.values['Assembly Code'], 'C1020', 'a type value is read from the type');
  assert.strictEqual(d.values.Width, '900 mm', 'a measure as Revit shows it');
  assert.strictEqual(d.values.Description, 'a|b text with a bar', 'text keeps its bars');
  assert.strictEqual(d.values.OB_Door_BarrierFree, 'Yes'); assert.strictEqual(a.elements[1].values.OB_Door_BarrierFree, 'No');
  assert.ok(!('Comments' in d.values), 'a parameter the plan does not ask is not written');
  assert.ok(!('Type Mark' in d.values), 'a parameter the element does not have is not written');
  assert.strictEqual(d.level, '1ST-FLR'); assert.strictEqual(a.elements[1].level, ''); assert.strictEqual(d.workset, 'Shell');
  assert.strictEqual(w.material, 'Brick', 'the main material leaves paint out'); assert.strictEqual(w.values['Assembly Code'], 'B2010', 'a wall finds its type by name');
  assert.strictEqual(s.elements[0].workset, '', 'a model that is not workshared has no worksets');
  assert.strictEqual(a.model.warnings, 2); assert.deepStrictEqual(a.model.identicalInstances, [100, 101]);
  assert.deepStrictEqual(a.model.levels, [{ name: '1ST-FLR', elevation: 3048 }], 'elevations in mm');
  assert.deepStrictEqual(a.model.worksets, ['Shell']); assert.deepStrictEqual(a.model.views3d, ['OB-EXPORT-3D']);
  assert.strictEqual(a.plan.fingerprint, F.plan.fingerprint); assert.deepStrictEqual(a.source.notMeasured, ['importedCad']);

  // ---- 2. Snapshots from a .vim make a valid series with a header made from the requirement file alone.
  const { H } = fromFile(F, { roles: [{ code: 'ARCH' }, { code: 'STRUCT' }], milestone: 'final50' });   // doors need a Mark from Final design 50%
  const later = JSON.parse(JSON.stringify(snaps)); later.forEach(x => { x.exported = '2027-10-01T15:00:00-04:00'; }); later[0].elements[1].values.Mark = 'D-102';
  const series = buildSeries(F, H, [{ created: snaps[0].exported, snapshots: snaps }, { created: later[0].exported, snapshots: later }]);
  assert.deepStrictEqual(validateSeries(series), [], 'the dashboard accepts the series');
  assert.strictEqual(series.versions.length, 2);
  assert.ok(series.versions[1].byRole.ARCH.valuesFixed >= 1, 'filling a Mark counts as fixed');
  for (const id of ['prelim100', 'handover']) { const x = fromFile(F, { roles: [{ code: 'ARCH' }], milestone: id }).H;
    assert.strictEqual(buildSeries(F, x, [{ created: snaps[0].exported, snapshots: [snaps[0]] }]).versions[0].milestone, id, 'a chosen milestone applies'); }
  console.log('vim snapshot + series: OK');

  // ---- 3. The page: a requirement file and two snapshot files give the dashboard and the model page, in a browser.
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright not installed: page test skipped'); return; }
  const sample = JSON.parse(fs.readFileSync(path.join(root, 'montreal/data/sample-snapshot-STRUCT.json'), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'check-'));
  const s1 = path.join(tmp, 'STRUCT-1.snapshot.json'), s2 = path.join(tmp, 'STRUCT-2.snapshot.json');
  fs.writeFileSync(s1, JSON.stringify(sample));
  const b2 = JSON.parse(JSON.stringify(sample)); b2.exported = '2027-10-15T15:00:00-04:00'; fs.writeFileSync(s2, JSON.stringify(b2));
  const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, x) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/json' }); r.end(x); }); });
  await new Promise(ok => srv.listen(0, ok));
  const base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errors = [];
  try {
    for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const p = await b.newPage({ viewport: vp }); p.on('pageerror', e => errors.push(e.message));
      await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      await p.goto(base + '/compliance/check/');
      await p.setInputFiles('#reqIn', path.join(root, 'montreal/plan/OpenBEP-requirements-montreal.json'));
      await p.setInputFiles('#modIn', [s1, s2]);
      await p.waitForFunction(() => document.querySelectorAll('input.role').length === 2);
      await p.click('#runBtn');
      await p.waitForSelector('#out .ok, #out .err', { timeout: 60000 });
      const out = await p.textContent('#out');
      assert.ok(/Checked\. 2 versions, 2 files/.test(out), 'page result: ' + out.slice(0, 300));
      const wide = await p.evaluate(() => { const W = innerWidth; if (document.documentElement.scrollWidth <= W + 1) return '';   // 1 px of rounding, as in test_page.js
        return [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > W + 1 && !e.closest('.ob-links')).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)).join(', ') || 'width ' + document.documentElement.scrollWidth; });
      assert.ok(!wide, 'sideways scroll at ' + vp.width + ': ' + wide);
      await p.goto(base + '/compliance/?local=1'); await p.waitForSelector('#liveBar:not([hidden])');
      assert.ok(!(await p.$('.err')), 'the dashboard shows the local series');
      assert.ok(/Your own model files/.test(await p.textContent('#liveBar')));
      await p.goto(base + '/compliance/model/?local=1&no3d=1'); await p.waitForSelector('#app:not([hidden])');
      assert.ok(/Your models/.test(await p.textContent('#exNote')));
      await p.close();
    }
  } finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
  console.log('check page: OK');
})().catch(e => { console.error(e); process.exit(1); });
