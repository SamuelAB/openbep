# Keeping Open Building Code and OpenBEP on the same parameter names

Open Building Code ([openbuildingcode.ca/openbep](https://openbuildingcode.ca/openbep), repository SamuelAB/openbuildingcode) reads OpenBEP shared parameters to check models against the building code. Its list of the parameters it needs (`data/openbep/to-add.csv` there) proposed names in the older OpenBEP form (`OB_Interconnected`). OpenBEP now names new parameters subject first, then property (`OB_SmokeAlarm_Interconnected`; see [../README.md](../README.md), Names).

[`openbuildingcode-names.csv`](openbuildingcode-names.csv) maps each name Open Building Code uses (English and French, plus the older names its tools still read) to the OpenBEP name, French name and GUID:

- **locked in OpenBEP**: published with its GUID in the lock. Open Building Code, its test buildings (`tools/testbuildings`) and its checker must use the OpenBEP name and GUID.
- **proposed name, not in OpenBEP yet**: the name to use when OpenBEP adds the parameter. A parameter two element types need becomes one parameter per subject (`OB_Door_ForcedEntryResistant`, `OB_Window_ForcedEntryResistant`).
- **older Open Building Code name**: names with units or other wording that Open Building Code already replaced; go straight to the OpenBEP name.
- **already in OpenBEP**: published before the subject-first rule, so it keeps its name.

Both sides are proven together on the Montreal test buildings: the Revit models carry the OpenBEP names and GUIDs, VIM reads them, and the Open Building Code checker reports on them.
