import Phaser from 'phaser';
import { W, H, FLOOR_Y } from '../config.js';
import { drawBackground } from '../fx/background.js';
import { txtPx, txtTh, neonButton, addToggles, openGuide, drawExpBar } from '../fx/ui.js';
import { api } from '../core/api.js';
import { sfx, music } from '../fx/sound.js';
import { getStage } from '../fx3d/stage.js';

export class Menu extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    const stats = this.registry.get('stats');
    music.start();
    const stage = getStage(this.game);
    if (stage) { stage.show(); stage.ensureBoss(); stage.setMode('menu'); }      // เมนู 3D: ปีศาจหมุนกลางฉาก
    else {                                                                         // ฉุกเฉิน (ไม่มี WebGL)
      drawBackground(this);
      this.add.image(W / 2, 270, 'glow').setTint(0xff2a6d).setScale(7).setAlpha(.5).setBlendMode('ADD');
      const boss = this.add.image(W / 2, 372, 'boss').setOrigin(.5, 1).setScale(11);
      this.tweens.add({ targets: boss, y: 382, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }

    const title = txtPx(this, W / 2, 70, 'BOSS MIND', 60, '#ff3d7f', { stroke: '#38e8ff', strokeThickness: 6 });
    title.setShadow(0, 0, '#ff3d7f', 24, true, true);
    this.tweens.add({ targets: title, scale: { from: 1, to: 1.04 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    drawExpBar(this, W / 2, 496, stats, 300, true);      // หลอดเลเวลบอส: ย่อและอยู่ด้านล่าง

    const play = neonButton(this, W / 2, 392, 360, 56, 'INSERT COIN ▶', () => this.scene.start('CharSelect'), { color: 0xffd23f, size: 20, font: 'px' });
    this.tweens.add({ targets: play, scale: { from: 1, to: 1.06 }, duration: 600, yoyo: true, repeat: -1 });
    neonButton(this, W / 2, 446, 260, 38, '📖 คู่มือท่าต่อสู้', () => openGuide(this), { size: 18 });
    addToggles(this, W - 90, 28);
    txtPx(this, W - 14, H - 14, 'CREATED BY NOLSTALGIA', 8, '#8f9bd8').setOrigin(1, .5).setAlpha(.85);
    this.board();
    this.input.once('pointerdown', () => sfx.unlock());
    }

  /** สกอร์บอร์ด: ผู้ชนะก่อน แล้วเรียงตามคะแนน */
  async board() {
    const x = 700, y = 150, w = 240;
    const g = this.add.graphics();
    g.fillStyle(0x000000, .6).fillRoundedRect(x, y, w, 230, 10).lineStyle(2, 0xffd23f, .7).strokeRoundedRect(x, y, w, 230, 10);
    txtPx(this, x + w / 2, y + 20, '🏆 RANKING', 12, '#ffd23f');
    const lb = await api.leaderboard();
    if (!this.scene.isActive()) return;
    if (!lb.top.length) return txtTh(this, x + w / 2, y + 110, 'ยังไม่มีใครบันทึกคะแนน', 15, '#8892c8');
    lb.top.slice(0, 8).forEach((r, i) => {
      const yy = y + 48 + i * 22, col = r.won ? '#5fff9a' : '#cfd4ff';
      txtPx(this, x + 12, yy, String(i + 1), 9, '#ffd23f').setOrigin(0, .5);
      txtTh(this, x + 32, yy, r.player.replace(/#\d+$/, ''), 13, col).setOrigin(0, .5);
      txtPx(this, x + w - 12, yy, String(r.score), 9, col).setOrigin(1, .5);
    });
    txtTh(this, x + w / 2, y + 218, `ผู้ท้าชิง ${lb.total} คน · ชนะบอส ${lb.wins}`, 12, '#8892c8');
  }
}
