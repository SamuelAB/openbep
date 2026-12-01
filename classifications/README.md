# Classification tables

OpenBEP gives every element type a code in three classification systems. The codes come from these tables, taken from published sources (never typed from memory). `lod/build_lod.py` fails if `lod/spec.json` names a code that is not in them.

| File | System | Rows | Source |
|---|---|---|---|
| `uniformat2.json` | UNIFORMAT II, Levels 1 to 4 | 478 | NISTIR 6389, Charette and Marshall, NIST, 1999, Charts 2.1, 2.2, 5.1 and 5.2 ([PDF](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6389.pdf), doi 10.6028/NIST.IR.6389) |
| `masterformat.json` | MasterFormat numbers and titles | 6,785 | OmniClass Table 22 (Work Results, 2013-08-25), which is MasterFormat with "22-" in front, in the National BIM Standard - United States v3 ([PDF](https://nibs.org/wp-content/uploads/2025/04/NBIMS-US_V3_2.4.4.5_OmniClass_Table_22_Work_Results.pdf)) |
| `omniclass23.json` | OmniClass Table 23, Products | 6,894 | The OmniClassTaxonomy.txt file Autodesk publishes for Revit's OmniClass Number ([file](https://download.autodesk.com/us/revit/OmniClassTaxonomy.txt)) |

`python3 classifications/extract.py` downloads the three sources and rebuilds the files (needs curl and pdftotext). CI does not run it.

## Editions

- **UNIFORMAT II** is the ASTM E1557 classification as NIST printed it, with NIST's suggested Level 4. It is not CSI and CSC's UniFormat 2010, which renumbered some elements. Three print errors are corrected and listed in the file (`corrections`). Element types use the most precise code that covers the whole type: Level 4 where one Level 4 code does (light fixtures: D5022 Lighting Equipment), Level 3 otherwise (doors: C1020 Interior Doors, B2030 Exterior Doors).
- **MasterFormat** is the 2012 edition. Codes renumbered since then that OpenBEP uses are in `updates`, each with the public page it was checked on. Division 28 was reorganized: the Builder shows its current groups (28 46 00 Fire Detection and Alarm, not the 2012 28 31 00).
- **OmniClass Table 23** is the table Revit reads. Codes are written the OmniClass way (23-17 11 00); Revit stores the same code with dots (23.17.11.00). The requirement file gives both.

The Builder embeds UNIFORMAT II in full, MasterFormat Levels 1 and 2 and OmniClass Levels 1 to 3 (plus every deeper code an element type uses) for its code picker. A project can type any other well-formed code; it is kept, without a title.

## Licence status

- UNIFORMAT II from NISTIR 6389: a work of the US federal government, not subject to US copyright (17 U.S.C. 105). UniFormat is a trademark of CSI and CSC.
- MasterFormat numbers and titles: *Construction Specifications Institute v. Zerodocs.com* (C.D. Cal., 1 September 2026) held that MasterFormat's numbers, titles and taxonomy are not protected by copyright. One US district court; CSI may appeal. MasterFormat is a registered trademark of CSI, used here only to name the system.
- OmniClass: copyrighted by CSI, which licenses it. The ruling above does not cover it. The project owner decided on 1 December 2026 to include the full table anyway.

These files are data, not OpenBEP's own wording: the CC BY 4.0 licence of OpenBEP's text does not apply to them.
