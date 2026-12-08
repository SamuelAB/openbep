#!/usr/bin/env node
// SIMULATED Revit exports for the Montreal aquatic centre example, checked the way a real project would be:
//   invented Revit models -> one openbep-model-snapshot per firm per export (what OpenBepSync writes)
//   -> compliance/tools/snapshots_to_series.js with the plan's requirement file -> series + element files.
// Nothing here was measured on a real model. The numbers come from firm behaviours written below, and every
// percentage on the dashboard is counted from the invented values, element by element, by the same rules as the
// BEP Builder's own check.
//
// Usage: node montreal/tools/simulate.js           writes montreal/data/*.json
//        node montreal/tools/simulate.js --check   fails when a committed file is out of date (CI)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const F = require('../plan/OpenBEP-requirements-montreal.json');
const PLAN = require('../plan/montreal-aquatic-centre.openbep.json');
const H = require('./header.js');
const { stateOf, norm } = require('../../compliance/tools/reqeval.js');
const { buildSeries, buildElements } = require('../../compliance/tools/snapshots_to_series.js');

const OUT = path.join(__dirname, '..', 'data');
const T = Object.fromEntries(F.elementTypes.map(t => [t.id, t]));

// ---- deterministic randomness: the same cell always draws the same numbers ----
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
const day = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
const iso = d => new Date(d * 864e5).toISOString().slice(0, 10);

// ---- the models: element types, how many elements at the end, in how many Revit types ----
// [element type, category (as Revit names it), final count, Revit types, family, extra fixed values]
const INV = {
  ARCH: [
    ['door', 'Doors', 240, 12], ['wall_interior', 'Walls', 620, 16, 'Basic Wall', { Function: 'Interior', 'Structural Usage': 'Non-bearing' }],
    ['wall_exterior', 'Walls', 110, 5, 'Basic Wall', { Function: 'Exterior', 'Structural Usage': 'Non-bearing' }], ['curtain_wall', 'Walls', 22, 3, 'Curtain Wall', { Function: 'Exterior' }],
    ['window', 'Windows', 96, 6], ['ceiling', 'Ceilings', 260, 8], ['stair', 'Stairs', 8, 2], ['ramp', 'Ramps', 3, 1], ['railing', 'Railings', 54, 4],
    ['furniture_casework', 'Casework', 380, 26], ['specialty_equipment', 'Specialty Equipment', 84, 12], ['elevator', 'Vertical Circulation', 2, 1],
    ['space', 'Rooms', 240, 1], ['signage', 'Signage', 140, 9], ['roof', 'Roofs', 10, 3],
  ],
  STRUCT: [
    ['structural_column', 'Structural Columns', 210, 7], ['footing', 'Structural Foundations', 170, 6], ['beam', 'Structural Framing', 820, 12],
    ['structural_member', 'Structural Trusses', 36, 3], ['slab', 'Floors', 58, 8],
    ['wall_interior', 'Walls', 76, 4, 'Basic Wall', { Function: 'Interior', 'Structural Usage': 'Bearing', 'Structural Material Class': 'Concrete' }],
    ['wall_exterior', 'Walls', 44, 3, 'Basic Wall', { Function: 'Exterior', 'Structural Usage': 'Bearing', 'Structural Material Class': 'Concrete' }],
  ],
  MEP: [
    ['light_fixture', 'Lighting Fixtures', 640, 14], ['air_terminal', 'Air Terminals', 460, 9], ['ahu', 'Mechanical Equipment', 6, 3],
    ['plumbing_fixture', 'Plumbing Fixtures', 170, 11], ['duct', 'Ducts', 1300, 3], ['damper', 'Duct Accessories', 210, 5], ['pipe', 'Pipes', 1500, 6],
    ['valve', 'Pipe Accessories', 620, 9], ['sprinkler', 'Sprinklers', 580, 3], ['fire_alarm_device', 'Fire Alarm Devices', 260, 6],
    ['distribution_board', 'Electrical Equipment', 36, 5], ['cable_carrier', 'Cable Trays', 480, 3], ['wiring_device', 'Electrical Fixtures', 640, 7],
    ['comm_security_device', 'Security Devices', 140, 5], ['zone', 'HVAC Zones', 28, 1],
  ],
  CIVIL: [
    ['site_terrain', 'Toposolid', 2, 1], ['paving_parking', 'Hardscape', 36, 5], ['utility_structure', 'Generic Models', 32, 4], ['pipe', 'Pipes', 110, 3, null, { 'System Classification': 'Sanitary' }],
  ],
};
// In construction the general contractor takes the architecture, structure and site models (the City owns them or
// holds a licence, draft clause B-3), the mechanical trade takes HVAC, plumbing and fire protection, the electrical trade the rest.
const ELEC_TYPES = new Set(['light_fixture', 'distribution_board', 'cable_carrier', 'wiring_device', 'comm_security_device', 'fire_alarm_device']);
const MATERIAL_CATS = new Set(['Doors', 'Walls', 'Windows', 'Ceilings', 'Stairs', 'Ramps', 'Railings', 'Casework', 'Roofs', 'Structural Columns', 'Structural Foundations', 'Structural Framing', 'Structural Trusses', 'Floors', 'Ducts', 'Pipes', 'Hardscape', 'Plumbing Fixtures']);

