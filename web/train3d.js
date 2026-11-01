/* DinoTrak — เวทีฝึกไดโน 3 มิติ (DT-183 · Kelvin 1 พ.ย. 2569 "มินิเกมส์ฝึกไดโน ตอนเจอไดโนให้แต่ละ(ด่าน)เป็นเกมส์ 3D ที่มีแอฟเฟคยิ่งใหญ่อลังการ
   ตื่นเต้นเร้าใจ ภาพสวยงามเหมือนเกมส์ใน Roblox")
   ฉาก 3 มิติเต็มจอหลังปุ่มเกม (หัวใจ / เป้า / กดค้าง / ปัด อยู่บนชั้น HTML เหมือนเดิม — เซิร์ฟเวอร์ตัดสินจากเวลาแตะเท่านั้น ฉากนี้แค่สวยงาม)
   · ฉาก: ฟ้าไล่สีเปลี่ยนตามด่าน · รอยแยกเวลาหมุนวนหลังตัว · แท่นหินกลางลานมีวงแหวนรูนเต้นตามจังหวะ · หิน ต้นไม้ คริสตัลลอย หิ่งห้อย
   · เอฟเฟกต์: แตะโดน = ลูกพลังพุ่งเข้าตัว + ประกายแตก + คลื่นวงแหวน (PERFECT ใหญ่กว่า) · คอมโบทุก 5 = ลำแสง · พลาด = คลื่นแดง ฝุ่น กล้องสั่น
     ด่านใหม่ = กล้องโฉบ ฟ้าผ่า รอยแยกพลุ่ง · ฝึกสำเร็จ = พลุ หัวใจลอย ลำแสงสายรุ้ง กล้องหมุนรอบ · ไม่สำเร็จ = มันวิ่งกลับเข้ารอยแยก
   · ประหยัดแบต / เครื่องเล็ก (opts.low) = อนุภาคน้อยลง ไม่มีหิ่งห้อย ความละเอียด 1x · ~30 fps
   stage(canvas, speciesId, opts) → { mood, beat, hit(perfect, combo), miss, phase(k, n, color), clear(k), win, lose, pet, flee, stop, resize }
   ใช้ Dino3D (build / animate / setMood / pet / lights) ตัวเดียวกับบนแผนที่ · ต้องโหลด three.js แล้ว (DinoWorld.three()) */
