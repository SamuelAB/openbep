// The open model against a BEP Builder requirement file, and against the building code. Same engines and same counting as the
// online dashboard: values filled out of values asked for, at every milestone.
import { plain, openFile, readTables, readCodeColumns } from "./tables.js";
const pause = () => new Promise((r) => setTimeout(r));
export const CODE_LIMIT = 20000; // building elements. The code rules are for houses and small buildings; this is a size limit of the page, not a rule of the code.

export function readRequirementFile(text) {
  let F; try { F = JSON.parse(text); } catch (e) { return { error: "This file is not a BEP Builder requirement file." }; }
  if (!F || F.format !== "openbep-requirements") return { error: F && (/openbep/.test(String(F.format || F.app || "")) || (F.lod && F.weights)) ? "This is the saved plan or another OpenBEP file, not the requirement file. In the BEP Builder, use Requirement file (JSON) on the last step." : "This file is not a BEP Builder requirement file." };
  if (!/^1\./.test(String(F.formatVersion))) return { error: "This requirement file is a newer format (" + F.formatVersion + ") than this page reads." };
  if (!Array.isArray(F.milestones) || !F.milestones.length || !Array.isArray(F.elementTypes) || !F.elementTypes.length) return { error: "This requirement file asks for nothing: it has no milestones or no element types." };
  const bad = F.milestones.find((m) => typeof m.targetPercent !== "number" || !(m.targetPercent > 0 && m.targetPercent <= 100));
  if (bad) return { error: "The milestone " + (bad.name || bad.id) + " has no target between 1 and 100 %. Set it in the BEP Builder and save the requirement file again." };
  return { F };
}

