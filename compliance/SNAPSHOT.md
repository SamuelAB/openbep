# Model snapshots: from a Revit export to the compliance dashboard

OpenBEP writes the plan. The [compliance pages](./) show how a project follows it over time. This file defines the
missing middle: what a Revit add-in writes at each export, and how those exports become a series file with no
judgment calls. It closes, on OpenBEP's own path, the six upstream gaps listed at the end of [FORMAT.md](FORMAT.md).

```
Revit model ──(OpenBepSync, each export)──> snapshot (openbep-model-snapshot 0.1, one per Revit document)
requirement file (openbep-requirements 1.6, from the BEP Builder) ─┐
series header (openbep-series-header 0.1, goals, dates, roles) ────┼─> compliance/tools/snapshots_to_series.js
snapshots of every export ──────────────────────────────────────────┘        ├─> series (openbep-compliance-series 0.6) -> /compliance/
                                                                              └─> element file (openbep-compliance-elements 0.1) -> /compliance/model/
```

- The add-in only reads the model and writes a file. It decides nothing.
- `compliance/tools/reqeval.js` decides, for every element and every required value, whether the value meets the
  plan, with the requirement file's own rules. `compliance/test/test_reqeval.js` proves its percentages equal the
  reference evaluator, which is itself proven equal to the BEP Builder's check (`translations/tools/reqfile_parity.js`).
- A checking platform (VIM Server or any other) can do the same job with its own engine. These files are the contract.
- Worked example: the Montreal simulation (`montreal/tools/simulate.js`) invents Revit exports for a whole project and
  runs them through this path. A real snapshot shape is in `montreal/data/sample-snapshot-STRUCT.json`.

## Two ways out of Revit, one check

A firm sends either file; both become the same snapshot and are checked the same way.

- **OpenBepSync's Export snapshot** writes the snapshot itself (`revit-addin/OpenBepSync/README.md#export-snapshot`).
- **A .vim file** exported with VIM's Revit exporter. `compliance/tools/vim_snapshot.js` reads the parameters the .vim
  carries with VIM's own open reader ([vim-format](https://www.npmjs.com/package/vim-format), MIT) and the same read
  plan as the add-in (`compliance/tools/read_plan.js`), and writes one snapshot per Revit document in the file (a .vim
  can hold linked models). What a .vim cannot tell is left out and named in `source.notMeasured`: whether a CAD file
  was imported or linked. Values are written as Revit shows them (a .vim stores `raw|shown` for numbers and yes/no).

