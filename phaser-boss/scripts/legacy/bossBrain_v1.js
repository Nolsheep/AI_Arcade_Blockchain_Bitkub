// สมองบอส: ทำนายท่าของผู้เล่น (เรียนรู้จากผู้เล่นทุกคน + ผู้เล่นคนนี้) แล้วเลือกท่าที่ตอบโต้ดีที่สุด
import { MOVES, payoff } from '../../src/core/moves.js';

export class BossBrain {
  /** @param {object} stats สถิติรวมจากเซิร์ฟเวอร์ {version, first, trans, ...} */
  constructor(stats) { this.stats = stats; }

  /** ความน่าจะเป็นของท่าถัดไปของผู้เล่น: { PUNCH:0.3, ... } */
  predict(hist) {
    const S = this.stats, prev = hist[hist.length - 1];
    const sm = Object.fromEntries(MOVES.map(m => [m, 1]));
    const add = (src, w) => {
      const tot = MOVES.reduce((a, m) => a + (src?.[m] || 0), 0);
      if (!tot) return;
      MOVES.forEach(m => sm[m] += w * 10 * (src[m] || 0) / tot);
    };
    const mine = Object.fromEntries(MOVES.map(m => [m, 0]));
    const mt = { ...mine };
    hist.forEach((m, i) => { mine[m]++; if (i && hist[i - 1] === prev) mt[m]++; });
    if (!hist.length) add(S.first, 1.0);               // ท่าเปิดยอดนิยมของทุกคน
    else {
      add(S.trans?.[prev], 0.8);                        // ทุกคนมักเล่นอะไรต่อจากท่านี้
      add(mt, 1.2 * Math.min(1, hist.length / 4));      // ผู้เล่นคนนี้เล่นอะไรต่อจากท่านี้
      add(mine, 0.6);                                   // ผู้เล่นคนนี้ชอบท่าอะไร
    }
    const tot = MOVES.reduce((a, m) => a + sm[m], 0);
    return Object.fromEntries(MOVES.map(m => [m, sm[m] / tot]));
  }

  /** บอสฉลาดขึ้นตาม LV (LV 0 ≈ 10% ของยกที่เล่นตามสมอง → ชนะง่ายช่วงแรก, LV 17+ ≈ 85%) */
  get smartness() { return Math.max(0.1, Math.min(0.9, 0.1 + 0.045 * (this.stats.bossLevel || 0) + (this.boost || 0))); }

  /** ถ้าผู้เล่นติดท่าโปรด (≥50% ของ 6 ท่าล่าสุด และอย่างน้อย 4 ท่า) คืน { move, share } ให้บอส "ประกาศ" แล้วบล็อกท่านั้น */
  adaptation(hist) {
    const recent = hist.slice(-6);
    if (recent.length < 4) return null;
    const c = Object.fromEntries(MOVES.map(m => [m, 0]));
    recent.forEach(m => c[m]++);
    const move = MOVES.reduce((a, m) => c[m] > c[a] ? m : a, MOVES[0]);
    const share = c[move] / recent.length;
    return share >= 0.5 ? { move, share } : null;
  }

  /** ท่าตอบโต้ที่ดีที่สุดเมื่อรู้ว่าผู้เล่นจะใช้ท่า p */
  counter(p) { return MOVES.reduce((a, b) => payoff(p, b) > payoff(p, a) ? b : a, MOVES[0]); }

  /** @returns {{move:string, P:object, guess:string}} */
  decide(hist) {
    const P = this.predict(hist);
    let best = MOVES[0], bv = -Infinity;
    for (const b of MOVES) {
      const v = MOVES.reduce((a, p) => a + P[p] * payoff(p, b), 0);
      if (v > bv) { bv = v; best = b; }
    }
    const move = Math.random() < this.smartness ? best : MOVES[Math.floor(Math.random() * MOVES.length)];
    const guess = MOVES.reduce((a, x) => P[x] > P[a] ? x : a, MOVES[0]);
    return { move, P, guess };
  }
}
