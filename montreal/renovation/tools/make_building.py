#!/usr/bin/env python3
"""Writes montreal/renovation/building.json: the Bibliothèque de Saint-Michel renovation, a FICTIONAL project.

Only the footprint, the number of storeys and the address are real (public data, sources in SITE below).
Everything inside (rooms, structure, equipment, hazardous materials) is invented.

Local frame: origin at the south-west corner of the footprint, x along the short side (east), y along the long
side (north), metres. SITE gives the corner in NAD83 / MTM zone 8 (EPSG:32188) and the rotation of the x axis
from grid east, so Revit's survey point can be set from it.

Every element has a stable key. The version files (versions/*.json) refer to these keys; the Revit runner keeps
a key -> ElementId map so element ids survive from one version to the next.
Run: python3 montreal/renovation/tools/make_building.py [--check]
"""
import json, math, sys, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'building.json')

SITE = {
    'name': 'Bibliothèque de Saint-Michel (fictional renovation)',
    'address': '7601, rue François-Perrault, Montréal (QC) H2A 3L6',
    'fiction': 'Projet fictif. La Ville ne prévoit pas ces travaux. L\'intérieur est inventé.',
    'crs': 'NAD83 / MTM zone 8 (EPSG:32188)',
    # South-west corner of the footprint and rotation of the local x axis from MTM grid east (degrees, counter-clockwise).
    'origin': {'x': 296834.76, 'y': 5046915.67},
    'rotation': 11.46,
    'footprint': {'width': 21.6, 'length': 38.8, 'area_m2': 838},
    'sources': [
        {'what': 'Footprint (6 vertices, 840 m2)', 'from': 'OpenStreetMap way 46866128 (CanVec 2009 import, Natural Resources Canada), ODbL', 'url': 'https://www.openstreetmap.org/way/46866128'},
        {'what': 'Built 1968, 2 storeys, 1 basement, 1 elevator, 2,437 m2 built, 826 m2 footprint', 'from': 'Ville de Montréal, Bâtiments municipaux, record 194', 'url': 'https://donnees.montreal.ca/dataset/batiments-municipaux'},
        {'what': 'Lot (park lot shared with the Maison du citoyen and the pool)', 'from': 'Ville de Montréal, Unités d\'évaluation foncière, UEV 02062331', 'url': 'https://donnees.montreal.ca/dataset/unites-evaluation-fonciere'},
        {'what': 'A real 2019 expansion added an elevator and an accessible washroom; kept as existing to remain', 'from': 'Coup d\'oeil, 13 June 2019', 'url': 'https://www.coupdoeil.info/non-classe/saint-michel-le-chantier-de-lagrandissement-de-la-bibliotheque-est-lance/'},
    ],
}

W, L = 21.6, 38.8
GX = [0.0, 7.2, 14.4, 21.6]                       # grids A to D (x)
GY = [round(i * L / 6, 3) for i in range(7)]       # grids 1 to 7 (y)
LEVELS = [('BSMNT-1', -3.35), ('1ST-FLR', 0.0), ('2ND-FLR', 4.27), ('3-ROOF', 8.23)]
ELEV = dict(LEVELS)
STOREYS = ['BSMNT-1', '1ST-FLR', '2ND-FLR']
TOP = {'BSMNT-1': '1ST-FLR', '1ST-FLR': '2ND-FLR', '2ND-FLR': '3-ROOF'}

E = []                                             # elements
def add(key, model, cat, fam, typ, level, geo, **kw):
    e = {'key': key, 'model': model, 'category': cat, 'family': fam, 'type': typ, 'level': level, 'geo': geo}
    e.update(kw); E.append(e); return e

# ---------------- STRUCT: existing 1968 concrete frame ----------------
for lv in STOREYS:
    for i, x in enumerate(GX):
        for j, y in enumerate(GY):
            add(f'S-COL-{lv}-{"ABCD"[i]}{j+1}', 'STRUCT', 'Structural Columns', 'M_Concrete-Rectangular-Column', '400 x 400mm',
                lv, {'pt': [x, y], 'top': TOP[lv]})
