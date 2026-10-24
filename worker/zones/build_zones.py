#!/usr/bin/env python3
"""DinoTrak zones (DT-26/27): where rifts may open and which habitat (biome) they open in, from OpenStreetMap.

Input : GeoJSON sequence from `osmium export` of the Geofabrik Thailand + Laos extract, pre-filtered with
        `osmium tags-filter` (see .github/workflows/dino-zones.yml for the exact filter).
Output: zones.jsonl — one line per H3 resolution-6 cell that has something to say:
          {"r6": "<hex>", "b": "<49 chars: biome of each r8 child, in sorted hex order>", "x": ["<r10 hex>", ...]}
        b: "." general (town / unknown) · "w" waterside · "f" forest / park · "o" open (fields, grass) · "h" high (near a peak)
        x: resolution-10 cells where no rift may open (main roads, railways, schools, hospitals, cemeteries, military,
           prisons, airports, power plants, fuel stations, private areas, inside water)
        h: resolution-10 "hotspot" cells — malls, department stores, markets, shopping streets and the ring around
           them (Kelvin 24 ต.ค. Q10: เน้นเกิดในที่ชุมชน ห้าง ตลาด) — rifts open there more often, also at night
        report.json — counts.

    python3 build_zones.py data/zones.geojsonseq out/
"""
import json, math, sys, collections
from pathlib import Path
import h3

R10, R8, R6 = 10, 8, 6
STEP_M = 20  # line sampling step (r10 cells are ~130 m across)

ROADS = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link'}
RAILS = {'rail', 'light_rail', 'narrow_gauge'}
HOT = lambda p: p.get('shop') in ('mall', 'department_store') or p.get('amenity') in ('marketplace',) or p.get('landuse') == 'retail'
NO_AMENITY = {'school', 'kindergarten', 'hospital', 'grave_yard', 'prison', 'fuel'}
NO_LANDUSE = {'cemetery', 'military'}
WATER_AREA = lambda p: p.get('natural') == 'water' or p.get('waterway') == 'riverbank' or p.get('landuse') in ('reservoir', 'basin')
FOREST = lambda p: p.get('landuse') in ('forest', 'orchard') or p.get('natural') == 'wood' or p.get('leisure') == 'park'
OPEN = lambda p: (p.get('landuse') in ('farmland', 'meadow', 'grass') or p.get('natural') in ('grassland', 'scrub', 'heath')
                  or p.get('leisure') in ('pitch', 'golf_course', 'recreation_ground'))


def forbidden_area(p):
    return (p.get('amenity') in NO_AMENITY or p.get('landuse') in NO_LANDUSE or 'military' in p
            or p.get('aeroway') == 'aerodrome' or p.get('power') in ('plant', 'substation') or p.get('access') == 'private')


def metres(a, b):
    (lng1, lat1), (lng2, lat2) = a, b
    r = math.pi / 180
    h = math.sin((lat2 - lat1) * r / 2) ** 2 + math.cos(lat1 * r) * math.cos(lat2 * r) * math.sin((lng2 - lng1) * r / 2) ** 2
    return 2 * 6371008.8 * math.asin(min(1, math.sqrt(h)))


def line_cells(coords, res):
    out = set()
    for a, b in zip(coords, coords[1:]):
        n = max(1, math.ceil(metres(a, b) / STEP_M))
        for k in range(n + 1):
            t = k / n
            out.add(h3.latlng_to_cell(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, res))
    if len(coords) == 1:
        out.add(h3.latlng_to_cell(coords[0][1], coords[0][0], res))
    return out


def lines(g):
    t = g['type']
    if t == 'LineString': return [g['coordinates']]
    if t == 'MultiLineString': return g['coordinates']
    if t == 'Polygon': return g['coordinates']
    if t == 'MultiPolygon': return [ring for poly in g['coordinates'] for ring in poly]
    return []


ERRORS = collections.Counter()  # polygons H3 could not fill (reported in report.json → poly_errors)


