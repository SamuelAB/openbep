#!/usr/bin/env python3
"""Build the site context package for the /world/ pilot: what a new BIM project at the
Bibliothèque de Saint-Michel should open with, before anyone models a wall.

Writes world/data/site-context-saint-michel.zip with:
  site-context.ifc     IFC4: ground surface, neighbouring buildings (blocks), public trees
  terrain-points.csv   ground points every 10 m (x, y, z), for a Revit toposurface/toposolid
  trees.csv            one row per tree: position, species, trunk size, estimated height
  buildings.geojson    neighbouring building outlines with heights (WGS84)
  README.md            what is inside, coordinates, how to use it in Revit, credits

Coordinates: NAD83 / MTM zone 8 (EPSG:32188), metres, the same grid as the public layer.
The IFC carries a map conversion to EPSG:32188; its local origin is the library's survey
point (296834.76 E, 5046915.67 N), so the model sits near 0,0 in Revit.

Sources (all open):
  ground      Mapterhorn elevation tiles (terrarium), https://mapterhorn.com/attribution
  buildings   OpenStreetMap via OpenFreeMap vector tiles, (c) OpenStreetMap contributors, ODbL
  trees       Ville de Montréal, Arbres publics (CC BY 4.0); world/data/trees.geojson

  python3 world/tools/make_context.py
"""
import csv, io, json, math, os, sys, time, urllib.request, zipfile

import numpy as np
import mapbox_vector_tile
from PIL import Image
from pyproj import Transformer
from shapely.geometry import shape, Polygon, MultiPolygon, mapping, box
import ifcopenshell, ifcopenshell.api, ifcopenshell.guid

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, 'data', 'site-context-saint-michel.zip')
LAT, LON = 45.5623, -73.60195
HALF = 300                      # metres each side of the library
ORIGIN = (296834.76, 5046915.67)  # survey point, EPSG:32188
STEP = 10                       # terrain grid, metres
TO_MTM = Transformer.from_crs(4326, 32188, always_xy=True)
TO_LL = Transformer.from_crs(32188, 4326, always_xy=True)
UA = {'User-Agent': 'OpenBEP site context builder'}

def get(url):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception:
            if i == 3: raise
            time.sleep(2 * (i + 1))

def tile_xy(lon, lat, z):
    n = 2 ** z
    return ((lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)

def tile_ll(x, y, z):
    n = 2 ** z
    return (x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n)))))

cx, cy = TO_MTM.transform(LON, LAT)
x0, y0, x1, y1 = cx - HALF, cy - HALF, cx + HALF, cy + HALF
lon0, lat0 = TO_LL.transform(x0, y0)
lon1, lat1 = TO_LL.transform(x1, y1)

# Ground: terrarium tiles at z15 (512 px, about 2.4 m per pixel here), sampled on a 10 m grid.
Z = 15
dem = {}
def elevation(lon, lat):
    fx, fy = tile_xy(lon, lat, Z)
    tx, ty = int(fx), int(fy)
    if (tx, ty) not in dem:
        img = Image.open(io.BytesIO(get(f'https://tiles.mapterhorn.com/{Z}/{tx}/{ty}.webp'))).convert('RGB')
        a = np.asarray(img).astype(np.float64)
        dem[(tx, ty)] = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
    arr = dem[(tx, ty)]
    s = arr.shape[0]
    px, py = (fx - tx) * s - 0.5, (fy - ty) * s - 0.5
    i0, j0 = int(max(0, min(s - 2, math.floor(py)))), int(max(0, min(s - 2, math.floor(px))))
    u, v = min(1, max(0, px - j0)), min(1, max(0, py - i0))
    return float(arr[i0, j0] * (1 - u) * (1 - v) + arr[i0, j0 + 1] * u * (1 - v) + arr[i0 + 1, j0] * (1 - u) * v + arr[i0 + 1, j0 + 1] * u * v)

xs = np.arange(x0, x1 + 0.1, STEP); ys = np.arange(y0, y1 + 0.1, STEP)
grid = np.zeros((len(ys), len(xs)))
for i, y in enumerate(ys):
    for j, x in enumerate(xs):
        grid[i, j] = elevation(*TO_LL.transform(x, y))
