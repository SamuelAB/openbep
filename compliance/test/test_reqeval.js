// Proves that the per-element check (compliance/tools/reqeval.js) gives the same percentages as the reference
// evaluator in translations/tools/reqfile_parity.js, which is itself proven equal to the BEP Builder's own check.
//   1. The school example's requirement file and model table (revit-addin/OpenBepSync/test), every milestone, with the
//      full table, without the Family column, and without Function and Family.
//   2. The Montreal requirement file on simulated Revit snapshots (montreal/tools/simulate.js), one table per category,
//      at three dates, every milestone.
// Then a negative control: one value changed in a copy of the table must change the result.
// Usage: node compliance/test/test_reqeval.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const root = path.resolve(__dirname, '..', '..');
const ref = require(path.join(root, 'translations', 'tools', 'reqfile_parity.js'));
const { elementStates, percentages, norm } = require(path.join(root, 'compliance', 'tools', 'reqeval.js'));
const { snapshotTables } = require(path.join(root, 'compliance', 'tools', 'snapshots_to_series.js'));

let compared = 0;
function same(F, T, label) {
  for (const m of F.milestones) {
    const a = ref.evaluate(F, T, m.id).cats, b = percentages(F, elementStates(F, T, m.id), m.id);
    const key = c => c.id;
    assert.deepStrictEqual(b.map(key), a.map(key), `${label}, ${m.id}: element types differ`);
    a.forEach((x, i) => { const y = b[i];
      assert.strictEqual(y.n, x.n, `${label}, ${m.id}, ${x.id}: element count`);
      assert.strictEqual(y.fill, x.fill, `${label}, ${m.id}, ${x.id}: score ${y.fill} vs ${x.fill}`);
      assert.strictEqual(y.pass, x.pass, `${label}, ${m.id}, ${x.id}: pass`);
      assert.deepStrictEqual(y.rows.map(r => [r.n, r.grp || null, r.has, r.ok]), x.rows.map(r => [r.n, r.grp || null, r.has, r.ok]), `${label}, ${m.id}, ${x.id}: rows`);
      compared += x.rows.length; });
  }
}
const drop = (T, names) => { const keep = T.head.map((h, i) => names.includes(norm(h)) ? -1 : i).filter(i => i >= 0);
  return { head: keep.map(i => T.head[i]), rows: T.rows.map(r => keep.map(i => r[i] ?? '')) }; };

// 1. School example
const testDir = path.join(root, 'revit-addin', 'OpenBepSync', 'test');
const FS = JSON.parse(fs.readFileSync(path.join(testDir, 'OpenBEP-requirements-school-example.json'), 'utf8'));
const TS = ref.readTable(fs.readFileSync(path.join(testDir, 'reqfile-parity-model.csv'), 'utf8'));
same(FS, TS, 'school, full table');
same(FS, drop(TS, ['family']), 'school, no Family');
same(FS, drop(TS, ['family', 'function']), 'school, no Function or Family');

// 2. Montreal, simulated snapshots
const FM = require(path.join(root, 'montreal', 'plan', 'OpenBEP-requirements-montreal.json'));
const sim = require(path.join(root, 'montreal', 'tools', 'simulate.js'));
const day = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
for (const d of ['2027-06-18', '2027-11-05', '2028-03-10']) {
  const snaps = ['ARCH', 'STRUCT', 'MEP', 'CIVIL'].map(r => ({ document: { title: r, role: r }, elements: sim.elementsOf(r, day(d)), model: {} }));
  for (const { T } of snapshotTables(FM, snaps)) same(FM, T, `montreal ${d}, ${T.rows[0][0]}`);
}

// 3. Negative control: a door's first filled required value blanked must lower that row.
const T2 = { head: TS.head, rows: TS.rows.map(r => [...r]) }, ci = T2.head.findIndex(h => norm(h) === 'typemark');
const di = T2.rows.findIndex(r => norm(r[0]) === 'doors' && r[ci]); T2.rows[di][ci] = '';
const pick = (F, T) => percentages(F, elementStates(F, T, 'final90'), 'final90').find(c => c.id === 'door').rows.find(r => /type mark/i.test(r.n)).ok;
assert.notStrictEqual(pick(FS, T2), pick(FS, TS), 'negative control: blanking a value did not change the result');
assert.strictEqual(pick(FS, T2), ref.evaluate(FS, T2, 'final90').cats.find(c => c.id === 'door').rows.find(r => /type mark/i.test(r.n)).ok, 'negative control: the two checks differ');

console.log(`REQEVAL OK: ${compared} requirement rows equal to the reference evaluator (school and Montreal), negative control caught`);
