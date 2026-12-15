import Phaser from 'phaser';
import { W, H, FLOOR_Y, ROUND_MS, FONT_PX } from '../config.js';
import { MOVES, TH, ICON, COLOR, BEATS, losesTo, resolve } from '../core/moves.js';
import { BossBrain, EXPERT_TH } from '../core/bossBrain.js';
import { api } from '../core/api.js';
import { pick as pickLine } from '../core/taunts.js';
import { drawBackground } from '../fx/background.js';
import { makeFighter, FIGHTERS } from '../fx/textures.js';
import { txtPx, txtTh, floatText, wrapThai, addToggles, openGuide } from '../fx/ui.js';
import { sfx, music } from '../fx/sound.js';
import { voice } from '../fx/voice.js';
import { drawMoveIcon, NAME_EN } from '../fx/icons.js';
import { getStage } from '../fx3d/stage.js';
import { cardById, bossMoveHook, applyCard } from '../core/cards.js';

const PX = 230, BX = 730, LP = 405, LB = 555;       // ตำแหน่งยืน / ตำแหน่งพุ่งเข้าชน
const KEYS = { '1': 0, '2': 1, '3': 2, '4': 3, j: 0, k: 1, l: 2, ';': 3 };
const hex = s => Phaser.Display.Color.HexStringToColor(s).color;

export class Fight extends Phaser.Scene {
  constructor() { super('Fight'); }

  create() {
    this.me = this.registry.get('me');
    this.stats = this.registry.get('stats');
    this.cfg = this.registry.get('config');
    this.brain = new BossBrain(this.stats);
    this.profile = null; this.streakRead = 0;
    api.profile(this.me.name).then(pf => { this.profile = pf; this.brain.setProfile(pf); });   // บอสจำผู้เล่นข้ามแมตช์
    Object.assign(this, { hist: [], php: 100, bhp: 100, round: 0, score: 0, busy: true, over: false, left: ROUND_MS, shown: { p: 100, b: 100 }, lastTick: 4, lastAdapt: -9, adapt: null, streak: 0, raged: false, _lowSaid: false, lastReason: '' });
    makeFighter(this, 'me', this.me.char, this.me.acc);
    this.cameras.main.fadeIn(300);
    music.start();

    // โหมด 3D (Three.js) ถ้าเปิดไว้และเครื่องรองรับ; ไม่เช่นนั้นใช้ฉาก 2D เดิม
    this.stage = getStage(this.game);   // 3D อย่างเดียว (ถ้า WebGL ใช้ไม่ได้จริงๆ จะตกไปใช้ฉาก 2D ฉุกเฉิน)
    if (!this.stage) drawBackground(this);
    this.buildFighters();
    if (this.stage) {
      // สไปรต์ 2D กลายเป็น "พร็อกซี" (มองไม่เห็น) ที่ขับโมเดล 3D
      [this.player, this.boss, this.pGlow, this.bGlow].forEach(o => o.setVisible(false));
      this.stage.onSlow = null;
      this.stage.setFighters(this.me.char, this.me.acc, this.me.aura); this.stage.setProxies(this.player, this.boss); this.stage.show();
      const cam = this.cameras.main, origShake = cam.shake.bind(cam);
      cam.shake = (d, i, ...r) => { this.stage.shake(d, i); return origShake(d, i * .3, ...r); };
      this.events.once('shutdown', () => this.stage?.hide());
    }
    this.buildHud();
    this.buildButtons();
    addToggles(this, W / 2 - 36, 66, { guide: true });

    this.input.keyboard.on('keydown', e => {
      const k = KEYS[e.key.toLowerCase()];
      if (k !== undefined) this.choose(MOVES[k]);
      else if (e.key.toLowerCase() === 'h') openGuide(this);
    });

    this.time.delayedCall(1800, () => this.say('', 'start'));
    this.intro().then(() => this.nextRound());
  }

