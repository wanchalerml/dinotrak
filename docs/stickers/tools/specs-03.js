// สติกเกอร์ LINE ชุดที่ 3 อีก 8 ตัว (Kelvin 24 ต.ค.) — ตัวลุค ref-05 + หน้า ref-02 (#dino-art)
exports.stickers = `[
 { file: '01.png', key: 'e', exp: 'open', text: 'ยินดีด้วย!', tcol: '#2b5288', yaw: 0.25,
   pose: function (U) { U.arms.forEach(function (a, i) { a.rotation.set(0.35, 0, (i ? 1 : -1) * 2.3); a.position.x = (i ? 1 : -1) * 0.2; a.position.y = 0.42; a.scale.setScalar(1.5); }); U.head.rotation.x = -0.12; },
   props: function (c) { c.confetti(c.x, c.dx + c.dw * 0.12, c.dy + c.dh * 0.16, c.dw * 0.3, c.dh * 0.3, 7, 11); c.confetti(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.16, c.dw * 0.3, c.dh * 0.3, 7, 29); } },
 { file: '02.png', key: 'b', exp: 'happy', text: 'บ๊ายบาย', tcol: '#3f7d55', yaw: 0.25,
   pose: function (U) { U.arms[1].rotation.set(0.2, 0, 2.6); U.arms[1].position.y += 0.05; U.head.rotation.z = -0.15; },
   props: function (c) { c.sparkle(c.x, c.dx + c.dw * 1.0, c.dy + c.dh * 0.3, 12 * c.S); c.sparkle(c.x, c.dx + c.dw * 0.92, c.dy + c.dh * 0.12, 8 * c.S); } },
 { file: '03.png', key: 'd', exp: 'closed', text: 'ไม่เป็นไรนะ', tcol: '#4f6560', yaw: 0.4, tsize: 44,
   pose: function (U) { U.head.rotation.z = -0.12; },
   props: function (c) { c.heart(c.x, c.dx + c.dw * 0.92, c.dy + c.dh * 0.12, 24 * c.S, '#ffb3c8'); c.sparkle(c.x, c.dx + c.dw * 0.04, c.dy + c.dh * 0.1, 11 * c.S); } },
 { file: '04.png', key: 'c', exp: 'happy', text: 'งง?', tcol: '#c4521f', yaw: 0.45, tdx: 20,
   pose: function (U) { U.head.rotation.z = 0.35; },
   props: function (c) { c.qmark(c.x, c.dx + c.dw * 0.72, c.dy + c.dh * 0.1, 46 * c.S, '#e08a3c', 0.2); c.qmark(c.x, c.dx + c.dw * 0.92, c.dy + c.dh * 0.26, 30 * c.S, '#f0b25a', -0.25); } },
 { file: '05.png', key: 'a', exp: 'open', text: 'กินข้าวยัง?', tcol: '#2f6670', yaw: 0.3, tsize: 44,
   pose: function (U) { U.head.rotation.z = 0.1; },
   props: function (c) { c.meat(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.16, 30 * c.S, -0.4); c.sparkle(c.x, c.dx + c.dw * 0.72, c.dy + c.dh * 0.04, 9 * c.S); } },
 { file: '06.png', key: 'b', exp: 'happy', text: 'งอนแล้วนะ', tcol: '#3f7d55', yaw: -0.3,
   pose: function (U) { U.head.rotation.z = 0.12; U.head.rotation.y = -0.25; U.arms.forEach(function (a, i) { a.rotation.set(1.5, 0, (i ? -1 : 1) * 1.2); }); },
   props: function (c) { c.anger(c.x, c.dx + c.dw * 0.9, c.dy + c.dh * 0.1, 24 * c.S); } },
 { file: '07.png', key: 'a', exp: 'sleep', text: 'เหนื่อยจัง', tcol: '#2f6670', yaw: 0.3,
   pose: function (U) { U.head.rotation.x = 0.3; U.head.rotation.z = 0.15; U.arms.forEach(function (a) { a.rotation.x = 0.1; }); },
   props: function (c) { c.drop(c.x, c.dx + c.dw * 0.06, c.dy + c.dh * 0.1, 15 * c.S); c.drop(c.x, c.dx + c.dw * 0.78, c.dy + c.dh * 0.06, 11 * c.S); } },
 { file: '08.png', key: 'd', exp: 'open', text: 'เยี่ยมเลย!', tcol: '#4f6560', yaw: 0.45,
   pose: function (U) { U.head.rotation.x = 0.05; },
   props: function (c) { c.star(c.x, c.dx + c.dw * 0.92, c.dy + c.dh * 0.08, 20 * c.S, '#ffd34d', 0.2); c.star(c.x, c.dx + c.dw * 1.0, c.dy + c.dh * 0.3, 12 * c.S, '#7fd6c8', -0.3); c.sparkle(c.x, c.dx + c.dw * 0.04, c.dy + c.dh * 0.12, 12 * c.S); } }
]`;
// ภาพหลักของชุด 240×240 + ไอคอนแท็บ 96×74
exports.extra = `[
 { file: 'main.png', key: 'e', exp: 'open', W: 240, H: 240, yaw: 0.25, margin: 8, pose: function (U) { U.arms.forEach(function (a, i) { a.rotation.set(0.35, 0, (i ? 1 : -1) * 2.3); a.position.x = (i ? 1 : -1) * 0.2; a.position.y = 0.42; a.scale.setScalar(1.5); }); } },
 { file: 'tab.png', key: 'c', exp: 'closed', W: 96, H: 74, margin: 2, noShadow: true, yaw: 0.35, crop: 0.3 }
]`;