def area_cells(g, res, edges=False):
    """cells whose centre is inside the polygon, plus (edges=True) every cell the outline passes through — small
    places (a school smaller than one cell) and conservative edges for places to keep rifts out of"""
    out = set()
    if g['type'] in ('Polygon', 'MultiPolygon'):
        try: out |= set(h3.geo_to_cells(g, res))
        except Exception as e: ERRORS[type(e).__name__] += 1
        rings = lines(g)
        if edges:
            for ring in rings: out |= line_cells(ring, res)
        elif not out and rings and rings[0]:  # tiny polygon: its middle
            xs, ys = zip(*rings[0])
            out.add(h3.latlng_to_cell(sum(ys) / len(ys), sum(xs) / len(xs), res))
    elif g['type'] == 'Point':
        out.add(h3.latlng_to_cell(g['coordinates'][1], g['coordinates'][0], res))
    return out


def ele(p):
    try: return float(str(p.get('ele', '0')).split()[0].replace(',', '.'))
    except ValueError: return 0.0


def build(src, out_dir):
    forb, hot = set(), set()
    bio = {k: set() for k in 'whfo'}
    n = collections.Counter()
    with open(src, encoding='utf-8') as f:
        for line in f:
            line = line.strip().lstrip('\x1e')
            if not line: continue
            feat = json.loads(line)
            g, p = feat.get('geometry') or {}, feat.get('properties') or {}
            t = g.get('type')
            if not t: continue
            is_area = t in ('Polygon', 'MultiPolygon')
            if t in ('LineString', 'MultiLineString'):
                if p.get('highway') in ROADS:
                    n['road'] += 1
                    for l in lines(g): forb |= line_cells(l, R10)
                elif p.get('railway') in RAILS and p.get('tunnel') != 'yes':
                    n['rail'] += 1
                    for l in lines(g): forb |= line_cells(l, R10)
                elif p.get('waterway') in ('river', 'canal'):
                    n['river'] += 1
                    for l in lines(g): bio['w'] |= line_cells(l, R8)
                continue
            if HOT(p) and t in ('Point', 'Polygon', 'MultiPolygon'):
                n['hot'] += 1
                cells = area_cells(g, R10, edges=True)
                if p.get('landuse') != 'retail':  # a mall / market: also the ring around it (people walk in from there)
                    cells = {d for c in cells for d in h3.grid_disk(c, 1)}
                hot |= cells
            if forbidden_area(p):
                n['place'] += 1
                forb |= area_cells(g, R10, edges=True)
            if is_area and WATER_AREA(p):
                n['water'] += 1
                forb |= area_cells(g, R10)
                bio['w'] |= {h3.cell_to_parent(c, R8) for c in area_cells(g, 9)}
            elif is_area and FOREST(p):
                n['forest'] += 1; bio['f'] |= area_cells(g, R8)
            elif is_area and OPEN(p):
                n['open'] += 1; bio['o'] |= area_cells(g, R8)
            elif t == 'Point' and p.get('natural') == 'peak' and ele(p) >= 400:
                n['peak'] += 1
                c = h3.latlng_to_cell(g['coordinates'][1], g['coordinates'][0], R8)
                bio['h'] |= set(h3.grid_disk(c, 1))

    def code(c8):
        for k in 'whfo':  # priority: water > high > forest > open > general
            if c8 in bio[k]: return k
        return '.'

    hot -= forb
    r6s = {h3.cell_to_parent(c, R6) for c in forb | hot} | {h3.cell_to_parent(c, R6) for s in bio.values() for c in s}
    by6, hot6 = collections.defaultdict(list), collections.defaultdict(list)
    for c in forb: by6[h3.cell_to_parent(c, R6)].append(c)
    for c in hot: hot6[h3.cell_to_parent(c, R6)].append(c)
    out_dir = Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True)
    rows = 0; biomes = collections.Counter()
    with open(out_dir / 'zones.jsonl', 'w', encoding='utf-8') as o:
        for r6 in sorted(r6s):
            b = ''.join(code(c) for c in sorted(h3.cell_to_children(r6, R8)))
            biomes.update(b)
            row = {'r6': r6}
            if b.strip('.'): row['b'] = b
            if by6[r6]: row['x'] = sorted(by6[r6])
            if hot6[r6]: row['h'] = sorted(hot6[r6])
            if len(row) > 1:
                o.write(json.dumps(row, separators=(',', ':')) + '\n'); rows += 1
    rep = {'features': dict(n), 'r6_rows': rows, 'forbidden_r10': len(forb), 'hot_r10': len(hot), 'r8_biomes': dict(biomes), 'poly_errors': dict(ERRORS)}
    (out_dir / 'report.json').write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep))
    return rep


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    build(sys.argv[1], sys.argv[2])
