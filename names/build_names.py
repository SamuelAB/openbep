#!/usr/bin/env python3
"""Build the naming standards page (names/template.html) and its CSV downloads.

Sources, never edited here:
- shared-parameters/OpenBEP_SharedParameters_v0.1.txt   (every OB_ shared parameter, GUID, group)
- shared-parameters/OpenBEP_Parameters_Lock_FR.csv     (French name and GUID of each shared parameter)
- shared-parameters/OpenBEP_Parameters_Manifest_v0.1.csv (labels, element types, LOD, built-ins)
- lod/spec.json                                          (labels of shared parameters not yet in the manifest)
- docs/graphics-and-materials-standard.md                (materials, line, text and dimension tables)
- library/families.csv                                   (family names)
- library/compositions.csv                               (wall, floor, roof and ceiling types and their layers)
- docs/naming-rules.md                                   (rules for every name, model files, levels, views)

Writes:
- the block between /*NAMES*/ and /*/NAMES*/ in names/index.html (the English master)
- names/fr/index.html: the French page, built from the master with translations/build_pages.py, plus the French
  for the English text in the lists (block /*T*/), all from translations/canbim_strings.csv. A string with no
  French is listed, and --check fails on it.
- names/ja/index.html and names/ja/openbep-naming-rules.csv: the Japanese edition. Japanese from the ja column of
  translations/canbim_strings.csv, plus names/japan.json: what Japan does differently (MLIT level codes 1F, B1F, RF,
  P1F, the example building, labels for list items whose French lives in docs/, text adapted to Japanese practice).
  Codes stay English. --check fails on a string with no Japanese too.
- parameters/card.json, fr/card.json, ja/card.json: each parameter as the parameters page shows it, for the LOD panel of
  the example pages
- names/openbep-naming-rules.csv, openbep-parameters.csv, openbep-materials.csv, openbep-lines.csv, openbep-text.csv, openbep-families.csv

Run `python3 names/build_names.py` after changing a source, or `--check` (CI) to fail when out of date.
"""
import collections
import csv, io, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'translations'))
import build_pages  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'names'
SP = ROOT / 'shared-parameters'
DOC = ROOT / 'docs' / 'graphics-and-materials-standard.md'


def lod_key(v):
    m = re.match(r'\d+', v or '')
    return int(m.group()) if m else 999


