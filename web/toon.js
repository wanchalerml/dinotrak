/* DinoTrak — สไตล์ภาพการ์ตูนกลาง (Kelvin 24 ต.ค. 2569: "ขอความละเอียดเกมระบบฝีมือสตูดิโอมืออาชีพ")
   ใช้ร่วมกันใน dino3d.js / avatar.js / props3d.js ให้ทุกชิ้นดูเป็นชุดเดียวกัน
   · mat(color, opts) = MeshToonMaterial แสงเงา 3 ระดับ + ขอบสว่าง (rim light) แบบเกมการ์ตูน
     opts: { rim: 0…1 (ค่าเริ่ม 0.35), rimColor, rimVC (ขอบสว่างเป็นสีอ่อนของสีจุดยอด), gradient (grad('soft') = เงานุ่มแบบสีน้ำ), emissive, map, transparent, opacity, side }
   · outline(root, { px, color, skip(mesh) }) = เส้นขอบหมึก (เปลือกกลับด้าน ดันออกในพิกัดจอ → หนาเท่ากันทุกระยะ) ใส่เป็นลูกของแต่ละ mesh
     ข้าม mesh ที่ userData.noOutline หรือวัสดุโปร่งใส · showOutline(root, on) เปิด/ปิด (ตัวเล็กบนจอไม่ต้องมีเส้น ประหยัดเครื่อง)
   · render(renderer, scene, camera) = วาดในเวทีเล็กทั่วไป (กล้องจริง) · ชั้นแผนที่ (world3d.js) ตั้ง cam/size เองแล้วคืนค่าเดิมหลังวาด
   window.Toon = { ready(), grad(name), mat(), outline(), showOutline(), render(), U, camFromClip(m4) } */
