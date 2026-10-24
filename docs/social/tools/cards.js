const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
// ภาพโพสต์ DinoTrak (1080×1350) — ตัวละครวาดจาก docs/dino/preview/refstyle3d.js ผ่านเครื่องมือสติกเกอร์ (หน้า ref-02 ตามกติกา #dino-art)
// รัน: cd workers/dino-api && npm ci แล้ว node ../../docs/dino/social/tools/cards.js → docs/dino/social/img/*.jpg
// ข้อความ/ตัวเลขทุกใบมาจาก docs/dino/SPECIES-SOURCES.md (ตรวจ 24 ต.ค. 2569) ห้ามเติมตัวเลขที่ไม่มีแหล่ง
const D = __dirname, R = path.resolve(D, '../../../..'), ST = path.join(R, 'docs/dino/stickers/tools'), OUT = process.argv[2] || path.resolve(D, '../img');
const files = { '/three.min.js': path.join(R, 'workers/dino-api/node_modules/three/build/three.min.js'), '/refstyle3d.js': path.join(R, 'docs/dino/preview/refstyle3d.js'), '/mitr-thai-600-normal.woff2': path.join(ST, 'fonts/mitr-thai-600-normal.woff2'), '/mitr-latin-600-normal.woff2': path.join(ST, 'fonts/mitr-latin-600-normal.woff2'), '/logo.svg': path.join(R, 'docs/dino/brand/dinotrak-logo-dark.svg') };
const ct = f => f.endsWith('.woff2') ? 'font/woff2' : f.endsWith('.svg') ? 'image/svg+xml' : 'application/javascript';
// หน้าวาดตัวละครเดียวกับสติกเกอร์ แต่เรนเดอร์ 1600 px ให้คมพอสำหรับภาพโพสต์
const sticker = fs.readFileSync(path.join(ST, 'sticker.html'), 'utf8').replace(/900/g, '1600');
const srv = http.createServer((q, s) => {
  if (q.url === '/') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(sticker); return; }
  if (q.url === '/blank') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end('<!doctype html><meta charset="utf-8">'); return; }
  const f = files[q.url]; if (!f) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': ct(f) }); s.end(fs.readFileSync(f));
}).listen(8771);

// ตัวละคร: a ภูเวียงเวเนเตอร์ · b มินิโมเคอร์เซอร์ · c อีสานโนซอรัส · d ไทรเซอราทอปส์ · e วายุแรปเตอร์ (ตาม stickers/README.md)
const CH = {
  a: { exp: 'wink', yaw: 0.3, pose: 'function (U) { U.arms[0].rotation.set(0.3, 0, -2.4); U.head.rotation.z = 0.1; }' },
  b: { exp: 'open', yaw: 0.2, pose: 'function (U) { U.arms.forEach(function (a, i) { a.rotation.set(0.2, 0, (i ? 1 : -1) * 2.6); a.position.y += 0.05; }); U.head.rotation.x = -0.15; }' },
  c: { exp: 'happy', yaw: 0.45, pose: 'function (U) { U.head.rotation.z = -0.12; }' },
  d: { exp: 'open', yaw: 0.6, pose: 'function (U) { U.head.rotation.x = -0.12; }' },
  e: { exp: 'happy', yaw: 0.25, pose: 'function (U) { var a = U.arms[1]; a.rotation.set(0.35, 0, 2.3); a.position.x = 0.21; a.position.y = 0.42; a.scale.setScalar(1.5); U.head.rotation.z = -0.12; }' }
};
const NOTE = 'DinoTrak เกมอยู่ระหว่างพัฒนา ยังไม่เปิดให้เล่น · ภาพเป็นการ์ตูนจากเกม ไม่ใช่รูปร่างจริงทางวิทยาศาสตร์';
const FACT = [
  { file: 'fact-01-vayuraptor.jpg', key: 'e', tag: 'ไดโนเสาร์ไทย #1', th: 'วายุแรปเตอร์', la: 'Vayuraptor nongbualamphuensis', rows: [['ตั้งชื่อ', 'ปี 2562 (ค.ศ. 2019)'], ['พบที่', 'อุทยานแห่งชาติภูเก้า–ภูพานคำ หนองบัวลำภู'], ['หมวดหิน', 'เสาขัว · ครีเทเชียสตอนต้น ราว 133 ล้านปีก่อน'], ['ขนาด', 'ยาวราว 4.5 เมตร · นักล่าสองขาตัวปราดเปรียว']] },
  { file: 'fact-02-minimocursor.jpg', key: 'b', tag: 'ไดโนเสาร์ไทย #2', th: 'มินิโมเคอร์เซอร์', la: 'Minimocursor phunoiensis', rows: [['ตั้งชื่อ', 'ปี 2566 (ค.ศ. 2023)'], ['พบที่', 'แหล่งภูน้อย จังหวัดกาฬสินธุ์'], ['หมวดหิน', 'ภูกระดึง · จูแรสซิกตอนปลาย ราว 150 ล้านปีก่อน (อายุยังถกเถียง)'], ['ขนาด', 'ตัวเต็มวัยยาวราว 2 เมตร · ตัวที่พบยังเป็นตัวอ่อน']] },
  { file: 'fact-03-phuwiangvenator.jpg', key: 'a', tag: 'ไดโนเสาร์ไทย #3', th: 'ภูเวียงเวเนเตอร์', la: 'Phuwiangvenator yaemniyomi', rows: [['ตั้งชื่อ', 'ปี 2562 (ค.ศ. 2019)'], ['พบที่', 'ภูเวียง จังหวัดขอนแก่น'], ['หมวดหิน', 'เสาขัว · ครีเทเชียสตอนต้น ราว 133 ล้านปีก่อน'], ['ชื่อมาจาก', 'คุณสุธรรม แย้มนิยม ผู้พบกระดูกไดโนเสาร์ชิ้นแรกของไทย (พ.ศ. 2519)']] },
  { file: 'fact-04-isanosaurus.jpg', key: 'c', tag: 'ไดโนเสาร์ไทย #4', th: 'อีสานโนซอรัส', la: 'Isanosaurus attavipachi', rows: [['ตั้งชื่อ', 'ปี 2543 (ค.ศ. 2000)'], ['พบที่', 'ภูนกเขียน จังหวัดชัยภูมิ'], ['หมวดหิน', 'น้ำพอง · อายุยังถกเถียง (ไทรแอสซิกตอนปลาย หรือจูแรสซิกตอนต้น)'], ['ขนาด', 'ยาวราว 6.5 เมตร · ตัวที่พบอาจยังโตไม่เต็มที่']] }
];