[openbep.com/compliance/check/](https://openbep.com/compliance/check/) does the whole path in the browser: it takes
the plan open in the BEP Builder (or its requirement file) and any mix of .vim and snapshot files, builds the series
header from the plan (`compliance/tools/auto_header.js`), runs `snapshots_to_series.js`, and opens the dashboard and
the model page (`?local=1`, kept in the browser's IndexedDB, with the .vim for the 3D view). No file is uploaded.
Tested by `compliance/test/test_check.js`.

## Snapshot: `openbep-model-snapshot` 0.1 (draft)

One file per Revit document per export.

```
format            "openbep-model-snapshot"
formatVersion     "0.1"
example           optional: true when the data is invented
document          title (the .rvt name), role (the role code in the plan: ARCH, STRUCT, MEP...),
                  workshared (true/false), revitVersion
plan              name and fingerprint of the requirement file the add-in read (so a result names its plan)
exported          ISO date and time of the export
trigger           "manual" | "sync" | "save" | "scheduled"
addin             name and version of the writer
model             facts about the whole model, used by the model rules:
  warnings          number of Revit warnings
  identicalInstances  element ids that Revit reports as identical instances in the same place
  levels[]          { name, elevation } in mm
  grids[]           { name, line: [x1, y1, x2, y2] } in mm
  worksets[]        user workset names
  views3d[]         names of the 3D views
  inPlaceFamilies   number of in-place families
  importedCad       number of imported (not linked) CAD instances
rooms             optional, only when the requirement file has requiredRooms (a .vim gives it; the add-in does not write it yet):
  list[]            { id, name (without the number), number, level, area in m2 or null, contents: { element type: how many } }
  contents          { element type: { total, inRoom } }: how many the document holds, and how many of them say their room
elements[]        one per model element of a category that any element type of the plan names:
  id              Revit element id (with document title, the key that matches an element between exports)
  uniqueId        Revit UniqueId
  category        Revit category name as Revit shows it (Doors, Walls, Mechanical Equipment)
  categoryId      the BuiltInCategory (OST_Doors). Write it always: the script matches the category on it first, so
                  a model made in French Revit (Portes) is read the same way as one made in English
  family, type    family and type names
  level           the element's level name; "" when it has none; leave the key out for elements that never have one
  organizedLevel  optional: the level the element belongs to after the levels were organized in another tool. The
                  element lists group by it when it is there. The model rules still read `level`, the model's own
  workset         workset name
  material        the element's main material name; leave the key out for categories without materials
  values          { Revit parameter name: value as Revit shows it }
```

Which values to write, for each element, from the requirement file:

1. Find the element type: the first one, in file order, whose `categoryNames` include the normalized category
   (walls are placed by `revitWhere`, see `tableRule.split`; write `Function` for walls and the family name as
   `family`, and `Structural Usage` and `Structural Material Class` where the element has them).
2. For each requirement that element type asks at any milestone, and each requirement of a `requirementGroups`
   entry that applies to it, write the value of:
   - each name in `revitParameters`, when there is such a list;
   - else `revitParameter`, the instance parameter first, then the type parameter. When `revitParameter` is a
     description of several look-alikes (its normalized form is not in `columnNames`, for example
     "Material / Structural Material / compound structure"), read its first name ("Material");
   - else, when `revitParameter` is null (the file says why in `notCheckable`), the first instance or type
     parameter whose normalized name is in `columnNames`, written under its own name.
   In a Revit that is not in English the parameter names Revit shows are translated. Write built-in parameters
   under the English name the requirement file uses (look them up by `BuiltInParameter`, not by the shown name);
   OB_ shared parameters have the same name in every language.
3. Write the value as text, the way Revit shows it (`AsValueString()` for measures, the text for strings, `Yes`/`No`
   for yes/no). Write nothing for a parameter the element does not have; write "" for one that is empty. Never
   write a value the model does not hold.

Normalized means: lowercase, spaces, underscores and hyphens removed, everything from the first "(" dropped
(the requirement file's `tableRule.normalize`).

The snapshot holds element data, not people. It names no user. A firm that wants who-changed-what keeps that in its
own systems (see `revit-addin/docs/continuous-check.md`, privacy).

## Series header: `openbep-series-header` 0.1 (draft)

What the requirement file does not carry yet. Today it is a small file per project; the BEP Builder can export it
later (it has every field already: goals, roles and firms, milestone dates, holidays).

```
example, note     optional
plan
  name, owner, delivery
  goals[]         { id, name, uses[] }
  milestones[]    { id, name, date, targetPercent, requirements }   requirements = the requirement file's
                  milestone whose required values apply (several dated milestones may use the same one)
  holidays[]      { name, from, to }
  roles[]         { code, role, firm, document, from }
  escalation[]    the plan's steps when a firm misses milestones in a row
model             { server, project, source, schedule, cadenceDays }
valueChecks[]     { id, goal, label, icon, help, usedBy, requirements[] }   every requirement the file asks must be
                  in exactly one check; the script stops and lists any that is not
rules[]           { id (the modelRules kind), goal, label, icon, help, usedBy }   words and goal per model rule
```

## What the script counts

Per export date (holiday weeks skipped, as the plan says; a model exported in a holiday week is checked with the next
version, and a version marked `notChecked` keeps its models for the next checked one):

- The snapshots of that date, plus, for a role that exported nothing, its previous snapshot (`uploaded: false`).
- One table per Revit category, one row per element, columns named by the values written. A requirement reads its
  own parameter before a look-alike column (an air terminal's neck size before a Width column).
- For every element and every value the plan requires at the milestone in force: real, wrong (something written that
  is not a real value), empty, or none (paired parameters all blank where the file allows none: no insulation).
- `required`, `met`, `wrong` per role and per value check. `valuesFixed`, `valuesBroken`, `newRequired`, `newMet`
  by matching document + element id + requirement with the last checked export of the same role, only when that
  role exported a new model. A value counts as fixed when it was required and not met before, or sits on an element
  added since; a value that only became required at a new milestone and is already filled is not "fixed".
- Model rules switched on in the requirement file, measured from `model` and the elements:
  `unique-value` (elements of one model sharing a value of the listed parameter in a category; each firm numbers its
  own elements), `warnings-max` and
  `no-in-place-families` (the worst single model against the limit), `no-identical-instances`, `one-grid-set` and
  `one-level-set` (same name or same place, per model), `elements-on-level` and `real-material` (% of elements),
  `worksets-named` (listed worksets missing in workshared models), `export-view-present` (models without the named
  3D view), `no-imported-cad`. Each failing count is split by role. A rule with `appliesFrom` passes until that
  milestone is in force. The other kinds (view names, views on sheets, empty project parameters, distance from
  levels, category owned by a model) need data this snapshot version does not carry; they are left out of the series.

Command line:

```
node compliance/tools/snapshots_to_series.js requirements.json header.json versions.json series.json [elements.json]
```

`versions.json` lists the exports: `[{ "created": "2027-09-03T16:00:00-04:00", "snapshots": ["ARCH-0903.json", ...] }]`.
