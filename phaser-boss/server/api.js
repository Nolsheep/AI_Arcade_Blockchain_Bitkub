// API ฝั่งเซิร์ฟเวอร์: สถิติบอส + โปรไฟล์ผู้เล่น (บอสจำผู้เล่นข้ามแมตช์) + บันทึกผล/สกอร์บอร์ด/เชน
// ใช้ไฟล์สถิติร่วมกับเวอร์ชัน Python เดิม (../data/boss_stats.json)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isAddress } from 'ethers';
import { createChain } from './chain.js';
import { createPersist } from './persist.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');           // โฟลเดอร์ gamehack
const DATA = process.env.BOSSMIND_DATA || path.join(ROOT, 'data');   // ตั้ง BOSSMIND_DATA เพื่อทดสอบโดยไม่แตะข้อมูลจริง
const STATS_PATH = path.join(DATA, 'boss_stats.json');
const RESULTS_PATH = path.join(DATA, 'results.jsonl');
const MOVES = ['PUNCH', 'KICK', 'GUARD', 'THROW'];
const TH = { PUNCH: 'หมัด', KICK: 'เตะ', GUARD: 'การ์ด', THROW: 'ทุ่ม' };


function readEnvFile() {
  const out = {};
  for (const p of [path.join(ROOT, '.env'), path.join(HERE, '..', '.env')]) {
    try {
      for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
        const i = line.indexOf('=');
        if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      }
    } catch { /* ไม่มีไฟล์ก็ข้าม */ }
  }
  return out;
}
const ENV = readEnvFile();

const chain = createChain(ENV);
const persist = createPersist(ENV, DATA, ['boss_stats.json', 'players.json', 'results.jsonl']);
await persist.hydrate();            // เซิร์ฟเวอร์ใหม่ + ดิสก์ว่าง → ดึงข้อมูลจาก Supabase ก่อนรับคำขอ
/** LV บอสขึ้นจริงตามจำนวนแมตช์ทั้งหมด (ทุก 5 แมตช์ = 1 LV สูงสุด 20) */
const EXP_PER_LV = 60;                                              // EXP = จำนวนท่าที่บอสเรียนรู้จากผู้เล่นทุกคน (1 ท่า = 1 EXP)
const levelOf = st => Math.min(20, Math.floor((st.version || 0) / EXP_PER_LV));
const expInfo = st => { const lv = levelOf(st), max = lv >= 20; return { bossLevel: lv, bossExp: max ? EXP_PER_LV : (st.version || 0) % EXP_PER_LV, bossExpNeed: EXP_PER_LV, bossMax: max }; };

// เซิร์ฟเวอร์ใหม่/ดิสก์หาย (โฮสต์ฟรี): กู้เลเวลบอสและยอดแมตช์จากสัญญาบนเชน (ตารางท่าที่เรียนรู้จะเริ่มสะสมใหม่)
setTimeout(async () => {
  try {
    const s = loadStats(); if (s.matches > 0 || !chain.enabled) return;
    const b = await chain.onchainBoss(); if (!b || !b.matches) return;
    s.version = b.learnedMoves; s.matches = b.matches; s.player_wins = b.playerWins; s.boss_wins = b.bossWins; saveStats(s);
    console.log(`กู้สถานะบอสจากเชน: LV ${levelOf(s)}, ${b.matches} แมตช์`);
  } catch (e) { console.error('กู้สถานะบอสจากเชนไม่สำเร็จ', e.message); }
}, 1500);

const PLAYERS_PATH = path.join(DATA, 'players.json');
const loadPlayers = () => { try { return JSON.parse(fs.readFileSync(PLAYERS_PATH, 'utf8')); } catch { return {}; } };
const savePlayers = o => { fs.mkdirSync(DATA, { recursive: true }); const t = PLAYERS_PATH + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, PLAYERS_PATH); persist.touch('players.json'); };
const pkey = n => String(n || '').trim().toLowerCase().slice(0, 24);
const emptyProfile = () => ({ matches: 0, freq: Object.fromEntries(MOVES.map(m => [m, 0])), trans: Object.fromEntries(MOVES.map(p => [p, Object.fromEntries(MOVES.map(m => [m, 0]))])), trans2: {} });
/** บอสจดจำผู้เล่นรายชื่อ: เรียนรู้จากทุกแมตช์ที่ใช้ชื่อนี้ (ไม่เก็บข้อมูลอื่น) */
function learnPlayer(name, moves) {
  const k = pkey(name); if (!k || !moves.length) return;
  const all = loadPlayers(), P = (all[k] ||= emptyProfile());
  P.matches++; moves.forEach((m, i) => { P.freq[m]++; if (i) P.trans[moves[i - 1]][m]++; if (i > 1) { const key = moves[i - 2] + ',' + moves[i - 1]; (P.trans2[key] ||= {}); P.trans2[key][m] = (P.trans2[key][m] || 0) + 1; } });
  const keys = Object.keys(all); if (keys.length > 3000) delete all[keys[0]];
  savePlayers(all);
}

