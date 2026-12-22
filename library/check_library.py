#!/usr/bin/env python3
"""Checks library/families.csv against the parameter manifest and the LOD element types.

Every family must name an element type the manifest knows (so it gets its OpenBEP shared parameters),
a Revit category that element type uses, a known kind, and positive sizes; type names are unique per family.
"""
import csv, json, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
rows = list(csv.DictReader(open(root / 'library/families.csv', encoding='utf-8-sig')))
man = list(csv.DictReader(open(next((root / 'shared-parameters').glob('OpenBEP_Parameters_Manifest*.csv')), encoding='utf-8-sig')))
spec = json.load(open(root / 'lod/spec.json', encoding='utf-8'))
cats = {c['n']: {m for r in c.get('rc', []) for m in re.findall(r'\((OST_\w+)\)', r)} for c in spec['C']}
shared = {}
for m in man:
    if m['Shared or built-in'] == 'Shared':
        shared.setdefault(m['Element type'], set()).add(m['GUID'])

errors, seen, fams = [], set(), {}
for i, r in enumerate(rows, start=2):
    el, fam = r['Element type'], r['Family']
    if el not in cats: errors.append(f'row {i}: element type "{el}" is not in lod/spec.json')
    elif r['Revit category id'] not in cats[el]: errors.append(f'row {i}: {r["Revit category id"]} is not a category of "{el}"')
    if el not in shared: errors.append(f'row {i}: the manifest has no shared parameters for "{el}"')
    if r['Kind'] not in ('box', 'door', 'window'): errors.append(f'row {i}: unknown kind "{r["Kind"]}"')
    if not re.fullmatch(r'OpenBEP_[A-Za-z]+_[A-Za-z0-9-]+', fam): errors.append(f'row {i}: family name "{fam}" does not follow OpenBEP_<Category>_<Name>')
    if not all(t.strip().endswith('.rft') for t in r['Templates'].split(';')): errors.append(f'row {i}: templates must be .rft file names')
    for k in ('Width mm', 'Depth mm', 'Height mm'):
        try:
            if float(r[k]) <= 0: raise ValueError
        except ValueError: errors.append(f'row {i}: {k} must be a positive number')
    if (fam, r['Type']) in seen: errors.append(f'row {i}: type "{r["Type"]}" appears twice in {fam}')
    seen.add((fam, r['Type']))
    first = fams.setdefault(fam, r)
    for k in ('Family (FR)', 'Element type', 'Revit category id', 'Templates', 'Kind', 'Assembly Code', 'Description'):
        if r[k] != first[k]: errors.append(f'row {i}: {k} differs from the first row of {fam}')

# compositions.csv: wall, floor, roof and ceiling types (same rules as CompositionList.cs in the add-in)
CLASSES = {'Concrete', 'Masonry', 'Metal', 'Wood', 'Gypsum', 'Insulation', 'Membrane', 'Glass', 'Finish', 'Plastic', 'Earth', 'Generic'}
WALLFN = {'Exterior', 'Interior', 'Foundation', 'Retaining', 'Soffit', 'Core-shaft'}
LAYERFN = {'Structure', 'Substrate', 'Insulation', 'Finish1', 'Finish2', 'Membrane'}
comps, matfr = {}, {}
for i, r in enumerate(csv.DictReader(open(root / 'library/compositions.csv', encoding='utf-8-sig')), start=2):
    name = r['Composition']
    first = comps.setdefault(name, {'row': r, 'layers': []})['row']
    if first is r:
        if not re.fullmatch(r'OB_(Wall|Floor|Roof|Ceiling)_[A-Za-z0-9-]+(_[A-Za-z0-9-]+)*_\d+', name): errors.append(f'compositions row {i}: name "{name}" does not follow OB_<Kind>_<...>_<total mm>')
        if not name.startswith('OB_' + r['Kind'] + '_'): errors.append(f'compositions row {i}: the name must start with OB_{r["Kind"]}_')
        if (r['Kind'] == 'Wall') != (r['Function'] in WALLFN): errors.append(f'compositions row {i}: walls, and only walls, have a Function')
        if not r['Composition (FR)']: errors.append(f'compositions row {i}: French name missing')
    for k in ('Composition (FR)', 'Kind', 'Function', 'Assembly Code', 'Description'):
        if r[k] != first[k]: errors.append(f'compositions row {i}: {k} differs from the first row of {name}')
    t = float(r['Thickness mm'])
    if r['Layer function'] not in LAYERFN: errors.append(f'compositions row {i}: unknown layer function {r["Layer function"]}')
    if (r['Layer function'] == 'Membrane') != (t == 0): errors.append(f'compositions row {i}: membranes, and only membranes, are 0 mm')
    m = re.fullmatch(r'OB_([A-Za-z]+)_[A-Za-z0-9-]+(_[A-Za-z0-9-]+)?', r['Material'])
    if not m or m.group(1) not in CLASSES: errors.append(f'compositions row {i}: material {r["Material"]} does not follow OB_<Class>_<Material>_<Detail> with one of the 12 classes')
    if matfr.setdefault(r['Material'], r['Material (FR)']) != r['Material (FR)']: errors.append(f'compositions row {i}: {r["Material"]} has two French names')
    comps[name]['layers'].append(t)
