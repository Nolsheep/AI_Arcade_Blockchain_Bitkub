import Phaser from 'phaser';
import { makeFxTextures, makeBoss } from '../fx/textures.js';
import { api } from '../core/api.js';
import { chain } from '../chain/index.js';
import { W, H } from '../config.js';
import { txtPx } from '../fx/ui.js';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  async create() {
    this.cameras.main.setBackgroundColor('#07071a');
    txtPx(this, W / 2, H / 2, 'LOADING...', 16, '#38e8ff');
    makeFxTextures(this); makeBoss(this, 'boss');
    const [stats, cfg] = await Promise.all([api.stats(), api.config()]);
    this.registry.set('stats', stats);
    this.registry.set('config', cfg);
    chain.configure(cfg.chain || {});
    let me = { name: 'ผู้ท้าชิง', char: 'ninja', aura: '', acc: '' };
    try { Object.assign(me, JSON.parse(localStorage.getItem('bossme2') || '{}')); } catch {}
    if (me.v !== 3) { me.aura = ''; me.v = 3; }      // ย้ายค่าเก่า: ออร่าเริ่มต้นเป็น "สีธีมตัวละคร"
    this.registry.set('me', me);
    let m3 = true; try { m3 = localStorage.getItem('bossmind-3d') !== '0'; } catch {}
    this.registry.set('mode3d', m3);
    this.scene.start('Menu');
  }
}
