#!/usr/bin/env python3
"""Load zones.jsonl (build_zones.py) into D1 `rrevx-dino` for the dino-api Worker (DT-26/27).

  python3 zones/load_d1.py out/zones.jsonl --remote     # GitHub Actions, run from workers/dino-api (needs CLOUDFLARE_API_TOKEN)
  python3 zones/load_d1.py test/zones.jsonl --local     # the Worker's local tests

No moment without zones: a new table zone_<UTC YYYYMMDDHHMMSS> per load → rows in chunks → row count checked →
config.zones_table switched in one statement (the Worker picks it up within 10 minutes) → older tables dropped
(current + previous kept). Fewer than --min-rows rows, or under 80 % of the live table = nothing is switched.
"""
import argparse, json, os, re, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # workers/dino-api
CHUNK_BYTES = 900_000                                                 # one `wrangler d1 execute --file` each
TABLE_RX = re.compile(r'^zone_\d{14}$')


def q(s): return "'" + s.replace("'", "''") + "'"


def wrangler(mode, sql=None, file=None, retries=3):
    cmd = ['npx', 'wrangler', 'd1', 'execute', 'rrevx-dino', mode, '--json', '-y']
    cmd += ['--file', file] if file else ['--command', sql]
    for i in range(retries):
        r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True, env={**os.environ, 'CI': '1'})
        if r.returncode == 0:
            try: return json.loads(r.stdout)
            except json.JSONDecodeError: return []
        print((sql or open(file).read()[:300]), r.stdout[-2000:], r.stderr[-2000:], file=sys.stderr)
        time.sleep(5 * (i + 1))
    sys.exit(f'wrangler failed: {" ".join(cmd[:8])}')


def rows_of(res):
    return [row for part in (res or []) for row in part.get('results', [])]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--remote', action='store_const', dest='mode', const='--remote')
    g.add_argument('--local', action='store_const', dest='mode', const='--local')
    ap.add_argument('--min-rows', type=int, default=1)
    ap.add_argument('--table', help='table name (tests); default zone_<UTC time>')
    a = ap.parse_args()

    lines = [json.loads(l) for l in open(a.src, encoding='utf-8') if l.strip()]
    if len(lines) < a.min_rows: sys.exit(f'only {len(lines)} rows (< {a.min_rows}): not loading')
    live = rows_of(wrangler(a.mode, "select value from config where key = 'zones_table'"))
    live = live[0]['value'] if live else None
    if live and TABLE_RX.match(live):
        n_live = rows_of(wrangler(a.mode, f'select count(*) as n from {live}'))[0]['n']
        if len(lines) < 0.8 * n_live: sys.exit(f'{len(lines)} rows is under 80 % of the live {live} ({n_live}): not switching')
    table = a.table or 'zone_' + time.strftime('%Y%m%d%H%M%S', time.gmtime())
    assert re.match(r'^zone_[a-z0-9_]+$', table)
    wrangler(a.mode, f"create table if not exists {table} (r6 text primary key, b text not null, x text not null, h text not null default '')")

    with tempfile.TemporaryDirectory() as tmp:
        buf, size, k = [], 0, 0
        def flush():
            nonlocal buf, size, k
            if not buf: return
            path = os.path.join(tmp, f'c{k}.sql'); k += 1
            open(path, 'w', encoding='utf-8').write('\n'.join(buf) + '\n')
            wrangler(a.mode, file=path); print(f'chunk {k}: {len(buf)} rows', flush=True)
            buf, size = [], 0
        for r in lines:
            s = f"insert or replace into {table} (r6, b, x, h) values ({q(r['r6'])}, {q(r.get('b', ''))}, {q(','.join(r.get('x', [])))}, {q(','.join(r.get('h', [])))});"
            if size + len(s) > CHUNK_BYTES: flush()
            buf.append(s); size += len(s)
        flush()

    n = rows_of(wrangler(a.mode, f'select count(*) as n from {table}'))[0]['n']
    if n != len(lines): sys.exit(f'{table} has {n} rows, file has {len(lines)}: not switching')
    wrangler(a.mode, f"insert or replace into config (key, value) values ('zones_table', {q(table)}), "
                     f"('zones_previous', {q(live or '')}), ('zones_loaded_at', {q(time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()))})")
    keep = {table, live}
    old = [r['name'] for r in rows_of(wrangler(a.mode, "select name from sqlite_master where type = 'table' and name like 'zone\\_%' escape '\\'"))]
    for t in old:
        if t not in keep and TABLE_RX.match(t): wrangler(a.mode, f'drop table {t}'); print('dropped', t)
    print(json.dumps({'table': table, 'rows': n, 'previous': live}))


if __name__ == '__main__':
    main()
