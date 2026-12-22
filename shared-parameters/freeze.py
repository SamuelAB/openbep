#!/usr/bin/env python3
"""Keeps OpenBEP's shared parameter names and GUIDs from changing.

The lock (OpenBEP_Parameters_Lock.csv) lists every OB_ shared parameter ever published: name, GUID,
data type, the list version it first appeared in, and whether it is active or retired. Once a row is
in the lock, its name, GUID and data type never change, and the row is never deleted. A parameter that
is no longer wanted is retired (it stays in the lock and its name and GUID are never used again).

  python3 shared-parameters/freeze.py --check          CI: fails on any change to a locked parameter
  python3 shared-parameters/freeze.py --sync           adds to the shared parameter file every shared
                                                       parameter of lod/spec.json and the BEP Builder
  python3 shared-parameters/freeze.py --add 1.1        locks the new parameters, as first seen in list 1.1
  python3 shared-parameters/freeze.py --retire OB_Name [--replaced-by OB_Other]
"""
import csv, json, pathlib, re, sys, unicodedata, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
SP = ROOT / 'shared-parameters'
TXT = next(SP.glob('OpenBEP_SharedParameters_v*.txt'))
LOCK = SP / 'OpenBEP_Parameters_Lock.csv'
COLS = ['Name', 'GUID', 'Data type', 'Since list version', 'Status', 'Replaced by']
# Parameters that are not on an element type: they sit on Project Information.
PROJECT = [('OB_Building_Identifier', 'TEXT', 1, "Building identifier. The number a city or province would recognize for this building, from the register the BIM execution plan names. Project Information."),
           ('OB_Site_Identifier', 'TEXT', 1, "Site identifier. The lot number of the site in the land register, as written in the BIM execution plan. Project Information.")]


