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

# neon cyber → candy pumpkin orange / lavender / mint on soft plum (Kelvin: "แบบ halloween น่ารักๆ") · ambers and whites stay
HEX = {
    '35f2ff': 'ffa04a', '6ff8ff': 'ffc47a', '17a9d1': 'ff8a2a', '04304a': '6b2d0a', '7cf2ff': 'ffc27a', 'c9fbff': 'ffe3c2',
    '04203a': '3a1400', '2fb3a8': 'ee6a00',
    'ff4fb8': 'c48cff', 'ff8ad0': 'ddb8ff', 'ffd9f1': 'f1e4ff', '4a0b30': '3e1f66', '3a1630': '3a2060',
    '8a6cff': '7ee8c0', '7dffc4': '9ff0cf',
    '0b1026': '1e1230', '070a1f': '1a0d24', '10163a': '24143a', '0b0820': '1c1030', '070b1f': '1a0d24',
    '1b2350': '35204d', '1c2456': '35204d', '2b3576': '533276', '16204e': '2c1a42', '1a1f3f': '2a1a3c', '222b62': '3d2558',
    '3a4590': '6a4296', '4a5bd6': '9a6cc8', '6f7cff': 'b994e6', '3a4270': '5a3d78', '1b2a66': '4a2a6e', '1d2658': '3a2354', '161d47': '2d1a44', '4554c9': '9a6cc8',
    'eef1ff': 'fff4ea', 'aab4ea': 'dcc6e6', '8d96c4': 'bba6cc', '9fb0e8': 'd2bde6', 'cfd8ff': 'efe2fa',
}
RGB = {(53, 242, 255): (255, 160, 74), (47, 179, 168): (255, 138, 42), (255, 79, 184): (196, 140, 255),
       (11, 16, 38): (30, 18, 48), (27, 35, 80): (53, 32, 77), (16, 22, 58): (36, 20, 58), (20, 26, 61): (44, 26, 66), (138, 108, 255): (126, 232, 192)}

import colorsys
def shift(r, g, b):
    """colours not in the tables: neon cyan/teal → pumpkin orange · navy/blue panels → night purple · pink → witch purple
    · greys, whites, ambers, reds, greens stay"""
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); h *= 360
    if s < .12: return r, g, b
    if 165 <= h < 205 and l >= .42: h = 28
    elif 160 <= h <= 262: h = 278 if l < .5 else 300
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
