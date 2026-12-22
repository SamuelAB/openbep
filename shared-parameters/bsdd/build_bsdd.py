#!/usr/bin/env python3
"""Writes the OpenBEP parameter list as buildingSMART Data Dictionary (bSDD) import files.

  python3 shared-parameters/bsdd/build_bsdd.py            writes openbep-bsdd-en.json and openbep-bsdd-fr.json
  python3 shared-parameters/bsdd/build_bsdd.py --check    CI: fails when the files are out of date

The files follow the bSDD JSON import model (github.com/buildingSMART/bSDD, Documentation/bSDD JSON import model.md,
read 2026-12-06). Nothing here uploads anything: see README.md in this folder for the steps a person takes.
Sources: the shared parameter file and lock (names, GUIDs, data types), lod/spec.json (labels, definitions, units,
element types) and translations/canbim_strings.csv (French definitions).
"""
import csv, json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ORG, DICT, NAME = 'openbep', 'parameters', 'OpenBEP parameters'
REF = json.loads((HERE / 'ref' / 'bsdd_codes.json').read_text(encoding='utf-8'))
UNITS, IFC = set(REF['units']), set(REF['ifcClasses'])
IFC_PROPS, IFC_VALUES = set(REF['ifcProperties']), REF['ifcAllowedValues']
IFC_URI = 'https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/prop/'
# ISO 80000 dimensions (length, mass, time, electric current, temperature, amount of substance, luminous intensity).
DIMENSION = {'mm': '1 0 0 0 0 0 0', 'm': '1 0 0 0 0 0 0', 'm²': '2 0 0 0 0 0 0', 'm³': '3 0 0 0 0 0 0', 'kg': '0 1 0 0 0 0 0', 't': '0 1 0 0 0 0 0',
             'W': '2 1 -3 0 0 0 0', 'kW': '2 1 -3 0 0 0 0', 'Pa': '-1 1 -2 0 0 0 0', 'kPa': '-1 1 -2 0 0 0 0', 'kN': '1 1 -2 0 0 0 0',
             'A': '0 0 0 1 0 0 0', 'kA': '0 0 0 1 0 0 0', 'V': '2 1 -3 -1 0 0 0', 'kV': '2 1 -3 -1 0 0 0', '°C': '0 0 0 0 1 0 0',
             'm/s': '1 0 -1 0 0 0 0', 'km/h': '1 0 -1 0 0 0 0', 'l/s': '3 0 -1 0 0 0 0', 'l': '3 0 0 0 0 0 0', 'cd': '0 0 0 0 0 0 1'}
# OpenBEP unit text -> bSDD unit code, where the two are written differently.
UNIT_MAP = {'L/s': 'l/s', 'L': 'l', 'L/h': 'l/h', 'Ω': 'Ohm', '°': 'deg'}
TYPES = {'TEXT': 'String', 'MULTILINETEXT': 'String', 'YESNO': 'Boolean', 'INTEGER': 'Integer'}


def clean(code):
    return re.sub(r'["#%/\\:`{}\[\]|;<>?~]', '-', code)


