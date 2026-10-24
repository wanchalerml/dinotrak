// สติกเกอร์ LINE ชุดแรก 8 ตัว — ตัวลุค ref-05 + หน้า ref-02 (#dino-art)
exports.stickers = `[
 { file: '01.png', key: 'e', exp: 'happy', text: 'สวัสดี', tcol: '#2b5288', yaw: 0.25,
   pose: function (U) { var a = U.arms[1]; a.rotation.set(0.35, 0, 2.3); a.position.x = 0.21; a.position.y = 0.42; a.scale.setScalar(1.5); U.head.rotation.z = -0.12; },
   props: function (c) { c.sparkle(c.x, c.dx + c.dw * 0.95, c.dy + c.dh * 0.12, 16 * c.S); c.sparkle(c.x, c.dx + c.dw * 1.02, c.dy + c.dh * 0.32, 9 * c.S); } },
 { file: '02.png', key: 'b', exp: 'closed', text: 'ขอบคุณนะ', tcol: '#3f7d55', yaw: 0.3,
   pose: function (U) { U.head.rotation.x = 0.28; U.arms.forEach(function (a, i) { a.rotation.set(1.3, 0, (i ? -1 : 1) * 0.9); a.position.z += 0.04; }); },
   props: function (c) { c.heart(c.x, c.dx + c.dw * 0.06, c.dy + c.dh * 0.18, 30 * c.S, '#ff8fb1'); c.sparkle(c.x, c.dx + c.dw * 0.95, c.dy + c.dh * 0.1, 12 * c.S); } },
 { file: '03.png', key: 'a', exp: 'wink', text: 'โอเค!', tcol: '#2f6670', yaw: 0.3,
   pose: function (U) { U.arms[0].rotation.set(0.3, 0, -2.4); U.head.rotation.z = 0.1; },
   props: function (c) { c.star(c.x, c.dx + c.dw * 0.02, c.dy + c.dh * 0.1, 20 * c.S, '#ffd34d', 0.2); c.sparkle(c.x, c.dx + c.dw * 0.98, c.dy + c.dh * 0.2, 12 * c.S); } },
 { file: '04.png', key: 'c', exp: 'closed', text: 'รักนะ', tcol: '#c4521f', yaw: 0.45, tdx: 20,
   pose: function (U) { U.head.rotation.z = -0.18; },
   props: function (c) { c.heart(c.x, c.dx + c.dw * 0.66, c.dy + c.dh * 0.16, 40 * c.S); c.heart(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.3, 28 * c.S, '#ff8fb1'); c.heart(c.x, c.dx + c.dw * 0.86, c.dy + c.dh * 0.08, 20 * c.S, '#ffb3c8'); } },
 { file: '05.png', key: 'd', exp: 'open', text: 'ไปเดินกัน!', tcol: '#4f6560', yaw: 0.6,
   pose: function (U) { U.head.rotation.x = -0.12; },
   props: function (c) { c.lines(c.x, c.dx + c.dw * 0.12, c.dy + c.dh * 0.55, 40 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.05, 13 * c.S); } },
 { file: '06.png', key: 'e', exp: 'sleep', text: 'ง่วงจัง', tcol: '#2b5288', yaw: 0.25,
   pose: function (U) { U.head.rotation.z = 0.28; U.head.rotation.x = 0.15; },
   props: function (c) { c.zzz(c.x, c.dx + c.dw * 0.82, c.dy + c.dh * 0.12, 30 * c.S); } },
 { file: '07.png', key: 'b', exp: 'open', text: 'เย้!', tcol: '#3f7d55', yaw: 0.2, noShadow: true,
   pose: function (U) { U.arms.forEach(function (a, i) { a.rotation.set(0.2, 0, (i ? 1 : -1) * 2.6); a.position.y += 0.05; }); U.head.rotation.x = -0.15; },
   props: function (c) { c.star(c.x, c.dx + c.dw * 0.04, c.dy + c.dh * 0.14, 18 * c.S, '#ffd34d', 0.3); c.star(c.x, c.dx + c.dw * 0.98, c.dy + c.dh * 0.2, 15 * c.S, '#7fd6c8', -0.2); c.sparkle(c.x, c.dx + c.dw * 0.88, c.dy + c.dh * 0.02, 11 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.1, c.dy + c.dh * 0.45, 9 * c.S, '#ffc6d9'); } },
 { file: '08.png', key: 'd', exp: 'closed', text: 'ขอโทษน้า', tcol: '#4f6560', yaw: 0.35,
   pose: function (U) { U.head.rotation.z = 0.2; U.head.rotation.x = 0.12; },
   props: function (c) { c.drop(c.x, c.dx + c.dw * 0.86, c.dy + c.dh * 0.16, 16 * c.S); } }
]`;

// ภาพหลักของชุด 240×240 + ไอคอนแท็บ 96×74
exports.extra = `[
 { file: 'main.png', key: 'e', exp: 'happy', W: 240, H: 240, yaw: 0.25, margin: 8, pose: function (U) { var a = U.arms[1]; a.rotation.set(0.35, 0, 2.3); a.position.x = 0.21; a.position.y = 0.42; a.scale.setScalar(1.5); } },
 { file: 'tab.png', key: 'b', exp: 'closed', W: 96, H: 74, margin: 2, noShadow: true, yaw: 0.25, crop: 0.56 }
]`;