def guid_for(name):
    """GUIDs are hashed from the parameter's first name, which started with CA_ (see README, About the name)."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'urn:canbim:parameter:CA_' + name[3:]))


def ascii_(t):
    t = (t or '').replace('²', '2').replace('³', '3')
    t = unicodedata.normalize('NFD', t)
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', re.sub(r'[^\x20-\x7e]', ' ', t)).strip()


def read_txt():
    head, groups, params = [], [], {}
    for line in TXT.read_text(encoding='utf-8-sig').splitlines():
        f = line.split('\t')
        if f[0] == 'GROUP': groups.append((int(f[1]), f[2]))
        elif f[0] == 'PARAM': params[f[2]] = {'guid': f[1], 'type': f[3], 'group': int(f[5]), 'desc': f[7]}
    return groups, params


def write_txt(groups, params):
    L = ['# This is a Revit shared parameter file.', '# Do not edit manually.', '*META\tVERSION\tMINVERSION', 'META\t2\t1', '*GROUP\tID\tNAME']
    L += [f'GROUP\t{i}\t{n}' for i, n in sorted(groups)]
    L.append('*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE\tDESCRIPTION\tUSERMODIFIABLE')
    for n, p in sorted(params.items(), key=lambda x: (x[1]['group'], x[0])):
        L.append(f"PARAM\t{p['guid']}\t{n}\t{p['type']}\t\t{p['group']}\t1\t{p['desc']}\t1")
    TXT.write_bytes(('\r\n'.join(L) + '\r\n').encode('utf-8'))  # bytes: on Windows, text mode would double the line ends and Revit refuses the file


def sources():
    """Every shared parameter the LOD specification and the BEP Builder name: name -> guid, data type, group, description."""
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    app = (ROOT / 'app' / 'bep-builder.html').read_text(encoding='utf-8')
    i = app.index('const SP={'); sp = json.loads(app[i + 9:app.index('\n', i)].rstrip(';'))
    out, errors = {}, []
    for pid, p in spec['P'].items():
        if p.get('rk') != 'shared' or not p.get('rn'): continue
        m = sp['p'].get(pid)
        if not m: errors.append(f'{p["rn"]} ({pid}) is in lod/spec.json but not in the BEP Builder list (const SP)'); continue
        if m[0] != p['rn'] or m[1] != p.get('guid'): errors.append(f'{p["rn"]} ({pid}): lod/spec.json and the BEP Builder disagree on its name or GUID')
        desc = ascii_(p['l'] + (' (' + p['u'] + ')' if p.get('u') else '') + '. ' + (p.get('d') or ''))[:250]
        prev = out.get(p['rn'])
        if prev and (prev['guid'], prev['type']) != (m[1], m[2]): errors.append(f'{p["rn"]} has two GUIDs or data types in the BEP Builder list')
        out.setdefault(p['rn'], {'guid': m[1], 'type': m[2], 'group': m[3], 'desc': desc})
    for n, t, g, d in PROJECT: out[n] = {'guid': guid_for(n), 'type': t, 'group': g, 'desc': d}
    return out, errors, sp['g']


def read_lock():
    if not LOCK.exists(): return []
    with open(LOCK, encoding='utf-8-sig', newline='') as fh: return list(csv.DictReader(fh))


def write_lock(rows):
    with open(LOCK, 'w', encoding='utf-8', newline='') as fh:
        w = csv.DictWriter(fh, COLS, lineterminator='\n'); w.writeheader()
        for r in sorted(rows, key=lambda r: r['Name']): w.writerow(r)


def check():
    groups, params = read_txt(); src, errors, _ = sources(); lock = read_lock()
    for n, s in src.items():
        p = params.get(n)
        if not p: errors.append(f'{n} is not in {TXT.name}: run freeze.py --sync')
        elif (p['guid'], p['type']) != (s['guid'], s['type']): errors.append(f'{n}: {TXT.name} and the BEP Builder disagree on its GUID or data type')
    seen = {}
    for n, p in params.items():
        if not re.fullmatch(r'OB_[A-Za-z0-9_]+', n): errors.append(f'{n}: a shared parameter name is OB_ then letters, digits or _')
        if p['guid'] in seen: errors.append(f'{n} and {seen[p["guid"]]} have the same GUID')
        seen[p['guid']] = n
    locked = {r['Name']: r for r in lock}
    by_guid = {r['GUID']: r['Name'] for r in lock}
    for r in lock:
        p = params.get(r['Name'])
        if r['Status'] == 'active':
            if not p: errors.append(f'{r["Name"]} is locked (list {r["Since list version"]}) but is gone from {TXT.name}. A locked parameter is never deleted: retire it with freeze.py --retire')
            elif p['guid'] != r['GUID']: errors.append(f'{r["Name"]}: GUID changed from the locked {r["GUID"]} to {p["guid"]}. A locked GUID never changes')
            elif p['type'] != r['Data type']: errors.append(f'{r["Name"]}: data type changed from the locked {r["Data type"]} to {p["type"]}. Add a new parameter and retire this one instead')
        elif r['Status'] == 'retired':
            if p: errors.append(f'{r["Name"]} is retired: its name is never used again')
        else: errors.append(f'{r["Name"]}: status must be active or retired')
    # Major-Medium-Minor inside the property too (Sam, December 2026): the base property first, then what qualifies it, so that
    # every width sorts together (OB_Door_WidthClear, never OB_Door_ClearWidth) and Max or Min comes last (OB_Zoning_HeightMax).
    QUAL = r'(Clear|Design|Required|Measured|Nominal|Gross|Net|Total|Overall|Rated|Actual|Inside|Outside|Inner|Outer|Upper|Lower|Average|Mean|Peak|Max|Maximum|Min|Minimum)(?=[A-Z0-9])'
    for n in params:
        if n in locked and locked[n]['Status'] != 'active': continue
        m = re.fullmatch(r'OB_([A-Z][A-Za-z0-9]*)_([A-Z][A-Za-z0-9]*)', n)
        prop = m.group(2) if m else n[3:]  # an older name without a subject is checked as one property
        if re.match(QUAL, prop): errors.append(f'{n}: put the base property first and its qualifier after it, e.g. OB_Door_WidthClear, not OB_Door_ClearWidth (see README, Names)')
        elif re.search(r'(Max|Maximum|Min|Minimum)(?=[A-Z0-9])', prop): errors.append(f'{n}: Max or Min comes last in the property, e.g. OB_Guard_InfillOpeningMax (see README, Names)')
    for n, p in params.items():
        if n in locked: continue
        if not re.fullmatch(r'OB_[A-Z][A-Za-z0-9]*_[A-Z][A-Za-z0-9]*', n): errors.append(f'{n}: a new parameter is named subject first, then property: OB_<Subject>_<Property> in PascalCase, e.g. OB_SmokeAlarm_Interconnected (see README, Names)')
        if p['guid'] in by_guid: errors.append(f'{n} uses the GUID of the locked parameter {by_guid[p["guid"]]}. A rename is a new parameter with a new GUID')
        elif p['guid'] != guid_for(n): errors.append(f'{n}: a new parameter takes the GUID hashed from its name, {guid_for(n)}')
        else: errors.append(f'{n} is new and not locked yet: run freeze.py --add <list version>')
    if errors:
        print('PARAMETER LOCK FAILED'); [print('  ' + e) for e in errors]; sys.exit(1)
    act = sum(r['Status'] == 'active' for r in lock)
    print(f'Parameter lock OK: {act} active and {len(lock) - act} retired shared parameters; no name, GUID or data type changed')


def sync():
    groups, params = read_txt(); src, errors, gnames = sources()
    if errors: [print('  ' + e) for e in errors]; sys.exit(1)
    have = {i for i, _ in groups}; added = 0
    for n, s in src.items():
        if n in params: continue
        params[n] = s; added += 1
        if s['group'] not in have: groups.append((s['group'], 'OpenBEP ' + gnames[s['group'] - 1])); have.add(s['group'])
    write_txt(groups, params); print(f'{TXT.name}: {len(params)} shared parameters ({added} added)')


def add(version):
    _, params = read_txt(); lock = read_lock(); locked = {r['Name'] for r in lock}; n0 = len(lock)
    for n, p in params.items():
        if n not in locked: lock.append({'Name': n, 'GUID': p['guid'], 'Data type': p['type'], 'Since list version': version, 'Status': 'active', 'Replaced by': ''})
    write_lock(lock); print(f'{LOCK.name}: {len(lock)} parameters ({len(lock) - n0} added as list {version})')


def retire(name, by):
    lock = read_lock(); r = next((r for r in lock if r['Name'] == name), None)
    if not r: sys.exit(f'{name} is not in the lock')
    r['Status'] = 'retired'; r['Replaced by'] = by or ''
    groups, params = read_txt(); params.pop(name, None); write_txt(groups, params); write_lock(lock)
    print(f'{name} retired. Remove it from lod/spec.json and the BEP Builder list too.')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--check']: check()
    elif a[:1] == ['--sync']: sync()
    elif a[:1] == ['--add'] and len(a) == 2: add(a[1])
    elif a[:1] == ['--retire'] and len(a) >= 2: retire(a[1], a[3] if a[2:3] == ['--replaced-by'] and len(a) > 3 else '')
    else: sys.exit(__doc__)
