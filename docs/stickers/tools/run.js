const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
// สร้างสติกเกอร์ LINE ใหม่: cd workers/dino-api && npm ci (มี three r149) แล้ว node ../../docs/dino/stickers/tools/run.js <ชุด 01|02…> [โฟลเดอร์ปลายทาง]
// ท่า ข้อความ ของประกอบ ของแต่ละชุด = specs-<ชุด>.js (สติกเกอร์ + ภาพหลัก/แท็บ)
const D = __dirname, R = path.resolve(D, '../../../..'), SET = process.argv[2] || '01', OUT = process.argv[3] || path.resolve(D, '../line-set-' + SET);
const files = { '/three.min.js': path.join(R, 'workers/dino-api/node_modules/three/build/three.min.js'), '/refstyle3d.js': path.join(R, 'docs/dino/preview/refstyle3d.js'), '/': path.join(D, 'sticker.html'), '/mitr-thai-600-normal.woff2': path.join(D, 'fonts/mitr-thai-600-normal.woff2'), '/mitr-latin-600-normal.woff2': path.join(D, 'fonts/mitr-latin-600-normal.woff2') };
const ct = f => f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.woff2') ? 'font/woff2' : 'application/javascript';
const srv = http.createServer((q, s) => { const f = files[q.url]; if (!f) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': ct(f) }); s.end(fs.readFileSync(f)); }).listen(8770);
(async () => {
  // ห้ามรันพร้อมกันหลายตัว (พอร์ต 8770)
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8770/'); await p.waitForFunction('window.ready', null, { timeout: 20000 });
  const { stickers: specs, extra } = require('./specs-' + SET + '.js');
  fs.mkdirSync(OUT, { recursive: true });
  const n = await p.evaluate(([s, e]) => { window.__L = eval(s).map(o => Object.assign({ W: 370, H: 320 }, o)).concat(eval(e)); return window.__L.length; }, [specs, extra]);
  for (let i = 0; i < n; i++) { const r = await p.evaluate(i => ({ f: __L[i].file, u: make(__L[i]) }), i); fs.writeFileSync(path.join(OUT, r.f), Buffer.from(r.u.split(',')[1], 'base64')); console.log('ok', r.f); }
  await b.close(); srv.close();
})();