for lv in ['1ST-FLR', '2ND-FLR', '3-ROOF']:
    add(f'S-SLAB-{lv}', 'STRUCT', 'Floors', 'Floor', 'Concrete slab 200mm' if lv != '3-ROOF' else 'Concrete roof slab 200mm',
        lv, {'poly': [[0, 0], [W, 0], [W, L], [0, L]]}, structural=True)
add('S-SLAB-BSMNT-1', 'STRUCT', 'Floors', 'Floor', 'Concrete slab on grade 150mm', 'BSMNT-1', {'poly': [[0, 0], [W, 0], [W, L], [0, L]]}, structural=True)
corners = [[0, 0], [W, 0], [W, L], [0, L]]
for k, side in enumerate('SENW'):
    a, b = corners[k], corners[(k + 1) % 4]
    add(f'S-FDNWALL-{side}', 'STRUCT', 'Walls', 'Basic Wall', 'Foundation - Concrete 300mm', 'BSMNT-1', {'line': [a, b], 'top': '1ST-FLR'},
        structural=True, function='Foundation')
    add(f'S-FTG-{side}', 'STRUCT', 'Structural Foundations', 'Wall Foundation', 'Bearing Footing - 900 x 300', 'BSMNT-1', {'host': f'S-FDNWALL-{side}'})
for i, x in enumerate(GX[1:-1]):
    for j, y in enumerate(GY[1:-1]):
        add(f'S-PAD-{"BC"[i]}{j+2}', 'STRUCT', 'Structural Foundations', 'M_Footing-Rectangular', '1800 x 1800 x 450mm', 'BSMNT-1', {'pt': [x, y]})
for lv in ['1ST-FLR', '2ND-FLR', '3-ROOF']:
    for i, x in enumerate(GX):
        add(f'S-BEAM-{lv}-{"ABCD"[i]}', 'STRUCT', 'Structural Framing', 'M_Concrete-Rectangular Beam', '400 x 600mm', lv, {'line': [[x, 0], [x, L]]})

# ---------------- ARCH: existing envelope, partitions, openings, rooms ----------------
for lv in ['1ST-FLR', '2ND-FLR']:
    for k, side in enumerate('SENW'):
        a, b = corners[k], corners[(k + 1) % 4]
        add(f'A-EXTWALL-{lv}-{side}', 'ARCH', 'Walls', 'Basic Wall', 'Exterior - Brick on CMU 1968', lv, {'line': [a, b], 'top': TOP[lv]}, function='Exterior')
# Interior partitions per storey (invented 1968 layout). Lines in local metres.
PART = {
    'BSMNT-1': [('MECH', [[0, 26], [9, 26]]), ('MECH2', [[9, 26], [9, 38.8]]), ('STOR', [[9, 32], [21.6, 32]]),
                ('STAFF', [[12, 0], [12, 10]]), ('STAFF2', [[12, 10], [21.6, 10]]), ('WC', [[0, 10], [7, 10]]), ('WC2', [[7, 0], [7, 10]]),
                ('CORR', [[0, 16], [21.6, 16]])],
    '1ST-FLR': [('DESK', [[0, 8], [8, 8]]), ('OFFICE', [[14, 0], [14, 8]]), ('OFFICE2', [[14, 8], [21.6, 8]]),
                ('WC', [[0, 30], [8, 30]]), ('WC2', [[8, 30], [8, 38.8]]), ('KIDS', [[12, 26], [21.6, 26]]), ('KIDS2', [[12, 26], [12, 38.8]])],
    '2ND-FLR': [('STUDY1', [[0, 30], [21.6, 30]]), ('STUDY2', [[7.2, 30], [7.2, 38.8]]), ('STUDY3', [[14.4, 30], [14.4, 38.8]]),
                ('COMM', [[12, 0], [12, 12]]), ('COMM2', [[12, 12], [21.6, 12]]), ('WC', [[0, 8], [6, 8]]), ('WC2', [[6, 0], [6, 8]])],
}
for lv, parts in PART.items():
    for name, line in parts:
        add(f'A-PART-{lv}-{name}', 'ARCH', 'Walls', 'Basic Wall', 'Interior - CMU 190mm 1968' if lv == 'BSMNT-1' else 'Interior - Plaster on CMU 1968',
            lv, {'line': line, 'top': TOP[lv]}, function='Interior')
