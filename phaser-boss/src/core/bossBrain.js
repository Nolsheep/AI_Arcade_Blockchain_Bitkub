// สมองบอส v2 — "ผู้เชี่ยวชาญหลายตัว + เรียนรู้ระหว่างแมตช์" (ไม่ใช้ LLM)
// ผู้เชี่ยวชาญแต่ละตัวทายท่าถัดไปของผู้เล่นคนละมุม แล้วถ่วงน้ำหนักด้วยความแม่นย้อนหลังของแมตช์นี้ (Hedge / multiplicative weights)
//   freq   ท่าที่ชอบใช้ (ถ่วงให้ท่าล่าสุดสำคัญกว่า)         m1/m2/m3  ท่าที่ตามหลังลำดับ 1/2/3 ท่าก่อนหน้า
//   seq    จับแพทเทิร์นซ้ำ (หาลำดับท้ายที่เคยเกิดมาก่อน)       react     พฤติกรรมหลังชนะ/แพ้/ปะทะ (win-stay, lose-shift)
//   breact สวนท่าบอส (เล่นท่าที่ชนะท่าล่าสุดของบอส)             pop       สถิติผู้เล่นทุกคน     prof  ประวัติของผู้เล่นคนนี้ข้ามแมตช์
// การตัดสินใจ: คำนวณผลตอบแทนคาดหวังของแต่ละท่า แล้วสุ่มแบบ softmax (อุณหภูมิลดลงตาม LV) + กันถูกจับทางถ้าผู้เล่นพยายามสวนบอส
import { MOVES, TH, payoff, BEATS } from './moves.js';

const norm = a => { const s = a.reduce((x, y) => x + y, 0) || 1; return a.map(v => v / s); };
const UNI = () => [.25, .25, .25, .25];
const idx = m => MOVES.indexOf(m);
const counts = (c, alpha = .4) => norm(MOVES.map(m => (c?.[m] || 0) + alpha));
export const EXPERT_TH = {
  freq: 'ท่าที่คุณชอบใช้', m1: 'ท่าที่ตามหลังท่าก่อนหน้า', m2: 'ลำดับ 2 ท่าของคุณ', m3: 'ลำดับ 3 ท่าของคุณ', seq: 'แพทเทิร์นที่คุณเล่นซ้ำ',
  react: 'นิสัยหลังชนะ/แพ้', rel: 'นิสัยการเลือกท่า (ซ้ำ/เลื่อน/สวนบอส)', breact: 'การพยายามสวนท่าบอส', pop: 'สถิติผู้ท้าชิงทุกคน', prof: 'ประวัติของคุณที่บอสจำไว้',
};

/** ความสัมพันธ์ของท่าถัดไปกับท่าก่อนหน้า/ท่าล่าสุดของบอส (เรียนเร็วเพราะพารามิเตอร์น้อย ใช้ร่วมกันได้ทุกท่า) */
const RELS = {
  same: (pv) => [pv], off1: (pv) => [MOVES[(idx(pv) + 1) % 4]], off2: (pv) => [MOVES[(idx(pv) + 2) % 4]], off3: (pv) => [MOVES[(idx(pv) + 3) % 4]],
  beatBoss: (pv, bm) => bm ? MOVES.filter(x => BEATS[x].includes(bm)) : null,        // เล่นท่าที่ชนะท่าล่าสุดของบอส
  copyBoss: (pv, bm) => bm ? [bm] : null,                                            // ลอกท่าบอส
  loseBoss: (pv, bm) => bm ? MOVES.filter(x => BEATS[bm].includes(x)) : null,        // เล่นท่าที่แพ้บอส (ยอมแพ้/กลัว)
};
const REL_KEYS = Object.keys(RELS);

