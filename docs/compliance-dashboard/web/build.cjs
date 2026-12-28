// Runs both checks on one .vim and writes site/data.json for the dashboard. Any Revit-exported .vim can be swapped in.
// node build.cjs <vim> <requirements.json> <openbep root> <openbuildingcode root> <building name> <plan name> [organized levels.json]
//   OUT=<folder>        where data.json goes (site/ when left out)
//   EXPORTED=<date>     when the model was exported, when the file's own date is not it
//   FIRMS=<firms.json>  who models what: the format is described in vim-flex/ComplianceDashboard/firms.js
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const OL = require('./organized-levels.js'), FW = require('../../../vim-flex/ComplianceDashboard/firms.js');
const OUT = process.env.OUT || path.join(__dirname, 'site'), FIRMS = process.env.FIRMS ? JSON.parse(fs.readFileSync(process.env.FIRMS)) : null;
if (FIRMS && FW.problem(FIRMS)) throw new Error(FW.problem(FIRMS));
const [vim, reqFile, OB, BC, building, planName, orgFile] = process.argv.slice(2);
const T = path.join(OB, 'compliance/tools/');
const { snapshotTables, measureRules, ruleList, versionStates } = require(T + 'snapshots_to_series.js');
const { elementStates } = require(T + 'reqeval.js'), AH = require(T + 'auto_header.js'), { roomCheck } = require(T + 'room_check.js');
global.self = global; global.window = global; if (!global.crypto) global.crypto = crypto.webcrypto;
require(path.join(BC, 'assets/vendor/vim-format.js'));
const W = path.join(BC, 'tools/vimflex/BuildingCodeCheck/'), V = require(W + 'vim.js'), EN = require(W + 'engine.js'), P = require(W + 'presence.js'), C = require(W + 'core.js'), Q = require(W + 'paramquality.js'), A = require(W + 'advice.js'); require(W + 'data.js');
const withFirms = R => { if (R && FIRMS) { const of = category => FW.firmOf(FIRMS, { category, family: '', type: '' }); R.firm = of('Rooms'); for (const c of Object.values(R.contents || {})) c.firm = of(c.category); } return R; };
(async () => {
  const b = fs.readFileSync(vim), VF = global.VimFormat;
  const doc = await VF.VimDocument.createFromBfast(new VF.BFast({ buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }));
  const cols = {}; for (const [k, t, c] of V.COLUMNS) cols[k] = (doc[t] && doc[t]['getAll' + c]) ? Array.from((await doc[t]['getAll' + c]()) || []) : [];

  // --- the model's own levels, or the organized ones when that file is given
  const O = orgFile ? JSON.parse(fs.readFileSync(orgFile)) : null; if (O && OL.problem(O)) throw new Error(OL.problem(O));
  const docs = await doc.bimDocument.getAll(), title = ((docs[0] || {}).title) || '';
  const org = OL.apply(O, cols.lvEl.map((e, i) => ({ index: i, element: e, name: cols.elName[e], z: cols.lvElev[i], doc: title })), cols.elId.map((id, i) => ({ index: i, id: Number(id), doc: title })));
  cols.elLevel = cols.elLevel.map((l, e) => org.levelOf.has(e) ? org.levelOf.get(e) : l);
  cols.pEl.forEach((e, i) => { if (org.dropped.has(e) && cols.dName[cols.pDesc[i]] === 'Building Story') cols.pVal[i] = '0|No'; });

  // --- BEP
  const F = JSON.parse(fs.readFileSync(reqFile)), tmp = path.join(OUT, 'snapshot.json');
  require('child_process').execFileSync(process.execPath, [T + 'vim_snapshot.js', vim, reqFile, 'ARCH', tmp, ...(process.env.EXPORTED ? [process.env.EXPORTED] : [])], { env: process.env });
  const snap = JSON.parse(fs.readFileSync(tmp)); fs.unlinkSync(tmp); { const at = new Map(cols.elId.map((id, i) => [Number(id), i])); for (const e of snap.elements) { const l = org.levelOf.get(at.get(Number(e.id))); if (l !== undefined) e.level = cols.elName[cols.lvEl[l]]; } }
  const nc = {};
  const strings = [''], sid = new Map([['', 0]]), S = x => { x = x == null ? '' : String(x); if (!sid.has(x)) { sid.set(x, strings.length); strings.push(x); } return sid.get(x); };
  const els = new Map(), reqs = [], rid = new Map();
  const info = id => { for (const t of F.elementTypes) for (const q of t.requirements) if (q.id === id) return q; for (const g of F.requirementGroups || []) for (const q of g.requirements) if (q.id === id) return q; };
  // the same requirement id can ask a different Revit parameter on another element type
  const reqIx = (type, id) => { const t = F.elementTypes.find(t => t.id === type), q = t.requirements.find(q => q.id === id) || info(id);
    const p = (q.revitParameters || [q.revitParameter])[0], k = id + '|' + p; if (!rid.has(k)) { rid.set(k, reqs.length); reqs.push({ label: q.label, param: p && /^Material \//.test(p) ? 'Structural Material' : p ? p.replace(/ \(names vary.*$/, '').replace(/^Export to IFC As \/.*/, 'Export to IFC As') : '' }); } return rid.get(k); };
  const sets = [], milestones = [];
  for (const m of F.milestones) {
    const rows = new Map(), lod = {}; let met = 0, required = 0, skipped = 0;
    for (const { T: tab, who } of snapshotTables(F, [snap])) {
      const E = elementStates(F, tab, m.id);
      for (const t of E.types) { for (const i of t.idx) { const c = who[i].e.category, L = lod[c] = lod[c] || []; if (t.lod && !L.includes(t.lod)) L.push(t.lod); } for (const r of t.rows) { const q = info(r.id), names = (q.revitParameters || [q.revitParameter, q.id]).filter(Boolean);
        if (q.notCheckable) { const k = q.label, n = [...r.states].filter(([, st]) => st !== 'none').length, o = nc[k] = nc[k] || { label: k, revit: (q.notCheckable.match(/gives "(.*)"\)/) || [])[1] || '', n: {} }; if (n) o.n[m.id] = (o.n[m.id] || 0) + n; skipped += n; continue; }
        for (const [i, st] of r.states) { if (st === 'none') continue; const e = who[i].e; els.set(e.id, e); required++; if (st === 'real') met++;
          const x = reqIx(t.id, r.id); if (!rows.has(e.id)) rows.set(e.id, []);
          let v = ''; const want = reqs[x].param; for (const n of [want, ...names]) if (n && e.values && e.values[n]) { v = e.values[n]; break; }
          rows.get(e.id).push([x, st === 'real' ? 1 : st === 'wrong' ? 2 : 0, S(v)]); } } }
    }
    const { F: F2, H } = AH.fromFile(F, { roles: [{ code: 'ARCH', document: snap.document.title }], milestone: m.id });
    const res = measureRules(F2, H, [snap], m.id), rules = ruleList(F2, H).map(r => ({ label: r.label, value: res[r.id].value, unit: r.unit, limit: r.limitText, pass: r.id === 'no-imported-cad' && (snap.source.notMeasured || []).includes('importedCad') ? null : r.id === 'worksets-named' && !snap.document.workshared ? null : res[r.id].pass,
      why: r.id === 'no-imported-cad' ? 'A .vim file does not list imported CAD.' : r.id === 'worksets-named' ? 'This model is not workshared.' : '', help: r.help || '',
      ids: r.id === 'no-identical-instances' ? snap.model.identicalInstances : r.id === 'elements-on-level' ? snap.elements.filter(e => e.level !== undefined && !e.level).map(e => e.id) : [] }));
    const key = JSON.stringify([...rows]); let si = sets.findIndex(s => s.key === key); if (si < 0) { si = sets.length; sets.push({ key, rows: Object.fromEntries(rows) }); }
    const chk = versionStates(F, [snap], m.id).filter(x => x.state !== 'none'); if (chk.length !== required + skipped) throw new Error('count mismatch ' + m.id);
    milestones.push({ id: m.id, name: m.name, date: m.date || null, lod, target: m.targetPercent, met, required, set: si, rules, ...(F.requiredRooms ? { rooms: withFirms(roomCheck(F, [snap], m.id)) } : {}) });
  }

  // --- Building code
  const facts = JSON.parse(fs.readFileSync(path.join(BC, 'data/code/facts.json')));
  const labels = Object.fromEntries(Object.entries(facts.facts).map(([k, f]) => [k, f.label]));
  const o = await C.run(cols, path.basename(vim), { OBCVim: V, OBCEngine: EN, OBCPresence: P, OBCQuality: Q, OBCAdvice: A, labels, data: global.OBC_DATA }), R = o.report;
  const ruleIx = new Map(), rules = [], parts = {};
  const eid = i => Number(cols.elId[i]);
  for (const e of R.elements) { const p = (o.parsed.parts[e.id] || []).map(eid); const own = Number(e.id.replace('vim-', '')); parts[e.id] = { label: e.label, kind: e.kind, ids: [...new Set([...(isFinite(own) && e.kind !== 'storey' ? [own] : []), ...p])] }; }
  const results = [];
  R.results.forEach((x, n) => { if (x.status === 'not-applicable') return;
    if (!ruleIx.has(x.rule)) { ruleIx.set(x.rule, rules.length); rules.push({ id: x.rule, title: x.title, plain: x.plain, article: x.source.code + ', ' + x.source.provision }); }
    const catOf = i => cols.catName[cols.elCat[i]], railRule = /guard|handrail|drop/.test([...(x.checks || []).map(c => c.fact), ...(x.missing || [])].join() + x.rule);
    const el = R.elements.find(e => e.id === x.element), only = el.kind === 'stair' && !railRule ? (o.parsed.parts[x.element] || []).filter(i => catOf(i) !== 'Railings').map(eid) : null;
    results.push({ ...(only ? { ids: only } : {}), r: ruleIx.get(x.rule), e: x.element, s: x.status, c: (x.checks || []).map(c => [c.fact, c.test, c.required, c.actual, c.unit || '', c.ok ? 1 : 0]), m: x.missing || [], a: o.advice.of[n] }); });
  console.log('code', JSON.stringify(R.summary));
  const n = {}; for (const x of results) n[x.s] = (n[x.s] || 0) + 1;
  for (const s of ['pass', 'fail', 'missing-info', 'not-automated']) if ((n[s] || 0) !== (R.summary[s] || 0)) throw new Error('code count ' + s);
  const used = new Set(results.flatMap(x => [...x.c.map(c => c[0]), ...x.m])), flist = facts.facts || facts, fl = {};
  for (const k of used) { const f = Array.isArray(flist) ? flist.find(f => f.id === k) : flist[k]; fl[k] = f ? (f.label || f.title || f.name || k) : k; }
  const levels = {}; cols.lvEl.forEach((e, i) => levels[i] = cols.elName[e]);
  const storyFlags = []; cols.pEl.forEach((e, i) => { if (cols.lvEl.includes(e) && cols.dName[cols.pDesc[i]] === 'Building Story') storyFlags.push([cols.elName[e], cols.pVal[i]]); });

  const names = {}, cats = {}; cols.fiEl.forEach(e => { const id = eid(e); if (id > 0 && !els.has(id)) { names[id] = cols.elName[e] || cols.elName[cols.ftEl[cols.fiType[cols.fiEl.indexOf(e)]]] || ''; cats[id] = cols.catName[cols.elCat[e]] || ''; } });
  const firmOf = e => FW.firmOf(FIRMS, e);
  const elements = [...els.values()].map(e => [e.id, S(e.category), S(e.family), S(e.type), S(e.level), ...(FIRMS ? [firmOf(e)] : [])]);
  fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ building, file: path.basename(vim), ...(FIRMS ? { firms: FIRMS.firms } : {}), organized: O ? { missing: org.missing } : null, floors: org.floors, notChecked: Object.values(nc).filter(o => Object.keys(o.n).length), modelBytes: b.length, plan: planName, planVersion: F.formatVersion, exported: snap.exported, revit: snap.document.revitVersion, reqs, strings, elements, names, cats, milestones, sets: sets.map(s => s.rows),
    code: { name: R.place.name, engine: R.engine.version, rules, results, parts, facts: fl, todo: o.advice.items, warnings: o.parsed.warnings } }));
  console.log(milestones.map(m => m.date + ' ' + JSON.stringify(m.lod)).join('\n'));
  console.log(milestones.map(m => `${m.id} ${m.met}/${m.required} set${m.set}`).join('  '), '\ncode', n, 'elements', elements.length, 'bytes', fs.statSync(path.join(OUT, 'data.json')).size);
  console.log('Building Story:', JSON.stringify(storyFlags)); console.log('facts', JSON.stringify(fl)); 
})().catch(e => { console.error(e); process.exit(1); });
