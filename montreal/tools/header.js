// The series header for the Montreal simulation: what the requirement file does not carry yet (goals, dates, roles,
// holidays, escalation, how requirements group into value checks). Dates and holidays are read from the plan file,
// so the dashboard follows the plan. Format: compliance/SNAPSHOT.md ("Series header").
'use strict';
const PLAN = require('../plan/montreal-aquatic-centre.openbep.json');
const F = require('../plan/OpenBEP-requirements-montreal.json');

const GOALS = [
  { id: 'cost', name: 'Control cost and budget', uses: ['Quantities and cost estimate by UNIFORMAT II', 'Phasing (new and existing)'] },
  { id: 'change', name: 'Reduce change orders', uses: ['3D coordination', 'Design review in 3D', 'Code and barrier-free review', 'Drawings from the model'] },
  { id: 'handover', name: "Better handover to the City's maintenance system", uses: ['Asset data for the CMMS', 'Rooms and spaces', 'Commissioning', 'Record model'] },
  { id: 'carbon', name: 'Energy and carbon targets', uses: ['Energy model', 'Embodied carbon (materials)'] },
  { id: 'transparency', name: 'Transparency to the public', uses: ['Milestone exports for public reporting'] },
  { id: 'capability', name: "Build the City's own BIM capability", uses: ['Tracked with the project scorecard and the readiness test, not in the model'] },
];

// Requirement -> value check. Named ids first, then by the uses the requirement file gives (neededFor), in this order.
const NAMED = {
  uniformat_code: 'uniformat', ifc_export_class: 'ifc', status: 'phase',
  type_name: 'identity', type_mark: 'identity', mark: 'identity', description: 'identity',
  manufacturer: 'asset', model_label: 'asset', spc_name: 'rooms', spc_number: 'rooms', spc_planned_area: 'rooms', zn_name: 'rooms', zn_type: 'rooms',
};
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
  { id: 'uniformat', goal: 'cost', icon: 'code', label: 'UNIFORMAT II code (Assembly Code)', usedBy: [], help: "The cost code ties every element to the City's estimate and to its asset classes. Revit reads it with exact capitals: c1020 is not C1020." },
  { id: 'quantities', goal: 'cost', icon: 'value', label: 'Sizes and quantities (areas, lengths, volumes)', help: 'The numbers the construction economist measures from the model at each milestone estimate.' },
  { id: 'phase', goal: 'cost', icon: 'value', label: 'Phase (new, existing, demolished)', help: 'Tells new work from existing work, so quantities and drawings count the right things.' },
  { id: 'identity', goal: 'change', icon: 'name', label: 'Type names, marks and descriptions', help: 'Each element needs a name and a mark so drawings, schedules and site questions point to the same thing.' },
  { id: 'fire', goal: 'change', icon: 'fire', label: 'Fire ratings, fire separations and life safety', help: 'Fire ratings on walls, doors and dampers let the other trades place penetrations and dampers right the first time.' },
  { id: 'code', goal: 'change', icon: 'value', label: 'Code and barrier-free data', help: 'Clear widths, slopes, heights and barrier-free features, checked against the building code before the drawings are issued.' },
  { id: 'coordination', goal: 'change', icon: 'clash', label: 'Coordination data (sizes, mountings, systems)', help: 'Sizes and mountings the trades need to coordinate in 3D before construction.' },
  { id: 'design', goal: 'change', icon: 'value', label: 'Design review data (finishes, appearance, lighting)', help: 'What the City reviews at each milestone: finishes, colours and lighting.' },
  { id: 'energy', goal: 'carbon', icon: 'value', label: 'Energy data (U-values, capacities, efficiencies)', help: "The energy model reads these values; without them the building's energy and carbon cannot be checked against the target." },
  { id: 'asset', goal: 'handover', icon: 'asset', label: "Asset data for the City's maintenance system (CMMS)", usedBy: [], help: 'Manufacturer, model, serial number, warranty and the system served: what the City needs to maintain the equipment from day one.' },
  { id: 'rooms', goal: 'handover', icon: 'room', label: 'Rooms and zones numbered and named', usedBy: [], help: 'Rooms need a number and a name so equipment, finishes and work orders can be tied to a place.' },
  { id: 'ifc', goal: 'handover', icon: 'code', label: 'IFC class (for the open exchange)', help: "The open-format class each element exports to, so the City can read its data without the authors' software." },
];
const RULES = [
  { id: 'unique-value', goal: 'handover', icon: 'duplicate', label: 'No duplicate Mark in a category', help: 'Two doors or two pumps with the same Mark cannot be told apart on site or in the maintenance system.' },
  { id: 'warnings-max', goal: 'change', icon: 'warning', label: 'Revit warnings in any one model', help: 'Warnings point to modelling errors that make quantities and coordination unreliable.' },
  { id: 'no-identical-instances', goal: 'change', icon: 'duplicate', label: 'Identical elements in the same place', help: 'A copy on top of another element is counted twice in quantities and in the asset list.' },
  { id: 'one-grid-set', goal: 'change', icon: 'level', label: 'Duplicate grids', help: 'Two grids for the same line put elements of two firms in different places.' },
  { id: 'one-level-set', goal: 'cost', icon: 'level', label: 'Duplicate levels', help: 'Two levels at the same height make elements land on the wrong floor in quantities.' },
  { id: 'elements-on-level', goal: 'cost', icon: 'level', label: 'Elements on a level', help: 'An element not tied to a level cannot be counted by floor.' },
  { id: 'worksets-named', goal: 'change', icon: 'workset', label: 'Worksets named in the plan missing', help: 'Every model needs the shared worksets so links and grids load the same way for everyone.' },
  { id: 'export-view-present', goal: 'transparency', icon: 'name', label: 'Models without the OB-EXPORT-3D view', help: 'The named 3D view is what the City exports at each milestone, for its own records and for public reporting.' },
  { id: 'no-in-place-families', goal: 'cost', icon: 'warning', label: 'In-place families in any one model', help: 'In-place elements carry no type data and cannot be scheduled or counted properly.' },
  { id: 'no-imported-cad', goal: 'change', icon: 'warning', label: 'Imported CAD files', help: 'Imported CAD files slow the model and hide lines that nobody can check; link them instead.' },
  { id: 'real-material', goal: 'carbon', icon: 'material', label: 'Elements with a real material', help: 'Embodied carbon and quantities need a real material on each element, not Default or By Category.' },
];