const emptyStats = () => ({
  version: 0, matches: 0, boss_wins: 0, player_wins: 0,
  freq: Object.fromEntries(MOVES.map(m => [m, 0])),
  first: Object.fromEntries(MOVES.map(m => [m, 0])),
  trans: Object.fromEntries(MOVES.map(p => [p, Object.fromEntries(MOVES.map(m => [m, 0]))])),
});
function loadStats() {
  try { return JSON.parse(fs.readFileSync(STATS_PATH, 'utf8')); } catch { return emptyStats(); }
}
function saveStats(s) {
  fs.mkdirSync(DATA, { recursive: true });
  const tmp = STATS_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(s));
  fs.renameSync(tmp, STATS_PATH); persist.touch('boss_stats.json');
}
const pct = c => { const t = Object.values(c).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(c).map(([m, n]) => [TH[m], Math.round(100 * n / t)])); };

let chainTimes = [];
const CHAIN_PER_HOUR = Number(process.env.CHAIN_PER_HOUR) || 200;
async function record(req) {
  const moves = (req.moves || []).filter(m => MOVES.includes(m)).slice(0, 200);
  const s = loadStats();
  if (moves.length) s.first[moves[0]]++;
  moves.forEach((m, i) => { s.freq[m]++; if (i) s.trans[moves[i - 1]][m]++; if (i > 1) { const key = moves[i - 2] + ',' + moves[i - 1]; (s.trans2 ||= {}); (s.trans2[key] ||= {}); s.trans2[key][m] = (s.trans2[key][m] || 0) + 1; } });
  learnPlayer(req.player, moves);
  s.version += moves.length;
  s.matches++;
  req.won ? s.player_wins++ : s.boss_wins++;
  saveStats(s);
  // บันทึกผลพร้อม digest (สิ่งที่จะนำไปเขียนลงเชนฟรีในวันงาน) — ไม่เก็บอะไรนอกจากผลการแข่ง
  const rec = { t: Date.now(), player: String(req.player || '').slice(0, 24), won: !!req.won,
    score: Number(req.score) || 0, rounds: Number(req.rounds) || 0, bossVersion: s.version };
  rec.digest = '0x' + crypto.createHash('sha256').update(JSON.stringify(rec)).digest('hex');
  fs.appendFileSync(RESULTS_PATH, JSON.stringify(rec) + '\n'); persist.touch('results.jsonl');
  const all = bestPerPlayer();
  const rank = 1 + all.findIndex(r => r.t === rec.t || String(r.player).trim().toLowerCase() === rec.player.trim().toLowerCase());
  // เขียนผลลงเชน (ส่งธุรกรรมแล้วคืน hash ทันที; ถ้าล้มเหลวเกมยังเล่นต่อได้)
  const learned = s.version;
  // กัน relayer เสีย gas ให้ผลปลอม/สแปม: ต้องมีอย่างน้อย 3 ท่า และจำกัดจำนวนครั้งต่อชั่วโมง (รวมทุกคน)
  const nowH = Date.now() - 3600e3; chainTimes = chainTimes.filter(t => t > nowH);
  const allowChain = moves.length >= 3 && chainTimes.length < CHAIN_PER_HOUR;
  if (allowChain) chainTimes.push(Date.now());
  const ch = !allowChain ? { ok: false, reason: moves.length < 3 ? 'สั้นเกินไป' : 'rate-limit' }
    : await Promise.race([chain.recordMatch(rec, levelOf(s), learned), new Promise(r => setTimeout(() => r({ ok: false, reason: 'timeout' }), 12000))]);
  return { version: s.version, matches: s.matches, ...expInfo(s), gained: moves.length, digest: rec.digest, rank: rank || null, total: all.length, won: rec.won, chain: ch };
}