def build():
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    txt = next((ROOT / 'shared-parameters').glob('OpenBEP_SharedParameters_v*.txt'))
    version = re.search(r'_v([\d.]+)\.txt$', txt.name).group(1)
    params = {}
    for line in txt.read_text(encoding='utf-8-sig').splitlines():
        f = line.split('\t')
        if f[0] == 'PARAM': params[f[2]] = {'guid': f[1], 'type': f[3], 'desc': f[7]}
    with open(ROOT / 'shared-parameters' / 'OpenBEP_Parameters_Lock.csv', encoding='utf-8-sig', newline='') as fh:
        lock = {r['Name']: r for r in csv.DictReader(fh)}
    with open(ROOT / 'translations' / 'canbim_strings.csv', encoding='utf-8-sig', newline='') as fh:
        fr = {r['en']: r['fr'] for r in csv.DictReader(fh) if r.get('fr')}
    by_rn, values = {}, {}
    for pid, p in spec['P'].items():
        if p.get('rk') != 'shared' or not p.get('rn'): continue
        by_rn.setdefault(p['rn'], p)
        # One name can sit on several element types with a list each (OB_Element_MountingType): the dictionary lists them all.
        for v in (p.get('vr') or {}).get('allowed') or []:
            if v not in values.setdefault(p['rn'], []): values[p['rn']].append(v)
    props_en, props_fr = [], []
    for n in sorted(params, key=str.lower):
        p, s = params[n], by_rn.get(n, {})
        label, _, rest = p['desc'].partition('. ')
        name = re.sub(r'\s*\([^)]*\)$', '', s['l']) if s.get('l') and s.get('u') else (s.get('l') or label)
        definition = s.get('d') or rest or label
        e = {'Code': n, 'Name': name, 'Definition': definition, 'DataType': TYPES.get(p['type'], 'Real'), 'Uid': p['guid'],
             'CountryOfOrigin': 'CA', 'CreatorLanguageIsoCode': 'en-CA', 'Status': 'Active' if lock[n]['Status'] == 'active' else 'Inactive'}
        u = UNIT_MAP.get(s.get('u'), s.get('u'))
        if u in UNITS:
            e['Units'] = [u]
            if u in DIMENSION and e['DataType'] in ('Real', 'Integer'): e['Dimension'] = DIMENSION[u]
        elif s.get('u'): e['Definition'] += f' Unit: {s["u"]}.'
        if s.get('ex'): e['Example'] = str(s['ex'])
        vr = s.get('vr')
        if vr and vr.get('allowed'):   # IFC's three catch-all values go last
            last = [v for v in ('OTHER', 'NOTKNOWN', 'UNSET') if v in values[n]]
            e['AllowedValues'] = [{'Code': str(v), 'Value': str(v)} for v in [v for v in values[n] if v not in last] + last]
        elif vr: e['MinInclusive'], e['MaxInclusive'] = vr['min'], vr['max']
        # The IFC 4.3 property the list maps this parameter to (lod/spec.json, ip), so software can follow the link.
        twin = next((i for i in (s.get('ip') or []) if i in IFC_PROPS), None)
        if twin:
            e['PropertyRelations'] = [{'RelatedPropertyName': twin, 'RelatedPropertyUri': IFC_URI + twin, 'RelationType': 'IsSimilarTo'}]
        if lock[n]['Replaced by']: e['ReplacingObjectCodes'] = [x.strip() for x in lock[n]['Replaced by'].split(';')]
        props_en.append(e)
        f = {'Code': n}
        if s.get('lf'): f['Name'] = re.sub(r'\s*\([^)]*\)$', '', s['lf']) if s.get('u') else s['lf']
        if s.get('d') in fr: f['Definition'] = fr[s['d']]
        if len(f) > 1: props_fr.append(f)
    classes_en, classes_fr = [], []
    for c in spec['C']:
        cps, seen = [], set()
        for pid, lod, uses, note in c.get('r', []):
            p = spec['P'].get(pid, {})
            if p.get('rk') != 'shared' or p.get('rn') not in params or p['rn'] in seen: continue
            seen.add(p['rn'])
            cp = {'Code': clean(f'{c["id"]}-{p["rn"]}'), 'PropertyCode': p['rn'], 'PropertySet': 'OpenBEP', 'Description': f'Asked from LOD {lod} when a BIM use of the plan needs it.' if uses else 'Optional: asked only when the owner switches it on.'}
            u = UNIT_MAP.get(p.get('u'), p.get('u'))
            if u in UNITS: cp['Unit'] = u
            cps.append(cp)
        ifc = [x for x in dict.fromkeys(re.findall(r'Ifc[A-Za-z]+', c.get('ifc') or '')) if x in IFC]
        cats = [re.sub(r'\s*\(.*$', '', r) for r in c.get('rc', []) if 'OST_' in r]
        e = {'Code': c['id'], 'Name': c['n'], 'ClassType': 'Class', 'Status': 'Active',
             'Definition': f'{c["n"]}: an element type of the OpenBEP level of development specification.' + (f' Revit categories: {", ".join(cats)}.' if cats else ''),
             'CountryOfOrigin': 'CA', 'CreatorLanguageIsoCode': 'en-CA', 'ClassProperties': cps}
        if ifc: e['RelatedIfcEntityNamesList'] = ifc
        classes_en.append(e)
        if c.get('nf'): classes_fr.append({'Code': c['id'], 'Name': c['nf']})
    head = {'ModelVersion': '2.0', 'OrganizationCode': ORG, 'DictionaryCode': DICT, 'DictionaryName': NAME, 'DictionaryVersion': version}
    en = {**head, 'LanguageIsoCode': 'en-CA', 'LanguageOnly': False, 'UseOwnUri': False, 'License': 'CC-BY-4.0',
          'LicenseUrl': 'https://creativecommons.org/licenses/by/4.0/', 'MoreInfoUrl': 'https://openbep.com/names/',
          'QualityAssuranceProcedure': 'OpenBEP parameter lock: a published name, GUID and data type never change',
          'QualityAssuranceProcedureUrl': 'https://github.com/SamuelAB/openbep/blob/main/shared-parameters/GOVERNANCE.md',
          'Status': 'Preview', 'Classes': classes_en, 'Properties': props_en}
    frd = {**head, 'LanguageIsoCode': 'fr-CA', 'LanguageOnly': True, 'Classes': classes_fr, 'Properties': props_fr}
    return {'openbep-bsdd-en.json': en, 'openbep-bsdd-fr.json': frd}