# Elevator shaft and accessible washroom from the real 2019 expansion: existing to remain.
for lv in STOREYS:
    add(f'A-SHAFT-{lv}', 'ARCH', 'Walls', 'Basic Wall', 'Shaft - Gypsum 2019', lv, {'rect': [[16.6, 30.5], [19.6, 33.5]], 'top': TOP[lv]}, function='Interior', era='2019')
add('A-WC-ACC-1ST-FLR', 'ARCH', 'Walls', 'Basic Wall', 'Interior - Gypsum 2019', '1ST-FLR', {'line': [[14, 34], [14, 38.8]], 'top': '2ND-FLR'}, function='Interior', era='2019')
add('A-ELEV-1', 'ARCH', 'Specialty Equipment', 'M_Elevator-Hydraulic', '1600 kg', 'BSMNT-1', {'pt': [18.1, 32.0]}, era='2019')
for lv in ['BSMNT-1', '1ST-FLR']:
    for s, pt in (('N', [3, 36.5]), ('S', [18.5, 2.5])):
        add(f'A-STAIR-{lv}-{s}', 'ARCH', 'Stairs', 'Assembled Stair', 'Concrete 1968', lv, {'pt': pt, 'top': TOP[lv]})
add('A-ROOF', 'ARCH', 'Roofs', 'Basic Roof', 'Built-up roofing 1968 on insulation 50mm', '3-ROOF', {'poly': [[0, 0], [W, 0], [W, L], [0, L]]})
for lv in STOREYS:
    add(f'A-FLOOR-{lv}', 'ARCH', 'Floors', 'Floor', 'Finish - Vinyl asbestos tile 1968' if lv == 'BSMNT-1' else 'Finish - Terrazzo 1968',
        lv, {'poly': [[0, 0], [W, 0], [W, L], [0, L]]}, structural=False)
    add(f'A-CEIL-{lv}', 'ARCH', 'Ceilings', 'Compound Ceiling', 'Acoustic tile 600x1200 1968', lv, {'poly': [[0, 0], [W, 0], [W, L], [0, L]], 'offset': 2.75})
# Windows: strip windows, 2 per bay on east and west facades, both floors; entrance doors.
for lv in ['1ST-FLR', '2ND-FLR']:
    for side, x in (('W', 0.0), ('E', W)):
        for j in range(6):
            for n in range(2):
                y = GY[j] + (n + 0.5) * (GY[1] - GY[0]) / 2
                add(f'A-WIN-{lv}-{side}{j+1}{"ab"[n]}', 'ARCH', 'Windows', 'M_Fixed', '1800 x 1500mm 1968 single glazed',
                    lv, {'host': f'A-EXTWALL-{lv}-{side}', 'at': [x, round(y, 3)], 'sill': 0.9})
    for k in range(4):
        add(f'A-WIN-{lv}-S{k+1}', 'ARCH', 'Windows', 'M_Fixed', '1800 x 1500mm 1968 single glazed', lv,
            {'host': f'A-EXTWALL-{lv}-S', 'at': [2.7 + k * 5.4, 0.0], 'sill': 0.9})
