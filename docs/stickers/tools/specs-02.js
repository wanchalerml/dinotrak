// สติกเกอร์ LINE ชุดที่ 2 อีก 8 ตัว (Kelvin 24 ต.ค.) — ตัวลุค ref-05 + หน้า ref-02 (#dino-art)
exports.stickers = `[
 { file: '01.png', key: 'd', exp: 'open', text: 'อรุณสวัสดิ์', tcol: '#4f6560', yaw: 0.45, tsize: 42,
   pose: function (U) { U.head.rotation.x = 0.08; U.head.rotation.z = -0.1; },
   props: function (c) { c.sun(c.x, c.dx + c.dw * 0.92, c.dy + c.dh * 0.1, 30 * c.S); } },
 { file: '02.png', key: 'a', exp: 'open', text: 'สู้ ๆ!', tcol: '#2f6670', yaw: 0.2,
   pose: function (U) { U.arms.forEach(function (a, i) { a.rotation.set(0.3, 0, (i ? 1 : -1) * 2.5); }); U.head.rotation.x = -0.12; },
   props: function (c) { c.sparkle(c.x, c.dx + c.dw * 0.04, c.dy + c.dh * 0.1, 15 * c.S); c.star(c.x, c.dx + c.dw * 0.98, c.dy + c.dh * 0.12, 17 * c.S, '#ffd34d', 0.25); c.sparkle(c.x, c.dx + c.dw * 0.96, c.dy + c.dh * 0.42, 9 * c.S); } },
 { file: '03.png', key: 'b', exp: 'open', text: 'หิวแล้ว', tcol: '#3f7d55', yaw: 0.3,
   pose: function (U) { U.head.rotation.z = 0.15; U.arms.forEach(function (a, i) { a.rotation.set(1.4, 0, (i ? -1 : 1) * 0.8); }); },
   props: function (c) { c.leaf(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.14, 22 * c.S, 0.5); c.leaf(c.x, c.dx + c.dw * 1.0, c.dy + c.dh * 0.34, 15 * c.S, -0.4); } },
 { file: '04.png', key: 'c', exp: 'open', text: 'ว้าว!', tcol: '#c4521f', yaw: 0.45, tdx: 20,
   pose: function (U) { U.head.rotation.x = -0.2; },
   props: function (c) { c.star(c.x, c.dx + c.dw * 0.66, c.dy + c.dh * 0.1, 18 * c.S, '#ffd34d', 0.2); c.sparkle(c.x, c.dx + c.dw * 0.88, c.dy + c.dh * 0.24, 14 * c.S); c.star(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.05, 11 * c.S, '#7fd6c8', -0.3); } },
 { file: '05.png', key: 'e', exp: 'closed', text: 'คิดถึงนะ', tcol: '#2b5288', yaw: 0.25,
   pose: function (U) { U.head.rotation.z = -0.2; U.arms.forEach(function (a, i) { a.rotation.set(1.5, 0, (i ? -1 : 1) * 1.1); }); },
   props: function (c) { c.heart(c.x, c.dx + c.dw * 0.88, c.dy + c.dh * 0.12, 34 * c.S); c.heart(c.x, c.dx + c.dw * 1.0, c.dy + c.dh * 0.34, 22 * c.S, '#ffb3c8'); } },
 { file: '06.png', key: 'd', exp: 'laugh', text: '555', tcol: '#4f6560', yaw: 0.3,
   pose: function (U) { U.head.rotation.z = 0.15; U.head.rotation.x = -0.15; },
   props: function (c) { c.tear(c.x, c.dx + c.dw * 0.16, c.dy + c.dh * 0.4, 13 * c.S, true); c.tear(c.x, c.dx + c.dw * 0.69, c.dy + c.dh * 0.4, 13 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.95, c.dy + c.dh * 0.08, 12 * c.S); } },
 { file: '07.png', key: 'c', exp: 'sleep', text: 'ฝันดีนะ', tcol: '#c4521f', yaw: 0.45, tdx: 20,
   pose: function (U) { U.head.rotation.z = -0.25; U.head.rotation.x = 0.2; },
   props: function (c) { c.moon(c.x, c.dx + c.dw * 0.82, c.dy + c.dh * 0.12, 24 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.62, c.dy + c.dh * 0.06, 9 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.98, c.dy + c.dh * 0.32, 8 * c.S); c.zzz(c.x, c.dx + c.dw * 0.5, c.dy + c.dh * 0.2, 18 * c.S, '#c4521f'); } },
 { file: '08.png', key: 'a', exp: 'happy', text: 'รอแป๊บนะ', tcol: '#2f6670', yaw: 0.3,
   pose: function (U) { U.arms[0].rotation.set(0.6, 0, -2.2); U.head.rotation.z = 0.12; },
   props: function (c) { c.clock(c.x, c.dx + c.dw * 0.95, c.dy + c.dh * 0.14, 22 * c.S); } }
]`;
// ภาพหลักของชุด 240×240 + ไอคอนแท็บ 96×74
exports.extra = `[
 { file: 'main.png', key: 'c', exp: 'open', W: 240, H: 240, yaw: 0.45, margin: 8, pose: function (U) { U.head.rotation.x = -0.2; } },
 { file: 'tab.png', key: 'a', exp: 'closed', W: 96, H: 74, margin: 2, noShadow: true, yaw: 0.25, crop: 0.5 }
]`;
