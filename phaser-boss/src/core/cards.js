// การ์ดท่า: ชนะบอสแล้วได้ 1 ใน 8 ใบ (สุ่มจาก blockhash บน KUB Chain) ใส่ใช้ในแมตช์ถัดไปแล้วเปลี่ยนวิธีเล่นจริง
// ลำดับต้องตรงกับ cardName() ในสัญญา BossMindChain.sol
import { DMG } from './moves.js';

export const CARDS = [
  { id: 0, name: 'Iron Fist',   th: 'หมัดเหล็ก',      icon: '👊', color: '#ff5a3d', desc: 'หมัดที่ชนะ ทำดาเมจ +6' },
  { id: 1, name: 'Razor Kick',  th: 'เตะคมมีด',       icon: '🦵', color: '#ffd23f', desc: 'เตะที่ชนะ ทำดาเมจ +6' },
  { id: 2, name: 'Bulwark',     th: 'กำแพงเหล็ก',     icon: '🛡️', color: '#38e8ff', desc: 'การ์ดที่ชนะ สวนกลับแรงขึ้น (6 → 14)' },
  { id: 3, name: 'Grappler',    th: 'จอมทุ่ม',        icon: '🤼', color: '#b46bff', desc: 'ทุ่มที่ชนะ ทำดาเมจ +8' },
  { id: 4, name: 'Vampire',     th: 'ดูดเลือด',       icon: '🩸', color: '#ff3d7f', desc: 'ชนะยกไหน ฟื้น HP +5' },
  { id: 5, name: 'Second Wind', th: 'ลมหายใจที่สอง',   icon: '💨', color: '#3dff8a', desc: 'รอดตายจากหมัดสุดท้ายได้ 1 ครั้งต่อแมตช์ (เหลือ HP 1)' },
  { id: 6, name: 'Mind Veil',   th: 'ม่านบังใจ',      icon: '🌫️', color: '#9aa3dd', desc: 'บอสอ่านใจคุณไม่ออก 3 ยกแรก (สุ่มท่า)' },
  { id: 7, name: 'Tie Breaker', th: 'ตัดสินเสมอ',     icon: '⚔️', color: '#ff8a3d', desc: 'ปะทะท่าเดียวกัน คุณไม่เจ็บ บอสโดนเต็ม' },
];
export const cardById = id => CARDS[id] || null;

/** ใช้ก่อนตัดสิน: คืนท่าบอสที่อาจถูกเปลี่ยน (Mind Veil) */
export function bossMoveHook(cardId, bossMove, round, moves) {
  if (cardId === 6 && round <= 3) return moves[Math.floor(Math.random() * moves.length)];
  return bossMove;
}

/** ปรับผลหนึ่งยกตามการ์ด คืน { r, heal, saved, note } โดยไม่แก้ r เดิม */
export function applyCard(cardId, m, b, r, ctx = {}) {
  const out = { r: { ...r }, heal: 0, saved: false, note: '' };
  const c = cardById(cardId); if (!c) return out;
  const win = r.winner === 'player';
  if (cardId === 0 && win && m === 'PUNCH') { out.r.bd += 6; out.note = c.name; }
  if (cardId === 1 && win && m === 'KICK') { out.r.bd += 6; out.note = c.name; }
  if (cardId === 2 && win && m === 'GUARD') { out.r.bd = 14; out.note = c.name; }
  if (cardId === 3 && win && m === 'THROW') { out.r.bd += 8; out.note = c.name; }
  if (cardId === 4 && win) { out.heal = 5; out.note = c.name; }
  if (cardId === 7 && r.winner === 'clash') { out.r.pd = 0; out.r.bd = DMG[m]; out.note = c.name; }
  if (cardId === 5 && !ctx.used && ctx.php - out.r.pd <= 0) { out.r.pd = Math.max(0, ctx.php - 1); out.saved = true; out.note = c.name; }
  if (out.note) out.r.text += ` · 🃏 ${c.name}!`;
  return out;
}

// ---- คอลเลกชันในเครื่อง (Guest เก็บไว้ในเบราว์เซอร์ ไม่ต้องมีกระเป๋า) ----
const KEY = 'bossmind-cards';
export function loadCollection() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
export function addToCollection(entry) {
  const arr = loadCollection(); if (!arr.some(e => e.digest === entry.digest)) arr.push(entry);
  try { localStorage.setItem(KEY, JSON.stringify(arr.slice(-60))); } catch { /* เต็ม/ปิดไว้ */ }
  return arr;
}
export function markMinted(digest, tokenId, txHash) {
  const arr = loadCollection(), e = arr.find(x => x.digest === digest); if (e) { e.minted = true; e.tokenId = tokenId; e.txHash = txHash; }
  try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch { /* ไม่เป็นไร */ }
}
export const ownedCardIds = () => [...new Set(loadCollection().map(e => e.card))];