add('A-DOOR-ENTRY', 'ARCH', 'Doors', 'M_Double-Glass 2', '1800 x 2134mm', '1ST-FLR', {'host': 'A-EXTWALL-1ST-FLR-S', 'at': [10.8, 0.0]}, mark='D-100')
add('A-DOOR-EXIT-N', 'ARCH', 'Doors', 'M_Single-Flush', '915 x 2134mm', '1ST-FLR', {'host': 'A-EXTWALL-1ST-FLR-N', 'at': [3.0, L]}, mark='D-101')
# Interior doors: one per partition (on its midpoint), mark per storey.
n = {'BSMNT-1': 0, '1ST-FLR': 0, '2ND-FLR': 0}
for lv, parts in PART.items():
    for name, line in parts:
        n[lv] += 1
        (x1, y1), (x2, y2) = line
        pre = {'BSMNT-1': 'D-0', '1ST-FLR': 'D-1', '2ND-FLR': 'D-2'}[lv]
        add(f'A-DOOR-{lv}-{name}', 'ARCH', 'Doors', 'M_Single-Flush', '915 x 2134mm', lv,
            {'host': f'A-PART-{lv}-{name}', 'at': [round((x1 + x2) / 2, 3), round((y1 + y2) / 2, 3)]}, mark=f'{pre}{10 + n[lv]:02d}')
ROOMS = {
    'BSMNT-1': [('001', 'Salle mécanique', [4, 32]), ('002', 'Entreposage', [15, 35]), ('003', 'Personnel', [16, 5]),
                ('004', 'Toilettes', [3.5, 5]), ('005', 'Corridor', [10, 16]), ('006', 'Archives', [8, 21])],
    '1ST-FLR': [('101', 'Hall d\'entrée et comptoir de prêt', [4, 4]), ('102', 'Bureau', [18, 4]), ('103', 'Collections adultes', [8, 18]),
                ('104', 'Toilettes', [4, 34]), ('105', 'Section jeunesse', [17, 30]), ('106', 'Toilette accessible', [16, 37])],
    '2ND-FLR': [('201', 'Salle de lecture', [7, 20]), ('202', 'Salle d\'étude 1', [3.6, 34]), ('203', 'Salle d\'étude 2', [10.8, 34]),
                ('204', 'Salle d\'étude 3', [18, 34]), ('205', 'Salle communautaire', [17, 6]), ('206', 'Toilettes', [3, 4])],
}
for lv, rooms in ROOMS.items():
    for num, name, pt in rooms:
        add(f'A-ROOM-{num}', 'ARCH', 'Rooms', 'Room', 'Room', lv, {'pt': pt}, number=num, name=name)

# ---------------- MEP: existing 1968 systems (to be mostly replaced) ----------------
add('M-BOILER-1', 'MEP', 'Mechanical Equipment', 'M_Boiler', 'Oil-fired 1968 - 400 kW', 'BSMNT-1', {'pt': [2.5, 30]})
add('M-AHU-1', 'MEP', 'Mechanical Equipment', 'M_Air Handling Unit', 'AHU 1968 - 12000 L/s', 'BSMNT-1', {'pt': [5.5, 34]})
add('M-TANK-1', 'MEP', 'Mechanical Equipment', 'M_Water Heater', 'Electric 1968 - 270 L', 'BSMNT-1', {'pt': [7.5, 28]})
add('E-PANEL-MAIN', 'MEP', 'Electrical Equipment', 'M_Lighting and Appliance Panelboard', '600 A 1968', 'BSMNT-1', {'pt': [11, 37.5]})
for lv in STOREYS:
    add(f'E-PANEL-{lv}', 'MEP', 'Electrical Equipment', 'M_Lighting and Appliance Panelboard', '225 A 1968', lv, {'pt': [20.6, 15]})