// ---- how each firm works (the story the dashboard has to show) ----
// growth: share of its final elements in the model over time. lead: days before the milestone a value is usually filled.
// late: share of values first required at a milestone that are filled only after it. ph: share of values that show a
// placeholder (TBD, 0, Default) before the real value. clean: share of new elements that arrive with their values.
const FIRM = {
  ARCH: { growth: [['2027-02-01', .2], ['2027-04-30', .5], ['2027-09-03', .82], ['2027-11-05', .93], ['2028-01-28', 1]], lead: 18, spread: 200,
    late: { prelim100: 0, final50: .06, final90: .012, final100: .0015, handover: 0 }, ph: .22, clean: .7, skip: .05 },
  STRUCT: { growth: [['2027-02-01', .25], ['2027-04-30', .55], ['2027-09-03', .9], ['2028-01-28', 1]], lead: 24, spread: 220,
    late: { prelim100: 0, final50: 0, final90: 0, final100: 0, handover: 0 }, ph: .08, clean: 1, skip: .12 },
  MEP: { growth: [['2027-02-01', .05], ['2027-04-30', .22], ['2027-09-03', .62], ['2027-11-05', .8], ['2028-01-28', 1]], lead: 8, spread: 120,
    late: { prelim100: .16, final50: .34, final90: .07, final100: .025, handover: 0 }, ph: .55, clean: .38, skip: .15 },
  CIVIL: { growth: [['2027-03-05', .3], ['2027-06-18', .7], ['2027-11-05', .95], ['2028-01-28', 1]], lead: 12, spread: 150,
    late: { prelim100: .02, final50: .04, final90: .01, final100: 0, handover: 0 }, ph: .2, clean: .75, skip: .1,
    lowerUniformatUntil: '2027-10-22' },   // writes c1020 instead of C1020 until the City's correction
};
// Construction: asset data is known only once the equipment is installed and its nameplate read.
const SITE = {
  CON: { install: [['2028-07-03', 0], ['2029-03-01', .3], ['2029-09-01', .7], ['2030-02-15', .97], ['2030-03-29', 1]], lag: 21, late: .02, ph: .3, skip: .06 },
  MECH: { install: [['2028-07-03', 0], ['2028-11-01', .05], ['2029-06-01', .45], ['2029-12-01', .85], ['2030-03-15', 1]], lag: 35, late: .12, ph: .6, skip: .1 },
  ELEC: { install: [['2028-09-01', 0], ['2029-03-01', .2], ['2029-10-01', .7], ['2030-03-01', 1]], lag: 14, late: .015, ph: .25, skip: .05 },
};

