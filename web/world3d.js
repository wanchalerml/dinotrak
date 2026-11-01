/* DinoTrak — โลก 3 มิติบนแผนที่จริง (Kelvin 24 ต.ค. 2569: ตัวละครและไดโนเสาร์ "ขนาดเท่าของจริง ย่อขยายแผนที่เหมือนมีคนจริงเดินอยู่บนนั้น")
   · โหลด three.js เมื่อต้องใช้เท่านั้น (unpkg เวอร์ชันตายตัว + SRI) · ปิดได้ที่ปุ่ม 🧊 3D (localStorage dino_3d) เครื่องแรงน้อยปิดไว้ก่อน
   · MapLibre custom layer ชั้นเดียว (renderer เดียว) วางทุกตัวด้วยมาตราส่วนจริง: จุดอ้างอิง = กลางจอ แล้ววางแต่ละตัวห่างจากจุดนั้นเป็นเมตร
     (MercatorCoordinate.meterInMercatorCoordinateUnits) → ซูมออกตัวเล็กลงตามจริง ซูมเข้าเห็นยืนบนถนน
   · ประหยัดแบต: วาดเฉพาะตัวที่อยู่ในระยะ ~700 ม. จากกลางจอและซูมถึงเกณฑ์ของตัวนั้น · วาดเฟรมใหม่ ~30 fps เฉพาะตอนมีตัวให้เห็นและหน้าจอเปิดอยู่
   window.DinoWorld = { three(), enabled(), toggle(), layer(map, { paused }) → { add(id, ent), get(id), remove(id), each(fn), player(fix) } }
   ent = { obj: THREE.Object3D, lng, lat, east, north (เมตรจากจุดของตัวเอง), heading (องศา จากทิศเหนือตามเข็ม), minZoom, range (ม., ค่าเริ่มต้น 700),
           px(z) + size (ขนาดบนจอตามซูม → ent.k), tick(dt, t, ent, player) } */