# Light fixtures on a 3 x 3.2 m grid, air terminals on a 6 x 6.47 m grid, per storey.
for lv in STOREYS:
    z = 2.75
    for i in range(7):
        for j in range(12):
            add(f'E-LIGHT-{lv}-{i:02d}{j:02d}', 'MEP', 'Lighting Fixtures', 'M_Troffer Light - 2x4', '2x4 Fluorescent 1968', lv,
                {'pt': [round(1.5 + i * 3.1, 2), round(1.6 + j * 3.2, 2)], 'z': z, 'host': f'A-CEIL-{lv}'})
    for i in range(3):
        for j in range(6):
            for kind, dx in (('S', 0.0), ('R', 1.5)):
                add(f'M-DIFF-{lv}-{kind}{i}{j}', 'MEP', 'Air Terminals', 'M_Supply Diffuser' if kind == 'S' else 'M_Return Diffuser',
                    '600 x 600' , lv, {'pt': [round(3.6 + i * 7.2 + dx, 2), round(3.2 + j * 6.47, 2)], 'z': z, 'host': f'A-CEIL-{lv}'})
FIX = {'BSMNT-1': ([1.5, 2], 'WC'), '1ST-FLR': ([1.5, 32], 'WC'), '2ND-FLR': ([1.2, 1.5], 'WC')}
for lv, (pt, _) in FIX.items():
    for k in range(3):
        add(f'P-WC-{lv}-{k}', 'MEP', 'Plumbing Fixtures', 'M_Toilet-Commercial-Wall-3D', '1968', lv, {'pt': [pt[0] + k * 1.2, pt[1]]})
        add(f'P-LAV-{lv}-{k}', 'MEP', 'Plumbing Fixtures', 'M_Sink Vanity-Round', '1968', lv, {'pt': [pt[0] + k * 1.2, pt[1] + 3.0]})
add('P-WC-ACC', 'MEP', 'Plumbing Fixtures', 'M_Toilet-Commercial-Wall-3D', 'Accessible 2019', '1ST-FLR', {'pt': [15, 38]}, era='2019')

# ---------------- CIVIL: site around the building ----------------
add('C-TOPO', 'CIVIL', 'Topography', 'Toposurface', 'Existing grade', '1ST-FLR', {'rect': [[-15, -20], [W + 15, L + 15]], 'z': -0.15})
add('C-WALK-ENTRY', 'CIVIL', 'Floors', 'Floor', 'Site - Concrete walk 125mm', '1ST-FLR', {'poly': [[8.8, -12], [12.8, -12], [12.8, 0], [8.8, 0]]}, structural=False)
add('C-PIPE-STORM', 'CIVIL', 'Pipes', 'Pipe Types', 'PVC DR35 - 250mm', 'BSMNT-1', {'line': [[10, L], [10, L + 14]], 'z': -2.0}, system='Storm')
add('C-PIPE-SAN', 'CIVIL', 'Pipes', 'Pipe Types', 'PVC DR35 - 200mm', 'BSMNT-1', {'line': [[6, L], [6, L + 14]], 'z': -2.4}, system='Sanitary')
add('C-PIPE-WATER', 'CIVIL', 'Pipes', 'Pipe Types', 'Ductile iron - 150mm', 'BSMNT-1', {'line': [[4, L], [4, L + 14]], 'z': -2.0}, system='Domestic Cold Water')
add('C-CB-1', 'CIVIL', 'Plumbing Fixtures', 'M_Catch Basin', '600 x 600', '1ST-FLR', {'pt': [10, -10]})


# =====================================================================================================
# The renovation (the design the firms must reach by Final 100 %). Existing elements above carry
# status "existing"; the ones listed in DEMOLISH become "demolished"; the elements below are "new";
# TEMP ones are "temporary" (built and removed during construction). Work stage 1 keeps the 2nd floor open.
# =====================================================================================================
for e in E: e['status'] = 'existing'
DEMOLISH = set()
def demo(*keys):
    for k in keys:
        assert any(e['key'] == k for e in E), k
        DEMOLISH.add(k)
# New envelope on the west and north facades (stage 2, building closed), new roof.
for lv in ['1ST-FLR', '2ND-FLR']:
    demo(f'A-EXTWALL-{lv}-W', f'A-EXTWALL-{lv}-N')
    demo(*[e['key'] for e in E if e['key'].startswith(f'A-WIN-{lv}-W')])