const css = `@font-face { font-family: Mitr; font-weight: 600; src: url(/mitr-thai-600-normal.woff2) format('woff2'); unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: Mitr; font-weight: 600; src: url(/mitr-latin-600-normal.woff2) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1080px; height: 1350px; font-family: Mitr; font-weight: 600; color: #fff6d6; overflow: hidden;
  background: radial-gradient(900px 700px at 50% 36%, #2a6a55 0%, #17392f 55%, #0e221c 100%); position: relative; }
.top { position: absolute; left: 64px; right: 64px; top: 56px; display: flex; justify-content: space-between; align-items: center; }
.top img { height: 82px; }
.tag { background: #ffcf63; color: #14231f; font-size: 34px; padding: 10px 28px; border-radius: 40px; }
.glow { position: absolute; left: 50%; transform: translateX(-50%); border-radius: 50%; background: radial-gradient(circle, rgba(63,224,207,.30), rgba(63,224,207,0) 68%); }
.foot { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 64px 26px; background: rgba(8,20,16,.72); color: #a8bab3; font-size: 24px; line-height: 1.45; }
.amber { color: #ffcf63; }`;

function factHtml(f, img) {
  return `<!doctype html><meta charset="utf-8"><style>${css}
.ch { position: absolute; left: 50%; top: 150px; transform: translateX(-50%); width: 600px; height: 560px; object-fit: contain; }
.name { position: absolute; left: 64px; right: 64px; top: 720px; text-align: center; }
.name h1 { font-size: 86px; line-height: 1.1; }
.name p { font-size: 34px; color: #3fe0cf; font-style: italic; margin-top: 6px; }
.rows { position: absolute; left: 64px; right: 64px; top: 905px; }
.row { display: flex; gap: 22px; font-size: 31px; line-height: 1.35; padding: 13px 0; border-top: 2px solid rgba(255,246,214,.12); }
.row b { flex: 0 0 150px; color: #ffcf63; font-weight: 600; }
</style><body>
<div class="top"><img src="/logo.svg"><span class="tag">${f.tag}</span></div>
<div class="glow" style="top:130px;width:760px;height:620px"></div>
<img class="ch" src="${img}">
<div class="name"><h1>${f.th}</h1><p>${f.la}</p></div>
<div class="rows">${f.rows.map(r => `<div class="row"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('')}</div>
<div class="foot">${NOTE}</div></body>`;
}
function lineupHtml(imgs) {
  const L = [['e', 'วายุแรปเตอร์'], ['b', 'มินิโมเคอร์เซอร์'], ['a', 'ภูเวียงเวเนเตอร์'], ['c', 'อีสานโนซอรัส'], ['d', 'ไทรเซอราทอปส์']];
  const pos = [[70, 300], [400, 300], [730, 300], [235, 720], [565, 720]];
  return `<!doctype html><meta charset="utf-8"><style>${css}
