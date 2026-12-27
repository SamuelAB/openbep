#!/usr/bin/env python3
"""Build world/data/trees.geojson: the City of Montreal's public trees around the
Bibliothèque de Saint-Michel, drawn as simple 3D shapes for the /world/ map.

Source: Ville de Montréal, "Arbres publics sur le territoire de la Ville" (CC BY 4.0),
read through the city's open data API. The inventory gives species and trunk diameter
(DHP, cm) but no height, so height and crown size are estimated from the diameter:
  height = 2 + 0.3 x DHP (3 to 22 m), crown radius = 0.8 + 0.08 x DHP (1 to 7 m).
Conifers get three stacked tiers; broadleaf trees a crown and a smaller top.

  python3 world/tools/make_trees.py            # fetch and rewrite the file
  python3 world/tools/make_trees.py --from F   # build from a saved API answer (list of records)
"""
import json, math, sys, os, urllib.request

LAT, LON, DLAT, DLON = 45.5623, -73.60195, 0.0055, 0.0078
RES = '64e28fe6-ef37-437a-972d-d1d3f1f7d891'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'trees.geojson')
CONIFERS = ('Pinus', 'Picea', 'Abies', 'Thuja', 'Larix', 'Tsuga', 'Juniperus', 'Taxus', 'Pseudotsuga', 'Metasequoia', 'Taxodium')

def fetch():
    cond = (f"\"Latitude\" BETWEEN '{LAT-DLAT:.6f}' AND '{LAT+DLAT:.6f}' "
            f"AND \"Longitude\" BETWEEN '{LON+DLON:.6f}' AND '{LON-DLON:.6f}'")
    sql = ('SELECT "Essence_latin","Essence_fr","Essence_ang","DHP","Date_Plantation","Longitude","Latitude" '
           f'FROM "{RES}" WHERE {cond}')
    req = urllib.request.Request('https://donnees.montreal.ca/api/3/action/datastore_search_sql',
                                 data=json.dumps({'sql': sql}).encode(), headers={'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=300))['result']['records']

def ring(lon, lat, r, n=10):
    k = 1 / (111320 * math.cos(math.radians(lat)))
    pts = [[round(lon + r * math.cos(2 * math.pi * i / n) * k, 7), round(lat + r * math.sin(2 * math.pi * i / n) / 110574, 7)] for i in range(n)]
    return [pts + [pts[0]]]

def main():
    recs = json.load(open(sys.argv[sys.argv.index('--from') + 1])) if '--from' in sys.argv else fetch()
    feats = []
    for t in sorted(recs, key=lambda t: (t['Latitude'], t['Longitude'])):
        lat, lon = float(t['Latitude']), float(t['Longitude'])
        if abs(lat - LAT) > DLAT or abs(lon - LON) > DLON: continue
        try: d = float(t['DHP'] or 0)
        except ValueError: d = 0
        if d <= 0: d = 10
        h = min(22, max(3, 2 + 0.3 * d)); r = min(7, max(1, 0.8 + 0.08 * d))
        latin = t['Essence_latin'] or ''
        conifer = latin.startswith(CONIFERS)
        props = {'fr': t['Essence_fr'] or '', 'en': t['Essence_ang'] or '', 'latin': latin, 'dhp': round(d),
                 'planted': (t['Date_Plantation'] or '')[:4], 'h': round(h, 1)}
        parts = [('trunk', 0, h * (0.2 if conifer else 0.35), max(0.15, d / 200), '#6b4f32')]
        if conifer:
            parts += [('crown', h * 0.15, h * 0.5, r, '#2f5d34'), ('crown', h * 0.45, h * 0.8, r * 0.66, '#356b3a'), ('crown', h * 0.75, h, r * 0.33, '#3b7741')]
        else:
            parts += [('crown', h * 0.35, h * 0.85, r, '#4d8a3c'), ('crown', h * 0.8, h, r * 0.65, '#5a9a45')]
        for kind, b, top, rad, col in parts:
            feats.append({'type': 'Feature', 'properties': dict(props, kind=kind, base=round(b, 2), top=round(top, 2), color=col),
                          'geometry': {'type': 'Polygon', 'coordinates': ring(lon, lat, rad, 6 if kind == 'trunk' else 10)}})
    with open(OUT, 'w') as f:
        json.dump({'type': 'FeatureCollection', 'name': 'Arbres publics, Ville de Montréal (CC BY 4.0), around the Bibliothèque de Saint-Michel', 'features': feats}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{sum(1 for x in feats if x["properties"]["kind"] == "trunk")} trees, {len(feats)} shapes -> {OUT}')

main()