demo('A-DOOR-EXIT-N', 'A-ROOF')
# Reorganised ground floor: the 1968 desk and office walls go.
demo('A-PART-1ST-FLR-DESK', 'A-PART-1ST-FLR-OFFICE', 'A-PART-1ST-FLR-OFFICE2',
     'A-DOOR-1ST-FLR-DESK', 'A-DOOR-1ST-FLR-OFFICE', 'A-DOOR-1ST-FLR-OFFICE2', 'A-ROOM-101', 'A-ROOM-102')
# Finishes with suspected hazardous materials, ceilings everywhere.
demo('A-FLOOR-BSMNT-1', *[f'A-CEIL-{lv}' for lv in STOREYS])
# Mechanical and electrical replaced; LED everywhere; ground floor air terminals replaced.
demo('M-BOILER-1', 'M-AHU-1', 'M-TANK-1', 'E-PANEL-MAIN')
demo(*[e['key'] for e in E if e['category'] == 'Lighting Fixtures'])
demo(*[e['key'] for e in E if e['key'].startswith('M-DIFF-1ST-FLR')])
for e in E:
    if e['key'] in DEMOLISH: e['status'] = 'demolished'

def new(key, model, cat, fam, typ, level, geo, stage=2, **kw):
    return add(key, model, cat, fam, typ, level, geo, status='new', stage=stage, **kw)
for lv in ['1ST-FLR', '2ND-FLR']:
    for side, (a, b) in (('W', ([0, L], [0, 0])), ('N', ([W, L], [0, L]))):
        new(f'A-EXTWALL-NEW-{lv}-{side}', 'ARCH', 'Walls', 'Basic Wall', 'Exterior - Brick veneer on insulated steel stud 2028',
            lv, {'line': [a, b], 'top': TOP[lv]}, function='Exterior')
    for j in range(6):
        new(f'A-WIN-NEW-{lv}-W{j+1}', 'ARCH', 'Windows', 'M_Fixed', '3000 x 1800mm triple glazed', lv,
            {'host': f'A-EXTWALL-NEW-{lv}-W', 'at': [0.0, round(GY[j] + (GY[1] - GY[0]) / 2, 3)], 'sill': 0.75})
    for k in range(3):
        new(f'A-WIN-NEW-{lv}-N{k+1}', 'ARCH', 'Windows', 'M_Fixed', '3000 x 1800mm triple glazed', lv,
            {'host': f'A-EXTWALL-NEW-{lv}-N', 'at': [3.6 + k * 7.2, L], 'sill': 0.75})
new('A-DOOR-NEW-EXIT-N', 'ARCH', 'Doors', 'M_Single-Flush', '1000 x 2134mm', '1ST-FLR', {'host': 'A-EXTWALL-NEW-1ST-FLR-N', 'at': [W - 3.0, L]}, mark='D-102')
new('A-ROOF-NEW', 'ARCH', 'Roofs', 'Basic Roof', 'SBS membrane on polyiso 150mm', '3-ROOF', {'poly': [[0, 0], [W, 0], [W, L], [0, L]]})
NEWPART = [('SERVICE', [[0, 10], [9, 10]]), ('MAKER', [[13, 0], [13, 12]]), ('MAKER2', [[13, 12], [21.6, 12]]), ('OFFICE', [[16, 12], [16, 18]])]
for name, line in NEWPART:
    new(f'A-PART-NEW-1ST-FLR-{name}', 'ARCH', 'Walls', 'Basic Wall', 'Interior - Gypsum on steel stud 2028', '1ST-FLR', {'line': line, 'top': '2ND-FLR'}, function='Interior', stage=1)
    (x1, y1), (x2, y2) = line
    new(f'A-DOOR-NEW-1ST-FLR-{name}', 'ARCH', 'Doors', 'M_Single-Flush', '915 x 2134mm', '1ST-FLR',
        {'host': f'A-PART-NEW-1ST-FLR-{name}', 'at': [round((x1 + x2) / 2, 3), round((y1 + y2) / 2, 3)]}, mark=f'D-1{20 + len(name) % 10}', stage=1)
