// DinoTrak logo + app icons (logo แบบ ค, Kelvin 24 ต.ค. 2569): shapes in tools/logo.mjs, PNGs rendered by Chromium.
//   cd workers/dino-api && node tools/make-icons.mjs
//   → web/favicon.svg, web/icons/{mark.svg, icon-{192,512}.png, icon-maskable-{192,512}.png, apple-touch-icon.png}
//   → docs/brand/ (lockups SVG + PNG, one-colour versions for print and the trademark filing)
// Re-run after changing logo.mjs; never edit the outputs by hand.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mark, svg, lockup } from './logo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const icons = join(root, 'web', 'icons');
const brand = join(root, 'docs', 'dino', 'brand');
mkdirSync(brand, { recursive: true });

const write = (path, text) => { writeFileSync(path, text); console.log('wrote', path.slice(root.length + 1)); };
write(join(root, 'web', 'favicon.svg'), svg(mark({ level: 'simple' })));
write(join(icons, 'mark.svg'), svg(mark()));
const lockups = {
  'dinotrak-logo.svg': lockup({ layout: 'row', theme: 'light' }),
  'dinotrak-logo-dark.svg': lockup({ layout: 'row', theme: 'dark' }),
  'dinotrak-logo-stack.svg': lockup({ layout: 'stack', theme: 'light' }),
  'dinotrak-logo-mono.svg': lockup({ layout: 'row', theme: 'mono' }),
  'dinotrak-mark-mono.svg': svg(mark({ level: 'mono', tile: 'none' })),
};
for (const [name, text] of Object.entries(lockups)) write(join(brand, name), text);

// [file, svg, width, height, background]: background null = transparent
const pngs = [
  [join(icons, 'icon-192.png'), svg(mark()), 192, 192, null],
  [join(icons, 'icon-512.png'), svg(mark()), 512, 512, null],
  [join(icons, 'icon-maskable-192.png'), svg(mark({ tile: 'bleed' })), 192, 192, null],
  [join(icons, 'icon-maskable-512.png'), svg(mark({ tile: 'bleed' })), 512, 512, null],
  [join(icons, 'apple-touch-icon.png'), svg(mark({ tile: 'apple' })), 180, 180, null],
  [join(brand, 'dinotrak-logo.png'), lockups['dinotrak-logo.svg'], 0, 240, null],
  [join(brand, 'dinotrak-logo-dark.png'), lockups['dinotrak-logo-dark.svg'], 0, 240, '#14211e'],
  [join(brand, 'dinotrak-mark-mono-1000.png'), lockups['dinotrak-mark-mono.svg'], 1000, 1000, '#ffffff'],
  // social profile picture (YouTube / TikTok / Facebook crop it to a circle): full-bleed tile, art inside the centre circle
  [join(brand, 'dinotrak-profile-1080.png'), svg(mark({ tile: 'bleed' })), 1080, 1080, '#1f3a34'],
];
const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const pg = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
for (const [file, text, w0, h, bg] of pngs) {
  const [, , vw, vh] = text.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const w = w0 || Math.round(h * vw / vh);
  // the one-colour mark gets a margin so it can be printed or attached as is
  const pad = bg === '#ffffff' ? Math.round(w * 0.08) : 0;
  await pg.setContent(`<html><body style="margin:0"><div id="i" style="display:inline-block;padding:${pad}px;background:${bg || 'transparent'}">`
    + text.replace('<svg ', `<svg width="${w - 2 * pad}" height="${h - 2 * pad}" style="display:block" `) + '</div></body></html>');
  await pg.locator('#i').screenshot({ path: file, omitBackground: !bg });
  console.log('wrote', file.slice(root.length + 1), `${w}×${h}`);
}
await browser.close();
