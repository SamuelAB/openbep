// Adds the earlier versions of a model to its dashboard, so the screen can step through them and draw the values filled over time.
// node history.cjs <data.json of the latest version> <data.json of an earlier version> [more ...]
//   Make each data.json with build.cjs, from its own .vim file, with the same requirement file and firms file. Any order: the
//   export dates sort them. The latest file is written again with D.versions; the others are only read.
// A version is stored as what differs from the latest one. view.js puts it back together (ComplianceView.versionOf), and this
// script checks that every count comes back the same before it writes anything.
'use strict';
const fs = require('fs'), path = require('path');
require('../../../vim-flex/ComplianceDashboard/view.js');
const versionOf = globalThis.ComplianceView.versionOf;
const [target, ...older] = process.argv.slice(2);
if (!older.length) { console.error('usage: node history.cjs <latest data.json> <earlier data.json> [...]'); process.exit(2); }
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), D = read(target); delete D.versions;
const strings = new Map(D.strings.map((s, i) => [s, i])), S = s => { if (!strings.has(s)) { strings.set(s, D.strings.length); D.strings.push(s); } return strings.get(s); };
const rk = r => r.label + '|' + r.param, reqs = new Map(D.reqs.map((r, i) => [rk(r), i])), Q = r => { if (!reqs.has(rk(r))) { reqs.set(rk(r), D.reqs.length); D.reqs.push(r); } return reqs.get(rk(r)); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), codeCount = c => { if (c.skipped) return null; const n = {}; for (const x of c.results) n[x.s] = (n[x.s] || 0) + 1; return n; };
const now = new Map(D.elements.map(e => [e[0], e]));

const versions = older.map(f => { const O = read(f), where = f + ': ';
  if (O.exported >= D.exported) throw new Error(where + 'is not older than the latest version');
  if (!same(O.milestones.map(m => [m.id, m.date, m.target]), D.milestones.map(m => [m.id, m.date, m.target])) || !same(O.firms, D.firms)) throw new Error(where + 'was checked against another plan or firms file');
  const v = { file: O.file || path.basename(f), exported: O.exported, gone: [], els: {}, rows: {}, full: {}, counts: O.milestones.map(m => [m.met, m.required]), rules: O.milestones.map(m => m.rules.map(r => [r.value, r.pass, r.ids])), code: codeCount(O.code) };
  const had = new Set(O.elements.map(e => e[0])); v.gone = D.elements.map(e => e[0]).filter(id => !had.has(id));
  const map = O.reqs.map(Q), str = O.strings.map(S);
  for (const e of O.elements) { const id = e[0], rec = [id, ...e.slice(1, 5).map(i => str[i]), ...e.slice(5)]; if (!same(rec, now.get(id))) v.els[id] = rec.slice(1);
    const was = O.milestones.map(m => (O.sets[m.set][id] || []).map(x => [map[x[0]], x[1], str[x[2]]])), is = D.milestones.map(m => D.sets[m.set][id] || []);
    const asks = l => l.map(r => r.map(x => x[0])), val = new Map(); let plain = same(asks(was), asks(is));
    for (const r of was) for (const x of r) { if (val.has(x[0]) && !same(val.get(x[0]), x)) plain = false; val.set(x[0], x); }
    if (!plain) { v.full[id] = was.map((r, i) => i && same(r, was[i - 1]) ? 0 : r); continue; }
    const cur = new Map(is.flat().map(x => [x[0], x])), diff = [...val.values()].filter(x => !same(x, cur.get(x[0]))); if (diff.length) v.rows[id] = diff; }
  return v; }).sort((a, b) => a.exported < b.exported ? -1 : 1);
D.versions = [...versions, { file: D.file || path.basename(target), exported: D.exported }];

versions.forEach((v, i) => { const B = versionOf(D, i); B.milestones.forEach((m, j) => { let met = 0, n = 0; for (const r of Object.values(B.sets[m.set])) for (const x of r) { n++; if (x[1] === 1) met++; }
  if (met !== v.counts[j][0] || n !== v.counts[j][1]) throw new Error(`${v.file}, ${m.id}: ${met}/${n} after packing, ${v.counts[j].join('/')} before`); }); });
fs.writeFileSync(target, JSON.stringify(D));
console.log(D.versions.map(v => v.exported.slice(0, 10) + '  ' + JSON.stringify(v).length + ' characters').join('\n'));