for num, name, pt in [('101', 'Hall et point de service', [4, 4]), ('102', 'Laboratoire créatif', [17, 5]), ('107', 'Bureau', [18, 15])]:
    new(f'A-ROOM-NEW-{num}', 'ARCH', 'Rooms', 'Room', 'Room', '1ST-FLR', {'pt': pt}, number=num, name=name, stage=1)
new('A-FLOOR-NEW-BSMNT-1', 'ARCH', 'Floors', 'Floor', 'Finish - Rubber tile 2028', 'BSMNT-1', {'poly': [[0, 0], [W, 0], [W, L], [0, L]]}, structural=False, stage=1)
for lv in STOREYS:
    new(f'A-CEIL-NEW-{lv}', 'ARCH', 'Ceilings', 'Compound Ceiling', 'Acoustic tile 600x600 2028', lv, {'poly': [[0, 0], [W, 0], [W, L], [0, L]], 'offset': 2.9},
        stage=1 if lv != '2ND-FLR' else 2)
# STRUCT: roof reinforcement for the new rooftop units, new pads in the mechanical room.
for i, x in enumerate(GX[1:-1]):
    new(f'S-BEAM-NEW-3-ROOF-{"BC"[i]}', 'STRUCT', 'Structural Framing', 'W-Wide Flange', 'W310x52', '3-ROOF', {'line': [[x, 26], [x, 38.8]]})
for k, pt in enumerate([[3, 30], [6, 34], [3, 35.5]]):
    new(f'S-PAD-NEW-MECH-{k+1}', 'STRUCT', 'Structural Foundations', 'M_Footing-Rectangular', 'Housekeeping pad 2400 x 1500 x 150mm', 'BSMNT-1', {'pt': pt}, stage=1)
# MEP: new plant, LED lighting, new air terminals on the ground floor.
for key, cat, fam, typ, lv, pt in [
    ('M-AHU-N1', 'Mechanical Equipment', 'M_Air Handling Unit', 'AHU with heat recovery - 9000 L/s', '3-ROOF', [10.8, 32]),
    ('M-HP-1', 'Mechanical Equipment', 'M_Heat Pump', 'Air-to-water heat pump - 150 kW', '3-ROOF', [5, 34]),
    ('M-HP-2', 'Mechanical Equipment', 'M_Heat Pump', 'Air-to-water heat pump - 150 kW', '3-ROOF', [5, 30]),
    ('M-BOILER-N1', 'Mechanical Equipment', 'M_Boiler', 'Electric backup - 120 kW', 'BSMNT-1', [3, 30]),
    ('M-PUMP-1', 'Mechanical Equipment', 'M_Pump', 'Inline - 5 L/s', 'BSMNT-1', [6, 34]),
    ('M-PUMP-2', 'Mechanical Equipment', 'M_Pump', 'Inline - 5 L/s', 'BSMNT-1', [6, 35]),
    ('M-WH-N1', 'Mechanical Equipment', 'M_Water Heater', 'Electric - 300 L', 'BSMNT-1', [3, 35.5]),
    ('E-PANEL-NEW-MAIN', 'Electrical Equipment', 'M_Lighting and Appliance Panelboard', '800 A 2028', 'BSMNT-1', [11, 37.5])]:
    new(key, 'MEP', cat, fam, typ, lv, {'pt': pt}, stage=2 if lv == '3-ROOF' else 1)
for lv in STOREYS:
    for i in range(7):
        for j in range(12):
            new(f'E-LED-{lv}-{i:02d}{j:02d}', 'MEP', 'Lighting Fixtures', 'M_Troffer Light - 2x2', 'LED 600x600 - 32 W', lv,
                {'pt': [round(1.5 + i * 3.1, 2), round(1.6 + j * 3.2, 2)], 'z': 2.9, 'host': f'A-CEIL-NEW-{lv}'}, stage=1 if lv != '2ND-FLR' else 2)
