import Phaser from 'phaser';
// สร้างภาพพิกเซลอาร์ตและเอฟเฟกต์ด้วยโค้ดทั้งหมด (ไม่ต้องมีไฟล์ภาพ) — วันงานจะเปลี่ยนเป็นสไปรต์จริงที่ Preload ก็ได้
const FW = 12, FH = 19, BW = 20, BH = 22;

const mirror = rows => rows.map(r => r + [...r].reverse().join(''));

export const FIGHTER = mirror([
  '...ooo', '..ohhh', '.ohhhh', '.ohsss', '.oseps', '..osss', '...ooo',
  '..occc', '.occcc', 'osccbb', 'oscccc', '.occcc', '..oddd', '..oddd', '..oddo', '..oddo', '..oooo',
]);
export const BOSS = mirror([
  'oh........', 'ohho......', 'ohhooooooo', '.ooppppppp', '.opppppppp', '.opprrpppp', '.opprrrppp',
  '.opppppppp', '.opppppppp', '.opmmmmmmm', '.opwmwmwmw', 'ooopppppqq', 'oppoppppqq', 'oppoppqqqq',
  'oppoqqqqqq', 'oppoqqqqqq', '..oqqqqqqq', '..oqqqo...', '..oqqqo...', '..ooooo...',
]);

export const FIGHTERS = {
  ninja:  { name: 'เงามีด', cls: 'SHADOW BLADE', gl: '#2de6c4', icon: 'KICK',     h: '#1b1b2f', s: '#f2c9a0', c: '#2a3fa8', d: '#162066', b: '#ff3d7f' },
  robot:  { name: 'อัศวินอีจิส', cls: 'AEGIS KNIGHT', gl: '#38e8ff', icon: 'GUARD',   h: '#9aa7b8', s: '#cfe3f5', c: '#5b6b86', d: '#2f3a4f', b: '#38e8ff' },
  mage:   { name: 'ปราชญ์อาร์เคน', cls: 'ARCANE SAGE', gl: '#b46bff', icon: 'THROW',     h: '#6b2fb3', s: '#f2c9a0', c: '#7d3cdb', d: '#3d1a73', b: '#ffd23f' },
  fox:    { name: 'คิตสึเนะนีออน', cls: 'NEON KITSUNE', gl: '#ff7a2a', icon: 'KICK',    h: '#ff8a3d', s: '#ffe0b8', c: '#d9531e', d: '#7a2a0c', b: '#ffffff' },
  panda:  { name: 'ไททันบรูเซอร์', cls: 'TITAN BRUISER', gl: '#3dff8a', icon: 'PUNCH',    h: '#222222', s: '#f4f4f4', c: '#f4f4f4', d: '#666666', b: '#3dff8a' },
  dragon: { name: 'ดราโคนิกแลนเซอร์', cls: 'DRACONIC LANCER', gl: '#ff5a2a', icon: 'GUARD',     h: '#1f8f4e', s: '#9be28a', c: '#2fbf6a', d: '#12663a', b: '#ffd23f' },
};
export const ACCESSORIES = [['', '—'], ['crown', '👑'], ['tophat', '🎩'], ['shades', '🕶️'], ['headphones', '🎧'], ['flame', '🔥']];
export const ACC = {
  crown: [[3, 0, '#ffd23f'], [5, 0, '#ffd23f'], [6, 0, '#ffd23f'], [8, 0, '#ffd23f'], ...[3, 4, 5, 6, 7, 8].map(x => [x, 1, '#ffd23f']), [5, 1, '#ff3d7f'], [6, 1, '#38e8ff']],
  tophat: [...[4, 5, 6, 7].map(x => [x, 0, '#1a1a1a']), ...[2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, 1, '#1a1a1a']), ...[4, 5, 6, 7].map(x => [x, 1, '#c0392b'])],
  shades: [...[3, 4, 5, 6, 7, 8].map(x => [x, 6, '#0b0b0b']), [2, 6, '#0b0b0b'], [9, 6, '#0b0b0b'], [4, 6, '#38e8ff'], [7, 6, '#38e8ff']],
  headphones: [...[4, 5, 6].flatMap(y => [[1, y, '#38e8ff'], [10, y, '#38e8ff'], [0, y, '#1a1a1a'], [11, y, '#1a1a1a']]), [2, 3, '#1a1a1a'], [9, 3, '#1a1a1a'], [3, 2, '#1a1a1a'], [8, 2, '#1a1a1a']],
  flame: [[6, 0, '#ffd23f'], [5, 1, '#ff8a3d'], [6, 1, '#ff5a3d'], [7, 1, '#ff8a3d']],
};
export const BOSS_PAL = { o: '#150a2a', p: '#8b2fc9', q: '#4a1478', h: '#ffd23f', r: '#ff2a2a', w: '#ffffff', m: '#26053f' };