def ground_at(x, y):
    j = min(len(xs) - 2, max(0, int((x - x0) // STEP))); i = min(len(ys) - 2, max(0, int((y - y0) // STEP)))
    u = min(1, max(0, (x - xs[j]) / STEP)); v = min(1, max(0, (y - ys[i]) / STEP))
    return float(grid[i, j] * (1 - u) * (1 - v) + grid[i, j + 1] * u * (1 - v) + grid[i + 1, j] * (1 - u) * v + grid[i + 1, j + 1] * u * v)

# Neighbouring buildings: OpenStreetMap outlines with heights, from OpenFreeMap z14 tiles.
tiles_url = json.loads(get('https://tiles.openfreemap.org/planet'))['tiles'][0]
BZ = 14
ax, ay = tile_xy(lon0, lat1, BZ); bx, by = tile_xy(lon1, lat0, BZ)
area = box(x0, y0, x1, y1)
lib = Transformer  # noqa: placeholder to keep names short below
buildings = []
seen = set()
for tx in range(int(ax), int(bx) + 1):
    for ty in range(int(ay), int(by) + 1):
        t = mapbox_vector_tile.decode(get(tiles_url.format(z=BZ, x=tx, y=ty)))
        layer = t.get('building')
        if not layer: continue
        ext = layer.get('extent', 4096)
        for f in layer['features']:
            g = f['geometry']
            polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
            for rings in polys:
                pts = [[TO_MTM.transform(*tile_ll(tx + px / ext, ty + 1 - py / ext, BZ)) for px, py in r] for r in rings]
                try: p = Polygon(pts[0], pts[1:]).buffer(0)
                except Exception: continue
                if p.is_empty or not area.contains(p.centroid) or p.area < 6: continue
                key = (round(p.centroid.x, 1), round(p.centroid.y, 1))
                if key in seen: continue
                seen.add(key)
                h = float(f['properties'].get('render_height') or 6); mh = float(f['properties'].get('render_min_height') or 0)
                buildings.append((p if isinstance(p, Polygon) else max(p.geoms, key=lambda q: q.area), h, mh))
# The library itself is modelled in the BIM project: leave its outline out.
lib_pt = shape({'type': 'Point', 'coordinates': TO_MTM.transform(LON, LAT)})
buildings = [b for b in buildings if not b[0].buffer(2).contains(lib_pt)]

# Trees from the generated map layer (one trunk feature per tree carries the facts).
trees = []
for f in json.load(open(os.path.join(HERE, 'data', 'trees.geojson')))['features']:
    p = f['properties']
    if p['kind'] != 'trunk': continue
    ring = f['geometry']['coordinates'][0][:-1]
    lon = sum(c[0] for c in ring) / len(ring); lat = sum(c[1] for c in ring) / len(ring)
    x, y = TO_MTM.transform(lon, lat)
    if not (x0 <= x <= x1 and y0 <= y <= y1): continue
    trees.append(dict(p, x=x, y=y, lon=lon, lat=lat))

# ---------- IFC ----------
f = ifcopenshell.file(schema='IFC4')
project = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcProject', name='Site context, Bibliothèque de Saint-Michel')
ifcopenshell.api.run('unit.assign_unit', f)
ctx = ifcopenshell.api.run('context.add_context', f, context_type='Model')
body = ifcopenshell.api.run('context.add_context', f, context_type='Model', context_identifier='Body', target_view='MODEL_VIEW', parent=ctx)
crs = f.createIfcProjectedCRS(Name='EPSG:32188', Description='NAD83 / MTM zone 8', GeodeticDatum='NAD83', MapProjection='MTM', MapZone='8')
f.createIfcMapConversion(SourceCRS=ctx, TargetCRS=crs, Eastings=ORIGIN[0], Northings=ORIGIN[1], OrthogonalHeight=0.0, XAxisAbscissa=1.0, XAxisOrdinate=0.0, Scale=1.0)
site = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcSite', name='Site context')
ifcopenshell.api.run('aggregate.assign_object', f, products=[site], relating_object=project)
origin3 = f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0., 0., 0.)))
site.ObjectPlacement = f.createIfcLocalPlacement(None, origin3)

