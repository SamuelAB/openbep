"""Writes earlier versions of the made-up building, so the dashboard has a history to show.
Each firm adds elements and fills values at its own pace; two versions lose values, as real models do.
Usage: python3 make_versions.py building.json data.json firms.json outdir      (data.json: the results of the finished building, for its element IDs)"""
import json, sys, os, hashlib
b, d, W = (json.load(open(p)) for p in sys.argv[1:4]); out = sys.argv[4]; os.makedirs(out, exist_ok=True)
#            date          elements modelled, by firm                values filled, by firm
VERSIONS = [('2026-09-18', dict(ARCH=.55, STRUCT=.45, MECH=0, ELEC=0),     dict(ARCH=.02, STRUCT=.10, MECH=0, ELEC=0)),
            ('2026-10-02', dict(ARCH=.75, STRUCT=.80, MECH=.25, ELEC=0),   dict(ARCH=.12, STRUCT=.35, MECH=.05, ELEC=0)),
            ('2026-10-16', dict(ARCH=.90, STRUCT=1, MECH=.45, ELEC=.25),   dict(ARCH=.25, STRUCT=.60, MECH=.15, ELEC=.10)),
            ('2026-10-30', dict(ARCH=1, STRUCT=1, MECH=.65, ELEC=.50),     dict(ARCH=.50, STRUCT=.80, MECH=.35, ELEC=.30)),
            ('2026-11-13', dict(ARCH=1, STRUCT=1, MECH=.85, ELEC=.70),     dict(ARCH=.58, STRUCT=.85, MECH=.50, ELEC=.45)),
            ('2026-11-27', dict(ARCH=1, STRUCT=1, MECH=1, ELEC=.85),       dict(ARCH=.72, STRUCT=.95, MECH=.75, ELEC=.60)),
            ('2026-12-11', dict(ARCH=1, STRUCT=1, MECH=1, ELEC=1),         dict(ARCH=.80, STRUCT=.97, MECH=.78, ELEC=.70)),
            ('2026-12-18', dict(ARCH=1, STRUCT=1, MECH=1, ELEC=1),         dict(ARCH=.90, STRUCT=1, MECH=.88, ELEC=.85))]
# (date, categories): emptied in that version. Doors were loaded again; ducts were drawn again.
LOST = [('2026-11-13', {'Doors'}), ('2026-12-11', {'Ducts', 'Mechanical Equipment'})]
STAGE = {'Structural Foundations': 0, 'Structural Columns': .1, 'Floors': .2, 'Structural Framing': .35, 'Walls': 0, 'Roofs': .2, 'Stairs': .3, 'Rooms': .35, 'Windows': .5, 'Doors': .6, 'Railings': .8,
         'Mechanical Equipment': 0, 'Plumbing Equipment': .1, 'Ducts': .2, 'Plumbing Fixtures': .4, 'Pipes': .5, 'Air Terminals': .7, 'Electrical Equipment': 0, 'Lighting Fixtures': .35, 'Fire Alarm Devices': .7}
MEASURED = {'Name', 'Number', 'Function', 'Area', 'Width', 'Length', 'Unconnected Height', 'Volume', 'Structural Usage', 'Height', 'Size', 'Slope', 'Default Thickness', 'Foundation Thickness', 'Elevation at Bottom', 'Railing Height',
            'Actual Number of Risers', 'Actual Riser Height', 'Actual Tread Depth', 'OB_Stair_Headroom'}
h = lambda *a: int(hashlib.sha1('|'.join(map(str, a)).encode()).hexdigest()[:8], 16) / 0xffffffff
ids = sorted(e[0] for e in d['elements']); assert len(ids) == len(b['elements'])
floor = {s['guid']: i for i, s in enumerate(b['storeys'])}
firm = lambda c, t: next((m['firm'] for m in W['models'] if m['category'] == c and t.startswith(m.get('type', ''))), None)
for date, made, full in VERSIONS:
    els = []
    for i, e in zip(ids, b['elements']):
        c = e['cat'][2]; f = firm(c, e['type'])
        if .7 * STAGE[c] + .3 * floor[e['storey']] / len(floor) >= made[f]: continue
        lost = any(date == day and c in cats for day, cats in LOST); p = {}
        for k, v in e['props'].items():
            n = k[5:]
            p[k] = v if n in MEASURED or not lost and .7 * h(c, n, e['type']) + .3 * h(i, n) < full[f] else ''
        t = e['type']                                            # an element starts as a placeholder type
        if c not in ('Walls', 'Rooms') and h(c, t, 'type') >= full[f]: t = 'Generic'
        els.append({**e, 'id': i, 'type': t, 'name': t if e['name'] == e['type'] else e['name'], 'props': p})
    json.dump({**b, 'elements': els}, open(f'{out}/{date}.json', 'w'), separators=(',', ':')); print(date, len(els))
