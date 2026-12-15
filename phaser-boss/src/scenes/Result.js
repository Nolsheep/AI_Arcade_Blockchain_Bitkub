import Phaser from 'phaser';
import { W, H } from '../config.js';
import { drawBackground } from '../fx/background.js';
import { txtPx, txtTh, neonButton, addToggles, startFight, wrapThai } from '../fx/ui.js';
import { sfx } from '../fx/sound.js';
import { api } from '../core/api.js';
import { chain } from '../chain/index.js';
import { getStage } from '../fx3d/stage.js';
import { cardById, addToCollection, markMinted } from '../core/cards.js';
import { wallet, walletError } from '../chain/wallet.js';
import { showCardPopup } from '../fx/cardArt.js';

export class Result extends Phaser.Scene {
  constructor() { super('Result'); }
  init(d) { this.d = d; }
  create() {
    const { won, score, rounds, hist, me } = this.d;
    this.cameras.main.fadeIn(300);
    const stage = getStage(this.game);
    if (stage) { stage.show(); stage.ensureBoss(); stage.setHero(me.char, me.acc, me.aura); stage.setMode('result', { won }); }
    else drawBackground(this, { bossGlow: won ? 0xffd23f : 0xff2a6d });
    addToggles(this, W - 90, 28);
    txtPx(this, W - 14, H - 12, 'CREATED BY NOLSTALGIA', 7, '#8f9bd8').setOrigin(1, .5).setAlpha(.8);
    const col = won ? '#ffd23f' : '#ff4d4d';
    const t = txtPx(this, W / 2, 90, won ? 'YOU WIN!' : 'K.O.', 72, col, { stroke: '#000', strokeThickness: 10 });
    t.setShadow(0, 0, col, 28, true, true);
    this.tweens.add({ targets: t, scale: { from: .2, to: 1 }, duration: 500, ease: 'Back.out' });
    this.tweens.add({ targets: t, y: 96, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    won ? sfx.win() : sfx.lose();
    if (won) this.add.particles(W / 2, -10, 'pixel', { x: { min: -W / 2, max: W / 2 }, speedY: { min: 120, max: 300 }, lifespan: 3500, scale: { start: 2, end: 1.5 }, tint: [0xffd23f, 0xff3d7f, 0x38e8ff, 0x3dff8a, 0xb46bff], frequency: 25, rotate: { min: 0, max: 360 } }).setDepth(50);

    if (!stage) {
      // ตัวละครผู้เล่น ชนะ=ยืน แพ้=นอน
      const p = this.add.image(250, 400, 'me').setOrigin(.5, 1).setScale(8);
      const b = this.add.image(710, 400, 'boss').setOrigin(.5, 1).setScale(9);
      if (won) { b.setAngle(80).setY(412).setAlpha(.8); this.tweens.add({ targets: p, y: 394, duration: 400, yoyo: true, repeat: -1, ease: 'Quad.out' }); }
      else { p.setAngle(-80).setY(412).setAlpha(.8); this.tweens.add({ targets: b, scaleY: { from: 9, to: 9.4 }, duration: 600, yoyo: true, repeat: -1 }); }

    }
    txtTh(this, W / 2, 190, `${me.name}  ·  คะแนน ${score}  ·  ${rounds} ยก`, 26, '#fff', { stroke: '#000', strokeThickness: 5 });
    this.info = txtTh(this, W / 2, 232, 'กำลังบันทึกผลการต่อสู้...', 18, '#cfd4ff', { align: 'center', stroke: '#000', strokeThickness: 4 });
    this.chainTxt = txtTh(this, W / 2, 262, '', 16, '#8892c8', { align: 'center', stroke: '#000', strokeThickness: 3 });

    const y = 475;
    this.btn1 = neonButton(this, W / 2 - 250, y, 220, 52, 'เล่นอีกครั้ง', () => startFight(this), { color: 0xffd23f, size: 20 });
    neonButton(this, W / 2, y, 220, 52, '🎭 เปลี่ยนตัวละคร', () => this.scene.start('CharSelect'), { size: 18 });
    neonButton(this, W / 2 + 250, y, 220, 52, 'เมนูหลัก', () => this.scene.start('Menu'), { size: 18 });
    this.panel = { x: 350, y: 286, w: 260 };
    this.save();
  }
  async save() {
    const { won, score, rounds, hist, me } = this.d;
    const before = this.registry.get('stats');
    const res = await api.result({ moves: hist, won, score, rounds, player: me.name });
    const stats = await api.stats();
    this.registry.set('stats', stats);
    if (!this.scene.isActive()) return;
    const lv = stats.bossLevel ?? 0, gained = res?.gained ?? 0;
    this.info.setText(`บอสเรียนรู้ท่าของคุณ +${gained} EXP — LV.${lv}${stats.bossMax ? ' (MAX)' : `  ·  อีก ${(stats.bossExpNeed ?? 60) - (stats.bossExp ?? 0)} EXP ถึง LV.${lv + 1}`}`);
    if (lv > (before?.bossLevel ?? 0)) {         // บอสเลเวลอัป
      sfx.win(); const t = txtPx(this, W / 2, 150, `BOSS LEVEL UP!  LV.${lv}`, 20, '#ff3d7f', { stroke: '#000', strokeThickness: 7 }).setDepth(60).setScale(.3);
      t.setShadow(0, 0, '#ff3d7f', 18, true, true);
      this.tweens.add({ targets: t, scale: 1, duration: 360, ease: 'Back.out' }); this.tweens.add({ targets: t, alpha: .85, duration: 500, yoyo: true, repeat: -1, delay: 400 });
    }
    this.showBoard(res, won, score, me.name);
    // บันทึกผลลงเชน (โมดูล chain แยกจากตัวเกม: โหมด kub = relayer จ่าย gas ผู้เล่นไม่ต้องจ่ายอะไร)
    const rec = chain.recordResult({ player: me.name, won, score, rounds, digest: res?.digest }, res?.chain);
    this.showChain(rec);
    if (won && res?.digest) this.showCardPanel(res.digest);
    else if (won) this.chainTxt.setText('⚠ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ผลไม่ถูกบันทึก/ไม่ได้การ์ด — ลองเล่นใหม่').setColor('#ff9a9a');
  }

  async showChain(rec) {
    const t = this.chainTxt;
    t.setText(`⛓ ${rec.message}${rec.url ? ' — กดเพื่อดูบน Explorer ↗' : ''}`).setColor(rec.ok ? '#8be9c8' : '#ff9a9a');
    if (!rec.url) return;
    t.setInteractive({ useHandCursor: true }).on('pointerdown', () => window.open(rec.url, '_blank'));
    const s = await chain.waitConfirm(rec.txHash);
    if (!this.scene.isActive()) return;
    t.setText(`⛓ ${s === 'confirmed' ? 'ยืนยันบน KUB Chain แล้ว ✓' : s === 'failed' ? 'ธุรกรรมล้มเหลวบนเชน' : 'บันทึกลง KUB Chain แล้ว (รอยืนยัน)'} — กดดูบน Explorer ↗`);
  }

  /** ผู้ชนะ: ได้การ์ดท่า (สุ่มจาก blockhash บน KUB) ใช้ได้ทันทีแบบ Guest — ปุ่ม "เชื่อมกระเป๋า" เก็บการ์ดเป็น NFT */
  async showCardPanel(digest) {
    const { x, y, w } = this.panel, objs = [];
    objs.push(this.add.graphics().fillStyle(0x000000, .78).fillRoundedRect(x, y, w, 152, 10).lineStyle(2, 0xff3d7f, .9).strokeRoundedRect(x, y, w, 152, 10));
    objs.push(txtPx(this, x + w / 2, y + 16, '🃏 MOVE CARD', 10, '#ff7aa8'));
    const msg = txtTh(this, x + w / 2, y + 70, 'กำลังสุ่มการ์ดจาก blockhash บน KUB...', 14, '#cfd4ff', { align: 'center' }); objs.push(msg);
    this.badgeObjs = objs; this.boardObjs?.forEach(o => o.setVisible(false));
    neonButton(this, x + w + 60, y + 20, 100, 28, '🏆 อันดับ', () => {
      const showB = !this.boardObjs[0].visible;
      this.boardObjs.forEach(o => o.setVisible(showB)); this.badgeObjs.forEach(o => o.setVisible(!showB));
    }, { size: 13 });
    const cfg = this.registry.get('config')?.chain || {};
    // ระหว่างรอบล็อกเชน (~15-25 วินาที) แสดงตัวนับ + ไอคอนการ์ดคว่ำ ให้รู้ว่ากำลังทำงานอยู่
    const back = txtTh(this, x + w / 2, y + 100, '🃏', 34, '#ff7aa8'); objs.push(back);
    this.tweens.add({ targets: back, angle: { from: -8, to: 8 }, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    let sec = 0; const tick = this.time.addEvent({ delay: 1000, loop: true, callback: () => { sec++; msg.setText(`กำลังสุ่มการ์ดจากบล็อกแฮชบน KUB… ${sec} วิ\n(ใช้เวลาราว 15-25 วินาที)`); } });
    msg.setText('กำลังสุ่มการ์ดจากบล็อกแฮชบน KUB…\n(ใช้เวลาราว 15-25 วินาที)').setY(y + 56);
    const r = await api.card(digest);
    tick.remove(); back.destroy(); this.tweens.killTweensOf(back);
    if (!this.scene.isActive()) return;
    const c = r?.ok ? cardById(r.card) : null;
    if (!c) { msg.setText(chain.enabled ? 'สุ่มการ์ดไม่สำเร็จ ลองชนะอีกครั้ง' : 'โหมดออฟไลน์: ยังไม่มีการ์ด (เซิร์ฟเวอร์ยังไม่เชื่อม KUB)'); return; }
    msg.destroy(); sfx.win(); showCardPopup(this, c);
    addToCollection({ digest, card: c.id, t: Date.now(), block: r.matchBlock });
    const me = this.registry.get('me'); me.card = c.id; this.registry.set('me', me);
    try { localStorage.setItem('bossme2', JSON.stringify(me)); } catch { /* ไม่เป็นไร */ }
    objs.push(txtTh(this, x + w / 2, y + 44, `${c.icon} ${c.name}`, 20, c.color, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }));
    objs.push(txtTh(this, x + w / 2, y + 74, [].concat(wrapThai(c.desc, w - 24, 13)).join('\n'), 13, '#cfd4ff', { align: 'center' }));
    const st = txtTh(this, x + w / 2, y + 134, 'สวมให้แล้วในแมตช์ถัดไป', 12, '#8be9c8'); objs.push(st);
    const net = { chainId: cfg.chainId, chainName: cfg.chainName, rpc: cfg.rpc, explorer: cfg.explorer };
    const btn = neonButton(this, x + w / 2, y + 104, 236, 28, '🔗 เชื่อมกระเป๋าเพื่อเก็บการ์ดนี้', async () => {
      btn.setEnabled(false); st.setText('เปิดกระเป๋า... ยืนยันธุรกรรมในกระเป๋า').setColor('#ffd23f');
      try {
        const m = await wallet.mintCard(r.contract, digest, net);
        markMinted(digest, m.tokenId, m.txHash);
        st.setText(`เป็น NFT ของคุณแล้ว #${m.tokenId ?? ''} ✓ กดดูบน Explorer ↗`).setColor('#8be9c8').setInteractive({ useHandCursor: true }).on('pointerdown', () => window.open(m.url, '_blank'));
        btn.setVisible(false);
        if (cfg.bountyPool && m.tokenId) {      // โบนัส USDT: จ่ายรางวัลให้เจ้าของ NFT การ์ดของแมตช์นี้
          const g = await api.bounty(m.tokenId, digest, wallet.address);
          if (!this.scene.isActive()) return;
          if (g?.ok) txtTh(this, x + w / 2, y + 118, `💵 ได้รับรางวัล ${g.amount} USDT แล้ว ↗`, 13, '#ffd23f', { stroke: '#000', strokeThickness: 3 }).setInteractive({ useHandCursor: true }).on('pointerdown', () => window.open(g.url, '_blank'));
          else st.setText(`NFT ✓ · รางวัล USDT: ${g?.reason || 'ไม่สำเร็จ'}`);
        }
      } catch (e) { st.setText(walletError(e)).setColor('#ff9a9a'); btn.setEnabled(true); }
    }, { color: 0xff3d7f, size: 13 });
    objs.push(btn);
  }

  /** สกอร์บอร์ดหลังจบเกม: TOP 5 + อันดับของผู้เล่น (ไฮไลต์) */
  async showBoard(res, won, score, name) {
    const lb = await api.leaderboard();
    if (!this.scene.isActive()) return;
    const { x, y, w } = this.panel, rows = lb.top.slice(0, 5), objs = [];
    objs.push(this.add.graphics().fillStyle(0x000000, .65).fillRoundedRect(x, y, w, 152, 10).lineStyle(2, 0xffd23f, .7).strokeRoundedRect(x, y, w, 152, 10));
    objs.push(txtPx(this, x + w / 2, y + 16, '🏆 RANKING', 10, '#ffd23f'));
    rows.forEach((r, i) => {
      const yy = y + 40 + i * 20, mine = r.player.trim().toLowerCase() === name.trim().toLowerCase(), col = mine ? '#ffd23f' : r.won ? '#5fff9a' : '#cfd4ff';
      objs.push(txtPx(this, x + 10, yy, String(i + 1), 8, '#ffd23f').setOrigin(0, .5));
      objs.push(txtTh(this, x + 28, yy, r.player.replace(/#\d+$/, ''), 13, col).setOrigin(0, .5));
      objs.push(txtPx(this, x + w - 10, yy, String(r.score), 8, col).setOrigin(1, .5));
    });
    const rk = res?.rank;
    objs.push(txtTh(this, x + w / 2, y + 140, rk ? `คุณได้อันดับที่ ${rk} จาก ${res.total} คน` : 'ยังไม่มีอันดับ', 14, '#ffd23f', { stroke: '#000', strokeThickness: 3 }));
    this.boardObjs = objs;
    if (this.badgeObjs) objs.forEach(o => o.setVisible(false));
  }
}
