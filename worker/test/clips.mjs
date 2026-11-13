// Gameplay clips for the posting chat (Kelvin 26 ต.ค. "ทำคลิปตัวอย่างจากในเกมส์จริง การเล่นในเกมส์ทุกเหตุการณ์ คลิปละ 1 นาที")
// The real page + the real Worker (wrangler dev, the game's own timings: CLIP_PROD in run.mjs) played by a script in Chromium,
// recorded with the browser's screencast at 1080×1920 (9:16) and encoded with ffmpeg to H.264 mp4, 60 s each, no sound.
//   CLIPS=1 ONLY=none npm test                → clips in $CLIP_OUT (default /tmp/dino_clips), a blank map without internet
//   CLIPS=1 CLIPS_NET=1 ONLY=none npm test    → the real map (maps.rrevx.com) — on GitHub Actions (.github/workflows/clips.yml)
//   CLIP_ONLY='calm|dig'                      → just those scenes
// Players here are test accounts on the local Worker; nothing touches the live game.
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const W = 405, H = 720, DPR = +(process.env.CLIP_DPR || 2), LEN = +(process.env.CLIP_LEN || 60); // #dino-media-fb: CLIP_LEN=30
const MUTE = !!process.env.CLIP_MUTE, QR_SRC = process.env.CLIP_QR_SRC || 'youtube'; // #dino-media-fb: a silent clip for the FB page (QR → utm_source=facebook) // drawn at 810×1440 then scaled to 1080×1920: software 3D (no GPU) keeps up better
const DIR = process.env.CLIP_OUT || '/tmp/dino_clips';
const PICK = process.env.CLIP_ONLY ? new RegExp(process.env.CLIP_ONLY) : null;
const THEME = process.env.CLIP_THEME || ''; // Kelvin 28 ต.ค. "อัดคลิปใหม่ทั้ง 8 ฉากเป็นธีมฮาโลวีน": CLIP_THEME=halloween (empty = whatever the date gives, ?theme=)

