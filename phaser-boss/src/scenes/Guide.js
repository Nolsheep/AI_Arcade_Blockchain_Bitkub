import Phaser from 'phaser';
import { W, H } from '../config.js';
import { MOVES, TH, BEATS, losesTo, DMG, COLOR } from '../core/moves.js';
import { drawMoveIcon } from '../fx/icons.js';
import { txtPx, txtTh, neonButton } from '../fx/ui.js';

export class Guide extends Phaser.Scene {
  constructor() { super('Guide'); }
  init(d) { this.from = d?.from; }
  create() {
    this.add.rectangle(W / 2, H / 2, W, H, 0x05050f, 0.92).setInteractive();
    txtPx(this, W / 2, 50, 'HOW TO PLAY', 24, '#ffd23f');
    txtTh(this, 250, 105, 'ท่าของคุณ', 20, '#8892c8'); txtTh(this, 520, 105, '✓ ชนะท่า', 20, '#5f9'); txtTh(this, 760, 105, '✗ แพ้ท่า', 20, '#f77');
    MOVES.forEach((m, i) => {
      const y = 165 + i * 72;
      const g = this.add.graphics().fillStyle(0x12123a, 1).fillRoundedRect(110, y - 30, 740, 60, 12).lineStyle(2, 0x38e8ff, .6).strokeRoundedRect(110, y - 30, 740, 60, 12);
      const ig = this.add.graphics(); drawMoveIcon(ig, m, 165, y, 22, COLOR[m]);
      txtTh(this, 215, y, `${TH[m]}${DMG[m] ? `  (${DMG[m]})` : ''}`, 22).setOrigin(0, .5);
      BEATS[m].forEach((x2, k, a) => drawMoveIcon(ig, x2, 520 + (k - (a.length - 1) / 2) * 56, y, 17, COLOR[x2]));
      losesTo(m).forEach((x2, k, a) => drawMoveIcon(ig, x2, 760 + (k - (a.length - 1) / 2) * 56, y, 17, COLOR[x2]));
    });
    txtTh(this, W / 2, 470, 'เลือกท่าให้ทันเวลา · ไม่เลือก = การ์ดอัตโนมัติ · ท่าเดียวกันชนกัน = เจ็บทั้งคู่ (ครึ่งหนึ่ง)\nบอสจำนิสัยคุณและของผู้เล่นทุกคน — อย่าใช้ท่าเดิมซ้ำๆ!', 17, '#cfd4ff', { align: 'center', lineSpacing: 6 });
    neonButton(this, W / 2, 515, 220, 40, 'เข้าใจแล้ว (Esc)', () => this.close(), { size: 18 });
    this.input.keyboard.on('keydown-ESC', () => this.close());
    this.input.keyboard.on('keydown-H', () => this.close());
  }
  close() {
    if (this.from === 'Fight') this.scene.resume('Fight');
    this.scene.stop();
  }
}