def parameters():
    txt = (SP / 'OpenBEP_SharedParameters_v0.1.txt').read_text(encoding='utf-8')
    groups, shared = {}, {}
    for line in txt.splitlines():
        f = line.split('\t')
        if f[0] == 'GROUP':
            groups[f[1]] = f[2].replace('OpenBEP ', '', 1)
        elif f[0] == 'PARAM':
            shared[f[2]] = {'guid': f[1], 'type': f[3], 'group': f[5]}
    rows = {}
    with open(SP / 'OpenBEP_Parameters_Manifest_v0.1.csv', encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            n = r['Parameter (Revit name)']
            p = rows.setdefault(n, {
                'name': n, 'kind': 'Built-in' if r['Shared or built-in'] == 'Built-in' else 'Shared',
                'guid': r['GUID'], 'type': r['Data type'], 'unit': r['Unit'], 'scope': r['Instance or type'],
                'group': r['Group'], 'en': r['Label (EN)'], 'fr': r['Label (FR)'], 'els': [], 'lod': '',
                'ex': r['Example value'], 'desc': r['Description']})
            # A few parameters are set on the type for some element types and on the instance for others.
            if r['Instance or type'] and p['scope'] != r['Instance or type']:
                p['scope'] = 'both'
            if 'Optional' in r['BIM uses that need it']:
                p['opt'] = 1
            if r['Element type'] and r['Element type'] not in p['els']:
                p['els'].append(r['Element type'])
            if r['Required from LOD'] and (not p['lod'] or lod_key(r['Required from LOD']) < lod_key(p['lod'])):
                p['lod'] = r['Required from LOD']
            if r['Element type'] and r['Required from LOD']:
                # The manifest can list an element type more than once (one row per BIM use): keep the earliest LOD.
                q = p.setdefault('req', {})
                if r['Element type'] not in q or lod_key(r['Required from LOD']) < lod_key(q[r['Element type']]):
                    q[r['Element type']] = r['Required from LOD']
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    by_rn = {}
    def walk(o):
        if isinstance(o, dict):
            if o.get('rn') and o.get('l'):
                by_rn.setdefault(o['rn'], o)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(spec)
    by_rn.update(view_parameters())
    # Parameters on Project Information, not on an element type (shared-parameters/freeze.py PROJECT).
    by_rn.update({
        'OB_Building_Identifier': {'l': 'Building identifier', 'lf': 'Identifiant du bâtiment', 'sc': 'instance', 'els': ['Project information'], 'ex': 'SSC-0412',
                                  'd': 'The number a city or province would recognize for this building, from the register the BIM execution plan names.'},
        'OB_Site_Identifier': {'l': 'Site identifier', 'lf': 'Identifiant du site', 'sc': 'instance', 'els': ['Project information'], 'ex': 'Lot 1 234 567',
                              'd': 'The lot number of the site in the land register, as written in the BIM execution plan.'}})
    for n, s in shared.items():
        p = rows.get(n)
        if p is None:
            src = by_rn.get(n, {})
            p = rows[n] = {'name': n, 'kind': 'Shared', 'guid': s['guid'], 'type': s['type'], 'unit': src.get('u') or '',
                           'scope': src.get('sc') or '', 'group': groups[s['group']], 'en': src.get('l', ''),
                           'fr': src.get('lf', ''), 'els': list(src.get('els', [])), 'lod': '', 'ex': src.get('ex') or '', 'desc': src.get('d', '')}
        else:
            p['guid'], p['type'], p['group'] = s['guid'], s['type'], groups[s['group']]
    # LOD per element type straight from the LOD spec, for parameters the manifest doesn't list there yet.
    for c in spec['C']:
        for key, lod, *_ in c['r']:
            p = rows.get((spec['P'].get(key) or {}).get('rn'))
            if p is not None and c['n'] not in p.get('req', {}):
                p.setdefault('req', {})[c['n']] = lod
                if c['n'] not in p['els']:
                    p['els'].append(c['n'])
                if not p['lod'] or lod_key(lod) < lod_key(p['lod']):
                    p['lod'] = lod
    # French name of each shared parameter (shared-parameters/build_fr.py): own name and GUID, same data type.
    with open(SP / 'OpenBEP_Parameters_Lock_FR.csv', encoding='utf-8-sig', newline='') as fh:
        fr = {r['Equivalent anglais']: r for r in csv.DictReader(fh) if r['Statut'] == 'active'}
    for n, p in rows.items():
        if p['kind'] != 'Shared': continue
        f = fr.get(n)
        p['frn'], p['frg'] = (f['Nom'], f['GUID']) if f else (n, p['guid'])
    for p in rows.values():
        p['req'] = sorted(p.get('req', {}).items(), key=lambda x: (lod_key(x[1]), x[0]))
    missing = [n for n, p in rows.items() if p['kind'] == 'Shared' and n not in shared]
    if missing:
        sys.exit('Shared in the manifest but not in the shared parameter file: ' + ', '.join(missing))
    return sorted(rows.values(), key=lambda p: (p['kind'] != 'Shared', p['group'], p['name'].lower()))


def categories():
    """Revit categories of each element type, from the LOD spec ('Doors (OST_Doors)' -> 'Doors').
    Element types with no Revit category (roads, rail, power lines) get none."""
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    out = {}
    for c in spec['C']:
        cats = [m.group(1) for m in (re.match(r'(.+?) \(OST_', x) for x in c.get('rc') or []) if m]
        out[c['n']] = list(dict.fromkeys(cats))
    return out


def element_ids():
    """Element type name -> its id on the LOD page (lod/#door), so the parameters page can link each element type."""
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    return {c['n']: c['id'] for c in spec['C']}


def tables_after(md, heading):
    """Rows (list of dicts) of the first Markdown table after an exact heading line."""
    lines = md.splitlines()
    i = lines.index(heading)
    while not lines[i].startswith('|'):
        i += 1
    head = [c.strip() for c in lines[i].strip('|').split('|')]
    out = []
    for line in lines[i + 2:]:
        if not line.startswith('|'):
            break
        cells = [clean(c) for c in re.split(r'(?<!\\)\|', line.strip()[1:-1])]
        out.append(dict(zip(head, cells)))
    return out


def clean(s):
    return s.strip().replace('`', '').replace('\\_', '_').replace('\\|', '|').replace('**', '')


def graphics():
    md = DOC.read_text(encoding='utf-8')
    classes = re.search(r'Classes are fixed: ([^.]+)\.', md).group(1).split(', ')
    mats = [{'name': r['Name'], 'cls': r['Class'], 'use': r['Used in'], 'cnt': r['Counted'], 'fr': r['Matériau (FR)']}
            for r in tables_after(md, '### Official list')]
    patterns = [{'name': r['Name'], 'dash': r['Dashes and gaps (mm)'], 'use': r['Used for'], 'fr': r['Nom (FR)']}
                for r in tables_after(md, '### Line patterns (lengths on paper)')]
    pens = [{'pen': r['Pen'], 'w': [r[k] for k in ('1:10', '1:20', '1:50', '1:100', '1:200', '1:500')],
             'use': r['Used for'], 'fr': r['Usage (FR)']} for r in tables_after(md, '### Model line weights (mm on paper)')]
    imp = tables_after(md, '### Model line weights, imperial projects (inches on paper)')
    for x, r in zip(pens, imp):
        x['in'] = [r[k] for k in ('1" = 1\'-0"', '1/2" = 1\'-0"', '1/4" = 1\'-0"', '1/8" = 1\'-0"', '1/16" = 1\'-0"', '1/32" = 1\'-0"')]
    for x, r in zip(pens, tables_after(md, '### Annotation line weights')):
        x['an'], x['ani'] = r['Metric (mm)'], r['Imperial (in)']
    assert len(pens) == 16 and len(imp) == 16 and all('an' in x for x in pens), 'Revit has 16 pens: the three pen tables need 16 rows each'
    sec = md.split('### Line styles', 1)[1].split('###', 1)[0]
    styles = re.findall(r'`(OB_\d_[A-Za-z]+)`', sec)
    objs = [{'cat': r['Category'], 'proj': r['Projection pen'], 'cut': r['Cut pen'], 'pat': r['Pattern']}
            for r in tables_after(md, '### Object styles (key categories)')]
    text = [{'name': r['Name'], 'font': r['Font'], 'h': r['Height (mm)'], 'use': r['Used for'], 'fr': r['Usage (FR)']}
            for r in tables_after(md, '### Text types')]
    dims = [{'name': r['Name'], 'units': r['Units'], 'text': r['Text'], 'use': r['Used for']}
            for r in tables_after(md, '### Dimension types')]
    arrows = re.findall(r'`(OB_(?:Arrow|Tick)_[A-Za-z0-9_]+)`', md)
    return {'classes': classes, 'materials': mats, 'patterns': patterns, 'pens': pens, 'styles': styles,
            'objects': objs, 'text': text, 'dims': dims, 'arrows': list(dict.fromkeys(arrows))}


def naming():
    md = (ROOT / 'docs' / 'naming-rules.md').read_text(encoding='utf-8')
    rules = [{'rule': r['Rule'], 'yes': r['Write'], 'no': r['Not'], 'fr': r['Règle (FR)']}
             for r in tables_after(md, '## Rules for every name')]
    pattern = re.search(r'## Model files\n\n`([^`]+)`', md).group(1)
    example = re.search(r'Example: `([^`]+\.rvt)`', md).group(1)
    disc = [{'code': r['Code'], 'en': r['Model'], 'fr': r['Modèle (FR)']} for r in tables_after(md, '## Model files')]
    phases = [{'code': r['Code'], 'en': r['Phase'], 'fr': r['Phase (FR)']} for r in tables_after(md, '### Phases')]
    sets = [{'code': r['Code'], 'en': r['Folder'], 'holds': r['Holds'], 'fr': r['Ensemble (FR)']}
            for r in tables_after(md, '### Drawing sets')]
    vtypes = [{'code': r['Type'], 'en': r['View'], 'fr': r['Vue (FR)']} for r in tables_after(md, '### View types')]
    vsec = md.split('## Views', 1)[1]
    view_pattern = re.search(r'`(<PHASE>[^`]+)`', vsec).group(1)
    view_example = re.search(r'Example: `([^`]+)`', vsec).group(1)
    levels = [{'code': r['Code'], 'en': r['Level'], 'story': r['Building Story'], 'fr': r['Niveau (FR)']}
              for r in tables_after(md, '## Levels')]
    building = [{'code': r['Code'], 'z': float(r['Elevation (m)']), 'story': r['Building Story'] == 'Yes'}
                for r in tables_after(md, '### Example building')]
    browser_params = [{'n': r['Browser level'], 'p': r['Revit parameter'], 'by': r['Set by']}
                      for r in tables_after(md, '### Project browser')]
    templ = re.search(r'### View templates\n\n`([^`]+)`, for example `([^`]+)`', md)
    templates = [{'name': r['Template'], 'type': r['View type'], 'set': r['Set'], 'scale': r['Scale'], 'pf': r['Phase filter']}
                 for r in tables_after(md, '#### Template list')]
    tree = []
    for line in md.split('### Example project browser', 1)[1].split('\n## ', 1)[0].splitlines():
        m = re.match(r'( *)- (.+)', line)
        if m:
            tree.append([len(m.group(1)) // 2, m.group(2).strip()])
    builtins = [{'name': r['Parameter'], 'job': r['Job'], 'ex': r['Example'], 'fr': r['Rôle (FR)']}
                for r in tables_after(md, '## Built-in parameters with a fixed job')]
    pfilters = [{'name': r['Filter'], 'shows': r['Shows'], 'use': r['Use it for'], 'keep': r['Keep'],
                 'st': [r['New'], r['Existing'], r['Demolished'], r['Temporary']]}
                for r in tables_after(md, '### Phase filters')]
    poverrides = [{'status': r['Status'], 'lines': r['Projection and cut lines'], 'pattern': r['Pattern'],
                   'half': r['Halftone'], 'fill': r['Cut and surface patterns']}
                  for r in tables_after(md, '### Phase graphic overrides')]
    sheet = re.search(r'## Sheets\n\n`([^`]+)`, for example `([^`]+)`', md)
    letters = [{'code': r['Letter'], 'en': r['Discipline'], 'fr': r['Discipline (FR)']} for r in tables_after(md, '## Sheets')]
    series = [{'code': r['Series'], 'en': r['Holds'], 'fr': r['Série (FR)']} for r in tables_after(md, '### Sheet series')]
    room = re.search(r'## Rooms\n\n(.+?)\n', md).group(1)
    return {'pfilters': pfilters, 'poverrides': poverrides, 'sheet': sheet.group(1), 'sheetEx': sheet.group(2), 'letters': letters, 'series': series,
            'room': clean(room), 'rules': rules, 'file': pattern, 'fileEx': example, 'disc': disc, 'phases': phases, 'sets': sets,
            'vtypes': vtypes, 'view': view_pattern, 'viewEx': view_example, 'builtins': builtins,
            'levels': levels, 'building': building, 'browser': browser_params, 'tree': tree,
            'template': templ.group(1), 'templateEx': templ.group(2), 'templates': templates}


def view_parameters():
    md = (ROOT / 'docs' / 'naming-rules.md').read_text(encoding='utf-8')
    return {r['Name']: {'l': r['Label (EN)'], 'lf': r['Label (FR)'], 'd': r['Holds'], 'sc': 'instance', 'els': ['Views']}
            for r in tables_after(md, '### View parameters')}


def families():
    out = {}
    with open(ROOT / 'library' / 'families.csv', encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            f = out.setdefault(r['Family'], {'name': r['Family'], 'fr': r['Family (FR)'], 'el': r['Element type'],
                                             'tpl': r['Templates'], 'types': []})
            f['types'].append(r['Type'])
    return list(out.values())


def compositions():
    out = {}
    with open(ROOT / 'library' / 'compositions.csv', encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            c = out.setdefault(r['Composition'], {'name': r['Composition'], 'fr': r['Composition (FR)'], 'kind': r['Kind'],
                                                  'fn': r['Function'], 'code': r['Assembly Code'], 'reg': r['Region'],
                                                  'clim': r['Climate'], 'desc': r['Description'], 'layers': []})
            c['layers'].append({'fn': r['Layer function'], 'mat': r['Material'], 'fr': r['Material (FR)'], 'mm': float(r['Thickness mm'] or 0)})
    return list(out.values())


def assembly_codes():
    """The codes a wall, floor, roof or ceiling type name is spelled with (library/assembly-codes.csv)."""
    with open(ROOT / 'library' / 'assembly-codes.csv', encoding='utf-8-sig') as fh:
        return [{'part': r['Part'], 'kind': r['Kind'], 'code': r['Code'], 'en': r['Meaning'], 'fr': r['Meaning (FR)'],
                 'mat': r['Material']} for r in csv.DictReader(fh)]


def csv_text(head, rows):
    b = io.StringIO()
    w = csv.writer(b, lineterminator='\r\n')
    w.writerow(head)
    w.writerows(rows)
    return '﻿' + b.getvalue()


def shown_in_english(P, G, F, N, page, C=(), AC=()):
    """Every English text the page shows from the lists (it goes through t() in the page script), plus the
    page script's own t('...') strings."""
    out = []
    for p in P:
        out += [p['kind'], p['note'], p['group'], p.get('aff', '')] + p['els'] + ([p['fmt']] if p.get('fmt') and not p.get('vals') else [])
        out += [p.get('fill', ''), p.get('part', '')] + [a for a, _ in p.get('list', [])]
    out += [x['story'] for x in N['levels']] + [x['by'] for x in N['browser']] + ['Sort', '{1} (OpenBEP shared parameter)'] + [x['p'] for x in N['browser'] if 'OpenBEP shared' not in x['p']] + [N['room'], 'Deleted']
    for x in N['pfilters']:
        out += [x['shows'], x['use'], x['keep']] + x['st']
    for x in N['poverrides']:
        out += [x['status'], x['lines'], x['half'], x['fill']] + ([x['pattern']] if not x['pattern'].startswith('OB_') else [])
    out += [b['ex'] for b in N['builtins']]
    out += [x['holds'] for x in N['sets']] + [m['cnt'] for m in G['materials']] + [m['use'] for m in G['materials']]
    out += [x['pf'] for x in N['templates'] if x['pf'].startswith('None')] + [x['use'] for x in G['patterns']]
    out += ['Wall', 'Floor', 'Roof', 'Ceiling', 'Exterior', 'Interior', 'Walls', 'Floors', 'Roofs', 'Ceilings',
            'Canada', 'United States', 'Anywhere']
    out += [c['desc'] for c in C] + [c['clim'] for c in C] + [x['en'] for x in AC]
    out += [x['cat'] for x in G['objects']] + [d['use'] for d in G['dims']] + [f['el'] for f in F]
    script = page[page.index('/*/NAMES*/'):]
    out += [m.replace("\\'", "'") for m in re.findall(r"\bt\('((?:[^'\\]|\\.)*)'", script)]
    return [x for x in dict.fromkeys(out) if x and re.search(r'[a-z]', x)]


def french(P, G, F, N, page, master='names/index.html', C=(), AC=()):
    """The French page and the strings it still lacks."""
    with open(ROOT / 'translations' / 'canbim_strings.csv', encoding='utf-8-sig', newline='') as fh:
        rows = list(csv.DictReader(fh))
    table = {build_pages.norm(r['en']): r['fr'] for r in rows if r.get('fr')}
    missing = set()
    T = {}
    for en in shown_in_english(P, G, F, N, page, C, AC):
        fr = table.get(build_pages.norm(en))
        if fr:
            T[en] = fr
        else:
            missing.add(en)
    out = build_pages.translate(page, 'fr', table, missing, master)
    a, b = '/*T*/', '/*/T*/'
    i, j = out.index(a) + len(a), out.index(b)
    out = out[:i] + json.dumps(T, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + out[j:]
    return out, sorted(missing)


def japanese(P, G, F, N, C, page, master='names/index.html'):
    """The Japanese edition: page, naming-rules CSV rows, and the strings it still lacks."""
    J = json.loads((OUT / 'japan.json').read_text(encoding='utf-8'))
    with open(ROOT / 'translations' / 'canbim_strings.csv', encoding='utf-8-sig', newline='') as fh:
        rows = list(csv.DictReader(fh))
    table = {build_pages.norm(r['en']): r['ja'] for r in rows if r.get('ja')}
    for d in (J['labels'], J['text']):
        table.update({build_pages.norm(k): v for k, v in d.items()})
    ja = lambda en: table.get(build_pages.norm(en or ''), '')
    codes = sorted(J['levelCodes'].items(), key=lambda x: -len(x[0]))
    def recode(o):
        if isinstance(o, str):
            for a, b in codes:
                o = re.sub(r'(?<![A-Z0-9.-])' + re.escape(a) + r'(?![A-Z0-9])', b, o)
            return o
        if isinstance(o, list):
            return [recode(x) for x in o]
        if isinstance(o, dict):
            return {k: recode(v) for k, v in o.items()}
        return o
    for k, v in J['text'].items():  # list text the level codes were swapped in (the room numbers rule)
        table.setdefault(build_pages.norm(recode(k)), v)
    # Lists: Japanese labels go where the French ones sit (the page shows .fr on every page but English).
    Nj = recode({k: v for k, v in N.items() if k not in ('levels', 'building')})
    Nj['levels'] = [{'code': x['code'], 'en': x['en'], 'story': x['story'], 'fr': x['ja']} for x in J['levels']]
    Nj['building'] = J['building']
    Nj['fileEx'] = J['fileEx']
    for k, f in (('rules', 'rule'), ('builtins', 'job'), ('disc', 'en'), ('phases', 'en'), ('vtypes', 'en'),
                 ('letters', 'en'), ('series', 'en')):
        for x in Nj[k]:
            x['fr'] = ja(x[f])
    for x in Nj['sets']:
        x['fr'] = J['sets'].get(x['en'], '')
    Pj = [dict(p, fr=ja(p['en']), frn=p['name'] if p.get('frn') else p.get('frn'), frg=p['guid'] if p.get('frn') else p.get('frg'))
          for p in P]
    Gj = dict(G, materials=[dict(m, fr='') for m in G['materials']], patterns=[dict(x, fr='') for x in G['patterns']],
              pens=[dict(x, fr=ja(x['use'])) for x in G['pens']], text=[dict(x, fr=ja(x['use'])) for x in G['text']])
    Fj = [dict(f, fr='') for f in F]
    Cj = [dict(c, fr='', layers=[dict(l, fr='') for l in c['layers']]) for c in C]
    AC = assembly_codes()
    data = json.dumps({'P': Pj, 'G': Gj, 'F': Fj, 'N': Nj, 'EC': categories(), 'EI': element_ids(), 'C': Cj, 'AC': AC, 'A': AFFECTS, 'MF': spec_sections('mf'), 'UF': spec_sections('uf')}, ensure_ascii=False, separators=(',', ':'))
    a, b = '/*NAMES*/', '/*/NAMES*/'
    i, j = page.index(a) + len(a), page.index(b)
    page = page[:i] + 'const D=' + data + ';' + page[j:]
    missing, T = set(), {}
    for en in shown_in_english(Pj, Gj, Fj, Nj, page, C, AC):
        t = ja(en)
        if t:
            T[en] = t
        else:
            missing.add(en)
    out = build_pages.translate(page, 'ja', table, missing, master)
    a, b = '/*T*/', '/*/T*/'
    i, j = out.index(a) + len(a), out.index(b)
    out = out[:i] + json.dumps(T, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + out[j:]
    # 計画 mark beside the wordmark, as on every Japanese page; the drawing's sample names in Japanese practice.
    out = re.sub(r'(<a class="home"[^>]*>)OpenBEP(</a>)', lambda m: m.group(1) + build_pages.KANJI_MARK + 'OpenBEP' + m.group(2), out, count=1)
    if '<figure class="nm-ill">' in out:
        k, e = out.index('<figure class="nm-ill">'), out.index('</figure>')
        fig = recode(out[k:e])
        for x, y in J['illustration']:
            fig = fig.replace(x, y)
        out = out[:k] + fig + out[e:]
    # The naming-rules CSV of this edition sits beside the page.
    out = out.replace('href="../openbep-naming-rules.csv"', 'href="openbep-naming-rules.csv"')
    out = out.replace('href="../../names/openbep-naming-rules.csv"', 'href="../../names/ja/openbep-naming-rules.csv"')
    return out, naming_csv(Nj, 'Label (JA)'), sorted(missing)


def naming_csv(N, label='Label (FR)'):
    return csv_text(
            ['List', 'Code or rule', 'Meaning or example', 'Not', label],
            [['Rule for every name', r['rule'], r['yes'], r['no'], r['fr']] for r in N['rules']] +
            [['Model file name', N['file'], N['fileEx'], '', '']] +
            [['Discipline code', d['code'], d['en'], '', d['fr']] for d in N['disc']] +
            [['View name', N['view'], N['viewEx'], '', '']] +
            [['View template name', N['template'], N['templateEx'], '', '']] +
            [['View template', x['name'], x['type'] + ', ' + x['set'] + ', ' + x['scale'] + ', ' + x['pf'], '', ''] for x in N['templates']] +
            [['Level code', x['code'], x['en'] + ' (Building Story: ' + x['story'] + ')', '', x['fr']] for x in N['levels']] +
            [['Phase code', x['code'], x['en'], '', x['fr']] for x in N['phases']] +
            [['Drawing set code', x['code'], x['en'] + ': ' + x['holds'], '', x['fr']] for x in N['sets']] +
            [['View type code', x['code'], x['en'], '', x['fr']] for x in N['vtypes']] +
            [['Phase filter', x['name'], x['shows'] + ': ' + x['use'] + ('' if x['keep'] == 'Deleted' else
              ' (new ' + x['st'][0] + ', existing ' + x['st'][1] + ', demolished ' + x['st'][2] + ', temporary ' + x['st'][3] + ')'),
              'Deleted' if x['keep'] == 'Deleted' else '', '']
             for x in N['pfilters']] +
            [['Phase graphic override', x['status'], x['lines'] + ', pattern ' + x['pattern'] + ', halftone ' + x['half'] +
              ', cut and surface patterns ' + x['fill'], '', ''] for x in N['poverrides']] +
            [['Sheet number', N['sheet'], N['sheetEx'], '', '']] +
            [['Sheet discipline letter', x['code'], x['en'], '', x['fr']] for x in N['letters']] +
            [['Sheet series', x['code'], x['en'], '', x['fr']] for x in N['series']] +
            [['Room number', 'Storey number + three digits', N['room'], '', '']] +
            [['Built-in parameter', b['name'], b['job'] + (' (' + b['ex'] + ')' if b['ex'] else ''), '', b['fr']]
             for b in N['builtins']])


# What each parameter affects: what goes wrong on the project when its value is wrong. Sorted by hand in
# names/parameter-affects.csv, one row per parameter; the topics come in the order of AFFECTS.
AFFECTS = ['Zoning and permit', 'Fire safety', 'Exits, access and wayfinding', 'Sound', 'Structure and loads',
           'Air, heat and energy', 'Water and drainage', 'Power, lighting and communications', 'Roads, rail and airports',
           'Environment and carbon', 'Quantities, size and cost', 'Asset records and maintenance', 'Model records and trust']


def affects(P):
    with open(OUT / 'parameter-affects.csv', encoding='utf-8-sig', newline='') as fh:
        a = {r['Revit name']: r['Affects'] for r in csv.DictReader(fh)}
    bad = [n for n, t in a.items() if t not in AFFECTS]
    missing = [p['name'] for p in P if not a.get(p['name'])]
    if bad or missing:
        sys.exit('names/parameter-affects.csv: give every parameter one of ' + ', '.join(AFFECTS) +
                 (('. Unknown topic for: ' + ', '.join(bad)) if bad else '') + (('. Missing: ' + ', '.join(missing)) if missing else ''))
    for p in P:
        p['aff'] = a[p['name']]


OPTIONAL = 'Optional: asked only when the owner switches it on.'


def notes(P):
    """What Revit's own drop-down lists hold, and which parameter to fill where two hold the same fact (names/parameter-notes.csv).
    Also marks the optional parameters: the manifest says so, or their description does."""
    with open(OUT / 'parameter-notes.csv', encoding='utf-8-sig', newline='') as fh:
        n = {r['Revit name']: r for r in csv.DictReader(fh)}
    bad = [k for k in n if k not in {p['name'] for p in P}]
    if bad: sys.exit('names/parameter-notes.csv: unknown parameter: ' + ', '.join(bad))
    for p in P:
        r = n.get(p['name'], {})
        if r.get('Revit list'):
            p['list'] = [[a.strip(), [v.strip() for v in b.split(',')]] for a, b in (x.split(':', 1) for x in r['Revit list'].split('|'))]
        if r.get('Which one to fill'):
            p['fill'] = r['Which one to fill']
        if OPTIONAL in p['desc']:
            p['opt'] = 1
        # The heading above the optional parameters says it once for all of them.
        p['note'] = p['desc'].replace(OPTIONAL, '').strip()
        # A closed list of values is shown value by value, not as a sentence.
        m = re.fullmatch(r'(One value|Values) from the (?:published|closed) list, [^:]*: (.+?)\.(?: ([^.]+\.))?', p.get('fmt', ''))
        if m:
            p['vals'], p['many'], p['part'] = m.group(2).split(', '), int(m.group(1) == 'Values'), m.group(3) or ''


REGIONS = ['World', 'CA', 'CA;US', 'US', 'JP']


def formats(P):
    """Exact text formats (shared-parameters/text-formats.csv) and regions (parameter-regions.csv; World when absent)."""
    sp = ROOT / 'shared-parameters'
    with open(sp / 'text-formats.csv', encoding='utf-8', newline='') as fh:
        f = {r['Parameter']: r for r in csv.DictReader(fh)}
    with open(sp / 'parameter-regions.csv', encoding='utf-8', newline='') as fh:
        g = {r['Parameter']: r['Region'] for r in csv.DictReader(fh)}
    names = {p['name'] for p in P}
    bad = [n for n in list(f) + list(g) if n not in names] + [n for n, v in g.items() if v not in REGIONS]
    if bad: sys.exit('shared-parameters/text-formats.csv or parameter-regions.csv: unknown parameter or region: ' + ', '.join(bad))
    for p in P:
        r = f.get(p['name'])
        if r:
            if not re.fullmatch(r['Pattern'], r['Example']): sys.exit(f"{p['name']}: the example {r['Example']} does not match its pattern")
            p['fmt'], p['pat'], p['ex'] = r['Format rule'], r['Pattern'], r['Example']
        p['reg'] = g.get(p['name'], 'World')


REVNOTE = re.compile(r' \((?:names vary by Revit version - verify|map to IFC Status on export)\)$')


def card_data(P, page):
    """parameters/card.json (+ fr/, ja/): what the parameters page says about each parameter, keyed by the Revit name
    lod/spec.json gives it, in each language. The example pages open it under a parameter of their LOD panel."""
    with open(ROOT / 'translations' / 'canbim_strings.csv', encoding='utf-8-sig', newline='') as fh:
        rows = list(csv.DictReader(fh))
    J = json.loads((OUT / 'japan.json').read_text(encoding='utf-8'))
    tab = {'fr': {build_pages.norm(r['en']): r['fr'] for r in rows if r.get('fr')},
           'ja': {build_pages.norm(r['en']): r['ja'] for r in rows if r.get('ja')}}
    for d in (J['labels'], J['text']):
        tab['ja'].update({build_pages.norm(k): v for k, v in d.items()})
    typn = json.loads(re.search(r'^const TYPN=(\{.*?\});', page, re.M).group(1))
    spec = json.loads((ROOT / 'lod' / 'spec.json').read_text(encoding='utf-8'))
    drawn = set(json.loads((ROOT / 'assets' / 'param-drawings.json').read_text(encoding='utf-8')))
    by = {}
    for p in P:
        by.setdefault(p['name'], p)
        by.setdefault(REVNOTE.sub('', p['name']), p)
        by.setdefault(p['name'].split(' (')[0], p)
    # One Revit name can hold different things on different elements (Width is a door's width and a wall's thickness).
    # Such a card says so element by element, instead of showing one element's meaning and drawing everywhere.
    els_of = collections.defaultdict(list)
    for c0 in spec['C']:
        for row in c0.get('r', []):
            if c0['n'] not in els_of[row[0]]: els_of[row[0]].append(c0['n'])
    by_rn = collections.defaultdict(list)
    for key, v in spec['P'].items():
        if v.get('rn') and els_of.get(key): by_rn[v['rn']].append(key)
    multi = {rn: ks for rn, ks in by_rn.items() if len({spec['P'][k]['d'] for k in ks}) > 1}
    out = {}
    for L, li in (('en', 0), ('fr', 1), ('ja', 2)):
        tr = (lambda x: x) if L == 'en' else (lambda x, t=tab[L]: t.get(build_pages.norm(x or '')) if x else '')
        C = {}
        for key, v in spec['P'].items():
            rn = v.get('rn')
            if not rn or rn in C:
                continue
            p = by.get(rn) or by.get(rn.split(' (')[0])
            c = {}
            if p:
                shared = p['kind'] == 'Shared'
                if L == 'fr' and p.get('frn'):
                    c['n'], c['g'] = p['frn'], p['frg']
                    if p['frn'] != p['name']: c['a'] = p['name']
                else:
                    c['n'], c['g'] = REVNOTE.sub('', p['name']), p['guid'] if shared else ''
                    if L == 'en' and p.get('frn') and p['frn'] != p['name']: c['a'] = p['frn']
                c['b'] = 0 if shared else 1
                c['l'] = p['en'] if L == 'en' else (p['fr'] if L == 'fr' else tr(p['en'])) or tr(p['en'])
                c['d'] = tr(p.get('note', ''))
                c['t'] = typn.get(p['type'], [p['type']] * 3)[li] if p['type'] else ''
                c['u'] = p['unit']
                c['s'] = p['scope']
                c['gr'] = tr(p['group'])
                if p.get('fill'): c['fill'] = tr(p['fill'])
                if p.get('list'): c['list'] = [[tr(a), v2] for a, v2 in p['list']]
                if p.get('vals'):
                    c['vals'], c['many'] = p['vals'], p['many']
                    if p.get('part'): c['part'] = tr(p['part'])
                elif p.get('fmt'):
                    c['fmt'] = tr(p['fmt'])
                if p.get('ex'): c['ex'] = p['ex']
                if p.get('opt'): c['opt'] = 1
                if p['name'] in drawn: c['pi'] = p['name']
            else:
                # A Revit built-in the lists don't carry yet: what the LOD specification says about it.
                c['n'], c['b'] = rn, 1
                c['l'] = v['l'] if L == 'en' else (v.get('lf') if L == 'fr' else tr(v['l'])) or tr(v['l'])
                c['d'] = tr(v.get('d', ''))
                c['s'] = v.get('sc') or ''
                if v.get('ex'): c['ex'] = v['ex']
            # These examples describe one light fixture; the card shows on doors, walls and every other element too.
            if key in ('type_name', 'description', 'manufacturer') and c.get('ex'):
                c['ex'] += ' (' + tr('for a light fixture') + ')'
            if key in ('type_name', 'spec_section') and c.get('ex'):
                c['ex'] = {'type_name': 'Single Flush 915 x 2134', 'spec_section': '08 14 16'}[key] + ' (' + tr('for a door') + '), ' + c['ex'] + ('' if key == 'type_name' else ' (' + tr('for a light fixture') + ')')
            if rn in multi:
                per = []
                for k in multi[rn]:
                    v2 = spec['P'][k]
                    els = els_of[k] if L != 'fr' else [next((c0.get('nf') or c0['n'] for c0 in spec['C'] if c0['n'] == e), e) for e in els_of[k]]
                    if L == 'ja': els = [tr(e) or e for e in els]
                    d = tr(v2.get('d', '')) or v2.get('d', '')
                    ex = (v2.get('jx') if L == 'ja' and v2.get('jx') else v2.get('ex')) or ''
                    per.append([', '.join(els), d, (ex + (' ' + v2['u'] if v2.get('u') else '')) if ex else ''])
                c['per'] = per
                c['l'] = rn if L == 'en' else (tr(rn) or rn)
                for k2 in ('d', 'ex', 'pi'): c.pop(k2, None)
            C[rn] = {k: x for k, x in c.items() if x not in ('', None)}
        out[L] = json.dumps(C, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + '\n'
    return out


def build():
    P, G, F, N = parameters(), graphics(), families(), naming()
    affects(P)
    formats(P)
    notes(P)
    C = compositions()
    EC = categories()
    files = {
        'openbep-naming-rules.csv': naming_csv(N),
        'openbep-parameters.csv': csv_text(
            ['Revit name', 'Shared or built-in', 'GUID', 'Data type', 'Unit', 'Instance or type', 'Group', 'Label (EN)',
             'Label (FR)', 'French name (Quebec list)', 'French GUID', 'Element types', 'Revit categories', 'First required at LOD', 'LOD per element type',
             'Example value', 'Description', 'Affects', 'Region', 'Text format', 'Format pattern', 'Optional', "Revit's own list", 'Which one to fill'],
            [[p['name'], p['kind'], p['guid'], p['type'], p['unit'], 'type or instance' if p['scope'] == 'both' else p['scope'], p['group'], p['en'], p['fr'], p.get('frn', ''), p.get('frg', ''),
              '; '.join(p['els']), '; '.join(sorted({c for e in p['els'] for c in EC.get(e, [])})), p['lod'],
              '; '.join(e + ' ' + l for e, l in p['req']), p['ex'], p['desc'], p['aff'], p['reg'], p.get('fmt', ''), p.get('pat', ''),
              'Yes' if p.get('opt') else '', ' | '.join(a + ': ' + ', '.join(v) for a, v in p.get('list', [])), p.get('fill', '')] for p in P]),
        'openbep-materials.csv': csv_text(
            ['List', 'Name', 'Class', 'Used in', 'Counted in take-offs', 'Label (FR)'],
            [['Class', c, c, '', '', ''] for c in G['classes']] +
            [['Material', m['name'], m['cls'], m['use'], m['cnt'], m['fr']] for m in G['materials']]),
        'openbep-lines.csv': csv_text(
            ['List', 'Name', 'Dashes and gaps (mm) or pen', 'Used for', 'Label (FR)'],
            [['Line pattern', x['name'], x['dash'], x['use'], x['fr']] for x in G['patterns']] +
            [['Line style (example)', s, 'Pen ' + s.split('_')[1], '', ''] for s in G['styles']] +
            [['Pen', x['pen'], ' / '.join(x['w']) + ' mm at 1:10 / 1:20 / 1:50 / 1:100 / 1:200 / 1:500; imperial ' +
              ' / '.join(x['in']) + ' in at 1"=1\'-0" / 1/2" / 1/4" / 1/8" / 1/16" / 1/32"; annotation ' + x['an'] + ' mm, ' + x['ani'] + ' in',
              x['use'], x['fr']] for x in G['pens']]),
        'openbep-text.csv': csv_text(
            ['List', 'Name', 'Font or units', 'Height (mm) or text type', 'Used for', 'Label (FR)'],
            [['Text type', t['name'], t['font'], t['h'], t['use'], t['fr']] for t in G['text']] +
            [['Dimension type', d['name'], d['units'], d['text'], d['use'], ''] for d in G['dims']] +
            [['Arrowhead', a, '', '', '', ''] for a in G['arrows']]),
        'openbep-families.csv': csv_text(
            ['Family', 'Family (FR)', 'Element type', 'Template', 'Types'],
            [[f['name'], f['fr'], f['el'], f['tpl'], '; '.join(f['types'])] for f in F]),
    }
    for L, text in card_data(P, (OUT / 'template.html').read_text(encoding='utf-8')).items():
        files['../parameters/' + ('' if L == 'en' else L + '/') + 'card.json'] = text
    AC = assembly_codes()
    P = [{k: v for k, v in p.items() if k not in ('desc', 'pat') and not (k == 'fmt' and p.get('vals'))} for p in P]
    data = json.dumps({'P': P, 'G': G, 'F': F, 'N': N, 'EC': EC, 'EI': element_ids(), 'C': C, 'AC': AC, 'A': AFFECTS, 'MF': spec_sections('mf'), 'UF': spec_sections('uf')}, ensure_ascii=False, separators=(',', ':'))
    page = (OUT / 'template.html').read_bytes().decode('utf-8')
    a, b = '/*NAMES*/', '/*/NAMES*/'
    i, j = page.index(a) + len(a), page.index(b)
    page = page[:i] + 'const D=' + data + ';' + page[j:]
    missing, missing_ja = set(), set()
    # Two pages from one template: the naming standards (names/) and the parameters (parameters/), each in EN, FR and JA.
    for key, folder in (('names', ''), ('parameters', '../parameters/')):
        master = variant(page, key)
        files[folder + 'index.html'] = master
        files[folder + 'fr/index.html'], m = french(P, G, F, N, master, key + '/index.html', C, AC)
        missing |= set(m)
        files[folder + 'ja/index.html'], csv_ja, m = japanese(P, G, F, N, C, master, key + '/index.html')
        missing_ja |= set(m)
        if key == 'names':
            files['ja/openbep-naming-rules.csv'] = csv_ja
    return files, sorted(missing), sorted(missing_ja)


def variant(page, key):
    """One page of the template: blocks <!--page:names-->...<!--/page:names--> and <!--page:parameters-->...<!--/page:parameters-->
    stay only on their page; <html data-page> lets the stylesheet and script show that page's sections only."""
    page = re.sub(r'<!--page:(\w+)-->(.*?)<!--/page:\1-->', lambda m: m.group(2) if m.group(1) == key else '', page, flags=re.S)
    page = page.replace('<html lang="en">', '<html lang="en" data-page="%s">' % key, 1)
    if key != 'names':
        page = page.replace('href="openbep-', 'href="../names/openbep-')  # the lists live in names/
        nav = '<a href="./" aria-current="page" data-i18n>Naming standards</a>'
        page = page.replace(nav, '<a href="../names/" data-i18n>Naming standards</a><a href="./" aria-current="page" data-i18n>Parameters</a>', 1)
        h = page.index('</head>')
        page = page[:h].replace('https://openbep.com/names/', 'https://openbep.com/%s/' % key) + page[h:]
    return page


def spec_sections(k):
    """First MasterFormat section (mf) or UniFormat code (uf) of each element type (lod/spec.json), so the element sheet shows a door's own
    section on a door and not one example for every element."""
    spec = json.loads((OUT / '../lod/spec.json').read_text(encoding='utf-8'))
    return {c['n']: c[k][0] for c in spec['C'] if c.get(k)}


COUNTED = {'index.html': '<strong>%s</strong><span>shared parameters', 'fr/index.html': '<strong>%s</strong><span>paramètres partagés',
           'ja/index.html': '<strong>%s</strong><span>個の共有パラメータ', 'one-model/index.html': '%s Revit shared parameters'}


def main():
    check = '--check' in sys.argv
    stale = []
    files, missing, missing_ja = build()
    for name, text in files.items():
        path = OUT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        old = path.read_bytes().decode('utf-8') if path.exists() else None
        if old != text:
            stale.append(name)
            if not check:
                path.write_text(text, encoding='utf-8', newline='')
    # Pages written by hand that state how many shared parameters there are.
    shared = str(json.loads((ROOT / 'names/openbep-parameters.json').read_text(encoding='utf-8'))['counts']['shared'])
    wrong = [p for p, before in COUNTED.items() if before % shared not in (ROOT / p).read_text(encoding='utf-8')]
    if check and wrong:
        sys.exit('These pages do not say %s shared parameters: %s' % (shared, ', '.join(wrong)))
    for m in missing:
        print('  no French in translations/canbim_strings.csv: ' + m[:120])
    for m in missing_ja:
        print('  no Japanese in translations/canbim_strings.csv or names/japan.json: ' + m[:120])
    if check and missing_ja:
        sys.exit('%d strings of the naming standards have no Japanese' % len(missing_ja))
    if check and stale:
        sys.exit('names/ is out of date, run python3 names/build_names.py: ' + ', '.join(stale))
    if check and missing:
        sys.exit('%d strings of the naming standards have no French (add them to translations/canbim_strings.csv)' % len(missing))
    print(('Up to date' if not stale else 'Wrote ' + ', '.join(stale)) + ('' if not missing else ', %d strings with no French' % len(missing)))


if __name__ == '__main__':
    main()