export class BossBrain {
  /** @param stats สถิติรวม {bossLevel, first, trans, trans2?}  @param profile ประวัติผู้เล่นคนนี้ {freq, trans, trans2, matches} */
  constructor(stats, profile = null) {
    this.stats = stats || {}; this.profile = profile;
    this.h = []; this.bh = []; this.out = [];                       // ท่าผู้เล่น / ท่าบอส / ผล (W=ผู้เล่นชนะ L=บอสชนะ C=ปะทะ N=เสมอ)
    this.m1 = new Map(); this.m2 = new Map(); this.m3 = new Map(); this.rc = new Map(); this.bc = new Map(); this.relC = {};
    this.score = {}; this.lastExp = null; this.lastDecision = null;
  }
  setProfile(p) { this.profile = p; }

  get level() { return this.stats.bossLevel || 0; }
  /** ความฉลาด 0.1 (LV0) → 0.9 (LV18+): ใช้ปรับอุณหภูมิการสุ่มและจำนวนผู้เชี่ยวชาญที่เปิดใช้ */
  get smartness() { return Math.max(0.1, Math.min(0.9, 0.1 + 0.045 * this.level + (this.boost || 0))); }

  // ---------- ผู้เชี่ยวชาญ ----------
  computeExperts() {
    const h = this.h, n = h.length, S = this.stats, pf = this.profile, prev = h[n - 1], key2 = n >= 2 ? h[n - 2] + ',' + prev : null, key3 = n >= 3 ? h[n - 3] + ',' + key2 : null;
    const E = [];
    // freq: ถ่วงน้ำหนักท่าล่าสุดมากกว่า
    { const c = Object.fromEntries(MOVES.map(m => [m, 0])); h.forEach((m, i) => { c[m] += Math.pow(.9, n - 1 - i); }); E.push({ id: 'freq', P: n ? counts(c, .3) : UNI(), live: n >= 3 }); }
    const fromMap = (map, key, prior) => { const c = map.get(key); const base = prior ? MOVES.map(m => (prior[m] || 0) * .35) : [0, 0, 0, 0]; if (!c && !prior) return null; return norm(MOVES.map((m, i) => (c ? c[i] : 0) + base[i] + .3)); };
    E.push({ id: 'm1', P: (prev && fromMap(this.m1, prev, pf?.trans?.[prev])) || UNI(), live: !!prev && this.m1.has(prev) });
    E.push({ id: 'm2', P: (key2 && fromMap(this.m2, key2, pf?.trans2?.[key2])) || UNI(), live: !!key2 && this.m2.has(key2) });
    E.push({ id: 'm3', P: (key3 && fromMap(this.m3, key3)) || UNI(), live: !!key3 && this.m3.has(key3) });
    // seq: หาลำดับท้ายที่ยาวที่สุดที่เคยเกิดมาก่อน แล้วดูว่าตามมาด้วยท่าอะไร
    { let P = UNI(), matchLen = 0, live = false;
      for (let L = Math.min(6, n - 1); L >= 2 && !live; L--) {
        const suf = h.slice(n - L), found = [];
        for (let j = n - L - 1; j >= 0 && found.length < 3; j--) { let ok = true; for (let k = 0; k < L; k++) if (h[j + k] !== suf[k]) { ok = false; break; } if (ok) found.push(h[j + L]); }
        if (found.length) { const c = [0, 0, 0, 0]; found.forEach((m, i) => { c[idx(m)] += 1 + (found.length - i) * .3; }); P = norm(c.map(v => v + .08)); matchLen = L; live = true; }
      }
      E.push({ id: 'seq', P, live, matchLen }); }
    // react: หลังผลลัพธ์แบบนี้ + ท่านี้ ผู้เล่นมักทำอะไร
    { const lo = this.out[n - 1], key = lo && prev ? lo + '|' + prev : null; const c = key && this.rc.get(key); E.push({ id: 'react', P: c ? norm(c.map(v => v + .3)) : UNI(), live: !!c }); }
    // breact: หลังบอสเล่นท่านี้ ผู้เล่นมักตอบด้วยอะไร
    { const bm = this.bh[n - 1], c = bm && this.bc.get(bm); E.push({ id: 'breact', P: c ? norm(c.map(v => v + .3)) : UNI(), live: !!c }); }
    // rel: นิสัยเชิงความสัมพันธ์ (ซ้ำ/เลื่อนตามลำดับท่า/สวนท่าบอส) แยกตามผลของยกก่อนหน้า
    { const lo = this.out[n - 1] || '-', bm = this.bh[n - 1], c = this.relC[lo]; let P = UNI(), live = false;
      if (prev && c) { const acc = [0, 0, 0, 0]; let tot = 0;
        REL_KEYS.forEach(k => { const set = RELS[k](prev, bm); if (!set || !set.length) return; const wgt = (c[k] || 0) + .35; tot += wgt; set.forEach(m => { acc[idx(m)] += wgt / set.length; }); });
        if (tot) { P = norm(acc.map(v => v + .02)); live = true; } }
      E.push({ id: 'rel', P, live }); }
    // pop: ผู้เล่นทุกคน
    { const src = n ? S.trans?.[prev] : S.first; const tot = src ? MOVES.reduce((a, m) => a + (src[m] || 0), 0) : 0; E.push({ id: 'pop', P: tot ? counts(src, .6) : UNI(), live: tot > 0 }); }
    // prof: ประวัติผู้เล่นคนนี้
    { const f = pf?.freq, tot = f ? MOVES.reduce((a, m) => a + (f[m] || 0), 0) : 0; E.push({ id: 'prof', P: tot >= 8 ? counts(f, .6) : UNI(), live: tot >= 8 }); }
    return E;
  }

