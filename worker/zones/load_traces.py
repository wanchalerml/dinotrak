#!/usr/bin/env python3
"""Ancient traces (DT-30): the dig sites of DinoTrak = public places from the rrevx places database (Overture, D1
`rrevx-places`, loaded monthly by .github/workflows/places.yml) + the real fossil sites (zones/fossil_sites.json).

  export:  python3 zones/load_traces.py export out/traces.jsonl      # GitHub Actions only (CLOUDFLARE_API_TOKEN):
           reads the live load of rrevx-places through zones/places/wrangler.toml (id patched first)
  load:    python3 zones/load_traces.py load out/traces.jsonl --remote [--min-rows 20000]
           python3 zones/load_traces.py load test/traces.jsonl --local     # the Worker's local tests

Like load_d1.py: a new table trace_<UTC time> per load, rows in chunks, row count checked, config.traces_table switched
in one statement (the Worker picks it up within 10 minutes), older tables dropped (current + previous kept).
Which places become traces: landmark group (7) of the places build, categories in KIND below — every place of worship
(Kelvin 24 ต.ค. Q12: "ใส่ศาสนสถานอื่นได้"). Places inside closed cells are filtered by the Worker.
"""
import argparse, json, os, re, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from load_d1 import HERE, q, rows_of, wrangler  # noqa: E402

MAPS = os.path.join(HERE, 'zones', 'places')  # zones/places/wrangler.toml (read-only binding to rrevx-places)
KIND = {
    'buddhist_place_of_worship': 'temple', 'christian_place_of_worship': 'worship', 'muslim_place_of_worship': 'worship',
    'hindu_place_of_worship': 'worship', 'place_of_worship': 'worship', 'historic_site': 'historic', 'castle': 'historic', 'monument': 'monument',
    'museum': 'museum', 'art_gallery': 'museum', 'cultural_center': 'museum', 'park': 'nature', 'garden': 'nature',
    'national_park': 'nature', 'nature_reserve': 'nature', 'waterfall': 'nature', 'beach': 'nature', 'public_plaza': 'plaza',
    'zoo': 'fun', 'aquarium': 'fun', 'amusement_park': 'fun', 'animal_attraction': 'fun',
}
TABLE_RX = re.compile(r'^trace_\d{14}$')
PAGE = 20000


def places(sql):
    """One query on the live rrevx-places (remote, from zones/places/wrangler.toml)."""
    cmd = ['npx', 'wrangler', 'd1', 'execute', 'rrevx-places', '--remote', '--json', '-y', '--command', sql]
    for i in range(3):
        r = subprocess.run(cmd, cwd=MAPS, capture_output=True, text=True, env={**os.environ, 'CI': '1'})
        if r.returncode == 0:
            try: return rows_of(json.loads(r.stdout))
            except json.JSONDecodeError: return []
        print(r.stdout[-1500:], r.stderr[-1500:], file=sys.stderr); time.sleep(5 * (i + 1))
    sys.exit('rrevx-places query failed')