const PTS = new WeakMap(), pts_ = pts => { let p = PTS.get(pts); if (!p) PTS.set(pts, p = pts.map(([a, b]) => [day(a), b])); return p; };
const lerp = (pts, d) => { const p = pts_(pts); if (d <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (d <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (d - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; };
// The day the share reaches x (inverse of a rising lerp).
const when = (pts, x) => { const p = pts_(pts); if (x <= p[0][1]) return p[0][0];
  for (let i = 1; i < p.length; i++) if (x <= p[i][1]) return Math.round(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * (x - p[i - 1][1]) / (p[i][1] - p[i - 1][1])); return p[p.length - 1][0]; };

const REQ_MS = F.milestones.map(m => m.id);
const MS_DAY = Object.fromEntries(REQ_MS.map(id => [id, day(PLAN.ms[id])]));

// ---- a real value for a requirement, and a wrong one ----
const LEVELS = ['BSMNT-1', '1ST-FLR', '2ND-FLR', '3-ROOF'];
function realValue(q, t, ctx) {
  const tries = [];
  if (q.revitParameter === 'Type Name') tries.push(ctx.typeName);
  if (q.id === 'mark') tries.push(ctx.mark);
  if (q.id === 'type_mark') tries.push(ctx.typeMark);
  if (q.id === 'status') tries.push('New Construction');
  if (q.id === 'load_bearing') tries.push(ctx.fixed['Structural Usage'] || (['structural_column', 'footing', 'beam', 'structural_member', 'slab'].includes(t.id) ? 'Bearing' : 'Non-bearing'));
  if (q.id === 'ifc_export_class') tries.push(((t.ifc || [])[0] || {}).class || 'IFCBUILDINGELEMENTPROXY');
  if (q.valueRule.check === 'format') tries.push((t.classification.uniformat || [])[0] || 'C30');
  if (q.id === 'serial_number') tries.push('SN-' + String(100000 + Math.floor(hash(ctx.key + 'sn') * 899999)));
  if (q.id === 'barcode' || q.id === 'asset_identifier') tries.push('MTL-AQC-' + ctx.mark);
  if (/date|warranty_start/.test(q.id)) tries.push(iso(ctx.day - 20 - Math.floor(hash(ctx.key + 'd') * 60)));
  const w = q.valueRule;
  if (w.check === 'enum') tries.push(w.allowed[0]);
  if (w.allowed) tries.push(String(w.allowed.find(a => +a > 0) ?? w.allowed[0]));
  if (w.min != null || w.max != null) tries.push(String(Math.round(((w.min ?? 0) + (w.max ?? 100)) / 2)));
  if (w.check === 'boolean') tries.push('Yes');
  if (w.check === 'number') { const m = String(q.example || '').match(/\d+(\.\d+)?/); tries.push(m ? m[0] : '450'); }
  if (q.example) tries.push(String(q.example).split(';')[0].trim());
  tries.push('As specified (' + q.label + ')', '450');
  for (const v of tries) if (v != null && stateOf(F, q, v) === 'real') return v;
  throw new Error(`no real value for ${t.id}.${q.id}`);
}
const wrongValue = (q, ctx) => { if (q.id === 'mark') return '';   // Revit numbers marks itself; nobody types TBD in a Mark
  const p = (q.placeholders || []).filter(x => String(x).trim()); return p.length ? p[Math.floor(hash(ctx.key + 'w') * p.length)] : 'TBD'; };

// ---- one element type of one firm: its cells (what each required value does over time) ----
function reqsOf(t) { const ids = new Set(REQ_MS.flatMap(m => t.requiredAt[m] || [])); const g = (F.requirementGroups || []).filter(x => x.appliesTo.includes(t.id));
  for (const x of g) for (const m of REQ_MS) (x.requiredAt[t.id][m] || []).forEach(i => ids.add(i));
  const all = new Map([...t.requirements, ...g.flatMap(x => x.requirements)].map(q => [q.id, q])); return [...ids].map(i => all.get(i)); }
// The Revit parameter names a value is written under, as OpenBepSync does (compliance/SNAPSHOT.md): each name of
// revitParameters; else revitParameter, or its first part when the file lists several look-alikes; else the requirement id.
const namesOf = q => q.revitParameters || [q.revitParameter ? (q.columnNames.includes(norm(q.revitParameter)) ? q.revitParameter : q.revitParameter.split(/\s*\/\s*/)[0]) : q.id];
const FN = new Map();
function firstNeeded(t, q) { const k = t.id + '|' + q.id; if (!FN.has(k)) FN.set(k, firstNeeded0(t, q)); return FN.get(k); }
function firstNeeded0(t, q) { for (const m of REQ_MS) { if ((t.requiredAt[m] || []).includes(q.id)) return m;
  for (const g of F.requirementGroups || []) if (g.appliesTo.includes(t.id) && (g.requiredAt[t.id][m] || []).includes(q.id)) return m; } return 'handover'; }

const BREAK = { ARCH: .003, STRUCT: 0, MEP: .025, CIVIL: .01 };
const RV = new Map(), LOWER_UNTIL = day(FIRM.CIVIL.lowerUniformatUntil), NOLEVEL_UNTIL = day('2028-01-14');   // a cell's real value never changes once known
// The value a cell holds on a given day: '' (empty), a placeholder, or a real value.
function cell(firm, t, q, key, born, d, ctx) {
  const P = FIRM[firm] || null, m0 = firstNeeded(t, q), d0 = MS_DAY[m0];
  let fill;
  if (m0 === 'handover') {   // asset data: from the contractor, after installation
    const S = SITE[ctx.siteRole]; if (!S) return '';
    const inst = when(S.install, hash(key + 'i') * .999);
    fill = inst + Math.round(S.lag * (0.3 + hash(key + 'l') * 1.4)) + (hash(key + 'z') < S.late ? 40 + Math.round(hash(key + 'q') * 60) : 0);
    if (d < fill) return hash(key + 'p') < S.ph && d >= inst ? wrongValue(q, { key }) : '';
  } else {
    // filled some time between the day the element (or its type) appears and the milestone, later rather than sooner
    const target = d0 - P.lead, start = Math.max(born, target - P.spread);
    fill = born >= target ? born : Math.round(start + (target - start) * Math.pow(hash(key + 'f'), .6));
    if (hash(key + 'z') < P.late[m0]) fill = d0 + 5 + Math.round(hash(key + 'q') * 70);
    else if (born >= target) fill = hash(key + 'c') < P.clean ? born : born + 7 + Math.round(hash(key + 'r') * 35);
    const first = born;
    if (d < fill) return hash(key + 'p') < P.ph && d >= first ? wrongValue(q, { key }) : '';
  }
  // a value broken for a while after it was filled (a type swapped, a family reloaded)
  if (hash(key + 'b') < (BREAK[firm] ?? .01)) { const b0 = fill + 30 + Math.round(hash(key + 'b0') * 220), b1 = b0 + 7 + Math.round(hash(key + 'b1') * 28); if (d >= b0 && d < b1) return q.id === 'mark' ? '' : 'TBD'; }
  let v = RV.get(key); if (v === undefined) RV.set(key, v = realValue(q, t, { ...ctx, key, day: Math.max(fill, born) }));
  if (q.valueRule.check === 'format' && P && P.lowerUniformatUntil && d < LOWER_UNTIL) v = v.toLowerCase();
  return v;
}

// The elements of one firm's model on one day.
function elementsOf(firm, d, opt = {}) {
  const els = [], P = FIRM[firm];
  for (const [tid, cat, N, K, fam, fixed = {}] of INV[firm]) {
    const t = T[tid], reqs = reqsOf(t), n = Math.round(N * lerp(P.growth, d));
    for (let j = 0; j < n; j++) {
      const born = when(P.growth, (j + .5) / N), k = j % K, typeName = `${t.name} ${String.fromCharCode(65 + (k % 26))}${k >= 26 ? Math.floor(k / 26) : ''}`;
      const id = 100000 + hashInt(firm + tid) % 800000 + j, typeKey = `${firm}|${tid}|T${k}`, elKey = `${firm}|${tid}|E${j}`;
      const prefix = markCode(firm, tid), ctx = { typeName, typeMark: `${prefix}${k + 1}`, mark: `${prefix}-${String(j + 1).padStart(4, '0')}`, fixed, siteRole: opt.siteRole ? opt.siteRole(tid) : null };
      const typeBorn = when(P.growth, (k + .5) / N);
      const values = { ...fixed };
      for (const q of reqs) {
        const names = namesOf(q);
        const key = (q.scope === 'type' ? typeKey : elKey) + '|' + q.id;
        if (q.noneAllowed && hash(key + 'none') < .35) continue;   // no insulation, no liner: every paired value blank
        if (q.id === 'load_bearing' && fixed['Structural Usage']) continue;
        const v = cell(firm, t, q, key, q.scope === 'type' ? typeBorn : born, d, ctx);
        names.forEach((nm, i) => { if (v !== '') values[nm] = i && v !== 'TBD' && !(q.placeholders || []).includes(v) ? pairValue(nm, v) : v; });
      }
      if (opt.mutate) opt.mutate(values, { tid, j, d });
      const lv = hash(elKey + 'lv') < (firm === 'MEP' ? .025 : .008) && d < NOLEVEL_UNTIL ? '' : LEVELS[1 + Math.floor(hash(elKey + 'L') * 2)];
      const e = { id, uniqueId: uid(elKey), category: cat, family: fam || `MTL ${t.name}`, type: typeName, level: tid === 'footing' || tid === 'site_terrain' ? 'BSMNT-1' : lv,
        workset: `${firm}-${t.name}`.slice(0, 40), values };
      if (MATERIAL_CATS.has(cat)) e.material = matOf(firm, tid, k, d);
      els.push(e);
    }
  }
  return els;
}
// Marks like A-DO-0012 (architecture, door 12): unique in each category, as the plan's model rule asks.
function markCode(firm, tid) { return firm[0] + '-' + tid.split('_').map(w => w[0].toUpperCase()).join('') + (tid.includes('_') ? '' : tid[1].toUpperCase()); }
function pairValue(nm, v) { return /thickness/i.test(nm) ? '25 mm' : /connection/i.test(nm) ? 'Shear tab' : /circuit/i.test(nm) ? String(1 + Math.floor(hash(v) * 40)) : v; }
function hashInt(s) { return Math.floor(hash(s) * 4294967296); }
const UID = new Map();
function uid(k) { if (!UID.has(k)) UID.set(k, uid0(k)); return UID.get(k); }
function uid0(k) { const h = n => Math.floor(hash(k + n) * 0xffffffff).toString(16).padStart(8, '0'); return `${h('a')}-${h('b').slice(0, 4)}-${h('c').slice(0, 4)}-${h('d').slice(0, 4)}-${h('e')}${h('f').slice(0, 4)}`; }
function matOf(firm, tid, k, d) { const share = firm === 'ARCH' ? lerp([['2027-02-01', .3], ['2027-09-03', .1], ['2027-11-05', .03], ['2028-01-28', .01]], d) : firm === 'MEP' ? lerp([['2027-02-01', .5], ['2027-11-05', .08], ['2028-01-28', .02]], d) : .01;
  return hash(firm + tid + k + 'm') < share ? 'Default' : `OB_${tid.split('_')[0]}_${['Concrete', 'Steel', 'Gypsum', 'Aluminium', 'Glass', 'Wood'][k % 6]}`; }

// ---- model-wide facts each export carries (warnings, levels, grids, worksets, views) ----
function modelOf(firm, d, story) {
  const s = story[firm] || {}, at = pts => Math.round(lerp(pts, d));
  const levels = LEVELS.map((n, i) => ({ name: n, elevation: [-4500, 0, 5200, 10400][i] }));
  if (s.dupLevel && d >= day(s.dupLevel[0]) && d <= day(s.dupLevel[1])) levels.push({ name: '2ND-FLR (copy)', elevation: 5200 });
  const grids = ['A', 'B', 'C', 'D', 'E', 'F', '1', '2', '3', '4', '5', '6', '7'].map((g, i) => ({ name: g, line: i < 6 ? [i * 8000, 0, i * 8000, 48000] : [0, (i - 6) * 8000, 40000, (i - 6) * 8000] }));
  if (s.dupGrid && d >= day(s.dupGrid[0]) && d <= day(s.dupGrid[1])) grids.push({ name: 'C.1', line: [16000, 0, 16000, 48000] });
  // The plan names the shared worksets (model rule worksets-named): [levels and grids, links].
  const [WS_GRID, WS_LINKS] = ((F.modelRules || []).find(r => r.id === 'worksets-named') || {}).params?.names || ['Shared Levels and Grids', 'Links'];
  const ws = [WS_GRID, WS_LINKS, `${firm}-Model`];
  const worksets = s.noLinks && d < day(s.noLinks) ? ws.filter(w => w !== WS_LINKS) : ws;
  const views3d = ['{3D}', ...(s.noExportView && d < day(s.noExportView) ? [] : ['OB-EXPORT-3D'])];
  const ident = s.identical ? at(s.identical) : 0;
  return { warnings: at(s.warnings || [['2027-01-01', 20]]), levels, grids, worksets, views3d, inPlaceFamilies: at(s.inPlace || [['2027-01-01', 0]]),
    importedCad: s.cad && d < day(s.cad) ? 1 : 0, identicalInstances: Array.from({ length: ident }, (_, i) => 900000 + i) };
}
const DESIGN_STORY = {
  ARCH: { warnings: [['2027-02-01', 60], ['2027-06-18', 170], ['2027-10-15', 290], ['2027-11-26', 240], ['2028-03-10', 150]], inPlace: [['2027-02-01', 2], ['2027-08-01', 4], ['2027-10-01', 7], ['2027-12-10', 7], ['2028-01-07', 3]],
    dupGrid: ['2027-05-21', '2027-06-04'], mutateMark: ['2027-12-03', '2028-01-21'] },
  STRUCT: { warnings: [['2027-02-01', 15], ['2027-09-03', 45], ['2028-03-10', 30]], dupLevel: ['2027-04-09', '2027-04-23'] },
  MEP: { warnings: [['2027-02-01', 30], ['2027-07-01', 160], ['2027-10-29', 420], ['2027-12-17', 380], ['2028-02-04', 210], ['2028-03-10', 160]], noExportView: '2027-05-07',
    identical: [['2027-02-01', 0], ['2027-09-24', 0], ['2027-10-15', 34], ['2027-11-19', 40], ['2027-12-10', 6], ['2028-01-07', 0]] },
  CIVIL: { warnings: [['2027-03-05', 6], ['2028-03-10', 18]], noLinks: '2027-04-16', cad: '2027-06-11' },
};
const SITE_STORY = {
  CON: { warnings: [['2028-07-01', 150], ['2029-03-01', 230], ['2029-10-01', 310], ['2030-01-15', 200], ['2030-04-26', 140]], inPlace: [['2028-07-01', 3], ['2030-04-26', 4]] },
  MECH: { warnings: [['2028-07-01', 160], ['2029-01-01', 260], ['2029-06-01', 340], ['2029-12-01', 260], ['2030-04-26', 190]],
    identical: [['2028-07-01', 0], ['2029-04-12', 0], ['2029-05-10', 22], ['2029-06-21', 3], ['2029-07-05', 0]] },
  ELEC: { warnings: [['2028-09-01', 40], ['2030-04-26', 70]], noExportView: '2028-10-27' },
};

function snapshot(doc, role, d, elements, model, trigger) {
  return { format: 'openbep-model-snapshot', formatVersion: '0.1', example: true,
    document: { title: doc, role, workshared: true, revitVersion: '2025' },
    plan: { name: F.plan.name, fingerprint: F.plan.fingerprint },
    exported: iso(d) + 'T15:30:00-05:00', trigger, addin: 'OpenBepSync (simulated)', model, elements };
}

// ---- the design phase: every Friday from February 2027 to Final design 100 % ----
function fridays(from, to, step) { const out = []; let d = day(from); while (new Date(d * 864e5).getUTCDay() !== 5) d++; for (; d <= day(to); d += step) out.push(d); return out; }
function designVersions() {
  const roles = H.design.plan.roles, out = [];
  for (const d of fridays('2027-02-05', PLAN.ms.final100, 7)) {
    const snaps = [];
    for (const r of roles) {
      if (r.from && d < day(r.from)) continue;
      const firstWeek = !out.some(v => v.snapshots.some(s => s.document.role === r.code));
      if (!firstWeek && hash(r.code + d + 'skip') < FIRM[r.code].skip && d < MS_DAY.final100 - 3) continue;   // no new export that week
      const mut = r.code === 'ARCH' ? (values, { tid, j }) => { const [a, b] = DESIGN_STORY.ARCH.mutateMark; if (tid === 'door' && j % 9 === 4 && d >= day(a) && d <= day(b) && values.Mark) values.Mark = values.Mark.replace(/\d$/, '0'); } : null;
      snaps.push(snapshot(r.document, r.code, d, elementsOf(r.code, d, { mutate: mut }), modelOf(r.code, d, DESIGN_STORY), 'scheduled'));
    }
    out.push({ created: iso(d) + 'T16:00:00-05:00', snapshots: snaps, ...(iso(d) === '2027-08-20' ? { notChecked: 'The checker stopped on this version (server update). Run it again.' } : {}) });
  }
  return out;
}

// ---- construction: the design models handed over, then updated every second Friday to handover ----
function siteVersions() {
  const roles = H.construction.plan.roles, out = [], base = day(PLAN.ms.final100);
  const siteRole = tid => ELEC_TYPES.has(tid) ? 'ELEC' : ['ahu', 'air_terminal', 'plumbing_fixture', 'duct', 'damper', 'pipe', 'valve', 'sprinkler', 'zone'].includes(tid) ? 'MECH' : 'CON';
  const from = (firm, pick) => elementsOf(firm, base, { siteRole }).filter(e => pick(e));
  // The design values stay as they were at Final design 100 %; asset data arrives after installation (cell()).
  for (const d of fridays(PLAN.ms.cstart, PLAN.ms.handover, 14)) {
    const snaps = [];
    for (const r of roles) {
      if (r.from && d < day(r.from)) continue;
      const firstWeek = !out.some(v => v.snapshots.some(s => s.document.role === r.code));
      if (!firstWeek && hash(r.code + d + 'skip') < SITE[r.code].skip && d < day(PLAN.ms.subst)) continue;
      const pick = r.code === 'CON' ? (firm, e) => firm !== 'MEP' : r.code === 'MECH' ? (firm, e) => firm === 'MEP' && siteRole(e.tid) === 'MECH' : (firm, e) => firm === 'MEP' && siteRole(e.tid) === 'ELEC';
      const els = [];
      for (const firm of ['ARCH', 'STRUCT', 'MEP', 'CIVIL']) {
        if (!INV[firm].some(([tid]) => pick(firm, { tid }))) continue;
        const key = firm + d; if (!SITE_CACHE.has(key)) { SITE_CACHE.clear(); }
        const all = SITE_CACHE.get(key) || siteElements(firm, d, base, siteRole); SITE_CACHE.set(key, all);
        els.push(...all.filter(e => pick(firm, e)).map(({ tid, ...e }) => e));
      }
      snaps.push(snapshot(r.document, r.code, d, els, modelOf(r.code, d, SITE_STORY), 'scheduled'));
    }
    out.push({ created: iso(d) + 'T16:00:00-05:00', snapshots: snaps });
  }
  return out;
}
const SITE_CACHE = new Map();
// A design model as the contractor keeps it: design values frozen at Final design 100 %, asset values as installed.
function siteElements(firm, d, base, siteRole) {
  const P = FIRM[firm], out = [];
  for (const [tid, cat, N, K, fam, fixed = {}] of INV[firm]) {
    const t = T[tid], reqs = reqsOf(t);
    for (let j = 0; j < N; j++) {
      const k = j % K, typeName = `${t.name} ${String.fromCharCode(65 + (k % 26))}${k >= 26 ? Math.floor(k / 26) : ''}`, born = when(P.growth, (j + .5) / N), typeBorn = when(P.growth, (k + .5) / N);
      const typeKey = `${firm}|${tid}|T${k}`, elKey = `${firm}|${tid}|E${j}`, prefix = markCode(firm, tid), sr = siteRole(tid);
      const ctx = { typeName, typeMark: `${prefix}${k + 1}`, mark: `${prefix}-${String(j + 1).padStart(4, '0')}`, fixed, siteRole: sr };
      const values = { ...fixed };
      for (const q of reqs) {
        const names = namesOf(q), key = (q.scope === 'type' ? typeKey : elKey) + '|' + q.id;
        if (q.noneAllowed && hash(key + 'none') < .35) continue; if (q.id === 'load_bearing' && fixed['Structural Usage']) continue;
        const asset = firstNeeded(t, q) === 'handover', when0 = asset ? d : base;
        // the design team's last values carry over; a few are fixed on site in the first months (CON reviews the hand-over)
        let v = cell(firm, t, q, key, q.scope === 'type' ? typeBorn : born, asset ? when0 : (hash(key + 'site') < .5 ? d : base), ctx);
        if (!asset && v === '' && d > day('2028-10-01') && hash(key + 'fix') < .8) v = realValue(q, t, { ...ctx, key, day: d });
        names.forEach((nm, i) => { if (v !== '') values[nm] = i && v !== 'TBD' && !(q.placeholders || []).includes(v) ? pairValue(nm, v) : v; });
      }
      const e = { tid, id: 100000 + hashInt(firm + tid) % 800000 + j, uniqueId: uid(elKey), category: cat, family: fam || `MTL ${t.name}`, type: typeName,
        level: tid === 'footing' || tid === 'site_terrain' ? 'BSMNT-1' : LEVELS[1 + Math.floor(hash(elKey + 'L') * 2)], workset: `${firm}-${t.name}`.slice(0, 40), values };
      if (MATERIAL_CATS.has(cat)) e.material = matOf(firm, tid, k, base);
      out.push(e);
    }
  }
  return out;
}

// ---- run ----
function run() {
  const t0 = Date.now(), files = {};
  const dv = designVersions(), sv = siteVersions();
  const ds = buildSeries(F, H.design, dv), ss = buildSeries(F, H.construction, sv);
  files['montreal-design-series.json'] = JSON.stringify(ds, null, 1) + '\n';
  files['montreal-construction-series.json'] = JSON.stringify(ss, null, 1) + '\n';
  const lastD = dv[dv.length - 1], lastS = sv[sv.length - 1];
  files['montreal-design-elements.json'] = JSON.stringify(buildElements(F, H.design, lastD, 'final100',
    { model: { name: 'MTL-AQC-FEDERATED (simulated, no 3D file)', format: 'vim', workshared: true }, version: { label: `Final design 100 % export`, date: lastD.created.slice(0, 10) } })) + '\n';
  files['montreal-construction-elements.json'] = JSON.stringify(buildElements(F, H.construction, lastS, 'handover',
    { model: { name: 'MTL-AQC-RECORD (simulated, no 3D file)', format: 'vim', workshared: true }, version: { label: 'Handover export', date: lastS.created.slice(0, 10) } })) + '\n';
  // One small real-shaped snapshot, for the add-in spec and its tests: the structural model at Preliminary design 100 %.
  const sample = dv.find(v => v.created.startsWith(PLAN.ms.prelim100) || v.created.slice(0, 10) >= PLAN.ms.prelim100).snapshots.find(s => s.document.role === 'STRUCT');
  files['sample-snapshot-STRUCT.json'] = JSON.stringify({ ...sample, elements: sample.elements.filter((e, i) => i % 10 === 0) }, null, 1) + '\n';
  return { files, ms: Date.now() - t0, dv, sv, ds, ss };
}
module.exports = { run, designVersions, siteVersions, elementsOf };

if (require.main === module) {
  const { files, ms, ds, ss } = run();
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([n, t]) => !fs.existsSync(path.join(OUT, n)) || fs.readFileSync(path.join(OUT, n), 'utf8') !== t).map(([n]) => n);
    if (stale.length) { console.error('montreal/data is out of date (' + stale.join(', ') + '): run node montreal/tools/simulate.js'); process.exit(1); }
    console.log(`montreal/data is up to date (${ms} ms)`);
  } else {
    fs.mkdirSync(OUT, { recursive: true });
    for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(OUT, n), t);
    console.log(`wrote montreal/data: design ${ds.versions.length} versions, construction ${ss.versions.length} versions (${ms} ms)`);
  }
}
