# Keeping Open Building Code and OpenBEP on the same parameter names

Open Building Code ([openbuildingcode.ca/openbep](https://openbuildingcode.ca/openbep), repository SamuelAB/openbuildingcode) reads OpenBEP shared parameters to check models against the building code. Its list of the parameters it needs (`data/openbep/to-add.csv` there) proposed names in the older OpenBEP form (`OB_Interconnected`). OpenBEP now names new parameters subject first, then property (`OB_SmokeAlarm_Interconnected`; see [../README.md](../README.md), Names).

[`openbuildingcode-names.csv`](openbuildingcode-names.csv) maps each name Open Building Code uses (English and French, plus the older names its tools still read) to the OpenBEP name, French name and GUID:

- **locked in OpenBEP**: published with its GUID in the lock. Open Building Code, its test buildings (`tools/testbuildings`) and its checker must use the OpenBEP name and GUID.
- **proposed name, not in OpenBEP yet**: the name to use when OpenBEP adds the parameter. A parameter two element types need becomes one parameter per subject (`OB_Door_ForcedEntryResistant`, `OB_Window_ForcedEntryResistant`).
- **older Open Building Code name**: names with units or other wording that Open Building Code already replaced; go straight to the OpenBEP name.
- **already in OpenBEP**: published before the subject-first rule, so it keeps its name.

Both sides are proven together on the Montreal test buildings: the Revit models carry the OpenBEP names and GUIDs, VIM reads them, and the Open Building Code checker reports on them.

## The file other tools read

Open Building Code never keeps its own copy of OpenBEP's names. It reads one file:

**https://openbep.com/names/openbep-parameters.json** (built by [`build_sync.py`](build_sync.py) from the lists above; the automatic tests fail if it is out of date)

- `parameters`: every active parameter, with English and French names and GUIDs, data type, element types and first LOD.
- `retired`: every name OpenBEP no longer uses, with the name that replaces it. A locked name never changes, so a rename is always "retire the old name, add the new one" (`freeze.py --retire`). This is how other tools learn about a rename.
- `requested`: names another project asked for that OpenBEP hasn't added yet.
- `otherNames`: names Open Building Code used for an OpenBEP parameter, from `openbuildingcode-names.csv`.

Open Building Code's automatic tests (`tools/openbep_sync.py --check` there) read this file every day and on every change, and fail when it uses a retired or unknown name, naming the replacement.

## Asking for a new parameter

Open a [parameter request](https://github.com/SamuelAB/openbep/issues/new?template=parameter-request.yml) on this repository. OpenBEP picks the name (subject first), locks it with its GUID, and removes it from `requested`.

## Parameters Open Building Code proposed, now in OpenBEP (December 2026)

Nine parameters Open Building Code's checker and test buildings already used are now locked in OpenBEP, named subject first, with the GUID hashed from the name, French names, IFC property set entries, bSDD entries, validation rules and manifest rows:

| Parameter | French | On | In a Part 9 code review plan |
|---|---|---|---|
| `OB_Zoning_Uses` | `OB_Zonage_Usages` | Project information | required (LOD 200) |
| `OB_Zoning_StoreysMin` | `OB_Zonage_EtagesMin` | Project information | optional |
| `OB_Zoning_LotCoverageMin` | `OB_Zonage_TauxImplantationMin` | Project information | optional |
| `OB_Zoning_DwellingUnitsMin`, `OB_Zoning_DwellingUnitsMax` | `OB_Zonage_LogementsMin`, `OB_Zonage_LogementsMax` | Project information | optional |
| `OB_Building_Height` | `OB_Batiment_Hauteur` | Project information | optional |
| `OB_Site_FireStationDriveTime` | `OB_Site_TempsRouteCaserne` | Project information | optional |
| `OB_Wall_SeparatesSuites` | `OB_Mur_SepareSuites` | Interior walls / partitions | optional (LOD 300) |
| `OB_Floor_SeparatesSuites` | `OB_Plancher_SepareSuites` | Floors and structural slabs | optional (LOD 300) |

Optional means off unless the owner switches it on for the element type: not every zone sets minimums or a number of dwellings, the building height and the fire station drive time can be worked out from the model and the address, and only fire separations carry the spaces they separate.

## Keeping the two in step

- `python3 shared-parameters/sync/check_sync.py` (run on every change, with the other checks) fails when a row marked locked names a parameter that is not in the lock, a GUID or French name that differs from the locks, or when a proposed name is already locked and the row was not updated. So when OpenBEP adds or locks a parameter Open Building Code asked for, this file must say so in the same change.
- Open Building Code reads the published file below in its own automatic tests.
