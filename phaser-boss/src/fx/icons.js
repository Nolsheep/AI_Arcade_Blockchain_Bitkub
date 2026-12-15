// ไอคอนท่าต่อสู้แบบไซเบอร์แฟนตาซี วาดด้วย Phaser Graphics (ไม่ใช้อีโมจิ) — หมัด/เตะ/การ์ด/ทุ่ม
// drawMoveIcon(g, move, cx, cy, s, color): s = รัศมีโดยประมาณเป็นพิกเซล
const poly = (g, pts, cx, cy, s, fill = true) => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s))); g.closePath();
  fill ? g.fillPath() : g.strokePath();
};
const line = (g, pts, cx, cy, s) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s))); g.strokePath(); };

export const NAME_EN = { PUNCH: 'STRIKE', KICK: 'SLASH', GUARD: 'AEGIS', THROW: 'VORTEX' };

export function drawMoveIcon(g, move, cx, cy, s, color, alpha = 1) {
  const lw = Math.max(1.2, s * .12);
  const glowLine = fn => { g.lineStyle(lw * 2.6, color, .18 * alpha); fn(); g.lineStyle(lw, color, alpha); fn(); };
  if (move === 'PUNCH') {                       // กำปั้นเกราะ + เส้นความเร็ว
    const fist = [[-.55, .1], [-.58, -.3], [-.3, -.55], [.42, -.58], [.72, -.28], [.72, .22], [.38, .58], [-.2, .6], [-.55, .32]];
    g.fillStyle(color, .22 * alpha); poly(g, fist.map(([x, y]) => [x * 1.25, y * 1.25]), cx, cy, s);
    g.fillStyle(color, .95 * alpha); poly(g, fist, cx, cy, s);
    g.lineStyle(lw, 0x07071a, .9 * alpha); [-.02, .22, .46].forEach(x => line(g, [[x, -.56], [x, -.14]], cx, cy, s));
    g.lineStyle(lw, 0x07071a, .6 * alpha); line(g, [[-.5, .15], [.6, .15]], cx, cy, s);
    g.lineStyle(lw * .8, color, .8 * alpha); [-.4, 0, .4].forEach((y, i) => line(g, [[-1.05 - i * .05, y], [-.72, y]], cx, cy, s));
  } else if (move === 'KICK') {                  // ใบมีดโค้งเตะ + ประกาย
    g.fillStyle(color, .95 * alpha);
    const pts = []; for (let i = 0; i <= 12; i++) { const a = -1.15 + i * (2.3 / 12); pts.push([Math.cos(a) * 1.0 - .15, Math.sin(a) * 1.0]); }
    for (let i = 12; i >= 0; i--) { const a = -1.15 + i * (2.3 / 12); pts.push([Math.cos(a) * .58 - .15, Math.sin(a) * .58]); }
    g.fillStyle(color, .2 * alpha); poly(g, pts.map(([x, y]) => [x * 1.2, y * 1.2]), cx, cy, s);
    g.fillStyle(color, .95 * alpha); poly(g, pts, cx, cy, s);
    g.fillStyle(0xffffff, .95 * alpha); poly(g, [[.55, -.12], [.78, 0], [.55, .12], [.4, 0]], cx, cy, s);
    g.lineStyle(lw, color, .8 * alpha); line(g, [[-.95, .75], [-.55, .5]], cx, cy, s); line(g, [[-.98, .3], [-.62, .22]], cx, cy, s);
  } else if (move === 'GUARD') {                 // โล่หกเหลี่ยม + เครื่องหมายหัวลูกศร
    const hex = []; for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; hex.push([Math.cos(a) * 1.0, Math.sin(a) * 1.0]); }
    g.fillStyle(color, .16 * alpha); poly(g, hex, cx, cy, s);
    glowLine(() => poly(g, hex, cx, cy, s, false));
    glowLine(() => poly(g, hex.map(([x, y]) => [x * .66, y * .66]), cx, cy, s, false));
    g.fillStyle(color, .95 * alpha); poly(g, [[0, -.3], [.3, .05], [.12, .05], [.12, .42], [-.12, .42], [-.12, .05], [-.3, .05]], cx, cy, s);
  } else {                                       // ทุ่ม: ลมหมุนก้นหอย + หัวลูกศร
    const sp = []; for (let i = 0; i <= 40; i++) { const k = i / 40, a = k * Math.PI * 3.2 - 1.2, r = .15 + k * .85; sp.push([Math.cos(a) * r, Math.sin(a) * r]); }
    glowLine(() => line(g, sp, cx, cy, s));
    const [ex, ey] = sp[40], [px, py] = sp[37], dx = ex - px, dy = ey - py, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    g.fillStyle(color, .95 * alpha); poly(g, [[ex + ux * .32, ey + uy * .32], [ex - uy * .22, ey + ux * .22], [ex + uy * .22, ey - ux * .22]], cx, cy, s);
    g.fillStyle(0xffffff, .9 * alpha); g.fillCircle(cx, cy, s * .11);
  }
}

/** ไอคอนเครื่องประดับ (วาดเอง ไม่ใช้อีโมจิ) */
export function drawAccIcon(g, id, cx, cy, s, color = 0xffffff) {
  const lw = Math.max(1.5, s * .13);
  g.lineStyle(lw, color, 1); g.fillStyle(color, .9);
  if (id === '') { g.lineBetween(cx - s * .6, cy, cx + s * .6, cy); return; }
  if (id === 'crown') poly(g, [[-.8, .5], [-.8, -.4], [-.4, .05], [0, -.6], [.4, .05], [.8, -.4], [.8, .5]], cx, cy, s);
  else if (id === 'tophat') { poly(g, [[-.5, -.7], [.5, -.7], [.5, .3], [-.5, .3]], cx, cy, s); poly(g, [[-.9, .3], [.9, .3], [.9, .55], [-.9, .55]], cx, cy, s); g.fillStyle(0x07071a, .9); poly(g, [[-.5, .05], [.5, .05], [.5, .25], [-.5, .25]], cx, cy, s); }
  else if (id === 'shades') { poly(g, [[-.9, -.25], [-.1, -.25], [-.15, .35], [-.75, .35]], cx, cy, s); poly(g, [[.1, -.25], [.9, -.25], [.75, .35], [.15, .35]], cx, cy, s); g.lineBetween(cx - s * .1, cy - s * .15, cx + s * .1, cy - s * .15); }
  else if (id === 'headphones') { g.beginPath(); g.arc(cx, cy + s * .1, s * .75, Math.PI, 0); g.strokePath(); poly(g, [[-.95, 0], [-.6, 0], [-.6, .6], [-.95, .6]], cx, cy, s); poly(g, [[.6, 0], [.95, 0], [.95, .6], [.6, .6]], cx, cy, s); }
  else if (id === 'flame') poly(g, [[0, -.9], [.45, -.2], [.35, .1], [.55, .3], [.3, .8], [-.3, .8], [-.55, .3], [-.3, -.1], [-.2, -.4]], cx, cy, s);
}
