# How the OpenBEP parameter list changes

The list only works if a name means the same thing on every project, this year and in twenty years. These are the rules that keep it that way, and how to ask for a change. They follow the idea of ISO 23386 (requests are made, reviewed and published as versions) in the lightest form a small open project can run.

## The rules

1. **A published name is never changed.** Once a parameter is in the lock ([`OpenBEP_Parameters_Lock.csv`](OpenBEP_Parameters_Lock.csv)), its name, its GUID and its data type stay as they are.
2. **A published parameter is never deleted.** One that is no longer wanted is retired: it stays in the lock, marked `retired`, with the parameter that replaces it if there is one. Its name and GUID are never used for anything else.
3. **A correction is a new parameter.** If a name is wrong or a data type must change, a new parameter is added and the old one is retired. Models that hold the old one keep working.
4. **Labels and descriptions can be improved** at any time, in any language, as long as the meaning stays the same.
5. **An owner may ask for less, or add its own parameters,** but may not rename a shared one or give an old name a new meaning. Owner additions do not start with `OB_`.
6. **A new parameter is added only when a BIM use needs it.** The request says which use, on which element types, from which level of development.

A check runs on every change to the repository (`python3 shared-parameters/freeze.py --check`). It fails if a locked name, GUID or data type changed, if a locked parameter disappeared, or if a new parameter was added without being locked.

## How the list converges over time

Today, parameter names on real projects are wild: every firm and every family invents its own. The list does not fix that in one step. It gives each name a path towards one official name, and the lock records every step, so values can always be carried forward.

1. **Wild names** (a firm's own `Supply Air L/s`, a manufacturer's `CFM_Design`) are mapped to an OpenBEP parameter when a project adopts the list.
2. **Older, more specific OpenBEP names** stay valid. Up to list version 0.1, some names carried their unit (`OB_DesignSupplyAirflow_Ls`). Since version 0.67 of the Builder the unit is in the data type instead (`OB_DesignSupplyAirflow`, now `OB_AirHandler_AirflowSupplyDesign`, Revit type HVAC_AIR_FLOW), so one parameter holds any unit. The old names are retired, not deleted: the lock's `Replaced by` column says where each one goes, and models that hold them keep working. The same was done for text parameters that packed several numbers into one string (`OB_CarInsideDimensions`, "1600 x 2400 x 2400"): each is retired and replaced by one typed parameter per number, listed in `Replaced by` separated by semicolons.
3. **Official names in other languages** may be published for owners who need them (for example a French list for Quebec). Each is a real shared parameter with its own GUID and the same data type and unit as the English one, and the lock names the English parameter it maps to. Because both are typed and locked, their values can be merged without guessing.
4. **The end state is one official English name** for each piece of information. Every other name in the lock (unit-specific, other language, retired) points to it, directly or through the parameters that replaced it.

So a team can fill in a French parameter, or keep an older one, today, and the information still reaches the single English name later. What breaks that path is a parameter with no data type, no unit or no lock entry, which is why the rules above exist.

## French names (Quebec)

In Quebec, the French parameters are the ones used for now. Each English shared parameter has an official French name in [`OpenBEP_ParametresPartages_FR_v0.1.txt`](OpenBEP_ParametresPartages_FR_v0.1.txt), locked in [`OpenBEP_Parameters_Lock_FR.csv`](OpenBEP_Parameters_Lock_FR.csv) under the same rules as the English lock. The column `Equivalent anglais` names the English parameter it maps to; the data type is always the same.

How a French name is made (examples: `OB_Element_FireResistanceRating_min` → `OB_Element_DegreResistanceFeu_min`, `OB_Assembly_STC` → `OB_Assemblage_ITS`, `OB_AirHandler_AirflowSupplyDesign` → `OB_CentraleTraitementAir_DebitAirSouffleCalcul`):

- `OB_`, then the key words of the French label, each starting with a capital, with little words (de, du, la, au) left out.
- No accents or ç in the name: an accented name can come out empty in an IFC property set and trips scripts and checkers. The accented French label is in the description and on the naming standards page.
- The unit is in the Revit data type, as in English. Only whole-minute fire ratings keep `_min`, because Revit has no minutes type for whole numbers.
- Quebec code abbreviations where the code uses them (ITS, ITSA).
- When the French name would be the same as the English one (`OB_Floor_IIC`, `OB_Impedance`), there is no French copy: the French file carries the English parameter itself, so it is complete on its own.
- Each French parameter has its own GUID, hashed from its name like the English ones.

`python3 shared-parameters/build_fr.py` writes the French file and gives a French name to any new English parameter; `--check` runs on every change. A BEP Builder plan for Quebec uses the French names in every file it exports (shared parameter file, binding list, IDS, requirement file), unless the plan picks English.

## Asking for a change

Open an issue at [github.com/SamuelAB/openbep/issues](https://github.com/SamuelAB/openbep/issues) and say:

- what you need to record, on which element types;
- which BIM use needs it, and from which level of development;
- the data type, the unit, and an example of a valid value;
- whether an IFC property or a parameter already in the list covers it (if so, that one is used instead).

Each request gets one of three answers, with the reason: added, already covered (with the parameter to use), or declined.

## Versions

- A new list version is published when parameters are added or retired. The lock records the version each parameter first appeared in.
- The list is at version 0.1, a draft. The lock already applies to it: nothing published so far will be renamed. Version 1.0 will be the first one owners are asked to rely on in contracts.
- The same list is prepared for the buildingSMART Data Dictionary in [`bsdd/`](bsdd/), so other software can find it.

## Who decides

Today, the OpenBEP maintainers. This is a starting point, not the end state: a shared national list should be kept by a body that owners and firms recognize, such as buildingSMART Canada or a public agency. When one takes it on, these rules and the lock go with it.
