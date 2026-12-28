// What both builders of compliance/plan/data/ write the same way: how a value is judged, in a form the page can say in words, and which
// parts are behind each rule for the model that is not met. Counts still come from compliance/tools/.
'use strict';
// a parameter as the page needs it. rule: what a value has to be. scope type: filled once on the family type, for every part of that type
function param(x, H) {
  const w = x.valueRule || {}, pair = Array.isArray(x.revitParameters) && x.revitParameters.length > 1;
  return { label: x.label, param: pair ? x.revitParameters.join(' and ') : x.revitParameter || x.label, uses: x.neededFor || [], check: (H.valueChecks.find(c => c.requirements.includes(x.id)) || {}).id, scope: x.scope, example: x.example,
    rule: { is: w.check, ...(w.allowed ? { list: w.allowed } : {}), ...(w.min != null ? { min: w.min } : {}), ...(w.max != null ? { max: w.max } : {}) }, blank: x.placeholders || [], ...(pair ? { pair: 1 } : {}), ...(x.revitParameter ? {} : { unnamed: 1 }) };
}
// The parts and names behind the model rules, from snapshots: { rule: { rows: [[Revit ID, category, family, type, model, note]], models: [{ name, have }] } }. str interns a text.
function found(F, snaps, str, warnings) {
  const out = {}, on = Object.fromEntries(F.modelRules.filter(r => r.on).map(r => [r.kind, r.params || {}])), row = (s, e, note) => [e.id, str(e.category), str(e.family), str(e.type), str(s.document.title), str(note || '')], all = f => snaps.flatMap(s => s.elements.map(e => f(s, e)).filter(Boolean));
  if (on['unique-value']) { const m = new Map(), k = on['unique-value'].parameter; for (const s of snaps) for (const e of s.elements) { const v = String((e.values || {})[k] || '').trim(); if (v) { const q = s.document.title + '\0' + e.category + '\0' + v; m.set(q, [...(m.get(q) || []), row(s, e, k + ' ' + v)]); } } out['unique-value'] = { rows: [...m.values()].filter(l => l.length > 1).flat() }; }
  if (on['elements-on-level']) out['elements-on-level'] = { rows: all((s, e) => e.level === '' && row(s, e)) };
  if (on['real-material']) { const bad = new Set((on['real-material'].notMaterial || []).map(x => x.toLowerCase())); out['real-material'] = { rows: all((s, e) => { if (e.material == null) return null; const m = String(e.material).trim(); return (!m || bad.has(m.toLowerCase())) && row(s, e, m || 'no material'); }) }; }
  if (on['export-view-present']) out['export-view-present'] = { want: on['export-view-present'].viewName, models: snaps.map(s => ({ name: s.document.title, have: s.model.views3d || [] })) };
  if (on['worksets-named']) out['worksets-named'] = { want: (on['worksets-named'].names || []).join(', '), models: snaps.map(s => ({ name: s.document.title, shared: s.document.workshared ? 1 : 0, have: s.model.worksets || [] })) };
  if (warnings) out['warnings-max'] = { rows: warnings.map(w => [w.id, str(w.category), str(w.family), str(w.type), str(snaps[0].document.title), str(w.text)]) };
  for (const k in out) if (out[k].rows && !out[k].rows.length) delete out[k];
  return out;
}
module.exports = { param, found };
