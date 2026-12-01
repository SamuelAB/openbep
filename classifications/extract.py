"""Rebuild the classification tables in this folder from their published sources.

Run by hand when a source changes (needs network, curl and pdftotext); CI never runs it.
The source PDFs are downloaded to a temporary folder and never committed.

  python3 classifications/extract.py

uniformat2.json
  UNIFORMAT II, Levels 1 to 4, as printed in NISTIR 6389 (Charette and Marshall, NIST, 1999),
  Charts 2.1, 2.2 (Levels 1 to 3, the ASTM E1557-97 classification) and 5.1, 5.2 (suggested Level 4).
  A report by US federal employees: no US copyright (17 U.S.C. 105).
masterformat.json
  MasterFormat numbers and titles as published in OmniClass Table 22 (Work Results), "Pre Consensus
  Approved Draft 2013-08-25", inside the National BIM Standard - United States Version 3 (NIBS, 2015).
  Table 22 is MasterFormat with "22-" in front of each number. Numbers and titles only: CSI v. Zerodocs.com
  (C.D. Cal., 1 September 2026) held MasterFormat's numbers, titles and taxonomy not protected by copyright.
  "updates" lists numbers renumbered or retitled in later editions that OpenBEP's element types use, each
  checked against a public page named in its source field.
omniclass23.json
  OmniClass Table 23 (Products), all levels, from the OmniClassTaxonomy.txt file Autodesk publishes for Revit's
  OmniClass Number parameter (download.autodesk.com/us/revit/OmniClassTaxonomy.txt). Codes are written the
  OmniClass way (23-17 11 00); Revit stores the same code with dots (23.17.11.00). OmniClass is copyrighted by
  CSI; the project owner chose to include the full table (decision of 1 December 2026).
"""
import json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
NIST = 'https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6389.pdf'
OC23 = 'https://download.autodesk.com/us/revit/OmniClassTaxonomy.txt'
T22 = 'https://nibs.org/wp-content/uploads/2025/04/NBIMS-US_V3_2.4.4.5_OmniClass_Table_22_Work_Results.pdf'


def text(url, tmp):
    pdf = os.path.join(tmp, os.path.basename(url))
    subprocess.run(['curl', '-sSL', '-m', '180', '-o', pdf, url], check=True)
    subprocess.run(['pdftotext', '-layout', pdf, pdf + '.txt'], check=True)
    return open(pdf + '.txt', encoding='utf-8').read().split('\n')


def segs(line):
    return [(m.start(), m.group(0)) for m in re.finditer(r'\S+(?: \S+)*', line)]


def chart(L, start, end, code_re):
    """Codes and titles from a NISTIR 6389 chart printed in columns; a wrapped title continues
    on the next line, indented under the title it belongs to."""
    ents, open_ = {}, []
    for ln in L[start:end]:
        if re.search(r'^\s*\d+\s*$|Chart|Level', ln): continue
        ss, i = segs(ln), 0
        while i < len(ss):
            p, s = ss[i]
            m = re.fullmatch(code_re + r'(?:\s+(.+))?', s)
            if m:
                t = m.group(2)
                if t is None and i + 1 < len(ss): i += 1; t = ss[i][1]
                ents[m.group(1)] = t
                open_ = [o for o in open_ if abs(o[0] - p) > 4] + [(p, m.group(1))]
            else:
                for cp, code in open_:
                    if cp + 5 <= p <= cp + 12: ents[code] += ' ' + s; break
            i += 1
    return ents


def find(L, pat, after=0):
    return next(i for i, l in enumerate(L) if i >= after and re.search(pat, l))