def validate(files):
    """The rules of the import model this script can check without bSDD."""
    en, errors = files['openbep-bsdd-en.json'], []
    codes = set()
    for p in en['Properties']:
        if p['Code'].lower() in codes: errors.append(f'duplicate property code {p["Code"]}')
        codes.add(p['Code'].lower())
        if len(p['Code']) > 100 or re.search(r'["#%/\\:`{}\[\]|;<>?~]', p['Code']): errors.append(f'bad code {p["Code"]}')
        if p['DataType'] not in ('Boolean', 'Character', 'Integer', 'Real', 'String', 'Time'): errors.append(f'bad data type on {p["Code"]}')
        if not p.get('Name') or not p.get('Definition'): errors.append(f'{p["Code"]} has no name or definition')
        for u in p.get('Units', []):
            if u not in UNITS: errors.append(f'{p["Code"]}: unit {u} is not a bSDD unit code')
    ccodes = set()
    for c in en['Classes']:
        if c['Code'].lower() in ccodes or c['Code'].lower().startswith(('ifc', 'pset')): errors.append(f'bad class code {c["Code"]}')
        ccodes.add(c['Code'].lower())
        for cp in c['ClassProperties']:
            if cp['PropertyCode'].lower() not in codes: errors.append(f'{c["Code"]} uses unknown property {cp["PropertyCode"]}')
    if not re.fullmatch(r'\d+(\.\d+){0,2}', en['DictionaryVersion']): errors.append('bad dictionary version')
    return errors


if __name__ == '__main__':
    files = build(); errors = validate(files)
    if errors: print('BSDD FILES FAILED'); [print('  ' + e) for e in errors]; sys.exit(1)
    stale = []
    for name, data in files.items():
        out = json.dumps(data, ensure_ascii=False, indent=1) + '\n'; path = HERE / name
        if '--check' in sys.argv:
            if not path.exists() or path.read_text(encoding='utf-8') != out: stale.append(name)
        else: path.write_text(out, encoding='utf-8')
    if stale: sys.exit('Out of date: ' + ', '.join(stale) + '. Run python3 shared-parameters/bsdd/build_bsdd.py')
    en, fr = files['openbep-bsdd-en.json'], files['openbep-bsdd-fr.json']
    print(f'bSDD files {"up to date" if "--check" in sys.argv else "written"}: {len(en["Properties"])} properties, {len(en["Classes"])} classes, '
          f'{sum(len(c["ClassProperties"]) for c in en["Classes"])} class properties, {sum("PropertyRelations" in p for p in en["Properties"])} linked to an IFC 4.3 property, {sum("AllowedValues" in p for p in en["Properties"])} with allowed values; French names for {sum("Name" in p for p in fr["Properties"])} properties, French definitions for {sum("Definition" in p for p in fr["Properties"])}')