def L(x, y): return (round(x - ORIGIN[0], 3), round(y - ORIGIN[1], 3))
def place(x, y, z):
    return f.createIfcLocalPlacement(site.ObjectPlacement, f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((*L(x, y), round(z, 3)))))
def shape_of(items, kind='SweptSolid'):
    return f.createIfcProductDefinitionShape(None, None, [f.createIfcShapeRepresentation(body, 'Body', kind, items)])
def extrude(profile, depth, z=0.0):
    pos = f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0., 0., float(z))))
    return f.createIfcExtrudedAreaSolid(profile, pos, f.createIfcDirection((0., 0., 1.)), float(depth))
def pset(product, name, props):
    ps = ifcopenshell.api.run('pset.add_pset', f, product=product, name=name)
    ifcopenshell.api.run('pset.edit_pset', f, pset=ps, properties=props)
contained = []

# Ground surface
pts = [(*L(x, y), round(float(grid[i, j]), 3)) for i, y in enumerate(ys) for j, x in enumerate(xs)]
nx = len(xs); faces = []
for i in range(len(ys) - 1):
    for j in range(nx - 1):
        a = i * nx + j + 1; b = a + 1; c = a + nx; d = c + 1
        faces += [(a, b, d), (a, d, c)]
terrain = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcGeographicElement', name='Ground surface', predefined_type='TERRAIN')
terrain.ObjectPlacement = site.ObjectPlacement
terrain.Representation = shape_of([f.createIfcTriangulatedFaceSet(f.createIfcCartesianPointList3D(pts), None, None, faces)], 'Tessellation')
pset(terrain, 'OpenBEP_SiteContext', {'Source': 'Mapterhorn elevation tiles (terrarium), sampled every 10 m', 'Accuracy': 'About 1 m; check against a survey before design'})
contained.append(terrain)

for k, (poly, h, mh) in enumerate(buildings):
    zg = min(ground_at(*c) for c in poly.exterior.coords)
    cx_, cy_ = poly.exterior.coords[0]
    ring = [(round(x - cx_, 3), round(y - cy_, 3)) for x, y in poly.exterior.coords]
    prof = f.createIfcArbitraryClosedProfileDef('AREA', None, f.createIfcPolyline([f.createIfcCartesianPoint(p) for p in ring]))
    e = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcBuildingElementProxy', name=f'Neighbouring building {k + 1}')
    e.ObjectType = 'Existing building (context)'
    e.ObjectPlacement = place(cx_, cy_, zg)
    e.Representation = shape_of([extrude(prof, max(2.5, h - mh), mh)])
    pset(e, 'OpenBEP_SiteContext', {'Source': 'OpenStreetMap (ODbL), via OpenFreeMap', 'Height': round(h, 1), 'HeightSource': 'OpenStreetMap height or levels; 6 m when unknown'})
    contained.append(e)

for k, t in enumerate(trees):
    zg = ground_at(t['x'], t['y'])
    d = t['dhp']; h = t['h']; r = min(7, max(1, 0.8 + 0.08 * d))
    conifer = t['latin'].startswith(('Pinus', 'Picea', 'Abies', 'Thuja', 'Larix', 'Tsuga', 'Juniperus', 'Taxus', 'Pseudotsuga', 'Metasequoia', 'Taxodium'))
    trunk_h = h * (0.2 if conifer else 0.35)
    items = [extrude(f.createIfcCircleProfileDef('AREA', None, None, max(0.1, d / 200)), trunk_h)]
    tiers = [(0.15, 0.5, 1), (0.45, 0.8, 0.66), (0.75, 1, 0.33)] if conifer else [(0.35, 0.85, 1), (0.8, 1, 0.65)]
    for b0, b1, s in tiers:
        items.append(extrude(f.createIfcCircleProfileDef('AREA', None, None, r * s), h * (b1 - b0), h * b0))
    e = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcGeographicElement', name=t['en'] or t['fr'] or 'Tree', predefined_type='USERDEFINED')
    e.ObjectType = 'TREE'
    e.ObjectPlacement = place(t['x'], t['y'], zg)
    e.Representation = shape_of(items)
    pset(e, 'OpenBEP_SiteContext', {'SpeciesLatin': t['latin'], 'SpeciesFrench': t['fr'], 'SpeciesEnglish': t['en'], 'TrunkDiameter_cm': int(d),
                                    'PlantingYear': t['planted'] or '', 'HeightEstimated_m': float(h), 'Source': 'Ville de Montréal, Arbres publics (CC BY 4.0)'})
    contained.append(e)
