// การ์ดท่าแบบใบใหญ่: กรอบเรืองแสงตามสีการ์ด + อีโมจิพิกเซล (วาดอีโมจิลงแคนวาสเล็กแล้วขยายแบบ nearest) + เอฟเฟกต์พลิกการ์ด
import Phaser from 'phaser';
import { W, H } from '../config.js';
import { txtPx, txtTh, wrapThai } from './ui.js';

const hexc = s => Phaser.Display.Color.HexStringToColor(s).color;

/** อีโมจิพิกเซล: เรนเดอร์เป็นรูป 28x28 แล้วให้ Phaser ขยายด้วย nearest (pixelArt: true) */
export function pixelEmoji(scene, emoji, px = 28) {
  const key = 'pxemoji-' + emoji;
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, px, px), c = t.context;
    c.imageSmoothingEnabled = false;
    c.font = `${px - 8}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(emoji, px / 2, px / 2 + 1);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return key;
}

/** ป๊อปอัปการ์ดที่ได้ (คลิก/แตะที่ใดก็ได้เพื่อปิด) */
export function showCardPopup(scene, card, { note = 'MOVE CARD · KUB Chain', onClose } = {}) {
  const col = hexc(card.color), cx = W / 2, cy = H / 2, cw = 230, ch = 320, D = 300;
  const objs = [];
  const dim = scene.add.rectangle(cx, cy, W, H, 0x02020c, .82).setDepth(D).setInteractive();
  objs.push(dim);
  const card3 = scene.add.container(cx, cy).setDepth(D + 1);
  const glow = scene.add.image(0, 0, 'glow').setTint(col).setScale(5).setAlpha(.55).setBlendMode('ADD');
  const g = scene.add.graphics();
  // ตัวการ์ด: กรอบหนา + พื้นลายเฉียง + แถบชื่อ + กรอบรูป
  g.fillStyle(0x000000, .6).fillRoundedRect(-cw / 2 + 5, -ch / 2 + 9, cw, ch, 16);
  g.fillStyle(col, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);
  g.fillStyle(0x0d0d2c, 1).fillRoundedRect(-cw / 2 + 6, -ch / 2 + 6, cw - 12, ch - 12, 12);
  g.fillStyle(col, .08); for (let i = -ch / 2 + 14; i < ch / 2 - 10; i += 14) g.fillRect(-cw / 2 + 8, i, cw - 16, 6);
  g.fillStyle(col, .9).fillRoundedRect(-cw / 2 + 14, -ch / 2 + 14, cw - 28, 34, 8);
  g.fillStyle(0x05051a, 1).fillRoundedRect(-cw / 2 + 18, -ch / 2 + 58, cw - 36, 150, 10);
  g.fillStyle(col, .22).fillRoundedRect(-cw / 2 + 18, -ch / 2 + 58, cw - 36, 150, 10);
  g.lineStyle(3, col, 1).strokeRoundedRect(-cw / 2 + 18, -ch / 2 + 58, cw - 36, 150, 10);
  g.lineStyle(2, 0xffffff, .5).strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);
  g.fillStyle(0xffffff, .09).fillRoundedRect(-cw / 2 + 8, -ch / 2 + 8, cw - 16, 12, 6);          // แสงสะท้อนด้านบน
  g.fillStyle(0x05051a, .9).fillRoundedRect(-cw / 2 + 14, -ch / 2 + 214, cw - 28, 86, 8);           // แถบหลังข้อความให้อ่านง่าย
  const icon = scene.add.image(0, -ch / 2 + 133, pixelEmoji(scene, card.icon)).setScale(5);
  const name = txtPx(scene, 0, -ch / 2 + 31, card.name.toUpperCase(), card.name.length > 10 ? 10 : 12, '#05051a');
  const th = txtTh(scene, 0, -ch / 2 + 228, card.th, 20, '#ffffff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 });
  const desc = txtTh(scene, 0, -ch / 2 + 262, wrapThai(card.desc, cw - 40, 14), 14, '#cfd4ff', { align: 'center', lineSpacing: 2 });
  const foot = txtPx(scene, 0, ch / 2 - 18, note, 7, card.color);
  card3.add([glow, g, icon, name, th, desc, foot]);
  card3.setScale(0, 1);
  scene.tweens.add({ targets: card3, scaleX: 1, duration: 420, ease: 'Back.out' });              // พลิกการ์ดเปิด
  scene.tweens.add({ targets: icon, y: icon.y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  scene.tweens.add({ targets: glow, alpha: { from: .35, to: .75 }, duration: 800, yoyo: true, repeat: -1 });
  const burst = scene.add.particles(cx, cy, 'spark', { speed: { min: 120, max: 380 }, lifespan: 900, scale: { start: .9, end: 0 }, alpha: { start: 1, end: 0 }, tint: [col, 0xffffff, 0xffd23f], blendMode: 'ADD', emitting: false }).setDepth(D + 2);
  scene.time.delayedCall(260, () => burst.explode(46));
  const hint = txtTh(scene, cx, H - 26, 'แตะเพื่อปิด', 15, '#9aa3dd').setDepth(D + 2);
  objs.push(card3, burst, hint);
  const close = () => { scene.tweens.add({ targets: [card3, dim, hint], alpha: 0, duration: 200, onComplete: () => { objs.forEach(o => o.destroy()); onClose?.(); } }); dim.off('pointerdown', close); };
  scene.time.delayedCall(700, () => dim.on('pointerdown', close));
  return { close };
}
if (typeof window !== 'undefined') window.__showCardPopup = showCardPopup;   // ใช้ทดสอบจากคอนโซล