function valueChecks(withUsedBy) {
  const by = new Map(CHECKS.map(c => [c.id, { ...c, requirements: [] }]));
  const seen = new Set();
  const all = [...F.elementTypes.flatMap(t => t.requirements), ...(F.requirementGroups || []).flatMap(g => g.requirements)];
  for (const q of all) { if (seen.has(q.id)) continue; seen.add(q.id); by.get(checkFor(q)).requirements.push(q.id); }
  return [...by.values()].filter(c => c.requirements.length).map(c => ({ ...c, ...(withUsedBy[c.id] ? { usedBy: withUsedBy[c.id] } : (c.usedBy && !c.usedBy.length ? { usedBy: undefined } : {})) }))
    .map(c => { if (!c.usedBy) delete c.usedBy; return c; });
}

const hol = (PLAN.comm.hol || []).map(h => ({ name: h.n, from: h.f, to: h.t }));
const ms = PLAN.ms, fm = id => F.milestones.find(m => m.id === id);
const firm = i => PLAN.firms[i].name;
const NOTE = 'SIMULATED. A made-up aquatic centre with the City of Montréal as owner. Invented Revit models, made by montreal/tools/simulate.js and checked by compliance/tools/snapshots_to_series.js against the plan\'s requirement file. No real model, firm or City project was measured.';

