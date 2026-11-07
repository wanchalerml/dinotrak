// DinoTrak English (open beta in Asia — Kelvin 24 ต.ค. 2569 "open beta เปิดทั่ว asia"). Spec: docs/SPEC.md DT-100.
// The page keeps its Thai text; in English mode web/i18n.js swaps every Thai text it shows using web/lang-en.js.
// This script lists every Thai text the page can show — index.html, the page scripts (whole strings and "a" + x + "b"
// joins as templates with {0}…), and the Thai names/notes the server sends (migrations, src) — and checks lang-en.js has them.
//   node scripts/i18n.mjs keys            → JSON of every key (for translating)
//   node scripts/i18n.mjs missing         → JSON of keys lang-en.js / lang-lo.js do not have yet (exit 1 if any)
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), site = join(root, '..', 'web');
const TH = /[\u0e01-\u0e3a\u0e40-\u0e5b]/, norm = (s) => s.replace(/\s+/g, ' ').trim();
const keys = new Map(); // key → where
const add = (k, where) => { k = norm(k); if (k && TH.test(k) && !keys.has(k)) keys.set(k, where); };

// 1) index.html (and privacy.html is a separate page with its own English version later): text nodes + a few attributes
function html(file) {
  const s = readFileSync(join(site, file), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<select[^>]*data-noi18n[\s\S]*?<\/select>/g, ''); // the language picker is never translated
  for (const m of s.matchAll(/>([^<]+)</g)) add(m[1].replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'), file);
  for (const m of s.matchAll(/\s(?:title|aria-label|placeholder|alt|data-tip)="([^"]*)"/g)) add(m[1], file);
}
html('index.html');
html('privacy.html'); html('terms.html'); html('partner.html'); // + the partner back office (#dino-partner-portal) // the privacy notice and the terms too (English / Lao for convenience — the Thai text prevails)

// 2) page scripts: whole literals, and joins of literals with expressions as templates ("{0} ม.")
function script(file, text, kind = ts.ScriptKind.JS) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const isStr = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  const isPlus = (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken;
  const strip = (n) => { while (ts.isParenthesizedExpression(n)) n = n.expression; return n; };
  const flat = (n, out) => { n = strip(n); if (isPlus(n)) { flat(n.left, out); flat(n.right, out); } else out.push(n); return out; };
  const seen = new Set();
  const visit = (n) => {
    if (isPlus(n) && !(n.parent && isPlus(strip(n.parent)) ) && !(ts.isParenthesizedExpression(n.parent) && isPlus(n.parent.parent))) {
      const parts = flat(n, []);
      if (parts.some(isStr) && parts.some((p) => isStr(p) && TH.test(p.text))) {
        let tpl = '', i = 0, lastPh = false;
        for (const p of parts) { if (isStr(p)) { tpl += p.text; lastPh = false; seen.add(p); } else if (!lastPh) { tpl += `{${i++}}`; lastPh = true; } }
        if (i) { add(tpl, file + ' template'); for (const p of parts) if (isStr(p)) add(p.text, file + ' piece'); }
        else add(tpl, file);
      }
    }
    if (ts.isTemplateExpression(n)) {
      let tpl = n.head.text; n.templateSpans.forEach((sp, i) => { tpl += `{${i}}` + sp.literal.text; }); add(tpl, file + ' template');
    }
    if (isStr(n) && !seen.has(n) && TH.test(n.text)) add(n.text, file);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
for (const f of ['dino.js', 'avatar.js', 'dino3d.js', 'art.js', 'fx.js', 'games.js', 'ar.js', 'music.js', 'props3d.js', 'world3d.js', 'gauth.js', 'partner.js', 'arena.js', 'sky.js', 'aaiixz.js']) script(f, readFileSync(join(site, f), 'utf8'));

// 3) what the server sends: Thai strings in its code (not comments) and in the migrations' data
for (const f of readdirSync(join(root, 'src'))) script('src/' + f, readFileSync(join(root, 'src', f), 'utf8'), ts.ScriptKind.TS);
for (const f of readdirSync(join(root, 'migrations')).sort()) {
  const s = readFileSync(join(root, 'migrations', f), 'utf8').replace(/--[^\n]*/g, '');
  for (const m of s.matchAll(/'((?:[^']|'')*)'/g)) { const v = m[1].replace(/''/g, "'"); if (v.trim().startsWith('{') || v.trim().startsWith('[')) { try { JSON.stringify(JSON.parse(v), (k, x) => { if (typeof x === 'string') add(x, 'migrations/' + f); return x; }); } catch { add(v, 'migrations/' + f); } } else add(v, 'migrations/' + f); }
}

const cmd = process.argv[2] || 'keys';
const all = [...keys.keys()];
if (cmd === 'keys') { console.log(JSON.stringify(Object.fromEntries([...keys]), null, 1)); }
else if (cmd === 'missing') {
  // every language file must have every key (lang-en.js, lang-lo.js …)
  let bad = 0; const out = {};
  for (const lg of ['en', 'lo']) {
    const g = {}; new Function('window', readFileSync(join(site, `lang-${lg}.js`), 'utf8'))(g);
    const have = (g.DT_LANG && g.DT_LANG[lg]) || {};
    const miss = all.filter((k) => !(k in have));
    out[lg] = Object.fromEntries(miss.map((k) => [k, keys.get(k)])); bad += miss.length;
    console.error(`${lg}: ${all.length} keys · ${miss.length} missing`);
  }
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad ? 1 : 0);
}
