import Phaser from 'phaser';
import '@fontsource/press-start-2p/400.css';
import '@fontsource/kanit/400.css';
import '@fontsource/kanit/700.css';
import { W, H } from './config.js';
import { Boot } from './scenes/Boot.js';
import { Menu } from './scenes/Menu.js';
import { CharSelect } from './scenes/CharSelect.js';
import { Fight } from './scenes/Fight.js';
import { Result } from './scenes/Result.js';
import { Guide } from './scenes/Guide.js';
import { sfx } from './fx/sound.js';

window.Phaser = Phaser;
// รอให้ฟอนต์โหลดก่อน เพื่อให้ข้อความใน canvas ไม่ใช้ฟอนต์สำรอง
Promise.all([
  document.fonts.load('16px "Press Start 2P"'), document.fonts.load('20px Kanit'), document.fonts.load('bold 20px Kanit'),
  document.fonts.load('20px Kanit', 'กขค'),
]).catch(() => {}).finally(() => {
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: W, height: H, transparent: true,
    pixelArt: true, roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    dom: { createContainer: true },
    scene: [Boot, Menu, CharSelect, Fight, Result, Guide],
  });
  const unlock = () => sfx.unlock();
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  window.__game = game;
});