window.DinoTrain3D = (function () {
  'use strict';
  var T = null, TEX = {};
  var SKY = [ // ฟ้าแต่ละด่าน: บน กลาง ขอบฟ้า (ด่าน 1 พลบค่ำม่วงส้ม → พายุแดง → น้ำเงินไฟฟ้า → ทอง → มรกต)
    ['#24124f', '#8a3fb8', '#ffb06a'], ['#1d0b2b', '#7a1f4d', '#ff6a4f'], ['#081a3f', '#1f5fb8', '#79f2ff'], ['#2a1600', '#a3530f', '#ffd36b'], ['#062a22', '#147a5f', '#9dffb8'], ['#25082f', '#b0287a', '#ff9de0']
  ];
  var WIN_SKY = ['#3a2a6b', '#d65fb0', '#ffc77a'];
  function col(c) { return new T.Color(c); }
  function canvasTex(draw, n) {
    var c = document.createElement('canvas'); c.width = c.height = n || 64; draw(c.getContext('2d'), c.width);
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function textures() {
    if (TEX.glow) return;
    TEX.glow = canvasTex(function (g, n) { var r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
    TEX.star = canvasTex(function (g, n) {
      g.translate(n / 2, n / 2); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = n * 0.12; g.beginPath();
      for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? n * 0.17 : n * 0.42; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
    });
    TEX.heart = canvasTex(function (g, n) {
      g.translate(n / 2, n / 2 + n * 0.06); g.scale(n / 64, n / 64); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6; g.beginPath();
      g.moveTo(0, 18); g.bezierCurveTo(-30, -2, -18, -26, 0, -12); g.bezierCurveTo(18, -26, 30, -2, 0, 18); g.fill();
    });
    TEX.beam = canvasTex(function (g, n) { var r = g.createLinearGradient(0, 0, n, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); var v = g.createLinearGradient(0, 0, 0, n); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.75, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, n, n); });
  }
  // ฟ้าไล่สี 3 ชั้น (ทรงกลมด้านใน)
  function skyDome(radius) {
    var m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: col(SKY[0][0]) }, mid: { value: col(SKY[0][1]) }, bot: { value: col(SKY[0][2]) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.75, h)) : mix(bot, mid, smoothstep(-0.05, 0.18, h)); gl_FragColor = vec4(c, 1.0); }'
    });
    return new T.Mesh(new T.SphereGeometry(radius, 32, 16), m);
  }
  // รอยแยกเวลา: จานหมุนวน (shader) + วงแหวนเรืองแสง
  function portal(size) {
    var g = new T.Group();
    var disc = new T.Mesh(new T.CircleGeometry(size, 64), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { time: { value: 0 }, a: { value: col('#7a3cff') }, b: { value: col('#35f2ff') }, power: { value: 1 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float time; uniform vec3 a; uniform vec3 b; uniform float power; varying vec2 vU; void main(){ float r = length(vU) * 2.0; float ang = atan(vU.y, vU.x); float sw = sin(ang * 5.0 + r * 9.0 - time * 3.2) * 0.5 + 0.5; float core = smoothstep(1.0, 0.0, r); vec3 c = mix(a, b, sw) * (0.55 + core * 1.1) * power; float alpha = smoothstep(1.0, 0.82, r) * (0.55 + sw * 0.45); gl_FragColor = vec4(c, alpha); }'
    }));
    g.add(disc);
    var ring = new T.Mesh(new T.TorusGeometry(size, size * 0.07, 12, 72), new T.MeshBasicMaterial({ color: '#c9a2ff', transparent: true, opacity: 0.95, blending: T.AdditiveBlending }));
    g.add(ring);
    var halo = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: '#9a6bff', transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(size * 3.4); g.add(halo);
    g.userData = { disc: disc, ring: ring, halo: halo };
    return g;
  }
  // อนุภาค: ชุดจุดเดียวต่อพื้นผิว (glow / star / heart) · เก็บล่วงหน้า ไม่สร้างของใหม่ระหว่างเล่น
  function pool(tex, max) {
    var geo = new T.BufferGeometry(), pos = new Float32Array(max * 3), rgba = new Float32Array(max * 4), size = new Float32Array(max);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('rgba', new T.BufferAttribute(rgba, 4)); geo.setAttribute('size', new T.BufferAttribute(size, 1));
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { map: { value: tex }, scale: { value: 300 } },
      vertexShader: 'attribute vec4 rgba; attribute float size; uniform float scale; varying vec4 vC; void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb * t.rgb, t.a * vC.a); if (gl_FragColor.a < 0.01) discard; }'
    });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false;
    var P = [], free = [];
    for (var i = 0; i < max; i++) { P.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: 0, s1: 0, r: 1, gc: 1, b: 1, spin: 0 }); free.push(i); size[i] = 0; }
    return {
      obj: pts, mat: mat,
      spawn: function (o) {
        var i = free.pop(); if (i == null) return; var p = P[i];
        p.life = p.max = o.life || 1; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.g = o.g || 0; p.drag = o.drag || 0;
        p.s0 = o.size || 0.3; p.s1 = o.end != null ? o.end : 0; var c = o.color; p.r = c.r; p.gc = c.g; p.b = c.b;
      },
      step: function (dt) {
        for (var i = 0; i < max; i++) {
          var p = P[i]; if (p.life <= 0) { size[i] = 0; continue; }
          p.life -= dt; if (p.life <= 0) { size[i] = 0; free.push(i); continue; }
          var k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          var u = 1 - p.life / p.max; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
          size[i] = p.s0 + (p.s1 - p.s0) * u; var a = u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88;
          rgba[i * 4] = p.r; rgba[i * 4 + 1] = p.gc; rgba[i * 4 + 2] = p.b; rgba[i * 4 + 3] = Math.max(0, a);
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.rgba.needsUpdate = true; geo.attributes.size.needsUpdate = true;
      },
      clear: function () { for (var i = 0; i < max; i++) { if (P[i].life > 0) { P[i].life = 0; free.push(i); } size[i] = 0; } geo.attributes.size.needsUpdate = true; }
    };
  }

  function stage(canvas, id, opts) {
    T = window.THREE; opts = opts || {}; textures();
    var low = !!opts.low, D = window.Dino3D, touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    // DT-185 (Kelvin 1 พ.ย. "เวลาฝึกสัตว์เครื่องกระตุกและหน่วง"): ฉากเต็มจอที่ 2–3x บนมือถือหนักเกิน → ไม่เกิน 1.25x · มือถือไม่ลบรอยหยัก + ตัวแบบเบา
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: !low && !touch, alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(low ? 1 : 1.25, window.devicePixelRatio || 1));
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.05, 220);
    D.lights(scene); // ไฟเดียวกับตัวบนแผนที่ (สีตัวตรงกัน)
    var rim = new T.DirectionalLight('#ff9de0', 0.28); rim.position.set(-3, 4, -6); scene.add(rim);
    var flashL = new T.PointLight('#ffffff', 0, 14); scene.add(flashL);
    scene.fog = new T.Fog(SKY[0][1], 16, 70);
    var sky = skyDome(110); scene.add(sky);
    var skyNow = SKY[0].map(col), skyTo = SKY[0].map(col);

    // ตัวไดโนเสาร์ (ยาวราว 2.4 ม. เหมือนเวทีเล็ก · รายละเอียดเต็ม)
    var obj = D.build(id, 2.4, { show: true, hq: !low && !touch }); scene.add(obj); var U = obj.userData;
    if (opts.mood) D.setMood(obj, opts.mood);
    if (opts.onEvent) D.on(obj, opts.onEvent);
    var fit = Math.max(U.size.x, U.size.y, U.size.z), H = U.size.y, S0 = obj.scale.x; // S0 = ขนาดที่ build ตั้งไว้ (ย่อตอนหนีต้องคูณจากค่านี้)

    // ลานฝึก: พื้นหญ้ากว้าง · แท่นหิน · วงแหวนรูน (สีตามด่าน) เต้นตามจังหวะ
    var ground = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshLambertMaterial({ color: '#4f8f5a' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
    var plat = new T.Mesh(new T.CylinderGeometry(fit * 1.15, fit * 1.3, 0.22, 40), new T.MeshLambertMaterial({ color: '#4d4a6e' })); plat.position.y = -0.125; // ยอดแท่นต่ำกว่าเงาตัว 1.5 ซม. (กันลายกระพริบ) scene.add(plat);
    var rune = new T.Mesh(new T.RingGeometry(fit * 0.95, fit * 1.08, 64), new T.MeshBasicMaterial({ color: '#35f2ff', transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.012; scene.add(rune);
    var rune2 = new T.Mesh(new T.RingGeometry(fit * 0.55, fit * 0.6, 6), rune.material.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.y = 0.013; rune2.material.opacity = 0.45; scene.add(rune2);

    // รอยแยกเวลาหลังตัว
    var gate = portal(fit * 0.95); gate.position.set(0, fit * 0.95, -fit * 2.3); scene.add(gate);

    // ของประดับรอบลาน (หิน ต้นไม้แบบบล็อก ๆ คริสตัลลอย) — สุ่มจากชื่อสายพันธุ์ให้ฉากเดิมทุกครั้ง
    var seed = 0; for (var si = 0; si < id.length; si++) seed = (seed * 31 + id.charCodeAt(si)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var deco = new T.Group(); scene.add(deco);
    var rockM = new T.MeshLambertMaterial({ color: '#7d7891', flatShading: true }), leafM = new T.MeshLambertMaterial({ color: '#2f9e5b', flatShading: true }), leaf2 = new T.MeshLambertMaterial({ color: '#57c26f', flatShading: true }), trunkM = new T.MeshLambertMaterial({ color: '#7a4f2e' });
    for (var i = 0; i < (low ? 8 : 16); i++) {
      var a = rnd() * Math.PI * 2, d = fit * (2.4 + rnd() * 5), rk = new T.Mesh(new T.DodecahedronGeometry(fit * (0.12 + rnd() * 0.28), 0), rockM);
      rk.position.set(Math.cos(a) * d, fit * 0.05, Math.sin(a) * d); rk.rotation.set(rnd() * 3, rnd() * 3, 0); deco.add(rk);
    }
    for (i = 0; i < (low ? 6 : 12); i++) {
      a = rnd() * Math.PI * 2; d = fit * (4 + rnd() * 7); var tr = new T.Group(), hh = fit * (0.9 + rnd() * 1.2);
      var trunk = new T.Mesh(new T.CylinderGeometry(hh * 0.05, hh * 0.07, hh * 0.35, 6), trunkM); trunk.position.y = hh * 0.17; tr.add(trunk);
      for (var lv = 0; lv < 3; lv++) { var cn = new T.Mesh(new T.ConeGeometry(hh * (0.32 - lv * 0.07), hh * 0.38, 7), lv % 2 ? leaf2 : leafM); cn.position.y = hh * (0.42 + lv * 0.2); tr.add(cn); }
      tr.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); deco.add(tr);
    }
    var crystals = []; // ลอยเหนือหัว รอบแท่น (ไม่ผ่านระหว่างกล้องกับตัว)
    for (i = 0; i < 6; i++) {
      a = i / 6 * Math.PI * 2 + 0.4; var cr = new T.Mesh(new T.OctahedronGeometry(fit * 0.11, 0), new T.MeshBasicMaterial({ color: ['#7af7ff', '#ff8be0', '#ffe27a'][i % 3], transparent: true, opacity: 0.92 }));
      var cg = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: cr.material.color, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false })); cg.scale.setScalar(fit * 0.32); cr.add(cg);
      cr.userData = { a: a, d: fit * 1.35, y: H + fit * (0.35 + (i % 3) * 0.2), ph: i * 1.3 }; scene.add(cr); crystals.push(cr);
    }

    // อนุภาค + คลื่นวงแหวน + ลำแสง
    var glow = pool(TEX.glow, low ? 140 : 420), stars = pool(TEX.star, low ? 50 : 140), hearts = pool(TEX.heart, low ? 30 : 80);
    [glow, stars, hearts].forEach(function (p) { scene.add(p.obj); });
    var waves = [];
    for (i = 0; i < 6; i++) { var w = new T.Mesh(new T.RingGeometry(0.86, 1, 64), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); w.rotation.x = -Math.PI / 2; w.position.y = 0.03; w.visible = false; w.userData = { t: 0, max: 1, from: 0.2, to: 3 }; scene.add(w); waves.push(w); }
    var beams = [];
    for (i = 0; i < 8; i++) { var bm = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 16, 1, true), new T.MeshBasicMaterial({ map: TEX.beam, color: '#fff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); bm.visible = false; bm.userData = { t: 0, max: 1 }; scene.add(bm); beams.push(bm); }
    var orbs = [];
    for (i = 0; i < 6; i++) { var ob = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: '#fff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); ob.visible = false; ob.userData = { t: 0, max: 0.28, from: new T.Vector3(), to: new T.Vector3(), c: null, big: false }; scene.add(ob); orbs.push(ob); }
    var flies = null;
    if (!low) { for (i = 0; i < 40; i++) glow.spawn({ x: (rnd() - 0.5) * fit * 9, y: fit * (0.2 + rnd() * 1.4), z: (rnd() - 0.5) * fit * 9, vx: (rnd() - 0.5) * 0.2, vy: (rnd() - 0.5) * 0.1, vz: (rnd() - 0.5) * 0.2, life: 3 + rnd() * 5, size: fit * 0.08, end: fit * 0.08, color: col('#fff6a8') }); flies = 1; }

    // จุดกลางอก (ที่ลูกพลังพุ่งเข้า)
    var chest = new T.Vector3(0, H * 0.55, 0), tmp = new T.Vector3();
    function burst(at, color, n, speed, pz, kind) {
      var c = col(color), P = kind === 'star' ? stars : kind === 'heart' ? hearts : glow;
      for (var k = 0; k < n; k++) {
        var th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), v = speed * (0.4 + Math.random() * 0.8);
        P.spawn({ x: at.x, y: at.y, z: at.z, vx: Math.sin(ph) * Math.cos(th) * v, vy: Math.cos(ph) * v * 0.8 + speed * 0.25, vz: Math.sin(ph) * Math.sin(th) * v, g: speed * 0.9, drag: 1.6, life: 0.6 + Math.random() * 0.7, size: pz * (0.7 + Math.random() * 0.6), end: 0, color: c });
      }
    }
    function wave(color, to, life, y) { var w = waves.filter(function (x) { return !x.visible; })[0] || waves[0]; w.visible = true; w.material.color.set(color); w.userData.t = 0; w.userData.max = life || 0.7; w.userData.from = fit * 0.3; w.userData.to = to || fit * 2.6; w.position.y = y || 0.03; }
    // ลำแสง: เสาแสง 4 ต้นรอบขอบแท่น (ไม่ครอบตัว — ครอบแล้วตัวขาวโพลน)
    var beamA = 0;
    function beam(color, rad, life) {
      beamA += 0.4;
      for (var k = 0; k < 4; k++) {
        var b = beams.filter(function (x) { return !x.visible; })[0]; if (!b) return; var a = beamA + k * Math.PI / 2;
        b.visible = true; b.material.color.set(color); b.position.set(Math.cos(a) * fit * 1.2, 0, Math.sin(a) * fit * 1.2); b.userData = { t: -k * 0.06, max: life || 1.1, rad: (rad || fit * 0.45) * 0.3 };
      }
    }
    function orb(color, big) {
      var o = orbs.filter(function (x) { return !x.visible; })[0]; if (!o) return;
      cam.updateMatrixWorld(); o.userData.from.set((Math.random() - 0.5) * 0.6, -0.55, -1.2).applyMatrix4(cam.matrixWorld); o.userData.to.copy(chest).lerp(cam.position, 0.3); // ระเบิดตรงหน้าตัว ไม่ทับทั้งตัว
      o.material.color.set(color); o.visible = true; o.userData.t = 0; o.userData.c = color; o.userData.big = big;
    }
    var shake = 0, punch = 0, flash = 0, flashC = col('#fff'), surge = 0, beatK = 0, runeC = col('#35f2ff');

    // กล้อง: วนรอบช้า ๆ · ด่านใหม่ = โฉบจากมุมสูงไกลเข้ามา · ชนะ = หมุนรอบเร็วขึ้นและยกสูง
    var yaw = 0.35, yawV = 0.08, swoop = 0, winT = 0, loseT = 0, R = fit * 1.8;
    function place(dt) {
      yaw += dt * yawV * (winT ? 4 : 1);
      var s = swoop > 0 ? swoop * swoop : 0, rr = R * (1 + s * 1.6 + (winT ? Math.min(1, winT / 2) * 0.25 : 0)), hy = H * 0.9 + fit * 0.35 + s * fit * 2.2 + (winT ? Math.min(1, winT / 2) * fit * 0.8 : 0);
      cam.position.set(Math.sin(yaw) * rr, hy, Math.cos(yaw) * rr);
      tmp.set(0, H * 0.45 - fit * 0.42, 0); cam.lookAt(tmp); // มองต่ำกว่าตัว → ตัวอยู่ครึ่งบนของจอ (ปุ่มเกมอยู่ครึ่งล่าง)
      if (shake > 0.001) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; }
      var f = baseFov * (1 - punch * 0.15); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    }
    // DT-187 (Kelvin 1 พ.ย. ภาพหน้าจอมือถือจอยาว "ปรับไดโน ไม่ให้ล้นจอ"): มุมกล้องแนวตั้งคงที่ 40° ทำให้จอแคบเห็นกว้างแค่ ~15° ตัวยาวล้นซ้ายขวา
    // → ขยายมุมแนวตั้งตามสัดส่วนจอจนความยาวทั้งตัว (fit) กินไม่เกิน ~85% ของความกว้าง (จอนอน 50°: หัวไม่ชนแถบชื่อด้านบน) · ไม่ถอยกล้อง (ข้างหลังมีหิน/ต้นไม้บัง)
    var baseFov = 40, HALF_W = 1 / (2 * 0.85 * 1.8); // tan(ครึ่งมุมแนวนอน) ที่ต้องการ ณ ระยะกล้อง R = fit × 1.8
    function size() {
      var w = canvas.clientWidth || 360, h = canvas.clientHeight || 640, a = w / h; r.setSize(w, h, false); cam.aspect = a;
      baseFov = Math.min(88, Math.max(50, 2 * Math.atan(HALF_W / a) * 180 / Math.PI)); cam.fov = baseFov; cam.updateProjectionMatrix();
      glow.mat.uniforms.scale.value = stars.mat.uniforms.scale.value = hearts.mat.uniforms.scale.value = h * 0.62 * Math.tan(20 * Math.PI / 180) / Math.tan(baseFov * Math.PI / 360); // อนุภาคขนาดเท่าเดิมเมื่อเทียบกับตัว
    }
    function draw() { if (window.Toon && Toon.render) Toon.render(r, scene, cam); else r.render(scene, cam); } // เส้นขอบ/เฉดการ์ตูนต้องผ่าน Toon.render (ตั้งค่าความสูงจอ) เหมือนเวทีเล็ก
    var live = true, last = performance.now(), t0 = last, slow = 0, nFrames = 0;
    function frame(now) {
      if (!live) return;
      if (now - last < 30) { requestAnimationFrame(frame); return; }
      var dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      // ปรับคุณภาพเอง: เฟรมช้ากว่า ~45 ms ติดกัน 20 เฟรม = ความละเอียด 1x + ไม่มีหิ่งห้อย (ปุ่มเกมต้องไม่หน่วง)
      if (!low) { slow = dt > 0.045 ? slow + 1 : Math.max(0, slow - 1); if (slow > 20) { low = true; api.low = true; flies = null; r.setPixelRatio(1); size(); } }
      // ฟ้าเปลี่ยนสีนุ่ม ๆ
      for (var k = 0; k < 3; k++) skyNow[k].lerp(skyTo[k], 1 - Math.exp(-dt * 1.5));
      sky.material.uniforms.top.value.copy(skyNow[0]); sky.material.uniforms.mid.value.copy(skyNow[1]); sky.material.uniforms.bot.value.copy(skyNow[2]); scene.fog.color.copy(skyNow[1]);
      // รอยแยก
      var gu = gate.userData; gu.disc.material.uniforms.time.value = t; surge *= Math.exp(-dt * 2.2); beatK *= Math.exp(-dt * 7);
      gu.disc.material.uniforms.power.value = 1 + surge * 1.6 + beatK * 0.25; gate.scale.setScalar(1 + surge * 0.35 + beatK * 0.05); gu.ring.rotation.z = t * 0.6; gu.halo.material.opacity = 0.3 + surge * 0.5;
      if (loseT) { loseT += dt; var q = Math.min(1, loseT / 1.4); obj.position.z = -fit * 2.3 * q; obj.scale.setScalar(S0 * Math.max(0.01, 1 - q * 0.9)); }
      // รูนเต้นตามจังหวะ
      rune.material.color.copy(runeC).multiplyScalar(1 + beatK * 1.5); rune.scale.setScalar(1 + beatK * 0.06); rune.material.opacity = 0.45 + beatK * 0.5; rune2.rotation.z = t * 0.4; rune2.material.color.copy(runeC);
      crystals.forEach(function (c) { var u = c.userData; c.position.set(Math.cos(u.a + t * 0.25) * u.d, u.y + Math.sin(t * 1.6 + u.ph) * fit * 0.06, Math.sin(u.a + t * 0.25) * u.d); c.rotation.y = t * 1.4 + u.ph; });
      // ลูกพลัง
      orbs.forEach(function (o) { if (!o.visible) return; var u = o.userData; u.t += dt; var e = Math.min(1, u.t / u.max); o.position.lerpVectors(u.from, u.to, e * e * (3 - 2 * e)); o.position.y += Math.sin(e * Math.PI) * fit * 0.25; o.material.opacity = 1; o.scale.setScalar(fit * (u.big ? 0.3 : 0.22) * (0.6 + e * 0.6));
        if (u.t >= u.max) { o.visible = false; burst(u.to, u.c, u.big ? 22 : 12, fit * (u.big ? 2.6 : 1.8), fit * (u.big ? 0.2 : 0.15)); burst(u.to, u.c, u.big ? 8 : 4, fit * 2.2, fit * 0.16, 'star'); wave(u.c, fit * (u.big ? 3.2 : 2.2), u.big ? 0.8 : 0.6); flash = Math.max(flash, u.big ? 1 : 0.55); flashC.set(u.c); punch = Math.max(punch, u.big ? 1 : 0.5); } });
      waves.forEach(function (w) { if (!w.visible) return; var u = w.userData; u.t += dt; var e = Math.min(1, u.t / u.max); w.scale.setScalar(u.from + (u.to - u.from) * (1 - Math.pow(1 - e, 3))); w.material.opacity = (1 - e) * 0.95; if (e >= 1) w.visible = false; });
      beams.forEach(function (b) { if (!b.visible) return; var u = b.userData; u.t += dt; var e = Math.max(0, Math.min(1, u.t / u.max)); b.scale.set(u.rad * (1 + e * 0.6), fit * 6 * Math.min(1, e * 4), u.rad * (1 + e * 0.6)); b.position.y = b.scale.y / 2; b.material.opacity = (e < 0.15 ? e / 0.15 : 1 - (e - 0.15) / 0.85) * 0.6; b.rotation.y += dt * 2; if (e >= 1) b.visible = false; });
      // หิ่งห้อยเกิดใหม่เรื่อย ๆ
      if (flies && Math.random() < dt * 8) glow.spawn({ x: (Math.random() - 0.5) * fit * 9, y: fit * (0.2 + Math.random() * 1.4), z: (Math.random() - 0.5) * fit * 9, vx: (Math.random() - 0.5) * 0.2, vy: 0.05, vz: (Math.random() - 0.5) * 0.2, life: 3 + Math.random() * 4, size: fit * 0.08, end: fit * 0.06, color: col('#fff6a8') });
      glow.step(dt); stars.step(dt); hearts.step(dt);
      // แสงวาบแค่แต้มสี (แรงกว่านี้ตัวการ์ตูนขาวโพลน)
      flash *= Math.exp(-dt * 6); flashL.intensity = Math.min(1, flash) * 0.55; flashL.color.copy(flashC); flashL.position.set(0, H * 0.9, fit * 0.6);
      shake *= Math.exp(-dt * 7); punch *= Math.exp(-dt * 5); if (swoop > 0) swoop = Math.max(0, swoop - dt / 1.6); if (winT) winT += dt;
      place(dt);
      if (U.lookAt !== null) { obj.updateMatrixWorld(true); U.lookAt = U.lookAt || new T.Vector3(); U.lookAt.copy(cam.position); obj.worldToLocal(U.lookAt); }
      D.animate(obj, dt, t, loseT ? U.len * 1.2 : 0);
      draw(); nFrames++; requestAnimationFrame(frame);
    }
    function onResize() { size(); }
    window.addEventListener('resize', onResize);
    size(); place(0);
    // DT-185: คอมไพล์ shader ของเอฟเฟกต์ทุกตัวตอนนี้ (ซ่อนอยู่ = เดิมคอมไพล์ตอนแตะโดนครั้งแรก/คอมโบแรก → ค้างครึ่งวินาทีกลางเกม)
    var hidden = orbs.concat(waves, beams); hidden.forEach(function (x) { x.visible = true; }); try { r.compile(scene, cam); } catch (e) {} draw(); hidden.forEach(function (x) { x.visible = false; });
    draw(); requestAnimationFrame(frame); // วาดครั้งแรกทันที = คอมไพล์ shader ก่อนเริ่มจังหวะ

    var api = {
      obj: obj, low: low,
      mood: function (m) { D.setMood(obj, m); },
      beat: function () { beatK = 1; },
      hit: function (perfect, combo) {
        orb(perfect ? '#ffe680' : '#7cf2ff', perfect);
        if (combo && combo % 5 === 0) { beam(combo % 10 === 0 ? '#ffc94d' : '#7cf2ff', fit * (combo % 10 === 0 ? 0.6 : 0.42), 1.2); surge = Math.max(surge, 0.6); }
      },
      miss: function () { wave('#ff4a5a', fit * 2.8, 0.55); burst(tmp.set(0, 0.1, 0), '#c98a5a', low ? 8 : 18, fit * 1.4, fit * 0.3); shake = Math.max(shake, fit * 0.06); flash = 0.8; flashC.set('#ff4a5a'); },
      phase: function (k, n, color) {
        var p = SKY[k % SKY.length]; skyTo = p.map(col); runeC.set(color || '#35f2ff'); swoop = k ? 1 : 0.7; surge = 1;
        flash = 1.2; flashC.set('#ffffff'); wave(color || '#35f2ff', fit * 4, 1.1); burst(tmp.copy(gate.position), color || '#c9a2ff', low ? 14 : 36, fit * 2.4, fit * 0.3);
        if (k) shake = Math.max(shake, fit * 0.05);
      },
      clear: function () { burst(tmp.set(0, H * 1.2, 0), '#ffe27a', low ? 10 : 26, fit * 2.4, fit * 0.24, 'star'); beam('#9dffb8', fit * 0.5, 1.0); },
      win: function () {
        D.setMood(obj, 'tame'); D.pet(obj); winT = 0.001; skyTo = WIN_SKY.map(col); runeC.set('#ffe27a'); // ไม่มีเสาแสงตอนชนะ: มันเอาหน้ามาซบกล้อง (nuzzle) เสาแสงจะทับหน้า
        var colors = ['#ff6bd6', '#ffe27a', '#7cf2ff', '#9dffb8', '#c9a2ff'], k = 0; // พลุอยู่หลังตัว บนฟ้า (เล็ก ไม่บังตัว)
        (function fire() { if (!live || k >= (low ? 3 : 6)) return; var at = new T.Vector3((Math.random() - 0.5) * fit * 5, H + fit * (1.6 + Math.random() * 1.2), -fit * (2 + Math.random() * 1.5)); burst(at, colors[k % colors.length], low ? 14 : 30, fit * 2.6, fit * 0.14); burst(at, colors[(k + 2) % colors.length], low ? 4 : 10, fit * 2, fit * 0.13, 'star'); flash = 0.6; flashC.set(colors[k % colors.length]); k++; setTimeout(fire, 380); })();
        for (var i = 0; i < (low ? 10 : 26); i++) hearts.spawn({ x: (Math.random() - 0.5) * fit, y: H * 0.8, z: (Math.random() - 0.5) * fit, vx: (Math.random() - 0.5) * fit * 0.6, vy: fit * (0.6 + Math.random() * 0.8), vz: (Math.random() - 0.5) * fit * 0.6, g: -fit * 0.1, drag: 0.6, life: 1.6 + Math.random() * 1.2, size: fit * 0.17, end: fit * 0.07, color: col(['#ff6bb0', '#ff9de0', '#ffd0ea'][i % 3]) });
        wave('#ffe27a', fit * 4.5, 1.4);
      },
      lose: function () { D.setMood(obj, 'rampage'); U.lookAt = null; loseT = 0.001; obj.rotation.y = Math.PI; surge = 1.2; wave('#c9a2ff', fit * 2, 0.9, fit * 0.95); },
      pet: function () { D.pet(obj); }, flee: function () { api.lose(); },
      resize: size,
      stop: function () { live = false; window.removeEventListener('resize', onResize); [glow, stars, hearts].forEach(function (p) { p.clear(); }); try { r.dispose(); } catch (e) {} }
    };
    if (opts.test) window.__dtTrain3D = { scene: scene, obj: obj, cam: cam, fit: fit, frames: function () { return nFrames; }, pr: function () { return r.getPixelRatio(); }, fx: function () { return { orbs: orbs.filter(function (o) { return o.visible; }).length, waves: waves.filter(function (w) { return w.visible; }).length, beams: beams.filter(function (b) { return b.visible; }).length, sky: '#' + skyTo[2].getHexString(), win: !!winT, lose: !!loseT }; } };
    return api;
  }
  return { stage: stage };
})();