  // ---------- สร้างฉาก ----------
  buildFighters() {
    const aura = hex(this.me.aura || FIGHTERS[this.me.char].gl);
    if (!this.stage) { this.add.ellipse(PX, FLOOR_Y + 4, 140, 22, 0x000000, .55).setDepth(0); this.add.ellipse(BX, FLOOR_Y + 4, 200, 26, 0x000000, .55).setDepth(0); }
    this.pGlow = this.add.image(PX, FLOOR_Y - 70, 'glow').setTint(aura).setScale(3).setAlpha(.55).setBlendMode('ADD').setDepth(1);
    this.bGlow = this.add.image(BX, FLOOR_Y - 100, 'glow').setTint(0xff2a2a).setScale(4.2).setAlpha(.4).setBlendMode('ADD').setDepth(1);
    this.player = this.add.image(PX, FLOOR_Y, 'me').setOrigin(.5, 1).setScale(7).setDepth(5);
    this.boss = this.add.image(BX, FLOOR_Y, 'boss').setOrigin(.5, 1).setScale(9).setDepth(5);
    this.tweens.add({ targets: this.pGlow, alpha: { from: .35, to: .7 }, scale: { from: 2.8, to: 3.3 }, duration: 800, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: this.bGlow, alpha: { from: .25, to: .6 }, scale: { from: 3.8, to: 4.6 }, duration: 1100, yoyo: true, repeat: -1 });
    this.idle(this.player, 7, 1.6); this.idle(this.boss, 9, 2.2);
    // ออร่าลอยรอบผู้เล่น
    this.add.particles(PX, FLOOR_Y - 10, 'spark', {
      x: { min: -40, max: 40 }, speedY: { min: -60, max: -25 }, lifespan: 900, scale: { start: .5, end: 0 },
      alpha: { start: .9, end: 0 }, tint: aura, frequency: 70, blendMode: 'ADD',
    }).setDepth(4);
    this.add.particles(BX, FLOOR_Y - 10, 'spark', {
      x: { min: -70, max: 70 }, speedY: { min: -70, max: -30 }, lifespan: 1100, scale: { start: .6, end: 0 },
      alpha: { start: .8, end: 0 }, tint: [0xff2a2a, 0xb46bff], frequency: 60, blendMode: 'ADD',
    }).setDepth(4);
  }
  idle(img, s, amp) {
    this.tweens.add({ targets: img, scaleY: { from: s, to: s + amp * .05 }, duration: 600 + Math.random() * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  buildHud() {
    this.hud = this.add.graphics().setDepth(40);
    const F = FIGHTERS[this.me.char], glc = hex(this.me.aura || F.gl);
    txtTh(this, 86, 17, `${this.me.name}`, 19, '#fff', { stroke: '#000', strokeThickness: 4, fontStyle: 'bold' }).setOrigin(0, .5).setDepth(41);
    txtPx(this, 86, 70, F.cls, 7, '#' + glc.toString(16).padStart(6, '0')).setOrigin(0, .5).setDepth(41);
    txtTh(this, W - 86, 17, 'จอมมาร MIND', 19, '#ff7aa8', { stroke: '#000', strokeThickness: 4, fontStyle: 'bold' }).setOrigin(1, .5).setDepth(41);
    txtPx(this, W - 86, 70, 'ABYSSAL OVERLORD', 7, '#ff7aa8').setOrigin(1, .5).setDepth(41);
    // ตราประจำตัวละคร (หกเหลี่ยมเรืองแสง) ซ้ายและขวา
    const emb = this.add.graphics().setDepth(41), hx = (cx, cy, r) => { emb.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; k ? emb.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : emb.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } emb.closePath(); };
    [[42, glc, F.icon], [W - 42, 0xff3d7f, 'THROW']].forEach(([cx, col, ic]) => {
      emb.fillStyle(0x0a0a22, .95); hx(cx, 44, 30); emb.fillPath(); emb.fillStyle(col, .18); hx(cx, 44, 24); emb.fillPath();
      emb.lineStyle(3, col, 1); hx(cx, 44, 30); emb.strokePath(); emb.lineStyle(1, col, .5); hx(cx, 44, 24); emb.strokePath();
      drawMoveIcon(emb, ic, cx, 44, 13, col);
    });
    this.verTxt = txtPx(this, W - 42, 88, `LV.${this.stats.bossLevel ?? 0}`, 9, '#ffd23f').setOrigin(.5).setDepth(41);
    this.rndTxt = txtPx(this, W / 2, 22, 'R0', 16, '#38e8ff').setDepth(41);
    this.cdG = this.add.graphics().setDepth(41); this.cdTxt = txtPx(this, W / 2, 112, '5', 22, '#ffffff', { stroke: '#000', strokeThickness: 6 }).setDepth(42);
    const cd = cardById(this.me.card);
    if (cd) txtTh(this, W / 2, 142, `🃏 ${cd.name} · ${cd.desc}`, 13, cd.color, { stroke: '#000', strokeThickness: 3 }).setOrigin(.5).setDepth(41);
    this.scoreTxt = txtPx(this, 42, 88, 'SCORE 0', 9, '#ffd23f').setOrigin(0, .5).setDepth(41);
    this.vig = this.add.image(W / 2, H / 2, 'vignette').setDisplaySize(W, H).setAlpha(0).setDepth(39);
    this.drawBars();
    // ข้อความล่าง
    this.logTxt = txtTh(this, W / 2, 400, '', 22, '#ffffff', { stroke: '#000', strokeThickness: 5 }).setDepth(41);
    this.readTxt = txtTh(this, W / 2, 428, '', 17, '#ffd23f', { stroke: '#000', strokeThickness: 4 }).setDepth(41);
    this.timerG = this.add.graphics().setDepth(41);
    this.drawTimer();
  }
  drawBars() {
    const g = this.hud.clear(), SL = 14;
    const bar = (x0, w, v, col, rtl) => {
      const P = (x, y) => rtl ? [W - x, y] : [x, y];                       // กระจกซ้าย-ขวา
      const poly = (x, wd, y0, y1, fill) => { const a = P(x, y0), b = P(x + wd, y0), c = P(x + wd - SL, y1), d = P(x - 0, y1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); fill ? g.fillPath() : g.strokePath(); };
      g.fillStyle(0x000000, .75); poly(x0 - 4, w + 8, 33, 64, true);
      g.fillStyle(0x2a0a22, 1); poly(x0, w, 38, 59, true);
      const fw = Math.max(0, w * v / 100), c2 = v < 30 ? 0xff3030 : col;
      if (fw > 0) { g.fillStyle(c2, 1); poly(x0, fw, 38, 59, true); g.fillStyle(0xffffff, .28); poly(x0, fw, 38, 45, true); g.fillStyle(c2, .35); poly(x0, fw, 38, 59, false); }
      g.lineStyle(1, 0x000000, .55); for (let k = 1; k < 10; k++) { const a = P(x0 + w * k / 10, 38), b = P(x0 + w * k / 10 - SL, 59); g.lineBetween(a[0], a[1], b[0], b[1]); }
      g.lineStyle(3, 0xdfe6ff, 1); poly(x0 - 4, w + 8, 33, 64, false);
      g.lineStyle(2, col, .9); const t1 = P(x0 + 6, 31), t2 = P(x0 + 90, 31); g.lineBetween(t1[0], t1[1], t2[0], t2[1]);
    };
    bar(84, 330, this.shown.p, 0x38e8ff, false);
    bar(84, 330, this.shown.b, 0xff3d7f, true);
  }
  drawMind(P, actual) {
    if (!this.mind) return;
    const g = this.mind.clear();
    g.fillStyle(0x000000, .35).fillRoundedRect(20, 90, 168, 106, 8).lineStyle(1, 0xffd23f, .5).strokeRoundedRect(20, 90, 168, 106, 8);
    MOVES.forEach((m, i) => {
      const y = 120 + i * 16, v = P ? P[m] : 0;
      g.fillStyle(0x222244, 1).fillRect(46, y - 4, 98, 8);
      g.fillStyle(m === actual ? 0xffd23f : COLOR[m], 1).fillRect(46, y - 4, 98 * v, 8);
      g.lineStyle(m === actual ? 2 : 1, m === actual ? 0xffffff : 0x445, 1).strokeRect(46, y - 4, 98, 8);
      this.mindPct[i].setText(P ? Math.round(v * 100) + '%' : '--');
    });
  }
  /** วงนับถอยหลังเวลาคิด (กลางบน) */
  drawCountdown() {
    const g = this.cdG.clear(); if (this.busy || this.over) { this.cdTxt.setVisible(false); return; }
    const f = Math.max(0, this.left / ROUND_MS), col = f < .3 ? 0xff3d3d : f < .6 ? 0xffd23f : 0x38e8ff;
    g.fillStyle(0x05051a, .72).fillCircle(W / 2, 112, 30); g.lineStyle(5, 0xffffff, .16).strokeCircle(W / 2, 112, 25);
    g.lineStyle(5, col, 1); g.beginPath(); g.arc(W / 2, 112, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f, false); g.strokePath();
    this.cdTxt.setVisible(true).setText(String(Math.ceil(this.left / 1000))).setColor('#' + col.toString(16).padStart(6, '0'));
  }
  drawTimer() {
    const g = this.timerG.clear(), f = Math.max(0, this.left / ROUND_MS);
    g.fillStyle(0x222233, 1).fillRect(18, 450, 924, 7);
    g.fillStyle(f < .33 ? 0xff3d3d : 0x38e8ff, 1).fillRect(18, 450, 924 * f, 7);
  }

  buildButtons() {
    const KEY = ['1 · J', '2 · K', '3 · L', '4 · ;'];
    this.btns = MOVES.map((m, i) => {
      const w = 222, h = 66, x = 18 + w / 2 + i * (w + 12), y0 = 497, col = COLOR[m], hexCol = '#' + col.toString(16).padStart(6, '0'), cut = 15, DEP = 9;
      const c = this.add.container(x, y0).setDepth(42);
      const shadow = this.add.ellipse(0, h / 2 + DEP + 6, w * .92, 16, 0x000000, .5);
      const g = this.add.graphics(), sheen = this.add.graphics(), ico = this.add.graphics(), mini = this.add.graphics();
      const halo = this.add.image(-w / 2 + 36, -1, 'glow').setTint(col).setScale(1.25).setAlpha(.55).setBlendMode('ADD');
      const shape = (gg, dy = 0, ins = 0) => { const a = w / 2 - ins, b = h / 2 - ins; gg.beginPath(); gg.moveTo(-a + cut, -b + dy); gg.lineTo(a, -b + dy); gg.lineTo(a, b - cut + dy); gg.lineTo(a - cut, b + dy); gg.lineTo(-a, b + dy); gg.lineTo(-a, -b + cut + dy); gg.closePath(); };
      const paint = hot => {
        g.clear();
        for (let k = DEP; k >= 1; k--) { g.fillStyle(k === DEP ? 0x02020a : k % 2 ? 0x0b0b24 : 0x10102e, 1); shape(g, k); g.fillPath(); }   // ความหนาของการ์ด
        g.fillStyle(0x181850, 1); shape(g, 0); g.fillPath();                                                   // ผิวหน้า
        g.fillStyle(col, hot ? .28 : .12); shape(g, 0, 3); g.fillPath();
        g.fillStyle(0xffffff, hot ? .14 : .07); g.fillRect(-w / 2 + cut, -h / 2 + 2, w - cut - 3, 10);        // ไฮไลต์ด้านบน (ขอบเอียง)
        g.fillStyle(col, hot ? .35 : .16); g.fillRect(-w / 2 + 4, -h / 2 + 4, 66, h - 8);                         // แถบไอคอน
        g.lineStyle(hot ? 4 : 2.5, col, 1); shape(g, 0); g.strokePath();
        g.lineStyle(1, 0xffffff, .35); g.lineBetween(-w / 2 + cut + 2, -h / 2 + 3, w / 2 - 4, -h / 2 + 3);
        g.lineStyle(1, col, .5); shape(g, 0, 5); g.strokePath();
        g.fillStyle(col, 1); g.fillRect(-w / 2 + cut + 4, -h / 2 - 2, 52, 3); g.fillRect(w / 2 - 44, h / 2 - 2, 30, 3);
        ico.clear(); drawMoveIcon(ico, m, -w / 2 + 36, -1, 22, hot ? 0xffffff : col);
      };
      paint(false);
      mini.lineStyle(1, col, .45); mini.lineBetween(-w / 2 + 72, 7, w / 2 - 12, 7);
      const lab = (txt, xx, color) => txtTh(this, xx, 22, txt, 11, color).setOrigin(0, .5);
      lab('ชนะ', -w / 2 + 74, '#5fff9a'); BEATS[m].forEach((x2, k) => drawMoveIcon(mini, x2, -w / 2 + 106 + k * 17, 22, 6, COLOR[x2]));
      lab('แพ้', w / 2 - 112, '#ff7a7a'); losesTo(m).forEach((x2, k) => drawMoveIcon(mini, x2, w / 2 - 84 + k * 17, 22, 6, COLOR[x2]));
      const nm = txtTh(this, -w / 2 + 74, -16, TH[m], 25, '#ffffff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0, .5);
      const en = txtPx(this, -w / 2 + 74, -1, NAME_EN[m], 8, hexCol).setOrigin(0, .5);
      const hint = txtPx(this, w / 2 - 12, -h / 2 + 14, KEY[i], 8, '#9aa3dd').setOrigin(1, .5);
      c.add([shadow, g, halo, ico, sheen, mini, nm, en, hint]).setSize(w, h + DEP).setInteractive({ useHandCursor: true });
      // ประกายสแกนพาดผ่าน + เถ้าถ่านลอยขึ้น
      c.sheenDraw = t => { sheen.clear(); const k = ((t / 1800 + i * .23) % 1), cx = -w / 2 + cut + k * (w + 40) - 20; sheen.fillStyle(0xffffff, .13 + (c.hot ? .1 : 0)); const x1 = Math.max(-w / 2 + cut, cx), x2 = Math.min(w / 2 - 4, cx + 26); if (x2 > x1) sheen.fillRect(x1, -h / 2 + 4, x2 - x1, h - 8); };
      this.add.particles(x, y0 + 22, 'spark', { x: { min: -w / 2 + 14, max: w / 2 - 14 }, speedY: { min: -26, max: -10 }, lifespan: 1100, scale: { start: .32, end: 0 }, alpha: { start: .7, end: 0 }, tint: col, frequency: 260, blendMode: 'ADD' }).setDepth(41);
      c.on('pointerover', () => { if (!c.on_) return; c.hot = true; paint(true); this.tweens.add({ targets: c, scale: 1.07, y: y0 - 12, duration: 130, ease: 'Back.out' }); halo.setAlpha(.95); });
      c.on('pointerout', () => { c.hot = false; paint(false); this.tweens.add({ targets: c, scale: 1, y: c.on_ ? y0 : y0 + 6, duration: 130 }); halo.setAlpha(.55); });
      c.on('pointerdown', () => this.choose(m));
      c.paint = paint; c.col = col; c.y0 = y0; c.halo = halo; c.shadow = shadow; c.phase = i * 1.3; c.hot = false;
      return c;
    });
    if (this._btnUpd) this.events.off('update', this._btnUpd);
    this._btnUpd = (t) => { if (!this.btns) return; this.btns.forEach(c => { if (!c.scene) return; c.sheenDraw(t); if (c.on_ && !c.hot) c.y = c.y0 + Math.sin(t / 520 + c.phase) * 2.2; c.halo.setScale(1.25 + Math.sin(t / 380 + c.phase) * .08); }); };
    this.events.on('update', this._btnUpd);
  }
  /** ปุ่มที่ถูกเลือก: กระแทกลง วาบแสง และคลื่นกระจาย */
  pressFx(m) {
    const c = this.btns[MOVES.indexOf(m)]; if (!c) return;
    c.hot = true; c.paint(true);
    this.tweens.add({ targets: c, scale: { from: .92, to: 1.08 }, y: c.y0 + 4, duration: 90, yoyo: true, onComplete: () => { c.hot = false; c.paint(false); c.scale = 1; } });
    const r = this.add.image(c.x, c.y0, 'ring').setTint(c.col).setBlendMode('ADD').setDepth(43).setScale(.3, .1).setAlpha(.9);
    this.tweens.add({ targets: r, scaleX: 2.4, scaleY: .7, alpha: 0, duration: 420, ease: 'Cubic.out', onComplete: () => r.destroy() });
    const p = this.add.particles(c.x, c.y0 - 10, 'spark', { speed: { min: 90, max: 260 }, angle: { min: 200, max: 340 }, lifespan: 500, scale: { start: .9, end: 0 }, tint: [c.col, 0xffffff], blendMode: 'ADD', emitting: false }).setDepth(43);
    p.explode(16); this.time.delayedCall(700, () => p.destroy());
  }
  setButtons(on) { this.btns.forEach(b => { b.on_ = on; b.setAlpha(on ? 1 : .45); if (!on) { b.hot = false; b.paint(false); this.tweens.add({ targets: b, y: b.y0 + 6, scale: 1, duration: 140 }); } }); }

  // ---------- ลูปเกม ----------
  update(_, dt) {
    // HP ต่ำ: ขอบจอแดงเต้นตามจังหวะหัวใจ
    if (this.vig) {
      const low = !this.over && this.php > 0 && this.php <= 30;
      this.vig.setAlpha(low ? .25 + .2 * Math.max(0, Math.sin(this.time.now / 260)) : 0);
      if (low && (this.hbT = (this.hbT || 0) + dt) > 1000) { this.hbT = 0; sfx.heart(); }
    }
    this.stage?.setTension(this.busy || this.over ? 0 : Math.max(0, 1 - this.left / ROUND_MS));
    if (this.busy || this.over) return;
    this.left -= dt;
    const sec = Math.ceil(this.left / 1000);
    if (sec < this.lastTick && sec >= 1 && sec <= 1) sfx.tick();
    this.lastTick = sec;
    this.drawTimer(); this.drawCountdown();
    if (this.left <= 0) this.choose('GUARD', true);
  }
  async nextRound() {
    if (this.over) return;
    this.round++; this.left = ROUND_MS;
    // ช่วง "บอสเรียนรู้": ติดท่าโปรด (≥50% ของ 6 ท่าล่าสุด) → ประกาศตอนต้นยก แล้วบล็อกท่านั้น
    const ad = this.round >= 4 && this.round - this.lastAdapt >= 4 ? this.brain.adaptation() : null;
    if (ad) {
      this.lastAdapt = this.round; this.adapt = ad;
      const line = ad.text;
      this.bubble(line); voice.speak(line); sfx.read(); this.banner('BOSS LEARNED!', 0xff3d7f);
    } this.lastTick = 4; this.rndTxt.setText('R' + this.round);
    this.logTxt.setText(''); this.setButtons(true); this.busy = false;
    this.tweens.add({ targets: this.rndTxt, scale: { from: 1.8, to: 1 }, duration: 250 });
  }

  async choose(m, late = false) {
    if (this.busy || this.over) return;
    this.busy = true; this.setButtons(false); sfx.move(); this.pressFx(m);
    const d = this.brain.decide();
    let b = d.move;
    // ถ้าบอสประกาศไว้ตอนต้นยก (ผู้เล่นติดท่าโปรด) → บอสบล็อกท่านั้นจริง ผู้เล่นยังมีเวลาเปลี่ยนท่า
    const ad = this.adapt; this.adapt = null;
    if (ad) { b = this.brain.counter(ad.move); d.move = b; d.guess = ad.move; d.P = { PUNCH: 0.05, KICK: 0.05, GUARD: 0.05, THROW: 0.05, [ad.move]: 0.85 }; }
    b = bossMoveHook(this.me.card, b, this.round, MOVES); d.move = b;       // การ์ด Mind Veil: บอสสุ่มท่า
    this.hist.push(m);
    const ac = applyCard(this.me.card, m, b, resolve(m, b), { php: this.php, used: this.windUsed });   // ผลของการ์ดท่าที่สวมอยู่
    const r = ac.r; if (ac.saved) this.windUsed = true;
    this.brain.observe(m, b, r.winner);
    const mid = 480, hy = FLOOR_Y - 90;

    // ประกาศท่า
    this.moveTag(this.player.x, 234, m); this.moveTag(this.boss.x, 150, b);
    // พุ่งเข้าชน
    // 1) เตรียมท่า: กล้องค่อยๆ เข้าหา ทั้งคู่ตั้งท่า ให้ผู้เล่นรู้สึกถึงจังหวะก่อนปะทะ
    this.pose(this.player, m, 1); this.pose(this.boss, b, -1); this.stage?.cinema('wind', 1, 1); sfx.read();
    this.verdict('— เตรียมปะทะ —', '#9aa3dd', 26, 0.34);
    await this.wait(380);
    // 2) พุ่งเข้าชน
    sfx.whoosh(); this.ghosts(this.player, LP); this.ghosts(this.boss, LB);
    this.stage?.ghostTrail('player', hex(this.me.aura || FIGHTERS[this.me.char].gl)); this.stage?.ghostTrail('boss', 0xff3d7f);
    await Promise.all([this.tw(this.player, { x: LP }, 260, 'Cubic.in'), this.tw(this.boss, { x: LB }, 260, 'Cubic.in')]);
    // ปะทะ
    this.impact(m, b, r, mid, hy);
    this.slowmo(r.winner === 'none' ? 250 : 520);
    this.verdict(r.text, r.winner === 'player' ? '#5fff9a' : r.winner === 'boss' ? '#ff7a7a' : '#ffffff', 40, 1);
    this.score += r.bd * 10;
    this.php -= r.pd; this.bhp -= r.bd;
    if (ac.heal) this.php = Math.min(100, this.php + ac.heal);
    if (ac.note) this.callout('🃏 ' + ac.note.toUpperCase(), cardById(this.me.card).color, 36, 110);
    // คอมโบ + "ชนะการอ่านใจ" (บอสทายท่าผิด)
    if (r.winner === 'player') {
      this.streak++;
      if (this.streak >= 2) { const bonus = this.streak * 20; this.score += bonus; this.callout(`COMBO x${this.streak}  +${bonus}`, '#38e8ff', 36, 150); sfx.combo(); }
      if (d.guess !== m) { this.score += 50; this.callout('OUTSMARTED! +50', '#ffd23f', 40, 190); sfx.read(); this.burst(this.boss.x, FLOOR_Y - 120, [0xffd23f, 0xffffff], 24, 380); }
    } else if (r.winner !== 'none') this.streak = 0;
    if (!this.raged && this.bhp > 0 && this.bhp <= 40) this.rage();
    this.logTxt.setText((late ? '⏱ ช้าไป! การ์ดอัตโนมัติ · ' : '') + r.text);
    this.logTxt.setColor(r.winner === 'player' ? '#5fff9a' : r.winner === 'boss' ? '#ff7a7a' : '#ffffff');
    this.readTxt.setText(`บอสอ่านใจ: คาดว่าคุณจะ${TH[d.guess]} (${Math.round(d.P[d.guess] * 100)}%) ${d.guess === m ? '— อ่านถูก!' : '— อ่านพลาด'}  ·  จาก ${d.reason}`);
    this.streakRead = d.guess === m ? this.streakRead + 1 : 0;
    this.drawMind(d.P, m); this.lastReason = d.reason; this.mindWhy?.setText('อ่านจาก: ' + d.reason);
    if (d.guess === m) sfx.read();
    this.scoreTxt.setText('SCORE ' + this.score);
    this.animateBars();
    await this.wait(950);
    // ถอย
    await Promise.all([this.tw(this.player, { x: PX }, 380, 'Cubic.out'), this.tw(this.boss, { x: BX }, 380, 'Cubic.out')]);
    this.unpose(this.player, 7); this.unpose(this.boss, 9);
    if (this.php <= 0 || this.bhp <= 0) return this.finish(this.bhp <= 0 && this.php > 0);
    if (this.streakRead >= 2 && this.round % 2 === 0) this.say('', 'readStreak');
    else if (r.winner === 'player' && d.guess !== m && this.round % 2 === 1) this.say('', 'outsmarted');
    else if (this.php <= 30 && this.php > 0 && !this._lowSaid) { this._lowSaid = true; this.say('', 'lowPlayer'); }
    else if (this.round % 3 === 0 || r.pd >= 14 || r.bd >= 14)
      this.say(r.bd >= 14 ? 'โดนผู้เล่นเล่นงานแรงๆ' : r.pd >= 14 ? 'บอสเพิ่งเล่นงานผู้เล่นแรงๆ' : 'ระหว่างการต่อสู้', r.bd >= 14 ? 'hurt' : r.pd >= 14 ? 'bigHit' : 'round');
    await this.wait(550);
    this.nextRound();
  }

  /** สโลว์โมชันช่วงปะทะ (เวลาจริง ms) */
  slowmo(ms) { this.tweens.timeScale = .28; setTimeout(() => { if (this.tweens) this.tweens.timeScale = 1; }, ms); }
  /** ป้ายผลการปะทะกลางจอ: แถบเฉียง + ตัวอักษรใหญ่ เด้งเข้า แล้วจางหาย */
  verdict(text, color, size = 40, hold = 1) {
    const g = this.add.graphics().setDepth(66), c = this.add.container(480, 178).setDepth(67);
    const t = this.add.text(0, 0, text, { fontFamily: 'Kanit', fontSize: size + 'px', color, stroke: '#000', strokeThickness: 8, fontStyle: 'bold' }).setOrigin(.5);
    const w = t.width + 120, h = size + 28; g.fillStyle(0x05051a, .72).fillPoints([{ x: -w / 2 + 18, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2 - 18, y: h / 2 }, { x: -w / 2, y: h / 2 }], true);
    g.lineStyle(2, Phaser.Display.Color.HexStringToColor(color).color, .9).strokePoints([{ x: -w / 2 + 18, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2 - 18, y: h / 2 }, { x: -w / 2, y: h / 2 }], true);
    g.setPosition(480, 178); c.add(t); g.setScale(.2, 1); c.setScale(.6).setAlpha(0);
    this.tweens.add({ targets: g, scaleX: 1, duration: 180, ease: 'Cubic.out' });
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 180, ease: 'Back.out' });
    this.time.delayedCall(hold * 1000, () => this.tweens.add({ targets: [g, c], alpha: 0, duration: 260, onComplete: () => { g.destroy(); c.destroy(); } }));
  }

  // ---------- ฉากเปิด / ท่าทาง / โหมดโกรธ ----------
  async intro() {
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x05050f, .93).setDepth(90);
    const pS = this.add.image(-160, 360, 'me').setOrigin(.5, 1).setScale(11).setDepth(91);
    const bS = this.add.image(W + 220, 380, 'boss').setOrigin(.5, 1).setScale(10).setDepth(91);
    const vs = txtPx(this, W / 2, 210, 'VS', 110, '#ffd23f', { stroke: '#ff3d7f', strokeThickness: 14 }).setDepth(92).setScale(0).setAngle(-8);
    const n1 = txtTh(this, 250, 420, this.me.name, 30, '#38e8ff', { stroke: '#000', strokeThickness: 6 }).setDepth(92).setAlpha(0);
    const n2 = txtTh(this, 710, 420, `จอมมาร MIND  LV.${this.stats.bossLevel ?? 0}`, 30, '#ff7aa8', { stroke: '#000', strokeThickness: 6 }).setDepth(92).setAlpha(0);
    const all = [dim, pS, bS, vs, n1, n2];
    sfx.select();
    this.tw(pS, { x: 250 }, 380, 'Back.out'); this.tw(bS, { x: 710 }, 380, 'Back.out');
    await this.wait(380); sfx.clash(); this.cameras.main.shake(260, .012);
    this.tweens.add({ targets: vs, scale: 1, angle: 0, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: [n1, n2], alpha: 1, duration: 250 });
    this.burst(W / 2, 230, [0xffd23f, 0xff3d7f, 0xffffff], 40, 520);
    await this.wait(1150);
    this.tweens.add({ targets: all, alpha: 0, duration: 260, onComplete: () => all.forEach(o => o.destroy()) });
    await this.wait(200);
    await this.banner('ROUND 1', 0x38e8ff);
    await this.banner('FIGHT!', 0xffd23f);
  }

