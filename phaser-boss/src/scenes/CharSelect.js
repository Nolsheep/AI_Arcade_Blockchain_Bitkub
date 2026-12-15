import Phaser from 'phaser';
import { W, H } from '../config.js';
import { drawBackground } from '../fx/background.js';
import { FIGHTERS, ACCESSORIES, makeFighter } from '../fx/textures.js';
import { txtPx, txtTh, neonButton, addToggles, startFight } from '../fx/ui.js';
import { drawMoveIcon, drawAccIcon } from '../fx/icons.js';
import { sfx } from '../fx/sound.js';
import { getStage } from '../fx3d/stage.js';
import { CARDS, cardById, ownedCardIds } from '../core/cards.js';

const AURAS = ['', '#38e8ff', '#ff3d7f', '#ffd23f', '#3dff8a', '#b46bff', '#ff8a3d'];
const hexc = s => Phaser.Display.Color.HexStringToColor(s || '#ffffff').color;

export class CharSelect extends Phaser.Scene {
  constructor() { super('CharSelect'); }
  create() {
    this.me = { ...this.registry.get('me') };
    this.stage = getStage(this.game);
    if (this.stage) { this.stage.show(); this.stage.ensureBoss(); this.stage.setHero(this.me.char, this.me.acc, this.me.aura); this.stage.setMode('select'); }
    else drawBackground(this);
    txtPx(this, W / 2, 36, 'CHOOSE FIGHTER', 22, '#38e8ff');
    addToggles(this, W - 90, 28);
    if (!this.stage) {                                  // ฉุกเฉินแบบ 2D
      makeFighter(this, 'me', this.me.char, this.me.acc);
      this.aura = this.add.image(190, 300, 'glow').setScale(5).setBlendMode('ADD').setAlpha(.7);
      this.prev = this.add.image(190, 390, 'me').setOrigin(.5, 1).setScale(12);
    } else {                                            // ลากเพื่อหมุนโมเดล 3D
      txtTh(this, 190, 112, 'ลากเพื่อหมุนดูตัวละคร 360°', 14, '#9aa3dd');
      const z = this.add.zone(190, 290, 340, 330).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => { this.dragging = true; });
      this.input.on('pointerup', () => { this.dragging = false; });
      this.input.on('pointermove', p => { if (this.dragging && p.isDown) this.stage.rotateHero(p.x - p.prevPosition.x); });
      this.nameTxt = txtTh(this, 190, 440, '', 20, '#ffd23f', { stroke: '#000', strokeThickness: 5 });
      this.clsTxt = txtPx(this, 190, 463, '', 9, '#38e8ff');
    }
    this.input_ = this.add.dom(190, 497).createFromHTML(
      `<input id="nm" maxlength="12" placeholder="ตั้งชื่อนักสู้" value="${this.me.name === 'ผู้ท้าชิง' ? '' : this.me.name}"
        style="width:210px;padding:8px;border-radius:8px;border:2px solid #38e8ff;background:#12123aee;color:#fff;font-size:17px;text-align:center;outline:none">`);
    // การ์ดตัวละคร (ตราคลาสวาดเอง)
    txtTh(this, 640, 80, 'เลือกนักสู้', 18, '#8892c8');
    this.cards = {};
    Object.entries(FIGHTERS).forEach(([id, F], i) => {
      const x = 500 + (i % 3) * 150, y = 140 + Math.floor(i / 3) * 100;
      const bg = this.add.graphics(), g = this.add.graphics(), col = hexc(F.gl);
      g.fillStyle(col, .14); const hx = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; hx.push([x + Math.cos(a) * 26, y - 14 + Math.sin(a) * 26]); }
      g.beginPath(); hx.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fillPath(); g.lineStyle(2, col, .9); g.strokePath();
      drawMoveIcon(g, F.icon, x, y - 14, 14, col);
      txtTh(this, x, y + 22, F.name, 15, '#ffffff', { fontStyle: 'bold' });
      txtPx(this, x, y + 38, F.cls, 6, F.gl);
      const z = this.add.zone(x, y, 136, 92).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => { this.me.char = id; sfx.select(); this.sync(); });
      this.cards[id] = { bg, x, y };
    });
    txtTh(this, 640, 318, 'สีออร่า (ช่องแรก = สีธีมตัวละคร)', 16, '#8892c8');
    this.auras = AURAS.map((a, i) => {
      const x = 515 + i * 48, y = 352, g = this.add.graphics();
      const z = this.add.zone(x, y, 44, 44).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => { this.me.aura = a; sfx.select(); this.sync(); });
      return { g, x, y, a };
    });
    txtTh(this, 640, 396, 'เครื่องประดับ', 18, '#8892c8');
    this.accs = ACCESSORIES.map(([id], i) => {
      const x = 530 + i * 58, y = 432, g = this.add.graphics(), ic = this.add.graphics();
      drawAccIcon(ic, id, x, y, 11, 0xdde3ff);
      const z = this.add.zone(x, y, 50, 50).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => { this.me.acc = id; sfx.select(); this.sync(); });
      return { g, x, y, id };
    });
    // การ์ดท่า: เลือกสวมการ์ดที่ได้จากการชนะบอส (เก็บในเบราว์เซอร์ ไม่ต้องมีกระเป๋า)
    const owned = ownedCardIds(); this.cardTxt = txtTh(this, 640, 472, '', 13, '#ffd23f');
    if (!owned.length) this.me.card = undefined;
    const showCard = () => { const c = cardById(this.me.card); this.cardTxt.setText(c ? `🃏 ${c.name} — ${c.desc}` : (owned.length ? '🃏 ไม่สวมการ์ด' : '🃏 ชนะบอสเพื่อรับการ์ดท่า')).setColor(c ? c.color : '#8892c8'); };
    if (owned.length) neonButton(this, 462, 502, 150, 36, '🃏 เปลี่ยนการ์ด', () => { const opts = [undefined, ...owned], i = opts.indexOf(this.me.card); this.me.card = opts[(i + 1) % opts.length]; sfx.select(); showCard(); }, { size: 13 });
    showCard();
    neonButton(this, 700, 502, 300, 48, 'FIGHT ▶', () => this.go(), { color: 0xffd23f, size: 18, font: 'px' });
    neonButton(this, 90, 40, 130, 36, '◀ กลับ', () => this.scene.start('Menu'), { size: 16 });
    this.sync();
  }
  sync() {
    const { char, aura, acc } = this.me, c = hexc(aura);
    if (this.stage) {
      this.stage.setHero(char, acc, aura);
      this.nameTxt.setText(FIGHTERS[char].name); this.clsTxt.setText(FIGHTERS[char].cls); this.clsTxt.setColor(FIGHTERS[char].gl);
    } else { makeFighter(this, 'me', char, acc); this.prev.setTexture('me'); this.aura.setTint(c); }
    const box = (g, x, y, w, h, on, col = 0xffd23f) => g.clear().lineStyle(on ? 4 : 2, on ? col : 0x345, 1).fillStyle(0x12123a, .8).fillRoundedRect(x - w / 2, y - h / 2, w, h, 10).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 10);
    Object.entries(this.cards).forEach(([id, o]) => box(o.bg, o.x, o.y, 136, 92, id === char));
    this.auras.forEach(o => {
      o.g.clear();
      if (o.a === '') {            // ช่อง "ธีม": วงสลับสีตามตัวละคร
        const gl = hexc(FIGHTERS[char].gl); o.g.fillStyle(0x1a1a3a, 1).fillCircle(o.x, o.y, 15).lineStyle(3, gl, 1).strokeCircle(o.x, o.y, 11).fillStyle(gl, .9).fillCircle(o.x, o.y, 5);
      } else o.g.fillStyle(hexc(o.a), 1).fillCircle(o.x, o.y, 15);
      o.g.lineStyle(o.a === aura ? 4 : 1, 0xffffff, o.a === aura ? 1 : .3).strokeCircle(o.x, o.y, 19);
    });
    this.accs.forEach(o => box(o.g, o.x, o.y, 50, 50, o.id === acc));
  }
  go() {
    const el = this.input_.getChildByID('nm');
    this.me.name = (el?.value || '').trim().slice(0, 12) || 'ผู้ท้าชิง';
    this.registry.set('me', this.me);
    try { localStorage.setItem('bossme2', JSON.stringify(this.me)); } catch {}
    startFight(this);
  }
}