# Level 1 and 2 are printed once each in Chart 2.1/2.2; copied here as printed.
UF_L12 = [('A', 'Substructure'), ('A10', 'Foundations'), ('A20', 'Basement Construction'),
          ('B', 'Shell'), ('B10', 'Superstructure'), ('B20', 'Exterior Enclosure'), ('B30', 'Roofing'),
          ('C', 'Interiors'), ('C10', 'Interior Construction'), ('C20', 'Stairs'), ('C30', 'Interior Finishes'),
          ('D', 'Services'), ('D10', 'Conveying'), ('D20', 'Plumbing'), ('D30', 'HVAC'), ('D40', 'Fire Protection'), ('D50', 'Electrical'),
          ('E', 'Equipment & Furnishings'), ('E10', 'Equipment'), ('E20', 'Furnishings'),
          ('F', 'Special Construction & Demolition'), ('F10', 'Special Construction'), ('F20', 'Selective Building Demolition'),
          ('G', 'Building Sitework'), ('G10', 'Site Preparation'), ('G20', 'Site Improvements'), ('G30', 'Site Mechanical Utilities'),
          ('G40', 'Site Electrical Utilities'), ('G90', 'Other Site Construction')]
# Where the column layout of Charts 5.1/5.2 breaks across a page, or the print has a typo.
UF_FIX = {'D2044': 'Pipe Insulation', 'G1012': 'Tree Removal & Thinning', 'G1022': 'Demolition of Site Components',
          'G1023': 'Relocation of Building & Utilities', 'G1042': 'Soil Restoration & Treatment',
          'G3011': 'Potable Water Distribution and Storage'}
UF_TYPO = {'A1024': ('Underprinting', 'Underpinning'), 'C3027': ('Access Pedastal Flooring', 'Access Pedestal Flooring'),
           'B10': ('Super Structure', 'Superstructure')}