/** ผลดีที่สุดต่อชื่อ (ไม่นับชื่อซ้ำ) เฉพาะผู้เล่นจริง เรียง: ชนะก่อน แล้วคะแนน */
function bestPerPlayer() {
  let rows = [];
  try { rows = fs.readFileSync(RESULTS_PATH, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => !r.sample); } catch { /* ยังไม่มีผล */ }
  const best = new Map();
  for (const r of rows) {
    const k = String(r.player).trim().toLowerCase(), b = best.get(k);
    if (!b || (r.won - b.won) > 0 || (r.won === b.won && r.score > b.score)) best.set(k, r);
  }
  return [...best.values()].sort((a, b) => (b.won - a.won) || (b.score - a.score));
}
function leaderboard(limit = 10) {
  const all = bestPerPlayer();
  return { total: all.length, wins: all.filter(r => r.won).length,
    top: all.slice(0, limit).map(r => ({ player: r.player, won: r.won, score: r.score, rounds: r.rounds })) };
}

const CONFIG = {
  chain: {
    adapter: chain.enabled ? 'kub' : 'local',         // 'kub' เมื่อมีคีย์ relayer + ที่อยู่สัญญา
    contract: chain.address,
    bountyPool: chain.bountyPool, bountyUsdt: '0.01',
    chainId: chain.chainId, chainName: chain.chainId === 96 ? 'KUB Mainnet' : 'KUB Testnet',
    rpc: chain.rpc, explorer: chain.explorer,
  },
};

/** การ์ดของแมตช์ชนะ (สุ่มจาก blockhash บนเชน) — ตรวจว่า digest เป็นผลชนะจริง */
async function card(digest) {
  digest = String(digest || '');
  let rec = null;
  try { rec = fs.readFileSync(RESULTS_PATH, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).find(r => r.digest === digest); } catch { /* ไม่มีไฟล์ */ }
  // เซิร์ฟเวอร์รีสตาร์ตแล้วไฟล์ผลหาย (โฮสต์ฟรีไม่มีดิสก์ถาวร) → ถามเชนแทน: แมตช์ที่ชนะถูกบันทึกบนสัญญาแล้ว
  if (!rec && await chain.isWin(digest)) rec = { won: true, digest };
  if (!rec) return { ok: false, reason: 'ไม่พบแมตช์นี้' };
  if (!rec.won) return { ok: false, reason: 'การ์ดสำหรับผู้ที่ชนะบอสเท่านั้น' };
  const r = await chain.card(digest);
  return r.ok ? { ...r, contract: chain.address, explorer: chain.explorer, chainId: chain.chainId } : r;
}

const readBody = req => new Promise(resolve => {
  let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); req.on('error', () => resolve({}));
});

/** คืน true ถ้าจัดการคำขอแล้ว (เส้นทาง /api/*) */
export async function handleApi(req, res) {
  if (!req.url.startsWith('/api/')) return false;
  // CORS: ให้เครื่องมือ/เว็บอื่นที่รันคนละพอร์ตเรียกได้เรียกได้ (ไม่มีคีย์ลับในการตอบกลับ)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  try {
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && url === '/api/stats') { const st = loadStats(); return send(200, { ...st, ...expInfo(st) }), true; }
    if (req.method === 'GET' && url === '/api/chain') {
      const st = loadStats();
      return send(200, { enabled: chain.enabled, contract: chain.address, explorer: chain.explorer, relayer: chain.relayer,
        balance: await chain.balance(), local: { level: levelOf(st), matches: st.matches, learnedMoves: st.version }, onchain: await chain.onchainBoss() }), true;
    }
    if (req.method === 'GET' && url === '/api/health') return send(200, { chain: chain.enabled, bountyPool: !!chain.bountyPool, persist: persist.status, uptimeSec: Math.round(process.uptime()) }), true;
    if (req.method === 'GET' && url === '/api/tx') { const h = new URL(req.url, 'http://x').searchParams.get('hash') || ''; return send(200, { status: chain.status(h) }), true; }
    if (req.method === 'GET' && url === '/api/card') { const d = new URL(req.url, 'http://x').searchParams.get('digest') || ''; return send(200, await card(d)), true; }
    if (req.method === 'POST' && url === '/api/bounty') { const b = await readBody(req); return send(200, await chain.claimBounty(String(b.tokenId || ''), String(b.digest || ''), String(b.address || ''))), true; }
    if (req.method === 'GET' && url === '/api/profile') { const n = new URL(req.url, 'http://x').searchParams.get('player') || ''; const P = loadPlayers()[pkey(n)]; return send(200, P || { matches: 0 }), true; }
    if (req.method === 'GET' && url === '/api/leaderboard') return send(200, leaderboard()), true;
    if (req.method === 'GET' && url === '/api/config') return send(200, CONFIG), true;
    if (req.method === 'POST' && url === '/api/result') return send(200, await record(await readBody(req))), true;
    send(404, {});
  } catch (e) { console.error('api error', e); send(500, { error: String(e.message || e) }); }
  return true;
}