window.DinoWorld = (function () {
  'use strict';
  // ไฟล์เดียวกัน (SRI เดียวกัน) 2 แหล่ง: unpkg หลุด/ช้า → jsdelivr (Kelvin 30 ต.ค. ภาพหน้าจอ "ตัวละครหาย" = 3D ปิดไปเอง)
  var SRCS = ['https://unpkg.com/three@0.149.0/build/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js'], SRI = 'sha384-RRHfJ6w1mTlKUBMYT/hvnRiOzEB/vyRV3DrQOseb6oYfvaZSfdd0byS4bHps0k2R';
  var loading = null;
  function three() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (loading) return loading;
    loading = new Promise(function (ok, no) {
      (function next(i) {
        if (i >= SRCS.length) { loading = null; return no(new Error('three')); }
        var s = document.createElement('script'), t = setTimeout(function () { s.onload = s.onerror = null; s.remove(); next(i + 1); }, 20000); // ค้างเกิน 20 วิ = ลองแหล่งถัดไป
        s.src = SRCS[i]; s.integrity = SRI; s.crossOrigin = 'anonymous';
        s.onload = function () { clearTimeout(t); if (window.THREE) ok(window.THREE); else next(i + 1); };
        s.onerror = function () { clearTimeout(t); s.remove(); next(i + 1); };
        document.head.appendChild(s);
      })(0);
    });
    return loading;
  }
  // ค่าเริ่มต้น: เปิด ยกเว้นเครื่องหน่วยความจำ ≤ 2 GB หรือผู้ใช้ตั้งลดการเคลื่อนไหว
  function enabled() {
    var v = null; try { v = localStorage.getItem('dino_3d'); } catch (e) {}
    if (v === '1') return true; if (v === '0') return false;
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) return false;
    return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function toggle() { var on = !enabled(); try { localStorage.setItem('dino_3d', on ? '1' : '0'); } catch (e) {} return on; }

  var M_PER_DEG = 111320;
  function layer(map, opts) {
    var T = window.THREE, ML = window.maplibregl, ents = {}, me = null, raf = 0, last = performance.now(), paused = (opts && opts.paused) || function () { return false; };
    var L = {
      id: 'dt-world', type: 'custom', renderingMode: '3d',
      onAdd: function (m, gl) {
        this.cam = new T.Camera(); this.scene = new T.Scene();
        if (window.Dino3D) window.Dino3D.lights(this.scene); else this.scene.add(new T.HemisphereLight('#ffffff', '#7a8f6a', 1));
        this.renderer = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); this.renderer.autoClear = false;
        Object.keys(ents).forEach(function (k) { L.scene.add(ents[k].obj); });
      },
      render: function (gl, matrix) {
        var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), t = now / 1000, z = map.getZoom(), c = map.getCenter(), any = false; last = now;
        if (paused()) { if (!raf) raf = setTimeout(function wake() { raf = 0; if (paused()) raf = setTimeout(wake, 400); else map.triggerRepaint(); }, 400); return; } // DT-185: เดิมวาดแผนที่ทั้งจอทุก 0.5 วิ = กระตุกเป็นจังหวะตอนฝึกไดโน // หน้าต่างเปิดทับแผนที่อยู่: ไม่วาด 3 มิติ (ประหยัดเครื่อง)
        var cos = Math.cos(c.lat * Math.PI / 180), mpp = 78271.517 * cos / Math.pow(2, z); // เมตรต่อพิกเซล (ไทล์ 512)
        Object.keys(ents).forEach(function (k) {
          var e = ents[k], lat = e.lat + (e.north || 0) / M_PER_DEG, lng = e.lng + (e.east || 0) / (M_PER_DEG * Math.cos(e.lat * Math.PI / 180));
          var dx = (lng - c.lng) * M_PER_DEG * cos, dy = (lat - c.lat) * M_PER_DEG, far = e.range || 700, show = z >= (e.minZoom || 16) && dx * dx + dy * dy < far * far;
          e.obj.visible = show && !e.hide; if (!show) return; // hide = ซ่อนแต่ยังเดิน (ตัวเราตอนขี่ไดโนเสาร์)
          any = true;
          // ขนาดตามซูม (Kelvin 24 ต.ค. "ปรับขนาดตัวละครตามการย่อขยายแผนที่"): ent.px(z) = ความสูงบนจอเป็นพิกเซลของตัวสูง ent.size เมตร
          // ซูมออก = ขยายตัวให้ยังเห็นชัด · ซูมเข้า = ใหญ่ขึ้นตาม · ไม่เล็กกว่าขนาดจริง (e.k = เท่าของขนาดจริง)
          if (e.px) { var u = e.obj.userData; if (u.s0 == null) u.s0 = e.obj.scale.x; e.k = Math.max(1, e.px(z) * mpp / e.size); e.obj.scale.setScalar(u.s0 * e.k); }
          // เส้นขอบหมึกเฉพาะตัวที่ใหญ่พอบนจอ (≥ 70 px) — ตัวเล็กไม่ต้อง ประหยัดการวาด
          if (e.obj.userData.outlined && window.Toon) Toon.showOutline(e.obj, (e.obj.userData.len || e.size || 2) * (e.k || 1) / mpp >= 70);
          var pl = null; if (me) { var px = (me.lng - lng) * M_PER_DEG * cos, py = (me.lat - lat) * M_PER_DEG; pl = { d: Math.sqrt(px * px + py * py), bearing: (Math.atan2(px, py) * 180 / Math.PI + 360) % 360 }; }
          if (e.tick) try { e.tick(dt, t, e, pl); } catch (x) {}
          // ตำแหน่งหลัง tick (ตัวที่เดินเตร่ขยับ east/north เอง)
          lat = e.lat + (e.north || 0) / M_PER_DEG; lng = e.lng + (e.east || 0) / (M_PER_DEG * Math.cos(e.lat * Math.PI / 180));
          // แกนของโมเดล: +X = ตะวันออก, -Z = เหนือ (ดู matrix ด้านล่าง) · หันหน้า +Z → หมุน π − heading
          e.obj.position.set((lng - c.lng) * M_PER_DEG * cos, e.alt || 0, -(lat - c.lat) * M_PER_DEG);
          e.obj.rotation.y = Math.PI - (e.heading || 0) * Math.PI / 180;
        });
        if (!any) return;
        var mc = ML.MercatorCoordinate.fromLngLat([c.lng, c.lat], 0), s = mc.meterInMercatorCoordinateUnits();
        var l = new T.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new T.Vector3(s, -s, s)).multiply(new T.Matrix4().makeRotationX(Math.PI / 2));
        this.cam.projectionMatrix = new T.Matrix4().fromArray(matrix).multiply(l);
        // สไตล์การ์ตูนกลาง (toon.js): ขอบสว่างต้องรู้จุดกล้องในพิกัดฉาก · เส้นขอบหนาตามความสูงจอ · วาดเสร็จคืนค่าให้เวทีเล็ก
        var TU = window.Toon && Toon.U; if (TU) { Toon.camFromClip(this.cam.projectionMatrix, TU.uCam.value); TU.uRes.value = map.getCanvas().clientHeight || 600; }
        this.renderer.resetState(); this.renderer.render(this.scene, this.cam);
        if (TU) TU.uCam.value.set(0, 0, 0);
        if (!raf && !document.hidden) raf = setTimeout(function () { raf = 0; map.triggerRepaint(); }, z >= 18 ? 33 : 66); // ซูมออก ตัวเล็ก = 15 fps พอ (ประหยัดแบต)
      }
    };
    if (!map.getLayer('dt-world')) map.addLayer(L);
    return {
      add: function (id, ent) { if (ents[id]) this.remove(id); ents[id] = ent; if (L.scene) L.scene.add(ent.obj); map.triggerRepaint(); return ent; },
      get: function (id) { return ents[id]; },
      remove: function (id) { var e = ents[id]; if (!e) return; if (L.scene) L.scene.remove(e.obj); delete ents[id]; map.triggerRepaint(); },
      each: function (fn) { Object.keys(ents).forEach(function (k) { fn(k, ents[k]); }); },
      player: function (fix) { me = fix; },
      kick: function () { map.triggerRepaint(); },
      drop: function () { Object.keys(ents).forEach(function (k) { if (L.scene) L.scene.remove(ents[k].obj); }); ents = {}; if (map.getLayer('dt-world')) map.removeLayer('dt-world'); }
    };
  }
  return { three: three, enabled: enabled, toggle: toggle, layer: layer };
})();
