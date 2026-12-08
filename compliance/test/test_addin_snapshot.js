// Reads a snapshot written by the add-in's own C# code (OpenBepSync.Tests, SnapshotFileTests, with OPENBEP_SNAPSHOT_OUT set)
// and checks the series script places every element on its element type and scores it, so the Revit side and the
// dashboard side agree on the file. Usage: node compliance/test/test_addin_snapshot.js <snapshot.json>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const root = path.resolve(__dirname, '..', '..');
const { snapshotTables } = require(path.join(root, 'compliance', 'tools', 'snapshots_to_series.js'));
const { elementStates, percentages } = require(path.join(root, 'compliance', 'tools', 'reqeval.js'));
const { readPlan } = require(path.join(root, 'compliance', 'tools', 'read_plan.js'));

const F = JSON.parse(fs.readFileSync(path.join(root, 'revit-addin', 'OpenBepSync', 'test', 'OpenBEP-requirements-school-example.json'), 'utf8'));
const S = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
assert.strictEqual(S.format, 'openbep-model-snapshot');
assert.strictEqual(S.plan.fingerprint, F.plan.fingerprint, 'the snapshot names the plan it was read with');
const plan = readPlan(F);
assert.strictEqual(S.elements.length, plan.categories.length, 'one element per category of the read plan');
let scored = 0;
for (const m of F.milestones) {
  const ids = new Set();
  for (const { T } of snapshotTables(F, [S])) for (const c of percentages(F, elementStates(F, T, m.id), m.id)) if (c.n > 0) ids.add(c.id);
  // each category's one element lands on one of its element types (walls: the one its Function picks)
  for (const c of plan.categories) {
    const asked = c.elementTypes.filter(id => (F.elementTypes.find(t => t.id === id).requiredAt || {})[m.id]);
    if (asked.length) assert.ok(asked.some(id => ids.has(id)), `${m.id}: no element of ${c.category} was scored (${asked.join(', ')})`);
  }
  scored += ids.size;
}
console.log(`add-in snapshot: ${S.elements.length} elements, ${scored} element-type scores over ${F.milestones.length} milestones`);
