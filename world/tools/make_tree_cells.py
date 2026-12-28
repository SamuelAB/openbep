#!/usr/bin/env python3
"""Build world/data/trees/: every public tree in the City of Montreal's inventory
(Ville de Montréal, "Arbres publics sur le territoire de la Ville", CC BY 4.0), split into
small cells of 0.01 x 0.01 degree (about 0.8 x 1.1 km) so the /world/ map loads only the
trees around what is on screen and draws them in 3D there.

  cells.json     list of cell keys that have trees
  species.json   [[latin, french, english], ...]
  <ix>_<iy>.json {"t": [[dx, dy, trunk_cm, species, planting_year], ...]}
                 ix = floor((lon + 180) * 100), iy = floor((lat + 90) * 100);
                 dx, dy = offset from the cell's south-west corner in millionths of a degree.

  python3 world/tools/make_tree_cells.py              # fetch from the city's data API
  python3 world/tools/make_tree_cells.py --from DIR   # use saved API pages (part_*.json)
"""
import glob, json, math, os, sys, time, urllib.parse, urllib.request

RES = '64e28fe6-ef37-437a-972d-d1d3f1f7d891'
FIELDS = 'Essence_latin,Essence_fr,Essence_ang,DHP,Date_Plantation,Longitude,Latitude'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'trees')

def pages():
    if '--from' in sys.argv:
        for p in sorted(glob.glob(os.path.join(sys.argv[sys.argv.index('--from') + 1], 'part_*.json'))):
            yield json.load(open(p))['result']['records']
        return
    off = 0
    while True:
        u = 'https://donnees.montreal.ca/api/3/action/datastore_search?' + urllib.parse.urlencode(
            {'resource_id': RES, 'limit': 20000, 'offset': off, 'fields': FIELDS})
        for i in range(4):
            try:
                r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (OpenBEP data build)'}), timeout=300))
                break
            except Exception:
                if i == 3: raise
                time.sleep(5)
        recs = r['result']['records']
        yield recs
        off += 20000
        if len(recs) < 20000: return

def main():
    species, sp_index, cells = [], {}, {}
    n = 0
    for recs in pages():
        for t in recs:
            try: lon, lat = float(t['Longitude']), float(t['Latitude'])
            except (TypeError, ValueError): continue
            if not (45 < lat < 46 and -74.5 < lon < -73): continue
            key3 = (t['Essence_latin'] or '', t['Essence_fr'] or '', t['Essence_ang'] or '')
            if key3 not in sp_index: sp_index[key3] = len(species); species.append(list(key3))
            try: d = int(round(float(t['DHP'] or 0)))
            except ValueError: d = 0
            year = int((t['Date_Plantation'] or '0')[:4] or 0)
            ix, iy = math.floor((lon + 180) * 100), math.floor((lat + 90) * 100)
            dx, dy = round((lon + 180 - ix / 100) * 1e6), round((lat + 90 - iy / 100) * 1e6)
            cells.setdefault(f'{ix}_{iy}', []).append([dx, dy, d, sp_index[key3], year])
            n += 1
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.json')): os.remove(old)
    for k, rows in cells.items():
        rows.sort()
        with open(os.path.join(OUT, k + '.json'), 'w') as f: json.dump({'t': rows}, f, separators=(',', ':'))
    with open(os.path.join(OUT, 'cells.json'), 'w') as f: json.dump(sorted(cells), f, separators=(',', ':'))
    with open(os.path.join(OUT, 'species.json'), 'w') as f: json.dump(species, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{n} trees, {len(cells)} cells, {len(species)} species -> {OUT}')

main()