// Design: the four design firms, weekly, from the start of design to Final design 100%.
const design = {
  example: true, note: NOTE,
  plan: { name: 'Simulation: Montréal borough aquatic centre, design', owner: PLAN.project.owner, delivery: 'Design-bid-build (City professional services agreements)',
    goals: GOALS,
    milestones: ['prelim100', 'final50', 'final90', 'final100'].map(id => ({ id, name: fm(id).name, date: ms[id], targetPercent: fm(id).targetPercent, requirements: id })),
    holidays: hol.filter(h => h.from < ms.final100),
    roles: [
      { code: 'ARCH', role: 'Architect', firm: firm(0), document: 'MTL-AQC-ARCH.rvt', from: null },
      { code: 'STRUCT', role: 'Structural engineer', firm: firm(1), document: 'MTL-AQC-STRUCT.rvt', from: null },
      { code: 'MEP', role: 'MEP engineer', firm: firm(2), document: 'MTL-AQC-MEP.rvt', from: null },
      { code: 'CIVIL', role: 'Civil engineer', firm: firm(3), document: 'MTL-AQC-CIVIL.rvt', from: '2027-03-05' },
    ],
    escalation: [
      'Recovery plan within 10 working days, reviewed at the next BIM meeting (draft City BIM requirements, clause B-8)',
      "Written notice from the City's project manager under the professional services agreement, kept for the firm's performance evaluation",
      "Milestone not accepted: the milestone's fee payment is held until the gap is closed (draft City BIM requirements, clause B-8)",
    ] },
  model: { server: 'VIM Server or any checker (simulated)', project: 'Montréal aquatic centre (simulation)', source: 'MTL-AQC-FEDERATED.vim',
    schedule: 'Each firm exports its Revit model with the OpenBepSync add-in every Friday; the City checks the federated model the same day.', cadenceDays: 7 },
  valueChecks: valueChecks({ fire: ['MEP'], rooms: ['MEP'], coordination: ['ARCH', 'STRUCT', 'MEP'], identity: ['MEP'] }),
  rules: RULES,
};

// Construction: the contractor and its two main trades, every two weeks, from the start of work to handover.
// The payment milestones follow CCAG 5.1.6.3 (field survey at 25, 50 and 75 % progress payments); their dates and
// targets come from the contract's payment schedule (simulated). The Builder has no field for them yet.
const construction = {
  example: true, note: NOTE,
  plan: { name: 'Simulation: Montréal borough aquatic centre, construction and handover', owner: PLAN.project.owner, delivery: 'Design-bid-build (CCAG April 2026 with BIM special clauses)',
    goals: GOALS,
    milestones: [
      { id: 'pay25', name: 'Progress payment at 25 %: record model updated', date: '2029-01-26', targetPercent: 60, requirements: 'handover' },
      { id: 'pay50', name: 'Progress payment at 50 %: record model updated', date: '2029-06-29', targetPercent: 75, requirements: 'handover' },
      { id: 'pay75', name: 'Progress payment at 75 %: record model updated', date: '2029-11-30', targetPercent: 90, requirements: 'handover' },
      { id: 'subst', name: 'Provisional acceptance (substantial completion)', date: ms.subst, targetPercent: 98, requirements: 'handover' },
      { id: 'handover', name: fm('handover').name, date: ms.handover, targetPercent: fm('handover').targetPercent, requirements: 'handover' },
    ],
    holidays: hol.filter(h => h.to >= ms.cstart),
    roles: [
      { code: 'CON', role: 'General contractor (architecture, structure, site)', firm: 'General contractor (simulated, named at award)', document: 'MTL-AQC-CON.rvt', from: null },
      { code: 'MECH', role: 'Mechanical and plumbing subcontractor', firm: 'Mechanical subcontractor (simulated)', document: 'MTL-AQC-MECH-SUB.rvt', from: null },
      { code: 'ELEC', role: 'Electrical subcontractor', firm: 'Electrical subcontractor (simulated)', document: 'MTL-AQC-ELEC-SUB.rvt', from: '2028-09-01' },
    ],
    escalation: [
      "Warning from the City's representative at the site meeting, recorded in the minutes",
      'Written correction notice (avis de redressement, CCAG 4.4.4), counted in the performance evaluation',
      'BIM share of the monthly payment withheld until the record model is up to date (proposed special clause, modelled on CCAG 5.1.14.1)',
    ] },
  model: { server: 'VIM Server or any checker (simulated)', project: 'Montréal aquatic centre (simulation)', source: 'MTL-AQC-RECORD.vim',
    schedule: 'The contractor and its trades export their models with the OpenBepSync add-in every second Friday, before each monthly payment request.', cadenceDays: 14 },
  valueChecks: valueChecks({ asset: ['CON'], fire: ['MECH', 'ELEC'], coordination: ['CON', 'MECH', 'ELEC'] }),
  rules: RULES,
};

module.exports = { design, construction, checkFor };
