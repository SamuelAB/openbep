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
