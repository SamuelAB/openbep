#!/usr/bin/env python3
"""Harbour Street Walk-up: a made-up mixed-use building, as the JSON that json2vim turns into a .vim.
Geometry in metres (x east, y north, z up). How full each firm's data is comes from profile.json.
Usage: python3 make_building.py profile.json out.json"""
import json, math, sys, uuid
prof = {e['elementType']: e for e in json.load(open(sys.argv[1]))['elementTypes']}
X, Y, EX = 26.0, 16.0, .3
LV = [('Basement', -3.0, 2.7), ('Ground floor', 0.0, 3.25), ('Second floor', 3.6, 2.65), ('Third floor', 6.6, 2.65), ('Roof', 9.6, 0)]
CAT = {'Walls': (-2000011, 'OST_Walls'), 'Floors': (-2000032, 'OST_Floors'), 'Roofs': (-2000035, 'OST_Roofs'), 'Windows': (-2000014, 'OST_Windows'), 'Doors': (-2000023, 'OST_Doors'),
       'Stairs': (-2000120, 'OST_Stairs'), 'Railings': (-2000126, 'OST_StairsRailing'), 'Fire Alarm Devices': (-2008085, 'OST_FireAlarmDevices'), 'Rooms': (-2000160, 'OST_Rooms'),
       'Structural Columns': (-2001330, 'OST_StructuralColumns'), 'Structural Framing': (-2001320, 'OST_StructuralFraming'), 'Structural Foundations': (-2001300, 'OST_StructuralFoundation'),
       'Lighting Fixtures': (-2001120, 'OST_LightingFixtures'), 'Air Terminals': (-2008013, 'OST_DuctTerminal'), 'Mechanical Equipment': (-2001140, 'OST_MechanicalEquipment'),
       'Plumbing Fixtures': (-2001160, 'OST_PlumbingFixtures'), 'Ducts': (-2008000, 'OST_DuctCurves'), 'Pipes': (-2008044, 'OST_PipeCurves'), 'Plumbing Equipment': (-2008230, 'OST_PlumbingEquipment'),
       'Electrical Equipment': (-2001040, 'OST_ElectricalEquipment')}
COL = {'Walls': (.90, .89, .86, 0), 'Floors': (.76, .76, .74, 0), 'Roofs': (.62, .63, .65, 0), 'Windows': (.60, .74, .84, .45), 'Doors': (.62, .47, .33, 0), 'Rooms': (.5, .7, .6, .85)}
els = []

