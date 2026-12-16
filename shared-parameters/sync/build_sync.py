#!/usr/bin/env python3
"""Builds names/openbep-parameters.json, the one parameter file other tools read.

Served at https://openbep.com/names/openbep-parameters.json. Open Building Code (and anyone else) reads
it instead of keeping its own copy of OpenBEP's names. It holds:

  parameters   every active parameter: name, GUID, French name and GUID, data type, unit, instance or
               type, element types, Revit categories, first LOD; built-in Revit parameters too (no GUID)
  retired      every name OpenBEP no longer uses (English and French), with the name(s) that replace it.
               A locked name never changes, so a rename is always "retire the old name, add the new one".
  requested    names other projects asked for that OpenBEP has not added yet (proposed name to use)
  otherNames   names another project used for an OpenBEP parameter, mapped to the OpenBEP name

Sources (never edit the JSON by hand):
  names/openbep-parameters.csv                       (built by names/build_names.py)
  shared-parameters/OpenBEP_Parameters_Lock.csv      (freeze.py)
  shared-parameters/OpenBEP_Parameters_Lock_FR.csv   (build_fr.py)
  shared-parameters/sync/openbuildingcode-names.csv  (map of Open Building Code names)

  python3 shared-parameters/sync/build_sync.py           writes the JSON
  python3 shared-parameters/sync/build_sync.py --check   automatic tests: fails if the JSON is out of date
"""
import csv, json, pathlib, sys

SYNC = pathlib.Path(__file__).resolve().parent
ROOT = SYNC.parent.parent
OUT = ROOT / 'names' / 'openbep-parameters.json'
PARAMS = ROOT / 'names' / 'openbep-parameters.csv'
LOCK = ROOT / 'shared-parameters' / 'OpenBEP_Parameters_Lock.csv'
LOCK_FR = ROOT / 'shared-parameters' / 'OpenBEP_Parameters_Lock_FR.csv'
OBC = SYNC / 'openbuildingcode-names.csv'
FORMAT = 1


def rows(p):
    with open(p, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def split(s, sep=';'):
    return [x.strip() for x in (s or '').split(sep) if x.strip()]


def build():
    lock = {r['Name']: r for r in rows(LOCK)}
    lock_fr = rows(LOCK_FR)
    errors = []
    params = []
    for r in rows(PARAMS):
        shared = r['Shared or built-in'] == 'Shared'
        p = {
            'name': r['Revit name'],
            'kind': 'shared' if shared else 'built-in',
            'guid': r['GUID'] or None,
            'frenchName': r['French name (Quebec list)'] or None,
            'frenchGuid': r['French GUID'] or None,
            'dataType': r['Data type'] or None,
            'unit': r['Unit'] or None,
            'instanceOrType': r['Instance or type'] or None,
            'group': r['Group'] or None,
            'labelEn': r['Label (EN)'] or None,
            'labelFr': r['Label (FR)'] or None,
            'elementTypes': split(r['Element types']),
            'revitCategories': split(r['Revit categories']),
            'firstRequiredAtLod': r['First required at LOD'] or None,
        }
        if shared:
            l = lock.get(p['name'])
            if not l or l['Status'] != 'active':
                errors.append(f"{p['name']} is in names/openbep-parameters.csv but not active in the lock")
            elif l['GUID'] != p['guid']:
                errors.append(f"{p['name']}: GUID differs from the lock")
            else:
                p['since'] = l['Since list version']
        params.append(p)
    active = {p['name'] for p in params}
    active_fr = {p['frenchName'] for p in params if p['frenchName']}

    retired = []
    for r in lock.values():
        if r['Status'] == 'retired':
            retired.append({'name': r['Name'], 'language': 'en', 'guid': r['GUID'], 'replacedBy': split(r['Replaced by'])})
    for r in lock_fr:
        if r['Statut'] == 'retired':
            retired.append({'name': r['Nom'], 'language': 'fr', 'guid': r['GUID'], 'replacedBy': split(r['Remplace par'])})
    for x in retired:
        for n in x['replacedBy']:
            if n not in active and n not in active_fr and not any(n == y['name'] for y in retired):
                errors.append(f"{x['name']} is replaced by {n}, which is not an OpenBEP parameter")

    requested, other = [], []
    for r in rows(OBC):
        st = r['Status']
        if st.startswith('proposed'):
            requested.append({'name': r['OpenBEP name'], 'frenchName': r['OpenBEP French name'] or None,
                              'elementTypes': split(r['Element types']), 'requestedBy': 'Open Building Code',
                              'theirName': r['Open Building Code name'] or None,
                              'theirFrenchName': r['Open Building Code French name'] or None})
        else:
            for their, lang in ((r['Open Building Code name'], 'en'), (r['Open Building Code French name'], 'fr')):
                target = r['OpenBEP name'] if lang == 'en' else (r['OpenBEP French name'] or r['OpenBEP name'])
                if their and their != target:
                    other.append({'name': their, 'language': lang, 'usedBy': 'Open Building Code', 'openbepName': target})
    seen = set()
    other = [o for o in other if not ((o['name'], o['openbepName']) in seen or seen.add((o['name'], o['openbepName'])))]
    taken = active | active_fr
    for q in requested:
        if q['name'] in taken:
            errors.append(f"{q['name']} is listed as requested but OpenBEP already has it: mark it locked in {OBC.name}")

    data = {
        'about': 'OpenBEP shared parameters: the one list other tools read. Built by shared-parameters/sync/build_sync.py; never edit by hand.',
        'source': 'https://github.com/SamuelAB/openbep/tree/main/shared-parameters',
        'url': 'https://openbep.com/names/openbep-parameters.json',
        'format': FORMAT,
        'rules': {
            'names': 'OB_Subject_Property, PascalCase, subject first (OB_SmokeAlarm_Interconnected). Names published before this rule keep their form.',
            'locked': 'A published name, GUID and data type never change and are never deleted. A rename retires the old name and adds a new one.',
            'requests': 'Ask for a new parameter with an issue on https://github.com/SamuelAB/openbep/issues/new?template=parameter-request.yml',
        },
        'counts': {'shared': sum(p['kind'] == 'shared' for p in params), 'builtIn': sum(p['kind'] == 'built-in' for p in params),
                   'retired': len(retired), 'requested': len(requested)},
        'parameters': params,
        'retired': sorted(retired, key=lambda x: (x['language'], x['name'])),
        'requested': sorted(requested, key=lambda x: x['name']),
        'otherNames': sorted(other, key=lambda x: (x['usedBy'], x['name'])),
    }
    return json.dumps(data, ensure_ascii=False, indent=1) + '\n', errors


def main():
    text, errors = build()
    for e in errors:
        print('ERROR:', e)
    if '--check' in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding='utf-8') != text:
            print(f'{OUT.relative_to(ROOT)} is out of date: run python3 shared-parameters/sync/build_sync.py')
            sys.exit(1)
        if errors:
            sys.exit(1)
        print(f'{OUT.relative_to(ROOT)} is up to date')
        return
    OUT.write_text(text, encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)}')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
