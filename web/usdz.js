/* DinoTrak — ไดโนเสาร์ 3 มิติเป็นไฟล์ USDZ สำหรับ AR Quick Look ของ iPhone (Kelvin 26 ต.ค.: "ไม่มีปุ่มวางบนพื้น iphone ใช้ chrome")
   iPhone ไม่มี WebXR → วางบนพื้นจริงด้วย AR Quick Look ของ Apple (<a rel="ar" href="…usdz">) · สร้างไฟล์ในเครื่องจากโมเดลเดียวกับในเกม ไม่ส่งอะไรขึ้นเซิร์ฟเวอร์
   สีของไดโนเสาร์อยู่ที่จุดยอด (vertex color) ซึ่ง Quick Look ไม่แสดง → จัดสามเหลี่ยมเป็นกลุ่มตามสี กลุ่มละวัสดุสีเดียว (การ์ตูนสีเรียบ)
   ไม่ใส่: เส้นขอบการ์ตูน (ด้านหลัง), ประกาย/วงแหวน/เงาโปร่งใส · ไฟล์ = zip ไม่บีบอัด ข้อมูลเริ่มที่ไบต์หาร 64 ลงตัว (ข้อกำหนด USDZ) */
(function () {
  'use strict';
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xffffffff; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) { // [{name, data:Uint8Array}] → Blob (stored, 64-byte aligned)
    var parts = [], central = [], off = 0, enc = new TextEncoder();
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = crc32(f.data), pad = (64 - ((off + 30 + name.length + 4) % 64)) % 64;
      var lh = new DataView(new ArrayBuffer(30 + name.length + 4 + pad));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true); lh.setUint32(14, crc, true); lh.setUint32(18, f.data.length, true); lh.setUint32(22, f.data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 4 + pad, true); new Uint8Array(lh.buffer).set(name, 30); lh.setUint16(30 + name.length, 0x1986, true); lh.setUint16(32 + name.length, pad, true);
      var ch = new DataView(new ArrayBuffer(46 + name.length));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint32(16, crc, true); ch.setUint32(20, f.data.length, true); ch.setUint32(24, f.data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, off, true); new Uint8Array(ch.buffer).set(name, 46);
      parts.push(lh.buffer, f.data); central.push(ch.buffer); off += lh.byteLength + f.data.length;
    });
    var csize = central.reduce(function (s, b) { return s + b.byteLength; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [end.buffer]), { type: 'model/vnd.usdz+zip' });
  }
  var lin = function (c) { return Math.pow(Math.max(0, Math.min(1, c)), 2.2); }; // สีในเกมเป็นค่าแสดงผล → USD ใช้ค่าเชิงเส้น
  var f4 = function (v) { return Math.round(v * 1e4) / 1e4; };

  // obj = THREE.Object3D (จาก Dino3D.build) · opts.maxLen = ยาวสุด (ม.) · opts.name = ชื่อ
  function make(obj, opts) {
    opts = opts || {}; var T = window.THREE;
    obj.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(obj.matrixWorld).invert(), groups = {}, order = [], p = new T.Vector3(), nrm = new T.Vector3(), m = new T.Matrix4(), nm = new T.Matrix3();
    var box = new T.Box3();
    obj.traverse(function (o) {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material], mat = mats[0];
      if (!mat || mat.transparent || mat.side === T.BackSide || mat.visible === false) return; // เส้นขอบ (หันหลัง) และของโปร่งใส
      var g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = mat.vertexColors && g.attributes.color, idx = g.index;
      if (!pos) return;
      m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m);
      var base = mat.color || new T.Color(1, 1, 1), n = idx ? idx.count : pos.count;
      for (var t = 0; t + 2 < n; t += 3) {
        var ids = idx ? [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)] : [t, t + 1, t + 2], r = 0, gg = 0, b = 0;
        for (var k = 0; k < 3; k++) { if (col) { r += col.getX(ids[k]); gg += col.getY(ids[k]); b += col.getZ(ids[k]); } else { r += 1; gg += 1; b += 1; } }
        r = r / 3 * base.r; gg = gg / 3 * base.g; b = b / 3 * base.b;
        var key = Math.round(r * 24) + ',' + Math.round(gg * 24) + ',' + Math.round(b * 24), G = groups[key];
        if (!G) { G = groups[key] = { r: 0, g: 0, b: 0, n: 0, pts: [], nrm: [] }; order.push(key); }
        G.r += r; G.g += gg; G.b += b; G.n++;
        for (k = 0; k < 3; k++) {
          p.fromBufferAttribute(pos, ids[k]).applyMatrix4(m); box.expandByPoint(p); G.pts.push(p.x, p.y, p.z);
          if (nor) { nrm.fromBufferAttribute(nor, ids[k]).applyMatrix3(nm).normalize(); G.nrm.push(nrm.x, nrm.y, nrm.z); }
        }
      }
    });
    if (!order.length) throw new Error('no_mesh');
    // วางบนพื้น (y ต่ำสุด = 0) กลางตัวที่ x/z = 0 · ย่อถ้ายาวเกิน maxLen (Quick Look ย่อ/ขยายด้วยสองนิ้วได้อีก)
    var size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3()), long = Math.max(size.x, size.z) || 1, s = opts.maxLen && long > opts.maxLen ? opts.maxLen / long : 1;
    var L = ['#usda 1.0', '(', '    defaultPrim = "Root"', '    metersPerUnit = 1', '    upAxis = "Y"', '    customLayerData = { string creator = "AaiixZ : DinoTrak" }', ')', '',
      'def Xform "Root" (', '    assetInfo = { string name = "' + String(opts.name || 'DinoTrak').replace(/["\\\n]/g, '') + '" }', '    kind = "component"', ')', '{', '    def Scope "Materials"', '    {'];
    order.forEach(function (k, i) {
      var G = groups[k], r = lin(G.r / G.n), g2 = lin(G.g / G.n), b = lin(G.b / G.n);
      L.push('        def Material "M' + i + '"', '        {', '            token outputs:surface.connect = </Root/Materials/M' + i + '/S.outputs:surface>',
        '            def Shader "S"', '            {', '                uniform token info:id = "UsdPreviewSurface"',
        '                color3f inputs:diffuseColor = (' + f4(r) + ', ' + f4(g2) + ', ' + f4(b) + ')', '                float inputs:roughness = 0.75', '                float inputs:metallic = 0', '                token outputs:surface', '            }', '        }');
    });
    L.push('    }');
    order.forEach(function (k, i) {
      var G = groups[k], np = G.pts.length / 3, pts = [], nrs = [], cnt = [], fvi = [];
      for (var j = 0; j < np; j++) {
        pts.push('(' + f4((G.pts[j * 3] - c.x) * s) + ', ' + f4((G.pts[j * 3 + 1] - box.min.y) * s) + ', ' + f4((G.pts[j * 3 + 2] - c.z) * s) + ')');
        if (G.nrm.length) nrs.push('(' + f4(G.nrm[j * 3]) + ', ' + f4(G.nrm[j * 3 + 1]) + ', ' + f4(G.nrm[j * 3 + 2]) + ')');
        fvi.push(j); if (j % 3 === 0) cnt.push(3);
      }
      L.push('    def Mesh "G' + i + '" (', '        prepend apiSchemas = ["MaterialBindingAPI"]', '    )', '    {',
        '        int[] faceVertexCounts = [' + cnt.join(', ') + ']', '        int[] faceVertexIndices = [' + fvi.join(', ') + ']',
        '        rel material:binding = </Root/Materials/M' + i + '>', '        point3f[] points = [' + pts.join(', ') + ']');
      if (nrs.length) L.push('        normal3f[] normals = [' + nrs.join(', ') + '] (', '            interpolation = "vertex"', '        )');
      L.push('        uniform token subdivisionScheme = "none"', '        uniform bool doubleSided = 1', '    }');
    });
    L.push('}', '');
    var blob = zip([{ name: 'model.usda', data: new TextEncoder().encode(L.join('\n')) }]);
    return { blob: blob, groups: order.length, size: { x: size.x * s, y: size.y * s, z: size.z * s } };
  }
  // Quick Look มีไหม (Safari / Chrome บน iPhone, iPad)
  function supported() { try { var a = document.createElement('a'); return !!(a.relList && a.relList.supports && a.relList.supports('ar')); } catch (e) { return false; } }
  // เปิด Quick Look ในจังหวะที่ผู้ใช้แตะ (ต้องเป็นลิงก์ rel="ar" ที่มีรูปอยู่ข้างใน)
  function open(blob) {
    var a = document.createElement('a'), img = document.createElement('img'), url = URL.createObjectURL(blob);
    a.rel = 'ar'; a.href = url + '#allowsContentScaling=1'; a.appendChild(img); a.style.display = 'none'; document.body.appendChild(a);
    a.click(); setTimeout(function () { a.remove(); }, 1000); setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
    return url;
  }
  window.DinoUSDZ = { make: make, supported: supported, open: open, _zip: zip };
})();
