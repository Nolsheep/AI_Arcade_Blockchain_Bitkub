// ไคลเอนต์เรียกเซิร์ฟเวอร์ (สถิติ / คำยั่ว / ส่งผล) — ทุกอย่างล้มเหลวได้โดยเกมไม่พัง
// VITE_API_BASE: ถ้าหน้าเกมอยู่ Vercel และ API อยู่ Render ใส่ URL ของ API (ไม่มี / ท้าย) ตอน build; ว่าง = โดเมนเดียวกัน
// ไม่ได้ตั้งค่า: หน้าเกมบน *.vercel.app เรียก API ที่ Render อัตโนมัติ (CORS เปิดไว้แล้ว) ที่อื่นใช้โดเมนเดียวกัน
const DEFAULT_API = typeof location !== 'undefined' && /\.vercel\.app$/.test(location.hostname) ? 'https://boss-mind.onrender.com' : '';
const BASE = (import.meta.env.VITE_API_BASE || DEFAULT_API).replace(/\/$/, '');
const j = async (path, body, ms = 15000) => {
  const url = BASE + path;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, body === undefined ? { signal: ctl.signal }
      : { method: 'POST', body: JSON.stringify(body), signal: ctl.signal });
    return await r.json();
  } finally { clearTimeout(t); }
};
const EMPTY = { version: 0, matches: 0, boss_wins: 0, player_wins: 0, first: {}, trans: {}, freq: {} };

export const api = {
  stats: () => j('/api/stats').catch(() => ({ ...EMPTY })),
  leaderboard: () => j('/api/leaderboard').catch(() => ({ total: 0, wins: 0, top: [] })),
  config: () => j('/api/config').catch(() => ({ chain: { adapter: 'local' } })),
  profile: name => j('/api/profile?player=' + encodeURIComponent(name || '')).catch(() => ({ matches: 0 })),
  tx: hash => j('/api/tx?hash=' + encodeURIComponent(hash)).catch(() => ({ status: 'unknown' })),
  bounty: (tokenId, digest, address) => j('/api/bounty', { tokenId, digest, address }, 60000).catch(() => ({ ok: false, reason: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' })),
  card: digest => j('/api/card?digest=' + encodeURIComponent(digest), undefined, 90000).catch(() => ({ ok: false, reason: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' })),
  result: payload => j('/api/result', payload, 40000).catch(() => null),
};