# Renumbered or retitled after the 2012 edition, used by OpenBEP element types. Checked on public pages.
MF_UPDATES = [
    ['28 10 00', 'Access Control', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28'],
    ['28 20 00', 'Electronic Surveillance', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28'],
    ['28 30 00', 'Electronic Detection and Alarm', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28'],
    ['28 40 00', 'Electronic Monitoring and Control', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28'],
    ['28 46 00', 'Fire Detection and Alarm', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28/fire-detection-and-alarm-284600'],
    ['28 50 00', 'Specialized Systems', 2020, 'https://www.arcat.com/content-type/product/electronic-safety-and-security-28'],
]


def uniformat(tmp):
    L = text(NIST, tmp)
    a = find(L, r'Chart 2\.1 ASTM UNIFORMAT II Classification for Building Elements \(E1557-97\)\s*$', 500); b = find(L, r'classification was designed to meet', a)
    l3 = chart(L, a, b, r'([A-G]\d{3}0)')
    a = find(L, r'^\s*Chart 5\.1 Suggested Level 4', 1000); b = find(L, r'6\.1 Summary\s*$', a)
    l4 = chart(L, a, b, r'([A-G]\d{3}[1-9])')
    l4.update(UF_FIX)
    rows = dict(UF_L12); rows.update(l3); rows.update(l4)
    for k, (old, new) in UF_TYPO.items():
        rows[k] = rows[k].replace(old, new)
    assert len(l3) == 79, len(l3)
    key = lambda c: (c[0], c[1:3].ljust(2, '0'), c[3:].ljust(2, '0'), len(c))
    codes = [[c, rows[c]] for c in sorted(rows, key=key)]
    return {'meta': {
        'name': 'UNIFORMAT II', 'edition': 'ASTM E1557-97 Levels 1 to 3, with NIST suggested Level 4',
        'source': 'Charette, R. P. and Marshall, H. E. (1999). UNIFORMAT II Elemental Classification for Building Specifications, Cost Estimating, and Cost Analysis. NISTIR 6389, National Institute of Standards and Technology. Charts 2.1, 2.2, 5.1 and 5.2.',
        'url': NIST, 'doi': '10.6028/NIST.IR.6389',
        'licence': 'Work of the US federal government, not subject to US copyright (17 U.S.C. 105). UniFormat is a trademark of CSI and CSC; this is UNIFORMAT II, not CSI and CSC UniFormat 2010.',
        'corrections': {k: f'{o} -> {n}' for k, (o, n) in UF_TYPO.items()}},
        'codes': codes}


def masterformat(tmp):
    L = text(T22, tmp)
    a = find(L, r'^22-01 00 00\s+General Requirements')
    foot = re.compile(r'National BIM Standard|©2015|REFERENCE\s+STANDARDS|OmniClass™ Number|^Table 22 Work Results')
    num = re.compile(r'^22-(\d\d \d\d \d\d(?: \d\d)?)(?:\s+(.*))?$')
    items = []
    for ln in L[a:]:
        if not ln.strip() or foot.search(ln): continue
        m = num.match(ln)
        items.append(['num', m.group(1), (m.group(2) or '').strip()] if m else ['txt', ln.strip()])
    # A title too long for one line is printed either below its number, or split around an empty
    # number line (first half above, second half below).
    used = set()
    for i, it in enumerate(items):
        if it[0] == 'num' and not it[2]:
            parts = []
            if i and items[i - 1][0] == 'txt': parts.append(items[i - 1][1]); used.add(i - 1)
            j = i + 1
            while j < len(items) and items[j][0] == 'txt': parts.append(items[j][1]); used.add(j); j += 1
            it[2] = ' '.join(parts)
    fixed, last = [], None
    for i, it in enumerate(items):
        if it[0] == 'num': fixed.append([it[1], it[2]])
        elif i not in used: fixed[-1][1] += ' ' + it[1]
    key = lambda c: [int(x) for x in c[0].split()]
    fixed.sort(key=key)
    assert len({c for c, _ in fixed}) == len(fixed)
    return {'meta': {
        'name': 'MasterFormat', 'edition': '2012 numbers and titles (OmniClass Table 22, 2013-08-25), with later renumbering for the codes OpenBEP uses',
        'source': 'National Institute of Building Sciences (2015). National BIM Standard - United States Version 3, 2.4.4.5 OmniClass Table 22 - Work Results, Pre Consensus Approved Draft 2013-08-25.',
        'url': T22,
        'licence': 'Numbers and titles only. Construction Specifications Institute v. Zerodocs.com (C.D. Cal., 1 September 2026) held MasterFormat numbers, titles and taxonomy not protected by copyright (US, one district court, appeal possible). MasterFormat is a registered trademark of CSI; used only to name the system.'},
        'codes': fixed, 'updates': MF_UPDATES}


def oc_code(dotted):
    p = dotted.split('.')
    return p[0] + '-' + ' '.join(p[1:])


def omniclass(tmp):
    f = os.path.join(tmp, 'OmniClassTaxonomy.txt')
    subprocess.run(['curl', '-sSL', '-m', '180', '-o', f, OC23], check=True)
    rows = []
    for ln in open(f, encoding='utf-8', errors='replace').read().splitlines():
        x = ln.split('\t')
        if len(x) >= 2 and re.fullmatch(r'23(\.\d\d)+', x[0].strip()):
            rows.append([oc_code(x[0].strip()), re.sub(r'\s+', ' ', x[1]).strip()])
    assert len({c for c, _ in rows}) == len(rows) and len(rows) > 6000, len(rows)
    return {'meta': {
        'name': 'OmniClass Table 23 - Products', 'edition': 'The table Autodesk distributes for Revit (OmniClassTaxonomy.txt)',
        'source': 'Autodesk, OmniClassTaxonomy.txt for the Revit OmniClass Number parameter. Revit writes each code with dots: 23-17 11 00 is 23.17.11.00.',
        'url': OC23,
        'licence': 'OmniClass is a copyrighted work and registered trademark of CSI. Included in full by decision of the OpenBEP project owner; not covered by CSI v. Zerodocs.com, which concerned MasterFormat only.'},
        'codes': rows}


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        for name, fn in (('uniformat2.json', uniformat), ('masterformat.json', masterformat), ('omniclass23.json', omniclass)):
            d = fn(tmp)
            with open(os.path.join(HERE, name), 'w', encoding='utf-8') as f:
                f.write('{\n"meta": ' + json.dumps(d['meta'], ensure_ascii=False) + ',\n"codes": [\n')
                f.write(',\n'.join(json.dumps(r, ensure_ascii=False) for r in d['codes']) + '\n]')
                if 'updates' in d:
                    f.write(',\n"updates": [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in d['updates']) + '\n]')
                f.write('\n}\n')
            print(name, len(d['codes']), 'codes')