export async function check({ F, O, W, q, path, fileName, say }) {
  const { norm, elementStates } = window.OpenbepReqeval, { readPlan } = window.OpenbepReadPlan, { snapshotTables, measureRules, ruleList } = window.OpenbepSeries, AH = window.OpenbepAutoHeader, { roomCheck } = window.OpenbepRooms;
  say("Reading the model"); await pause();
  const links = await openFile(q, path);
  const { T, doc, drawn, count } = await readTables(q, F, norm, readPlan, say, links);

  // the model's own levels, or the organized ones when the person opened that file
  const docOf = (e) => (T.bimDocument[e.bimDocumentIndex] || {}).title || "";
  const levels = T.level.filter((l) => T.element[l.elementIndex]).map((l) => ({ index: l.index, element: l.elementIndex, name: T.element[l.elementIndex].name || "", z: l.elevation, doc: docOf(T.element[l.elementIndex]) }));
  const org = window.OrganizedLevels.apply(O, levels, T.element.map((e) => ({ index: e.index, id: val(e.revitId), doc: docOf(e) })));
  const floors = org.floors.map((name) => ({ name }));
  for (const e of T.element) if (org.levelOf.has(e.index)) e.levelIndex = org.levelOf.get(e.index);

  say("Reading parameters"); await pause();
  const snaps = await window.OpenbepVim.vimSnapshots(doc, F, { role: (t) => t || "model", file: fileName, exported: new Date().toISOString() });
  if (!snaps.length) throw plain("This model has none of the element categories the plan names.");
  const roles = snaps.map((s) => ({ code: s.document.role, document: s.document.title }));

  const strings = [""], sid = new Map([["", 0]]), S = (x) => { x = x == null ? "" : String(x); if (!sid.has(x)) { sid.set(x, strings.length); strings.push(x); } return sid.get(x); };
  const els = new Map(), reqs = [], rid = new Map(), nc = {}, sets = [], milestones = [];
  const info = (id) => { for (const t of F.elementTypes) for (const r of t.requirements) if (r.id === id) return r; for (const g of F.requirementGroups || []) for (const r of g.requirements) if (r.id === id) return r; };
  const reqIx = (type, id) => { const t = F.elementTypes.find((t) => t.id === type), r = (t && t.requirements.find((r) => r.id === id)) || info(id);
    const p = (r.revitParameters || [r.revitParameter])[0], k = id + "|" + p;
    if (!rid.has(k)) { rid.set(k, reqs.length); reqs.push({ label: r.label, param: p && /^Material \//.test(p) ? "Structural Material" : p ? p.replace(/ \(names vary.*$/, "").replace(/^Export to IFC As \/.*/, "Export to IFC As") : "" }); }
    return rid.get(k); };
  for (const m of F.milestones) {
    say("Checking " + m.name); await pause();
    const at = new Map(), lod = {}; let met = 0, required = 0;
    for (const { T: tab, who } of snapshotTables(F, snaps)) {
      for (const t of elementStates(F, tab, m.id).types) {
        for (const i of t.idx) { const c = who[i].e.category, L = (lod[c] = lod[c] || []); if (t.lod && !L.includes(t.lod)) L.push(t.lod); }
        for (const r of t.rows) { const rq = info(r.id), names = (rq.revitParameters || [rq.revitParameter, rq.id]).filter(Boolean);
          if (rq.notCheckable) { let n = 0; for (const [, st] of r.states) if (st !== "none") n++; const o = (nc[rq.label] = nc[rq.label] || { label: rq.label, revit: (String(rq.notCheckable).match(/gives "(.*)"\)/) || [])[1] || "", n: {} }); if (n) o.n[m.id] = (o.n[m.id] || 0) + n; continue; }
          for (const [i, st] of r.states) { if (st === "none") continue; const e = who[i].e; els.set(e.id, e); required++; if (st === "real") met++;
            const x = reqIx(t.id, r.id); if (!at.has(e.id)) at.set(e.id, []);
            let v = ""; for (const n of [reqs[x].param, ...names]) if (n && e.values && e.values[n]) { v = e.values[n]; break; }
            at.get(e.id).push([x, st === "real" ? 1 : st === "wrong" ? 2 : 0, S(v)]); } } } }
    const { F: F2, H } = AH.fromFile(F, { roles, milestone: m.id }), res = measureRules(F2, H, snaps, m.id);
    const rules = ruleList(F2, H).map((r) => { const cad = r.id === "no-imported-cad", ws = r.id === "worksets-named" && !snaps.some((s) => s.document.workshared);
      return { label: r.label, value: res[r.id].value, unit: r.unit, limit: r.limitText, pass: cad || ws ? null : res[r.id].pass, why: cad ? "A .vim file does not list imported CAD." : ws ? "This model is not workshared." : "",
        ids: r.id === "no-identical-instances" ? snaps.flatMap((s) => s.model.identicalInstances) : r.id === "elements-on-level" ? snaps.flatMap((s) => s.elements).filter((e) => !e.level).map((e) => e.id) : [] }; });
    sets.push(Object.fromEntries(at));
    milestones.push({ id: m.id, name: m.name, date: m.date || null, lod, target: m.targetPercent, met, required, set: sets.length - 1, rules, ...(F.requiredRooms ? { rooms: withFirms(roomCheck(F, snaps, m.id), W) } : {}) });
  }
  if (!els.size) throw plain("The plan asks nothing of the elements in this model.");

  const code = count > CODE_LIMIT ? { skipped: `These rules are for houses and small buildings, so the check only runs on models of up to ${CODE_LIMIT.toLocaleString("en-CA")} elements. This model has ${count.toLocaleString("en-CA")}.` } : await codeCheck(q, org, fileName, say, links);
  const names = {}, cats = {}, rev = {};
  const inCode = new Set((code.results || []).flatMap((r) => r.ids || [])); // a stair's runs may have no shape of their own
  for (const e of T.element) if (drawn.has(e.index) || els.has(e.index) || inCode.has(e.index)) { rev[e.index] = val(e.revitId); if (!els.has(e.index)) { names[e.index] = e.name || ""; cats[e.index] = (T.category[e.categoryIndex] || {}).name || ""; } }
  return { tables: T, links, plan: F.plan.name, ...(W ? { firms: W.firms } : {}), organized: O ? { missing: org.missing } : null, floors, notChecked: Object.values(nc).filter((o) => Object.keys(o.n).length), reqs, strings, names, cats, rev, milestones, sets, code, linked: snaps.length,
    elements: [...els.values()].map((e) => [e.id, S(e.category), S(e.family), S(e.type), S(e.level), ...(W ? [window.OpenbepFirms.firmOf(W, e)] : [])]) };
}
// who models the rooms, and each thing the plan asks for in them
const withFirms = (R, W) => { if (R && W) { const of = (category) => window.OpenbepFirms.firmOf(W, { category, family: "", type: "" }); R.firm = of("Rooms"); for (const c of Object.values(R.contents || {})) c.firm = of(c.category); } return R; };
const val = (v) => (typeof v === "bigint" ? Number(v) : v);

async function codeCheck(q, org, fileName, say, links) {
  say("Checking the building code"); await pause();
  const cols = await readCodeColumns(q, window.OBCFlex, links);
  cols.elLevel = cols.elLevel.map((l, e) => (org.levelOf.has(e) ? org.levelOf.get(e) : l));
  cols.pEl.forEach((e, i) => { if (org.dropped.has(e) && cols.dName[cols.pDesc[i]] === "Building Story") cols.pVal[i] = "0|No"; });
  const o = await window.OBCFlex.run(cols, fileName, { OBCVim: window.OBCVim, OBCEngine: window.OBCEngine, OBCPresence: window.OBCPresence, OBCQuality: window.OBCQuality, OBCAdvice: window.OBCAdvice, labels: window.OBC_FACTS, data: window.OBC_DATA }), R = o.report;
  const parts = {}, ruleIx = new Map(), rules = [], results = [], catOf = (i) => cols.catName[cols.elCat[i]];
  for (const e of R.elements) { const own = Number(e.id.replace("vim-", "")); parts[e.id] = { label: e.label, kind: e.kind, ids: [...new Set([...(isFinite(own) && e.kind !== "storey" ? [own] : []), ...(o.parsed.parts[e.id] || [])])] }; }
  R.results.forEach((x, n) => { if (x.status === "not-applicable") return;
    if (!ruleIx.has(x.rule)) { ruleIx.set(x.rule, rules.length); rules.push({ title: x.title, plain: x.plain, article: x.source.code + ", " + x.source.provision }); }
    const rail = /guard|handrail|drop/.test([...(x.checks || []).map((c) => c.fact), ...(x.missing || [])].join() + x.rule), el = R.elements.find((e) => e.id === x.element);
    results.push({ ...(el.kind === "stair" && !rail ? { ids: (o.parsed.parts[x.element] || []).filter((i) => catOf(i) !== "Railings") } : {}), r: ruleIx.get(x.rule), e: x.element, s: x.status, c: (x.checks || []).map((c) => [c.fact, c.test, c.required, c.actual, c.unit || "", c.ok ? 1 : 0]), m: x.missing || [], a: o.advice.of[n] }); });
  const facts = {}; for (const x of results) for (const k of [...x.c.map((c) => c[0]), ...x.m]) facts[k] = window.OBC_FACTS[k] || k;
  return { place: R.place.name, rules, results, parts, facts, todo: o.advice.items, warnings: [...o.notes, ...(o.parsed.warnings || [])] };
}
