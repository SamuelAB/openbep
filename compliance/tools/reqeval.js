// The per-element check: which required value of which element meets the plan's requirement file.
// Reads only the requirement file (openbep-requirements 1.6) and a model table { head, rows } (one row per element),
// with the same rules as the BEP Builder's "Quick test of an export". Where the Builder gives a percentage per element
// type and requirement, this gives the state of every required value of every element:
//   real   the value meets the requirement (placeholders, valueRule, pairs, as in the file)
//   wrong  something is written, but it is not a real value (a placeholder, a value outside the allowed list)
//   empty  nothing is written, or the model has no column for it
//   none   noneAllowed: every one of the paired parameters is blank (no liner, no insulation); not required
// A value that a requirement group or a "when" rule does not pick is not listed at all.
// test/test_reqeval.js proves that the percentages added up from these states equal the reference evaluator in
// translations/tools/reqfile_parity.js (itself proven equal to the Builder) on every milestone.
'use strict';
{ // a block, so these names stay out of the page's global scope when loaded as a <script>

const norm = x => String(x || '').toLowerCase().replace(/[\s_\-]/g, '').replace(/\(.*$/, '');

// One revitWhere condition on one row: true, false, or null when the table has no column for it.
function holds(sp, T, q, r) {
  const col = names => T.head.findIndex(h => (names || []).includes(norm(h)));
  if (q.wallKind) { const i = col(sp.columns.wallKind); if (i < 0) return null; const v = norm(r[i]);
    return [].concat(q.wallKind).includes(sp.wallKindValues[v] || (v ? sp.wallKindOther : '')); }
  const i = col(sp.columns[q.parameter]); if (i < 0) return null; const v = norm(r[i]);
  return v !== '' && q.in.some(x => norm(x) === v);
}

// The state of one value against one requirement.
const RX = new WeakMap(), rx = (o, src, fl) => { let m = RX.get(o); if (!m) RX.set(o, m = new Map()); const k = src + '/' + fl; if (!m.has(k)) m.set(k, new RegExp(src, fl)); return m.get(k); };
function stateOf(F, q, v) {
  const always = rx(F, F.placeholders.always, F.placeholders.flags);
  if (v == null) return 'empty';
  const s = String(v).trim();
  if (s === '') return 'empty';
  if (q.placeholders.some(x => String(x).toLowerCase() === s.toLowerCase()) || always.test(s)) return 'wrong';
  const w = q.valueRule, byPattern = rx(q, w.pattern, w.caseSensitive ? '' : 'i').test(s);
  let ok;
  if (w.check === 'enum') ok = w.allowed.some(a => String(a).toLowerCase() === s.toLowerCase());
  else if (!w.allowed && w.min == null && w.max == null) ok = byPattern;
  else ok = /^(0|[1-9]\d*)$/.test(s) && (w.allowed ? w.allowed.includes(+s) : (w.min == null || +s >= w.min) && (w.max == null || +s <= w.max));
  return ok ? 'real' : 'wrong';
}

// Places every row on an element type. Returns { by: Map(typeId -> { t, idx[] }), parts, walls, why }.
function place(F, T) {
  const ci = T.head.findIndex(h => norm(h) === F.tableRule.categoryColumn);
  if (ci < 0) throw new Error('the model table needs a Category column');
  const typeOf = v => { const n = norm(v); return F.elementTypes.find(t => t.categoryNames.includes(n)); };
  const sp = (F.tableRule.split || [])[0], on = !!sp && T.head.some(h => sp.columns.Function.includes(norm(h)));
  const all = (w, r) => { const h = w.all.map(q => holds(sp, T, q, r)).filter(x => x !== null); return h.length > 0 && h.every(Boolean); };
  const placeWall = r => F.elementTypes.find(t => t.revitWhere && t.revitWhere.all && t.revitWhere.revitCategory === sp.revitCategory && all(t.revitWhere, r));
  const partOf = v => { const n = norm(v); return F.elementTypes.find(t => (t.revitCategories || []).some(c => c.role === 'part' && norm(c.name.replace(/\s+-\s+.*$/, '')) === n)); };
  const by = new Map(), parts = {}, why = {}, walls = { n: 0, split: on, out: 0 }, rowType = new Array(T.rows.length).fill(null);
  T.rows.forEach((r, i) => {
    const pt = partOf(r[ci]); if (pt) { parts[pt.id] = (parts[pt.id] || 0) + 1; rowType[i] = { part: pt.id }; return; }
    let t = typeOf(r[ci]);
    if (t && sp && sp.cells.includes(norm(r[ci]))) { walls.n++;
      if (on) { t = placeWall(r); if (!t) { walls.out++; const u = (F.uncovered || []).find(u => u.revitCategory === sp.revitCategory && all(u.where, r));
        const k = u ? u.note : 'matches no element type'; why[k] = (why[k] || 0) + 1; rowType[i] = { uncovered: k }; return; } } }
    if (!t) return;
    if (!by.has(t.id)) by.set(t.id, { t, idx: [] }); by.get(t.id).idx.push(i); rowType[i] = { type: t.id };
  });
  return { by, parts, why, walls, rowType };
}

// Every required value of every element at milestone mid.
// Returns { types: [{ id, lod, idx, rows: [{ id, label, grp, states: Map(rowIndex -> state) }] }], rowType, parts, walls, why, whenOff }
function elementStates(F, T, mid) {
  const P = place(F, T), { by } = P;
  const pairCols = q => { if (!Array.isArray(q.revitParameters) || q.revitParameters.length < 2) return null;
    const on = q.revitParameters.map(n => T.head.findIndex(h => norm(h) === norm(n))).filter(i => i >= 0); return on.length ? on : null; };
  const wci = T.head.findIndex(h => norm(h) === 'structuralmaterialclass'); let whenOff = false;
  const wsub = (q, list) => { if (!q.when) return list; if (wci < 0 || !list.some(i => (T.rows[i][wci] || '').trim())) { whenOff = true; return null; }
    return list.filter(i => q.when.structuralMaterialClass.some(v => norm(v) === norm(T.rows[i][wci] || ''))); };
  const grpSub = new Map((F.requirementGroups || []).map(g => {
    const els = [...by.values()].filter(x => g.appliesTo.includes(x.t.id)).flatMap(x => x.idx), col = q => T.head.findIndex(h => norm(h) === norm(q.parameter));
    const m = g.where.all.map(q => ({ q, i: col(q) })); if (m.some(x => x.i < 0)) return [g.id, null];
    const fb = g.where.fallback && g.where.fallback.all.map(q => ({ q, i: col(q) }));
    const use = !els.some(i => m.some(x => T.rows[i][x.i])) && fb && fb.every(x => x.i >= 0) ? fb : m;
    return [g.id, new Set(els.filter(i => use.every(x => x.q.in.some(v => norm(v) === norm(T.rows[i][x.i])))))]; }));
  const one = (q, list, grp) => {
    const pc = grp ? null : pairCols(q), col = pc ? pc[0] : T.head.findIndex(h => q.columnNames.includes(norm(h))), se = wsub(q, list);
    if (!se || !se.length) return null;
    const states = new Map();
    const allNone = pc && q.noneAllowed && pc.length === q.revitParameters.length;
    for (const i of se) { const r = T.rows[i];
      if (allNone && pc.every(c => !(r[c] || '').trim())) { states.set(i, 'none'); continue; }
      if (pc) { const st = pc.map(c => stateOf(F, q, r[c] || '')); states.set(i, st.every(s => s === 'real') ? 'real' : st.every(s => s === 'empty') ? 'empty' : 'wrong'); }
      else states.set(i, col >= 0 ? stateOf(F, q, r[col] || '') : 'empty'); }
    return { id: q.id, label: q.label, grp: grp || null, hasCol: col >= 0, ...(q.when ? { when: true } : {}), states };
  };
  const types = [...by.values()].map(({ t, idx }) => {
    const reqs = new Map(t.requirements.map(q => [q.id, q]));
    const rows = t.requiredAt[mid].map(id => one(reqs.get(id), idx, null)).filter(Boolean);
    for (const g of F.requirementGroups || []) {
      if (!g.appliesTo.includes(t.id)) continue; const ids = g.requiredAt[t.id][mid], sub = grpSub.get(g.id); if (!ids.length || !sub) continue;
      const se = idx.filter(i => sub.has(i)); if (!se.length) continue; const greqs = new Map(g.requirements.map(q => [q.id, q]));
      for (const id of ids) { const x = one(greqs.get(id), se, g.id); if (x) rows.push(x); }
    }
    return { id: t.id, lod: t.lod[mid], idx, rows };
  });
  return { types, rowType: P.rowType, parts: P.parts, walls: P.walls, why: P.why, whenOff };
}

// The Builder's percentages, added up from the states (used by the parity test).
function percentages(F, E, mid) {
  const ms = F.milestones.find(m => m.id === mid);
  return E.types.map(t => {
    const rows = t.rows.map(x => { const st = [...x.states.values()], none = st.filter(s => s === 'none').length, n = st.length - none;
      return { n: x.label, ...(x.grp ? { grp: x.grp } : {}), has: n ? Math.round(100 * (x.hasCol ? n : 0) / n) : null, ok: n ? Math.round(100 * st.filter(s => s === 'real').length / n) : null }; });
    const sc = rows.filter(r => r.ok !== null), fill = sc.length ? Math.round(sc.reduce((s, r) => s + r.ok, 0) / sc.length) : 100;
    return { id: t.id, n: t.idx.length, fill, pass: fill >= ms.targetPercent, rows };
  });
}

const API = { norm, holds, stateOf, place, elementStates, percentages };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else self.OpenbepReqeval = API;   // also runs in the browser (compliance/check/)
}