  /** ท่าทางก่อนปะทะ: หมัดเอนตัว / เตะกระโดด / ทุ่มเอียงเตรียมจับ / การ์ดตั้งรับ */
  pose(spr, move, dir) {
    spr.setData('pose', move);
    const home = FLOOR_Y;
    if (move === 'PUNCH') this.tweens.add({ targets: spr, angle: dir * 10, duration: 130 });
    else if (move === 'KICK') { this.tweens.add({ targets: spr, y: home - 60, angle: dir * -12, duration: 150, yoyo: true, hold: 120 }); }
    else if (move === 'THROW') { this.tweens.add({ targets: spr, angle: dir * -9, scaleX: spr.scaleX * 1.12, duration: 150 }); }
    else { spr.setTint(0x99ddff); this.tweens.add({ targets: spr, scaleX: spr.scaleX * 1.08, duration: 120 }); }
  }
  unpose(spr, base) {
    spr.setData('pose', null); spr.clearTint(); this.tweens.add({ targets: spr, angle: 0, scaleX: base, y: FLOOR_Y, duration: 160 });
  }

  /** ข้อความเด้งกลางจอ (คอมโบ/ชนะการอ่านใจ) */
  callout(text, color, size, y) {
    const t = txtPx(this, 480, y, text, size / 2.2, color, { stroke: '#000', strokeThickness: 7 }).setDepth(70).setScale(.4);
    t.setShadow(0, 0, color, 14, true, true);
    this.tweens.add({ targets: t, scale: 1.15, duration: 160, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0, y: y - 30, duration: 450, delay: 750, onComplete: () => t.destroy() });
  }