  weights(E) {
    const eta = 1.15, ws = E.map(e => Math.exp(eta * (this.score[e.id] || 0)) * (e.live ? 1 : .15));
    // ผู้เชี่ยวชาญซับซ้อนเปิดใช้ตาม LV (LV ต่ำ = เห็นภาพรวมแค่ท่าชอบ/ผู้ท้าชิงทุกคน)
    const lvl = this.level;
    const allow = { freq: 0, pop: 0, m1: 2, rel: 3, prof: 4, react: 5, m2: 6, breact: 7, seq: 9, m3: 12 };
    E.forEach((e, i) => { if (lvl < (allow[e.id] ?? 0)) ws[i] *= .12; });
    return norm(ws);
  }

  /** ทำนายท่าถัดไป: คืน { P, E, w, reason, top } */
  predict() {
    const E = this.computeExperts(), w = this.weights(E);
    const P = norm(MOVES.map((_, k) => E.reduce((a, e, i) => a + w[i] * e.P[k], 0)));
    let top = 0, bestScore = -1; E.forEach((e, i) => { const s = w[i] * (Math.max(...e.P) - .25) * (e.live ? 1 : 0); if (s > bestScore) { bestScore = s; top = i; } });
    return { P, E, w, top: E[top].id, reason: bestScore > 0.005 ? EXPERT_TH[E[top].id] : 'ยังมีข้อมูลน้อย กำลังสังเกตอยู่' };
  }

  /** ความเสี่ยงที่ผู้เล่นกำลังสวนท่าบอส: สัดส่วนยกล่าสุดที่ผู้เล่นเล่นท่าที่ชนะท่าก่อนหน้าของบอส */
  exploitRisk() {
    const n = this.h.length, k = Math.min(6, n - 1); if (k < 4) return 0; let hit = 0;
    for (let i = n - k; i < n; i++) if (BEATS[this.h[i]].includes(this.bh[i - 1])) hit++;
    return hit / k;
  }

  /** เลือกท่าของบอส */
  decide() {
    const { P, E, w, top, reason } = this.predict();
    const ev = MOVES.map(b => MOVES.reduce((a, p, i) => a + P[i] * payoff(p, b), 0));
    const sm = this.smartness, risk = this.exploitRisk();
    let tau = 1.2 + 24 * (1 - sm) ** 1.4;                      // LV ต่ำ → สุ่มมาก, LV สูง → เกือบเลือกท่าดีที่สุด
    if (risk > .5) tau *= 1 + (risk - .5) * 5;                 // ผู้เล่นสวนท่า → ผสมกลยุทธ์ กันถูกจับทาง
    const mx = Math.max(...ev), pr = norm(ev.map(v => Math.exp((v - mx) / tau)));
    let r = Math.random(), mv = MOVES[3]; for (let i = 0; i < 4; i++) { r -= pr[i]; if (r <= 0) { mv = MOVES[i]; break; } }
    const guess = MOVES[P.indexOf(Math.max(...P))];
    this.lastExp = E; this.lastDecision = { P, move: mv, guess };
    return { move: mv, guess, P: Object.fromEntries(MOVES.map((m, i) => [m, P[i]])), probs: P, reason, topExpert: top, conf: Math.max(...P), risk, experts: E.map((e, i) => ({ id: e.id, w: w[i], live: e.live })) };
  }

