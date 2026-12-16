#!/usr/bin/env python3
"""Checks the Open Building Code name map (openbuildingcode-names.csv) against OpenBEP's own locks.

Open Building Code (github.com/SamuelAB/openbuildingcode) copies this map and renames its parameters from it, so a
wrong row here becomes a wrong parameter in its checker and its test buildings. This check fails when:
  - a row says "locked in OpenBEP" but a name is not an active parameter of the lock, or its GUID differs;
  - its French name is not in the French lock, or maps to another English parameter;
  - a row says "proposed name, not in OpenBEP yet" but the name is already locked (mark it locked, with its GUID),
    or the name is not subject first (OB_<Subject>_<Property>);
  - a parameter is split into several (OB_Door_ClearWidth; OB_Room_ClearWidth) with a different number of
    English names, French names or GUIDs.

  python3 shared-parameters/sync/check_sync.py
"""
import csv, pathlib, re, sys, uuid

HERE = pathlib.Path(__file__).resolve().parent
SP = HERE.parent
MAP = HERE / 'openbuildingcode-names.csv'


def guid_for(name):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'urn:canbim:parameter:CA_' + name[3:]))


def rows(p):
    return list(csv.DictReader(open(p, encoding='utf-8-sig')))


def split(v):
    return [x.strip() for x in (v or '').split(';') if x.strip()]


def main():
    lock = {r['Name']: r for r in rows(SP / 'OpenBEP_Parameters_Lock.csv')}
    lock_fr = {r['Nom']: r for r in rows(SP / 'OpenBEP_Parameters_Lock_FR.csv')}
    errors, n = [], {'locked': 0, 'proposed': 0}
    for r in rows(MAP):
        old, st = r['Open Building Code name'], r['Status']
        en, fr, gu = split(r['OpenBEP name']), split(r['OpenBEP French name']), split(r['OpenBEP GUID'])
        if st.startswith('locked in OpenBEP'):
            n['locked'] += 1
            if len(gu) != len(en) or (fr and len(fr) != len(en)):
                errors.append(f'{old}: {len(en)} OpenBEP names but {len(fr)} French names and {len(gu)} GUIDs'); continue
            for i, name in enumerate(en):
                L = lock.get(name)
                if not L or L['Status'] != 'active': errors.append(f'{old}: {name} is marked locked but is not an active parameter of the lock'); continue
                if gu[i] != L['GUID']: errors.append(f'{old}: GUID of {name} is {gu[i]} here, {L["GUID"]} in the lock')
                if fr:
                    F = lock_fr.get(fr[i])
                    if fr[i] == name: continue   # same name in both languages: the French list uses the English parameter
                    if not F: errors.append(f'{old}: French name {fr[i]} is not in the French lock')
                    elif F['Equivalent anglais'] != name: errors.append(f'{old}: French {fr[i]} maps to {F["Equivalent anglais"]} in the French lock, not {name}')
        elif st.startswith('proposed name'):
            n['proposed'] += 1
            for name in en:
                if name in lock: errors.append(f'{old}: {name} is now in the lock; mark the row "locked in OpenBEP" with GUID {lock[name]["GUID"]}')
                elif not re.fullmatch(r'OB_[A-Z][A-Za-z0-9]*_[A-Z][A-Za-z0-9]*', name): errors.append(f'{old}: proposed {name} is not subject first (OB_<Subject>_<Property>)')
            if fr and len(fr) != len(en): errors.append(f'{old}: {len(en)} OpenBEP names but {len(fr)} French names')
    if errors:
        print('OPEN BUILDING CODE NAME MAP FAILED'); [print('  ' + e) for e in errors]; sys.exit(1)
    print(f'Open Building Code name map OK: {n["locked"]} rows locked in OpenBEP, {n["proposed"]} proposed; names, French names and GUIDs match the locks')


if __name__ == '__main__':
    main()