h1 { position: absolute; left: 64px; right: 64px; top: 170px; text-align: center; font-size: 70px; }
.c { position: absolute; width: 280px; text-align: center; }
.c img { width: 280px; height: 300px; object-fit: contain; display: block; }
.c span { display: block; font-size: 29px; margin-top: 4px; }
.c i { position: absolute; left: -18px; top: 0; width: 64px; height: 64px; border-radius: 50%; background: #ffcf63; color: #14231f; font-style: normal; font-size: 38px; line-height: 64px; }
.ask { position: absolute; left: 64px; right: 64px; top: 1130px; text-align: center; font-size: 38px; color: #ffcf63; }
</style><body>
<div class="top"><img src="/logo.svg"><span class="tag">ลูกไดโนตัวจิ๋ว</span></div>
<h1>ตัวไหนน่ารักที่สุด?</h1>
<div class="glow" style="top:250px;width:1100px;height:1000px"></div>
${L.map((l, i) => `<div class="c" style="left:${pos[i][0]}px;top:${pos[i][1]}px"><img src="${imgs[l[0]]}"><span>${l[1]}</span><i>${i + 1}</i></div>`).join('')}
<div class="ask">คอมเมนต์เลข 1–5 ตัวที่ชอบ</div>
<div class="foot">${NOTE}</div></body>`;
}
function countHtml(imgs) {
  return `<!doctype html><meta charset="utf-8"><style>${css}
.big { position: absolute; left: 64px; right: 64px; top: 190px; text-align: center; }
.big p { font-size: 46px; }
.big h1 { font-size: 250px; line-height: 1; color: #ffcf63; margin: 6px 0; }
.big h2 { font-size: 54px; }
.row5 { position: absolute; left: 40px; right: 40px; top: 690px; display: flex; justify-content: center; }
.row5 img { width: 200px; height: 220px; object-fit: contain; margin: 0 -2px; }
.info { position: absolute; left: 80px; right: 80px; top: 950px; font-size: 32px; line-height: 1.5; text-align: center; }
.info small { display: block; font-size: 25px; color: #a8bab3; margin-top: 14px; }
</style><body>
<div class="top"><img src="/logo.svg"><span class="tag">รู้หรือไม่?</span></div>
<div class="glow" style="top:560px;width:1100px;height:520px"></div>
<div class="big"><p>ไทยมีไดโนเสาร์ที่ได้รับการตั้งชื่อแล้ว</p><h1>15</h1><h2>ชนิด</h2></div>
<div class="row5">${['e', 'b', 'a', 'c'].map(k => `<img src="${imgs[k]}">`).join('')}</div>
<div class="info">ชนิดล่าสุดปี 2569: <span class="amber">นาคาไททัน</span> จากชัยภูมิ<br>ยาวราว 27 เมตร ใหญ่ที่สุดในเอเชียตะวันออกเฉียงใต้<small>นับถึง ก.ย. 2569 · ที่มา: เอกสารตั้งชื่อ/ข่าวมหาวิทยาลัย (สรุปในโพสต์)</small></div>
<div class="foot">${NOTE}</div></body>`;
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8771/'); await p.waitForFunction('window.ready', null, { timeout: 30000 });
  const imgs = {};
  for (const k of Object.keys(CH)) {
    const c = CH[k];
    imgs[k] = await p.evaluate(s => make(eval('(' + s + ')')), `{ key: '${k}', exp: '${c.exp}', yaw: ${c.yaw}, W: 800, H: 800, margin: 0, pose: ${c.pose} }`);
    console.log('char', k);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const q = await b.newPage({ viewport: { width: 1080, height: 1350 } }); q.on('pageerror', e => console.log('ERR', e.message));
  await q.goto('http://localhost:8771/blank');
  const shot = async (html, file) => { await q.setContent(html, { waitUntil: 'load' }); await q.evaluate(() => document.fonts.ready); await q.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 90 }); console.log('ok', file); };
  for (const f of FACT) await shot(factHtml(f, imgs[f.key]), f.file);
  await shot(lineupHtml(imgs), 'lineup-5-babies.jpg');
  await shot(countHtml(imgs), 'thai-dinos-15.jpg');
  await b.close(); srv.close();
})();
