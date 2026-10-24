#!/usr/bin/env python3
"""DinoTrak P5 (DT-53): the game's own Cloudflare usage per UTC day → D1 rrevx-dino usage_daily (the numbers page reads it).

  GitHub Actions only (.github/workflows/dino-metrics.yml, needs CLOUDFLARE_API_TOKEN with Account Analytics: Read):
  node scripts/set-d1-ids.mjs && python3 tools/usage.py --days 3

Each dataset is asked on its own, so one the token cannot read leaves a note instead of stopping the rest:
  Worker rrevx-dino-api requests · its Durable Objects requests + duration (GB-s) · D1 rrevx-dino rows read/written.
Rows are upserted per day; a day already written is refreshed (Cloudflare's numbers settle within a day or two).
"""
import argparse, datetime as dt, json, os, re, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GQL = 'https://api.cloudflare.com/client/v4/graphql'
API = 'https://api.cloudflare.com/client/v4'
SCRIPT = 'rrevx-dino-api'
DO_MEMORY_GB = 0.128  # Durable Objects are billed at 128 MB while active


def toml(key):
    m = re.search(rf'^{key} = "([^"]+)"', open(os.path.join(HERE, 'wrangler.toml'), encoding='utf-8').read(), re.M)
    return m.group(1) if m else None


def call(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None, method='POST' if body else 'GET',
                                 headers={'Authorization': 'Bearer ' + os.environ['CLOUDFLARE_API_TOKEN'], 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def gql(query, variables):
    j = call(GQL, {'query': query, 'variables': variables})
    if j.get('errors'):
        raise RuntimeError('; '.join(e.get('message', '?') for e in j['errors'])[:200])
    return j['data']['viewer']['accounts'][0]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--days', type=int, default=3); ap.add_argument('--dry', action='store_true'); a = ap.parse_args()
    acc, db = toml('account_id'), toml('database_id')
    end = dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)
    start = end - dt.timedelta(days=a.days - 1)
    v = {'acc': acc, 'start': str(start), 'end': str(end)}
    rows = {str(start + dt.timedelta(days=i)): {'note': []} for i in range(a.days)}
    put = lambda day, k, x: rows.setdefault(day, {'note': []}).__setitem__(k, (rows[day].get(k) or 0) + (x or 0))
    notes = []

    try:
        d = gql('''query($acc: string!, $start: Date!, $end: Date!, $s: string!) { viewer { accounts(filter: {accountTag: $acc}) {
          workersInvocationsAdaptive(limit: 1000, filter: {scriptName: $s, date_geq: $start, date_leq: $end}) { sum { requests } dimensions { date } } } } }''', {**v, 's': SCRIPT})
        for r in d['workersInvocationsAdaptive']: put(r['dimensions']['date'], 'worker_req', r['sum']['requests'])
    except Exception as e: notes.append(f'worker: {e}')

    try:
        ns = [n['id'] for n in call(f'{API}/accounts/{acc}/workers/durable_objects/namespaces?per_page=100').get('result', []) if n.get('script') == SCRIPT]
        if not ns: raise RuntimeError('no Durable Object namespaces for ' + SCRIPT)
        d = gql('''query($acc: string!, $start: Date!, $end: Date!, $ns: [string!]) { viewer { accounts(filter: {accountTag: $acc}) {
          durableObjectsInvocationsAdaptiveGroups(limit: 1000, filter: {namespaceId_in: $ns, date_geq: $start, date_leq: $end}) { sum { requests } dimensions { date } }
          durableObjectsPeriodicGroups(limit: 1000, filter: {namespaceId_in: $ns, date_geq: $start, date_leq: $end}) { sum { activeTime } dimensions { date } } } } }''', {**v, 'ns': ns})
        for r in d['durableObjectsInvocationsAdaptiveGroups']: put(r['dimensions']['date'], 'do_req', r['sum']['requests'])
        # activeTime is in microseconds → GB-s at 128 MB
        for r in d['durableObjectsPeriodicGroups']: put(r['dimensions']['date'], 'do_gbs', (r['sum']['activeTime'] or 0) / 1e6 * DO_MEMORY_GB)
    except Exception as e: notes.append(f'durable objects: {e}')

    try:
        d = gql('''query($acc: string!, $start: Date!, $end: Date!, $db: string!) { viewer { accounts(filter: {accountTag: $acc}) {
          d1AnalyticsAdaptiveGroups(limit: 1000, filter: {databaseId: $db, date_geq: $start, date_leq: $end}) { sum { rowsRead rowsWritten } dimensions { date } } } } }''', {**v, 'db': db})
        for r in d['d1AnalyticsAdaptiveGroups']:
            put(r['dimensions']['date'], 'd1_read', r['sum']['rowsRead']); put(r['dimensions']['date'], 'd1_write', r['sum']['rowsWritten'])
    except Exception as e: notes.append(f'd1: {e}')

    now = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    q = lambda x: 'null' if x is None else (repr(round(x, 3)) if isinstance(x, float) else str(int(x)))
    note = ' · '.join(notes)[:300]
    sql = []
    for day, r in sorted(rows.items()):
        sql.append(f"insert into usage_daily (day, worker_req, do_req, do_gbs, d1_read, d1_write, at, note) values ('{day}', {q(r.get('worker_req'))}, {q(r.get('do_req'))}, "
                   f"{q(r.get('do_gbs'))}, {q(r.get('d1_read'))}, {q(r.get('d1_write'))}, '{now}', {('null' if not note else "'" + note.replace("'", "''") + "'")}) "
                   "on conflict (day) do update set worker_req = excluded.worker_req, do_req = excluded.do_req, do_gbs = excluded.do_gbs, "
                   "d1_read = excluded.d1_read, d1_write = excluded.d1_write, at = excluded.at, note = excluded.note;")
    print(json.dumps({'from': str(start), 'to': str(end), 'rows': {k: {x: y for x, y in r.items() if x != 'note'} for k, r in rows.items()}, 'notes': notes}, indent=1))
    if a.dry: print('\n'.join(sql)); return
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'rrevx-dino', '--remote', '-y', '--command', '\n'.join(sql)], cwd=HERE, capture_output=True, text=True, env={**os.environ, 'CI': '1'})
    if r.returncode: print(r.stdout[-1500:], r.stderr[-1500:], file=sys.stderr); sys.exit('writing usage_daily failed')
    print('usage_daily: wrote', len(sql), 'days')
    if len(notes) == 3: sys.exit('no dataset could be read: ' + note)


if __name__ == '__main__':
    main()