def export(out, sites_file):
    import h3  # only the export needs it (pip install h3); `load` runs in the Worker tests without it
    meta = {r['k']: r['v'] for r in places('select k, v from meta')}
    tag = meta.get('current') or ''
    if not re.match(r'^p\d{14}$', tag): sys.exit(f'rrevx-places has no live load (meta.current = {tag!r})')
    top = places(f'select max(rid) as m from poi_{tag}')[0]['m'] or 0
    cats = ', '.join(q(c) for c in KIND)
    n, kinds = 0, {}
    with open(out, 'w', encoding='utf-8') as o:
        for lo in range(0, int(top) + 1, PAGE):
            rows = places(f"select id, name, name_th, cat, lat, lng, star from poi_{tag} where grp = 7 and cat in ({cats}) and rid between {lo} and {lo + PAGE - 1}")
            for r in rows:
                kind = KIND.get(r['cat'])
                if not kind or r['lat'] is None: continue
                row = {'id': r['id'], 'name': (r.get('name_th') or r['name'] or '').strip()[:80], 'kind': kind, 'lat': round(float(r['lat']), 6), 'lng': round(float(r['lng']), 6),
                       'c9': h3.latlng_to_cell(float(r['lat']), float(r['lng']), 9), 'star': int(r.get('star') or 0)}
                o.write(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n'); n += 1; kinds[kind] = kinds.get(kind, 0) + 1
            print(f'rid {lo}…: {n} traces so far', flush=True)
        for s in json.load(open(sites_file, encoding='utf-8')):
            row = {'id': s['id'], 'name': s['name'], 'kind': 'fossil', 'lat': s['lat'], 'lng': s['lng'], 'c9': h3.latlng_to_cell(s['lat'], s['lng'], 9), 'star': 1, 'special': 1, 'formation': s['formation']}
            o.write(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n'); n += 1
    print(json.dumps({'release': meta.get('release'), 'tag': tag, 'traces': n, 'kinds': kinds}, ensure_ascii=False))


def load(src, mode, min_rows, table):
    lines = [json.loads(l) for l in open(src, encoding='utf-8') if l.strip()]
    if len(lines) < min_rows: sys.exit(f'only {len(lines)} rows (< {min_rows}): not loading')
    live = rows_of(wrangler(mode, "select value from config where key = 'traces_table'"))
    live = live[0]['value'] if live else None
    if live and TABLE_RX.match(live):
        n_live = rows_of(wrangler(mode, f'select count(*) as n from {live}'))[0]['n']
        if len(lines) < 0.8 * n_live: sys.exit(f'{len(lines)} rows is under 80 % of the live {live} ({n_live}): not switching')
    table = table or 'trace_' + time.strftime('%Y%m%d%H%M%S', time.gmtime())
    assert re.match(r'^trace_[a-z0-9_]+$', table)
    wrangler(mode, f"create table if not exists {table} (id text primary key, name text not null, kind text not null, lat real not null, lng real not null, "
                   f"c9 text not null, star integer not null default 0, special integer not null default 0, formation text); "
                   f"create index if not exists {table}_c9 on {table} (c9)")
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        buf, size, k = [], 0, 0
        def flush():
            nonlocal buf, size, k
            if not buf: return
            path = os.path.join(tmp, f'c{k}.sql'); k += 1
            open(path, 'w', encoding='utf-8').write('\n'.join(buf) + '\n')
            wrangler(mode, file=path); print(f'chunk {k}: {len(buf)} rows', flush=True)
            buf, size = [], 0
        for r in lines:
            s = (f"insert or replace into {table} (id, name, kind, lat, lng, c9, star, special, formation) values ({q(r['id'])}, {q(r['name'])}, {q(r['kind'])}, "
                 f"{float(r['lat'])!r}, {float(r['lng'])!r}, {q(r['c9'])}, {int(r.get('star') or 0)}, {int(r.get('special') or 0)}, {q(r['formation']) if r.get('formation') else 'null'});")
            if size + len(s) > 900_000: flush()
            buf.append(s); size += len(s)
        flush()
    n = rows_of(wrangler(mode, f'select count(*) as n from {table}'))[0]['n']
    if n != len(lines): sys.exit(f'{table} has {n} rows, file has {len(lines)}: not switching')
    wrangler(mode, f"insert or replace into config (key, value) values ('traces_table', {q(table)}), ('traces_previous', {q(live or '')}), "
                   f"('traces_loaded_at', {q(time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()))})")
    old = [r['name'] for r in rows_of(wrangler(mode, "select name from sqlite_master where type = 'table' and name like 'trace\\_%' escape '\\'"))]
    for t in old:
        if t not in {table, live} and TABLE_RX.match(t): wrangler(mode, f'drop table {t}'); print('dropped', t)
    print(json.dumps({'table': table, 'rows': n, 'previous': live}))


def main():
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('export'); e.add_argument('out'); e.add_argument('--sites', default=os.path.join(HERE, 'zones', 'fossil_sites.json'))
    l = sub.add_parser('load'); l.add_argument('src'); g = l.add_mutually_exclusive_group(required=True)
    g.add_argument('--remote', action='store_const', dest='mode', const='--remote'); g.add_argument('--local', action='store_const', dest='mode', const='--local')
    l.add_argument('--min-rows', type=int, default=1); l.add_argument('--table')
    a = ap.parse_args()
    if a.cmd == 'export': export(a.out, a.sites)
    else: load(a.src, a.mode, a.min_rows, a.table)


if __name__ == '__main__':
    main()
