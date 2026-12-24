// Turns Revit model snapshots (openbep-model-snapshot 0.1, written by the OpenBepSync add-in on every export)
// into a compliance series (openbep-compliance-series 0.6) and an element file (openbep-compliance-elements 0.1),
// checked against the plan's requirement file (openbep-requirements 1.6) and a series header that carries what the
// requirement file does not have yet (goals, dates, roles, holidays, escalation, how requirements group into checks).
// No judgment calls: every number is counted from the snapshots with the rules of compliance/tools/reqeval.js.
//
// Library:  const { buildSeries, buildElements, snapshotTables } = require('./snapshots_to_series.js')
// Command:  node compliance/tools/snapshots_to_series.js <requirements.json> <header.json> <versions.json> <out-series.json> [<out-elements.json>]
//           versions.json: [{ label, tag, created, snapshots: [<snapshot file path or object>...], notChecked? }]
// Formats: compliance/SNAPSHOT.md (snapshot, header) and compliance/FORMAT.md (series, element file).
'use strict';
{ // a block, so these names stay out of the page's global scope when loaded as a <script>
const NODE = typeof module !== 'undefined' && !!module.exports;   // also runs in the browser (compliance/check/), after reqeval.js
const { norm, elementStates } = NODE ? require('./reqeval.js') : self.OpenbepReqeval;

// ---- Tables from the snapshots of one version: one per Revit category, one row per element. ----
// A Revit schedule lists one category; so does each table here. Columns: Category, every value name found on those
// elements, then Family (it tells a basic wall from a curtain wall). The names asked by the element types of that category come first, in file order, so a
// requirement reads its own parameter before a look-alike (an air terminal's neck size before a Width column).
function namesFor(q) { return q.revitParameters || [q.revitParameter ? (q.columnNames.includes(norm(q.revitParameter)) ? q.revitParameter : q.revitParameter.split(/\s*\/\s*/)[0]) : q.id]; }
// The category is matched on the language-independent id when the snapshot gives one (categoryId: OST_Doors), so a
// model made in French Revit (Portes) is read the same way; otherwise on the English name.
function catName(F, e) {
  if (e.categoryId) for (const t of F.elementTypes) { const c = (t.revitCategories || []).find(r => r.id === e.categoryId && r.role !== 'part'); if (c) return c.name.replace(/\s+-\s+.*$/, ''); }
  return e.category || '';
}
function snapshotTables(F, snaps) {
  const byCat = new Map();
  for (const s of snaps) for (const e of s.elements) { const c = catName(F, e); if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push({ s, e, c }); }
  const out = [];
  for (const [cat, list] of byCat) {
    const nc = norm(cat), types = F.elementTypes.filter(t => t.categoryNames.includes(nc) || (t.revitCategories || []).some(r => norm(r.name.replace(/\s+-\s+.*$/, '')) === nc));
    const want = [], seen = new Set(), add = n => { const k = norm(n); if (n && !seen.has(k)) { seen.add(k); want.push(k); } };
    for (const t of types) for (const q of t.requirements) { namesFor(q).forEach(add); add(q.id); }
    for (const g of F.requirementGroups || []) if (types.some(t => g.appliesTo.includes(t.id))) for (const q of g.requirements) { namesFor(q).forEach(add); add(q.id); }
    const present = new Map();
    for (const { e } of list) for (const k in e.values || {}) { const n = norm(k); if (!present.has(n)) present.set(n, k); }
    const vk = [...want.filter(n => present.has(n)), ...[...present.keys()].filter(n => !seen.has(n)).sort()].map(n => present.get(n));
    const head = ['Category', ...vk, 'Family'], col = new Map(vk.map((k, i) => [norm(k), i + 1])), rows = [], who = [];
    for (const { s, e, c } of list) {
      const r = new Array(head.length).fill(''); r[0] = c; r[head.length - 1] = e.family || '';
      for (const k in e.values || {}) { const v = e.values[k], i = col.get(norm(k)); if (v != null && r[i] === '') r[i] = String(v); }
      rows.push(r); who.push({ doc: s.document.title, role: s.document.role, e });
    }
    out.push({ T: { head, rows }, who });
  }
  return out;
}
// Every required value of every element of one version: [{ w (document, role, element), id, grp, state }].
function versionStates(F, snaps, mid) {
  const out = [];
  for (const { T, who } of snapshotTables(F, snaps)) { const E = elementStates(F, T, mid);
    for (const t of E.types) for (const row of t.rows) for (const [i, st] of row.states) out.push({ w: who[i], id: row.id, grp: row.grp, state: st }); }
  return out;
}

// What is missing, parameter by parameter, at one version: for each value check, the element types (rows) and the real Revit
// parameter names (columns), each cell [values required, values filled]. Rows carry the firm whose elements they are.
// Series 0.7 keeps it for the last checked version only, as "missing" (the dashboard's "What is missing" matrix).
function missingBy(F, H, snaps, mid) {
  const cOf = checkOf(F, H), name = new Map(), tname = new Map(F.elementTypes.map(t => [t.id, t.name || t.label || t.id]));
  const pn = q => q.revitParameter || (Array.isArray(q.revitParameters) && q.revitParameters.join(' + ')) || q.label || q.id;
  for (const t of F.elementTypes) for (const q of t.requirements) name.set(q.id, pn(q));
  for (const g of F.requirementGroups || []) for (const q of g.requirements) if (!name.has(q.id)) name.set(q.id, pn(q));
  const out = {};
  for (const { T, who } of snapshotTables(F, snaps)) { const E = elementStates(F, T, mid);
    for (const t of E.types) for (const row of t.rows) { const cid = cOf.get(row.id); if (!cid) continue;
      for (const [i, st] of row.states) { if (st === 'none') continue;
        const c = out[cid] = out[cid] || { params: [], rows: new Map() }, n = name.get(row.id) || row.label;
        let j = c.params.indexOf(n); if (j < 0) { j = c.params.length; c.params.push(n); }
        const k = t.id + '|' + who[i].role; if (!c.rows.has(k)) c.rows.set(k, { type: t.id, name: tname.get(t.id) || t.id, role: who[i].role, cells: {} });
        const cell = c.rows.get(k).cells[j] = c.rows.get(k).cells[j] || [0, 0]; cell[0]++; if (st === 'real') cell[1]++; } } }
  for (const [cid, c] of Object.entries(out)) out[cid] = { params: c.params, rows: [...c.rows.values()].map(r => ({ ...r, cells: c.params.map((_, j) => r.cells[j] || null) })) };
  return out;
}

const D = s => new Date(s + 'T12:00:00Z');
const isoDay = s => String(s).slice(0, 10);

// The model rules of the requirement file that are switched on, measured on the snapshots of one version.
// Returns { id: { value, pass, byRole } }. A rule with appliesFrom passes until that milestone is in force.
function measureRules(F, H, snaps, reqMid) {
  const order = F.milestones.map(m => m.id), out = {};
  const bump = (o, c, n = 1) => { if (n) o[c] = (o[c] || 0) + n; };
  for (const r of F.modelRules.filter(r => r.on)) {
    const p = r.params || {}, byRole = {}; let value = 0, limit = 0, higher = false;
    const perModel = f => { let worst = 0; for (const s of snaps) { const n = f(s); if (n > limit) bump(byRole, s.document.role, n); worst = Math.max(worst, n); } return worst; };
    const sum = f => { let t = 0; for (const s of snaps) { const n = f(s); bump(byRole, s.document.role, n); t += n; } return t; };
    if (r.kind === 'unique-value') {
      const seen = new Map();
      for (const s of snaps) for (const e of s.elements) { if (p.categories && p.categories.length && !p.categories.includes(e.category)) continue;
        const v = Object.entries(e.values || {}).find(([k]) => norm(k) === norm(p.parameter)); const x = v && String(v[1]).trim(); if (!x) continue;
        const k = s.document.title + '\u0000' + e.category + '\u0000' + x; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(s.document.role); }   // per model: each firm numbers its own elements
      for (const list of seen.values()) if (list.length > 1) for (const c of list) { bump(byRole, c); value++; }
    } else if (r.kind === 'warnings-max') { limit = p.total; value = perModel(s => s.model.warnings || 0); }
    else if (r.kind === 'no-identical-instances') value = sum(s => (s.model.identicalInstances || []).length);
    else if (r.kind === 'one-grid-set' || r.kind === 'one-level-set') {
      const list = r.kind === 'one-grid-set' ? 'grids' : 'levels';
      value = sum(s => { const xs = s.model[list] || [], names = new Map(), places = new Map(); let d = 0;
        for (const g of xs) { const pk = list === 'grids' ? (g.line || []).map(v => Math.round(v / 10)).join(',') : String(Math.round(g.elevation));
          if (names.has(g.name) || places.has(pk)) d++; names.set(g.name, 1); places.set(pk, 1); } return d; });
    } else if (r.kind === 'elements-on-level') {
      higher = true; limit = p.minPercent; let n = 0, on = 0;
      for (const s of snaps) for (const e of s.elements) { if (e.level === undefined) continue; n++; if (e.level) on++; else bump(byRole, s.document.role); }
      value = n ? Math.round(1000 * on / n) / 10 : 100;
    } else if (r.kind === 'worksets-named') value = sum(s => s.document.workshared ? (p.names || []).filter(w => !(s.model.worksets || []).includes(w)).length : 0);
    else if (r.kind === 'export-view-present') value = sum(s => (s.model.views3d || []).some(v => p.viewName ? v === p.viewName : !/^\{.*\}$/.test(v)) ? 0 : 1);
    else if (r.kind === 'no-in-place-families') { limit = +p.maxCount || 0; value = perModel(s => s.model.inPlaceFamilies || 0); }
    else if (r.kind === 'no-imported-cad') value = sum(s => s.model.importedCad || 0);
    else if (r.kind === 'real-material') {
      higher = true; limit = p.minPercent; const bad = new Set((p.notMaterial || []).map(x => x.toLowerCase())); let n = 0, ok = 0;
      for (const s of snaps) for (const e of s.elements) { if (e.material === undefined || e.material === null) continue; n++;
        const m = String(e.material).trim(); if (m && !bad.has(m.toLowerCase())) ok++; else bump(byRole, s.document.role); }
      value = n ? Math.round(1000 * ok / n) / 10 : 100;
    } else continue; // a rule this script cannot measure from a snapshot is left out (listed by ruleList)
    const inForce = !r.appliesFrom || order.indexOf(reqMid) >= order.indexOf(r.appliesFrom);
    const pass = !inForce || (higher ? value >= limit : value <= limit);
    out[r.kind] = { value, pass, ...(Object.keys(byRole).length ? { byRole } : {}) };
  }
  return out;
}

// The series' rule list: the requirement file's rules that are on and measurable, with the header's goal and words.
const MEASURED = ['unique-value', 'warnings-max', 'no-identical-instances', 'one-grid-set', 'one-level-set', 'elements-on-level', 'worksets-named', 'export-view-present', 'no-in-place-families', 'no-imported-cad', 'real-material'];
function ruleList(F, H) {
  const words = new Map((H.rules || []).map(r => [r.id, r]));
  return F.modelRules.filter(r => r.on && MEASURED.includes(r.kind)).map(r => {
    const p = r.params || {}, w = words.get(r.kind) || {};
    if (!w.goal) throw new Error(`The header gives no goal for the model rule "${r.kind}".`);
    const pct = r.kind === 'elements-on-level' || r.kind === 'real-material';
    const limit = r.kind === 'warnings-max' ? p.total : r.kind === 'no-in-place-families' ? (+p.maxCount || 0) : pct ? p.minPercent : 0;
    const from = r.appliesFrom ? F.milestones.find(m => m.id === r.appliesFrom) : null;
    return { id: r.kind, goal: w.goal, label: w.label || r.statement, limit, unit: pct ? '%' : '',
      limitText: (pct ? `at least ${limit} %` : limit ? `at most ${limit.toLocaleString('en-CA')}` : 'limit 0') + (from ? `, from ${from.name}` : ''),
      direction: pct ? 'higherIsBetter' : 'lowerIsBetter', ...(w.icon ? { icon: w.icon } : {}), ...(w.usedBy ? { usedBy: w.usedBy } : {}), ...(w.help ? { help: w.help } : {}) };
  });
}

// Which value check each requirement belongs to. Every requirement that any element type asks must be in exactly one.
function checkOf(F, H) {
  const m = new Map();
  for (const c of H.valueChecks) for (const id of c.requirements) { if (m.has(id)) throw new Error(`Requirement "${id}" is in two value checks.`); m.set(id, c.id); }
  const asked = new Set();
  for (const t of F.elementTypes) if (t.on !== false) for (const ids of Object.values(t.requiredAt)) ids.forEach(i => asked.add(i));
  for (const g of F.requirementGroups || []) for (const per of Object.values(g.requiredAt)) for (const ids of Object.values(per)) ids.forEach(i => asked.add(i));
  const miss = [...asked].filter(i => !m.has(i));
  if (miss.length) throw new Error('These requirements are in no value check of the header: ' + miss.join(', '));
  return m;
}

function buildSeries(F, H, versionsIn, opt = {}) {
  const ms = H.plan.milestones, roles = H.plan.roles.map(r => r.code), cOf = checkOf(F, H);
  const hol = d => (H.plan.holidays || []).some(h => d >= h.from && d <= h.to);
  // role code -> { snaps: its latest model, pending: true when that model has not been checked yet,
  //               base: { snaps, keys: Map(doc|id|req|group -> state), elements } of the last checked version }
  const last = {};
  const out = [];
  let n = 0, lastSnaps = null;
  const intake = fresh => { for (const [c, list] of Object.entries(fresh)) last[c] = { ...(last[c] || { base: null }), snaps: list, pending: true }; };
  const bucket = vin => { const fresh = {};
    for (const s of vin.snapshots || []) { const c = s.document.role; if (!roles.includes(c)) throw new Error(`Snapshot ${s.document.title}: role "${c}" is not in the header's roles.`); (fresh[c] = fresh[c] || []).push(s); }
    return fresh; };
  for (const vin of versionsIn) {
    const day = isoDay(vin.created);
    if (hol(day)) { intake(bucket(vin)); continue; }   // a model exported in a holiday week is checked with the next version
    n++;
    const m = ms.find(x => day <= x.date) || ms[ms.length - 1], reqMid = m.requirements || m.id;
    const v = { order: n, label: vin.label || `Version ${n}`, tag: vin.tag || `v${n}`, created: vin.created, milestone: m.id, uploadedBy: [], state: 'checked' };
    const fresh = bucket(vin);
    v.uploadedBy = roles.filter(c => fresh[c]);
    intake(fresh);
    if (vin.notChecked) { v.state = 'notChecked'; v.reason = vin.notChecked; out.push(v); continue; }
    const snaps = roles.flatMap(c => last[c] ? last[c].snaps : []);
    const VS = versionStates(F, snaps, reqMid); lastSnaps = { snaps, reqMid };
    const byRole = {}, vc = {}, keyNow = {};
    for (const c of roles) if (last[c]) { byRole[c] = { elements: 0, required: 0, met: 0, wrong: 0, uploaded: !!fresh[c], elementsAdded: 0, valuesFixed: 0, valuesBroken: 0, newRequired: 0, newMet: 0 }; keyNow[c] = new Map(); }
    for (const s of snaps) byRole[s.document.role].elements += s.elements.length;
    for (const { w, id, grp, state: st } of VS) {
      if (st === 'none') continue;
      const c = w.role, b = byRole[c], cid = cOf.get(id), row = { id, grp };
      b.required++; if (st === 'real') b.met++; else if (st === 'wrong') b.wrong++;
      const x = (vc[cid] = vc[cid] || {}); x[c] = x[c] || [0, 0]; x[c][0]++; if (st === 'real') x[c][1]++;
      keyNow[c].set(w.doc + '|' + w.e.id + '|' + row.id + '|' + (row.grp || ''), st);
    }
    // Changes are counted against the last checked version of the same role, only when its model changed since.
    // A value is fixed when it now meets the plan and was required but not met before, or sits on an element added
    // since. A value that only became required at this milestone and is already filled is not "fixed".
    for (const c of Object.keys(byRole)) {
      const b = byRole[c], L = last[c], prev = L.base;
      if (!L.pending) continue;
      if (!prev) { b.elementsAdded = b.elements; continue; }
      const before = new Set(prev.snaps.flatMap(s => s.elements.map(e => s.document.title + '|' + e.id)));
      const now = new Set(L.snaps.flatMap(s => s.elements.map(e => s.document.title + '|' + e.id)));
      b.elementsAdded = b.elements - prev.elements;
      for (const [k, st] of keyNow[c]) { const old = prev.keys.get(k), el = k.split('|').slice(0, 2).join('|'), isNew = !before.has(el);
        if (st === 'real' && (isNew || (old !== undefined && old !== 'real'))) b.valuesFixed++;
        if (isNew) { b.newRequired++; if (st === 'real') b.newMet++; } }
      for (const [k, old] of prev.keys) { const el = k.split('|').slice(0, 2).join('|');
        if (old === 'real' && now.has(el) && keyNow[c].has(k) && keyNow[c].get(k) !== 'real') b.valuesBroken++; }
    }
    for (const c of Object.keys(byRole)) last[c] = { snaps: last[c].snaps, pending: false, base: { snaps: last[c].snaps, keys: keyNow[c], elements: byRole[c].elements } };
    v.elementCount = Object.values(byRole).reduce((a, b) => a + b.elements, 0);
    v.byRole = byRole;
    v.valueChecks = Object.fromEntries(H.valueChecks.map(c => [c.id, vc[c.id] || {}]));
    v.rules = measureRules(F, H, snaps, reqMid);
    out.push(v);
  }
  const lastV = [...out].reverse().find(v => v.state === 'checked');
  const missing = lastV && lastSnaps && opt.missing !== false ? { version: lastV.order, checks: missingBy(F, H, lastSnaps.snaps, lastSnaps.reqMid) } : null;
  return {
    format: 'openbep-compliance-series', formatVersion: '0.7', ...(H.example ? { example: true } : {}), ...(H.note ? { note: H.note } : {}),
    plan: { name: H.plan.name, owner: H.plan.owner, delivery: H.plan.delivery, goals: H.plan.goals,
      milestones: ms.map(({ id, name, date, targetPercent }) => ({ id, name, date, targetPercent })), holidays: H.plan.holidays || [], roles: H.plan.roles,
      ...(H.plan.escalation ? { escalation: H.plan.escalation } : {}) },
    model: H.model,
    valueChecks: H.valueChecks.map(({ id, goal, label, icon, usedBy, help }) => ({ id, goal, label, ...(icon ? { icon } : {}), ...(usedBy ? { usedBy } : {}), ...(help ? { help } : {}) })),
    rules: ruleList(F, H),
    versions: out,
    ...(missing ? { missing } : {}),
  };
}

// One version as an element file: one row per scored element, one bit per value check.
function buildElements(F, H, vin, reqMid, meta) {
  const cOf = checkOf(F, H), checks = H.valueChecks.slice(0, 30), bit = new Map(checks.map((c, i) => [c.id, i]));
  const req = new Map(), bad = new Map(), who = [];
  for (const { w, id, state: st } of versionStates(F, vin.snapshots, reqMid)) { if (st === 'none') continue; const b = bit.get(cOf.get(id)); if (b == null) continue;
    if (!req.has(w)) who.push(w); req.set(w, (req.get(w) || 0) | (1 << b)); if (st !== 'real') bad.set(w, (bad.get(w) || 0) | (1 << b)); }
  const strings = [''], sid = new Map([['', 0]]), S = x => { x = x || ''; if (!sid.has(x)) { sid.set(x, strings.length); strings.push(x); } return sid.get(x); };
  const elements = [];
  who.forEach(w => { const e = w.e, r = req.get(w);
    elements.push([e.id, S(w.doc), S(e.workset), S(e.category), S(e.family), S(e.type), S(e.level), r, r & ~(bad.get(w) || 0)]); });
  return { format: 'openbep-compliance-elements', formatVersion: '0.1', ...(H.example ? { example: true, note: H.note } : {}),
    project: { name: H.plan.name }, model: meta.model, version: meta.version,
    checks: checks.map(c => ({ id: c.id, label: c.label, icon: c.icon || 'value', help: c.help || '', parameter: c.parameter || c.requirements.map(id => labelOf(F, id)).filter(Boolean).slice(0, 6).join(', ') + (c.requirements.length > 6 ? ', …' : ''), on: 'element' })),
    columns: ['id', 'model', 'workset', 'category', 'family', 'type', 'level', 'required', 'filled'], strings, elements };
}
function labelOf(F, id) { for (const t of F.elementTypes) for (const q of t.requirements) if (q.id === id) return q.revitParameter || q.label; return null; }

const API = { snapshotTables, versionStates, missingBy, namesFor, buildSeries, buildElements, measureRules, ruleList, checkOf };
if (NODE) module.exports = API; else self.OpenbepSeries = API;

if (NODE && require.main === module) {
  const fs = require('node:fs'), path = require('node:path');
  const [rq, hd, vs, outS, outE] = process.argv.slice(2);
  if (!outS) { console.error('usage: node snapshots_to_series.js <requirements.json> <header.json> <versions.json> <out-series.json> [<out-elements.json>]'); process.exit(2); }
  const J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
  const F = J(rq), H = J(hd), base = path.dirname(path.resolve(vs));
  const versions = J(vs).map(v => ({ ...v, snapshots: (v.snapshots || []).map(s => typeof s === 'string' ? J(path.resolve(base, s)) : s) }));
  const series = buildSeries(F, H, versions);
  fs.writeFileSync(outS, JSON.stringify(series, null, 1) + '\n');
  console.log(`wrote ${outS}: ${series.versions.length} versions`);
  if (outE) { const v = versions[versions.length - 1], m = H.plan.milestones.find(x => isoDay(v.created) <= x.date) || H.plan.milestones.at(-1);
    fs.writeFileSync(outE, JSON.stringify(buildElements(F, H, v, m.requirements || m.id, { model: { name: H.model.source, format: 'vim', workshared: true }, version: { label: v.label, date: isoDay(v.created) } })) + '\n');
    console.log(`wrote ${outE}`); }
}
}
