// จำลองผลการต่อสู้กับบอส: node scripts/simulate.js [จำนวน=1000]
// ใช้สมองบอสตัวจริง (src/core) ผู้เล่นจำลอง 8 สไตล์ → เขียนผลลง ../data/results.jsonl (ติด sample:true) + data/sample_report.json
// ไม่แตะ data/boss_stats.json (สถิติที่บอสเรียนรู้จากผู้เล่นจริง)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MOVES, resolve, BEATS } from '../src/core/moves.js';
import { BossBrain } from '../src/core/bossBrain.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const N = Number(process.argv[2]) || 1000;
const rnd = a => a[Math.floor(Math.random() * a.length)];
const beatenBy = m => MOVES.filter(x => BEATS[x].includes(m));   // ท่าที่ชนะ m

const STYLES = {
  'สุ่มล้วน':      () => rnd(MOVES),
  'สายหมัด':       () => Math.random() < .6 ? 'PUNCH' : rnd(MOVES),
  'สายการ์ด':      () => Math.random() < .5 ? 'GUARD' : rnd(MOVES),
  'วนลูป 4 ท่า':   (h) => MOVES[h.length % 4],
  'ทุ่มรัวๆ':      () => Math.random() < .55 ? 'THROW' : rnd(MOVES),
  'สลับหมัดเตะ':   (h) => h.length % 2 ? 'KICK' : 'PUNCH',
  'ชนะท่าก่อนหน้า': (h) => h.length ? rnd(beatenBy(h[h.length - 1])) : rnd(MOVES),
  'เปลี่ยนทุกยก':  (h) => rnd(MOVES.filter(m => m !== h[h.length - 1])),
};
const NAMES = Object.keys(STYLES);

const statsPath = path.join(DATA, 'boss_stats.json');
let stats; try { stats = JSON.parse(fs.readFileSync(statsPath, 'utf8')); } catch { stats = null; }
stats ||= { version: 0, matches: 0, first: {}, trans: {}, freq: {} };
const sim = structuredClone(stats);          // สถิติจำลองในหน่วยความจำ เรียนรู้ต่อเนื่องระหว่างแมตช์
for (const m of MOVES) { sim.first[m] ||= 0; sim.trans[m] ||= {}; for (const x of MOVES) sim.trans[m][x] ||= 0; }

function fight(styleName) {
  const brain = new BossBrain(sim), hist = [];
  let php = 100, bhp = 100, score = 0, round = 0;
  while (php > 0 && bhp > 0 && round < 60) {
    round++;
    const late = Math.random() < .05;
    const p = late ? 'GUARD' : STYLES[styleName](hist);
    const b = brain.decide(hist).move;
    hist.push(p);
    const r = resolve(p, b);
    php -= r.pd; bhp -= r.bd; score += r.bd * 10;
  }
  const won = bhp <= 0 && php > 0 ? true : bhp <= 0 && php <= 0 ? false : (php > 0 && bhp > 0 ? php > bhp : false);
  // เรียนรู้จากแมตช์นี้ (เหมือน record() ของเซิร์ฟเวอร์)
  if (hist.length) sim.first[hist[0]]++;
  hist.forEach((m, i) => { if (i) sim.trans[hist[i - 1]][m]++; });
  sim.version += hist.length; sim.matches++;
  return { won, score, rounds: round, bossVersion: sim.version };
}

const out = [], per = {}, now = Date.now(), span = 7 * 864e5;
for (let i = 0; i < N; i++) {
  const style = rnd(NAMES), f = fight(style);
  const rec = { t: Math.round(now - span + (i / N) * span), player: `🤖${style}#${i + 1}`.slice(0, 24), won: f.won, score: f.score, rounds: f.rounds, bossVersion: f.bossVersion, sample: true };
  rec.digest = '0x' + crypto.createHash('sha256').update(JSON.stringify(rec)).digest('hex');
  out.push(rec);
  const s = per[style] ||= { matches: 0, wins: 0, score: 0, rounds: 0 };
  s.matches++; s.wins += f.won; s.score += f.score; s.rounds += f.rounds;
}
const winRate = a => +(100 * a.filter(r => r.won).length / (a.length || 1)).toFixed(1);
const report = {
  total: N, playerWins: out.filter(r => r.won).length, playerWinRatePct: winRate(out),
  winRateFirst250Pct: winRate(out.slice(0, 250)), winRateLast250Pct: winRate(out.slice(-250)),
  avgRounds: +(out.reduce((a, r) => a + r.rounds, 0) / N).toFixed(1),
  byStyle: Object.fromEntries(Object.entries(per).map(([k, s]) => [k, { matches: s.matches, winRatePct: +(100 * s.wins / s.matches).toFixed(1), avgScore: Math.round(s.score / s.matches), avgRounds: +(s.rounds / s.matches).toFixed(1) }])),
};
fs.mkdirSync(DATA, { recursive: true });
const rp = path.join(DATA, 'results.jsonl');
const keep = fs.existsSync(rp) ? fs.readFileSync(rp, 'utf8').split('\n').filter(l => l && !JSON.parse(l).sample) : [];  // เขียนทับตัวอย่างเก่า เก็บผลจริงไว้
fs.writeFileSync(rp, [...keep, ...out.map(r => JSON.stringify(r))].join('\n') + '\n');
fs.writeFileSync(path.join(DATA, 'sample_report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
