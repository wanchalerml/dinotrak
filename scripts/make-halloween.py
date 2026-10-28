#!/usr/bin/env python3
"""Halloween theme (Kelvin 28 ต.ค. 2569 "ปรับธีมในเกมและหน้าแรกที่ยังไม่ได้ login เป็นธีม halloween").
Rewrites the colour part of web/halloween.css from dino.css + look.css: every declaration that uses a colour of the
neon theme is copied under `html.hw` with the Halloween colour, so nothing is copied by hand
(rerun after editing dino.css/look.css). The hand-written part (bats, webs, moon …) stays below the marker.
html.hw is set by the small script in index.html <head> (dates, ?theme=halloween|off)."""
import os, re, sys
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
OUT = os.path.join(WEB, 'halloween.css')
START, END = '/* @generated:start (scripts/make-halloween.py) */', '/* @generated:end */'

# neon cyber → pumpkin orange / witch purple / slime green on night purple-black · ambers and whites stay
HEX = {
    '35f2ff': 'ff9a1f', '6ff8ff': 'ffbe5c', '17a9d1': 'ee6a00', '04304a': '4a1d00', '7cf2ff': 'ffc27a', 'c9fbff': 'ffe3c2',
    '04203a': '3a1400', '2fb3a8': 'ee6a00',
    'ff4fb8': 'b05cff', 'ff8ad0': 'd49bff', 'ffd9f1': 'ecd9ff', '4a0b30': '2e0b4a', '3a1630': '2e1240',
    '8a6cff': '8dff4f', '7dffc4': 'a6ff6b',
    '0b1026': '130a14', '070a1f': '0a0508', '10163a': '1a0c16', '0b0820': '0e0610', '070b1f': '0a0508',
    '1b2350': '2a1530', '1c2456': '2a1432', '2b3576': '43204f', '16204e': '25102a', '1a1f3f': '221326', '222b62': '33183a',
    '3a4590': '5c2d6b', '4a5bd6': '8a3fae', '6f7cff': 'b06ad6', '3a4270': '4f2c55', '1b2a66': '3b1442',
    'eef1ff': 'fff1e6', 'aab4ea': 'd8b9c9', '8d96c4': 'b996a8', '9fb0e8': 'd1a9bd', 'cfd8ff': 'f2d6e0',
}
RGB = {(53, 242, 255): (255, 154, 31), (47, 179, 168): (238, 106, 0), (255, 79, 184): (176, 92, 255),
       (11, 16, 38): (19, 10, 20), (27, 35, 80): (42, 21, 48), (16, 22, 58): (26, 12, 22), (20, 26, 61): (32, 14, 34), (138, 108, 255): (141, 255, 79)}

import colorsys
def shift(r, g, b):
    """colours not in the tables: neon cyan/teal → pumpkin orange · navy/blue panels → night purple · pink → witch purple
    · greys, whites, ambers, reds, greens stay"""
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); h *= 360
    if s < .12: return r, g, b
    if 165 <= h < 205 and l >= .42: h = 28
    elif 160 <= h <= 262: h = 292 if l < .5 else 330
    elif 295 <= h <= 345: h = 275
    else: return r, g, b
    return tuple(round(x * 255) for x in colorsys.hls_to_rgb(h / 360, l, s))

def recolor(v):
    def hx(m):
        k = m.group(1).lower()
        if len(k) == 3: k = ''.join(c * 2 for c in k)
        if k in HEX: return '#' + HEX[k]
        r, g, b = (int(k[i:i + 2], 16) for i in (0, 2, 4))
        n = shift(r, g, b)
        return m.group(0) if n == (r, g, b) else '#%02x%02x%02x' % n
    v2 = re.sub(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b', hx, v)
    def rgb(m):
        parts = m.group(2).split(',')
        try: k = tuple(int(float(x)) for x in parts[:3])
        except ValueError: return m.group(0)
        n = RGB.get(k) or shift(*k)
        if n == k: return m.group(0)
        return m.group(1) + '(' + ','.join([str(x) for x in n] + parts[3:]) + ')'
    return re.sub(r'(rgba?)\(([\d\s.,]+)\)', rgb, v2)

def strip_comments(s): return re.sub(r'/\*.*?\*/', '', s, flags=re.S)

def blocks(s):
    """yield (prelude, body) for the top level; nested @media bodies are returned whole"""
    i, n = 0, len(s)
    while i < n:
        j = s.find('{', i)
        if j < 0: return
        pre = s[i:j].strip(); d, k = 1, j + 1
        while k < n and d:
            d += {'{': 1, '}': -1}.get(s[k], 0); k += 1
        yield pre, s[j + 1:k - 1]; i = k

# every colour-ish declaration of every rule is copied in the original order and with the original specificity
# (html.hw inside :where) → the winner of each property stays the same rule as without the theme, only recoloured
PROP = re.compile(r'^(--[\w-]+|color|background[\w-]*|border(-[\w-]+)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|filter|caret-color|accent-color|text-decoration(-color)?|-webkit-text-stroke(-color)?|column-rule[\w-]*)$')

def scope(sel):
    out = []
    for x in sel.split(','):
        x = x.strip()
        m = re.match(r'(html|:root)([^\s>+~]*)(.*)$', x, re.S)
        out.append(m.group(1) + m.group(2) + ':where(.hw)' + m.group(3) if m else ':where(html.hw) ' + x)
    return ', '.join(out)

def rules(css):
    o = []
    for pre, body in blocks(css):
        if pre.startswith('@keyframes') or pre.startswith('@font-face'): continue
        if pre.startswith('@media') or pre.startswith('@supports'):
            inner = rules(body)
            if inner: o.append(pre + ' {\n' + '\n'.join('  ' + r for r in inner) + '\n}')
            continue
        decls = [d.strip() for d in re.split(r';(?![^(]*\))', body) if d.strip() and ':' in d]
        keep = [d for d in decls if PROP.match(d.split(':', 1)[0].strip().lower())]
        if keep: o.append(scope(pre) + ' { ' + '; '.join(recolor(d) for d in keep) + '; }')
    return o

gen = []
for f in ('dino.css', 'look.css'):
    gen.append('/* from ' + f + ' */')
    gen += rules(strip_comments(open(os.path.join(WEB, f), encoding='utf-8').read()))
cur = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else START + '\n' + END + '\n'
a, b = cur.index(START), cur.index(END)
new = cur[:a] + START + '\n' + '\n'.join(gen) + '\n' + cur[b:]
if '--check' in sys.argv:  # the test: halloween.css must match dino.css/look.css as they are now
    if new != cur: print('web/halloween.css is out of date'); sys.exit(1)
    sys.exit(0)
if new != cur: open(OUT, 'w', encoding='utf-8').write(new)
print(f'make-halloween: {sum(1 for g in gen if not g.startswith("/*"))} rule(s) copied')
