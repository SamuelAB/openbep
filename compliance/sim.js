// Live simulation: any plan open in the BEP Builder -> invented Revit model snapshots -> compliance series.
// The Builder writes one "live input" (format openbep-live-input, below) from the plan as it stands: its requirement file,
// the milestones and dates, the firms that model each element type at each stage, the plan's goals, holidays and
// escalation steps, and, for each firm, a quality score worked out from the plan itself (named BIM people, hours
// committed against hours needed, proof of skill, issues that name the firm). This file invents the models from that,
// week by week, and counts every percentage element by element with the same rules as the Builder's own check
// (compliance/tools/reqeval.js through compliance/tools/snapshots_to_series.js). Change the plan, and the dashboard follows.
//
// Nothing here is measured on a real model. The numbers are invented from the plan, and labelled SIMULATED on screen.
//
// Node:     const { simulate } = require('./sim.js'); simulate(liveInput) -> { design, construction }
// Browser:  compliance/live.js loads this file with the two tool files (same require names) in a worker.
//
// Live input (openbep-live-input 0.1):
//   { format, formatVersion, lang, F: <openbep-requirements>, phases: { design: <phase>|null, construction: <phase>|null } }
//   phase = a series header (compliance/SNAPSHOT.md) plus
//     sim: { from, to, cadenceDays, start (first export), roles: { CODE: { q: 0..1, reasons: [..], types: [element type ids] } },
//            carry: true in construction (design values come from the design team's last models) }
// Output per phase: { series (openbep-compliance-series 0.6, plus "simulation"), elements (openbep-compliance-elements 0.1) }
'use strict';
const { stateOf, norm } = require('./tools/reqeval.js');
const { buildSeries, buildElements } = require('./tools/snapshots_to_series.js');

