// เทียบสมองบอส v1 (สถิติธรรมดา) กับ v2 (ผู้เชี่ยวชาญหลายตัว) กับผู้เล่นจำลองหลายสไตล์: node scripts/calibrate.js [จำนวนแมตช์=300]
// ตัวเลข = อัตราที่ "ผู้เล่นชนะบอส" (ยิ่งต่ำ = บอสยิ่งเก่ง)
import { MOVES, resolve, BEATS } from '../src/core/moves.js';
import { BossBrain as V2 } from '../src/core/bossBrain.js';
import { BossBrain as V1 } from './legacy/bossBrain_v1.js';
const N = Number(process.argv[2]) || 300, rnd = a => a[Math.floor(Math.random() * a.length)];
const beatenBy = m => MOVES.filter(x => BEATS[x].includes(m));
const NEXT = { PUNCH: 'KICK', KICK: 'GUARD', GUARD: 'THROW', THROW: 'PUNCH' };
const POL = {
  'สุ่ม': () => rnd(MOVES),
  'ติดท่าโปรด': () => Math.random() < .5 ? 'PUNCH' : rnd(MOVES),
  'วนลูป 4': h => MOVES[h.length % 4],
  'วนลูป P-P-K': h => ['PUNCH', 'PUNCH', 'KICK'][h.length % 3],
  'มาร์คอฟ (ท่าหนึ่งตามด้วยอีกท่า)': h => h.length && Math.random() < .7 ? NEXT[h[h.length - 1]] : rnd(MOVES),
  'ชนะแล้วซ้ำ/แพ้แล้วเปลี่ยน': (h, bh, out) => { const o = out[out.length - 1]; if (!o) return rnd(MOVES); if (o === 'W') return h[h.length - 1]; return rnd(beatenBy(bh[bh.length - 1])); },
  'สวนท่าบอสยกก่อน': (h, bh) => bh.length ? rnd(beatenBy(bh[bh.length - 1])) : rnd(MOVES),
  'คนจริง (ซ้ำ/ชอบ/สุ่ม)': h => { const r = Math.random(); return h.length && r < .35 ? h[h.length - 1] : r < .65 ? 'KICK' : rnd(MOVES); },
};
const stats = { first: { PUNCH: 2, KICK: 2, GUARD: 2, THROW: 1 }, trans: Object.fromEntries(MOVES.map(m => [m, Object.fromEntries(MOVES.map(x => [x, 1]))])) };
function fight(ver, level, pol) {
  const st = { ...stats, bossLevel: level }, h = [], bh = [], out = []; const b2 = ver === 2 ? new V2(st) : null, b1 = ver === 1 ? new V1(st) : null;
  let ph = 100, bhp = 100, r = 0;
  while (ph > 0 && bhp > 0 && r < 60) {
    r++;
    const p = POL[pol](h, bh, out);
    let m;
    if (ver === 2) { const ad = (r >= 4 && r % 4 === 0) ? b2.adaptation() : null; m = ad ? b2.counter(ad.move) : b2.decide().move; } else { const ad = (r >= 4 && r % 4 === 0) ? b1.adaptation(h) : null; m = ad ? b1.counter(ad.move) : b1.decide(h).move; }
    const o = resolve(p, m); ph -= o.pd; bhp -= o.bd;
    if (ver === 2) b2.observe(p, m, o.winner);
    h.push(p); bh.push(m); out.push(o.winner === 'player' ? 'W' : o.winner === 'boss' ? 'L' : o.winner === 'clash' ? 'C' : 'N');
  }
  return bhp <= 0 && ph > 0 || (ph > 0 && bhp > 0 && ph > bhp);
}
const pct = (v, n) => String(Math.round(100 * v / n)).padStart(3) + '%';
for (const level of [0, 5, 10, 16]) {
  console.log(`\n=== บอส LV.${level}  (ผู้เล่นชนะ %: v1 → v2) ===`);
  for (const pol of Object.keys(POL)) { let a = 0, b = 0; for (let i = 0; i < N; i++) { a += fight(1, level, pol); b += fight(2, level, pol); } console.log(pol.padEnd(34), pct(a, N), '→', pct(b, N)); }
}
