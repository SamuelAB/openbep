# OpenBEP universal Revit parameter list, v0.1 (draft)

One list of Revit parameters that every owner in Canada can ask for, tied to the LODs and BIM uses in the BEP Builder. Each parameter has one name and one fixed GUID. That way, "fire rating" means the same thing on every project and from every firm, and data can be combined across projects.

## What changed (BEP Builder v0.46): fire and acoustic ratings are whole numbers

- **Fire ratings are now numbers of minutes, on shared parameters.** Revit's built-in "Fire Rating" is free text ("45 min", "1 HR", "TBD"), so no tool can compare it. Two new INTEGER type parameters replace it as the requirement:
  - `OB_Element_FireResistanceRating_min` on assemblies: walls, curtain walls, floors and slabs, roofs, columns, beams, structural members, ceilings, stairs, tunnel lining and fire zones.
  - `OB_Closure_FireProtectionRating_min` on closures: doors, windows and dampers.
  - Accepted values: 0, 20, 30, 45, 60, 90, 120, 180 or 240. 0 means "no rating required", so it is a real value here, and a blank always means "not filled in".
  - Every element type that asked for Fire Rating now asks for the minutes parameter from the same LOD and for the same BIM uses. Interior, exterior and curtain walls also ask for it for design review / authoring, which every design-authoring project has.
- **Acoustic ratings are whole numbers from 20 to 80.** `OB_Assembly_STC` replaces the text `OB_Assembly_AcousticRating` where it was asked (walls, curtain walls, floors, doors, windows); `OB_Assembly_ASTC` is asked on interior walls and floors, which separate occupancies; `OB_Floor_IIC` on floors. 0 is not accepted.
- **Optional, off by default:** `OB_Wall_FireRatingHeadJoint_min` and `OB_Wall_FireRatingBaseJoint_min` (the joints at the top and base of a rated wall), `OB_Assembly_FireRatingFromAbove_min` and `OB_Assembly_FireRatingFromBelow_min` (floors, roofs, ceilings), `OB_Assembly_FireRatingFromInside_min` and `OB_Assembly_FireRatingFromOutside_min` (exterior walls, curtain walls). No BIM use asks for them; the owner switches one on per element type in the BEP Builder (Element requirements, "Add a parameter from the OpenBEP list", under "Suggested for this element type").
- **Existing models keep their parameters.** Nothing was deleted or renamed and no GUID changed. Fire Rating, `OB_Damper_FireResistanceRating` and `OB_Assembly_AcousticRating` stay in the list as optional parameters, useful for tags; a plan no longer requires them unless the owner switches them on. A model that only has the old text values shows the new minutes parameters as missing until they are filled in.

## What changed: who may see each element (December 2026)

