// What a Revit add-in must read for a snapshot (compliance/SNAPSHOT.md), worked out from the requirement file alone:
// for each Revit category the plan names, the element types it can land on and the parameter names to write.
// The OpenBepSync add-in's own reader is tested against this list (revit-addin/docs/continuous-check.md).
// Usage: node compliance/tools/read_plan.js <requirements.json> <out.json> [--check]
'use strict';
{ // a block, so these names stay out of the page's global scope when loaded as a <script>
const NODE = typeof module !== 'undefined' && !!module.exports;   // also runs in the browser (compliance/check/), after reqeval.js and snapshots_to_series.js
const { norm } = NODE ? require('./reqeval.js') : self.OpenbepReqeval;
const { namesFor } = NODE ? require('./snapshots_to_series.js') : self.OpenbepSeries;

function readPlan(F) {
  const cats = new Map();
  const split = (F.tableRule.split || [])[0];
  for (const t of F.elementTypes) {
    if (t.on === false) continue;
    const names = new Set(), lookups = [];
    const reqs = [...t.requirements, ...(F.requirementGroups || []).filter(g => g.appliesTo.includes(t.id)).flatMap(g => g.requirements)];
    const asked = new Set(Object.values(t.requiredAt).flat());
    for (const g of F.requirementGroups || []) if (g.appliesTo.includes(t.id)) Object.values(g.requiredAt[t.id] || {}).flat().forEach(i => asked.add(i));
    for (const q of reqs) { if (!asked.has(q.id)) continue;
      if (q.revitParameter == null && !q.revitParameters) lookups.push({ requirement: q.id, anyOf: q.columnNames }); else namesFor(q).forEach(n => names.add(n)); }
    for (const c of t.revitCategories || []) {
      if (c.role === 'part') continue;
      const name = c.name.replace(/\s+-\s+.*$/, ''), key = name;
      if (!cats.has(key)) cats.set(key, { category: name, revitId: c.id, elementTypes: [], parameters: new Set(), lookups: [] });
      const x = cats.get(key);
      // only the first element type in file order takes plain rows of a category; walls are placed by revitWhere
      const first = F.elementTypes.find(u => u.on !== false && u.categoryNames.includes(norm(name)));
      if (first && first.id !== t.id && !(split && split.cells.includes(norm(name)))) continue;
      x.elementTypes.push(t.id); names.forEach(n => x.parameters.add(n)); x.lookups.push(...lookups);
    }
  }
  if (split) { const w = cats.get('Walls'); if (w) ['Function', 'Structural Usage', 'Structural Material Class'].forEach(n => w.parameters.add(n)); }
  return { format: 'openbep-snapshot-read-plan', formatVersion: '0.1', plan: F.plan.name, fingerprint: F.plan.fingerprint,
    categories: [...cats.values()].filter(c => c.elementTypes.length).map(c => ({ ...c, parameters: [...c.parameters] })) };
}
if (NODE) module.exports = { readPlan }; else self.OpenbepReadPlan = { readPlan };

if (NODE && require.main === module) {
  const fs = require('node:fs');
  const [rq, out] = process.argv.slice(2);
  const text = JSON.stringify(readPlan(JSON.parse(fs.readFileSync(rq, 'utf8'))), null, 1) + '\n';
  if (process.argv.includes('--check')) { if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== text) { console.error(out + ' is out of date: run node compliance/tools/read_plan.js ' + rq + ' ' + out); process.exit(1); } console.log(out + ' is up to date'); }
  else { fs.writeFileSync(out, text); console.log('wrote ' + out); }
}
}