for i in range(3):
    for j in range(6):
        for kind, dx in (('S', 0.0), ('R', 1.5)):
            new(f'M-DIFF-NEW-1ST-FLR-{kind}{i}{j}', 'MEP', 'Air Terminals', 'M_Supply Diffuser' if kind == 'S' else 'M_Return Diffuser', '600 x 600',
                '1ST-FLR', {'pt': [round(3.6 + i * 7.2 + dx, 2), round(3.2 + j * 6.47, 2)], 'z': 2.9, 'host': 'A-CEIL-NEW-1ST-FLR'}, stage=1)
# CIVIL: storm retention for the larger roof drains, bike racks.
new('C-TANK-RET', 'CIVIL', 'Plumbing Fixtures', 'M_Retention Tank', '30 m3', 'BSMNT-1', {'pt': [10, L + 8]})
for k in range(4):
    new(f'C-BIKE-{k+1}', 'CIVIL', 'Site', 'M_Bike Rack', '5 bikes', '1ST-FLR', {'pt': [14 + k * 1.2, -6]})
# Temporary works during stage 1: the 2nd floor stays open, so a protected exit and partitions on the ground floor.
for k, line in enumerate([[[0, 24], [12, 24]], [[12, 24], [12, 38.8]]]):
    add(f'A-TEMP-PART-{k+1}', 'ARCH', 'Walls', 'Basic Wall', 'Temporary - Plywood hoarding with fire separation', '1ST-FLR',
        {'line': line, 'top': '2ND-FLR'}, function='Interior', status='temporary', stage=1)
add('A-TEMP-DOOR-EXIT', 'ARCH', 'Doors', 'M_Single-Flush', '915 x 2134mm', '1ST-FLR', {'host': 'A-TEMP-PART-1', 'at': [6, 24]}, mark='D-T01', status='temporary', stage=1)

# Hazardous materials (invented): what the survey finds before demolition, and what demolition uncovers later.
HAZ = {'A-FLOOR-BSMNT-1': 'Amiante - tuiles de vinyle (relevé)', 'A-CEIL-BSMNT-1': 'Amiante - colle des tuiles (relevé)',
       'M-BOILER-1': 'Amiante - calorifuge (relevé)'}
HAZ_FOUND_LATER = {'A-PART-1ST-FLR-DESK': 'Amiante - enduit (découvert en démolition)', 'A-CEIL-1ST-FLR': 'Amiante - colle des tuiles (découvert en démolition)'}
for e in E:
    if e['key'] in HAZ: e['hazard'] = HAZ[e['key']]
    if e['key'] in HAZ_FOUND_LATER: e['hazardFoundLater'] = HAZ_FOUND_LATER[e['key']]

def main():
    doc = {'format': 'openbep-fictional-building', 'formatVersion': '0.1', 'site': SITE,
           'levels': [{'name': n, 'elevation': z} for n, z in LEVELS],
           'grids': [{'name': 'ABCD'[i], 'line': [[x, -2], [x, L + 2]]} for i, x in enumerate(GX)] +
                    [{'name': str(j + 1), 'line': [[-2, y], [W + 2, y]]} for j, y in enumerate(GY)],
           'models': {'ARCH': 'Architecte (fictif)', 'STRUCT': 'Ingénieur en structure (fictif)', 'MEP': 'Ingénieur en mécanique-électricité (fictif)', 'CIVIL': 'Ingénieur civil (fictif)'},
           'elements': E}
    keys = [e['key'] for e in E]
    assert len(keys) == len(set(keys)), 'duplicate keys'
    text = json.dumps(doc, ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if open(OUT, encoding='utf-8').read() != text: sys.exit('building.json is out of date: run make_building.py')
        print('building.json is up to date'); return
    open(OUT, 'w', encoding='utf-8').write(text)
    from collections import Counter
    print(len(E), 'elements', dict(Counter(e['model'] for e in E)), dict(Counter(e['status'] for e in E)))

if __name__ == '__main__':
    main()
