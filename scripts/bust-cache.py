#!/usr/bin/env python3
"""Before every commit: put ?v=<hash of the file> on every /file.js and /file.css the pages load (web/*.html),
so phones get the new file right after a deploy and the service worker can keep old ones forever."""
import hashlib, os, re
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
def h(rel):
    p = os.path.join(WEB, rel.lstrip('/'))
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:8] if os.path.isfile(p) else None
n = 0
for f in sorted(os.listdir(WEB)):
    if not f.endswith('.html'): continue
    p = os.path.join(WEB, f); s = open(p, encoding='utf-8').read()
    def fix(m):
        v = h(m.group(2)); return m.group(1) + m.group(2) + ('?v=' + v if v else m.group(3) or '') + m.group(4)
    t = re.sub(r'((?:src|href)=")(/[\w./-]+\.(?:js|css))(\?v=[0-9a-f]+)?(")', fix, s)
    if t != s: open(p, 'w', encoding='utf-8').write(t); n += 1
print(f'bust-cache: {n} page(s) updated')