# ---------- geometry
def box(x0, y0, z0, x1, y1, z1):
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    return v, [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
def merge(*parts):
    v, f = [], []
    for a, b in parts: n = len(v); v += a; f += [tuple(i + n for i in t) for t in b]
    return v, f
def tube(p, q, r, n=12):
    ax = max(range(3), key=lambda i: abs(q[i] - p[i])); u, w = [(1, 2), (2, 0), (0, 1)][ax]; v, f = [], []
    if q[ax] < p[ax]: p, q = q, p
    for c in (p, q):
        for k in range(n): a = 2 * math.pi * k / n; t = list(c); t[u] += r * math.cos(a); t[w] += r * math.sin(a); v.append(tuple(t))
    for k in range(n): m = (k + 1) % n; f += [(k, m, n + m), (k, n + m, n + k)]
    for k in range(1, n - 1): f += [(0, k + 1, k), (n, n + k, n + k + 1)]
    return v, f
def panel(axis, a0, a1, c, t, z0, z1, holes):
    """A wall along an axis with rectangular openings, one closed skin (no inner faces). holes: (from, to, sill, head)."""
    A = sorted({a0, a1, *[h[0] for h in holes], *[h[1] for h in holes]}); Z = sorted({z0, z1, *[max(z0, z0 + h[2]) for h in holes], *[min(z1, z0 + h[3]) for h in holes]})
    def solid(i, k):
        if not (0 <= i < len(A) - 1 and 0 <= k < len(Z) - 1): return False
        m, n = (A[i] + A[i + 1]) / 2, (Z[k] + Z[k + 1]) / 2
        return not any(h[0] < m < h[1] and z0 + h[2] < n < z0 + h[3] for h in holes)
    v, f = [], []
    P = (lambda a, s, z: (a, c + s * t / 2, z)) if axis == 'x' else (lambda a, s, z: (c + s * t / 2, a, z))
    def quad(*p): n = len(v); v.extend(p); f.extend([(n, n + 1, n + 2), (n, n + 2, n + 3)] if axis == 'x' else [(n, n + 2, n + 1), (n, n + 3, n + 2)])
    for i in range(len(A) - 1):
        for k in range(len(Z) - 1):
            if not solid(i, k): continue
            a, b, lo, hi = A[i], A[i + 1], Z[k], Z[k + 1]
            quad(P(a, -1, lo), P(b, -1, lo), P(b, -1, hi), P(a, -1, hi)); quad(P(b, 1, lo), P(a, 1, lo), P(a, 1, hi), P(b, 1, hi))
            if not solid(i - 1, k): quad(P(a, 1, lo), P(a, -1, lo), P(a, -1, hi), P(a, 1, hi))
            if not solid(i + 1, k): quad(P(b, -1, lo), P(b, 1, lo), P(b, 1, hi), P(b, -1, hi))
            if not solid(i, k - 1): quad(P(a, 1, lo), P(b, 1, lo), P(b, -1, lo), P(a, -1, lo))
            if not solid(i, k + 1): quad(P(a, -1, hi), P(b, -1, hi), P(b, 1, hi), P(a, 1, hi))
    return v, f

def add(et, cat, family, typ, lv, geo, props=None, name=None):
    e = {'et': et, 'cat': cat, 'family': family, 'type': typ, 'lv': lv, 'geo': geo, 'p': dict(props or {}), 'name': name or typ}
    els.append(e); return e

# ---------- walls, with their doors and windows
WT = {'P1 - 38x89 stud, 13 GWB each side': .114, 'P2 - 38x140 stud, plumbing wall': .165, 'S1 - Suite separation, double stud, 2x16 Type X each side': .254,
      'S2 - Corridor wall, 38x140 stud, 16 Type X + resilient channel': .2, 'S3 - Exit stair shaft wall': .2, 'Interior - 140 partition (temp)': .14,
      'E1 - Fibre cement on 38x140 stud, 2nd and 3rd floor': .3, 'E2 - Brick veneer on 38x140 stud, ground floor': .3, 'E3 - Parapet wall': .25,
      'FW1 - 250 concrete foundation wall': .3, 'FW2 - 200 concrete wall at the water entry pit': .2}
P1, P2, S1, S2, S3, PT, E1, E2, E3, FW1, FW2 = WT
DW = {'D1 - Suite entry 915x2134, solid core, 20 min': (.915, 2.134), 'D2 - Interior flat door 813x2032, hollow core': (.813, 2.032), 'D3 - Exit stair door 915x2134, hollow metal, 45 min': (.915, 2.134),
      'D4 - Service room door 915x2134, hollow metal': (.915, 2.134), 'D5 - Cafe and shop entrance, aluminium, glazed': (1.83, 2.134), 'D6 - Closet bifold 1220x2032': (1.22, 2.032), 'Standard': (.813, 2.032)}
D1, D2, D3, D4, D5, D6, D0 = DW
WW = {'W1 - Bedroom casement 900x1500': (.9, 1.5, .9), 'W2 - Living room fixed + awning 1800x1500': (1.8, 1.5, .9), 'W3 - Cafe and shop fixed 2400x2400': (2.4, 2.4, .45),
      'W4 - Stair window 900x1200, fixed': (.9, 1.2, 1.2), 'W5 - Bathroom awning 600x600': (.6, .6, 1.5)}
W1, W2, W3, W4, W5 = WW
def wall(lv, axis, a0, a1, c, typ, items=()):
    name, z, h = LV[lv]; t = WT[typ]; holes = []
    z1 = z + h if lv < 4 else z + .6
    if typ[:2] in ('E1', 'E2', 'FW') and typ != FW2 and lv < 4: z1 = LV[lv + 1][1] if typ != FW1 else -.128          # the outside wall covers the floor edge
    for typ2, at in items:                                  # at = centre of the opening along the wall
        if typ2 in DW: w, hh = DW[typ2]; holes.append((at - w / 2, at + w / 2, 0, hh))
        else: w, hh, s = WW[typ2]; holes.append((at - w / 2, at + w / 2, s, s + hh))
    et = 'wall_exterior' if typ[0] == 'E' else 'retaining_wall' if typ[:2] == 'FW' else 'wall_interior'
    area = (a1 - a0) * (z1 - z) - sum((q - p) * (min(s2, z1 - z) - s1) for p, q, s1, s2 in holes)
    bearing = typ in (S1, S2, S3) or et != 'wall_interior'
    add(et, 'Walls', 'Basic Wall', typ, lv, panel(axis, a0, a1, c, t, z, z1, holes),
        {'Function': {'wall_exterior': 'Exterior', 'retaining_wall': 'Foundation'}.get(et, 'Interior'), 'Area': f'{area:.1f}', 'Width': f'{t * 1000:.0f}', 'Length': f'{a1 - a0:.2f}', 'Unconnected Height': f'{(z1 - z) * 1000:.0f}',
         'Volume': f'{area * t:.2f}', 'Structural Usage': 'Bearing' if bearing else 'Non-bearing'})
    for (typ2, at), (p, q, s1, s2) in zip(items, holes):
        if typ2 in DW:
            leaf = lambda a, b: box(a, c - .022, z, b, c + .022, z + s2) if axis == 'x' else box(c - .022, a, z, c + .022, b, z + s2)
            g = merge(leaf(p, (p + q) / 2 - .005), leaf((p + q) / 2 + .005, q)) if typ2 in (D5, D6) else leaf(p, q)
            fam = 'Double-Glazed Storefront' if typ2 == D5 else 'Bifold-2 Panel' if typ2 == D6 else 'Single-Flush'
            add('door', 'Doors', fam, typ2, lv, g, {'Width': f'{(q - p) * 1000:.0f}', 'Height': f'{s2 * 1000:.0f}', 'Function': 'Exterior' if et == 'wall_exterior' else 'Interior'})
        else:
            fr = lambda a, b, lo, hi, d: box(a, c - d, z + lo, b, c + d, z + hi) if axis == 'x' else box(c - d, a, z + lo, c + d, b, z + hi)
            mull = [fr((p + q) / 2 - .025, (p + q) / 2 + .025, s1 + .05, s2 - .05, .04)] if typ2 in (W2, W3) else []
            g = merge(fr(p, p + .05, s1, s2, .05), fr(q - .05, q, s1, s2, .05), fr(p + .05, q - .05, s1, s1 + .05, .05), fr(p + .05, q - .05, s2 - .05, s2, .05), fr(p + .05, q - .05, s1 + .05, s2 - .05, .01), *mull)
            fam = {'W1': 'Casement', 'W2': 'Fixed with Awning', 'W3': 'Fixed', 'W4': 'Fixed', 'W5': 'Awning'}[typ2[:2]]
            add('window', 'Windows', fam, typ2, lv, g, {'Width': f'{(q - p) * 1000:.0f}', 'Height': f'{(s2 - s1) * 1000:.0f}', 'Sill Height': f'{s1 * 1000:.0f}'})
rooms = []
def room(lv, name, num, x0, y0, x1, y1, suite, use, occ='Group C', sleep=False):
    n, z, h = LV[lv]
    e = add('space', 'Rooms', 'Room', 'Room', lv, box(x0, y0, z, x1, y1, z + h), {'Name': name, 'Number': num}, name)
    e.update(num=num, box=(x0, y0, x1, y1), suite=suite, use=use, occ=occ, sleep=sleep); rooms.append(e); return e

# ---------- floor by floor
def shell(lv, south, north, west, east):
    typ = {0: FW1, 1: E2, 2: E1, 3: E1}[lv]
    for (axis, c, a0, a1, items) in (('x', .15, 0, X, south), ('x', Y - .15, 0, X, north), ('y', .15, .3, Y - .3, west), ('y', X - .15, .3, Y - .3, east)):
        cuts = [a0, a1] if axis == 'y' or lv == 0 else [a0, 6.5, 13.0, 19.5, a1]       # long walls are modelled bay by bay
        if axis == 'x' and lv: cuts = [a0, 7.0, 13.0, 19.0, a1]
        for a, b in zip(cuts, cuts[1:]): wall(lv, axis, a, b, c, typ, [i for i in items if a < i[1] < b])
def core(lv, south_doors, north_doors):
    wall(lv, 'x', .3, X - .3, 7.1, S2, south_doors); wall(lv, 'x', 3.1, X - 3.1, 8.9, S2, north_doors)
    wall(lv, 'x', .3, 2.9, 8.9, S3, [(D3, 1.6)]); wall(lv, 'x', X - 2.9, X - .3, 8.9, S3, [(D3, X - 1.6)])
    wall(lv, 'y', 8.8, Y - .3, 3.0, S3); wall(lv, 'y', 8.8, Y - .3, X - 3.0, S3)
    b = 'B' if lv == 0 else str(lv)
    room(lv, 'Corridor', b + '00', .3, 7.2, X - .3, 8.8, 'COMMON', 'Public corridor')
    room(lv, 'Exit stair west', 'ST1-' + b, .3, 9.0, 2.9, Y - .3, 'COMMON', 'Exit stair'); room(lv, 'Exit stair east', 'ST2-' + b, X - 2.9, 9.0, X - .3, Y - .3, 'COMMON', 'Exit stair')

def flat2(lv, x, no, flip):
    """Two-bedroom flat on the street side, 12.6 m wide from x. flip mirrors it."""
    m = (lambda a: x + 12.6 - a) if flip else (lambda a: x + a); s = str(no)
    R = lambda nm, i, a, y0, b, y1, use, sl=False: room(lv, nm, f'{s}-{i}', min(m(a), m(b)), y0, max(m(a), m(b)), y1, s, use, sleep=sl)
    H = lambda a, b, c, typ, it=(): wall(lv, 'x', min(m(a), m(b)), max(m(a), m(b)), c, typ, [(d, m(q)) for d, q in it])
    V = lambda y0, y1, a, typ, it=(): wall(lv, 'y', y0, y1, m(a), typ, it)
    R('Living room', 1, 0, .3, 5.6, 4.2, 'Living'); R('Kitchen', 2, 0, 4.2, 5.6, 7.0, 'Kitchen'); R('Bedroom 1', 3, 5.72, .3, 9.1, 3.9, 'Bedroom', True); R('Bedroom 2', 4, 9.22, .3, 12.6, 3.9, 'Bedroom', True)
    R('Hall', 5, 5.72, 4.02, 12.6, 5.1, 'Hallway'); R('Entry', 6, 5.72, 5.22, 7.6, 7.0, 'Hallway'); R('Closet', 7, 7.72, 5.22, 9.1, 7.0, 'Closet'); R('Bathroom', 8, 9.27, 5.22, 12.6, 7.0, 'Bathroom')
    V(.3, 5.16, 5.66, P1, [(D2, 4.55)]); H(5.72, 12.6, 3.96, P1, [(D2, 8.3), (D2, 10.2)]); V(.3, 3.9, 9.16, P1); H(7.6, 12.6, 5.16, P1, [(D6 if no != 301 else D0, 8.41), (D2, 10.0)])
    V(5.22, 7.0, 7.66, P1); V(5.22, 7.0, 9.185, P2)
    FIX(lv, s, [('WC', m(11.0), 6.6), ('LAV', m(12.1), 6.65), ('TUB', m(12.2), 5.95), ('KS', m(2.4), 6.65)], (m(8.4), 6.4), no)
    ALARM(lv, [(m(2.8), 2.3), (m(7.4), 2.1), (m(10.9), 2.1), (m(8.6), 4.55)]); LIGHTS(lv, [(m(1.6), 1.6), (m(4.0), 1.6), (m(1.6), 3.2), (m(4.0), 3.2), (m(2.8), 5.6), (m(7.4), 2.8), (m(10.9), 2.8), (m(7.2), 4.55), (m(10.9), 4.55), (m(6.6), 6.1), (m(11.0), 6.1)])
    AIR(lv, no, (m(8.4), 5.7), [(m(2.8), .9), (m(7.4), .9), (m(10.9), .9)], [(m(11.4), 5.6), (m(3.4), 6.3)], 4.9)
def flat1(lv, x, no, flip):
    """One-bedroom flat on the garden side, 9.8 m wide from x."""
    m = (lambda a: x + 9.8 - a) if flip else (lambda a: x + a); s = str(no)
    R = lambda nm, i, a, y0, b, y1, use, sl=False: room(lv, nm, f'{s}-{i}', min(m(a), m(b)), y0, max(m(a), m(b)), y1, s, use, sleep=sl)
    H = lambda a, b, c, typ, it=(): wall(lv, 'x', min(m(a), m(b)), max(m(a), m(b)), c, typ, [(d, m(q)) for d, q in it])
    V = lambda y0, y1, a, typ, it=(): wall(lv, 'y', y0, y1, m(a), typ, it)
    R('Living room', 1, 0, 12.0, 5.2, 15.7, 'Living'); R('Kitchen', 2, 0, 9.0, 5.2, 12.0, 'Kitchen'); R('Bedroom 1', 3, 5.32, 12.02, 9.8, 15.7, 'Bedroom', True)
    R('Hall', 4, 5.32, 9.0, 7.3, 11.9, 'Hallway'); R('Bathroom', 5, 7.47, 9.0, 9.8, 11.1, 'Bathroom'); R('Closet', 6, 7.47, 11.22, 9.8, 11.9, 'Closet')
    V(9.0, 15.7, 5.26, P1, [(D2, 11.2)]); H(5.32, 9.8, 11.96, P1, [(D2, 6.3)]); V(9.0, 11.9, 7.385, P2, [(D2, 10.3)]); H(7.47, 9.8, 11.16, PT if no in (103, 104) else P1)
    FIX(lv, s, [('WC', m(8.0), 9.4), ('LAV', m(8.9), 9.35), ('TUB', m(9.4), 10.2), ('KS', m(2.4), 9.35)], (m(9.2), 11.55), no)
    ALARM(lv, [(m(2.6), 13.8), (m(6.3), 11.4)] + ([(m(7.5), 13.8)] if no != 204 else []));   # flat 204 is left without a bedroom alarm, so the code check has something true to find
    LIGHTS(lv, [(m(1.5), 14.6), (m(3.8), 14.6), (m(1.5), 12.8), (m(3.8), 12.8), (m(2.6), 10.4), (m(7.5), 13.2), (m(6.3), 10.2), (m(8.6), 10.4)])
    AIR(lv, no, (m(8.6), 11.55), [(m(2.6), 15.0), (m(7.5), 15.0)], [(m(8.6), 9.8), (m(3.4), 9.8)], 12.6)

# ---------- services
PF = {'WC': ('WC-1 - Floor-mounted toilet, 4.8 L', 'Toilet-Domestic', .38, .7, .75), 'LAV': ('LAV-1 - Vanity lavatory', 'Sink Vanity-Round', .6, .5, .85), 'KS': ('KS-1 - Kitchen sink, double bowl', 'Sink Kitchen-Double', .84, .55, .92),
      'TUB': ('TUB-1 - Bathtub with shower 1525', 'Tub-Rectangular', .76, 1.5, .55), 'LT': ('LT-1 - Laundry tub', 'Sink-Mop', .6, .6, .85), 'WC2': ('WC-2 - Barrier-free toilet, cafe washroom', 'Toilet-Commercial', .4, .75, .8)}
def rect(x0, y0, x1, y1, z0, z1): return box(min(x0, x1), min(y0, y1), z0, max(x0, x1), max(y0, y1), z1)
def fixture(lv, k, x, y, std=False):
    t, fam, w, d, h = PF[k]; z = LV[lv][1]; add('plumbing_fixture', 'Plumbing Fixtures', fam, 'Standard' if std else t, lv, rect(x - w / 2, y - d / 2, x + w / 2, y + d / 2, z, z + h))
def pipe(lv, p, q, kind):
    r, t, sys_ = {'cw': (.02, 'Copper - Type L, domestic water', 'Domestic Cold Water 1'), 'hw': (.02, 'Copper - Type L, domestic water', 'Domestic Hot Water 1'), 'san': (.05, 'PVC - DWV, sanitary', 'Sanitary 1'), 'gas': (.03, 'Steel - Schedule 40, gas', '')}[kind]
    L = math.dist(p, q)
    if L > .05: add('pipe', 'Pipes', 'Pipe Types', t, lv, tube(p, q, r), {'Length': f'{L:.2f}'})['sys'] = sys_
def FIX(lv, s, items, riser, no):
    z = LV[lv][1]; rx, ry = riser
    for k, x, y in items: fixture(lv, k, x, y, std=(k in ('KS', 'TUB') and no in (103, 104, 201)) or (k in ('WC', 'LAV') and no == 104))
    for d, kind in ((0, 'san'), (.12, 'cw'), (.2, 'hw')): pipe(lv, (rx + d, ry, z - .3), (rx + d, ry, z + LV[lv][2]), kind)
    for k, x, y in items:
        if k in ('KS', 'TUB'): pipe(lv, (rx, ry, z - .15), (x, ry, z - .15), 'san'); pipe(lv, (rx + .12, ry + .06, z + 2.5), (x, ry + .06, z + 2.5), 'cw'); pipe(lv, (rx + .2, ry - .06, z + 2.5), (x, ry - .06, z + 2.5), 'hw')
def ALARM(lv, pts, t='SA - Smoke alarm, hardwired with battery backup'):
    z = LV[lv][1] + LV[lv][2]
    for x, y in pts: add('fire_alarm_device', 'Fire Alarm Devices', 'Smoke Alarm', t if lv < 3 and lv > 0 else 'Smoke Alarm (temporary type)', lv, tube((x, y, z - .05), (x, y, z), .07))
L_ = {'L1 - LED downlight 150 dia.': .15, 'L2 - LED surface corridor fixture 1200': 1.2, 'L3 - Exit sign, LED, battery': .3, 'L4 - Emergency battery unit, twin head': .3, 'Generic': .3}
L1, L2, L3, L4, L0 = L_
def light(lv, x, y, t):
    z = LV[lv][1] + LV[lv][2]; w = L_[t]
    g = tube((x, y, z - .08), (x, y, z), w / 2) if t in (L1, L0) else rect(x - w / 2, y - .06, x + w / 2, y + .06, z - (.25 if t in (L3, L4) else .08), z - (.05 if t in (L3, L4) else 0))
    add('light_fixture', 'Lighting Fixtures', {'L1': 'Downlight - Recessed', 'L2': 'Surface Linear', 'L3': 'Exit Sign', 'L4': 'Emergency Light', 'Ge': 'Generic Light'}[t[:2]], t, lv, g)
def LIGHTS(lv, pts):
    for i, (x, y) in enumerate(pts): light(lv, x, y, L0 if lv == 3 or (lv == 1 and i % 2) else L1)
def terminal(lv, x, y, t, w, d):
    z = LV[lv][1] + LV[lv][2]; add('air_terminal', 'Air Terminals', t.split(' - ')[0], t, lv, rect(x - w / 2, y - d / 2, x + w / 2, y + d / 2, z - .04, z))
def duct(lv, p, q, kind, w=.25, h=.2):
    L = math.dist(p, q); ax = max(range(3), key=lambda i: abs(q[i] - p[i]))
    if L < .1: return
    if kind == 'rect':
        lo = [min(a, b) for a, b in zip(p, q)]; hi = [max(a, b) for a, b in zip(p, q)]
        for i in range(3):
            if i != ax: s = (h if i == 2 else w) / 2; lo[i] -= s; hi[i] += s
        g, t, size = box(*lo, *hi), 'Rectangular Duct - Galvanized, mitered elbows', f'{w * 1000:.0f}x{h * 1000:.0f}'
    else: g, t, size = tube(p, q, w / 2), 'Flex Duct Round - Insulated' if kind == 'flex' else 'Round Duct - Galvanized, taps', f'{w * 1000:.0f}ø'
    return add('duct', 'Ducts', t.split(' - ')[0], t, lv, g, {'Size': size, 'Length': f'{L:.2f}'})
def AIR(lv, no, erv, sup, exh, ymain):
    z = LV[lv][1] + LV[lv][2] - .2; x, y = erv
    add('ahu', 'Mechanical Equipment', 'Energy Recovery Ventilator', 'ERV - Energy recovery ventilator, in-suite', lv, rect(x - .35, y - .25, x + .35, y + .25, z - .35, z + .1))['mark'] = f'ERV-{no}'
    duct(lv, (x, y, z), (x, ymain, z), 'round', .15); far = [p for p in sup]
    for sx, sy in far:
        duct(lv, (x, ymain, z), (sx, ymain, z), 'round', .15); duct(lv, (sx, ymain, z), (sx, sy, z), 'round', .125); terminal(lv, sx, sy, 'Supply Diffuser - 300x300 ceiling' if lv < 3 else 'Standard', .3, .3)
    for k, (sx, sy) in enumerate(exh):
        duct(lv, (x, y - .1, z - .12), (sx, y - .1, z - .12), 'flex', .125); terminal(lv, sx, sy, 'Exhaust Grille - Bathroom 150 dia.' if k == 0 else 'Kitchen Exhaust Hood Connection', .2, .2)
def panelboard(lv, x, y, t, mark, w=.45):
    z = LV[lv][1]; add('distribution_board', 'Electrical Equipment', 'Panelboard', t, lv, rect(x - w / 2, y - .07, x + w / 2, y + .07, z + .8 if w < .8 else z, z + 1.8 if w < .8 else z + 2.0))['mark'] = mark
def equip(lv, x, y, w, d, h, t, fam, mark, z=None):
    z = LV[lv][1] if z is None else z; add('ahu', 'Mechanical Equipment', fam, t, lv, rect(x - w / 2, y - d / 2, x + w / 2, y + d / 2, z, z + h))['mark'] = mark

def corridor_services(lv):
    for i in range(6): light(lv, 3 + i * 4, 8.0, L2)
    for x in (1.6, X - 1.6): light(lv, x, 8.0, L3); light(lv, x, 10.0, L4)
    for i, (a, b) in enumerate(zip((2, 7, 13, 19), (7, 13, 19, 24))): duct(lv, (a, 7.5, LV[lv][1] + LV[lv][2] - .2), (b, 7.5, LV[lv][1] + LV[lv][2] - .2), 'rect', .4, .25)
    for x in (4.5, 13, 21.5): terminal(lv, x, 7.5, 'Return Grille - 600x300' if x == 13 else 'Supply Diffuser - 300x300 ceiling', .6 if x == 13 else .3, .3)

# basement
shell(0, [], [], [], []); core(0, [(D4, 4.0), (D4, 12.5), (D4, 21.0)], [(D4, 7.0), (D4, 14.5), (D4, 20.0)])
for x in (8.1, 17.1): wall(0, 'y', .3, 7.0, x, P1)
for x in (12.1, 17.1): wall(0, 'y', 9.0, Y - .3, x, S3 if x < 13 else P1)
wall(0, 'x', 17.2, 20.0, 12.0, FW2); wall(0, 'y', 12.1, Y - .3, 20.0, FW2)
for a in ((8.2, 'Storage lockers', 'B02', 17.0, 'Storage'), (.3, 'Bicycle room', 'B01', 8.0, 'Storage'), (17.2, 'Laundry', 'B03', 25.7, 'Laundry')): room(0, a[1], a[2], a[0], .3, a[3], 7.0, 'COMMON', a[4])
for a in ((3.1, 'Mechanical room', 'B04', 12.0, 'Mechanical room'), (12.2, 'Electrical room', 'B05', 17.0, 'Electrical room'), (17.2, 'Water entry', 'B06', 22.9, 'Service room')): room(0, a[1], a[2], a[0], 9.0, a[3], Y - .3, 'COMMON', a[4])
for i in range(5): wall(0, 'y', .3, 3.0, 9.9 + i * 1.5, P1)
wall(0, 'x', 8.2, 17.0, 3.06, P1, [(D2, 9.05 + i * 1.5) for i in range(5)])
corridor_services(0); ALARM(0, [(8, 8.3), (18, 8.3), (4, 3.5), (21, 3.5), (12.5, 5)])
for x in (2, 5, 10, 12.5, 15, 19, 22, 24.5): light(0, x, 5.0, L1)
for x in (4.5, 8, 10.5, 14, 16, 18.5, 21.5): light(0, x, 12.5, L1)
for x, t, r in ((5.0, 'DWH-1 - Gas water heater, 380 L, condensing', .35), (6.2, 'DWH-1 - Gas water heater, 380 L, condensing', .35), (7.4, 'DWH-2 - Electric water heater, 150 L', .28)):
    add('water_heater', 'Plumbing Equipment', 'Water Heater', t, 0, tube((x, 14.6, -3.0), (x, 14.6, -1.3), r, 20))
equip(0, 10.6, 14.8, .6, .6, .6, 'EF - Exhaust fan, basement', 'Fan - Inline', 'EF-1', -1.0); equip(0, 24, 5.9, .5, .5, .5, 'EF - Exhaust fan, basement', 'Fan - Inline', 'EF-2', -1.0)
fixture(0, 'LT', 18.0, 6.5); fixture(0, 'LT', 19.0, 6.5); fixture(0, 'LT', 11.4, 14.9)
panelboard(0, 13.2, 15.5, 'MDP - Main distribution panel 600 A 120/208 V', 'MDP', .9); panelboard(0, 14.6, 15.6, 'HP - House panel 200 A', 'HP')
for x0, x1, kind, dy in ((5.0, 22, 'cw', 0), (5.0, 22, 'hw', .15), (4, 22, 'san', .4), (4, 11, 'gas', .6)):
    for a, b in zip(range(int(x0), int(x1), 4), list(range(int(x0) + 4, int(x1), 4)) + [int(x1)]): pipe(0, (a, 9.6 + dy, -.6), (b, 9.6 + dy, -.6), kind)
for x in (5.0, 6.2): pipe(0, (x, 10.2, -.6), (x, 14.6, -.6), 'gas'); pipe(0, (x + .1, 9.6, -.55), (x + .1, 14.4, -.55), 'cw')

# ground floor
shell(1, [(W3, 2.2), (W3, 5.2), (D5, 8.7), (D5, 11.9 + 1.1), (W3, 16.6), (D5, 20.2), (W3, 23.4)][:3] + [(W3, 16.6), (D5, 20.2), (W3, 23.4)], [(W2, 5.7), (W1, 10.6), (W1, 15.4), (W2, 20.3), (W4, 1.6), (W4, X - 1.6)], [(W3, 3.0)], [(W3, 3.0)])
core(1, [(D4, 2.6), (D4, 13.0), (D4, 18.0)], [(D1, 9.4), (D1, 16.6)])
wall(1, 'y', .3, 7.0, 11.1, S3); wall(1, 'y', .3, 7.0, 14.9, S3); wall(1, 'x', .3, 11.0, 4.5, P1, [(D2, 2.5), (D2, 5.8), (D2, 9.0)]); wall(1, 'y', 4.56, 7.0, 4.7, P2); wall(1, 'y', 4.56, 7.0, 6.9, P2)
room(1, 'Cafe', '101', .3, .3, 11.0, 4.44, 'CAFE', 'Dining', 'A-2'); room(1, 'Cafe kitchen', '102', .3, 4.56, 4.6, 7.0, 'CAFE', 'Kitchen', 'A-2'); room(1, 'Washroom', '105', 4.8, 4.56, 6.8, 7.0, 'CAFE', 'Washroom', 'A-2'); room(1, 'Cafe back seating', '106', 7.0, 4.56, 11.0, 7.0, 'CAFE', 'Dining', 'A-2')
room(1, 'Entrance lobby', '100L', 11.2, .3, 14.8, 7.0, 'COMMON', 'Lobby'); room(1, 'Shop', '107', 15.0, .3, X - .3, 7.0, 'SHOP', 'Retail', 'Group E')
wall(1, 'y', 9.0, Y - .3, 13.0, S1); flat1(1, 3.1, 103, False); flat1(1, 13.1, 104, True); corridor_services(1)
fixture(1, 'WC2', 5.4, 6.5); fixture(1, 'LAV', 6.4, 6.6); fixture(1, 'KS', 1.6, 6.6); fixture(1, 'KS', 3.2, 6.6)
for x in (1.5, 4.5, 7.5, 10): light(1, x, 1.8, L1); light(1, x, 3.4, L1)
for x in (2.5, 5.8, 9.0, 12.2, 13.8): light(1, x, 5.7, L1)
for x in (16.5, 18.5, 20.5, 22.5, 24.5): light(1, x, 2.2, L0); light(1, x, 5.0, L0)
for x0, x1, sy, n in ((1, 11, 2.6, 4), (15.4, 25, 3.6, 4)):
    st = (x1 - x0) / n
    for i in range(n):
        duct(1, (x0 + i * st, sy, 3.0), (x0 + (i + 1) * st, sy, 3.0), 'rect', .6 if i < 2 else .4, .4 if i < 2 else .3); cx = x0 + (i + .5) * st
        duct(1, (cx, sy, 3.0), (cx, sy - 1.3, 3.0), 'round', .2); terminal(1, cx, sy - 1.3, 'Supply Diffuser - 300x300 ceiling', .3, .3); terminal(1, cx, sy + .9, 'Return Grille - 600x300', .6, .3)
panelboard(1, 2.0, 4.7, 'CP - Cafe panel 225 A', 'CP')
# upper floors
for lv in (2, 3):
    n = lv * 100
    shell(lv, [(W2, 3.1), (W1, 7.7), (W1, 11.2), (W1, 14.8), (W1, 18.3), (W2, 22.9)], [(W2, 5.7), (W1, 10.6), (W1, 15.4), (W2, 20.3), (W4, 1.6), (W4, X - 1.6)], [(W1, 2.2), (W5, 5.6), (W4, 8.0)], [(W1, 2.2), (W5, 5.6), (W4, 8.0)])
    core(lv, [(D1, 6.9), (D1, 19.1)], [(D1, 9.4), (D1, 16.6)])
    wall(lv, 'y', .3, 7.0, 13.0, S1); wall(lv, 'y', 9.0, Y - .3, 13.0, S1)
    flat2(lv, .3, n + 1, False); flat2(lv, 13.1, n + 2, True); flat1(lv, 3.1, n + 3, False); flat1(lv, 13.1, n + 4, True); corridor_services(lv)
for lv, no, x, y in ((1, 103, 8.2, 9.1), (1, 104, 17.8, 9.1), (2, 201, 6.6, 6.9), (2, 202, 19.4, 6.9), (2, 203, 8.2, 9.1), (2, 204, 17.8, 9.1), (3, 301, 6.6, 6.9), (3, 302, 19.4, 6.9), (3, 303, 8.2, 9.1), (3, 304, 17.8, 9.1)): panelboard(lv, x + .5, y, 'SP - Suite panel 100 A, 24 circuits', f'SP-{no}')

# structure
def slab(lv, x0, y0, x1, y1, t, th):
    z = LV[lv][1]; a = (x1 - x0) * (y1 - y0); add('slab', 'Floors', 'Floor', t, lv, box(x0, y0, z - th, x1, y1, z), {'Area': f'{a:.1f}', 'Volume': f'{a * th:.1f}', 'Default Thickness': f'{th * 1000:.0f}'})
SOG, FL1, FL2 = 'SOG - 125 slab on grade', 'FL1 - Wood I-joist floor 302, 16 OSB, 38 topping', 'FL2 - Steel deck 38 + 90 concrete, ground floor over cafe'
slab(0, 0, 0, X, Y, SOG, .125)
for lv in (1, 2, 3):
    t, th = (FL2, .128) if lv == 1 else (FL1, .35)
    slab(lv, 0, 0, 13, 9, t, th); slab(lv, 13, 0, X, 9, t, th); slab(lv, 3, 9, 13, Y, FL1, .35); slab(lv, 13, 9, X - 3, Y, FL1, .35)
ST = [(4.4, .6), (8.8, .6), (4.4, 4.5), (8.8, 4.5), (13, .6), (13, 4.5), (17.2, .6), (17.2, 4.5), (21.6, .6), (21.6, 4.5)]
for i, (x, y) in enumerate(ST):
    for lv in (0, 1):
        z, h = LV[lv][1], LV[lv][2]; s = .076; t = 'HSS 152x152x9.5' if y > 1 or lv == 0 else 'W200x46'
        g = box(x - s, y - s, z, x + s, y + s, z + h - .3) if t[0] == 'H' else merge(box(x - .1, y - .1, z, x + .1, y - .088, z + h - .3), box(x - .1, y + .088, z, x + .1, y + .1, z + h - .3), box(x - .006, y - .088, z, x + .006, y + .088, z + h - .3))
        add('structural_column', 'Structural Columns', 'HSS-Column' if t[0] == 'H' else 'W Shapes-Column', t, lv, g, {'Length': f'{(h - .3) * 1000:.0f}'})
for x in (6.5, 19.5): add('structural_column', 'Structural Columns', 'Timber-Column', 'Wood post 140x140 SPF', 2, box(x - .07, 8.72, 3.6, x + .07, 8.86, 6.2), {'Length': '2600'})
def beam(lv, p, q, t):
    d, w = {'W310x39': (.31, .165), 'W250x33': (.258, .146), 'LVL 3-45x302': (.302, .135), 'Glulam 130x342': (.342, .13)}[t]; z = LV[lv][1] + LV[lv][2]; (x0, y0), (x1, y1) = p, q; h = w / 2
    a = (min(x0, x1) - (0 if x0 != x1 else h), min(y0, y1) - (0 if y0 != y1 else h)); b = (max(x0, x1) + (0 if x0 != x1 else h), max(y0, y1) + (0 if y0 != y1 else h))
    L = lambda k0, k1, z0, z1: box(a[0] + (0 if x0 != x1 else k0), a[1] + (0 if y0 != y1 else k0), z0, b[0] - (0 if x0 != x1 else k0), b[1] - (0 if y0 != y1 else k0), z1)
    g = merge(L(0, 0, z - .012, z), L(h - .005, 0, z - d + .012, z - .012), L(0, 0, z - d, z - d + .012)) if t[0] == 'W' else box(a[0], a[1], z - d, b[0], b[1], z)
    add('beam', 'Structural Framing', {'W': 'W Shapes', 'L': 'LVL', 'G': 'Glulam'}[t[0]], t, lv, g)
for lv in (0, 1):
    for y in (.6, 4.5):
        for a, b in zip((.3, 4.4, 8.8, 13, 17.2, 21.6), (4.4, 8.8, 13, 17.2, 21.6, 25.7)): beam(lv, (a, y), (b, y), 'W310x39')
    for x in (4.4, 8.8, 13, 17.2, 21.6): beam(lv, (x, .6), (x, 4.5), 'W250x33')
for lv in (1, 2, 3):
    for a in (5.2, 14.0): beam(lv, (a, 8.9), (a + 3.2, 8.9), 'LVL 3-45x302')
for a in (3.2, 8.2, 13.2, 18.2): beam(3, (a, 12.2), (a + 4.6, 12.2), 'Glulam 130x342')
def foot(t, x0, y0, x1, y1, th, mark, w):
    z = -3.125; L = max(x1 - x0, y1 - y0); add('footing', 'Structural Foundations', 'Wall Foundation' if t[:2] == 'F1' else 'Footing-Rectangular', t, 0, box(x0, y0, z - th, x1, y1, z), {'Length': f'{L * 1000:.0f}', 'Width': f'{w * 1000:.0f}', 'Foundation Thickness': f'{th * 1000:.0f}', 'Elevation at Bottom': f'{z - th:.3f}', 'Volume': f'{(x1 - x0) * (y1 - y0) * th:.2f}'})['mark'] = mark
F1 = 'F1 - Strip footing 600x250'
k = 1
for a, b in zip((0, 6.5, 13, 19.5), (6.5, 13, 19.5, 26)):
    for y in (.15, Y - .15): foot(F1, a, y - .3, b, y + .3, .25, f'F1-{k:02d}', .6); k += 1
for x in (.15, X - .15):
    for a, b in ((.45, 8), (8, Y - .45)): foot(F1, x - .3, a, x + .3, b, .25, f'F1-{k:02d}', .6); k += 1
for i, (x, y) in enumerate(ST): big = y > 1; s = .75 if big else .6; foot('F2 - Pad footing 1500x1500x400' if big else 'F3 - Pad footing 1200x1200x350', x - s, y - s, x + s, y + s, .4 if big else .35, f'F{2 if big else 3}-{i + 1:02d}', s * 2)

# exit stairs: two flights and a landing per storey
def stair(lv, x0, mark):
    z, H = LV[lv][1], LV[lv + 1][1] - LV[lv][1]; n = {3.0: 17, 3.6: 20}[round(H, 1)]; r = H / n; half = n // 2; parts = []; y0 = 10.4; run = .28
    for i in range(half - 1): parts.append(box(x0, y0 + i * run, z + (i + 1) * r - .06, x0 + 1.1, y0 + (i + 1) * run, z + (i + 1) * r))
    top = y0 + (half - 1) * run; parts.append(box(x0, top, z + half * r - .15, x0 + 2.4, top + 1.2, z + half * r))
    for i in range(n - half - 1): parts.append(box(x0 + 1.3, top - (i + 1) * run, z + (half + i + 1) * r - .06, x0 + 2.4, top - i * run, z + (half + i + 1) * r))
    parts.append(box(x0 + 1.3, top - (n - half - 1) * run - 1.0, z + H - .15, x0 + 2.4, top - (n - half - 1) * run, z + H))
    add('stair', 'Stairs', 'Assembled Stair', 'ST1 - Exit stair, wood stringers, 1100 wide', lv, merge(*parts), {'Actual Number of Risers': str(n), 'Actual Riser Height': f'{r * 1000:.0f}', 'Actual Tread Depth': '280'})['mark'] = f'{mark}-{["B", "1", "2"][lv]}'
    def rail(x, a, b, za, zb, t, hh):
        th = .04; v = [(x - th / 2, a, za), (x + th / 2, a, za), (x + th / 2, b, zb), (x - th / 2, b, zb)]; lo = hh - .06
        body = lambda o0, o1: ([(p[0], p[1], p[2] + o) for o in (o0, o1) for p in v], box(0, 0, 0, 1, 1, 1)[1])
        parts = [body(lo, hh)] + ([body(.1, .14)] if t[0] == 'G' else [])
        if t[0] == 'G':
            m = int(abs(b - a) / .3) or 1
            for i in range(m + 1): yy = a + (b - a) * i / m; zz = za + (zb - za) * i / m; parts.append(box(x - .01, yy - .01, zz, x + .01, yy + .01, zz + hh))
        add('railing', 'Railings', 'Railing', t, lv, merge(*parts), {'Railing Height': f'{hh * 1000:.0f}', 'Length': f'{math.hypot(b - a, zb - za):.2f}'})
    G1, H1 = 'G1 - Stair guard 1070 with handrail 915', 'H1 - Wall handrail 915'
    rail(x0 + 1.12, y0, top, z, z + half * r, G1, 1.07); rail(x0 + 1.28, top - (n - half - 1) * run, top, z + H, z + half * r, G1, 1.07); rail(x0 + .05, y0, top, z, z + half * r, H1, .915)
for lv in (0, 1, 2): stair(lv, .4, 'ST1'); stair(lv, X - 2.8, 'ST2')
# roof
A = X * Y; add('roof', 'Roofs', 'Basic Roof', 'R1 - Flat roof, 2-ply SBS on tapered insulation, wood I-joists', 4, box(0, 0, 9.25, X, Y, 9.7), {'Area': f'{A:.1f}'})
add('roof', 'Roofs', 'Basic Roof', 'R2 - Entrance canopy', 1, box(10.9, -1.4, 2.7, 15.1, 0, 2.85), {'Area': '5.9'})
for axis, c, a, b in (('x', .125, 0, 13), ('x', .125, 13, X), ('x', Y - .125, 0, 13), ('x', Y - .125, 13, X), ('y', .125, .25, Y - .25), ('y', X - .125, .25, Y - .25)): wall(4, axis, a, b, c, E3)
equip(4, 7.5, 5.0, 2.6, 1.6, 1.5, 'RTU-1 - Packaged rooftop unit, 10 ton, gas heat', 'Rooftop Unit', 'RTU-1', 9.9); equip(4, 18.0, 5.0, 2.2, 1.5, 1.3, 'RTU-2 - Packaged rooftop unit, 7.5 ton, corridor make-up air', 'Rooftop Unit', 'RTU-2', 9.9)
for i in range(5): equip(4, 6 + i * 3.2, 12.2, .8, .8, .8, 'CU - Condensing unit, 2 ton', 'Condensing Unit', f'CU-{i + 1}', 9.8)
for x, y0, y1 in ((7.5, 6.0, 8.0), (18.0, 6.0, 8.0)): duct(4, (x, y0, 10.2), (x, y1, 10.2), 'rect', .6, .4)
v = merge(*[box(a, 14.0, 9.7, a + .04, 14.04, 10.77) for a in (12.0, 12.6, 13.2, 13.8)], box(12.0, 14.0, 10.7, 13.84, 14.04, 10.77)); add('railing', 'Railings', 'Railing', 'G2 - Roof hatch guard 1070', 4, v, {'Railing Height': '1070', 'Length': '1.84'})

# ---------- values: finished types first, then the part-done ones from the bottom of the building up
ORDER = {'done': 0, 'partial': 1, 'empty': 2}
val_for = lambda f, t: None
def number_doors():
    seen = {}
    for e in els:
        if e['et'] == 'door': k = seen.get(e['lv'], 0) + 1; seen[e['lv']] = k; e['mark'] = f'{"B" if e["lv"] == 0 else e["lv"]}{k:02d}'
number_doors()
PAIR = lambda e, name, f, i: {
    'Mark': e.get('mark'), 'HS_Serves': None, 'System Name': e.get('sys'),
    'OB_Code_MajorOccupancy': e.get('occ'), 'OB_Room_Use': e.get('use'), 'OB_Room_Sleeping': None if 'sleep' not in e else 'Yes' if e['sleep'] else 'No', 'OB_Room_Suite': e.get('suite'),
    'Type Mark': e['type'].split(' - ')[0] if ' - ' in e['type'] else None,
    'OB_Door_FireExit': 'Yes' if e['type'] == D3 else 'No' if e['et'] == 'door' else None, 'OB_Door_BarrierFree': 'Yes' if e['type'] in (D1, D3, D4, D5) else 'No' if e['et'] == 'door' else None,
    'OB_Door_WidthClear': {D1: '850', D2: '760', D3: '850', D4: '850', D5: '865'}.get(e['type']),
    'Material / Structural Material / compound structure': None}.get(name) or f['values'][i % len(f['values'])]
for et, pr in prof.items():
    L = [e for e in els if e['et'] == et]
    if not L: print('NO ELEMENTS', et); continue
    states = {t['type']: (ORDER[t['state']], i) for i, t in enumerate(pr['types'])}
    miss = {e['type'] for e in L} - set(states); 
    if miss - {'Room'}: print('type not in profile', et, miss)
    L.sort(key=lambda e: (states.get(e['type'], (1, 0)), e['lv']))
    tix = {t: i for i, t in enumerate(dict.fromkeys(e['type'] for e in L))}
    for name, f in pr['fill'].items():
        if name in ('Type Name', 'Name', 'Number'): continue
        n = len(L); full = round(f['share'] * n); bad = round(f.get('wrong', 0) * n); typed = f.get('scope') == 'type'
        if typed and 0 < full < n:                          # whole types: take types while they fit best
            c = 0; done = set()
            for t in tix:
                m = sum(e['type'] == t for e in L)
                if c + m / 2 <= full: done.add(t); c += m
                else: break
        for i, e in enumerate(L):
            ok = (e['type'] in done if typed and 0 < full < n else i < full); wrong = not ok and (i >= n - bad)
            key = 'Structural Material' if name.startswith('Material /') else name
            if name in ('Insulation Type', 'Insulation Thickness') and ok and False: pass
            if key in e['p']: continue                       # measured from the geometry, always there
            e['p'][key] = PAIR(e, name, f, tix[e['type']] if typed else i) if ok else f.get('wrongValue', 'TBD') if wrong else ''
# two doors share one Mark: the plan has a rule for that
D = [e for e in els if e['et'] == 'door' and e['p'].get('Mark')]
if len(D) > 6: D[5]['p']['Mark'] = D[4]['p']['Mark']

NS = uuid.UUID('6a0b1f8e-4b5e-4c60-9d0e-0a2b7c0d1e2f'); gl = [str(uuid.uuid5(NS, l[0])) for l in LV]; out = []
els.sort(key=lambda e: e['et'] != 'space')
IN_ROOM = {'fire_alarm_device', 'light_fixture', 'air_terminal', 'plumbing_fixture', 'ahu', 'distribution_board', 'water_heater'}
def room_of(e):
    if e['et'] not in IN_ROOM: return None
    P = e['geo'][0]; x, y = (sum(f(p[i] for p in P) for f in (min, max)) / 2 for i in (0, 1))
    for i, r in enumerate(els):
        if r['et'] != 'space': return None
        a, b, c, d = r['box']
        if r['lv'] == e['lv'] and a <= x <= c and b <= y <= d: return str(uuid.uuid5(NS, f'{i}'))
for i, e in enumerate(els):
    v, f = e['geo']; c = e['cat']
    out.append({'guid': str(uuid.uuid5(NS, f'{i}')), 'ifc': 'IfcSpace' if c == 'Rooms' else c, 'name': e['num'] if c == 'Rooms' else e['type'], 'longName': e['name'] if c == 'Rooms' else '', 'predefined': '', 'type': e['type'], 'family': e['family'],
                'cat': [*CAT[c], c], 'storey': gl[e['lv']], 'space': room_of(e), 'color': COL.get(c, (.72, .74, .77, 0)), 'verts': [round(a, 4) for p in v for a in p], 'faces': [a for t in f for a in t], 'props': {'Data.' + k: x for k, x in e['p'].items()}})
json.dump({'project': 'Harbour Street Walk-up', 'info': {'OB_Code_MajorOccupancy': 'Group C', 'OB_Building_DwellingUnits': 10}, 'storeys': [{'guid': g, 'name': l[0], 'elevation': l[1]} for g, l in zip(gl, LV)], 'elements': out}, open(sys.argv[2], 'w'), separators=(',', ':'))
from collections import Counter
print(len(out), 'elements', sum(len(o['faces']) // 3 for o in out), 'triangles'); print(Counter(e['et'] for e in els))
