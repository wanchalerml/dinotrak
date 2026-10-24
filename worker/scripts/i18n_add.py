"""Add translations to web/lang-<lg>.js: python3 scripts/i18n_add.py new.json
new.json = {"<Thai key>": {"en": "...", "lo": "..."}, ...} — existing keys are replaced. Then run: node scripts/i18n.mjs missing"""
import json, os, re, sys
site = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web')
new = json.load(open(sys.argv[1]))
for lg in ('en', 'lo'):
    p = os.path.join(site, f'lang-{lg}.js'); s = open(p).read()
    head = f'window.DT_LANG.{lg} = {{\n'
    i = s.index(head) + len(head)
    lines = s[i:].split('\n')
    keep = [l for l in lines if not any(l.startswith(' ' + json.dumps(k, ensure_ascii=False) + ':') for k in new)]
    add = [' ' + json.dumps(k, ensure_ascii=False) + ': ' + json.dumps(v[lg], ensure_ascii=False) + ',' for k, v in new.items()]
    open(p, 'w').write(s[:i] + '\n'.join(add + keep))
    print(lg, len(add))
