// Reads the open model's tables through SQL, in the two shapes the engines take.
// doc: what engine/vim_snapshot.js reads (doc.<table>.getAll()). cols: what engine/code-core.js reads.
// Every id handed to the engines is the element INDEX, not the Revit id: linked models repeat Revit ids, and the 3D view speaks indices.
// Flex's tables turn an empty link into 0 (measured live on 1.5.9.1: an element with no level reads as on the first level, one with no
// room as in the first room). The links that may be empty are therefore read from the .vim file itself, where empty is -1.
import { makeSqlReader, openVim, readRows } from "./lib/vf-vim-bfast.js";
const NONE = 4294967295;
const val = (v) => (v === null || v === undefined ? v : typeof v === "bigint" ? Number(v) : v);
const link = (v) => { v = val(v); return v === null || v === undefined || v === NONE ? -1 : Number(v); };
const yes = (v) => v === true || v === 1 || v === "1" || v === "true" || v === "True";

async function rowsOf(q, sql) {
  const t = await q(sql), names = t.columns.map((c) => c.name), get = t.columns.map((c) => c);
  const out = new Array(t.rowCount);
  for (let r = 0; r < t.rowCount; r++) { const o = {}; for (let c = 0; c < names.length; c++) o[names[c]] = /Index$|^index$/.test(names[c]) ? link(get[c].get(r)) : val(get[c].get(r)); out[r] = o; }
  return out;
}
/** rows placed at their own index, so table[i] is row i */
const placed = (rows) => { const out = []; for (const r of rows) out[r.index] = r; for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = { index: i }; return out; };

/** The open .vim file, and its links: { file, read, element, familyInstance, materialInElement } */
export async function openFile(q, path) {
  const read = makeSqlReader(q, path), file = await openVim(read), out = { read, file };
  for (const [k, table, names] of [["element", "Vim.Element", ["Category", "Level", "Workset", "Room", "BimDocument"]], ["familyInstance", "Vim.FamilyInstance", ["Element", "FamilyType", "FromRoom", "ToRoom"]], ["materialInElement", "Vim.MaterialInElement", ["Element", "Material"]]]) {
    const t = file.byName.get(table); out[k] = { n: t ? t.rowCount : 0 }; if (!t) continue;
    const cols = names.map((n) => t.columns.find((c) => c.type === "index" && c.name === n)).filter(Boolean), r = await readRows(read, t, 0, t.rowCount, cols.map((c) => c.raw));
    for (const c of cols) out[k][c.name] = r.cols[c.raw];
  }
  const lt = file.byName.get("Vim.Level"), ec = lt && lt.columns.find((c) => c.name === "Elevation");
  out.elevation = ec ? Array.from((await readRows(read, lt, 0, lt.rowCount, [ec.raw])).cols[ec.raw]) : [];
  // room areas as the file has them, in square feet
  const rt = file.byName.get("Vim.Room"), rc = rt && rt.columns.find((c) => c.name === "Area");
  out.roomArea = rc ? Array.from((await readRows(read, rt, 0, rt.rowCount, [rc.raw])).cols[rc.raw]) : [];
  return out;
}
/** An error whose text is written for the person at the screen; any other error only goes to the console. */
export const plain = (text) => Object.assign(new Error(text), { plain: true });
const sameRows = (a, b, what) => { if (a !== b) throw plain("The open model and its file do not match (" + what + ": " + a + " and " + b + "). Open the model again."); };