for name, c in comps.items():
    if abs(sum(c['layers']) - int(name.rsplit('_', 1)[1])) > 0.5: errors.append(f'{name}: the layers add up to {sum(c["layers"]):g} mm')

# The name spells the build-up: OB_<Kind>_<Type code>_<Layer codes>[_<Ratings>]_<total mm>, codes from assembly-codes.csv.
# Each layer is <Code><mm> (a membrane is its code alone), in the layer order of the type, and its code's material matches.
codes = list(csv.DictReader(open(root / 'library/assembly-codes.csv', encoding='utf-8-sig')))
types = {(r['Kind'], r['Code']): r for r in codes if r['Part'] == 'Type'}
lay = {r['Code']: r for r in codes if r['Part'] in ('Layer', 'Membrane')}
REGIONS, CLIMATES = {'CA', 'US', 'Any'}, {'Any', 'Hot-humid', 'Mixed', 'Cold', 'Very cold'}
layers_of = {}
for r in csv.DictReader(open(root / 'library/compositions.csv', encoding='utf-8-sig')):
    layers_of.setdefault(r['Composition'], []).append(r)
for name, rs in layers_of.items():
    first, parts = rs[0], name.split('_')
    if first['Region'] not in REGIONS: errors.append(f'{name}: Region must be one of {sorted(REGIONS)}')
    if first['Climate'] not in CLIMATES: errors.append(f'{name}: Climate must be one of {sorted(CLIMATES)}')
    if len(parts) < 5: errors.append(f'{name}: needs OB_<Kind>_<Type code>_<Layers>_<total mm>'); continue
    t = types.get((first['Kind'], parts[2]))
    if not t: errors.append(f'{name}: {parts[2]} is not a {first["Kind"]} code in assembly-codes.csv'); continue
    if t['Revit wall function'] and t['Revit wall function'] != first['Function']: errors.append(f'{name}: {parts[2]} walls have the Revit function {t["Revit wall function"]}')
    for rt in parts[4:-1]:
        if not re.fullmatch(r'(FRR|STC|IIC)\d+', rt): errors.append(f'{name}: rating "{rt}" must be FRR<minutes>, STC<n> or IIC<n>')
    toks = parts[3].split('-')
    if len(toks) != len(rs): errors.append(f'{name}: the name lists {len(toks)} layers, the type has {len(rs)}'); continue
    for tok, r in zip(toks, sorted(rs, key=lambda r: int(r['Layer']))):
        m = re.fullmatch(r'([A-Za-z]+?)(\d*)', tok)
        code, mm = m.group(1), m.group(2)
        if code not in lay: errors.append(f'{name}: layer code "{code}" is not in assembly-codes.csv'); continue
        mem = lay[code]['Part'] == 'Membrane'
        if mem != (mm == ''): errors.append(f'{name}: "{tok}" must {"have no" if mem else "end with its"} thickness')
        elif mm and abs(int(mm) - float(r['Thickness mm'])) > 0.5: errors.append(f'{name}: "{tok}" but layer {r["Layer"]} is {r["Thickness mm"]} mm')
        want = 'Insulation' if code in ('WoodStud', 'SteelStud', 'WoodJoist') else lay[code]['Material'].split('_')[1]
        if r['Material'].split('_')[1] != want:  # same material class (a filled stud cavity is insulation)
            errors.append(f'{name}: "{tok}" is {lay[code]["Material"]} but layer {r["Layer"]} is {r["Material"]}')

for e in errors: print('ERROR', e)
print(f'{len(comps)} compositions, {len(matfr)} materials.')
print(f'{len(fams)} families, {len(rows)} types, {sum(len(shared.get(r["Element type"], ())) for r in fams.values())} shared parameters in all. {len(errors)} errors.')
sys.exit(1 if errors else 0)
