// Checks every dated version of the two Montreal test buildings against their BIM execution plan and writes what
// compliance/plan/ shows: data/{project}.json. The models are not in the repository (a .vim holds the path and user name of the
// computer that exported it), so give their folder. Needs the npm package vim-format (NODE_PATH).
//   node compliance/plan/build.js FOLDER        FOLDER holds mtl_walkup_V1_2027-04-23.vim and so on
// Counts come from compliance/tools/ (the same code as compliance/check/ and VIM Flex); nothing is judged here.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..'), T = path.join(root, 'compliance/tools'), dir = process.argv[2];
if (!dir) { console.error('Usage: node compliance/plan/build.js FOLDER_OF_VIM_FILES'); process.exit(1); }
const V = require('vim-format/dist/index.js'), { vimSnapshots } = require(path.join(T, 'vim_snapshot.js')), S = require(path.join(T, 'snapshots_to_series.js')), { elementStates } = require(path.join(T, 'reqeval.js')), A = require(path.join(T, 'auto_header.js'));
const FP = require(path.join(root, 'vim-flex/ComplianceDashboard/floor-plan.js'));
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'projects.json'), 'utf8'));
const CODE = { real: 'r', empty: 'e', wrong: 'w', none: '-' }, thin = d => d.replace(/-?\d+\.\d+/g, n => String(Math.round(n * 100) / 100)), r2 = a => a.map(n => Math.round(n * 100) / 100);
const old = new Map(P.oldNames);

(async () => {
  for (const p of P.projects) {
    const F0 = JSON.parse(fs.readFileSync(path.join(__dirname, 'requirements', p.id + '.json'), 'utf8')), hf = A.fromFile(F0), F = hf.F || F0, H = hf.H || hf.header || hf;
    const mids = F.milestones.map(m => m.id), full = mids[mids.length - 1], q = new Map();
    for (const t of F.elementTypes) for (const x of t.requirements) if (!q.has(x.id)) q.set(x.id, x);
    for (const g of F.requirementGroups || []) for (const x of g.requirements) if (!q.has(x.id)) q.set(x.id, x);
    const types = {}, params = {}, strings = [], at = new Map(), str = s => { if (!at.has(s)) { at.set(s, strings.length); strings.push(s); } return at.get(s); };
    const versions = [];
    for (const f of fs.readdirSync(dir).filter(f => f.startsWith(p.model + '_V') && f.endsWith('.vim')).sort()) {
      const b = fs.readFileSync(path.join(dir, f)), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), doc = await V.VimDocument.createFromBfast(new V.BFast({ buffer: buf }));
      // the models were made before OpenBEP's subject-first names: read each old name as the one that replaced it, and count them
      const pd = await doc.parameterDescriptor.getAll(); const renamed = new Set(); for (const d of pd) if (old.has(d.name)) { renamed.add(d.name); d.name = old.get(d.name); }
      doc.parameterDescriptor.getAll = async () => pd;
      const snaps = await vimSnapshots(doc, F, { role: () => 'team' }), els = new Map();
      for (const { T: tab, who } of S.snapshotTables(F, snaps)) for (const mid of mids) for (const t of elementStates(F, tab, mid).types) for (const row of t.rows) for (const [i, st] of row.states) {
        const e = who[i].e; if (!els.has(e.id)) els.set(e.id, { k: e.id, t: t.id, n: e.type, l: e.level, c: e.category, v: {} });
        const o = els.get(e.id), x = q.get(row.id); types[t.id] = F.elementTypes.find(y => y.id === t.id).name;
        params[row.id] = { label: x.label, param: Array.isArray(x.revitParameters) ? x.revitParameters.join(' and ') : x.revitParameter || x.label, uses: x.neededFor || [], check: (H.valueChecks.find(c => c.requirements.includes(row.id)) || {}).id };
        if (!o.v[row.id]) { const names = [...(Array.isArray(x.revitParameters) ? x.revitParameters : [x.revitParameter]), ...x.columnNames].filter(Boolean), norm = s => String(s).toLowerCase().replace(/[\s_-]/g, '').replace(/\(.*$/, ''), hit = Object.entries(e.values).find(([k, v]) => String(v).trim() && names.some(n => norm(n) === norm(k)));
          o.v[row.id] = [CODE[st], mids.indexOf(mid), str(st === 'real' || st === 'wrong' ? String(hit ? hit[1] : '') : '')]; }
      }
      // proof that the short form gives the same totals as the engine, at every milestone
      for (const [mi, mid] of mids.entries()) { const E = S.versionStates(F, snaps, mid).filter(x => x.state !== 'none'); let n = 0, ok = 0; for (const o of els.values()) for (const [st, due] of Object.values(o.v)) if (due <= mi && st !== '-') { n++; ok += st === 'r'; }
        if (n !== E.length || ok !== E.filter(x => x.state === 'real').length) throw new Error(`${f} ${mid}: ${ok} of ${n}, the engine says ${E.filter(x => x.state === 'real').length} of ${E.length}`); }
      const plan = await FP.build({ read: FP.reader(buf), key: 'id' }), id = /_(V\d+)_/.exec(f)[1], date = /\d{4}-\d{2}-\d{2}/.exec(f)[0], lv = {};
      for (const o of els.values()) if (plan.at[o.k] !== undefined) lv[o.k] = plan.floors[plan.at[o.k]].name;
      const now = F.milestones.find(m => m.date >= date) || F.milestones[mids.length - 1];
      versions.push({ id, date, story: (p.changes || {})[id], renamed: renamed.size, rules: Object.fromEntries(Object.entries(S.measureRules(F, H, snaps, now.id)).map(([k, x]) => [k, [x.value, x.pass ? 1 : 0]])),
        elements: [...els.values()].map(o => ({ k: o.k, t: o.t, n: str(o.n), l: lv[o.k] || o.l || '', v: o.v })),
        floors: plan.floors.map(f => ({ name: f.name, box: r2(f.box), rooms: f.rooms.map(r => ({ k: r.k, name: r.name, d: thin(r.d), box: r2(r.box) })), shapes: f.shapes.map(s => ({ k: s.k, c: s.c, t: s.kind, d: thin(s.d), box: r2(s.box) })) })) });
    }
    const out = { format: 'openbep-plan-history/1', project: { id: p.id, name: p.name, address: p.address, fiction: p.fiction, code: p.code }, plan: { builderVersion: F.plan.builderVersion, fingerprint: F.plan.fingerprint },
      milestones: F.milestones.map(m => ({ id: m.id, name: m.name, date: m.date, target: m.targetPercent, lod: m.lodFrom })), lod: Object.fromEntries(F.elementTypes.filter(t => types[t.id]).map(t => [t.id, t.lod])),
      types, params, checks: H.valueChecks.map(c => ({ id: c.id, label: c.label, help: c.help, goal: c.goal })), rules: S.ruleList(F, H).map(r => ({ id: r.id, label: r.label, limit: r.limitText, unit: r.unit, help: r.help })), strings, versions };
    const text = JSON.stringify(out); if (/[A-Za-z]:\\\\|\\\\Users/.test(text)) throw new Error('a computer path is in the results');
    fs.writeFileSync(path.join(__dirname, 'data', p.id + '.json'), text + '\n'); console.log(p.id, Math.round(text.length / 1024) + ' KB', versions.map(v => v.id + ' ' + v.elements.length + ' elements').join(', '));
  }
})().catch(e => { console.error(e); process.exit(1); });
