// The series header (compliance/SNAPSHOT.md, "Series header") for real model files checked on
// openbep.com/compliance/check/, with no hand work:
//   fromLive(input, opt)   from the plan open in the BEP Builder (format openbep-live-input, which the Builder saves in
//                          this browser): its goals, dated milestones, roles and firms, holidays, escalation, and how
//                          its requirements group into checks. Design and construction phases are joined.
//   fromFile(F, opt)       from a requirement file alone (openbep-requirements): the file's milestones and dates,
//                          plain goals, checks grouped by what each requirement is needed for.
// opt: { roles: [{ code, document }] found in the model files; milestone: a milestone id to check every file against
//        (instead of choosing it by export date) }
// A role found in a model file that the plan does not list is added with its code, so nothing is dropped.
'use strict';
(function () {
const GOALS = [
  { id: 'cost', name: 'Control cost and budget', uses: [] },
  { id: 'change', name: 'Fewer surprises on site', uses: [] },
  { id: 'handover', name: 'Usable data at handover', uses: [] },
  { id: 'carbon', name: 'Energy and carbon', uses: [] },
  { id: 'transparency', name: 'Milestone exports on time', uses: [] },
];
const NAMED = { uniformat_code: 'uniformat', ifc_export_class: 'ifc', status: 'phase', type_name: 'identity', type_mark: 'identity', mark: 'identity', description: 'identity',
  manufacturer: 'asset', model_label: 'asset', spc_name: 'rooms', spc_number: 'rooms', spc_planned_area: 'rooms', zn_name: 'rooms', zn_type: 'rooms' };
const FIRE = /fire|^spk_|^fa_|closure_rating|release_temp|emergency|combustible|flame|compartment/;
function checkFor(q) {
  if (NAMED[q.id]) return NAMED[q.id];
  if (FIRE.test(q.id)) return 'fire';
  const u = new Set(q.neededFor || []);
  if (u.has('asset_reg') || u.has('fm') || u.has('commissioning')) return 'asset';
  if (u.has('space_mgmt')) return 'rooms';
  if (u.has('energy')) return 'energy';
  if (u.has('code_check')) return 'code';
  if (u.has('quantities') || u.has('cost')) return 'quantities';
  if (u.has('coordination') || u.has('prefab')) return 'coordination';
  return 'design';
}
const CHECKS = [
  { id: 'uniformat', goal: 'cost', icon: 'code', label: 'UNIFORMAT II code (Assembly Code)', help: 'The cost code ties every element to the estimate.' },
  { id: 'quantities', goal: 'cost', icon: 'value', label: 'Sizes and quantities', help: 'The numbers measured from the model for each estimate.' },
  { id: 'phase', goal: 'cost', icon: 'value', label: 'Phase (new, existing, demolished)', help: 'Tells new work from existing work, so quantities count the right things.' },
  { id: 'identity', goal: 'change', icon: 'name', label: 'Type names, marks and descriptions', help: 'Each element needs a name and a mark so drawings, schedules and site questions point to the same thing.' },
  { id: 'fire', goal: 'change', icon: 'fire', label: 'Fire ratings and life safety', help: 'Fire ratings let the other trades place penetrations and dampers right the first time.' },
  { id: 'code', goal: 'change', icon: 'value', label: 'Code and barrier-free data', help: 'Clear widths, slopes, heights and barrier-free features.' },
  { id: 'coordination', goal: 'change', icon: 'clash', label: 'Coordination data', help: 'Sizes and mountings the trades need to coordinate in 3D.' },
  { id: 'design', goal: 'change', icon: 'value', label: 'Design review data', help: 'Finishes, colours and lighting reviewed at each milestone.' },
  { id: 'energy', goal: 'carbon', icon: 'value', label: 'Energy data', help: 'U-values, capacities and efficiencies the energy model reads.' },
  { id: 'asset', goal: 'handover', icon: 'asset', label: 'Asset data for maintenance', help: 'Manufacturer, model, serial number and warranty: what the owner needs to maintain the equipment.' },
  { id: 'rooms', goal: 'handover', icon: 'room', label: 'Rooms and zones', help: 'Rooms need a number and a name so equipment and work orders can be tied to a place.' },
  { id: 'ifc', goal: 'handover', icon: 'code', label: 'IFC class', help: 'The open-format class each element exports to.' },
];
const RULES = [
  { id: 'unique-value', goal: 'handover', icon: 'duplicate', label: 'No duplicate Mark in a category', help: 'Two elements with the same Mark cannot be told apart on site.' },
  { id: 'warnings-max', goal: 'change', icon: 'warning', label: 'Revit warnings in any one model', help: 'Warnings point to modelling errors.' },
  { id: 'no-identical-instances', goal: 'change', icon: 'duplicate', label: 'Identical elements in the same place', help: 'A copy on top of another element is counted twice.' },
  { id: 'one-grid-set', goal: 'change', icon: 'level', label: 'Duplicate grids', help: 'Two grids for the same line put elements in different places.' },
  { id: 'one-level-set', goal: 'cost', icon: 'level', label: 'Duplicate levels', help: 'Two levels at the same height put elements on the wrong floor.' },
  { id: 'elements-on-level', goal: 'cost', icon: 'level', label: 'Elements on a level', help: 'An element not tied to a level cannot be counted by floor.' },
  { id: 'worksets-named', goal: 'change', icon: 'workset', label: 'Worksets named in the plan missing', help: 'Every model needs the shared worksets.' },
  { id: 'export-view-present', goal: 'transparency', icon: 'name', label: 'Models without the export 3D view', help: 'The named 3D view is what gets exported at each milestone.' },
  { id: 'no-in-place-families', goal: 'cost', icon: 'warning', label: 'In-place families in any one model', help: 'In-place elements carry no type data.' },
  { id: 'no-imported-cad', goal: 'change', icon: 'warning', label: 'Imported CAD files', help: 'Imported CAD slows the model; link it instead.' },
  { id: 'real-material', goal: 'carbon', icon: 'material', label: 'Elements with a real material', help: 'Carbon and quantities need a real material, not Default.' },
];
const allReqs = F => [...F.elementTypes.flatMap(t => t.requirements), ...(F.requirementGroups || []).flatMap(g => g.requirements)];
function valueChecks(F) {
  const by = new Map(CHECKS.map(c => [c.id, { ...c, requirements: [] }])), seen = new Set();
  for (const q of allReqs(F)) { if (seen.has(q.id)) continue; seen.add(q.id); by.get(checkFor(q)).requirements.push(q.id); }
  return [...by.values()].filter(c => c.requirements.length);
}
// Roles found in the files that the header does not list yet.
function addRoles(roles, found) {
  const out = roles.slice();
  for (const r of found || []) if (r.code && !out.some(x => x.code === r.code)) out.push({ code: r.code, role: r.code, firm: '', document: r.document || '', from: null });
  return out;
}
// One milestone for every file, when the person picks it (or when the plan has no dates).
function fixMilestone(ms, id) { const m = ms.find(x => x.id === id) || ms[ms.length - 1]; return [{ ...m, date: '9999-12-31' }]; }
const MODEL = { server: 'Checked in this browser (openbep.com/compliance/check/)', project: '', source: 'Model files you opened', schedule: 'Each file is one export; files of the same day are one version.' };

function fromLive(input, opt = {}) {
  const P = input.phases || {}, list = [P.design, P.construction].filter(Boolean);
  if (!list.length) throw new Error('The plan in the BEP Builder has no dated design or construction milestones yet.');
  const a = list[0], F = input.F;
  const ms = [], seen = new Set();
  for (const p of list) for (const m of p.plan.milestones) if (!seen.has(m.id)) { seen.add(m.id); ms.push(m); }
  ms.sort((x, y) => String(x.date).localeCompare(String(y.date)));
  let roles = [];
  for (const p of list) roles = roles.concat(p.plan.roles.filter(r => !roles.some(x => x.code === r.code)));
  const hol = []; for (const p of list) for (const h of p.plan.holidays || []) if (!hol.some(x => x.from === h.from && x.to === h.to)) hol.push(h);
  return { F, H: {
    plan: { name: a.plan.name, owner: a.plan.owner, delivery: a.plan.delivery, goals: a.plan.goals,
      milestones: opt.milestone ? fixMilestone(ms, opt.milestone) : ms, holidays: hol, roles: addRoles(roles, opt.roles), ...(a.plan.escalation ? { escalation: a.plan.escalation } : {}) },
    model: { ...MODEL, project: a.plan.name }, valueChecks: a.valueChecks, rules: a.rules } };
}

function fromFile(F, opt = {}) {
  const dated = F.milestones.filter(m => m.date).map(m => ({ id: m.id, name: m.name, date: m.date, targetPercent: m.targetPercent, requirements: m.id }));
  const all = F.milestones.map(m => ({ id: m.id, name: m.name, date: m.date || '9999-12-31', targetPercent: m.targetPercent, requirements: m.id }));
  const ms = opt.milestone || !dated.length ? fixMilestone(all, opt.milestone || all[all.length - 1].id) : dated;
  const used = new Set(valueChecks(F).map(c => c.goal)), rules = RULES;
  rules.forEach(r => used.add(r.goal));
  return { F, H: {
    plan: { name: F.plan.name || 'Plan', owner: '', delivery: '', goals: GOALS.filter(g => used.has(g.id)), milestones: ms, holidays: [], roles: addRoles([], opt.roles) },
    model: { ...MODEL, project: F.plan.name || '' }, valueChecks: valueChecks(F), rules } };
}

const API = { fromLive, fromFile, valueChecks, checkFor };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else self.OpenbepAutoHeader = API;
})();