  /** บอกผลของยกที่เพิ่งจบ: อัปเดตความแม่นของผู้เชี่ยวชาญ + ฐานข้อมูลของแมตช์นี้ */
  observe(pMove, bMove, winner) {
    const o = winner === 'player' ? 'W' : winner === 'boss' ? 'L' : winner === 'clash' ? 'C' : 'N', ai = idx(pMove);
    if (this.lastExp) this.lastExp.forEach(e => { this.score[e.id] = .85 * (this.score[e.id] || 0) + Math.log(Math.max(1e-3, e.P[ai])) + Math.log(4); });
    const h = this.h, n = h.length, bump = (map, key) => { if (!key) return; let c = map.get(key); if (!c) { c = [0, 0, 0, 0]; map.set(key, c); } c[ai]++; };
    if (n >= 1) bump(this.m1, h[n - 1]);
    if (n >= 2) bump(this.m2, h[n - 2] + ',' + h[n - 1]);
    if (n >= 3) bump(this.m3, h[n - 3] + ',' + h[n - 2] + ',' + h[n - 1]);
    if (n >= 1) bump(this.rc, this.out[n - 1] + '|' + h[n - 1]);
    if (this.bh.length >= 1) bump(this.bc, this.bh[this.bh.length - 1]);
    if (n >= 1) { const lo = this.out[n - 1], bm = this.bh[n - 1], c = (this.relC[lo] ||= {}); REL_KEYS.forEach(k => { const set = RELS[k](h[n - 1], bm); if (set && set.includes(pMove)) c[k] = (c[k] || 0) + 1; }); }
    h.push(pMove); this.bh.push(bMove); this.out.push(o);
  }

  /** ผู้เล่นมีนิสัยชัดเจนไหม: ติดท่าโปรด หรือเล่นแพทเทิร์นซ้ำ → บอส "ประกาศ" แล้วบล็อก */
  adaptation() {
    const h = this.h; if (h.length < 4) return null;
    const E = this.computeExperts(), seq = E.find(e => e.id === 'seq');
    if (this.level >= 4 && seq.live && seq.matchLen >= 3 && Math.max(...seq.P) >= .62) {
      const move = MOVES[seq.P.indexOf(Math.max(...seq.P))];
      return { move, share: Math.max(...seq.P), kind: 'pattern', text: `เจ้าเล่นแพทเทิร์นซ้ำเดิมอีกแล้ว... ท่าต่อไปคือ${TH[move]}ใช่ไหม? ข้าบล็อกให้!` };
    }
    const recent = h.slice(-6); if (recent.length < 4) return null;
    const c = Object.fromEntries(MOVES.map(m => [m, 0])); recent.forEach(m => c[m]++);
    const move = MOVES.reduce((a, m) => c[m] > c[a] ? m : a, MOVES[0]), share = c[move] / recent.length;
    return share >= .5 ? { move, share, kind: 'favorite', text: `เจ้าชอบ${TH[move]}นะ (${Math.round(share * 100)}% ใน 6 ท่าหลัง) ข้าจะบล็อกให้!` } : null;
  }

  /** ท่าตอบโต้ที่ดีที่สุดเมื่อรู้ว่าผู้เล่นจะใช้ท่า p */
  counter(p) { return MOVES.reduce((a, b) => payoff(p, b) > payoff(p, a) ? b : a, MOVES[0]); }
}
