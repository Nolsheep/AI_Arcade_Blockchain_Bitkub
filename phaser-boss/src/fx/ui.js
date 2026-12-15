import { FONT_PX, FONT_TH } from '../config.js';
import { sfx } from './sound.js';

export const txtPx = (scene, x, y, s, size = 16, color = '#ffffff', extra = {}) =>
  scene.add.text(x, y, s, { fontFamily: FONT_PX, fontSize: size + 'px', color, ...extra }).setOrigin(0.5);
export const txtTh = (scene, x, y, s, size = 20, color = '#ffffff', extra = {}) =>
  scene.add.text(x, y, s, { fontFamily: FONT_TH, fontSize: size + 'px', color, ...extra }).setOrigin(0.5);

/** ปุ่มนีออน: คืน container ที่มี .setEnabled(bool) */
export function neonButton(scene, x, y, w, h, label, onClick, { color = 0x38e8ff, size = 20, font = 'th', sub = null } = {}) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (on) => {
    g.clear().fillStyle(on ? color : 0x12123a, on ? 0.95 : 0.9).fillRoundedRect(-w / 2, -h / 2, w, h, 10)
      .lineStyle(3, color, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
  };
  draw(false);
  const t = (font === 'px' ? txtPx : txtTh)(scene, 0, sub ? -8 : 0, label, size, '#ffffff');
  c.add([g, t]);
  if (sub) c.add(txtTh(scene, 0, 16, sub, 13, '#aab'));
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c._enabled = true;
  c.on('pointerover', () => c._enabled && (draw(true), t.setColor('#07071a')));
  c.on('pointerout', () => { draw(false); t.setColor('#ffffff'); });
  c.on('pointerdown', () => { if (!c._enabled) return; sfx.select(); onClick(); });
  c.setEnabled = on => { c._enabled = on; c.setAlpha(on ? 1 : 0.4); };
  return c;
}

let _ctx;
const measure = (s, font) => { _ctx ||= document.createElement('canvas').getContext('2d'); _ctx.font = font; return _ctx.measureText(s).width; };
/** ตัดบรรทัดข้อความไทย (ไทยไม่มีเว้นวรรค ใช้ Intl.Segmenter) */
export function wrapThai(text, maxW, size = 20) {
  const font = `${size}px Kanit`;
  const segs = typeof Intl !== 'undefined' && Intl.Segmenter
    ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map(s => s.segment) : [...text];
  const lines = []; let cur = '';
  for (const s of segs) {
    if (cur && measure(cur + s, font) > maxW) { lines.push(cur.trim()); cur = s; } else cur += s;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.join('\n');
}

/** ตัวเลขดาเมจลอยขึ้น */
export function floatText(scene, x, y, s, color = '#ffffff', size = 28) {
  const t = txtPx(scene, x, y, s, size, color, { stroke: '#000', strokeThickness: 6 }).setDepth(50);
  scene.tweens.add({ targets: t, y: y - 70, alpha: 0, scale: { from: 0.6, to: 1.3 }, duration: 900, ease: 'Cubic.out', onComplete: () => t.destroy() });
}

import { isMuted, toggleMute } from './sound.js';
import { voice } from './voice.js';
import { api } from '../core/api.js';

/** ปุ่มเล็ก 🔊 🗣 (📖) มุมจอ */
export function addToggles(scene, x, y, { guide = false } = {}) {
  const mk = (dx, get, tog, on, off) => {
    const t = scene.add.text(x + dx, y, get() ? on : off, { fontSize: '24px' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(60);
    t.on('pointerdown', () => { t.setText(tog() ? on : off); });
    return t;
  };
  mk(0, () => !isMuted(), () => !toggleMute(), '🔊', '🔇');
  mk(36, () => voice.on, () => voice.toggle(), '🗣️', '🤐');
  if (guide) {
    const t = scene.add.text(x + 72, y, '📖', { fontSize: '24px' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(60);
    t.on('pointerdown', () => openGuide(scene));
  }
}
/** เปิดคู่มือ (หยุดฉากปัจจุบันไว้ถ้ากำลังเล่นอยู่) */
export function openGuide(scene) {
  const key = scene.scene.key;
  if (scene.scene.isActive('Guide')) return;
  if (key === 'Fight') scene.scene.pause();
  scene.scene.launch('Guide', { from: key });
}
/** ดึงสถิติล่าสุดแล้วเริ่มสู้ */
export async function startFight(scene) {
  scene.registry.set('stats', await api.stats());
  scene.scene.start('Fight');
}

/** หลอดเลเวล/EXP ของบอส: LV ปัจจุบัน + EXP ในเลเวลนี้ + อีกกี่ EXP ถึงเลเวลถัดไป */
export function drawExpBar(scene, cx, cy, st, w = 380, compact = false) {
  const lv = st?.bossLevel ?? 0, exp = st?.bossExp ?? 0, need = st?.bossExpNeed ?? 60, max = !!st?.bossMax;
  const g = scene.add.graphics().setDepth(30), x0 = cx - w / 2, SL = 12, f = max ? 1 : Math.max(0, Math.min(1, exp / need));
  const poly = (x, wd, y0, y1, fill) => { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + wd, y0); g.lineTo(x + wd - SL, y1); g.lineTo(x, y1); g.closePath(); fill ? g.fillPath() : g.strokePath(); };
  g.fillStyle(0x000000, .72); poly(x0 - 4, w + 8, cy - 7, cy + 17, true);
  g.fillStyle(0x1a1238, 1); poly(x0, w, cy - 3, cy + 13, true);
  if (f > 0) { g.fillStyle(0xffd23f, 1); poly(x0, w * f, cy - 3, cy + 13, true); g.fillStyle(0xffffff, .35); poly(x0, w * f, cy - 3, cy + 2, true); }
  g.lineStyle(1, 0x000000, .5); for (let k = 1; k < 10; k++) g.lineBetween(x0 + w * k / 10, cy - 3, x0 + w * k / 10 - SL, cy + 13);
  g.lineStyle(2.5, 0xdfe6ff, 1); poly(x0 - 4, w + 8, cy - 7, cy + 17, false);
  const fs = compact ? 9 : 12, fs2 = compact ? 8 : 10;
  txtPx(scene, x0, cy - (compact ? 17 : 22), `BOSS LV.${lv}`, fs, '#ffd23f', { stroke: '#000', strokeThickness: 4 }).setOrigin(0, .5).setDepth(31);
  txtPx(scene, x0 + w, cy - (compact ? 17 : 22), max ? 'MAX' : `EXP ${exp}/${need}`, fs2, '#ffffff', { stroke: '#000', strokeThickness: 4 }).setOrigin(1, .5).setDepth(31);
  txtTh(scene, cx, cy + (compact ? 24 : 32), max ? 'บอสถึงเลเวลสูงสุดแล้ว' : (compact ? `อีก ${need - exp} EXP ถึง LV.${lv + 1}` : `อีก ${need - exp} EXP ถึง LV.${lv + 1}  ·  บอสได้ 1 EXP ทุกท่าที่เรียนรู้จากผู้ท้าชิง`), compact ? 12 : 14, '#cfd4ff', { stroke: '#000', strokeThickness: 4 }).setDepth(31);
}