export async function readTables(q, plan, norm, readPlan, say, links) {
  const small = { category: "Categories", level: "Levels", workset: "Worksets", bimDocument: "BimDocuments", family: "Families", familyType: "FamilyTypes", material: "Materials", grid: "Grids", view: "Views", warning: "Warnings" };
  const T = {};
  say("Reading the model");
  // level heights as the file has them: Flex's table rounds them
  T.element = placed(await rowsOf(q, 'SELECT "index", id AS revitId, uniqueId, name, familyName, categoryIndex, levelIndex, worksetIndex, bimDocumentIndex FROM Elements ORDER BY "index"'));
  sameRows(T.element.length, links.element.n, "elements");
  for (const e of T.element) { e.id = e.index; if (e.familyName === "<unknown>") e.familyName = ""; for (const k of ["Category", "Level", "Workset", "Room", "BimDocument"]) if (links.element[k]) e[k.toLowerCase().replace("bimdocument", "bimDocument") + "Index"] = links.element[k][e.index]; }
  for (const [k, t] of Object.entries(small)) T[k] = placed(await rowsOf(q, "SELECT * FROM " + t + ' ORDER BY "index"'));
  for (const c of T.category) if (c.builtInCategory && !/^OST_/.test(c.builtInCategory)) c.builtInCategory = "OST_" + c.builtInCategory;
  if (links.elevation.length === T.level.length) T.level.forEach((l, i) => { l.elevation = links.elevation[i]; });
  if (plan.requiredRooms) { T.room = placed(await rowsOf(q, 'SELECT * FROM Rooms ORDER BY "index"')); if (links.roomArea.length === T.room.length) T.room.forEach((r, i) => { r.area = links.roomArea[i]; }); }
  for (const d of T.bimDocument) { d.isWorkshared = yes(d.isWorkshared); d.isLinked = yes(d.isLinked); }
  for (const f of T.family) f.isInPlace = yes(f.isInPlace);
  for (const g of T.grid) for (const k of ["startPoint", "endPoint"]) for (const a of ["x", "y"]) g[k + "_" + a.toUpperCase()] = g[k + "_" + a];
  const F = links.familyInstance; T.familyInstance = (F.Element || []).map((e, i) => ({ elementIndex: e, familyTypeIndex: F.FamilyType ? F.FamilyType[i] : -1 }));
  T.elementInWarning = await rowsOf(q, "SELECT elementIndex, warningIndex FROM ElementWarnings");
  T.materialInElement = await rowsOf(q, 'SELECT "index", volume, isPaint FROM MaterialsInElement ORDER BY "index"');
  sameRows(T.materialInElement.length, links.materialInElement.n, "materials");
  T.materialInElement.forEach((m, i) => { m.isPaint = yes(m.isPaint); m.elementIndex = links.materialInElement.Element[i]; m.materialIndex = links.materialInElement.Material[i]; });
  T.parameterDescriptor = placed(await rowsOf(q, 'SELECT "index", name, storageType FROM ParameterDescriptors ORDER BY "index"'));
  for (const d of T.parameterDescriptor) d.storageType = Number(d.storageType);
  // only the parameters the plan names
  const want = new Set(["typename"]);
  for (const c of readPlan(plan).categories) { c.parameters.forEach((n) => want.add(norm(n))); c.lookups.forEach((l) => l.anyOf.forEach((n) => want.add(norm(n)))); }
  const ids = T.parameterDescriptor.filter((d) => d.name && want.has(norm(d.name))).map((d) => d.index);
  T.parameter = ids.length ? await rowsOf(q, "SELECT elementIndex, parameterDescriptorIndex, value FROM Parameters WHERE parameterDescriptorIndex IN (" + ids.join(",") + ') ORDER BY "index"') : []; // in file order: an element can carry one name twice, and the page must always read the same one
  const drawn = new Set((await rowsOf(q, 'SELECT "index" FROM Elements WHERE faceCount > 0')).map((r) => r.index));
  // what "elements" means everywhere in VIM Flex
  const count = Number((await rowsOf(q, "SELECT count(*) AS n FROM Elements WHERE domain = 'Physical-Visible'"))[0].n);
  const doc = {};
  for (const k of Object.keys(T)) doc[k] = { getAll: async () => T[k] };
  return { T, doc, drawn, count };
}

/** Every table column the building code check reads. */
export async function readCodeColumns(q, OBCFlex, links) {
  const { cols } = await OBCFlex.readColumns(q);
  for (const k of ["elCat", "elLevel", "elRoom", "lvEl", "roomEl", "fiEl", "fiType", "fiFrom", "fiTo", "ftEl", "pEl", "pDesc", "sysEl", "esSys", "esEl"]) cols[k] = cols[k].map((v) => (v === NONE ? -1 : v));
  const E = links.element, F = links.familyInstance;
  Object.assign(cols, { elCat: E.Category, elLevel: E.Level, elRoom: E.Room || cols.elRoom.map(() => -1), fiEl: F.Element || [], fiType: F.FamilyType || [], fiFrom: F.FromRoom || [], fiTo: F.ToRoom || [] });
  cols.elId = cols.elId.map((_, i) => i);
  return cols;
}
