# OpenBEP parameters for the buildingSMART Data Dictionary (bSDD)

The bSDD is buildingSMART's free service where organisations publish their data dictionaries so that software can find them. These two files hold the OpenBEP parameter list in the bSDD import format, ready to upload. **Nothing has been uploaded yet.**

| File | What it is |
|---|---|
| `openbep-bsdd-en.json` | The dictionary in English (Canada): every `OB_` shared parameter as a bSDD property (name, definition, data type, unit, example, allowed values, and its Revit GUID in `Uid`), and every element type of the LOD specification as a class, with its IFC class and the parameters it can carry in the property set `OpenBEP`. |
| `openbep-bsdd-fr.json` | The French (Canada) names and definitions, as a language-only file for the same dictionary and version. |
| `build_bsdd.py` | Writes both files from the shared parameter file, the lock, `lod/spec.json` and the translation dictionary. Run it after any change to those; CI checks the files are up to date. |
| `ref/bsdd_codes.json` | The unit codes and IFC 4.3 class codes bSDD accepts, read from its public API on 2026-12-06, so the script only writes codes bSDD knows. |

## What was taken from the other dictionaries in bSDD

The list was compared on 2026-12-06 with the dictionaries published in bSDD (IFC 4.3, ETIM 10.1, CAFM-Connect, the Dutch ILS dictionaries, DM BIM Information Requirements, CCI Construction, NL-SfB, Uniclass 2015 and others). Three things they do were adopted here:

- **A link to IFC instead of a silent copy.** 201 OpenBEP parameters match a property IFC 4.3 already defines. Each now carries a relation (`IsSimilarTo`) to that IFC property, so software can follow it. "Similar", not "equal", because some differ on purpose: IFC's fire rating is free text, OpenBEP's is a number of minutes.
- **The values an enumerated parameter accepts.** Every enumerated parameter lists its coded values (32 parameters on the element types, 30 names). The lists live in `lod/spec.json` and are IFC 4.3's own where IFC has one; the fire ratings list their minutes. A name used on several element types with a list each (`OB_Element_MountingType`) carries all of them here.
- **The physical dimension of a unit** (ISO 80000), as ETIM gives it, where the unit is a simple one.

## What is checked, and what is not

The script checks what it can without bSDD: unique codes, allowed characters, data types, known unit codes, known IFC classes, and that every class only uses properties of the dictionary. The files have **not** been through bSDD's own import check, which only runs when a registered organisation uploads them.

Known gaps: 8 parameters have a unit bSDD has no code for (the unit is written in the definition instead); 2 element types have no single IFC class and carry none; the organisation code `openbep` is a proposal until bSDD confirms it at registration.

## To publish (a person does this; it cannot be undone once a version is activated)

1. Create a bSDD account and register the organisation at [manage.bsdd.buildingsmart.org](https://manage.bsdd.buildingsmart.org/my-organization) ("Register new organisation"). Note the organisation code bSDD gives. If it is not `openbep`, change `ORG` in `build_bsdd.py` and run the script again. A new organisation starts in quarantine: it can upload, and what it uploads is public, but its dictionaries stay in Preview until the bSDD team has verified the organisation.
2. In the Dictionaries tab, select `openbep-bsdd-en.json` and press Validate. This checks the file against the bSDD data model and publishes nothing. Fix what it reports.
3. Press Import (for a trial, tick "Test dictionary": it cannot be activated and is deleted after 60 days). The import report arrives by email within about 15 minutes. Then import `openbep-bsdd-fr.json`. A new version always arrives with the status Preview: it is public, and can still be replaced (same version number) or deleted.
4. Check it in the bSDD search, fix what the import report says, and upload again if needed.
5. Activate the version, once the organisation is verified. From then on its address is permanent and its content can no longer be changed or deleted; a correction is a new version.

These steps follow buildingSMART's [import tutorial](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20import%20tutorial.md), read 2026-12-09.

The format is described in buildingSMART's [bSDD JSON import model](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20JSON%20import%20model.md).