window.Toon = (function () {
  'use strict';
  var T = null, GRAD = null, OUT = {}, U = null;
  function ready() {
    if (U) return true;
    T = window.THREE; if (!T) return false;
    GRAD = new T.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
    GRAD.minFilter = GRAD.magFilter = T.NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true;
    // ค่าร่วมทุกวัสดุ: ตำแหน่งกล้องในพิกัดฉาก (0 = กล้องจริงที่จุดกำเนิดของพิกัดมุมมอง) · ความสูงจอเป็นพิกเซล CSS (ความหนาเส้นขอบ)
    U = { uCam: { value: new T.Vector3() }, uRes: { value: 600 } };
    return true;
  }
  // grad() = เงา 3 ขั้น 110/190/255 (ของ ไดโนเสาร์แบบ v1) · grad('soft') = 150/205/255 นุ่มแบบสีน้ำ (ไดโนเสาร์แบบ v2 — docs/ART-STYLE.md §4)
  // · grad('soft4') = นุ่มแบบ soft แต่ 4 ขั้น (คู่หูไดโนเสาร์ HQ) · grad('deep') = 4 ขั้น 105/160/215/255 ตัวละครผู้เล่น (Kelvin 24 ต.ค. "รายละเอียดลึกและคมชัดขึ้น": มีเงากลางเพิ่ม → ปริมาตรชัด ขอบเงายังคม)
  var STEPS = { soft: [150, 205, 255], soft4: [150, 190, 228, 255], deep: [105, 160, 215, 255], pop: [168, 255], pop3: [160, 222, 255] }, GR = {};
  function grad(name) {
    ready(); if (!STEPS[name]) return GRAD;
    if (!GR[name]) {
      var a = STEPS[name], d = new Uint8Array(a.length * 4);
      a.forEach(function (v, i) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; });
      var t = GR[name] = new T.DataTexture(d, a.length, 1); t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    }
    return GR[name];
  }

  // rim light: มุมมองจาก vViewPosition (+ uCam สำหรับชั้นแผนที่ ที่ "มุมมอง" คือพิกัดฉากเป็นเมตร)
  function mat(color, o) {
    ready(); o = o || {};
    var m = new T.MeshToonMaterial({ color: color, gradientMap: o.gradient || GRAD });
    ['emissive', 'map', 'transparent', 'opacity', 'side', 'depthWrite'].forEach(function (k) { if (o[k] != null) m[k] = k === 'emissive' ? new T.Color(o[k]) : o[k]; });
    var rim = o.rim == null ? 0.35 : o.rim;
    if (rim > 0) {
      var rc = new T.Color(o.rimColor || '#ffffff'), vc = !!o.rimVC;
      m.onBeforeCompile = function (s) {
        s.uniforms.uCam = U.uCam; s.uniforms.uRim = { value: rim }; s.uniforms.uRimCol = { value: rc };
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCam; uniform float uRim; uniform vec3 uRimCol;')
          .replace('#include <dithering_fragment>', [
            '#include <dithering_fragment>',
            'vec3 tdV = normalize(uCam + vViewPosition);',
            'float tdR = 1.0 - clamp(dot(normalize(vNormal), tdV), 0.0, 1.0);',
            vc ? 'gl_FragColor.rgb += mix(vColor.rgb, vec3(1.0), 0.55) * uRim * smoothstep(0.55, 0.95, tdR);' : 'gl_FragColor.rgb += uRimCol * uRim * smoothstep(0.55, 0.95, tdR);'
          ].join('\n'));
      };
      m.customProgramCacheKey = function () { return vc ? 'toonrimvc' : 'toonrim'; };
    }
    return m;
  }

  // เส้นขอบ: วัสดุเดียวต่อสี (แชร์ทุกตัว) · ดันจุดออกตาม normal ในพิกัดจอ (clip space) → หนา px พิกเซลเท่ากันทุกระยะ
  function outMat(color, px) {
    var k = color + '|' + px; if (OUT[k]) return OUT[k];
    var m = new T.MeshBasicMaterial({ color: color, side: T.BackSide });
    m.onBeforeCompile = function (s) {
      s.uniforms.uRes = U.uRes; s.uniforms.uPx = { value: px };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRes; uniform float uPx;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          'vec4 tdN = projectionMatrix * modelViewMatrix * vec4(normal, 0.0);',
          'vec2 tdD = tdN.xy; float tdL = length(tdD);',
          'if (tdL > 1e-6) gl_Position.xy += tdD / tdL * (2.0 * uPx / uRes) * gl_Position.w;'
        ].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'toonout'; };
    return (OUT[k] = m);
  }
  function outline(root, o) {
    ready(); o = o || {};
    var m = outMat(o.color || '#1d1530', o.px == null ? 1.6 : o.px), list = [], n = 0;
    root.traverse(function (c) { if (c.isMesh && !c.userData.isOutline) list.push(c); });
    list.forEach(function (c) {
      if (c.userData.noOutline || (c.material && (c.material.transparent || c.material.isMeshBasicMaterial && c.material.side === T.DoubleSide))) return;
      if (o.skip && o.skip(c)) return;
      var h = new T.Mesh(c.geometry, m); h.userData.isOutline = true; h.userData.noOutline = true; h.renderOrder = -1;
      c.add(h); n++;
    });
    root.userData.outlined = n;
    return n;
  }
  function showOutline(root, on) {
    if (root.userData.outlineOn === on) return; root.userData.outlineOn = on;
    root.traverse(function (c) { if (c.userData.isOutline) c.visible = on; });
  }

  // กล้องของชั้นแผนที่: หาจุดกล้องในพิกัดฉากจาก matrix รวม (clip = M · local) — จุดที่ x, y, w ของ clip เป็น 0
  function camFromClip(M, out) {
    var e = M.elements, r = function (i) { return [e[i], e[4 + i], e[8 + i], e[12 + i]]; }, a = r(0), b = r(1), w = r(3);
    var A = new T.Matrix3().set(a[0], a[1], a[2], b[0], b[1], b[2], w[0], w[1], w[2]);
    if (Math.abs(A.determinant()) < 1e-30) return null;
    var v = new T.Vector3(-a[3], -b[3], -w[3]).applyMatrix3(A.invert());
    return out ? out.copy(v) : v;
  }
  function render(r, scene, cam) {
    ready(); U.uCam.value.set(0, 0, 0);
    var h = r.getSize(new T.Vector2()).y; if (h) U.uRes.value = h; // ความสูงเป็นพิกเซล CSS → เส้นหนาเท่ากันทุกความละเอียดจอ
    r.render(scene, cam);
  }
  return { ready: ready, grad: grad, mat: mat, outline: outline, showOutline: showOutline, render: render, camFromClip: camFromClip, get U() { ready(); return U; } };
})();