export async function clips(h) {
  const { page, sessionOf, get, rawPost, sleep, KK, BOOT, root } = h;
  mkdirSync(DIR, { recursive: true });
  const FONTS = join(root, 'node_modules/@fontsource');
  const font = (fam, dir, w, file) => `@font-face{font-family:'${fam}';font-weight:${w};font-display:block;src:url(https://fonts.gstatic.com/dt/${dir}/${file}) format('woff2')}`;
  const CSS = [500, 700, 800].map((w) => ['thai', 'latin'].map((s) => font('Anuphan', 'anuphan', w, `anuphan-${s}-${w === 800 ? 700 : w}-normal.woff2`)).join('')).join('') +
    [400, 500, 600].map((w) => ['thai', 'latin'].map((s) => font('IBM Plex Sans Thai', 'ibm-plex-sans-thai', w, `ibm-plex-sans-thai-${s}-${w}-normal.woff2`)).join('')).join('');
  const BLANK = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e9e4da' } }] };
  const net = !!process.env.CLIPS_NET, TILES = process.env.CLIP_TILES && existsSync(join(process.env.CLIP_TILES, 'kk.pmtiles')) ? process.env.CLIP_TILES : null;
  const routes = async (ctx) => {
    await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: CSS, contentType: 'text/css', headers: { 'Access-Control-Allow-Origin': '*' } }));
    await ctx.route('https://fonts.gstatic.com/dt/**', (r) => { const [dir, file] = new URL(r.request().url()).pathname.split('/').slice(2); r.fulfill({ body: readFileSync(join(FONTS, dir, 'files', file)), contentType: 'font/woff2', headers: { 'Access-Control-Allow-Origin': '*' } }); });
    if (!net && TILES) {
      // the real map without internet: a piece cut by .github/workflows/maptiles.yml (git fetch origin maptiles), PMTiles served with byte ranges
      const pm = readFileSync(join(TILES, 'kk.pmtiles'));
      await ctx.route('https://maps.rrevx.com/**', (r) => {
        const u = new URL(r.request().url()), p = decodeURIComponent(u.pathname), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range, ETag, Content-Length, Accept-Ranges' };
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, HEAD' } });
        if (p.endsWith('.pmtiles')) {
          if (process.env.CLIP_DEBUG) console.log('pmtiles', r.request().headers().range, JSON.stringify(r.request().headers()).slice(0, 300));
          const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
          if (!m) return r.fulfill({ status: 200, body: pm, contentType: 'application/octet-stream', headers: { ...cors, 'Accept-Ranges': 'bytes' } });
          const a = +m[1], b = Math.min(m[2] ? +m[2] : pm.length - 1, pm.length - 1);
          return r.fulfill({ status: 206, body: pm.subarray(a, b + 1), contentType: 'application/octet-stream', headers: { ...cors, 'Content-Range': `bytes ${a}-${b}/${pm.length}`, 'Accept-Ranges': 'bytes' } });
        }
        const f = join(TILES, p === '/style.json' ? 'style.json' : p.slice(1));
        if (existsSync(f)) return r.fulfill({ status: 200, body: readFileSync(f), contentType: p.endsWith('.json') ? 'application/json' : p.endsWith('.png') ? 'image/png' : 'application/x-protobuf', headers: cors });
        if (p.startsWith('/fonts/')) return r.fulfill({ status: 200, body: Buffer.alloc(0), contentType: 'application/x-protobuf', headers: cors }); // a glyph range the piece lacks: empty (a 404 drops the whole tile)
        if (process.env.CLIP_DEBUG) console.log('map 404', p);
        return r.fulfill({ status: 404, body: '', headers: cors });
      });
      await ctx.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ status: 503, body: '' }));
    } else if (!net) {
      await ctx.route('https://maps.rrevx.com/**', (r) => r.fulfill({ body: JSON.stringify(BLANK), contentType: 'application/json' }));
      await ctx.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ status: 503, body: '' }));
    }
  };
  // what the viewer sees on top of the game: where a finger tapped, a title at the start, the address at the end · the DEV tools hidden
  const overlay = () => {
    const css = `#dt-dev,#dt-devbtn,#dt-statslink{display:none!important}body.dt-devon .dt-hud{outline:none!important}body.dt-devon #dt-gps{visibility:hidden}
      .clip-tap{position:fixed;z-index:2147483647;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid rgba(255,255,255,.95);background:rgba(255,255,255,.28);box-shadow:0 0 14px rgba(53,242,255,.9);pointer-events:none;animation:clip-tap .55s ease-out forwards}
      @keyframes clip-tap{from{transform:scale(.5);opacity:1}to{transform:scale(1.5);opacity:0}}
      .clip-card{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;pointer-events:none;
        background:radial-gradient(circle at 50% 42%,rgba(28,36,96,.92),rgba(6,9,28,.97));color:#fff;font-family:Anuphan,sans-serif;transition:opacity .6s}
      .clip-card img{width:92px;height:92px;border-radius:22px;box-shadow:0 0 30px rgba(53,242,255,.6)}
      .clip-card .k{font-size:15px;letter-spacing:.12em;color:#9fdcff}.clip-card .t{font-size:30px;font-weight:800;line-height:1.25;padding:0 22px;text-shadow:0 3px 0 #000}
      .clip-card .s{font-size:16px;color:#ffd36e;padding:0 26px}.clip-card .u{margin-top:8px;font-size:24px;font-weight:800;color:#35f2ff}
      .clip-note{position:fixed;left:14px;right:14px;top:13%;z-index:2147483645;pointer-events:none;text-align:center;font:700 19px/1.4 Anuphan,sans-serif;color:#fff;text-shadow:0 2px 0 #000,0 0 10px rgba(0,0,0,.6);
        background:rgba(6,9,28,.62);border:2px solid rgba(53,242,255,.75);border-radius:16px;padding:9px 12px;transition:opacity .35s,transform .35s}
      .clip-note.in{animation:clip-in .35s ease-out}@keyframes clip-in{from{transform:translateY(-8px);opacity:0}}
      .clip-url{position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:2147483644;pointer-events:none;white-space:nowrap;padding:5px 14px;border-radius:99px;background:rgba(10,14,40,.72);border:2px solid #ffc94d;font:800 17px/1.2 Anuphan,sans-serif;color:#fff;letter-spacing:.3px;box-shadow:0 3px 10px rgba(0,0,0,.35)}
      .clip-url b{color:#ffc94d}.clip-qr{width:112px;height:112px;margin-top:10px;padding:6px;border-radius:10px;background:#fff}.clip-qr svg{width:100%;height:100%;display:block}
      html.hw .clip-card{background:url(/img/hw-moon.svg) no-repeat right 9% top 7%/110px 110px,url(/img/hw-pumpkin.svg) no-repeat left 10% bottom 9%/86px 81px,url(/img/hw-ghost.svg) no-repeat right 12% bottom 11%/62px 72px,radial-gradient(circle at 50% 42%,rgba(90,53,132,.95),rgba(30,18,48,.98))}
      html.hw .clip-card img{box-shadow:0 0 30px rgba(255,160,74,.7)}html.hw .clip-card .k{color:#ffc47a}html.hw .clip-card .u{color:#ffa04a}
      html.hw .clip-note{background:rgba(42,26,60,.7);border-color:rgba(255,160,74,.85)}
      html.hw .clip-url{background:rgba(53,32,77,.82);border-color:#ffa04a}html.hw .clip-url b{color:#ffc47a}
      html.hw .clip-tap{box-shadow:0 0 14px rgba(255,160,74,.9)}`;
    try { localStorage.setItem('dino_music', '1'); } catch (e) {}
    // the map starts where the clip's phone is (the page opens on Bangkok until GPS answers; the local map piece covers Khon Kaen only)
    let ml; Object.defineProperty(window, 'maplibregl', { configurable: true, get: () => ml, set: (v) => {
      if (v && v.Map && !v.__clip) { const M = v.Map; v.Map = class extends M { constructor(o) { if (o && window.__clipHome) o = Object.assign({}, o, { center: window.__clipHome }); super(o); } }; v.__clip = 1; }
      ml = v; } });
    window.__clipAudio = [];
    try {
      AudioContext.prototype.suspend = function () { return Promise.resolve(); };
      const con = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dest, ...rest) {
        const r = con.call(this, dest, ...rest);
        try {
          const c = dest && dest.context;
          if (c && c instanceof AudioContext && dest === c.destination) {
            if (!c.__tap) {
              c.__tap = c.createMediaStreamDestination();
              const rec = new MediaRecorder(c.__tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 }), item = { rec, chunks: [], t0: 0 };
              rec.ondataavailable = (e) => { if (e.data && e.data.size) item.chunks.push(e.data); };
              rec.onstart = () => { item.t0 = Date.now(); };
              rec.start(1000); window.__clipAudio.push(item);
            }
            con.call(this, c.__tap);
          }
        } catch (e) {}
        return r;
      };
    } catch (e) {}
    // Kelvin 28 ต.ค. (YouTube "ให้กดเข้าได้ง่ายๆ จากหลายๆจุด"): ลิงก์ใน Shorts กดไม่ได้ → ที่อยู่เว็บอยู่บนจอตลอดทั้งคลิป (ไม่ใช่แค่ 4 วิสุดท้าย)
    const add = () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
      const u = () => { if (document.querySelector('.clip-url')) return; const d = document.createElement('div'); d.className = 'clip-url'; d.innerHTML = '▶ เล่นฟรี <b>dinotrak.com</b>'; document.body.appendChild(d); };
      if (document.body) u(); else document.addEventListener('DOMContentLoaded', u);
      // dialog แบบ modal อยู่ชั้นบนสุด (top layer) ทับทุกอย่างใน body → ย้ายป้ายเข้าไปใน dialog ที่เปิดอยู่ ไม่งั้นป้ายหายตอนเปิดหน้าฝึกไดโน/ขุด
      setInterval(() => { const d = document.querySelector('.clip-url'); if (!d) return; const ds = document.querySelectorAll('dialog[open]'); const top = ds[ds.length - 1] || document.body; if (d.parentNode !== top) top.appendChild(d); }, 120); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
    addEventListener('pointerdown', (e) => { if (!e.clientX && !e.clientY) return; const d = document.createElement('div'); d.className = 'clip-tap'; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 600); }, true);
    window.__clip = {
      card(k, t, s, u) { const c = document.createElement('div'); c.className = 'clip-card'; c.innerHTML = '<img src="/icons/icon-192.png" alt=""><div class="k"></div><div class="t"></div><div class="s"></div><div class="u"></div>';
        c.querySelector('.k').textContent = k; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s || ''; c.querySelector('.u').textContent = u || ''; document.body.appendChild(c); return c; },
      hide(c) { c.style.opacity = '0'; setTimeout(() => c.remove(), 700); },
      note(t) { let n = document.querySelector('.clip-note'); if (!t) { if (n) n.style.opacity = '0'; return; } if (!n) { n = document.createElement('div'); n.className = 'clip-note'; document.body.appendChild(n); } if (n.textContent !== t) { n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); } n.textContent = t; n.style.opacity = '1'; },
      tapAt(x, y) { const d = document.createElement('div'); d.className = 'clip-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 600); }, // #dino-media-fb: where the finger lands
      // a finger on an element (a tap the page reacts to, drawn where it lands)
      tap(sel, type) { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return false; const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true }));
        if (type !== 'down') { e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch' })); e.click(); } return true; },
    };
  };

  // the browser's own screencast (every painted frame, with its time) → mp4 at 30 fps, exactly LEN s
  async function record(pg, name) {
    const fdir = join(DIR, name + '-frames'); rmSync(fdir, { recursive: true, force: true }); mkdirSync(fdir, { recursive: true });
    // cut(): a jump cut — the frames until go() are dropped and the time closes up (a 100-s calm shown in 25 s)
    const cdp = await pg.context().newCDPSession(pg), frames = []; let done = false, t0 = null, skip = 0, off = false, join1 = false, offAt = 0, offMs = 0;
    cdp.on('Page.screencastFrame', (f) => {
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      if (off || done) return;
      const ts = f.metadata.timestamp; if (t0 === null) t0 = ts;
      if (join1) { join1 = false; skip = ts - t0 - (frames.length ? frames[frames.length - 1].t : 0) - 1 / 30; }
      const file = join(fdir, String(frames.length).padStart(5, '0') + '.jpg'); writeFileSync(file, Buffer.from(f.data, 'base64'));
      frames.push({ file, t: ts - t0 - skip, src: ts });
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
    const start = Date.now();
    return {
      elapsed: () => (Date.now() - start - offMs - (off ? Date.now() - offAt : 0)) / 1000,
      cut() { off = true; offAt = Date.now(); },
      go() { if (!off) return; offMs += Date.now() - offAt; off = false; join1 = true; },
      end() { this.endT = frames.length ? frames[frames.length - 1].t : 0; },
      async stop(audio = []) {
        await sleep(300); await cdp.send('Page.stopScreencast').catch(() => {}); done = true; // a frame still on its way is dropped (25 ต.ค. CI: it wrote into the removed folder)
        if (frames.length < 2) throw new Error(name + ': no frames');
        // ran long: keep the first LEN-4 s and the end card (the address) as the last 4 s
        const keep = LEN - 4;
        if (this.endT > keep) { const d = this.endT - keep; for (let i = frames.length - 1; i >= 0; i--) { if (frames[i].t >= this.endT) frames[i].t -= d; else if (frames[i].t > keep) frames.splice(i, 1); } }
        const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, ((frames[i + 1] || { t: f.t + 1 / 30 }).t - f.t)).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`;
        writeFileSync(join(fdir, 'list.txt'), list);
        const out = join(DIR, name + '.mp4'), span = frames[frames.length - 1].t;
        // sound: the kept stretches of source time (the cuts), the same for every audio track
        const segs = []; for (const f of frames) { const off = f.src - f.t, s0 = segs[segs.length - 1]; if (s0 && Math.abs(s0.off - off) < 0.08) s0.end = f.src; else segs.push({ off, start: f.src, end: f.src }); }
        segs.forEach((g, i) => { g.end = i + 1 < segs.length ? g.end + Math.max(0, (segs[i + 1].start - segs[i + 1].off) - (g.end - g.off)) : g.end + (LEN - (g.end - g.off)); });
        const base = frames[0].src, aIn = [], fl = [];
        audio.forEach((a, i) => { aIn.push('-i', a.file); const d = a.t0 / 1000 - base;
          const lead = d >= 0 ? `adelay=${Math.round(d * 1000)}:all=1` : `atrim=start=${(-d).toFixed(3)},asetpts=PTS-STARTPTS`;
          fl.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,${lead},apad,asplit=${segs.length}${segs.map((_, k) => `[a${i}s${k}]`).join('')}`);
          segs.forEach((g, k) => fl.push(`[a${i}s${k}]atrim=start=${(g.start - base).toFixed(3)}:end=${(g.end - base).toFixed(3)},asetpts=PTS-STARTPTS[a${i}c${k}]`));
          fl.push(`${segs.map((_, k) => `[a${i}c${k}]`).join('')}concat=n=${segs.length}:v=0:a=1[a${i}]`); });
        // a whoosh under the title card, a chime under the end card
        const n0 = audio.length + 1, endAt = Math.min(this.endT ?? LEN - 4, LEN - 4);
        fl.push(`anoisesrc=d=1.6:c=pink:a=0.35:r=48000,highpass=f=300,lowpass=f=5000,afade=in:d=0.5,afade=out:st=0.6:d=1.0,aformat=channel_layouts=stereo,adelay=150:all=1[wh]`);
        fl.push(`sine=f=1318.5:d=1.8:r=48000,volume=0.18,afade=out:st=0.1:d=1.7,aformat=channel_layouts=stereo[c1];sine=f=1760:d=1.6:r=48000,volume=0.12,afade=out:st=0.1:d=1.5,aformat=channel_layouts=stereo,adelay=120:all=1[c2];[c1][c2]amix=inputs=2:normalize=0,adelay=${Math.round(endAt * 1000 + 200)}:all=1[ch]`);
        const mixIn = audio.map((_, i) => `[a${i}]`).join('') + '[wh][ch]';
        fl.push(`${mixIn}amix=inputs=${audio.length + 2}:normalize=0:duration=longest,loudnorm=I=-14:LRA=11:TP=-1.5,aresample=48000,apad,atrim=end=${LEN}[aout]`);
        if (MUTE) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(fdir, 'list.txt'),
          '-vf', `scale=1080:1920:flags=lanczos,fps=30,tpad=stop_mode=clone:stop_duration=${Math.max(0, LEN - span + 1).toFixed(2)},format=yuv420p`,
          '-an', '-t', String(LEN), '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-profile:v', 'high', '-movflags', '+faststart', out]);
        else execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(fdir, 'list.txt'), ...aIn,
          '-filter_complex', `[0:v]scale=1080:1920:flags=lanczos,fps=30,tpad=stop_mode=clone:stop_duration=${Math.max(0, LEN - span + 1).toFixed(2)},format=yuv420p[vout];` + fl.join(';'),
          '-map', '[vout]', '-map', '[aout]', '-t', String(LEN), '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-profile:v', 'high',
          '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
        void n0;
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '6', '-i', out, '-frames:v', '1', '-vf', 'scale=540:960', join(DIR, name + '.jpg')]);
        const fps = frames.length / Math.max(1, span);
        rmSync(fdir, { recursive: true, force: true });
        console.log(`clip ${name}: ${frames.length} frames over ${span.toFixed(1)} s (${fps.toFixed(1)} fps captured) → ${out} ${(statSync(out).size / 1e6).toFixed(1)} MB`);
        return { name, fps, span, mb: statSync(out).size / 1e6 };
      },
    };
  }

  const made = []; let HERE = null; // where the simulated phone is (walk() moves it)
  async function scene(name, title, sub, opts, fn) {
    if (PICK && !PICK.test(name)) return;
    const sess = sessionOf((opts.admin ? 'TrackerA-' : 'Tracker' + name.slice(1, 2) + '-') + name); // the page shows the first 8 characters
    let geo; try { geo = typeof opts.geo === 'function' ? await opts.geo() : opts.geo || { lat: KK.lat, lng: KK.lng }; } catch (e) { console.log(`clip ${name} FAILED: ${e.message}`); return; }
    HERE = geo;
    if (opts.prep) await opts.prep(sess); // #dino-media-fb: e.g. a level past the beginner help (2 phases at most) before the page opens
    const { pg, ctx, errors } = await page(sess, h.base, { viewport: { width: W, height: H }, dpr: DPR, clip: routes, query: (THEME ? '&theme=' + THEME : '') + (opts.query || ''), init: { content: `window.__clipQr = '${QR_SRC}';window.__clipHome = [${geo.lng}, ${geo.lat}];(${overlay.toString()})();` }, geo: { latitude: geo.lat, longitude: geo.lng, accuracy: 5 }, tut: opts.tut, noConsent: opts.noConsent });
    if (process.env.CLIP_DEBUG) { pg.on('response', (r) => { if (r.status() >= 400) console.log('resp', r.status(), r.url().slice(0, 120)); }); pg.on('requestfailed', (r) => console.log('failed', r.url().slice(0, 120), r.failure() && r.failure().errorText)); }
    if (process.env.CLIP_DEBUG) pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('page', m.type(), m.text().slice(0, 200)); });
    // a phone's GPS keeps reporting even when standing still (a fix counts for a while only)
    const beat = setInterval(() => { if (HERE) ctx.setGeolocation({ latitude: HERE.lat + (Math.random() - 0.5) * 4e-6, longitude: HERE.lng + (Math.random() - 0.5) * 4e-6, accuracy: 5 }).catch(() => {}); }, 4000);
    try {
      if (!opts.noConsent) await pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT });
      if (opts.before) await opts.before(pg, ctx, sess);
      await pg.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
      if (process.env.CLIP_DEBUG) { await sleep(8000); console.log('mapdbg', JSON.stringify(await pg.evaluate(() => { const m = window.__dtMap; if (!m) return 'no map'; const st = m.getStyle(); return { which: document.getElementById('dt-mapstate').textContent, srcs: Object.keys(st.sources), z: m.getZoom(), c: m.getCenter(), feats: m.queryRenderedFeatures().length, loaded: m.loaded(), tiles: m.areTilesLoaded(), src: m.getSource('openmaptiles') && { type: m.getSource('openmaptiles').type, url: m.getSource('openmaptiles').url, max: m.getSource('openmaptiles').maxzoom, tiles: m.getSource('openmaptiles').tiles } }; }))); console.log('pmdbg', JSON.stringify(await pg.evaluate(async () => { try { const t = await new pmtiles.PMTiles('https://maps.rrevx.com/thailand-laos-20261005.pmtiles').getZxy(14, 12871, 7433); return t && t.data.byteLength; } catch (e) { return String(e); } }))); }
      await sleep(1500);
      const card = await pg.evaluateHandle(([k, t, s]) => window.__clip.card(k, t, s), [THEME === 'halloween' ? 'AaiixZ : DinoTrak · 🎃 ฮาโลวีน' : 'AaiixZ : DinoTrak', title, sub]);
      await sleep(250); const rec = await record(pg, name); // the title card is there from the first frame
      await sleep(2600); await pg.evaluate((c) => window.__clip.hide(c), card);
      await fn(pg, ctx, sess, rec);
      const left = LEN - 4 - rec.elapsed(); if (left > 0) await sleep(left * 1000);
      rec.end(); await pg.evaluate(() => { window.__clip.note(''); const c = window.__clip.card('AaiixZ : DinoTrak', 'ออกตามรอยไดโนเสาร์ในโลกจริง', 'เล่นฟรีบนมือถือ · ไม่ต้องติดตั้งแอป', 'dinotrak.com'); const w = document.createElement('div'); w.className = 's'; w.style.cssText = 'color:#c9d6ff;font-size:13px;margin-top:14px'; w.textContent = 'อยู่ระหว่างพัฒนา · เล่นแล้วระวังรถ อย่าเดินลงถนน'; c.appendChild(w);
        // + QR for people watching on a computer (scan with the phone camera)
        const q = document.createElement('div'); q.className = 'clip-qr'; c.appendChild(q); const u = document.querySelector('.clip-url'); if (u) u.remove();
        const draw = () => { try { const qr = window.qrcode(0, 'M'); qr.addData('https://dinotrak.com/?utm_source=' + window.__clipQr + '&utm_medium=clip'); qr.make(); q.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) {} };
        if (window.qrcode) draw(); else { const sc = document.createElement('script'); sc.src = '/vendor/qrcode-1.4.4.js'; sc.onload = draw; document.head.appendChild(sc); } });
      await sleep(Math.max(4300, (LEN - rec.elapsed()) * 1000 + 600));
      const auds = await pg.evaluate(async () => Promise.all(window.__clipAudio.map((a) => new Promise((ok) => { a.rec.onstop = async () => { const b = new Blob(a.chunks, { type: 'audio/webm' }), r = new FileReader(); r.onload = () => ok({ t0: a.t0, data: String(r.result).split(',')[1] }); r.readAsDataURL(b); }; try { a.rec.stop(); } catch (e) { ok({ t0: a.t0, data: '' }); } }))));
      const audio = auds.filter((a) => a.data && a.t0).map((a, i) => { const f = join(DIR, `${name}-a${i}.webm`); writeFileSync(f, Buffer.from(a.data, 'base64')); return { file: f, t0: a.t0 }; });
      made.push({ ...(await rec.stop(audio)), title, audio: audio.length, errors: errors.slice(0, 3) });
      audio.forEach((a) => rmSync(a.file, { force: true }));
    } catch (e) { console.log(`clip ${name} FAILED: ${e.message}`); try { await pg.screenshot({ path: join(DIR, name + '-failed.png') }); } catch {} rmSync(join(DIR, name + '-frames'), { recursive: true, force: true }); }
    clearInterval(beat); await ctx.close();
  }

  const note = (pg, t) => pg.evaluate((x) => window.__clip.note(x), t);
  // the list panel open (true) or folded down to show the map (false), whatever state the page left it in
  const panel = (pg, open) => pg.evaluate((o) => { if (document.body.classList.contains('dt-sheetmin') === o) window.__clip.tap('#dt-grip'); }, open);
  const tap = (pg, sel, type) => pg.evaluate(([s, t]) => window.__clip.tap(s, t), [sel, type]);
  // a camera move that survives the page's follow-me (it eases to the tracker on every fix and would stop the move half way):
  // while a move runs, every other easeTo of the map carries the move's zoom/pitch/bearing for its own end time
  const cam = (pg, o) => pg.evaluate((x) => { try {
    const m = window.__dtMap; if (!m) return;
    if (!m.__clipOrig) { m.__clipOrig = m.easeTo.bind(m); m.easeTo = function (opt, ev) { const a = window.__clipAnim; if (a && opt && !opt.clipOwn) { const t = Math.min(1, (performance.now() + (opt.duration || 0) - a.t0) / a.dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; opt = Object.assign({}, opt); for (const k of ['zoom', 'pitch', 'bearing']) if (a.to[k] != null) opt[k] = a.from[k] + (a.to[k] - a.from[k]) * e; } if (opt) delete opt.clipOwn; return m.__clipOrig(opt, ev); }; }
    const dur = x.duration || 2500; window.__clipAnim = { from: { zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() }, to: x, t0: performance.now(), dur };
    m.easeTo(Object.assign({}, x, { duration: dur, clipOwn: true }));
  } catch (e) {} }, o);
  const scout = async (sub, at, ok) => { // the Worker's own rift list around a place (as a helper account sees it)
    for (let i = 0; i < 49; i++) { // a 7×7 grid ~3 km across (rare tracks are rare) · a fresh helper per spot: a first fix is never a jump
      const tok = h.es256(h.good(sub + '-' + i)); await get('/v1/me', tok);
      await rawPost('/v1/me/consent', tok, { age_band: '20p', version: h.CONSENT_VER }); await rawPost('/v1/tutorial', tok, { step: 9 });
      const p = { lat: at.lat + ((i % 7) - 3) * 0.005, lng: at.lng + (Math.floor(i / 7) - 3) * 0.005, acc: 5 };
      await rawPost('/v1/pos', tok, p); const j = await (await get('/v1/rifts', tok)).json();
      const r = (j.rifts || []).find((x) => ok(x, j.server_time)); if (r) return r;
    }
    throw new Error('no rift found for ' + sub);
  };
  // walking at a jog (≈ 2.2 m/s), one fix every 1.6 s, the camera following
  const walk = async (ctx, from, to, mps = 2.2) => {
    const d = Math.hypot((to.lat - from.lat) * 111320, (to.lng - from.lng) * 111320 * Math.cos(from.lat * Math.PI / 180)), n = Math.max(1, Math.ceil(d / (mps * 1.6)));
    for (let i = 1; i <= n; i++) { HERE = { lat: from.lat + (to.lat - from.lat) * i / n, lng: from.lng + (to.lng - from.lng) * i / n }; await ctx.setGeolocation({ latitude: HERE.lat, longitude: HERE.lng, accuracy: 5 }); await sleep(1600); }
  };
  const back = (r, m, deg = 210) => { const a = deg * Math.PI / 180; return { lat: r.lat + Math.cos(a) * m / 111320, lng: r.lng + Math.sin(a) * m / (111320 * Math.cos(r.lat * Math.PI / 180)) }; };
  // tap the heart on (almost) every beat, the way a good player does — a miss now and then
  const playCalm = (pg, hit = 0.9) => pg.evaluate((p) => { const c = window.__dtCalm, hrt = document.getElementById('dt-heart'), b = hrt.getBoundingClientRect();
    c.beats.forEach((t, i) => { if (Math.sin(i * 12.9898) * 43758.5453 % 1 > p || i % 11 === 7) return; setTimeout(() => hrt.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: b.left + b.width / 2 + (i % 3 - 1) * 9, clientY: b.top + b.height / 2 + (i % 2) * 7, pointerType: 'touch' })), t + 15 - (performance.now() - c.t0)); }); }, hit);

  // the calm, shortened with jump cuts: the start, the last round, the result
  const calmCut = async (pg, rec, hit) => {
    await playCalm(pg, hit); await note(pg, '💓 แตะหัวใจตอนวงแหวนหดลงพอดี ยิ่งตรงจังหวะ ความดุร้ายยิ่งลด'); await sleep(7000); await note(pg, ''); await sleep(3000); rec.cut();
    const n = await pg.evaluate(() => (document.getElementById('dt-bossphase').textContent.match(/\/(\d+)/) || [])[1] || '1');
    if (n !== '1') await pg.waitForFunction((k) => document.getElementById('dt-bossphase').textContent.startsWith('ด่าน ' + k), n, { timeout: 150000 }).catch(() => {});
    await sleep(1200); rec.go(); await note(pg, '⚔️ ด่านสุดท้าย! อย่าพลาดจังหวะ'); await sleep(4500); await note(pg, ''); await sleep(2500); rec.cut();
    await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว|ยังตื่นกลัว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 150000 }).catch(() => {}); rec.go(); await sleep(4500);
  };
  // 10) #dino-media-fb (แชท FB 14 พ.ย. · โพสต์เพจ 17 พ.ย.): เกมฝึกไดโนหลายแบบสลับกัน — 30 วิ ไม่มีเสียง · ป้าย "ภาพการ์ตูนในเกม" ตลอดคลิป
  //   CLIPS=1 CLIP_ONLY=10-train CLIP_LEN=30 CLIP_MUTE=1 CLIP_QR_SRC=facebook CLIP_VARS='CALM_MS:3600 CALM_PHASES:5 CALM_GAP_MS:450' ONLY=none npm test
  //   ?calmgames= (test hook, localhost only) fixes the 5 games · the server still judges every tap by its time · CLIP_STILL=<file> saves a frame for the 1:1 post
  if (!PICK || PICK.test('10-train-games')) {
    let r;
    const GAMES = (process.env.CLIP_GAMES || 'heart,swipe,feed,bubble,drum').split(',');
    await scene('10-train-games', 'เกมฝึกไดโน 9 แบบ\nสุ่มทุกด่าน', 'เล่นง่าย จังหวะเดียวต่อครั้ง', {
      query: '&calmgames=' + GAMES.join(','),
      prep: async (sess) => { await get('/v1/me', sess.access_token); await rawPost('/v1/test/xp', sess.access_token, { n: 1e6 }); },
      geo: async () => { r = await scout('user-clip-scout10', KK, (x, now) => x.kind === 'rift' && x.mode === 'calm' && x.closes_at - now > 300000); return back(r, 5); },
    }, async (pg, ctx, sess, rec) => {
      // the label on the map and inside the training window too (a modal <dialog> is drawn above everything on the page)
      await pg.evaluate(() => { for (const host of [document.body, document.getElementById('dt-calm')]) { const t = document.createElement('div'); t.className = 'clip-label'; t.textContent = 'ภาพการ์ตูนในเกม'; t.style.cssText = 'position:fixed;left:10px;top:50%;z-index:2147483645;pointer-events:none;padding:4px 10px;border-radius:99px;background:rgba(6,9,28,.7);border:1.5px solid rgba(255,255,255,.6);color:#fff;font:700 13px/1.3 Anuphan,sans-serif'; host.appendChild(t); } });
      rec.cut(); await panel(pg, true); await sleep(400);
      await pg.waitForSelector(`#dt-riftlist button[data-id="${r.id}"]`, { timeout: 20000 }); await tap(pg, `#dt-riftlist button[data-id="${r.id}"]`);
      await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 15000 });
      await tap(pg, '#dt-calmbtn'); await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 15000 }); rec.go();
      console.log('clip 10 calm', JSON.stringify(await pg.evaluate(() => ({ n: window.__dtCalm.phases.length, games: window.__dtCalm.games, beats: window.__dtCalm.beats.length, end: window.__dtCalm.beats[window.__dtCalm.beats.length - 1] }))));
      await pg.evaluate(() => { // a good player: every beat of every game, a small miss now and then
        const c = window.__dtCalm, h = document.getElementById('dt-heart'), rc = h.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
        const gameAt = (b) => { let k = 0; c.phases.forEach((p, i) => { if (b >= p.start) k = i; }); return c.games[k]; };
        const at = (ms, fn) => setTimeout(fn, ms - (performance.now() - c.t0));
        const ev = (el, type, x, y) => { if (!el) return; el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' })); if (type === 'pointerdown') window.__clip.tapAt && window.__clip.tapAt(x, y); };
        const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
        const V = { up: [0, -60], down: [0, 60], left: [-60, 0], right: [60, 0] };
        c.beats.forEach((b, i) => {
          const g = gameAt(b), early = i % 9 === 5 ? -40 : 15;
          if (g === 'heart' || g === 'feed') at(b + early, () => ev(h, 'pointerdown', cx, cy));
          if (g === 'pet') { at(b - 110, () => ev(h, 'pointerdown', cx, cy)); at(b + 20, () => { ev(h, 'pointermove', cx + 20, cy + 22); ev(h, 'pointerup', cx + 20, cy + 22); }); }
          if (g === 'swipe') { at(b - 110, () => ev(h, 'pointerdown', cx, cy)); at(b + 20, () => { const d = V[c.dir[b]]; ev(h, 'pointermove', cx + d[0], cy + d[1]); ev(h, 'pointerup', cx + d[0], cy + d[1]); }); }
          if (g === 'drum' || g === 'stars' || g === 'color') at(b + early, () => { const p = document.querySelector(`#dt-pads [data-pad="${c.pick[b]}"]`); if (p) { const [x, y] = mid(p); ev(p, 'pointerdown', x, y); } });
          if (g === 'target' || g === 'bubble') at(b + early, () => { const t = document.querySelector(`#dt-cplay .dt-target[data-beat="${b}"]`); if (t) { const [x, y] = mid(t); ev(t, 'pointerdown', x, y); } });
        });
      });
      const still = process.env.CLIP_STILL;
      if (still) setTimeout(() => pg.screenshot({ path: still }).catch(() => {}), 1800); // the first game, the dinosaur in the 3D arena
      await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว|ยังตื่นกลัว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 60000 }).catch(() => {});
      await sleep(1800); rec.cut(); await tap(pg, '#dt-calmclose'); await sleep(700); rec.go(); // the end card is drawn on the page: close the training window first
    });
  }
  // 1) ฝึกไดโนเสาร์: เดินไปที่รอยแยกบนแผนที่ → ฝึกด้วยจังหวะหัวใจ (ด่านบอส) → เชื่อง → ลงสมุด
  {
    let r;
    await scene('01-calm', 'เจอไดโนเสาร์ระหว่างเดิน\nฝึกมันด้วยจังหวะหัวใจ', 'รอยแยกเวลาเปิดอยู่จริงบนแผนที่', {
      geo: async () => { r = await scout('user-clip-scout1', KK, (x, now) => x.kind === 'rift' && x.mode === 'calm' && x.closes_at - now > 300000); return back(r, 45); },
    }, async (pg, ctx, sess, rec) => {
      await note(pg, '📍 ระหว่างทาง… รอยแยกเวลาเปิดอยู่ห่างไป 45 เมตร'); await panel(pg, false); await cam(pg, { zoom: 18.4, pitch: 62, bearing: 30 });
      await walk(ctx, back(r, 45), back(r, 6), 2.6);
      await cam(pg, { zoom: 19.4, pitch: 68, bearing: 70, duration: 3000 }); await note(pg, '🦖 ไดโนเสาร์ขนาดเท่าตัวจริง และมันกำลังดุ!'); await sleep(3500);
      await panel(pg, true); await sleep(600);
      await pg.waitForSelector(`#dt-riftlist button[data-id="${r.id}"]`, { timeout: 20000 }); await tap(pg, `#dt-riftlist button[data-id="${r.id}"]`);
      await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 15000 }); await note(pg, ''); await sleep(2200);
      await tap(pg, '#dt-calmbtn'); await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 15000 });
      await calmCut(pg, rec, 0.9);
      await tap(pg, '#dt-calmclose'); await sleep(600); await panel(pg, false); await cam(pg, { zoom: 19.4, pitch: 66, bearing: 150, duration: 4000 }); await note(pg, '💖 ฝึกสำเร็จแล้ว! มันเชื่อง และพาเข้าสวนไดโนแล้ว');
      await sleep(5000);
    });
  }
  // 2) ขุดฟอสซิล: รอยแยกฟอสซิล → เคาะหิน หากระดูก → ปลุกชีพ
  {
    let r;
    await scene('02-dig', 'ขุดฟอสซิล\nปลุกชีพไดโนเสาร์ล้านปี', 'แหล่งฟอสซิลบนแผนที่จริง', {
      geo: async () => { r = await scout('user-clip-scout2', { lat: KK.lat + 0.01, lng: KK.lng }, (x, now) => x.kind === 'rift' && x.mode === 'dig' && x.closes_at - now > 200000); return back(r, 40, 140); },
    }, async (pg, ctx) => {
      await note(pg, '🦴 รอยแยกสีทอง แปลว่ามีฟอสซิลฝังอยู่ข้างใต้'); await panel(pg, false); await cam(pg, { zoom: 18.6, pitch: 60, bearing: -20 });
      await walk(ctx, back(r, 40, 140), back(r, 5, 140), 2.4); await sleep(1500); await panel(pg, true); await sleep(500);
      await pg.waitForSelector(`#dt-riftlist button[data-id="${r.id}"]`, { timeout: 20000 }); await tap(pg, `#dt-riftlist button[data-id="${r.id}"]`);
      await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 15000 }); await note(pg, ''); await sleep(1800);
      await tap(pg, '#dt-calmbtn'); await pg.waitForFunction(() => window.__dtDig && window.__dtDig.bones, null, { timeout: 15000 }); await sleep(1200);
      await note(pg, '⛏️ เคาะหินทีละช่อง… กระดูกซ่อนอยู่ตรงไหน?');
      // a player's way: try around, then follow the hints to the bones
      const order = await pg.evaluate(() => { const d = window.__dtDig, n = document.querySelectorAll('#dt-diggrid > *').length, out = [3, 17, 30, 44, 9, 38]; d.bones.forEach((b) => out.push(b, b)); return out.filter((i) => i < n); });
      for (const i of order) { await pg.evaluate((k) => window.__clip.tap(document.querySelectorAll('#dt-diggrid > *')[k]), i); await sleep(650); if (await pg.evaluate(() => /ปลุกชีพ/.test(document.getElementById('dt-digresult').textContent))) break; }
      await note(pg, ''); await pg.waitForFunction(() => /ปลุกชีพ|หมดเวลา/.test(document.getElementById('dt-digresult').textContent), null, { timeout: 40000 }); await sleep(3500);
      await tap(pg, '#dt-digclose'); await panel(pg, false); await cam(pg, { zoom: 19.3, pitch: 66, bearing: 40, duration: 4000 }); await note(pg, '✨ ปลุกชีพสำเร็จ! จุดที่ขุดกลายเป็นวัตถุโบราณเรืองแสง'); await sleep(5000);
    });
  }
  // 3) รอยเท้าตัวหายาก: ตามรอยเท้าบนแผนที่ → มันโผล่ออกมา
  {
    let r;
    await scene('03-tracks', 'เจอรอยเท้าตัวหายาก\nตามไปจนเจอตัว', 'รอยเท้าหายไปใน 15 นาที', {
      geo: async () => { r = await scout('user-clip-scout3', { lat: KK.lat - 0.008, lng: KK.lng + 0.004 }, (x, now) => x.kind === 'tracks' && x.closes_at - now > 200000); return r.tracks[0]; },
    }, async (pg, ctx, sess, rec) => {
      await pg.waitForFunction((k) => window.__dtRifts && window.__dtRifts.has(k), `t:${r.track}`, { timeout: BOOT });
      await pg.evaluate((k) => window.__dtRifts.select(k), `t:${r.track}`); await note(pg, '👣 รอยเท้าสด ๆ ของตัวหายาก… ตามไปก่อนมันหายใน 15 นาที'); await sleep(2500);
      await panel(pg, false); await cam(pg, { zoom: 17.8, pitch: 58, bearing: 0 }); await sleep(1500);
      for (let i = 1; i < r.tracks.length; i++) { if (i === 2) rec.cut(); if (i === r.tracks.length - 1) rec.go(); await walk(ctx, r.tracks[i - 1], r.tracks[i], 3.2); }
      rec.go(); await pg.waitForFunction(() => /เจอแล้ว/.test(document.getElementById('dt-msg').textContent), null, { timeout: 30000 }).catch(() => {});
      await cam(pg, { zoom: 19.2, pitch: 66, bearing: 120, duration: 3500 }); await note(pg, '‼️ เจอแล้ว! ตัวหายากโผล่ออกมาจากรอยแยก'); await sleep(4500);
      await panel(pg, true); await sleep(500); await pg.evaluate(() => { const c = document.getElementById('dt-rift'); if (c && !c.hidden) c.scrollIntoView({ block: 'center' }); }); await sleep(1500); await note(pg, '');
      // the animal stands a little way off the last print: walk up to it (cut short)
      const j = await (await get('/v1/rifts', sess.access_token)).json(), d0 = (x) => Math.hypot((x.lat - HERE.lat) * 111320, (x.lng - HERE.lng) * 111320 * Math.cos(HERE.lat * Math.PI / 180));
      const an = (j.rifts || []).filter((x) => x.kind === 'rift' && x.rarity === 'rare').sort((a, b) => d0(a) - d0(b))[0];
      if (an && d0(an) > 30) { await note(pg, '🚶 ค่อย ๆ เดินเข้าไปหามัน'); const st = HERE; await sleep(1500); rec.cut(); await walk(ctx, st, back(an, 8, 200), 2.6); await sleep(1500); rec.go(); await note(pg, ''); }
      if (await pg.isVisible('#dt-calmbtn')) {
        await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 }).catch(() => {});
        await tap(pg, '#dt-calmbtn'); await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 15000 }).catch(() => {});
        if (await pg.evaluate(() => !!window.__dtCalm)) await calmCut(pg, rec, 0.92);
      }
    });
  }
  // 4) ร่องรอยโบราณ + ไข่: สแกน (เรดาร์ถอดรหัส) → ได้ไข่ → ใส่ตู้ฟัก → เดินแล้วฟัก
  await scene('04-traces-eggs', 'สแกนร่องรอยโบราณ\nได้ไข่ไดโนเสาร์มาฟัก', 'วัด พิพิธภัณฑ์ อนุสาวรีย์ ใกล้บ้านคุณ', { geo: { lat: KK.lat - 0.0003, lng: KK.lng - 0.0002 } }, async (pg, ctx) => {
    await note(pg, '✨ วัด พิพิธภัณฑ์ อนุสาวรีย์ใกล้บ้าน มีร่องรอยโบราณซ่อนอยู่'); await panel(pg, false); await cam(pg, { zoom: 18.8, pitch: 62, bearing: -30 });
    await walk(ctx, { lat: KK.lat - 0.0003, lng: KK.lng - 0.0002 }, { lat: KK.lat - 0.00004, lng: KK.lng - 0.00002 }, 2.4); await sleep(1500);
    await panel(pg, true); await sleep(700);
    await pg.waitForSelector('#dt-tracelist button[data-scan]:not([disabled])', { timeout: 30000 }); await tap(pg, '#dt-tracelist button[data-scan]:not([disabled])');
    await pg.waitForSelector('#dt-game[open] .dt-radar .mark', { timeout: 10000 }); await note(pg, '📡 แตะตอนคลื่นเรดาร์กวาดผ่านสัญลักษณ์ ถอดรหัสให้ครบ 3 ตัว');
    // tap when the sweep is on a symbol, as a player does
    await pg.evaluate(() => { const st = document.getElementById('dt-gamestage'); window.__radar = setInterval(() => { const m = document.querySelector('#dt-game .dt-radar .mark.near'); if (!m) return; const b = m.getBoundingClientRect(); st.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, pointerType: 'touch' })); }, 90); });
    await pg.waitForSelector('#dt-gamereward .dt-gcard', { timeout: 30000 }).catch(() => {}); await pg.evaluate(() => clearInterval(window.__radar)); await note(pg, '🥚 ได้ไข่ไดโนเสาร์ + อาหาร!'); await sleep(4000);
    await tap(pg, '#dt-gameclose'); await sleep(900); await note(pg, '');
    await tap(pg, '#dt-bagbtn'); await pg.waitForSelector('#dt-egglist button[data-egg]', { timeout: 10000 }); await sleep(1800);
    await tap(pg, '#dt-egglist button[data-egg]'); await note(pg, '🚶 ใส่ตู้ฟัก แล้วเดินให้ครบระยะ ไข่ก็ฟักออกมา'); await sleep(3500);
    await pg.evaluate(() => document.getElementById('dt-bag').close()); await note(pg, '');
    // the hatch screen (DEV stage preview: the walking it needs is km, not a minute)
    await pg.evaluate(() => { document.getElementById('dt-devbtn').click(); }); await sleep(800);
    await pg.evaluate(() => { const s = document.getElementById('dt-devsp'); const o = [...s.options].find((x) => /siamotyrannus|phuwiang/i.test(x.value)) || s.options[0]; s.value = o.value; document.querySelector('#dt-dev [data-pv="hatch"]').click(); });
    await sleep(9000);
  });
  // 5) รอยแยกยักษ์: เพื่อนหลายคนช่วยกันแตะ (ฉากตัวอย่างกับผู้เล่นบอท 3 คน)
  await scene('05-giant-rift', 'รอยแยกยักษ์\nรวมพลังกับเพื่อนฝึกบอส', '2–10 คน แตะตามจังหวะพร้อมกัน', { admin: true }, async (pg) => {
    await pg.evaluate(() => document.getElementById('dt-devbtn').click()); await sleep(600);
    await pg.evaluate(() => { const s = document.getElementById('dt-devsp'); const o = [...s.options].find((x) => /tyranno/i.test(x.value)) || s.options[0]; s.value = o.value; document.querySelector('#dt-dev [data-pv="raid"]').click(); });
    await pg.waitForFunction(() => !document.getElementById('dt-raidstart').hidden && !document.getElementById('dt-raidstart').disabled, null, { timeout: 20000 });
    await note(pg, '👥 รอยแยกยักษ์ ต้องช่วยกันหลายคน · มาครบแล้ว เริ่มพร้อมกัน!'); await sleep(3500); await note(pg, '');
    for (let round = 0; round < 2; round++) {
      await tap(pg, '#dt-raidstart'); if (!round) { await sleep(1500); await note(pg, '💚 แตะตามจังหวะพร้อมกัน แถบเต็มเมื่อไหร่ บอสเชื่อง'); setTimeout(() => note(pg, '').catch(() => {}), 6000); }
      await pg.evaluate(() => { const b = document.getElementById('dt-raidtap'); clearInterval(window.__rt); let last = 0; window.__rt = setInterval(() => { if (b.hidden || !b.classList.contains('beat') || performance.now() - last < 250) return; last = performance.now(); const r = b.getBoundingClientRect(); setTimeout(() => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: 'touch' })), 40); }, 30); });
      await pg.waitForFunction(() => !document.getElementById('dt-raidstart').hidden, null, { timeout: 60000 }).catch(() => {}); await sleep(4000);
    }
  });
  // 6) แต่งตัวละคร แล้วเดินบนแผนที่ + คู่หูไดโนเสาร์
  await scene('06-character', 'แต่งตัวละครของคุณ\nเดินในโลกจริงบนแผนที่ 3 มิติ', 'ชาย/หญิง ทรงผม ชุด อุปกรณ์ สีนีออน', {}, async (pg, ctx) => {
    await tap(pg, '#dt-avatarbtn'); await pg.waitForFunction(() => window.__dtAvatar, null, { timeout: 20000 }); await note(pg, '👤 แต่งตัวละครของคุณ: ชาย/หญิง ทรงผม ชุด สีนีออน'); await sleep(1500);
    for (const [k, v] of [['body', 'f'], ['hair', 'ponytail'], ['top', null], ['bottom', 'skirt'], ['gear', 'visor'], ['neon', '#ff4fb8'], ['hair', null], ['neon', '#35f2ff'], ['body', 'm'], ['gear', null]]) {
      await pg.evaluate(([kk, vv]) => { const bs = [...document.querySelectorAll(`#dt-avopts button[data-k="${kk}"]`)]; if (!bs.length) return; const b = vv ? bs.find((x) => x.getAttribute('data-v') === vv) || bs[1] : bs[(Math.floor(performance.now() / 997) % (bs.length - 1)) + 1]; b.scrollIntoView({ block: 'center' }); window.__clip.tap(b); }, [k, v]);
      await sleep(1700);
    }
    await note(pg, ''); await tap(pg, '#dt-avatarsave'); await sleep(1500); await tap(pg, '#dt-avatarclose'); await sleep(800);
    await panel(pg, false); await tap(pg, '#dt-camchar'); await sleep(2500);
    const p0 = { lat: KK.lat - 0.0008, lng: KK.lng - 0.0008 };
    await note(pg, '🚶 เดินในโลกจริง ตัวละครก็เดินตามบนแผนที่ 3 มิติ'); await walk(ctx, { lat: KK.lat, lng: KK.lng }, p0, 1.6); await note(pg, '');
    await cam(pg, { bearing: 160, duration: 5000 }); await sleep(5000);
  });
  // 7) ภารกิจรายวัน + เลเวลอัป (ลำแสงขึ้นฟ้า) + เช็กอิน
  await scene('07-level-missions', 'ภารกิจรายวัน · เลเวลอัป\nลำแสงพุ่งขึ้นฟ้า', 'ทุกวันมีภารกิจใหม่ · ของรางวัลทุกเลเวล', { admin: true }, async (pg) => {
    await tap(pg, '#dt-missbtn'); await pg.waitForSelector('#dt-miss[open]', { timeout: 10000 }).catch(() => {}); await note(pg, '🎯 ภารกิจใหม่ทุกวัน: เดิน · ฝึกไดโนเสาร์ · สแกนร่องรอย'); await sleep(5000);
    await pg.evaluate(() => { const d = document.getElementById('dt-miss'); if (d && d.open) d.close(); }); await note(pg, '');
    await panel(pg, false); await cam(pg, { zoom: 19.6, pitch: 55, bearing: 20 }); await sleep(3000);
    await pg.evaluate(() => document.getElementById('dt-devbtn').click()); await sleep(500); await note(pg, '🎉 เลเวลอัป! ลำแสงพุ่งจากตัวคุณขึ้นฟ้า พร้อมของรางวัล');
    for (let i = 0; i < 4; i++) { await pg.evaluate(() => document.querySelector('#dt-dev [data-pv="level"]').click()); await sleep(800); await cam(pg, { bearing: 20 + (i + 1) * 60, pitch: 50 + (i % 2) * 15, duration: 4000 }); await sleep(6500); if (i === 1) await note(pg, ''); }
  });
  // 8) เริ่มเล่นครั้งแรก: ยินยอม → สอนเล่น → ตัวแรกในไม่ถึงนาที
  await scene('08-first-minute', 'เล่นครั้งแรก\nได้ไดโนเสาร์ตัวแรกในนาทีเดียว', 'มีสอนเล่นทีละขั้น', { tut: true, noConsent: true, before: async (pg) => { await pg.waitForSelector('#dt-consent[open]', { timeout: BOOT }); } }, async (pg) => {
    await note(pg, '✅ เข้าเกมครั้งแรก: เลือกช่วงอายุ แล้วเริ่มเลย'); await sleep(1500);
    await tap(pg, '#dt-consent [data-age="20p"]'); await sleep(1300); await tap(pg, '#dt-locok'); await sleep(1300);
    await tap(pg, '#dt-consentok'); await sleep(800); await note(pg, '🏅 1,000 คนแรกได้เหรียญแทร็กเกอร์ผู้บุกเบิก'); setTimeout(() => note(pg, '🦖 ตัวแรกโผล่ข้างตัวคุณทันที ไม่ต้องเดินไกล').catch(() => {}), 4500); setTimeout(() => note(pg, '').catch(() => {}), 10000);
    // the coach marks show the way; follow them
    const t1 = Date.now();
    while (Date.now() - t1 < 40000) {
      const s = await pg.evaluate(() => { const hl = document.querySelector('.coach-hl:not([hidden])'); const res = document.getElementById('dt-calmresult'); if (window.__dtCalm && !window.__clipCalm) { window.__clipCalm = 1; return 'calm'; } if (res && /ฝึกสำเร็จแล้ว/.test(res.textContent)) return 'done'; if (hl && hl.offsetParent) { window.__clip.tap(hl); return 'tap'; } const n = document.querySelector('#dt-coach .dt-btn, #dt-coachnext'); if (n && n.offsetParent) { window.__clip.tap(n); return 'next'; } return ''; });
      if (process.env.CLIP_DEBUG) console.log('first-minute', s, await pg.evaluate(() => [document.getElementById('dt-coachstep').textContent, !document.getElementById('dt-coach').hidden, (document.querySelector('.coach-hl') || {}).id || (document.querySelector('.coach-hl') || {}).className, document.getElementById('dt-calmbtn').disabled, document.getElementById('dt-calmbtn').textContent, (document.getElementById('dt-rift') || {}).hidden, document.getElementById('dt-msg').textContent.slice(0, 80), (document.getElementById('dt-rleft') || {}).textContent, (document.getElementById('dt-pos') || {}).textContent, document.getElementById('dt-rdist').textContent, document.getElementById('dt-rhint').textContent]));
      if (s === 'calm') await playCalm(pg, 0.95); if (s === 'done') break; await sleep(s === 'tap' || s === 'next' ? 2200 : 600);
    }
    await sleep(3500); await tap(pg, '#dt-calmclose'); await sleep(1200);
    await note(pg, '🦕 เปิดสวนไดโน จบการสอน รับของขวัญ'); await tap(pg, '#dt-dexbtn'); await sleep(5000);
    await pg.evaluate(() => { const d = document.getElementById('dt-dex'); if (d && d.open) d.close(); }); await note(pg, ''); await panel(pg, false); await cam(pg, { zoom: 19.2, pitch: 64, bearing: 60, duration: 4000 }); await sleep(5000);
  });
  // 9) AR: the camera is a test picture in Chromium → AR is filmed on a real phone (docs/HANDOVER.md 0k #dino-ar-test), not here

  writeFileSync(join(DIR, 'clips.json'), JSON.stringify(made, null, 1));
  console.log(`clips made: ${made.length} → ${DIR}`);
}
