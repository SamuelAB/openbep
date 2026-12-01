"""Build the OpenBEP LOD specification data from its single source.

The source is lod/spec.json: levels, BIM uses, parameters (P) and element types (C).
Each element type carries
  g   one-line summary of the geometry at each LOD,
  gx  granular geometry requirements: t (text), f (required from LOD), k (kind), u (BIM uses),
  nx  what is never expected in the model, and where that information lives instead,
  r   parameter requirements: [parameter id, required from LOD, BIM uses, note on a valid value],
  m   the LOD matrix row it follows in the BEP Builder (discipline.row).
RG holds requirement groups: extra parameter rows (same shape as r) that apply on top of the listed element
types (appliesTo) only to the elements a Revit condition picks (where), e.g. structural walls.
Each RG entry has m, the mark shown on its rows ("Structural walls only"); h stays for the IFC IDS text.
RW holds row conditions on the element's own structural material: m (the mark, "Concrete only"), when (the
condition written into the requirement file, {"structuralMaterialClass": [...]}) and rows {element type or RG id:
[parameter ids]}.

Classification codes: uf (UNIFORMAT II), mf (MasterFormat) and oc (OmniClass Table 23) list codes only; every code must be in the
published tables in classifications/ (see classifications/README.md). The build adds CLS to the data: the whole
UNIFORMAT II table, MasterFormat Levels 1 and 2 and OmniClass Table 23 Levels 1 to 3, each plus every deeper code
an element type uses, and the sources (the full tables stay in classifications/);
ufgrp and mfdiv (group names) come from the same tables.

Usage: python3 lod/build_lod.py [--check]
- Writes lod/spec-data.js, which the LOD specification page loads.
- Rewrites the block between /*LOD*/ and /*/LOD*/ in app/bep-builder.html, so the
  Builder's element requirements use exactly the same data.
- Copies lod/illustrations.js (the LOD sketches) between /*ILL*/ and /*/ILL*/ in the app,
  so the LOD matrix can show the same sketches as the specification page.
- With --check, changes nothing and fails if either file is out of date.
Run it after every change to spec.json, then commit the rebuilt files.
"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
APP = os.path.join(root, 'app', 'bep-builder.html')
JS = os.path.join(here, 'spec-data.js')
LEVELS = ['100', '200', '300', '350', '400', '500']
KINDS = {'shape', 'place', 'open', 'zone', 'conn', 'part', 'rec'}


CLS_DIR = os.path.join(root, 'classifications')


def tables():
    uf = json.load(open(os.path.join(CLS_DIR, 'uniformat2.json'), encoding='utf-8'))
    mf = json.load(open(os.path.join(CLS_DIR, 'masterformat.json'), encoding='utf-8'))
    oc = json.load(open(os.path.join(CLS_DIR, 'omniclass23.json'), encoding='utf-8'))
    return uf, mf, oc


def mf_current(mf):
    """MasterFormat rows as OpenBEP lists them: the published table, with later renumbering applied.
    A division with updates shows only its updated Level 2 rows (the old ones were renumbered)."""
    up = {c: t for c, t, *_ in mf.get('updates', [])}
    divs = {c[:2] for c in up}
    rows = {c: t for c, t in mf['codes'] if not (c[:2] in divs and c[3:5] not in ('00', '01', '05', '08'))}
    rows.update(up)
    return rows


def add_cls(d):
    uf, mf, oc = tables()
    ufr, mfr, ocr = dict(uf['codes']), mf_current(mf), dict(oc['codes'])
    used = {x for c in d['C'] for x in c.get('mf', []) + c.get('oc', [])}
    lvl2 = lambda c: len(c) == 8 and c.endswith(' 00')
    d['ufgrp'] = {c: t for c, t in uf['codes'] if len(c) == 3}
    d['mfdiv'] = {c[:2]: t for c, t in mfr.items() if c.endswith('00 00')}
    d['CLS'] = {'uf': [[c, t] for c, t in uf['codes']],
                'mf': [[c, mfr[c]] for c in sorted(mfr, key=lambda c: [int(x) for x in c.split()]) if lvl2(c) or c in used],
                'oc': [[c, t] for c, t in oc['codes'] if len(c.split()) <= 3 or c in used],
                'src': {k: {f: m['meta'][f] for f in ('name', 'edition', 'source', 'url')} for k, m in (('uf', uf), ('mf', mf), ('oc', oc))}}
    errs = [f"{c['id']}: {x} is not in UNIFORMAT II (classifications/uniformat2.json)" for c in d['C'] for x in c.get('uf', []) if x not in ufr]
    errs += [f"{c['id']}: {x} is not in MasterFormat (classifications/masterformat.json)" for c in d['C'] for x in c.get('mf', []) if x not in mfr]
    errs += [f"{c['id']}: {x} is not in OmniClass Table 23 (classifications/omniclass23.json)" for c in d['C'] for x in c.get('oc', []) if x not in ocr]
    return errs


def validate(d):
    errs = add_cls(d)
    for c in d['C']:
        for x in c.get('gx', []):
            if x['f'] not in LEVELS: errs.append(f"{c['id']}: bad LOD {x['f']}")
            if x['k'] not in KINDS: errs.append(f"{c['id']}: bad kind {x['k']}")
            errs += [f"{c['id']}: unknown use {u}" for u in x.get('u', []) if u not in d['uses']]
        errs += [f"{c['id']}: unknown parameter {r[0]}" for r in c['r'] if r[0] not in d['P']]
        errs += [f"{c['id']}: unknown use {u}" for r in c['r'] for u in r[2] if u not in d['uses']]
    ids = {c['id'] for c in d['C']}
    for g in d.get('RG', []):
        errs += [f"group {g['id']}: unknown element type {x}" for x in g['appliesTo'] if x not in ids]
        errs += [f"group {g['id']}: unknown parameter {r[0]}" for r in g['r'] if r[0] not in d['P']]
        errs += [f"group {g['id']}: bad LOD {r[1]}" for r in g['r'] if r[1] not in LEVELS]
        errs += [f"group {g['id']}: unknown use {u}" for r in g['r'] for u in r[2] if u not in d['uses']]
    rg = {g['id']: {r[0] for r in g['r']} for g in d.get('RG', [])}
    own = {c['id']: {r[0] for r in c['r']} for c in d['C']}
    for k, w in d.get('RW', {}).items():
        for o, pids in w.get('rows', {}).items():
            have = own.get(o, rg.get(o))
            if have is None: errs.append(f"row condition {k}: unknown element type {o}")
            else: errs += [f"row condition {k}: {o} has no row {x}" for x in pids if x not in have]
    return errs


def main(check):
    d = json.load(open(os.path.join(here, 'spec.json'), encoding='utf-8'))
    errs = validate(d)
    if errs: sys.exit('spec.json errors:\n' + '\n'.join(errs))
    blob = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
    js = '/* Built by lod/build_lod.py from lod/spec.json. Do not edit. */\nwindow.OPENBEP_LOD=' + blob + ';\n'
    s = open(APP, encoding='utf-8').read()
    a, b = '/*LOD*/', '/*/LOD*/'
    i = s.index(a) + len(a); j = s.index(b, i)
    app = s[:i] + blob + s[j:]
    ill = open(os.path.join(here, 'illustrations.js'), encoding='utf-8').read().strip()
    a, b = '/*ILL*/', '/*/ILL*/'
    i = app.index(a) + len(a); j = app.index(b, i)
    app = app[:i] + '\n' + ill + '\n' + app[j:]
    old_js = open(JS, encoding='utf-8').read() if os.path.exists(JS) else ''
    if check:
        bad = [n for n, ok in (('lod/spec-data.js', old_js == js), ('app/bep-builder.html', app == s)) if not ok]
        if bad: sys.exit('Out of date, run python3 lod/build_lod.py: ' + ', '.join(bad))
        print('LOD data up to date:', len(d['C']), 'element types')
        return
    open(JS, 'w', encoding='utf-8').write(js)
    open(APP, 'w', encoding='utf-8').write(app)
    print(len(d['C']), 'element types,', sum(len(c.get('gx', [])) for c in d['C']), 'geometry requirements,',
          sum(len(c['r']) for c in d['C']), 'parameter requirements')


if __name__ == '__main__':
    main('--check' in sys.argv)