ifcopenshell.api.run('spatial.assign_container', f, products=contained, relating_structure=site)

# ---------- files ----------
def csv_text(rows, head):
    s = io.StringIO(); w = csv.writer(s, lineterminator='\n'); w.writerow(head); w.writerows(rows); return s.getvalue()
terrain_csv = csv_text([(round(x, 2), round(y, 2), round(float(grid[i, j]), 2)) for i, y in enumerate(ys) for j, x in enumerate(xs)], ['x_mtm8', 'y_mtm8', 'z_m'])
trees_csv = csv_text([(round(t['x'], 2), round(t['y'], 2), round(ground_at(t['x'], t['y']), 2), t['latin'], t['fr'], t['en'], t['dhp'], t['planted'], t['h']) for t in trees],
                     ['x_mtm8', 'y_mtm8', 'ground_z_m', 'species_latin', 'species_fr', 'species_en', 'trunk_cm', 'planted', 'height_estimated_m'])
bgeo = {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'height_m': round(h, 1), 'min_height_m': round(mh, 1)},
         'geometry': mapping(Polygon([TO_LL.transform(x, y) for x, y in p.exterior.coords]))} for p, h, mh in buildings]}
readme = f"""# Site context: Bibliothèque de Saint-Michel, Montréal

What a new BIM project on this site should open with: the ground, the buildings around it and the
trees, in real coordinates. Concept from OpenBEP (https://openbep.com/world/), built {time.strftime('%Y-%m-%d')}.

Area: {2 * HALF} m by {2 * HALF} m around the library. {len(buildings)} neighbouring buildings, {len(trees)} public trees,
ground points every {STEP} m.

## Files

- `site-context.ifc` (IFC4): ground surface, neighbouring buildings as simple blocks, trees with species and size.
- `terrain-points.csv`: ground points (x, y, z) for a toposurface or toposolid.
- `trees.csv`: one row per tree. Height is estimated from trunk diameter: the City records diameter, not height.
- `buildings.geojson`: building outlines with heights (WGS84), for GIS tools.

## Coordinates

NAD83 / MTM zone 8 (EPSG:32188), metres. The IFC's local origin is the library's survey point,
{ORIGIN[0]} E, {ORIGIN[1]} N, so the model sits near 0,0. Elevations are metres above sea level (about 1 m accuracy).

## In Revit

1. Insert > Link IFC (or open it) and place it "Auto - Origin to Origin". Set the survey point to the values above.
2. For a real ground surface: Massing & Site > Toposurface (or Toposolid) from the points in `terrain-points.csv`.
3. Keep this link on its own workset, for example `Z-Linked IFC Site Context`. It is context, not design.

Check everything against a site survey before design. Heights of buildings and trees are approximate.

## Credits and licences

- Ground: Mapterhorn elevation tiles (https://mapterhorn.com/attribution).
- Buildings: © OpenStreetMap contributors, Open Database License (ODbL). Data derived from it stays under the ODbL.
- Trees: Ville de Montréal, "Arbres publics sur le territoire de la Ville", CC BY 4.0.
"""
tmp = OUT + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in (('README.md', readme), ('site-context.ifc', f.to_string()), ('terrain-points.csv', terrain_csv), ('trees.csv', trees_csv),
                       ('buildings.geojson', json.dumps(bgeo, separators=(',', ':')))):
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)); info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, data)
os.replace(tmp, OUT)
print(f'{len(buildings)} buildings, {len(trees)} trees, {grid.size} ground points, ground {grid.min():.1f} to {grid.max():.1f} m -> {OUT} ({os.path.getsize(OUT) // 1024} KB)')