// ---- deterministic randomness: the same plan always draws the same numbers ----
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
const day = s => Math.floor(Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') / 864e5);
const iso = d => new Date(d * 864e5).toISOString().slice(0, 10);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hashInt = s => Math.floor(hash(s) * 4294967296);

// A rising curve through [day, share] points, and its inverse.
function lerp(p, d) { if (d <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (d <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (d - p[i - 1][0]) / Math.max(1, p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; }
function when(p, x) { if (x <= p[0][1]) return p[0][0];
  for (let i = 1; i < p.length; i++) if (x <= p[i][1]) return Math.round(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * (x - p[i - 1][1]) / Math.max(1e-9, p[i][1] - p[i - 1][1])); return p[p.length - 1][0]; }

// How a firm works, from its quality score q (0 = the plan leaves it unable to do the work, 1 = fully set up).
// lead: days before a milestone its values are usually in. late: share of values that miss the milestone they are first due at.
// ph: share of values that show a placeholder (TBD, 0, Default) before the real one. clean: share of new elements that arrive with
// their values. skip: share of weeks with no new export. miss: share of values never filled in design. brk: share of values broken for a while after they were filled.
function habits(q) {
  return { lead: Math.round(3 + 27 * q), spread: Math.round(110 + 110 * q), late: .02 + .4 * (1 - q) * (1 - q), ph: .05 + .6 * (1 - q), clean: .25 + .75 * q,
    // sure: share of values the firm checks and completes itself before each milestone. A firm that is set up as the plan asks
    // (q .85 and up) misses none; at .7 and below there is no such check and the values above decide.
    sure: clamp((q - .7) / .15, 0, 1),
    skip: .02 + .2 * (1 - q), miss: .35 * (1 - q) * (1 - q), brk: .002 + .03 * (1 - q), lag: Math.round(10 + 45 * (1 - q)), siteLate: .01 + .25 * (1 - q) };
}

// ---- which element types get simulated elements ----
// Elements of a Revit category shared by several element types go to the first one in file order (the reqeval rule), unless the
// types are told apart by revitWhere (walls). So only that first type is simulated for a shared category; the others are listed
// in the simulation note as "not simulated" rather than scored on the wrong elements.
function placeable(F) {
  const claimed = new Map(), out = new Set();
  const readAs = k => F.elementTypes.find(t => (t.categoryNames || []).includes(k));   // the type the check reads a category as
  for (const t of F.elementTypes) {
    if (t.on === false) continue;
    const rc = (t.revitCategories || []).find(r => r.role !== 'part');
    if (!rc) continue;
    if (t.revitWhere) { out.add(t.id); continue; }
    const k = norm(rc.name.replace(/\s+-\s+.*$/, ''));   // "Plumbing Equipment - newer Revit versions"
    if (claimed.has(k) || (readAs(k) && readAs(k) !== t)) continue;
    claimed.set(k, t.id); out.add(t.id);
  }
  return out;
}
// The check reads a Revit category as one type, so a firm whose types all share a category with another firm's (the switchgear of a
// substation and the panelboards of its control building) would have nothing to score. Its types then keep the category, and the
// types that shared it are named as not simulated.
function keepEveryFirm(types, roles) {
  const main = t => { const rc = (t.revitCategories || []).find(r => r.role !== 'part'); return rc && !t.revitWhere ? norm(rc.name.replace(/\s+-\s+.*$/, '')) : null; };
  const dropped = [];
  for (const c of Object.keys(roles)) {
    const mine = new Set(roles[c].types || []), ok = placeable({ elementTypes: types });
    if (!mine.size || [...ok].some(id => mine.has(id))) continue;
    const cats = new Set(types.filter(t => mine.has(t.id)).map(main).filter(Boolean));
    const out = types.filter(t => !mine.has(t.id) && !t.revitWhere && (cats.has(main(t)) || (t.categoryNames || []).some(k => cats.has(k))));
    dropped.push(...out); types = types.filter(t => !out.includes(t));
  }
  return { types, dropped };
}
// Fixed values that place an element in its type: the revitWhere conditions (wall kind, Function).
function fixedFor(F, t) {
  const fx = {}; let fam = null;
  const w = t.revitWhere; if (!w) return { fx, fam };
  const sp = ((F.tableRule || {}).split || []).find(s => s.revitCategory === w.revitCategory);
  for (const c of w.all || []) {
    if (c.wallKind) { const kind = [].concat(c.wallKind)[0]; const names = ((F.wallKinds || {}).kind || {}).familyNames || {};
      fam = Object.keys(names).find(n => names[n] === kind) || 'Basic Wall'; }
    else if (c.parameter && c.in && c.in.length) fx[c.parameter] = c.in[0];
  }
  if (!sp) return { fx, fam };
  return { fx, fam };
}
const sizeOf = (t, scale) => Math.max(3, Math.round((6 + Math.floor(hash('n' + t.id) * 34)) * scale));

// ---- a real value for a requirement, and a wrong one ----
function realValue(F, q, t, ctx) {
  const tries = [];
  if (q.revitParameter === 'Type Name' || q.kind === 'typeName') tries.push(ctx.typeName);
  if (q.id === 'mark') tries.push(ctx.mark);
  if (q.id === 'type_mark') tries.push(ctx.typeMark);
  if (q.id === 'status') tries.push('New Construction');
  if (q.id === 'load_bearing') tries.push(ctx.fx['Structural Usage'] || 'Non-bearing');
  if (q.id === 'ifc_export_class') tries.push(((t.ifc || [])[0] || {}).class || 'IFCBUILDINGELEMENTPROXY');
  const w = q.valueRule || {};
  if (w.check === 'format') tries.push((t.classification && (t.classification.uniformat || [])[0]) || 'C30', 'C1020');
  if (q.id === 'serial_number') tries.push('SN-' + String(100000 + Math.floor(hash(ctx.key + 'sn') * 899999)));
  if (q.id === 'barcode' || q.id === 'asset_identifier') tries.push(ctx.code + '-' + ctx.mark);
  if (/date|warranty_start/.test(q.id)) tries.push(iso(ctx.day - 20 - Math.floor(hash(ctx.key + 'd') * 60)));
  if (w.check === 'enum' && w.allowed) tries.push(w.allowed[0]);
  if (w.allowed) tries.push(String(w.allowed.find(a => +a > 0) ?? w.allowed[0]));
  if (w.min != null || w.max != null) tries.push(String(Math.round(((w.min ?? 0) + (w.max ?? 100)) / 2)));
  if (w.check === 'boolean') tries.push('Yes');
  if (w.check === 'number') { const m = String(q.example || '').match(/\d+(\.\d+)?/); tries.push(m ? m[0] : '450'); }
  if (q.example) tries.push(String(q.example).split(';')[0].trim());
  tries.push('As specified (' + q.label + ')', '450', 'Yes', '2026-06-01');
  for (const v of tries) if (v != null && v !== '' && stateOf(F, q, v) === 'real') return v;
  return null;   // no value of ours passes this rule: left empty, and listed in the note
}
const wrongValue = (q, key) => { if (q.id === 'mark') return '';
  const p = (q.placeholders || []).filter(x => String(x).trim()); return p.length ? p[Math.floor(hash(key + 'w') * p.length)] : 'TBD'; };
const namesOf = q => q.revitParameters || [q.revitParameter ? ((q.columnNames || []).includes(norm(q.revitParameter)) ? q.revitParameter : q.revitParameter.split(/\s*\/\s*/)[0]) : q.id];
function pairValue(nm, v) { return /thickness/i.test(nm) ? '25 mm' : /connection/i.test(nm) ? 'Shear tab' : /circuit/i.test(nm) ? String(1 + Math.floor(hash(v) * 40)) : v; }
function uid(k) { const h = n => Math.floor(hash(k + n) * 0xffffffff).toString(16).padStart(8, '0'); return `${h('a')}-${h('b').slice(0, 4)}-${h('c').slice(0, 4)}-${h('d').slice(0, 4)}-${h('e')}${h('f').slice(0, 4)}`; }
const markCode = (code, tid) => code[0] + '-' + tid.split('_').map(w => w[0].toUpperCase()).join('') + (tid.includes('_') ? '' : (tid[1] || 'X').toUpperCase());

// The requirements an element type asks in this phase, and the first milestone (of the phase, by requirement id) each is due at.
function reqIndex(F, t, mids) {
  const all = new Map(t.requirements.map(q => [q.id, q])), first = new Map();
  const grps = (F.requirementGroups || []).filter(g => g.appliesTo.includes(t.id));
  for (const g of grps) g.requirements.forEach(q => { if (!all.has(q.id)) all.set(q.id, q); });
  for (const m of mids) {
    const ids = [...(t.requiredAt[m] || []), ...grps.flatMap(g => (g.requiredAt[t.id] || {})[m] || [])];
    for (const i of ids) if (!first.has(i)) first.set(i, m);
  }
  return { reqs: [...all.values()], first };
}

const LEVELS = ['BSMNT-1', '1ST-FLR', '2ND-FLR', '3RD-FLR', '4-ROOF'], ELEV = [-4500, 0, 4500, 9000, 13500];
const MATS = ['Concrete', 'Steel', 'Gypsum', 'Aluminium', 'Glass', 'Wood'];

function simulatePhase(F0, P) {
  // Only the types the plan asks for: on a street, Pipes are the buried utilities, not a building's piping.
  const S = P.sim, given = keepEveryFirm(F0.elementTypes.filter(t => t.on !== false), S.roles || {}), F = { ...F0, elementTypes: given.types };
  const codes = P.plan.roles.map(r => r.code), roleOf = Object.fromEntries(P.plan.roles.map(r => [r.code, r]));
  const MS = P.plan.milestones.map(m => ({ ...m, d: day(m.date), req: m.requirements || m.id }));
  const mids = [...new Set(MS.map(m => m.req))], msDay = {}; MS.forEach(m => { if (!(m.req in msDay)) msDay[m.req] = m.d; });
  const T = new Map(F.elementTypes.map(t => [t.id, t])), ok = placeable(F);
  const d0 = day(S.from), d1 = day(S.to), span = Math.max(30, d1 - d0), scale = S.scale || 1;
  const rules = new Map((F.modelRules || []).filter(r => r.on).map(r => [r.kind, r.params || {}]));
  const skipped = new Set(given.dropped.map(t => t.id)), noValue = new Set(), RV = new Map();
  const H = {}; for (const c of codes) H[c] = habits(clamp((S.roles[c] || {}).q ?? .7, 0, 1));
  // growth: share of a firm's elements in its model over the phase; a weaker firm models later.
  const growth = c => { const q = (S.roles[c] || {}).q ?? .7, f = roleOf[c].from ? day(roleOf[c].from) : d0, e = Math.max(f + 20, d1 - 25);
    return [[f, .12 + .1 * q], [f + (e - f) * .35, .45 + .15 * q], [f + (e - f) * .7, .78 + .14 * q], [e, 1]]; };
  const G = Object.fromEntries(codes.map(c => [c, growth(c)]));
  // installation on site (construction): equipment and its nameplate data arrive between the start of work and substantial completion.
  const inst = [[d0, 0], [d0 + span * .3, .15], [d0 + span * .6, .55], [d0 + span * .9, .97], [d1, 1]];

  const nextMs = d => { const m = MS.find(x => x.d >= d); return m ? m.d : d1; };
  // One cell: the value one required parameter of one element (or type) holds on day d.
  function cell(c, t, q, key, born, d, ctx, m0) {
    const h = H[c], sure = hash(key + 'sure') < h.sure; let fill;
    if (S.carry && m0 === 'carried') {   // design data handed over: most is there on day one, the rest is fixed on site
      if (hash(key + 'carry') < .62 + .36 * ((S.roles[c] || {}).q ?? .7)) fill = d0; else fill = d0 + 20 + Math.round(hash(key + 'fixd') * span * .5);
      if (sure) fill = Math.min(fill, MS[0].d - 4);
      if (d < fill) return hash(key + 'p') < h.ph ? wrongValue(q, key) : '';
    } else if (S.carry) {                 // asset data: known once installed
      const i = when(inst, hash(key + 'i') * .999);
      fill = i + Math.round(h.lag * (.3 + hash(key + 'l') * 1.4)) + (hash(key + 'z') < h.siteLate ? 40 + Math.round(hash(key + 'q') * 60) : 0);
      if (sure) fill = Math.min(fill, MS[0].d - 4);
      if (d < fill) return hash(key + 'p') < h.ph && d >= i ? wrongValue(q, key) : '';
    } else {
      const dm = msDay[m0] ?? d1, target = dm - h.lead, start = Math.max(born, target - h.spread);
      fill = born >= target ? born : Math.round(start + (target - start) * Math.pow(hash(key + 'f'), .6));
      if (!sure && hash(key + 'never') < h.miss) return hash(key + 'p') < h.ph && d >= born ? wrongValue(q, key) : '';   // never filled in this phase
      if (hash(key + 'z') < h.late) fill = dm + 5 + Math.round(hash(key + 'q') * 70);
      else if (born >= target) fill = hash(key + 'c') < h.clean ? born : born + 7 + Math.round(hash(key + 'r') * 35);
      if (sure) fill = Math.max(born, Math.min(fill, nextMs(Math.max(born, dm - 40)) - 4));
      if (d < fill) return hash(key + 'p') < h.ph && d >= born ? wrongValue(q, key) : '';
    }
    if (!sure && hash(key + 'b') < h.brk) { const b0 = fill + 30 + Math.round(hash(key + 'b0') * 200), b1 = b0 + 7 + Math.round(hash(key + 'b1') * 28); if (d >= b0 && d < b1) return q.id === 'mark' ? '' : 'TBD'; }
    let v = RV.get(key);
    if (v === undefined) { v = realValue(F, q, t, { ...ctx, key, day: Math.max(fill, born) }); RV.set(key, v); }
    if (v === null) { noValue.add(t.id + '.' + q.id); return ''; }
    return v;
  }

  const IDX = new Map();
  function elementsOf(c, d) {
    const els = [], R = S.roles[c] || {}, g = G[c], code = (P.model && P.model.code) || 'OB';
    for (const tid of R.types || []) {
      const t = T.get(tid); if (!t) continue;
      if (!ok.has(tid)) { skipped.add(tid); continue; }
      if (!IDX.has(tid)) IDX.set(tid, reqIndex(F, t, mids));
      const { reqs, first } = IDX.get(tid), N = sizeOf(t, scale), K = Math.max(1, Math.min(12, Math.round(N / 6))), rc = (t.revitCategories || []).find(r => r.role !== 'part');
      const { fx, fam } = fixedFor(F, t), n = S.carry ? N : Math.round(N * lerp(g, d));
      for (let j = 0; j < n; j++) {
        const k = j % K, typeName = `${t.name} ${String.fromCharCode(65 + (k % 26))}`, prefix = markCode(c, tid);
        const born = S.carry ? d0 : when(g, (j + .5) / N), typeBorn = S.carry ? d0 : when(g, (k + .5) / N);
        const typeKey = `${c}|${tid}|T${k}`, elKey = `${c}|${tid}|E${j}`;
        const ctx = { typeName, typeMark: `${prefix}${k + 1}`, mark: `${prefix}-${String(j + 1).padStart(4, '0')}`, fx, code };
        const values = { ...fx };
        for (const q of reqs) {
          const key = (q.scope === 'type' ? typeKey : elKey) + '|' + q.id;
          if (q.noneAllowed && hash(key + 'none') < .35) continue;
          if (q.id === 'load_bearing' && fx['Structural Usage']) continue;
          let m0 = first.get(q.id);
          if (!m0) continue;                         // not asked in this phase
          if (S.carry) m0 = (t.requiredAt[S.assetAt] || []).includes(q.id) && !(S.designReq || []).some(m => (t.requiredAt[m] || []).includes(q.id)) ? 'asset' : 'carried';
          const v = cell(c, t, q, key, q.scope === 'type' ? typeBorn : born, d, ctx, m0);
          namesOf(q).forEach((nm, i) => { if (v !== '') values[nm] = i && v !== 'TBD' && !(q.placeholders || []).includes(v) ? pairValue(nm, v) : v; });
        }
        const lv = hash(elKey + 'lv') < .04 * (1 - ((S.roles[c] || {}).q ?? .7)) && d < d0 + span * .6 ? '' : LEVELS[1 + Math.floor(hash(elKey + 'L') * 3)];
        const e = { id: 100000 + hashInt(c + tid) % 800000 + j, uniqueId: uid(elKey), category: rc.name.replace(/\s+-\s+.*$/, ''), categoryId: rc.id,
          family: fam || `${code} ${t.name}`, type: typeName, level: lv, workset: `${c}-${t.name}`.slice(0, 40), values };
        const share = (1 - ((S.roles[c] || {}).q ?? .7)) * .5 * Math.max(0, 1 - (d - d0) / span) + .005;
        e.material = hash(c + tid + k + 'm' + Math.floor((d - d0) / 28)) < share ? 'Default' : `OB_${tid.split('_')[0]}_${MATS[k % MATS.length]}`;
        els.push(e);
      }
    }
    return els;
  }

  // Model-wide facts (warnings, grids, levels, worksets, views), from the firm's quality score.
  function modelOf(c, d) {
    const q = (S.roles[c] || {}).q ?? .7, f = roleOf[c].from ? day(roleOf[c].from) : d0, t = clamp((d - f) / Math.max(1, d1 - f), 0, 1);
    const wmax = (rules.get('warnings-max') || {}).total || 250;
    const warnings = Math.round(wmax * (.15 + 1.3 * (1 - q)) * (.4 + 1.2 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (.85 + .3 * hash(c + d)));
    const levels = LEVELS.map((name, i) => ({ name, elevation: ELEV[i] }));
    if (q < .75 && Math.abs(t - .3 - .2 * hash(c + 'lvt')) < .04) levels.push({ name: '2ND-FLR (copy)', elevation: ELEV[2] });
    const grids = ['A', 'B', 'C', 'D', 'E', '1', '2', '3', '4', '5'].map((g, i) => ({ name: g, line: i < 5 ? [i * 8000, 0, i * 8000, 32000] : [0, (i - 5) * 8000, 32000, (i - 5) * 8000] }));
    if (q < .8 && Math.abs(t - .45 - .2 * hash(c + 'grt')) < .03) grids.push({ name: 'C.1', line: [16000, 0, 16000, 32000] });
    const ws = [...new Set([...(((rules.get('worksets-named') || {}).names) || []), `${c}-Model`])];
    const worksets = q < .5 && t < .3 ? ws.slice(1) : ws;
    const view = (rules.get('export-view-present') || {}).viewName || 'OB-EXPORT-3D';
    const views3d = ['{3D}', ...(q < .55 && t < .25 ? [] : [view])];
    const ident = q < .65 && t > .5 && t < .7 ? Math.round(40 * (1 - q) * Math.sin(Math.PI * (t - .5) / .2)) : 0;
    return { warnings, levels, grids, worksets, views3d, inPlaceFamilies: Math.round((1 - q) * 7 * Math.sin(Math.PI * t)), importedCad: q < .45 && t < .35 ? 1 : 0,
      identicalInstances: Array.from({ length: ident }, (_, i) => 900000 + i) };
  }

  // Versions: one export per firm on each Friday of the cadence (a weaker firm skips more weeks), checked together.
  const versions = [];
  let d = d0; while (new Date(d * 864e5).getUTCDay() !== 5) d++;
  const cad = S.cadenceDays || 7, start = S.start ? day(S.start) : d;
  for (; d <= d1; d += cad) {
    if (d < start) continue;
    const snaps = [];
    for (const c of codes) {
      const r = roleOf[c]; if (r.from && d < day(r.from)) continue;
      const firstWeek = !versions.some(v => v.snapshots.some(s => s.document.role === c));
      if (!firstWeek && hash(c + d + 'skip') < H[c].skip && d < d1 - 10) continue;
      snaps.push({ format: 'openbep-model-snapshot', formatVersion: '0.1', example: true,
        document: { title: r.document, role: c, workshared: true, revitVersion: '2025' }, plan: { name: F.plan.name, fingerprint: F.plan.fingerprint },
        exported: iso(d) + 'T15:30:00-05:00', trigger: 'scheduled', addin: 'OpenBepSync (simulated)', model: modelOf(c, d), elements: elementsOf(c, d) });
    }
    versions.push({ created: iso(d) + 'T16:00:00-05:00', snapshots: snaps });
  }
  if (!versions.length) throw new Error('No export falls between the first and the last date of this phase.');
  const series = buildSeries(F, P, versions);
  for (const v of series.versions) for (const c of Object.keys(v.byRole || {})) if (!v.byRole[c].required && Object.keys(v.byRole).length > 1) delete v.byRole[c];   // a firm with nothing the check can read has no score
  const last = versions[versions.length - 1], lm = MS.find(m => iso(day(last.created)) <= m.date) || MS[MS.length - 1];
  const elements = buildElements(F, P, last, lm.req, { model: { name: (P.model && P.model.source) || 'Simulated model', format: 'vim', workshared: true }, version: { label: (P.words || {}).lastExport || 'Last export', date: last.created.slice(0, 10) } });
  series.simulation = { roles: Object.fromEntries(codes.map(c => [c, { q: Math.round(((S.roles[c] || {}).q ?? .7) * 100) / 100, reasons: (S.roles[c] || {}).reasons || [] }])),
    notSimulated: [...skipped].map(id => (T.get(id) || F0.elementTypes.find(t => t.id === id) || {}).name || id), noValue: [...noValue] };
  return { series, elements };
}

function simulate(live) {
  if (!live || live.format !== 'openbep-live-input') throw new Error('This is not a live input from the BEP Builder.');
  const out = {};
  for (const k of ['design', 'construction']) if (live.phases && live.phases[k]) out[k] = simulatePhase(live.F, live.phases[k]);
  return out;
}

module.exports = { simulate, simulatePhase, habits, placeable };
