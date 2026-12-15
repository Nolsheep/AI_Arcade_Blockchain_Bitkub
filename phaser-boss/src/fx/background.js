// ฉากหลังนีออนซิตี้ (วาดด้วยโค้ด) + อนุภาคลอยในอากาศ
import Phaser from 'phaser';
import { W, H } from '../config.js';
import { sfx } from './sound.js';

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function drawBackground(scene, { floorY = 372, bossGlow = 0xff2a6d } = {}) {
  const g = scene.add.graphics().setDepth(-100);
  g.fillGradientStyle(0x07031c, 0x07031c, 0x3a0b52, 0x3a0b52, 1).fillRect(0, 0, W, floorY);
  // ดาว
  const R = rng(7);
  for (let i = 0; i < 70; i++) { g.fillStyle(0xffffff, 0.3 + R() * 0.7).fillRect(R() * W | 0, R() * 200 | 0, R() < .1 ? 3 : 2, R() < .1 ? 3 : 2); }
  // พระจันทร์ + เรืองแสง
  scene.add.image(740, 110, 'glow').setTint(bossGlow).setScale(4).setAlpha(.35).setDepth(-99).setBlendMode('ADD');
  g.fillStyle(0xffe6f7, 1).fillCircle(740, 110, 46);
  g.fillStyle(0xe8b8de, 1).fillCircle(725, 100, 10).fillCircle(755, 128, 7).fillCircle(762, 92, 5);
  // ตึกเลเยอร์ไกล-ใกล้
  const layer = (seed, base, minH, maxH, col, win) => {
    const r = rng(seed); let x = -20;
    while (x < W + 20) {
      const w = 50 + r() * 70 | 0, h = minH + r() * (maxH - minH) | 0;
      g.fillStyle(col, 1).fillRect(x, base - h, w, h);
      for (let wy = base - h + 10; wy < base - 8; wy += 16)
        for (let wx = x + 8; wx < x + w - 8; wx += 14)
          if (r() < 0.35) g.fillStyle(win[(r() * win.length) | 0], 0.85).fillRect(wx, wy, 6, 8);
      x += w + (r() * 8 | 0);
    }
  };
  layer(11, floorY, 80, 210, 0x120b30, [0xff3d7f, 0x38e8ff, 0xffd23f]);
  layer(23, floorY, 40, 130, 0x0b0620, [0x38e8ff, 0xb46bff]);
  // ไฟนีออนกะพริบ
  [[120, 250, 0xff3d7f], [380, 230, 0x38e8ff], [860, 260, 0xffd23f]].forEach(([x, y, c], i) => {
    const s = scene.add.image(x, y, 'glow').setTint(c).setScale(1.1).setAlpha(.5).setBlendMode('ADD').setDepth(-98);
    scene.tweens.add({ targets: s, alpha: { from: .15, to: .7 }, duration: 600 + i * 230, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  });
  // พื้นเวที + กริดเพอร์สเปกทีฟ
  const f = scene.add.graphics().setDepth(-90);
  f.fillGradientStyle(0x1a0933, 0x1a0933, 0x05020f, 0x05020f, 1).fillRect(0, floorY, W, H - floorY);
  f.lineStyle(2, 0xff3d7f, 0.55).lineBetween(0, floorY, W, floorY);
  f.lineStyle(1, 0xb46bff, 0.35);
  for (let i = -14; i <= 14; i++) f.lineBetween(W / 2 + i * 22, floorY, W / 2 + i * 120, H);
  for (let k = 1; k <= 6; k++) { const y = floorY + Math.pow(k / 6, 2) * (H - floorY); f.lineBetween(0, y, W, y); }
  scene.tweens.add({ targets: f, alpha: { from: .7, to: 1 }, duration: 1400, yoyo: true, repeat: -1 });
  // เถ้าถ่านลอย
  scene.add.particles(0, 0, 'pixel', {
    x: { min: 0, max: W }, y: { min: floorY - 60, max: H }, lifespan: { min: 3000, max: 6000 }, speedY: { min: -40, max: -15 },
    speedX: { min: -10, max: 10 }, scale: { start: 1, end: 0 }, alpha: { start: .8, end: 0 },
    tint: [0xff3d7f, 0x38e8ff, 0xffd23f], frequency: 140, blendMode: 'ADD',
  }).setDepth(-80);
  // สปอตไลต์กวาดฟ้า
  [[150, 1], [830, -1]].forEach(([x, d], i) => {
    const b = scene.add.image(x, floorY, 'beam').setOrigin(.5, 1).setTint(i ? 0xff3d7f : 0x38e8ff).setAlpha(.16).setBlendMode('ADD').setDepth(-95).setScale(1.4);
    b.setAngle(-20 * d);
    scene.tweens.add({ targets: b, angle: 20 * d, duration: 3500 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  });
  // ฟ้าแลบสุ่ม
  const flash = scene.add.rectangle(W / 2, floorY / 2, W, floorY, 0xcfd8ff, 0).setDepth(-85);
  const bolt = () => {
    scene.tweens.add({ targets: flash, alpha: { from: .35, to: 0 }, duration: 110, yoyo: false, repeat: 1 });
    scene.time.delayedCall(260, () => sfx.thunder());
    scene.time.delayedCall(Phaser.Math.Between(6000, 13000), bolt);
  };
  scene.time.delayedCall(Phaser.Math.Between(4000, 8000), bolt);
}