- **Two new optional parameters on every element type**, off by default, for the shared model of the city ([openbep.com/one-model](https://openbep.com/one-model/)). `OB_Element_ShareAudience` is the widest group allowed to see the element: `PUBLIC`, `RESPONDERS` (fire and police), `AUTHORITY` (city and permit reviewers), `OWNER` (owner, buyer, active renovation team), `TEAM` (project team during the work) or `SECURE` (never exported). `OB_Element_ShareDetail` is how much of it that group gets: `MASS`, `SHAPE` or `SHAPE_DATA`. Blank follows the plan's public layer setting, so a team only tags exceptions. An element is never more open than the room it sits in. French names: `OB_Element_PartageDestinataires`, `OB_Element_PartageDetail`. The public layers built from them live in [SamuelAB/openbep-world](https://github.com/SamuelAB/openbep-world).

## What changed (BEP Builder v0.63): the list is locked, complete, and ready for bSDD

- **Names and GUIDs can no longer change.** [`OpenBEP_Parameters_Lock.csv`](OpenBEP_Parameters_Lock.csv) lists every `OB_` shared parameter with its GUID and data type. A check on every change to the repository (`python3 shared-parameters/freeze.py --check`) fails if one is renamed, deleted or given another GUID or data type. A parameter that is no longer wanted is retired, never removed. The rules, and how to ask for a change, are in [GOVERNANCE.md](GOVERNANCE.md).
- **Every enumerated parameter has its list of accepted values (Builder v0.84).** The 32 enumerated shared parameters carry their coded values in `lod/spec.json` (`vr.allowed`), taken from IFC 4.3 where IFC has a list. The Builder's check, the requirement file (`valueRule.check` `enum`, with `allowed` and an anchored pattern), both IDS files and the bSDD files all read that one list. `OB_Element_MountingType` and `OB_Equipment_DriveType` sit on several element types and take the list of the element type they are on.
- **No more numbers held as text.** Ten text parameters that packed several values or a unit into one string (`OB_CarInsideDimensions` "1600 x 2400 x 2400", `OB_Impedance` "5.75 %") are retired. Twenty typed parameters replace them, one value each (`OB_Elevator_CarWidthClear`, `OB_Elevator_CarDepthClear`, `OB_Elevator_CarHeightClear`, `OB_Transformer_ImpedanceShortCircuit` ...). The lock names the replacements of each retired parameter.
- **The shared parameter file is complete again: 387 parameters in 10 groups (397 since Builder v0.84).** It had fallen behind the LOD specification: the 49 power transmission and substation parameters are now in it.
- **Six new parameters.** `OB_Element_InfoStatus` (`STAMPED`, `CONVERTED` or `UNKNOWN`), `OB_Element_InfoSource`, `OB_Element_StampedBy` and `OB_Element_StampedDate` say, per element, whether its data was approved by its designer or converted from an older model. They are optional on every element type, off by default. `OB_Building_Identifier` and `OB_Site_Identifier` sit on Project Information and hold the identifiers the plan names.
- **bSDD files.** The list is written in the buildingSMART Data Dictionary import format, English and French, in [`bsdd/`](bsdd/). Not uploaded yet.

## Files

| File | What it is |
|---|---|
| `OpenBEP_SharedParameters_v0.1.txt` | A Revit shared parameter file with 439 shared parameters in 10 groups, written by `freeze.py --sync` from the LOD specification and the BEP Builder. `OB_View_DrawingSet` and `OB_View_Type` (group 01) file views by drawing set and view type; see [naming rules](../docs/naming-rules.md). Nineteen were added for the LOD specification (OB_Element_SpecificationSection, OB_Element_EPDReference, OB_Element_ContentRecycled, OB_Element_CarbonEmbodied, and 15 for baggage handling and passenger boarding bridges in group 09 Specialty systems) and are listed in [`lod/spec.json`](../lod/spec.json), not yet in the manifest. Load it in Revit under Manage › Shared Parameters. |
| `OpenBEP_Parameters_Manifest_v0.1.csv` | The full list, one row per parameter and element type. It covers all 409 parameters: 311 shared and 98 Revit built-in. Each row gives the Revit categories, instance or type, the LOD it is required from, the BIM uses that need it, the IFC target, an example value, the placeholder values the checker rejects, and the English and French labels. |
| `gen_sp.py` | The script that writes the .txt and the manifest from the BEP Builder element library (`lb_all.json`, to be added). GUIDs are derived from names, so reruns give the same GUIDs. |
| `OpenBEP_IFC_PropertySets_v0.1.txt` | Revit IFC exporter user-defined property sets, up to Revit 2026 (IFC export › Modify setup › Property Sets). Every shared parameter, and every built-in parameter the manifest names plainly (Type Mark, Manufacturer, Model…), is exported in one property set `OpenBEP` on occurrences, type parameters included, under its Revit name, which is what the BEP Builder's IDS checks. The 112 parameters whose IFC target is a standard IFC4 property are also written into those 67 `Pset_*` sets, on the classes each set applies to. A whole number written into a standard label is written as a Label: `OB_Element_FireResistanceRating_min` and `OB_Closure_FireProtectionRating_min` go to `Pset_*Common.FireRating` of walls, slabs, roofs, columns, beams, members, coverings, stairs, curtain walls, doors and windows. That label holds the number of minutes as Revit writes the parameter, for example `60`, read as 60 min; the property set file maps a parameter's value and cannot add the word "min". Tested in Revit 2020 and 2027 (December 2026). Revit 2020's own exporter skips the lines typed Mass, PlanarForce and LinearForce; there, changing PlanarForce to Pressure and the other two to Real gives the right numbers. Built-in voltages and currents are written as IfcElectricVoltageMeasure and IfcElectricCurrentMeasure; panel and device voltage comes from the family's `Voltage` connector parameter, since the panel's Distribution System is an element id. Regenerate with `gen_ifc_psets.py`. |
| `OpenBEP_IFC_PropertySets_Revit2027_v0.1.txt` | The same `OpenBEP` set for Revit 2027 and later, which stores user-defined sets in the project. Import it once per project (Modify setup › Property Sets › Manage User-defined Property Sets › Import property sets), then export with user defined property sets turned on. It leaves out the `Pset_*` sets, because that window reserves names starting with Pset. Import and export were tested by script in Revit 2027.4 (December 2026): values come out in the units the IFC file declares, and importing a second time replaces the set. The window itself has not been tested; its labels come from the exporter. |
| `OpenBEP_ParametresPartages_FR_v0.1.txt`, `OpenBEP_Parameters_Lock_FR.csv`, `build_fr.py` | The French list for Quebec: 393 French shared parameters, each with its own GUID and the same data type as its English equivalent, plus the 4 whose name is the same in both languages. The French lock names the English parameter each one maps to. See [GOVERNANCE.md](GOVERNANCE.md), French names. |
| `OpenBEP_Parameters_Lock.csv`, `freeze.py` | The lock: every published shared parameter with its GUID, data type, the list version it first appeared in and whether it is active or retired; and the script that checks it, adds new parameters to it and retires old ones. |
| `text-formats.csv` | The exact format of 116 text parameters: the rule, a pattern and an example. Shown on [openbep.com/parameters](https://openbep.com/parameters/). |
| `parameter-regions.csv` | The parameters that only mean something in one region (CA, or CA and US). Every other parameter is the same everywhere. |
| `french-names.csv` | The French names chosen in the subject-first review. |
| [`bsdd/`](bsdd/) | The list in the buildingSMART Data Dictionary import format, English and French, ready to upload. |
| `gen_ifc_psets.py` | Writes that file from the manifest (needs ifcopenshell for the IFC4 property set templates). |

The BEP Builder (v0.24, step "Element requirements") exports the subset each project needs. That subset comes from the chosen BIM uses and target LODs. The export is a .txt file plus a binding list (CSV). The school example gives 153 shared parameters, 65 built-in parameters and 54 element types.

The same step also exports an IDS file (buildingSMART Information Delivery Specification 1.0) so an IFC export can be checked against the plan, plus a property set file for the Revit IFC exporter:

- One IDS specification per element type at its target LOD (handover target, or final design target). Each requirement says which BIM uses need it and from which LOD.
- Each specification targets IFC4 and IFC4X3_ADD2, except rail, road and bridge elements, which exist only in IFC4X3_ADD2.
- OpenBEP shared parameters, and built-in parameters with no standard IFC location, are checked in a property set named `OpenBEP`, under their Revit parameter names. The property set file tells the Revit IFC exporter to write them there.
- Built-in parameters with a standard IFC location are checked there (for example `Qto_SlabBaseQuantities.Depth`); UniFormat codes as a classification; materials as a material.
- Items with no fixed place in IFC (phase status, circuit, connector sizes) are listed in each specification's instructions, to check in Revit.
- Native Revit stays the contract master; the IDS only checks IFC copies. Not yet tested on a real Revit export.

## Requirement file (JSON)

The same step also exports `OpenBEP-requirements-<project>.json` (BEP Builder v0.47). It states, in one file, what the plan asks of every element type at each milestone of "Check a model now", and the rules a model must follow. It states requirements only: OpenBEP does not check models with it. A model checking tool reads it. The school example's file is in [`revit-addin/OpenBepSync/test/`](../revit-addin/OpenBepSync/test/).

`node translations/tools/reqfile_parity.js` proves the file is enough on its own: a small checker that reads only the file gets the same result as the Builder's own check on a test model table, for every milestone, element type and requirement.

Format `openbep-requirements`, version `1.9` (1.9, Builder v0.86: `requiredRooms`, the rooms the building must have; 1.8, Builder v0.85: each milestone has `stage` and `date`, the milestones of stages the plan does not cover are left out, and `plan.lastReleased` names the last released version even when the plan changed since; 1.3 to 1.7 added row conditions, value lists and the public layer; 1.2 had no `when` on requirements; 1.1 had no `requirementGroups`; 1.0 had `revitWhere` as `{parameter, scope, equals}`, a note could appear in `revitCategories` with a null `id`, and `unresolvedSplits` was a list of ids):

| Key | What it holds |
|---|---|
| `plan` | `name`, `fingerprint` (the plan fingerprint), `version` (the released version this plan matches, or null when it changed since), `lastReleased` (`version`, `fingerprint`, `issued` of the last released version, or null when none was released), `listVersion` (OpenBEP parameter list), `builderVersion`, `generated` (ISO date and time). |
| `scoreRule` | How an element type is scored: per requirement, `round(100 × elements with a real value / elements of the type)`; the score is the rounded mean of those; it passes when the score is at least the milestone's `targetPercent`. No requirement scores 100. |
| `placeholders` | `always` (a regular expression, flags `i`): values that are never real, such as `x`, `-`, `tbc`, `n/a`. |
| `tableRule` | How a model table (a Revit schedule export with a Category column) is read: header normalization, which element type a row belongs to, which column a requirement reads. `split` says how rows of category Walls are placed by `revitWhere` when the table has a Function column (see Walls below). |
| `milestones` | Only the stages the plan covers (a plan without Handover and operations has no `handover` milestone). `id`, `name`, `stage` (`prelim`, `final` or `ops`), `date` (the plan's date for that milestone, `YYYY-MM-DD`, or null when not set), `targetPercent`, `lodFrom`: `fixed:200` (always LOD 200), `final` (the element type's final design level) or `handover` (its handover level, else its final design level). |
| `elementTypes` | Every element type of the list, in list order, switched on or not (`on`); the Builder's check reads every type it finds in a model. |
| `unresolvedSplits` | Element types a Revit model cannot tell apart from another type on its own, as `{ id, sharesCategoryWith, reason }`: they share a Revit category with no Revit-side rule (`revitWhere`) to separate them, or their IFC target needs a property value Revit has no certain equivalent for. `reason` says which. |
| `uncovered` | Elements no element type covers, as `{ revitCategory, where, note }` (`where` has the same `all` shape as `revitWhere`). A checker lists them as "not covered by the plan" with their count instead of dropping them. |
| `wallKinds` | How walls are told apart: `kind` (Basic, Curtain, Stacked from the wall's family name Basic Wall, Curtain Wall, Stacked Wall; any other family in Walls is a wall modelled in place, InPlace), `function` (the six values of the wall type's Function), `structural` (Structural Usage Bearing, Shear or Structural combined; Structural = Yes only when the model has no Structural Usage). Structural is a second axis inside interior and exterior walls; structural walls also carry the rows of `requirementGroups` entry `structural_walls` (v0.47). |
| `requirementGroups` | Conditional rows: requirements on some element types that apply only to the elements a Revit condition picks. Today one entry, structural walls (see below). The key is the file's name for them; a person never sees it: on screen and in the BEP draft they are ordinary rows of the element type's list, marked "Structural walls only". |
| `modelRules` | Model-wide rules from the plan's "Model rules" (see below). |
| `requiredRooms` | Only when the plan lists rooms (step Delivery plan, "Required rooms"). `areaUnit` (`m2`), `areaTolerancePercent` (how far under its minimum area a room may be) and `rooms`, one entry per kind of room and level: `id`, `number` (or null), `name`, `level` (the level's name in the model, or null for any), `count`, `areaMin` (or null) and `contains`, a list of `{ elementType, min, from }`: at least `min` elements of that type in the room, from milestone `from` on. A checker matches a room by `number` when it has one and `count` is 1, else by `name` and `level`, ignoring case. A model that does not say which room an element is in, or a room's area, is reported as not checked, never as failing. `compliance/tools/room_check.js` does this. |

Each element type has `id`, `name`, `on`, `revitCategories` (`name`, `id` as `OST_` name), `categoryNames` (the normalized names a Category cell must equal: each Revit category and the type's own name), `ifc` (`class`, `predefinedType`, `only4x3`, `where` as [property set, property, value]), `revitWhere` (see Walls below; null when no Revit-side rule is certain), `categoryNotes` (text from the list's category column that names no Revit category, such as "Curtain walls are separate (B2020)"), `lod` (level per milestone; empty when the type has no numeric level), `requiredAt` (requirement ids per milestone, exactly what the Builder's check asks), and `requirements`.

Each requirement has `id` (the OpenBEP parameter id, or `owner:<name>` for a parameter the owner added), `kind` (`parameter`, `material`, `classification`, `mark`, `description`, `typeName` or `ifcClass`: where an IFC checker finds the value; a table checker reads all kinds from a column), `label`, `revitParameter` (built-in name when built-in), `guid` (null for built-in), `shared`, `bindable` (in the shared parameter file or binding list), `scope`, `dataType`, `ifcType`, `fromLod`, `neededFor` (BIM uses), `placeholders` (values that count as empty, ignoring case), `valueRule`, `example`, `ifcTarget`, `ownerAddition`, `columnNames` (normalized column headers that hold the value) and, from 1.3, an optional `when` (see Concrete only below) and an optional `revitParameters` (the Revit parameters, all required, when one plan entry needs two; `revitParameter` is then the first; see IDS for Revit, Revit names).

A value is real when, trimmed, it is not empty, is not one of the requirement's `placeholders`, does not match `placeholders.always`, and matches `valueRule.pattern` (ignoring case, anywhere in the value). Enumerated parameters (`check` `enum`) carry `allowed`, the coded values, compared ignoring case. Whole-number ratings (`check` `integer`) also carry `allowed` (the list of accepted values) or `min` and `max`; their pattern is anchored and accepts exactly those values, so a reader that only applies the pattern gets the same answer. `valueRule.source` is `builder`: the same rule as the Builder's own check (`check` is `boolean`, `number`, `integer`, `text` or `any`). The stricter patterns in `OpenBEP_Validation_Rules_v0.1.json` are not embedded; a later version may add them with `source: "validation-rules-file"`.

### Walls

`revitWhere` is `{ "revitCategory": "OST_Walls", "all": [ condition, ... ] }`. The rule splits that one Revit category; the element type's other categories (curtain panels, mullions) take their elements with no condition. Every condition must hold. A condition is `{ "parameter": "Function", "scope": "type", "in": [values] }` (read on the element's type when `scope` is `type`) or `{ "wallKind": [kinds] }` (a list; a single string means a list of one).

| Element type | Conditions |
|---|---|
| `wall_interior` | wallKind Basic or Stacked, Function Interior or Core-shaft |
| `wall_exterior` | wallKind Basic or Stacked, Function Exterior |
| `retaining_wall` | wallKind Basic or Stacked, Function Foundation or Retaining |
| `curtain_wall` | wallKind Curtain (its Curtain Panels and Curtain Wall Mullions by category, no condition) |
| `uncovered` | Basic or Stacked with Function Soffit; walls modelled in place |

Precedence: the conditions never overlap (a curtain wall is never a basic wall, and each Function value is in one list), so a wall lands in at most one element type. A wall that matches no element type and no `uncovered` entry (for example a blank Function) is not covered either. An element type that lists a category with no rule for it takes none of that category's elements when other types split it by `revitWhere` (`bridge_substructure` and Walls; see its `unresolvedSplits` reason). A value is compared after normalizing (lowercase; spaces, underscores and hyphens removed).

The Builder's own table check reads the same rules: with a Function column, rows of category Walls go to the element type their Function (and, with a Family column, their wall kind) says; without a Family column a condition on wallKind is skipped and the result says so; without a Function column every Walls row stays with interior walls, as before v0.45, and the result says once that walls could not be told apart. French and Japanese Revit column names and values are not recognised yet.

### IDS for Revit (v0.49)

Owner ruling (2026-11-20): an IDS is used to check the Revit model itself, or a model exported from Revit (for example a VIM file), with no IFC export. The Builder's "Download the IDS file for Revit" writes `OpenBEP-<project>-revit.ids` beside the IFC IDS file, which is unchanged. It is a schema-valid IDS 1.0 file (checked with ifctester) with Revit content only:

- Every facet is a property in one property set named `Revit`, or a material facet. There is no entity facet and no standard property set. (IDS requires the `ifcVersion` attribute and takes data types from its own list, so those two stay.)
- Applicability: `Category` = the Revit category name (for example `Walls`); where the element type has a Revit rule in the requirement file (`revitWhere`), the same conditions: `Family` in the wall kind's family names (Basic Wall, Stacked Wall, Curtain Wall) and `Function` in the listed values. A type with a rule and a second category (curtain walls and Curtain Panels) has a second specification, identifier `<id>-2`, for the other category.
- Requirements: one property per Revit parameter, `baseName` = the Revit parameter name (built-in or shared) as Revit shows it; Type name, Mark and Description by those names; the material as a material facet ("a real material"). The data type comes from the parameter's Revit data type. A whole-number rule becomes an `xs:integer` enumeration (fire minutes) or bounds (STC); a validation-rules-file pattern or list becomes an `xs:string` restriction. A shared parameter's GUID is in that property's `instructions`.
- One specification per element type at the same target level as the IFC IDS file (handover target, else the final design target), so its requirements are the requirement file's `handover` milestone. Not in this file: the IFC class requirement (an export setting), plan entries that no Revit parameter carries as one value (see Revit names below; nothing is left as "check in the Revit model"), placeholders and the Builder's text rule (IDS has no such notion: any value meets a requirement without a restriction), milestones and model rules.
- Element types that share a Revit category with no rule to tell them apart are each written with the category alone, so an element is checked against both (said in the specification's `instructions`), as the requirement file's checker does. A type with no rule of its own in a category that a rule splits (Walls) is left out and named in the file's description.
- Structural walls are their own specifications, identifier `<wall type id>:structural_walls`: the wall type's applicability plus `Structural Usage` in (Bearing, Shear, Structural combined), and the structural-walls rows at that level. The "Concrete only" rows (exposure class, cover, reinforcement ratio; `when` in the requirement file) are in a further specification, `<wall type id>:structural_walls:concrete`, whose applicability adds `Structural Material Class` = `Concrete`. Revit has no parameter of that name: a checker resolves it from the element's Structural Material (instance, then type) to that material's Class as Revit shows it on the material (a VIM file: `Materials.materialCategory`). A pattern on the material name was not used: it is not certain. The Structural = Yes fallback of the requirement file (read only when no wall has Structural Usage) cannot be said in an IDS and is not in the file.
- Structural columns and slabs (v0.50): their "Concrete only" rows are in `<id>:concrete`, one specification per Revit category (`slab:concrete` for Floors, `slab:concrete-2` for Structural Foundations): `Category` plus `Structural Material Class` = `Concrete`. The element type's own specification no longer holds them.
- Revit names (v0.50, owner: "forget about all the IFC concepts ... just focus on Revit parameters for the IDS"). A plan entry whose Revit entry names several parameters, or one with a note, is written with the Revit parameter(s) that carry it, word for word from its entry in `lod/spec.json`; the requirement file's `revitParameter` is the same name (and `revitParameters` lists them all when several are needed; `revitParameter` stays the first, for older readers), so a checker reads the same parameter from either file:

  | Plan entry | Revit parameter(s) |
  |---|---|
  | Status (`status`) | `Phase Created` |
  | Photometric file (`lf_photometric_file`) | `Photometric Web File` |
  | Panel / circuit (`lf_circuit`) | `Panel` and `Circuit Number` |
  | Insulation type and thickness (`mep_insulation`) | `Insulation Type` and `Insulation Thickness` |
  | Rebar spacing (`rb_spacing`) | `Spacing` |
  | Thermal transmittance (`door_u_value`, `wall_u_value`, `glz_u_value`) (v0.51) | `Thermal Transmittance (U)` |
  | Insulation thermal resistance (`roof_insulation_rsi`) (v0.51) | `Thermal Resistance (R)` |
  | Ramp slope (`rmp_slope`) (v0.51) | `Ramp Max Slope (1/x)` (the ramp type's limit) |
  | End connection type (`stl_connection`) (v0.51) | `Start Connection` and `End Connection` |
  | Room finishes (`spc_finishes`) (v0.51) | `Floor Finish`, `Wall Finish`, `Ceiling Finish` and `Base Finish` |
  | Internal liner (`dct_liner`) (v0.51) | `Lining Type` and `Lining Thickness` (text; a duct with no liner has them blank and counts as not filled) |
  | Load bearing (`load_bearing`) on walls only (v0.51) | `Structural Usage` (see Format 1.4 below) |

  The v0.51 names were checked on a Revit 2027 model's own parameter list (2026-11-20). A name in brackets is Revit's whole name. Load Bearing, Lumens, Max Slope and Moment Connection Start / End are not Revit names.

  Left out of the IDS for Revit, because no single Revit parameter carries the value as the plan asks it: Phase Demolished (blank on every element not demolished, so it cannot be required); the IFC class (an export setting); Room / Space (calculated); Layer build-up (`Structure` is the compound-structure editor, not a value); Material grade (a property of the material, not of the element); Load bearing on element types other than walls (they keep the plan's yes/no rule); luminous flux (the plan asks the initial lumen output of the fixture / light source, which does not establish Revit's photometric `Initial Intensity`, given in lm, cd, W or lm/W); connector values (neck size, rated voltage, voltage and poles, connected load, fixture units); and entries whose Revit name depends on the family or the Revit version (total wattage, section profile, mounting height, voltage or distribution system, clear width, member length, pipe size, cable tray or conduit size). A plan still asks them in the requirement file.

### Format 1.4 (v0.51)

- Load bearing on walls (interior, exterior, foundation and retaining walls: the element types whose only Revit category is Walls) reads `Structural Usage` (instance). `valueRule.check` is `enum`, `allowed` lists Non-bearing, Bearing, Shear and Structural combined, and the pattern accepts exactly those: filled means the wall has one of them. `derived` says how a checker reports yes/no: yes when Structural Usage is not Non-bearing (it is reported, never scored). Its only column in a model table is Structural Usage. Other element types keep the plan's yes/no rule and their old text.
- Assembly Code carries the Uniformat II format of `OpenBEP_Validation_Rules_v0.1.json` ("Assembly Code": a letter A to G, then 2, 4 or more digits, for example C1020 or B2010.10), `valueRule.source` `builder`, `check` `format`. The Builder's own check, the requirement file, the IDS for Revit (an `xs:pattern`, without `^` and `$` because an XSD pattern is always the whole value) and the Flex page all apply it. It is the only rule of that file wired so far (386 rules in the file). Since format 1.5 it is read case-sensitive everywhere (`valueRule.caseSensitive`): Uniformat codes are upper case, so "c1020" is invalid in the Builder, the requirement file, the IDS for Revit and the Flex page.
- `revitParameters` (two or more names) means every one is required: an element counts as filled only when each has a real value. In a model table each name is a column; with only some of the columns the requirement is checked on those and the Builder names the missing column; with none, the requirement's usual column is read.
- Workset and Design option are built-in parameters every element type can ask, optional and off by default, like the optional fire ratings.

### Format 1.7 (v0.61)

New key, optional (a reader of 1.6 that ignores it reads the file as before):

- `publicLayer`: what the plan lets leave the owner's hands in a lighter, read-only copy for a shared city model (step "Element requirements", section "Public layer"). `level` is `null` (not decided), `none`, `mass` (one simple volume per building, no element types, no parameters), `skin` (exterior walls, curtain walls, windows and roofs as geometry, no parameters) or `more` (the skin plus what `elements` lists, with the owner's `reason`). `elements` lists each element type in the public layer with `geometry: true` and `parameters`, the ids of its requirements the public layer also carries (always empty at `skin`). Anything not listed stays private. `fullModelAccess` states who may open the full model. OpenBEP does not make the public layer; a platform that does reads this key.
- `plan.identifiers`: `building` (the number a city or province would recognize), `buildingRegister` (the register it comes from) and `site` (the lot number in the land register), each null until set in step "Information and software". They let a handover be placed on the map and matched to public records.
- `plan.terrain`: `received` (the terrain model the team starts from), `handedBack` (`none`, `changed` = the area the project regrades or digs, `site` = the whole site surveyed after construction) and `handedBackBy`.

### Format 1.6 (v0.54)

New key, optional (a reader of 1.5 that ignores it reads the file as before):

- `classification` on each element type: the codes the plan gives it in three systems, after the project's own changes in the Builder. `uniformat` (UNIFORMAT II, e.g. `C1020`), `masterformat` (e.g. `08 11 00`), `omniclass` (OmniClass Table 23, e.g. `23-17 11 00`) and `omniclassRevit` (the same codes the way Revit's OmniClass Number stores them, `23.17.11.00`). The published tables and their sources are in `classifications/` (README there). The Assembly Code rule is unchanged: any well-formed UNIFORMAT II code still passes; a checker may compare the value with `classification.uniformat` and report a different code, without scoring it.

### Format 1.5 (v0.52)

New keys, each optional (a reader of 1.4 that ignores them reads the file as before):

- `valueRule.caseSensitive` (true on Assembly Code): match `valueRule.pattern` without ignoring case. Every other pattern is still read ignoring case.
- `notCheckable` on a requirement, with `revitParameter` null: no single Revit parameter is known to hold the value, so a checker that reads Revit parameters reports it "Not checked" with this reason and leaves it out of the score, and the IDS for Revit leaves it out. Luminous flux carries "no Revit parameter holds the fixture's lumen output with a known unit" (Revit's Initial Intensity can be lumens, candela, watts or efficacy). Every other built-in requirement whose library name is not one Revit name (for example "Size / Diameter" or "Voltage (connector)") carries "no single Revit parameter name holds it" and the library's text. `columnNames` is kept: the Builder's table check still reads a schedule column for it.
- `noneAllowed: true` on a requirement with `revitParameters` (Lining Type + Lining Thickness, Insulation Type + Insulation Thickness): an element with every one of them blank has none (no liner, no insulation). It is counted as "none", neither real nor a failure, and left out of that row's percentage (round(100 * real / (elements - none))); a row whose elements all have none is left out of the element type's mean. One filled and the other blank fails and names the blank one. In a model table, "none" needs a column for every name. Panel + Circuit Number has no `noneAllowed`: both are required. An IDS cannot express "both blank is allowed, one blank fails": the IDS for Revit lists each of these names as an optional property whose value, when present, must not be blank.
- `role` on each `revitCategories` entry: `element` (scored) or `part`. Curtain walls: the element type's requirements apply to the curtain wall elements (category Walls, wall family Curtain Wall); Curtain Panels and Curtain Wall Mullions are its parts, counted and shown with the element type ("10 parts") and never scored, because no requirement in the library names them. The IDS for Revit applies the curtain wall specification to Walls only. In a model table a row of a part category is counted on its element type and not checked; panels with no curtain wall row do not make the element type present.

### Structural walls (rows marked "Structural walls only", v0.47)

Owner ruling (2026-11-20): a wall whose built-in Structural Usage is Bearing, Shear or Structural combined keeps the requirements of its wall type (interior, exterior, foundation and retaining walls) and must also carry the rows below. When the model has no Structural Usage value, Structural = Yes is read instead (`where.fallback`). They are stated once in the LOD list (`lod/spec.json`, key `RG`, with `m` the mark) and shown on the LOD page, in the Builder's Element requirements of those three wall types and in the BEP draft as ordinary rows of the wall's list, in the normal order, each marked "Structural walls only" (and "Concrete only" where it applies), switched per requirement and per element type like any other row (v0.50; before, they were a separate sub-list). In the file they are the `requirementGroups` entry `structural_walls`.

| Requirement | From LOD | Note |
|---|---|---|
| Primary material (`material`) | 200 | Owner ruling 2026-11-20, as on structural columns and slabs |
| Material grade / strength (`col_material_grade`) | 300 | |
| Fire-resistance rating, minutes (`fire_resistance_min`) | 300 | |
| UniFormat II code (`uniformat_code`) | 300 | |
| Concrete exposure class (`col_exposure_class`) | 300 | Concrete only |
| Concrete cover (`col_cover`) | 350 | Concrete only |
| Reinforcement ratio (`col_rebar_ratio`) | 300 | Concrete only, before detailing |
| Net volume (`col_volume`) | 300 | |

Each row carries the BIM uses of the same row on structural columns, so a plan asks it only when it picks one of those uses. The three "Concrete only" rows are asked only of structural walls whose structural material is concrete (v0.50, see Concrete only below).

Each entry has `id`, `name`, `label` (the mark shown on its rows: "Structural walls only"), `statement`, `appliesTo` (element type ids), `where` (`{ all: [ {parameter, scope, in} ], fallback: { all: [...] } }`), `requiredAt` and `requirements` (the same shape as an element type's). `requiredAt` is per element type, then per milestone (`requiredAt.wall_interior.final90`), because each element type has its own level at each milestone and its own switches. A parameter the element type itself already requires at that milestone is left out of the entry there: it is checked once, on every wall. So the structural material is a structural-walls row only where the wall's level is 200 (for example Preliminary design 100%): there a structural wall must carry a real material, a Non-bearing wall is not asked it; from LOD 300 every wall of the type is asked it on its own rows (v0.48).

Score (`scoreRule.groups`): for an element type in `appliesTo`, the entry's requirements are extra rows computed over the elements `where` picks only: `round(100 × those elements with a real value / those elements)`. The element type's score is the mean over all its rows, its own rows over all its elements and the structural-walls rows over the structural ones. A structural-walls row with no structural wall is left out of the mean. A Non-bearing wall is never counted in a structural-walls row.

Model table (`tableRule.groups`): the structural-walls rows are checked only when the table has a Structural Usage column (normalized header); with only blank Structural Usage cells in those element types and a Structural column, the Structural column is read. With no Structural Usage column the walls are scored on their own rows, as before v0.47, and the Builder says so once. The IFC path of the Builder's check does not read these rows (IFC has no Structural Usage).

IFC IDS: no IFC property states Revit's Structural Usage, so the IFC IDS cannot pick structural walls. Their parameters are listed in the wall specifications' `instructions` ("Also required when the wall is structural (not checked in IFC: check in the Revit model)"); they are not IDS requirements. The IDS for Revit has them as real specifications (see above).

### Concrete only (`when`, format 1.3, v0.50)

Owner ruling (2026-11-20): concrete cover, exposure class and reinforcement ratio are asked only of elements whose structural material is concrete. In the LOD list (`lod/spec.json`, key `RW`, entry `concrete`): `m` (the mark, "Concrete only"), `when`, and `rows` (element type or `RG` id -> parameter ids). Today: structural columns, slabs and the structural-walls rows, each on `col_exposure_class`, `col_cover` and `col_rebar_ratio`. Footings, retaining walls, bridge elements and rebar keep these rows for every element (they carry no "Concrete only" note).

In the file, such a requirement (an element type's own, or a structural-walls row) carries `"when": { "structuralMaterialClass": ["Concrete"] }`:

- The element's Structural Material (the built-in parameter, instance first, then type; for walls the wall type's) names a Revit material; that material's Class (as Revit shows it on the material, English class names, compared ignoring case) must be one of the listed values.
- Score (`scoreRule.when`): the row is computed over the elements the condition picks, among the elements it is otherwise computed over (the element type's, or the structural walls): `round(100 × those with a real value / those)`. None picked: the row is left out of the mean. When the class of the structural material cannot be read (the model carries no material class), the row is not checked and left out of the mean. A class is never guessed from the material's name.
- Model table (`tableRule.when`): a schedule names the structural material, not its class. The row is checked only when the table has a `Structural Material Class` column with a value on at least one of the row's elements; then over the elements whose class is listed. Otherwise it is not checked, and the Builder says once: "Rows marked Concrete only were not checked: they need the class of each element's structural material, and this schedule names the material but has no Structural Material Class column."
- A reader of format 1.2 that ignores `when` asks these rows of every element, as before.

### Model rules

Step "Information and software", section "Model rules": the owner switches each rule on, sets its threshold, the milestone it applies from and its severity. Each rule switched on is one sentence in the BEP draft (section 6, "Model rules"). Every rule is one entry in `modelRules`, switched on or not: `id`, `kind`, `statement` (the English sentence as printed), `listed` (the names printed beside it), `on`, `params`, `appliesFrom` (a milestone id, or null for from the start) and `severity` (`critical`, `major` or `minor`). OpenBEP only states the rules; a model checking tool checks them.

Rules start switched off, except those the plan already fixes elsewhere: one set of grids and one set of levels when background models are imported once and never re-exported, the export view when milestone exports come from a named export view, and the worksets when the plan names them. A project saved before v0.44 has no model rules and opens unchanged.

| Kind | `params` | The rule |
|---|---|---|
| `unique-value` | `parameter` (default `Mark`), `scope` (`perCategory`), `categories` (empty: all) | No two elements of the same category share a value of the parameter. |
| `warnings-max` | `total`, `bySeverity` (null: Revit gives warnings no severity) | The model has no more than `total` Revit warnings. |
| `no-identical-instances` | none | No two identical instances sit in the same place. |
| `one-grid-set` | none | One set of grids, no duplicates (a background model re-exported brings its grids back). |
| `one-level-set` | none | One set of levels, no duplicates. |
| `elements-on-level` | `minPercent` | At least that share of the model elements are associated with a level. |
| `worksets-named` | `names` (default `Shared Levels and Grids`), `onlyThese` (default false; v0.53) | Every model uses the worksets listed. Only user worksets count (Revit's own worksets for views, families and project standards are ignored). A checker counts the listed names missing from the model's user worksets (trimmed, ignoring case; limit 0); a missing name has no elements to show. The model's other user worksets are information only (name and element count). With `onlyThese` true (Builder switch "No other worksets allowed") the sentence reads "Every model uses the worksets listed and no other user worksets." and each other user workset fails, with its elements as the failing set. |
| `export-view-present` | `viewName` (empty: any named view) | Every model has the 3D export view used for milestone exports. |
| `no-in-place-families` | `maxCount` | No more than that many in-place families. |
| `no-imported-cad` | none | CAD files are linked, never imported. |
| `real-material` | `minPercent`, `notMaterial` (names that are no material, from [What counts as no material](../docs/graphics-and-materials-standard.md#what-counts-as-no-material)) | At least that share of the model elements carry a real material. Applies from Final design 50% by default (LOD 300). |
| `category-owned-by-model` | `category`, `discipline` (a discipline id of the Builder, such as `elec`) | Elements of the category are modelled only in that discipline's model; other models show none. |
| `views-named` | `patterns` (`all`: one pattern for every view type; empty: the plan's view naming rules) | Every view name follows the naming rules. |
| `views-on-sheets` | `maxUnplacedPercent` | No more than that share of the views are left off sheets. |
| `no-empty-parameters` | none | Every project parameter has a value on at least one element. |
| `elements-near-levels` | `maxDistance` (mm) | No element sits further than that below the lowest level or above the highest level. |

## Rules used

1. **Use Revit's built-in parameters wherever they exist.** For example, Manufacturer, Model and Flow are built in. They are listed in the manifest as "Built-in" and never duplicated. One exception since v0.46: Revit's Fire Rating is free text, so the requirement is a number of minutes on a shared parameter (`OB_Element_FireResistanceRating_min`, `OB_Closure_FireProtectionRating_min`); Fire Rating stays as an optional parameter for tags.
2. **One concept, one parameter.**
   - Our own data had "Fire-resistance rating" twice: walls and doors use Revit's built-in, dampers need a shared one. They are now one canonical entry, `OB_Damper_FireResistanceRating`, used only where Revit has no built-in. Since v0.46 the requirement is the minutes parameters; these text parameters stay as optional.
   - "Acoustic rating", "Mounting type" and "Finish colour" were merged the same way.
   - 18 such groups were merged.
3. **Names.** New shared parameters (since Builder v0.85, Sam, December 2026) are named subject first, then property: `OB_<Subject>_<Property>`, each part English PascalCase, general to particular, for example `OB_SmokeAlarm_Interconnected`, `OB_Window_OpeningClearArea`, `OB_Zoning_SetbackFront`. The subject is the element or topic the value describes (Room, Door, Window, SmokeAlarm, Guard, Building, Site, Zoning, Code). A value two element types both need gets one parameter per subject (`OB_Door_WidthClear`, `OB_Room_WidthClear`). Inside the property the same rule holds, major to minor (Sam, December 2026): the base property first, then what qualifies it, and Max or Min last, so every width or every design value sorts together: `OB_Door_WidthClear` (not ClearWidth), `OB_Window_OpeningClearDimensionMin`, `OB_Pump_HeadDesign`, `OB_Elevator_CarWidthClear`. `freeze.py --check` fails on a name that starts its property with a qualifier (Clear, Design, Nominal, Rated, Gross, Total, Required, Measured, Max, Min...) or puts Max or Min before another word. The 53 parameters that broke this rule in December 2026 were retired and replaced (each locked row points to its replacement), and took the subject-first form at the same time; a value on many element types takes the subject `Element` (`OB_Element_MassGross`). The French names follow the same pattern (`OB_AvertisseurFumee_Interconnecte`); French puts the qualifier after the noun already, so most French names kept their name and GUID. In the subject-first review of December 2026 (Sam), every other name that did not start with its subject was retired and replaced too, in English and in French: 349 English and 394 French names (`OB_FireExit` became `OB_Door_FireExit`, French `OB_Issue` became `OB_Porte_IssueSecours`, `OB_ProfondeurLibreCabine` became `OB_Ascenseur_ProfondeurLibreCabine`). Every active name now starts with its subject; each retired row points to its replacement. The French names chosen in that review are in `french-names.csv`. Until October 2026 the prefix was `CA_`; each GUID is still hashed from that first name, so the rename changed no GUID. Since v0.67 a name carries no unit (Sam, December 2026): the unit is in the manifest's and the naming list's Unit column, and, where Revit has a matching type, in the parameter's Revit type (rule 4). For example `OB_AirHandler_AirflowSupplyDesign` (Revit type HVAC air flow, shown in L/s) and `OB_Transformer_PowerApparentRated` (apparent power, kVA). Percentages, counts in a unit and speeds Revit has no type for keep a plain number and say so in the name or the Unit column (`OB_Transformer_Efficiency`, `OB_Fan_SpeedNominal`, `OB_Road_SpeedGeometricDesign` in km/h). The 83 old names with a unit suffix (`OB_DesignSupplyAirflow_Ls`, `OB_RatedPower_kVA`...) are retired in the lock, each pointing to its replacement; models that hold them keep their data. One exception: the eight fire and joint ratings in minutes keep `_min` (`OB_Element_FireResistanceRating_min`), because the plain name is already the optional text rating `OB_Damper_FireResistanceRating`. The French label is in the manifest.
4. **Data types.**
   - The file uses the classic data type tokens that published Revit shared parameter files use (Autodesk's IFC parameter file, the OpenRFA file): TEXT, NUMBER, LENGTH, AREA, VOLUME, YESNO, INTEGER and MULTILINETEXT, and since v0.67 the measured types HVAC_AIR_FLOW, PIPING_FLOW, HVAC_PRESSURE, PIPING_PRESSURE, HVAC_TEMPERATURE, PIPING_TEMPERATURE, ELECTRICAL_POWER, HVAC_COOLING_LOAD, HVAC_HEATING_LOAD, ELECTRICAL_APPARENT_POWER, ELECTRICAL_CURRENT, ELECTRICAL_POTENTIAL, FORCE, ANGLE and MASS_DENSITY. Since December 2026 also MASS, SPEED (km/h, mph), HVAC_VELOCITY (m/s), AREA_FORCE (kPa), LINEAR_FORCE (kN/m), ELECTRICAL_ILLUMINANCE (lx) and HVAC_AIRFLOW_DENSITY (L/s per m²): 16 parameters that were plain numbers were retired and replaced by typed ones.
   - With a measured type, Revit stores the value with its unit: a team working in L/s and one working in m³/h read the same airflow, schedules convert, and the IFC exporter writes the proper IFC measure (`gen_ifc_psets.py`, the Builder's IDS).
   - Values with no matching type in that list (sound level, ratings, ratios) stay NUMBER, and the Unit column says which unit to enter.
   - Every type in the list was loaded, filled in and read back in metric and imperial units in Revit 2020 and 2027 (December 2026). Revit always shows illuminance in lux.
5. **GUIDs are fixed.**
   - Each GUID is a UUID v5 (namespace URL) of `urn:canbim:parameter:<name>`. Anyone can regenerate the same GUID from the name.
   - The research recommends publishing the list in the buildingSMART Data Dictionary (bSDD) later and deriving the GUIDs from the bSDD URIs. The bSDD Revit plugin already does this. That would change the GUIDs once, before v1.0.
6. **Groups.**
   - A parameter used across three or more disciplines goes in "01 Identity and asset".
   - Every other parameter goes in its main discipline: architecture, structure, mechanical, plumbing and fire, electrical, site and civil, or rail, bridges and tunnels.

## Adding and removing parameters in a model

- **Without an add-in:**
  - Revit loads the .txt, but each project parameter must be added and bound to its categories one at a time.
  - Revit cannot delete unused shared parameters in bulk. Autodesk staff confirm the user interface never fully purges them.
- **With Autodesk's Parameters Service** (needs Autodesk Construction Cloud and an administrator):
  - Bulk add is possible.
  - An uploaded .txt still needs its categories set, which is what the binding list supplies.
- **Proposed next step:**
  - Build a small add-in, or a tool on a Revit MCP server, that reads the binding list and makes the model match it.
  - It would add the missing parameters with the OpenBEP GUIDs, bind them to the right categories, and remove the parameters that are not in the plan.
  - Two open-source Revit MCP servers can already create and bind shared parameters: Horizun (Apache-2.0) and LuDattilo (MIT). Neither reconciles a model against a required list.

## Limits of this draft

- **Not yet loaded in Revit.** The file follows the format of Autodesk's own file, but it should be tested in Revit 2025 to 2027.
- **Built-in parameter names vary.** Some vary by Revit version and are marked "verify" in the manifest.
- **Coverage.** The list covers the 77 element types in the BEP Builder, not every Revit category.
- **Wording.** Labels and descriptions are OpenBEP's own. IFC targets are IFC 4.3 property sets.
