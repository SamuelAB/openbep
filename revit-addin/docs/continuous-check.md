# Continuous check: exporting a snapshot from Revit at every save or sync

Status: steps 1 to 4 built (Export snapshot button, December 2026); first run in Revit pending. Scheduled export not built yet. User guide in [`OpenBepSync/README.md`](../OpenBepSync/README.md#export-snapshot).

Goal: every time a firm exports its model (by hand, on save, on sync with central, or on a schedule), the owner can
compare what is in the model with what the plan asked for at that date, firm by firm, down to the single element.
The add-in only reads the model and writes a file. The check itself runs outside Revit, with the plan's own rules
(`compliance/tools/snapshots_to_series.js`), or on any checking platform that reads the same files.

The file format, which values to read and how they are counted are in [`compliance/SNAPSHOT.md`](../../compliance/SNAPSHOT.md).
A full worked example, a simulated City of Montréal project from first model to handover, is on
[openbep.com/montreal/](https://openbep.com/montreal/).

## What to build in OpenBepSync

### 1. Read the requirement file (pure C#, tested offline)

- `RequirementFile.cs`: loads `openbep-requirements` 1.6 (the file the BEP Builder exports at step 6). Keeps
  `plan.name`, `plan.fingerprint`, `elementTypes` (id, on, categoryNames, revitCategories, revitWhere,
  requirements with id, revitParameter, revitParameters, columnNames, scope), `requirementGroups`, `tableRule.split`.
- `SnapshotReadPlan.cs`: from that file, for each Revit category, the element types it can land on and the parameter
  names to read, by the rules in SNAPSHOT.md ("Which values to write").
- Test: `OpenBepSync.Tests/SnapshotReadPlanTests.cs` loads `OpenBepSync/test/OpenBEP-requirements-*.json` and
  compares with `OpenBepSync/test/snapshot-read-plan-montreal.json`, which `compliance/tools/read_plan.js` writes
  from the same requirement file. Same categories, same element types, same parameter names, same look-ups.
  This runs on `dotnet test` without Revit, like the existing parsing tests.

### 2. Read the model (Revit API)

`SnapshotWriter.cs`, one pass per document:

- Collect elements with one `FilteredElementCollector` per category of the read plan
  (`OfCategory(BuiltInCategory.X).WhereElementIsNotElementType()`), never one collector per parameter.
- For each element: `Id`, `UniqueId`, `Category.Name`, family and type name (`ElementType` via `GetTypeId()`),
  level (`LevelId`, else the level parameter of the category; "" when none), workset name (`WorksetTable`),
  the main material (`GetMaterialIds(false)` first, by name; leave the key out for categories without materials).
- For each parameter name of its category: `LookupParameter(name)` on the instance, then on the type. Shared
  parameters: accept both `OB_` and the old `CA_` prefix, as the Sync command does. Write `AsValueString()` for
  measures (so units are as the project shows them), `AsString()` for text, `Yes`/`No` for yes/no, the element
  name for element ids. A parameter the element does not have: no key. An empty one: "". Numbers are written the
  way the project's units show them; the checker only asks whether a value is real, so the decimal comma of a French
  project is fine.
- Category: write `category` (the shown name) and `categoryId` (`Category.BuiltInCategory`, for example `OST_Doors`).
  Built-in parameters: find them by `BuiltInParameter` and write them under the English name the requirement file
  uses, so a model in French Revit gives the same keys (Revit shows "Indice de résistance au feu", the file says
  "Fire Rating").
- Look-ups (requirements with no single Revit name): the first parameter of the element or its type whose normalized
  name is in the list, written under its own name.
- Model facts: `doc.GetWarnings()` count and the element ids of the identical-instance warnings (failure definition
  `BuiltInFailures.OverlapFailures.DuplicateInstances`), levels (name, elevation in
  mm), grids (name, end points in mm), user worksets, 3D view names, in-place family count, imported CAD instances
  (`ImportInstance` with `IsLinked == false`).
- Read type parameters once per type and reuse them (a model has thousands of elements and a few hundred types).

### 3. When to export

- Button "Export snapshot" on the OpenBEP tab: asks once for the requirement file and the folder, remembers both
  per project (in the model's extensible storage or a small JSON next to the central model).
- Optional, set per project by the BIM manager: export after `DocumentSynchronizedWithCentral` and after
  `DocumentSaved`, at most once every N minutes (default 60). Never during a sync itself, never a dialog.
- A scheduled export (for example every Friday at 15:00) is the plan's normal cadence; firms that sync many times a
  day do not flood the folder.

### 4. Where the file goes

- File name: `<document title>__<yyyy-MM-ddTHHmm>__<role>.snapshot.json`, in the project's CDE folder that the plan
  names (for Montréal: the City's Microsoft 365 project site, folder "Work in progress / model exports").
- One file per document per export. Files are small (about 1 MB per 10,000 elements) and compress well.
- The check runs where the files are: on the owner's side, with `node compliance/tools/snapshots_to_series.js`, or in
  VIM Server or another platform that reads the format.

### 5. Speed

- Target: under 30 seconds for a 20,000-element model on a normal workstation. Measure it in the autotest loop.
- If an automatic export takes longer than the limit set by the BIM manager, skip it and write one line in the log.

### 6. Privacy

- A snapshot holds element data only: no user names, no machine names, no edit history. `exported` is the time of
  the export, not of each change.
- Revit's own `Edited by` and element history are not read. Who-did-what tracking needs the firm's written consent and
  is out of scope here.
- The file is project information under the plan's security rules (CDE access, retention, the City's information
  management rules where they apply).

## How to test it, step by step

1. Offline: `SnapshotReadPlanTests` (step 1) on the Montréal and school requirement files.
2. In Revit, the autotest loop: open the school test model, export a snapshot with the school requirement file, then
   run `node compliance/tools/snapshots_to_series.js` on it. The percentages per element type must equal the Builder's
   "Check a model now" on a schedule exported from the same model (same plan, same milestone).
3. Change one door's Mark (an instance value) to `TBD`, export again: the series must show one value broken, and the
   element file must show that door yellow or red. (Fire Rating is a type value on most door families: changing it
   breaks every door of the type, which is a good second test.)
4. Turn on automatic export on sync; sync twice within the interval: one file only.

## Open points for the Revit side

- French Revit: the checker already matches `categoryId` against `revitCategories[].id`; still to test on a real
  French model, with Sam.
- Linked models: export each document from its own session; the checker federates by role.
- Rooms and spaces: `Area` and `Number` are instance values; unplaced and redundant rooms should be written with an
  empty level so the level rule sees them.
