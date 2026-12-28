// Reads a .vim file (VIM's open format, exported from Revit by VIM's own exporter) into model snapshots
// (openbep-model-snapshot 0.1, compliance/SNAPSHOT.md): the same file the OpenBepSync add-in writes, so a firm can
// send either one. The values are read from the parameters the .vim carries, with the requirement file's own read
// plan (compliance/tools/read_plan.js), so both paths ask for the same names.
//
// Library: const { vimSnapshots } = require('./vim_snapshot.js')    (browser: self.OpenbepVim, after reqeval.js,
//          snapshots_to_series.js, read_plan.js and room_check.js)
//   vimSnapshots(doc, F, opt) -> Promise<[snapshot]>, one per Revit document in the file (a .vim can hold linked models)
//     doc  a VimDocument from the vim-format package (MIT, github.com/vimaec/vim-format): anything with
//          doc.<table>.getAll() for element, category, workset, level, parameterDescriptor, parameter, bimDocument,
//          familyInstance, familyType, family, room, view, warning, elementInWarning, grid, materialInElement, material
//     F    the plan's requirement file (openbep-requirements)
//     opt  { exported: ISO date and time, role: title -> role code, file: the .vim file name }
// Command: node compliance/tools/vim_snapshot.js <file.vim> <requirements.json> <ROLE> <out.json> [exported ISO date]
//          (needs npm package vim-format; writes the first document's snapshot)
//
// What a .vim cannot tell, so the snapshot leaves it out (the model rule is then not measured from this file):
//   importedCad (a .vim does not say whether a CAD file was linked or imported).
'use strict';
{ // a block, so these names stay out of the page's global scope when loaded as a <script>
const NODE = typeof module !== 'undefined' && !!module.exports;
const { norm } = NODE ? require('./reqeval.js') : self.OpenbepReqeval;
const { readPlan } = NODE ? require('./read_plan.js') : self.OpenbepReadPlan;
const { roomFacts } = NODE ? require('./room_check.js') : self.OpenbepRooms;

const FT_MM = 304.8;   // Revit stores lengths in feet; the snapshot uses mm
// A .vim stores a parameter as "raw|shown" when the two differ (yes/no "0|No", a scale "96| 1/8\" = 1'-0\""),
// and text as it is. The snapshot wants the value as Revit shows it.
const STRING = 3;      // Revit StorageType.String
function shown(v, storage) { if (v == null) return ''; v = String(v); if (storage === STRING) return v; const i = v.indexOf('|'); return i < 0 ? v : v.slice(i + 1).trim(); }

async function tables(doc) {
  const names = ['element', 'category', 'workset', 'level', 'parameterDescriptor', 'parameter', 'bimDocument', 'familyInstance', 'familyType', 'family', 'room', 'view', 'warning', 'elementInWarning', 'grid', 'materialInElement', 'material'];
  const out = {};
  await Promise.all(names.map(async n => { out[n] = doc[n] ? (await doc[n].getAll()) || [] : []; }));
  return out;
}

async function vimSnapshots(doc, F, opt = {}) {
  const T = await tables(doc);
  const E = T.element, C = T.category, RP = readPlan(F);
  // Read plan by built-in category id first (language-independent), then by category name.
  const byId = new Map(), byName = new Map();
  for (const c of RP.categories) { if (c.revitId) byId.set(c.revitId, c); byName.set(norm(c.category), c); }
  const planOf = c => c ? (c.builtInCategory && byId.get(c.builtInCategory)) || byName.get(norm(c.name)) || null : null;

  // The parameter names worth reading: every name of the read plan and every look-up name.
  const want = new Set(['typename']);
  for (const c of RP.categories) { c.parameters.forEach(n => want.add(norm(n))); c.lookups.forEach(l => l.anyOf.forEach(n => want.add(norm(n)))); }
  const PD = T.parameterDescriptor.map(d => d && d.name && want.has(norm(d.name)) ? d : null);
  const vals = new Map();   // element index -> Map(normalized name -> [name, shown value])
  for (const p of T.parameter) { const d = PD[p.parameterDescriptorIndex]; if (!d) continue;
    let m = vals.get(p.elementIndex); if (!m) vals.set(p.elementIndex, m = new Map());
    const k = norm(d.name); if (!m.has(k)) m.set(k, [d.name, shown(p.value, d.storageType)]); }

  // Instances and their types. A system family element (wall, floor) has no family instance row: its type is found
  // by category, family name and type name, as VIM's own viewer does.
  const typeOf = new Map(), typeEls = new Set(), byKey = new Map();
  for (const ft of T.familyType) if (ft.elementIndex >= 0) { typeEls.add(ft.elementIndex); const e = E[ft.elementIndex]; if (e) byKey.set(e.categoryIndex + '|' + e.familyName + '|' + e.name, ft.elementIndex); }
  for (const fi of T.familyInstance) { const ft = T.familyType[fi.familyTypeIndex]; if (ft && ft.elementIndex >= 0) typeOf.set(fi.elementIndex, ft.elementIndex); }
  const famEls = new Set(T.family.map(f => f.elementIndex));
  const levelName = new Map(T.level.map(l => [l.index, E[l.elementIndex] ? E[l.elementIndex].name || '' : '']));
  const mats = new Map();   // element index -> main material name (largest volume, paint left out)
  { const best = new Map(); for (const m of T.materialInElement) { if (m.isPaint) continue; const b = best.get(m.elementIndex); if (!b || (m.volume || 0) > (b.volume || 0)) best.set(m.elementIndex, m); }
    for (const [i, m] of best) { const x = T.material[m.materialIndex]; mats.set(i, x ? x.name || '' : ''); } }

  const docs = T.bimDocument.map((d, i) => ({ d, i, elements: [], model: { warnings: 0, identicalInstances: [], levels: [], grids: [], worksets: [], views3d: [], inPlaceFamilies: 0 } }));
  if (!docs.length) docs.push({ d: { title: opt.file || 'model' }, i: 0, elements: [], model: { warnings: 0, identicalInstances: [], levels: [], grids: [], worksets: [], views3d: [], inPlaceFamilies: 0 } });
  const docOf = e => docs[e && e.bimDocumentIndex >= 0 ? e.bimDocumentIndex : 0] || docs[0];

  for (const e of E) {
    if (typeEls.has(e.index) || famEls.has(e.index)) continue;
    const c = C[e.categoryIndex]; if (!c || (c.categoryType && c.categoryType !== 'Model')) continue;
    const rp = planOf(c); if (!rp) continue;
    const inst = vals.get(e.index) || new Map();
    // In a .vim, element.type is the Revit class (FamilyInstance, Wall); an instance's name is its type's name.
    let t = typeOf.get(e.index); if (t == null) t = byKey.get(e.categoryIndex + '|' + e.familyName + '|' + e.name);
    const typeName = (t != null && E[t] && E[t].name) || e.name || '';
    const typ = (t != null && vals.get(t)) || new Map();
    const values = {};
    for (const n of rp.parameters) { const k = norm(n), x = inst.get(k) || typ.get(k);
      if (x) values[n] = x[1]; else if (k === 'typename' && typeName) values[n] = typeName; }
    for (const l of rp.lookups) { if (l.anyOf.some(n => Object.keys(values).some(v => norm(v) === norm(n)))) continue;
      for (const n of l.anyOf) { const x = inst.get(norm(n)) || typ.get(norm(n)); if (x) { values[x[0]] = x[1]; break; } } }
    const w = T.workset[e.worksetIndex];
    const el = { id: Number(e.id), uniqueId: e.uniqueId || '', category: c.name || '', ...(c.builtInCategory ? { categoryId: c.builtInCategory } : {}),
      family: e.familyName || '', type: typeName, level: e.levelIndex >= 0 ? levelName.get(e.levelIndex) || '' : '', workset: w && docOf(e).d.isWorkshared ? w.name || '' : '' };   // a model that is not workshared has no user worksets
    if (mats.has(e.index)) el.material = mats.get(e.index);
    el.values = values;
    docOf(e).elements.push(el);
  }

  // Model facts for the plan's model rules.
  for (const w of T.warning) { const x = docs[w.bimDocumentIndex] || docs[0]; x.model.warnings++; }
  const ident = new Set(T.warning.filter(w => /identical instances/i.test(w.description || '')).map(w => w.index));
  for (const r of T.elementInWarning) if (ident.has(r.warningIndex)) { const e = E[r.elementIndex]; if (e) docOf(e).model.identicalInstances.push(Number(e.id)); }
  for (const l of T.level) { const e = E[l.elementIndex]; if (!e) continue; docOf(e).model.levels.push({ name: e.name || '', elevation: Math.round((l.elevation || 0) * FT_MM) }); }
  for (const g of T.grid) { const e = E[g.elementIndex]; if (!e) continue;
    docOf(e).model.grids.push({ name: e.name || '', line: [g.startPoint_X, g.startPoint_Y, g.endPoint_X, g.endPoint_Y].map(v => Math.round((v || 0) * FT_MM)) }); }
  for (const w of T.workset) if (w.kind === 'UserWorkset') { const x = docs[w.bimDocumentIndex] || docs[0]; if (!x.model.worksets.includes(w.name)) x.model.worksets.push(w.name); }
  for (const v of T.view) if (v.viewType === 'ThreeD') { const e = E[v.elementIndex]; (e ? docOf(e) : docs[0]).model.views3d.push((e && e.name) || String(v.title || '').replace(/^3D View:\s*/, '')); }
  for (const f of T.family) if (f.isInPlace) { const e = E[f.elementIndex]; (e ? docOf(e) : docs[0]).model.inPlaceFamilies++; }

  // Revit 2027's exporter writes a second document that repeats the rooms of the first (same unique ids). An element is
  // kept once, in the document that holds the most elements, so a room is not counted twice.
  const seen = new Set();
  for (const x of docs.slice().sort((a, b) => b.elements.length - a.elements.length)) x.elements = x.elements.filter(e => !e.uniqueId || (!seen.has(e.uniqueId) && seen.add(e.uniqueId)));

  const rooms = roomFacts(T, F);   // empty unless the plan lists the required rooms
  const plan = { name: F.plan.name, fingerprint: F.plan.fingerprint };
  return docs.filter(x => x.elements.length || rooms.has(x.i)).map(x => ({
    format: 'openbep-model-snapshot', formatVersion: '0.1',
    document: { title: x.d.title || opt.file || 'model', role: (opt.role && opt.role(x.d.title || '')) || '', workshared: !!x.d.isWorkshared,
      revitVersion: String(x.d.version || '').replace(/^\D*/, '') || '', ...(x.d.isLinked ? { linked: true } : {}) },
    plan, exported: opt.exported || new Date().toISOString(), trigger: 'manual',
    addin: 'openbep.com/compliance/check/ (read from a .vim file)',
    source: { format: 'vim', ...(opt.file ? { file: opt.file } : {}), notMeasured: ['importedCad'] },
    model: x.model, ...(rooms.size ? { rooms: rooms.get(x.i) || { list: [], contents: {} } } : {}), elements: x.elements,
  }));
}

const API = { vimSnapshots, shown };
if (NODE) module.exports = API; else self.OpenbepVim = API;

if (NODE && require.main === module) {
  const fs = require('node:fs');
  const [vimFile, rq, role, out, exported] = process.argv.slice(2);
  if (!out) { console.error('usage: node vim_snapshot.js <file.vim> <requirements.json> <ROLE> <out.json> [exported]'); process.exit(2); }
  const V = require('vim-format/dist/index.js');
  const b = fs.readFileSync(vimFile), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  V.VimDocument.createFromBfast(new V.BFast({ buffer: ab })).then(doc => vimSnapshots(doc, JSON.parse(fs.readFileSync(rq, 'utf8')), { role: () => role, exported: exported || fs.statSync(vimFile).mtime.toISOString(), file: require('node:path').basename(vimFile) }))
    .then(s => { if (!s.length) { console.error('No element of a category the plan names was found in ' + vimFile); process.exit(1); }
      fs.writeFileSync(out, JSON.stringify(s[0], null, 1) + '\n'); console.log(`wrote ${out}: ${s[0].elements.length} elements from ${s[0].document.title}` + (s.length > 1 ? ` (${s.length - 1} more documents not written)` : '')); });
}
}