  /** บอสเลือด ≤40%: โกรธ ฉลาดขึ้น มีไฟลุก */
  rage() {
    this.raged = true; this.brain.boost = .12;
    sfx.rage(); this.cameras.main.shake(500, .018); this.flash(0xff2200, 160);
    this.banner('RAGE MODE!', 0xff3030);
    this.bGlow.setTint(0xff6a00);
    this.add.particles(BX, FLOOR_Y - 40, 'spark', { x: { min: -80, max: 80 }, speedY: { min: -140, max: -60 }, lifespan: 700, scale: { start: 1.1, end: 0 }, alpha: { start: .9, end: 0 }, tint: [0xff3d00, 0xff9a00, 0xffd23f], frequency: 35, blendMode: 'ADD' }).setDepth(6);
    this.tweens.add({ targets: this.boss, scaleX: { from: 9, to: 9.5 }, duration: 160, yoyo: true, repeat: 3 });
    this.say('', 'rage');
  }

  // ---------- เอฟเฟกต์ ----------
  impact(m, b, r, x, y) {
    const cam = this.cameras.main;
    if (r.winner === 'none') {
      this.stage?.cinema('GUARD', 0, .8); sfx.guard(); this.stage?.vfx('GUARD', this.player.x + 70, FLOOR_Y - 110, 1, COLOR.GUARD); this.stage?.vfx('GUARD', this.boss.x - 70, FLOOR_Y - 110, -1, COLOR.GUARD); this.shield(this.player.x + 40, FLOOR_Y - 70, COLOR.GUARD); this.shield(this.boss.x - 40, FLOOR_Y - 90, COLOR.GUARD);
      this.ring(x, y, COLOR.GUARD);
    } else if (r.winner === 'clash') {
      this.stage?.cinema('CLASH', 0, .9); sfx.clash(); this.flash(0xffffff, 120); this.burst(x, y, [0xffffff, 0xffd23f, 0xff5a3d], 40, 520); this.ring(x, y, 0xffffff, 3); this.star(x, y, 0xffffff, 2.4);
      cam.shake(220, .012); this.hurt(this.player, -1, r.pd); this.hurt(this.boss, 1, r.bd); this.hitstop(90);
    } else {
      const pw = r.winner === 'player', wm = pw ? m : b, atk = pw ? this.player : this.boss, def = pw ? this.boss : this.player, dir = pw ? 1 : -1;
      const dmg = pw ? r.bd : r.pd; this.stage?.cinema(wm, dir, 1.0);
      if (wm === 'GUARD') { sfx.guard(); this.stage?.vfx('GUARD', atk.x + dir * 70, FLOOR_Y - 110, dir, COLOR.GUARD); this.shield(atk.x + dir * 40, atk.y - (pw ? 70 : 90), COLOR.GUARD); this.star(def.x, hy(def), COLOR.GUARD, 1.1); this.burst(def.x - dir * 30, hy(def), [0x38e8ff, 0xffffff], 14, 300); }
      else this.strike(wm, def.x - dir * 20, hy(def), dir);
      if (wm !== 'GUARD') cam.shake(130 + dmg * 8, .005 + dmg * .0006);
      this.hurt(def, dir, dmg); this.hitstop(40 + dmg * 3);
      if (wm === 'THROW') this.time.delayedCall(230, () => { if (!this.scene.isActive()) return; const y0 = def.y; this.tweens.add({ targets: def, y: y0 - 140, duration: 300, yoyo: true, ease: 'Quad.out' }); this.tweens.add({ targets: def, angle: dir * 360, duration: 600, ease: 'Cubic.inOut', onComplete: () => { def.angle = 0; def.y = y0; } }); });
      if (dmg >= 14) { this.flash(COLOR[wm] || 0xffffff, 90); this.zoomPunch(); }
    }
  }
  strike(move, x, y, dir) {
    const col = COLOR[move]; this.stage?.vfx(move, x, y, dir, col);
    if (move === 'PUNCH') { sfx.punch(); this.star(x, y, col, 2.2); this.burst(x, y, [col, 0xffffff, 0xffd23f], 26, 480); this.ring(x, y, col); }
    if (move === 'KICK') {
      sfx.kick(); const s = this.add.image(x, y, 'slash').setTint(col).setBlendMode('ADD').setDepth(30).setScale(.3).setAngle(dir > 0 ? -20 : 160).setFlipX(dir < 0);
      this.tweens.add({ targets: s, scale: 1.6, alpha: 0, duration: 330, ease: 'Cubic.out', onComplete: () => s.destroy() });
      this.burst(x, y, [col, 0xffffff], 28, 520); this.ring(x, y, col);
    }
    if (move === 'THROW') {
      sfx.throw();
      for (let i = 0; i < 2; i++) { const s = this.add.image(x, y, 'ring').setTint(i ? 0xffffff : col).setBlendMode('ADD').setDepth(30).setScale(.2); this.tweens.add({ targets: s, scale: 2.2 + i * .6, angle: 180, alpha: 0, duration: 520, delay: i * 90, ease: 'Cubic.out', onComplete: () => s.destroy() }); }
      this.time.delayedCall(220, () => { this.burst(x, FLOOR_Y, [col, 0xffffff], 36, 420); this.cameras.main.shake(260, .014); });
    }
  }
  burst(x, y, tint, n, speed) {
    this.stage?.debris(x, y, [].concat(tint), Math.min(n, 24), speed / 40);
    const p = this.add.particles(x, y, 'spark', { speed: { min: speed * .3, max: speed }, angle: { min: 0, max: 360 }, lifespan: { min: 280, max: 650 }, scale: { start: 1.3, end: 0 }, alpha: { start: 1, end: 0 }, tint, blendMode: 'ADD', emitting: false }).setDepth(31);
    p.explode(n); this.time.delayedCall(900, () => p.destroy());
  }
  ring(x, y, col, s = 1.6) { this.stage?.shockwave(x, col); const r = this.add.image(x, y, 'ring').setTint(col).setBlendMode('ADD').setDepth(30).setScale(.2); this.tweens.add({ targets: r, scale: s, alpha: 0, duration: 380, ease: 'Cubic.out', onComplete: () => r.destroy() }); }
  star(x, y, col, s = 1.5) { const r = this.add.image(x, y, 'star').setTint(col).setBlendMode('ADD').setDepth(32).setScale(.3).setAngle(Phaser.Math.Between(0, 45)); this.tweens.add({ targets: r, scale: s, angle: r.angle + 40, alpha: 0, duration: 330, ease: 'Cubic.out', onComplete: () => r.destroy() }); }
  shield(x, y, col) { const s = this.add.image(x, y, 'shield').setTint(col).setBlendMode('ADD').setDepth(30).setScale(.4).setAlpha(.95); this.tweens.add({ targets: s, scale: 1.5, alpha: 0, duration: 520, ease: 'Back.out', onComplete: () => s.destroy() }); }
  flash(col, ms) { const c = Phaser.Display.Color.IntegerToRGB(col); this.cameras.main.flash(ms, c.r, c.g, c.b, true); }
  zoomPunch() { if (this.stage) return this.stage.punch(); this.tweens.add({ targets: this.cameras.main, zoom: { from: 1.06, to: 1 }, duration: 260, ease: 'Cubic.out' }); }
  hitstop(ms) { this.tweens.timeScale = .08; setTimeout(() => { if (this.tweens) this.tweens.timeScale = 1; }, ms); }
  hurt(spr, dir, dmg) {
    if (dmg <= 0) return;
    sfx.hurt();
    spr.setTintFill(0xffffff); this.time.delayedCall(90, () => spr.clearTint());
    const bx = spr.x; this.tweens.add({ targets: spr, x: bx + dir * 38, duration: 90, yoyo: true, ease: 'Quad.out' });
    this.tweens.add({ targets: spr, angle: dir * 6, duration: 90, yoyo: true });
    floatText(this, spr.x, spr.y - spr.displayHeight - 10, '-' + dmg, spr === this.boss ? '#ffd23f' : '#ff6a6a', 30);
  }
  ghosts(spr, toX) {
    if (this.stage) return;
    for (let i = 0; i < 4; i++) this.time.delayedCall(i * 38, () => {
      const g = this.add.image(spr.x, spr.y, spr.texture.key).setOrigin(.5, 1).setScale(spr.scaleX, spr.scaleY).setAlpha(.35).setTint(spr === this.boss ? 0xff2a6d : hex(this.me.aura || FIGHTERS[this.me.char].gl)).setDepth(4);
      this.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
    });
  }
  moveTag(x, y, m) {
    const c = this.add.container(x, y).setDepth(45).setScale(.3), g = this.add.graphics();
    drawMoveIcon(g, m, -50, 0, 16, COLOR[m]);
    const t = this.add.text(-24, 0, TH[m], { fontFamily: 'Kanit', fontSize: '30px', color: '#fff', stroke: '#000', strokeThickness: 6, fontStyle: 'bold' }).setOrigin(0, .5);
    t.setShadow(0, 0, '#' + COLOR[m].toString(16).padStart(6, '0'), 14, true, true);
    c.add([g, t]);
    this.tweens.add({ targets: c, scale: 1, duration: 160, ease: 'Back.out' });
    this.tweens.add({ targets: c, alpha: 0, y: y - 20, duration: 300, delay: 900, onComplete: () => c.destroy() });
  }
  animateBars() {
    this.tweens.add({ targets: this.shown, p: this.php, b: this.bhp, duration: 450, ease: 'Cubic.out', onUpdate: () => this.drawBars() });
  }
  async banner(text, col = 0xffd23f) {
    const t = txtPx(this, W / 2, 200, text, 60, '#' + col.toString(16).padStart(6, '0'), { stroke: '#000', strokeThickness: 10 }).setDepth(60).setScale(3).setAlpha(0);
    t.setShadow(0, 0, '#ffffff', 20, true, true);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 280, ease: 'Back.out' });
    sfx.select();
    await this.wait(900);
    this.tweens.add({ targets: t, alpha: 0, scale: 1.4, duration: 250, onComplete: () => t.destroy() });
  }
  wait(ms) { return new Promise(r => this.time.delayedCall(ms, r)); }
  tw(targets, props, duration, ease) { return new Promise(r => this.tweens.add({ targets, ...props, duration, ease, onComplete: r })); }

  // ---------- คำพูดบอส (เขียนบทในเกม ใช้ข้อมูลจากสมองบอส) ----------
  say(_evt, kind = 'round') {
    if (!this.scene.isActive() && !this.scene.isPaused()) return;
    const lastD = this.brain.lastDecision, fav = this.profile?.matches ? (() => { const f = this.profile.freq || {}; const m = MOVES.reduce((a, x) => (f[x] || 0) > (f[a] || 0) ? x : a, MOVES[0]); return TH[m]; })() : '';
    if (kind === 'start' && fav) kind = 'startReturning';
    const ctx = { name: this.me.name, fav, streak: this.streakRead, level: this.stats.bossLevel ?? 0, move: lastD ? TH[lastD.guess] : '', reason: (this.lastReason || 'นิสัยของเจ้') };
    const line = pickLine(kind, ctx);
    this.bubble(line); voice.speak(line);
  }
  bubble(text) {
    this.bub?.destroy();
    const wrapped = wrapThai(text, 280, 17);
    const t = this.add.text(0, 0, wrapped, { fontFamily: 'Kanit', fontSize: '17px', color: '#15151f', align: 'center', lineSpacing: 2 }).setOrigin(.5);
    const w = t.width + 36, h = t.height + 24, g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14).lineStyle(4, 0xff3d7f, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.fillStyle(0xffffff, 1).fillTriangle(-8, h / 2 - 2, 20, h / 2 - 2, 2, h / 2 + 16);
    const c = this.add.container(725, 134 - h / 2, [g, t]).setDepth(55).setScale(.2).setAlpha(0);
    this.bub = c;
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 220, ease: 'Back.out' });
    this.time.delayedCall(4800, () => c.scene && this.tweens.add({ targets: c, alpha: 0, duration: 300, onComplete: () => c.destroy() }));
  }

  // ---------- จบการต่อสู้ ----------
  async finish(won) {
    this.over = true; this.setButtons(false);
    const loser = won ? this.boss : this.player;
    sfx.ko(); this.flash(0xffffff, 250); this.cameras.main.shake(600, .02);
    this.tweens.timeScale = .35;
    const cam = this.cameras.main;
    if (this.stage) this.stage.koCam(won ? 1 : -1);
    else { this.tweens.add({ targets: cam, zoom: 1.25, duration: 700, ease: 'Cubic.out' }); cam.pan(loser.x, FLOOR_Y - 100, 700, 'Cubic.easeOut'); }
    this.tweens.add({ targets: loser, angle: loser === this.boss ? 80 : -80, y: loser.y + 10, alpha: .85, duration: 900, ease: 'Bounce.out' });
    this.burst(loser.x, FLOOR_Y - 90, [0xffffff, 0xffd23f, 0xff3d7f], 60, 600);
    const t = txtPx(this, loser.x, 170, won ? 'K.O.!' : 'K.O.', 72, won ? '#ffd23f' : '#ff4d4d', { stroke: '#000', strokeThickness: 12 }).setDepth(60).setScale(.2);
    this.tweens.add({ targets: t, scale: 1, duration: 500, ease: 'Back.out' });
    this.say(won ? 'ผู้เล่นเพิ่งชนะบอส บอสแพ้แต่สัญญาว่าจะจำและกลับมาแข็งแกร่งกว่าเดิม' : 'บอสชนะ เยาะเย้ยผู้เล่นที่แพ้', won ? 'win' : 'lose');
    await this.wait(1800);
    this.tweens.timeScale = 1;
    this.cameras.main.fadeOut(400);
    await this.wait(450);
    this.scene.start('Result', { won, score: this.score, rounds: this.round, hist: this.hist, me: this.me });
  }
}
const hy = s => FLOOR_Y - (s.displayHeight * .5);
