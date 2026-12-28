// Writes data/harbour.json, the example with four firms, from the results the combined dashboard already publishes for it
// (docs/compliance-dashboard/web/site/harbour-street/). No .vim of the earlier versions is needed. Run again after those change.
//   node compliance/plan/build_example.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), root = path.resolve(__dirname, '../..'), T = path.join(root, 'compliance/tools');
require(path.join(root, 'vim-flex/ComplianceDashboard/view.js'));
const { param } = require('./build_common.js'), { versionOf } = globalThis.ComplianceView, FP = require(path.join(root, 'vim-flex/ComplianceDashboard/floor-plan.js')), A = require(path.join(T, 'auto_header.js')), S = require(path.join(T, 'snapshots_to_series.js'));
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')), r2 = a => a.map(n => Math.round(n * 100) / 100), thin = d => d.replace(/-?\d+\.\d+/g, n => String(Math.round(n * 100) / 100));

(async () => {
  for (const p of read('compliance/plan/projects.json').projects.filter(p => p.history)) {
    const D = read(p.history), hf = A.fromFile(read(p.requirements)), F = hf.F, H = hf.H || hf.header || hf, mids = F.milestones.map(m => m.id), on = F.elementTypes.filter(t => t.on), byId = Object.fromEntries(on.map(t => [t.id, t]));
    const types = {}, params = {}, strings = [], at = new Map(), str = s => { if (!at.has(s)) { at.set(s, strings.length); strings.push(s); } return at.get(s); };
    // the results name a category; the plan splits walls in three, by firm and by what it asks of them
    const is = (c, cat) => c.name.split(' - ')[0] === cat;
    const typeOf = (cat, firm, asks) => cat === 'Walls' ? byId[D.firms[firm].code === 'STRUCT' ? 'retaining_wall' : asks.has('Function') ? 'wall_exterior' : 'wall_interior'] : on.find(t => is(t.revitCategories[0], cat)) || on.find(t => t.revitCategories.some(c => is(c, cat)));
    const reqOf = (t, q) => { const x = t.requirements.find(r => r.label === q.label) || t.requirements.find(r => r.revitParameter === q.param) || [...(F.requirementGroups || []), ...F.elementTypes].flatMap(g => g.requirements).find(r => r.label === q.label && (r.revitParameter || '') === (q.param || '')) || F.elementTypes.flatMap(g => g.requirements).find(r => r.label === q.label);   // the counting code asks Plumbing Equipment for a pump's values too
      if (!x) throw new Error(`${t.id} has no requirement ${q.label}`); return x; };
    const ruleId = S.ruleList(F, H).map(r => r.id); if (ruleId.length !== D.milestones[0].rules.length) throw new Error('the model rules differ');
    const buf = fs.readFileSync(path.join(root, p.model3d)), plan = await FP.build({ read: FP.reader(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), key: 'id' }), owner = {};
    const versions = D.versions.map((_, i) => { const X = versionOf(D, i), S = X.strings, elements = X.elements.map(e => {
      const v = {}, all = X.milestones.map(m => (X.sets[m.set] || {})[e[0]] || []), asks = new Set(all.flat().map(x => X.reqs[x[0]].param)), t = typeOf(S[e[1]], e[5], asks); types[t.id] = t.name;
      if (owner[t.id] !== undefined && owner[t.id] !== e[5]) throw new Error(t.id + ' has two firms'); owner[t.id] = e[5];
      all.forEach((l, mi) => { for (const [q, st, val] of l) { const x = reqOf(t, X.reqs[q]); params[x.id] = params[x.id] || param(x, H);
        if (!v[x.id]) v[x.id] = [st === 1 ? 'r' : st === 2 ? 'w' : 'e', mi, str(st ? String(S[val] || '') : '')]; } });
      // a value can be asked at a milestone, left out at the next and asked again: name the milestones that leave it out
      for (const [id, c] of Object.entries(v)) { const skip = mids.map((_, mi) => mi).filter(mi => mi > c[1] && !all[mi].some(([q]) => reqOf(t, X.reqs[q]).id === id)); if (skip.length) c.push(skip); }
      return { k: e[0], t: t.id, n: str(S[e[3]]), c: str(S[e[1]]), f: str(S[e[2]]), m: str(p.firms[e[5]] + '\u2019s model'), l: S[e[4]], v }; });
      X.milestones.forEach((m, mi) => { let need = 0, ok = 0; for (const e of elements) for (const [st, due, , skip] of Object.values(e.v)) if (due <= mi && !(skip && skip.includes(mi))) { need++; ok += st === 'r'; } if (need !== m.required || ok !== m.met) throw new Error(`${X.exported} ${m.id}: ${ok} of ${need}, the dashboard says ${m.met} of ${m.required}`); });
      // the results give how many Marks repeat, not where: find them, and hold the count to the published one
      const marks = new Map(); for (const e of elements) { const c = e.v.mark, w = c && strings[c[2]]; if (w) { const k = e.m + '|' + e.c + '|' + w; marks.set(k, [...(marks.get(k) || []), [e.k, e.c, e.f, e.n, e.m, str('Mark ' + w)]]); } }
      const twice = [...marks.values()].filter(l => l.length > 1).flat(), said = X.milestones[0].rules.find(r => /duplicate Mark/.test(r.label)); if (twice.length !== said.value) console.warn(`${X.exported.slice(0, 10)}: ${twice.length} repeated Marks found, the dashboard says ${said.value}`);
      const date = X.exported.slice(0, 10), now = Math.max(0, mids.findIndex((_, j) => F.milestones[j].date >= date)), gone = D.versions[i].gone;
      return { id: 'V' + (i + 1), date, renamed: 0, gone, rules: Object.fromEntries(X.milestones[now].rules.map((r, k) => [ruleId[k], [r.pass === null ? null : r.value, r.pass === null ? null : r.pass ? 1 : 0]])), found: twice.length ? { 'unique-value': { rows: twice } } : {}, elements }; });
    const out = { format: 'openbep-plan-history/1', project: { id: p.id, name: p.name, address: p.address, fiction: p.fiction, code: p.code }, plan: { builderVersion: F.plan.builderVersion, fingerprint: F.plan.fingerprint },
      milestones: F.milestones.map(m => ({ id: m.id, name: m.name, date: m.date, target: m.targetPercent, lod: m.lodFrom })), lod: Object.fromEntries(on.filter(t => types[t.id]).map(t => [t.id, t.lod])),
      firms: p.firms, owner, expect: p.expect, asked: on.map(t => ({ id: t.id, name: t.name, lod: t.lod, from: mids.findIndex(m => (t.requiredAt[m] || []).length) })),
      always: [F.placeholders.always, F.placeholders.flags], types, params, checks: H.valueChecks.map(c => ({ id: c.id, label: c.label, help: c.help, goal: c.goal })), rules: D.milestones[0].rules.map((r, k) => ({ id: ruleId[k], label: r.label, limit: r.limit, unit: r.unit, help: r.help })), strings,
      floors: plan.floors.map(f => ({ name: f.name, box: r2(f.box), rooms: f.rooms.map(r => ({ k: r.k, name: r.name, d: thin(r.d), box: r2(r.box) })), shapes: f.shapes.map(s => ({ k: s.k, c: s.c, t: s.kind, d: thin(s.d), box: r2(s.box) })) })), versions };
    const f = path.join(__dirname, 'data', p.id + '.json'); fs.writeFileSync(f, JSON.stringify(out) + '\n'); console.log(p.id, Math.round(fs.statSync(f).size / 1024) + ' KB', versions.map(v => v.date + ' ' + v.elements.length).join(', '), JSON.stringify(owner));
  }
})().catch(e => { console.error(e); process.exit(1); });
