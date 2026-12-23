# OpenBEP Sync: Revit add-in (v0.1, builds for Revit 2022 to 2027, first run in Revit 2027 pending)

This add-in adds an **OpenBEP** tab to Revit with seven buttons: **Sync parameters**, **Build family library** (see [`library/`](../../library/)), **Clean up families** (see [below](#clean-up-families)), **Replace materials** (see [below](#replace-materials)), **Create views** (see [below](#create-views)), **Set up project** (see [below](#set-up-project)) and **Export snapshot** (see [below](#export-snapshot)). Sync parameters makes a model's shared parameters match the plan written in the BEP Builder.

## What it does

1. **You pick the binding list (CSV)** exported from the BEP Builder (step "Element requirements" › "Download the binding list"). The add-in looks for the OpenBEP shared parameter file (.txt) in the same folder, or asks for it.
2. **It compares the model with the plan** and changes nothing yet. Every shared parameter in the plan falls into one of these:
   - **to add**: not in the model;
   - **to bind to more categories**: in the model, but missing some categories;
   - **already correct**;
   - **skipped**: its GUID isn't in the .txt, or its category doesn't exist in this Revit version.
3. **It flags problems**:
   - **Name conflicts**: a parameter with the same name but a different GUID. This is the classic duplicate that makes data unreadable.
   - **Scope mismatches**: a parameter bound as instance in the model when the plan says type, or the reverse. These are left as they are.
   - **Leftovers**: OpenBEP parameters (`OB_` prefix, or `CA_` from before October 2026) in the model that are no longer in the plan.
   - **File mismatches**: before Revit opens the .txt, the add-in checks it against the binding list. It flags a GUID the list needs that the file lacks, a GUID the file gives another name, and an `OB_`/`CA_` parameter whose GUID isn't the fixed OpenBEP one.

   The binding list can come from any Builder version with project-chosen levels: columns can be in any order, extra columns are ignored, and "Required from LOD" can hold any level ("LOD 351", "450 (custom)") or be blank.
4. **It writes a report** (`OpenBEP-sync-report-<date>.csv`) next to the binding list.
5. **You choose** one of two options:
   - add and bind the missing parameters;
   - also delete the leftover OpenBEP parameters. This asks for confirmation, because their values are deleted too.

   Parameters without the `OB_` or `CA_` prefix are never deleted. Everything happens in one transaction, so one Undo reverses it.

The user's own shared parameter file setting is restored afterwards.

## Clean up families

Keeps in each loadable family only what the plan's approved BIM uses need. A manufacturer family with 48 types and 200 parameters, of which one type is placed and 15 parameters are in the plan, comes out with one type and those 15. Every change is shown first; nothing changes until you press **Run**.

1. Pick the plan's **binding list** (BEP Builder, step Element requirements). It names, per Revit category, every parameter the plan asks (shared and built-in).
2. Optional: your firm's **own parameters** the plan allows (commas). They are kept everywhere.
3. **Read families** opens each model family in the background (closed without saving) and proposes the plan, one line per change:

| Change | When | What Run does |
| --- | --- | --- |
| Delete type | The type is placed nowhere | Deletes it in the family, and the leftover project type after reload |
| Remove | A family or shared parameter the plan doesn't ask, driving no geometry | Removes it; formulas that read it are removed too and their parameters keep their values |
| Make static | Not in the plan, drives the shape, and has one value across the types still used | Removes it with a used type current, so the shape stays at that size |
| Empty | Cost, URL, Manufacturer or Model filled in, when the plan doesn't ask them | Built-in parameters can't be removed, only emptied |
| Keep | In the plan, a fixed-job parameter (Mark, Type Mark, Description, Type Comments, Assembly Code, Keynote, OmniClass), your firm's list, a reporting parameter, or a size that differs between two used types (sofa 1,830 and 2,130 mm: one family, two types, the length stays) | Nothing |
| Skip | In-place families, families Revit won't edit, families placed nowhere (use Purge Unused) | Nothing |

At the top, per family: types and parameters before and after. Lines can be unticked, exported as a plan file (`Kind,Action,Element,Current name,New name,Rule,Note`, the same columns as the Set up project plan) and imported back, so an AI or a BIM manager can write the plan and a person reviews it here.

**Run** saves a copy of each original `.rfa` in `_OpenBEP-originals/<date>` beside the model first, then cleans each family, loads it back with its values and deletes the project types it no longer has (Revit keeps them on reload). A family that fails is left as it was and reported; the others go on. The report and the plan that ran are written in the same folder. Undo works per family until the project is saved; after that, load the originals back.

Defaults follow the December 2026 proposal until Sam decides otherwise: one family with two types rather than two static families; parameters not in the plan removed unless on the firm list; Cost, URL, Manufacturer and Model emptied when the plan doesn't ask them; originals kept.

Not done yet: nested families (cleaned with their host only when they are shared and loaded in the project), system families (walls, floors: their type parameters are project parameters, see Sync parameters), the "send back" report to the manufacturer or designer, and moving a value from a look-alike parameter (`Voltage_V`) to the plan's parameter before removing it.

## Replace materials

A free rebuild of Polynine Studio's *Find and Replace Materials for Revit* (2017 to 2020, no longer sold), using its archived product page and screenshots as the model. It works in a project and in the Family Editor, and brings a model's materials to the OpenBEP names (`OB_<Class>_<Material>_<Detail>`, see [`docs/graphics-and-materials-standard.md`](../../docs/graphics-and-materials-standard.md)).

The window has the same three columns as Polynine's, with the replace list under them:

1. **Tick what to replace** (left). Each material shows how many places use it. Names that aren't OpenBEP names are in dark red. *Show unused* adds the materials nothing uses.
2. **Pick the new material** (middle), or **type a name that doesn't exist yet**: the old material is then renamed, so nothing has to be reassigned. `<By Category>` removes the material, so elements fall back to their category's.
3. **Add to list.** The replace list (bottom) can also be typed in like a spreadsheet, imported or exported as CSV (`Old name,New name`; Polynine's `Existing material,New material` files are read too). An AI or a BIM manager can write the list; a person checks it here before running it.
4. **Elements affected** (right) shows every element, type, object style or family type each line touches. Untick one to leave it alone.
5. **Replace** runs the whole list in one transaction: one Undo reverses it.

The list is checked before anything changes, and each line says what will happen:

- **Replace**: the new name exists; every use moves to it.
- **Rename**: the new name doesn't exist; the old material is renamed. When several old names go to the same new name, the most used one is renamed and the others merge into it.
- **Remove**: the new name is `<By Category>`.
- **Skip**: the old name isn't in the model, a line goes from a name to itself, or an earlier line already moves the same name. Chains are followed (A to B, then B to C, sends A straight to C); a loop skips every line in it.
- A note flags a new name that doesn't follow the OpenBEP rule.

Where it finds and changes materials:

- material parameters of every element and type: built-in (Material, Structural Material), shared and family parameters;
- layers of walls, floors, roofs, ceilings and building pads;
- painted faces (walls, floors and other host elements, parts, and family solids in the Family Editor);
- object styles (a category's or subcategory's material);
- in the Family Editor, the material parameters of every family type.

The same window replaces **appearance, physical and thermal assets** (the *Replace* menu at the top): every material using the old asset is switched to the new one.

*Delete replaced materials left unused* (off by default) deletes each old material that no longer has a use the tool can see.

Not done yet:

- **Materials set directly inside a loaded family's geometry**, without a family parameter, can't be reached from the project (Revit doesn't expose them there). Open the family and run the tool in the Family Editor. Nested families aren't walked yet.
- **Integral wall sweeps** in a wall type's structure are listed but not changed; change them in Edit Structure.
- **Railings' own structure** materials aren't reachable through the Revit API.
- Polynine's "Force integral wall sweeps", eyedropper and paint bucket aren't rebuilt.
- As with any material change in Revit, dimensions hosted on a material's surface pattern can disappear when the new material has a different pattern.

## Create views

A batch view creator in the spirit of Ideate ViewCreator, built around the OpenBEP view rule ([`docs/naming-rules.md`](../../docs/naming-rules.md#views)). Names are never typed: they come from the rule, so every firm using it names views the same way. One window, no wizard:

1. **Top bar:** phase, drawing set (`CON`, `PERMIT`, `WORK`, your own `Z-USER-<NAME>`…), design option, discipline (for templates) and the Title on Sheet language.
2. **Grid:** one row per level (top floor first), one column per plan type (`010-PLAN`, `020-PLAN-EGRESS`, `030-RCP`…). Tick a cell, or click a level or a type to tick its whole row or column. Views that already exist show as grey ticks, so the grid is also a map of what the project has. Levels not named by the OpenBEP rule are in red.
3. **Dependents per scope box:** tick scope boxes named `SB-A`, `SB-B`…; each ticked plan gets a dependent per zone (`N-CON-PLAN-2ND-FLR-A`) cropped to its scope box.
4. **Preview:** every view the run makes, with its name, template, Title on Sheet and status (new, exists, or what stops it). Change a template or a title there, or untick a line.
5. **Create** makes them all in one transaction: one Undo reverses it.

Each new view gets:

- its name, `<PHASE>-<SET>-<TYPE>-<Level>[-OPTn][-Zone]`;
- `OB_View_DrawingSet` and `OB_View_Type`, so it lands in its browser folder at once (run Sync parameters first so the model has them);
- the template `<Discipline>-<TYPE>-<Set>-<scale>` when the model has one (the largest scale when there are several);
- its phase, and when the template doesn't set one, the phase filter from the rule (`Show Previous + Demo` for demolition plans, `Show Complete` in the existing phase, `Show Previous + New` otherwise);
- Title on Sheet in words from the level and type (`Level 2 - Egress plan`, `Niveau 2 - Plan d'évacuation`), so the codes never reach the drawings.

**Save plan** writes the ticks as a view plan (CSV: `Phase,Set,Type,Level,Option,Zone`); **Load plan** reads one back, in the next project or written by an AI. Nothing is made until a person presses Create.

Not done yet: sections, elevations, 3D views per level, drafting views, room and element views, copying a whole set to another phase or set, renaming existing views to the rule (planned for the Set up project audit), placing views on sheets, and setting a design option's visibility (Revit doesn't let add-ins set it; the `-OPTn` name is added, the option is picked by hand).

## Set up project

Checks an existing model's names against the OpenBEP rules ([`docs/naming-rules.md`](../../docs/naming-rules.md)) and proposes a **setup plan**: every rename, browser parameter, deletion or addition that brings the model to the rules. Nothing changes until a person runs it.

At the top, a score per kind: how many levels, views, view templates, phase filters and materials already follow the rules. Below, the plan, one line per change, which can be filtered by kind, edited, unticked, exported to CSV and imported back.

| Kind | What the plan proposes |
| --- | --- |
| Levels | Storeys renamed from their current name: Level 1 or Ground floor to `1ST-FLR`, Level 2 to `2ND-FLR`, Basement 1 to `BSMNT-1`, and the roof to the number after the top floor (`4-ROOF` over a `3RD-FLR`). Old OpenBEP codes (`L02`, `B1`, `RF`) move over the same way. When the name doesn't say, or for a level in between (`1.9-US`), the line is left for a person to type. |
| Views | Plans, ceiling plans, sections, callouts, elevations, 3D and drafting views renamed `<PHASE>-<SET>-<TYPE>-<Level>` with the new level names, and `OB_View_DrawingSet` and `OB_View_Type` filled. The set comes from `OB_View_DrawingSet` if filled, otherwise `CON` for a view placed on a sheet and `WORK` for the rest (Revit's `{3D}` goes to `Z-WIP`); the note says when it was guessed. Dependents take their parent's new name and their scope box zone. A name taken twice gets `-2`. |
| View templates | Names that don't follow `<Discipline>-<TYPE>-<Set>-<scale>` are listed for a person to rename. |
| Phase filters | `Show New`, `Show Demo + New` and `Show Previous Phase` deleted (views using them move to `Show Previous + New`), `Show Existing` added. |
| Materials | Counted; fixed with Replace materials, which shows every element each change touches. |

**Run** applies the ticked lines in one transaction (renames in two passes, so names can swap): one Undo reverses it.

The plan file (`Kind,Action,Element,Current name,New name,Rule,Note`; actions Rename, Fill, Create, Delete, Check) is the one an AI or MCP writes: it reads the model, writes the plan, and a person reviews it here. A line finds its element by id, or by kind and current name when the id is empty or from another model.

Not done yet: writing the OpenBEP setup into a new project or a firm's template (phases, browser organization, the `Z-` filter, closed lists of lines and text), sheets, worksets, view filters, scope boxes, rooms, and a `.rte` template file.

## Export snapshot

Writes what the model holds for each value the plan asks, as one small JSON file, so the owner can follow the plan over time on the [compliance dashboard](https://openbep.com/compliance/): firm by firm, value by value, down to the single element. The add-in reads the model and writes the file; it changes nothing and decides nothing. The check runs outside Revit with the plan's own rules (`compliance/tools/snapshots_to_series.js`), or on any platform that reads the same files (VIM Server or another). Specification: [`docs/continuous-check.md`](../docs/continuous-check.md); file format: [`compliance/SNAPSHOT.md`](../../compliance/SNAPSHOT.md).

1. Pick the plan's **requirement file** (BEP Builder, step Element requirements), the **folder** the snapshots go to (the plan names it, usually in the CDE) and this model's **role code** (ARCH, STRUCT, MEP...).
2. **Export now** writes `<model>__<yyyy-MM-ddTHHmm>__<ROLE>.snapshot.json` and says how many elements of each category it read.
3. To see it: drop the file on [openbep.com/compliance/check/](https://openbep.com/compliance/check/) with the plan open in the BEP Builder (or its requirement file). It opens on the compliance dashboard and the model page, in the browser, with nothing uploaded. A .vim of the same model, exported with VIM's Revit exporter, works there too and adds the 3D view.
4. Optional: **export after each sync with central** or **after each save**, at most once every N minutes (60 by default). Automatic exports never show a dialog; they write one line each in `openbep-snapshot.log` in the same folder.

The settings are saved beside the central model (`<model>.openbep-snapshot.json`), so the whole team shares them, or in `%AppData%\OpenBEP` when that folder can't be written.

What it reads, following the requirement file (the same read plan as `compliance/tools/read_plan.js`; `OpenBepSync.Tests` checks the two give the same file):

- every element of each Revit category the plan names, with its id, category and category id (`OST_Doors`, so French Revit reads the same), family, type, level, workset and main material;
- each value the plan asks of its element type at any milestone: the instance parameter first, then the type's (`OB_` parameters also under their old `CA_` name). Built-in parameters are written under the English name the plan uses, also in French Revit;
- model facts for the plan's model rules: warnings and identical instances, levels, grids, worksets, 3D views, in-place families and imported CAD.

No user names, machine names or edit history are written.

Not done yet: a scheduled export (every Friday at 15:00) without anyone pressing a button, linked models (export each from its own session), and a test on a real French model.

## Build

Requires Windows, Revit 2022 or later, and the .NET SDK 10 (for Revit 2027) or 8 (for older versions).

```
dotnet build -c Release -p:RevitVersion=2027
```

- Revit 2027 builds for .NET 10, Revit 2025 and 2026 for .NET 8, Revit 2022 to 2024 for .NET Framework 4.8.
- The few API names that changed between versions are in `RevitCompat.cs`: `ElementId.IntegerValue` was removed in 2026 (the add-in uses `Value`, from 2024), and the Assembly Code parameter was renamed `UNIFORMAT_CODE` to `ASSEMBLY_CODE` in 2026. In Revit 2027 the autotest imports the IFC property set file into the model before export, because 2027 ignores the file named in the export options; give it the 2027 file ([`shared-parameters/OpenBEP_IFC_PropertySets_Revit2027_v0.1.txt`](../../shared-parameters/OpenBEP_IFC_PropertySets_Revit2027_v0.1.txt)), as 2027 reserves set names that start with `Pset`.
- Compile check without Revit (CI runs it for 2022, 2025 and 2027): `dotnet build revit-addin/OpenBepSync.CompileCheck -p:RevitVersion=2027`.
- Built for Revit 2022 (`-p:RevitVersion=2022`) on 2026-10-20 with the .NET SDK 9: no source changes, 0 warnings.
- `RevitAPI.dll` and `RevitAPIUI.dll` are referenced from `C:\Program Files\Autodesk\Revit <version>`.

### Offline tests (no Revit needed)

The binding list and shared parameter file reading, the `OB_`/`CA_` prefix rule, the fixed-GUID rule and the replace list rules (replace, rename, merge, chains, loops, OpenBEP names) the setup rules (level and view names proposed from current ones, rule names parsed, unique names, the setup plan file) and the view naming rules (names, phase codes, templates, titles, the view plan file, and that the view types and drawing sets match `docs/naming-rules.md`) are tested without Revit, against Builder v0.37 exports (school, rail, a project with custom levels) and a hand-made list with loose LOD values, in `OpenBepSync.Tests/fixtures`. From the repository root:

```
dotnet test revit-addin/OpenBepSync.Tests
```

## Install (per user, no admin rights)

1. Copy `OpenBepSync.addin` to `%APPDATA%\Autodesk\Revit\Addins\<version>\`. (For all users from Revit 2027 on, the folder is `C:\Program Files\Autodesk\Revit\Addins\<version>\`; Revit 2027 no longer reads `ProgramData`.)
2. Copy the build output (`OpenBepSync.dll`) to `%APPDATA%\Autodesk\Revit\Addins\<version>\OpenBepSync\`.
3. Restart Revit. Revit asks once whether to load the add-in.

## Files

| File | Role |
|---|---|
| `App.cs` | Adds the ribbon tab and its six buttons, and hooks the automatic snapshot export. |
| `LibraryCommand.cs` | Builds the families in `library/families.csv` from Revit's metric templates, with types and OpenBEP shared parameters. |
| `AutoTest.cs` | Developer test, off unless `%AppData%\OpenBEP\autotest.json` exists (see below). |
| `SyncCommand.cs` | Dry run, report, choice, then one transaction that adds, binds or deletes. |
| `BindingList.cs` | Reads the BEP Builder's binding list and merges rows by GUID. |
| `SharedParameterFile.cs` | Reads a shared parameter file without Revit; the OpenBEP prefix and GUID rules. |
| `MaterialsCommand.cs` | Opens the Replace materials window. |
| `MaterialsWindow.cs` | The window: three lists, the replace list, import, export and the run. |
| `MaterialIndex.cs` | Finds every use of each material (or asset) and changes them; the same walk does both, so the preview is what changes. |
| `MaterialRules.cs` | Reads and writes replace lists and decides what each line does; no Revit needed. |
| `CreateViewsCommand.cs` | Opens the Create views window. |
| `CreateViewsWindow.cs` | The window: the level × view type grid, scope boxes, the preview, view plan files and the run. |
| `ViewCreator.cs` | Previews and makes the views: name, phase, template, phase filter, browser parameters, title, dependents. |
| `SetupCommand.cs` | Opens the Set up project window. |
| `SetupWindow.cs` | The window: scores, the plan to review, import, export and the run. |
| `ProjectAudit.cs` | Checks levels, views, templates, phase filters and materials and applies the plan. |
| `SetupRules.cs` | Proposes level and view names, reads and writes the setup plan; no Revit needed. |
| `ViewNaming.cs` | The OpenBEP view rule in code: sets, types, names, templates, titles, the view plan file; no Revit needed. |
| `CleanupCommand.cs` | Opens the Clean up families window. |
| `CleanupWindow.cs` | The window: binding list, firm list, the plan to review, import, export and the run. |
| `FamilyCleanup.cs` | Reads every model family (types placed, parameters, what drives the shape) and applies the plan, with backups. |
| `CleanupRules.cs` | Decides each family's plan from the binding list; reads and writes the plan file; no Revit needed. |
| `SnapshotCommand.cs` | Opens the Export snapshot window; the automatic export after save or sync. |
| `SnapshotWindow.cs` | The window: requirement file, folder, role code, automatic export, Export now. |
| `SnapshotWriter.cs` | Reads the model into a snapshot by the read plan: elements, values, model facts. |
| `SnapshotReadPlan.cs` | Works out from the requirement file what to read per category (port of `compliance/tools/read_plan.js`); no Revit needed. |
| `SnapshotFile.cs` | The snapshot file, its name and the export settings; no Revit needed. |
| `Json.cs` | A small JSON reader and writer, so the add-in needs no extra DLL in Revit 2022 to 2024. |
| `OpenBepSync.csproj` | Build file; set `RevitVersion`. |
| `OpenBepSync.addin` | Revit manifest. |

## Developer test (automatic run)

For developers only; nothing happens unless `%AppData%\OpenBEP\autotest.json` exists. When it does, on Revit's first idle moment the add-in:

1. builds the library from `familiesCsv` with no dialogs, and logs each family's category, hosting and solid size per type;
2. creates a project from `DefaultMetric.rte` (or `template`), saves it in `out`, places the showroom and exports PNGs of the 3D view and the plan;
3. runs Sync parameters on `bindings` (dry run, apply, second dry run);
4. if `ifcPsets` is set: fills empty OpenBEP `OB_` parameters, and empty Type Mark, Mark, Manufacturer, Model and Description, with unique test values (warnings deleted, so a duplicate-mark warning cannot roll the fill back) and exports `OpenBEP-autotest.ifc` (IFC4, base quantities, common property sets, plus the user-defined property set file from [`shared-parameters/`](../../shared-parameters/)); check it with `test/check_ifc.py model.ifc plan.ids` (ifcopenshell and ifctester) against the IDS downloaded from the BEP Builder;
5. makes plans, egress plans and ceiling plans for every storey with Create views (and dependents if the model has scope boxes), logs each view's phase, phase filter, browser parameters and title, and checks a second preview finds them all;
6. tests Replace materials without its window: renames the most used material to `OB_Test_Renamed`, merges the second into the third, logs the use counts before and after, rolls it all back, lists the assets and round-trips a replace list CSV;
7. runs Set up project: audits, applies the whole plan, logs each line, and audits again to show what is left;
8. if `requirements` is set: exports a snapshot (role ARCH) into `out` as `snapshot-1.json`, logs the elements and values per category, then sets one door's Mark to `TBD`, writes `snapshot-2.json` and rolls the change back; check them with `node compliance/tools/snapshots_to_series.js`;
9. if `bindings` is set: on the OpenBEP door family, deletes the placed doors of all but one type, adds a `Test_Junk` text parameter, runs Clean up families on it (originals in `out/originals`), and logs the plan, the run and the family read again (one type left, `Test_Junk` gone);
10. saves the project, writes `autotest.log` and `autotest-done.txt` in `out`, and closes Revit (unless `"exit": "no"`).

While the test runs, every Revit dialog is answered automatically ("save?" questions with No) and logged. Before and after the run, dialogs are only logged and left for a person to answer, since they may be about someone else's model. If Revit already has a document open when the test would start, it does not run at all (log line `NOT RUN`) and leaves Revit open. Start Revit with nothing open, and never close a Revit you did not start.

```json
{ "familiesCsv": "C:\\path\\openbep\\library\\families.csv",
  "bindings": "C:\\path\\openbep\\revit-addin\\OpenBepSync\\test\\OpenBEP-parameter-bindings-school-example.csv",
  "ifcPsets": "C:\\path\\openbep\\shared-parameters\\OpenBEP_IFC_PropertySets_v0.1.txt",
  "requirements": "C:\\path\\openbep\\revit-addin\\OpenBepSync\\test\\OpenBEP-requirements-school-example.json",
  "out": "C:\\temp\\openbep-autotest" }
```

Delete `autotest.json` afterwards, or Revit runs the test at every start.

Revit asks again about an unsigned add-in each time the DLL changes. For a rebuild-and-test loop, point the `.addin` at a small fixed loader DLL that reads a build path from a text file and loads it with `Assembly.LoadFrom`, so "Always Load" is clicked once, on the loader only. The released add-in stays a single DLL.

## Not done yet

- **Not run yet.** It builds and installs for Revit 2022; the first sync should be on a copy of a model, with the files in [`test/`](test/).
- **Parameter group.** All parameters go in Revit's "Data" group (`GroupTypeId.Data`). The OpenBEP groups only exist in the .txt.
- **MCP tool.** The same sync logic can later be exposed as a tool on a Revit MCP server, as Sam chose: add-in first, MCP after.