function canvasTex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h);
  draw(t.getContext(), w, h); t.refresh();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  return t;
}
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };

export function makeFighter(scene, key, charId, accId) {
  const P = FIGHTERS[charId] || FIGHTERS.ninja;
  const pal = { o: '#0a0a14', h: P.h, s: P.s, c: P.c, d: P.d, b: P.b, e: '#ffffff', p: '#101020' };
  canvasTex(scene, key, FW, FH, g => {
    FIGHTER.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) px(g, x, y + 2, pal[ch]); }));
    (ACC[accId] || []).forEach(([x, y, c]) => px(g, x, y, c));
  });
}
export function makeBoss(scene, key = 'boss') {
  canvasTex(scene, key, BW, BH, g => {
    BOSS.forEach((row, y) => [...row].forEach((ch, x) => { if (BOSS_PAL[ch]) px(g, x, y + 2, BOSS_PAL[ch]); }));
  });
}
export const FIGHTER_SIZE = { w: FW, h: FH };
export const BOSS_SIZE = { w: BW, h: BH };

/** เอฟเฟกต์: spark, glow, ring, shield, slash, star, pixel */
export function makeFxTextures(scene) {
  canvasTex(scene, 'glow', 128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  canvasTex(scene, 'spark', 16, 16, (g, w) => {
    const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    r.addColorStop(0, '#fff'); r.addColorStop(0.5, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  canvasTex(scene, 'beam', 128, 512, g => {            // ลำแสงสปอตไลต์
    const gr = g.createLinearGradient(0, 512, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(54, 512); g.lineTo(74, 512); g.lineTo(128, 0); g.lineTo(0, 0); g.closePath(); g.fill();
  });
  canvasTex(scene, 'vignette', 256, 144, g => {          // ขอบจอแดงตอน HP ต่ำ
    const r = g.createRadialGradient(128, 72, 40, 128, 72, 150);
    r.addColorStop(0, 'rgba(255,0,0,0)'); r.addColorStop(1, 'rgba(255,0,0,.9)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 144);
  });
  canvasTex(scene, 'pixel', 4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); });
  canvasTex(scene, 'ring', 128, 128, g => {
    g.strokeStyle = '#fff'; g.lineWidth = 8; g.shadowColor = '#fff'; g.shadowBlur = 10;
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
  });
  canvasTex(scene, 'shield', 160, 160, g => {
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.shadowColor = '#fff'; g.shadowBlur = 12;
    const hex = (r, a) => { g.beginPath(); for (let i = 0; i < 6; i++) { const t = Math.PI / 3 * i + Math.PI / 6; g.lineTo(80 + r * Math.cos(t), 80 + r * Math.sin(t)); } g.closePath(); g.globalAlpha = a; };
    hex(66, 1); g.stroke(); hex(46, .5); g.stroke(); g.globalAlpha = .18; hex(64, 1); g.fillStyle = '#fff'; g.fill();
  });
  canvasTex(scene, 'slash', 200, 200, g => {
    g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 14;
    g.beginPath(); g.arc(100, 100, 86, -1.2, 1.2); g.arc(100 - 26, 100, 78, 1.2, -1.2, true); g.closePath(); g.fill();
  });
  canvasTex(scene, 'star', 96, 96, g => {
    g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath();
    for (let i = 0; i < 16; i++) { const r = i % 2 ? 14 : 44, a = Math.PI / 8 * i; g.lineTo(48 + r * Math.cos(a), 48 + r * Math.sin(a)); }
    g.closePath(); g.fill();
  });
}
