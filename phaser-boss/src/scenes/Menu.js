import Phaser from 'phaser';
import { W, H } from '../config.js';
import { txtPx, txtTh, addToggles, openGuide, drawExpBar } from '../fx/ui.js';
import { api } from '../core/api.js';
import { sfx, music, isMuted, toggleMute } from '../fx/sound.js';
import { getStage } from '../fx3d/stage.js';

/** หน้าเมนูหลัก: ภาพโปสเตอร์เป็นฉากหลัง (บอสใหญ่ + ตัวละคร 6 ตัว) + เมนูที่กดได้จริงทับกรอบเมนูในภาพ */
export class Menu extends Phaser.Scene {
  constructor() { super('Menu'); }
  preload() { this.load.image('menubg', 'menu-bg.jpg'); }
  create() {
    const stats = this.registry.get('stats');
    music.start();
    getStage(this.game)?.hide();                         // เมนูใช้ภาพนิ่ง ไม่เรนเดอร์ 3D (ประหยัดเครื่อง)
    const bg = this.add.image(W / 2, H / 2, 'menubg').setDisplaySize(W, H);
    this.tweens.add({ targets: bg, scaleX: bg.scaleX * 1.025, scaleY: bg.scaleY * 1.025, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.add.particles(0, 0, 'spark', { x: { min: 0, max: W }, y: H + 10, speedY: { min: -60, max: -20 }, speedX: { min: -10, max: 10 }, lifespan: 5000, scale: { start: .5, end: 0 }, alpha: { start: .7, end: 0 }, tint: [0xff3d7f, 0x38e8ff, 0xb46bff], frequency: 160, blendMode: 'ADD' });

    // ปิดกรอบเมนูที่อยู่ในภาพ แล้ววาดเมนูจริงทับ
    const g = this.add.graphics();
    g.fillStyle(0x07061c, 1).fillRoundedRect(16, 384, 236, 146, 8);
    g.lineStyle(2, 0x38e8ff, .9).strokeRoundedRect(20, 388, 228, 138, 6);
    g.lineStyle(1, 0xff3d7f, .8).strokeRoundedRect(24, 392, 220, 130, 4);

    const item = (y, label, onClick, { big = false, color = 0x38e8ff } = {}) => {
      const w = 206, h = big ? 36 : 26, x = 134, c = this.add.container(x, y);
      const box = this.add.graphics();
      const paint = hot => {
        box.clear();
        box.fillStyle(color, hot ? .38 : (big ? .22 : .08)).fillRoundedRect(-w / 2, -h / 2, w, h, 4);
        box.lineStyle(big ? 3 : 2, color, hot || big ? 1 : .55).strokeRoundedRect(-w / 2, -h / 2, w, h, 4);
      };
      paint(false);
      const t = txtPx(this, big ? 8 : 0, 1, label, big ? 12 : 9, hot0(big), { stroke: '#000', strokeThickness: 3 });
      const arrow = big ? txtPx(this, -w / 2 + 16, 1, '▶', 11, '#ffd23f') : null;
      c.add([box, t, ...(arrow ? [arrow] : [])]).setSize(w, h).setInteractive({ useHandCursor: true });
      c.on('pointerover', () => { paint(true); t.setColor('#ffffff'); });
      c.on('pointerout', () => { paint(false); t.setColor(hot0(big)); });
      c.on('pointerdown', () => { sfx.select(); onClick(t); });
      if (big) this.tweens.add({ targets: arrow, x: arrow.x + 4, duration: 450, yoyo: true, repeat: -1 });
      return c;
    };
    const hot0 = big => (big ? '#ffffff' : '#bfe9ff');
    item(412, 'START GAME', () => this.scene.start('CharSelect'), { big: true, color: 0xffd23f });
    item(446, 'HOW TO PLAY', () => openGuide(this));
    item(474, 'RANKING', () => this.toggleRank());
    item(502, isMuted() ? 'SOUND: OFF' : 'SOUND: ON', t => { toggleMute(); t.setText(isMuted() ? 'SOUND: OFF' : 'SOUND: ON'); });
    this.input.keyboard.on('keydown-ENTER', () => this.scene.start('CharSelect'));
    this.input.keyboard.on('keydown-SPACE', () => this.scene.start('CharSelect'));

    drawExpBar(this, 560, 486, stats, 250, true);          // หลอดเลเวลบอส
    txtPx(this, 560, H - 7, 'CREATED BY NOLSTALGIA', 6, '#8f9bd8').setAlpha(.8);
    addToggles(this, 628, 22);
    this.board();
    this.input.once('pointerdown', () => sfx.unlock());
  }

  toggleRank() { this.rankObjs?.forEach(o => o.setVisible(!o.visible)); }

  /** อันดับผู้เล่น (ซ่อนไว้ กดปุ่ม RANKING เพื่อเปิด/ปิด): ผู้ชนะก่อน แล้วเรียงตามคะแนน */
  async board() {
    const lb = await api.leaderboard();
    if (!this.scene.isActive()) return;
    const before = new Set(this.children.list);
    const x = 690, y = 120, w = 250;
    const g = this.add.graphics();
    g.fillStyle(0x05051a, .88).fillRoundedRect(x, y, w, 238, 10).lineStyle(2, 0xffd23f, .85).strokeRoundedRect(x, y, w, 238, 10);
    txtPx(this, x + w / 2, y + 22, '🏆 RANKING', 12, '#ffd23f');
    if (!lb.top.length) txtTh(this, x + w / 2, y + 120, 'ยังไม่มีใครบันทึกคะแนน', 15, '#8892c8');
    else lb.top.slice(0, 8).forEach((r, i) => {
      const yy = y + 52 + i * 22, col = r.won ? '#5fff9a' : '#cfd4ff';
      txtPx(this, x + 12, yy, String(i + 1), 9, '#ffd23f').setOrigin(0, .5);
      txtTh(this, x + 32, yy, r.player.replace(/#\d+$/, ''), 13, col).setOrigin(0, .5);
      txtPx(this, x + w - 12, yy, String(r.score), 9, col).setOrigin(1, .5);
    });
    if (lb.top.length) txtTh(this, x + w / 2, y + 224, `ผู้ท้าชิง ${lb.total} คน · ชนะบอส ${lb.wins}`, 12, '#8892c8');
    this.rankObjs = this.children.list.filter(o => !before.has(o)).map(o => o.setDepth(30).setVisible(true));
    this.rankObjs.forEach(o => o.setVisible(false));
  }
}
