// เก็บไฟล์ข้อมูลเกมลง Supabase (ตาราง kv) เพื่อให้ไม่หายเมื่อโฮสต์ฟรีรีสตาร์ต
// ไฟล์ในดิสก์ยังเป็นแหล่งหลักที่โค้ดเดิมอ่าน/เขียน (เร็วและเป็น sync) ที่นี่แค่ "ดึงตอนเริ่ม" และ "ส่งตามหลังแบบหน่วงเวลา"
// ต้องมี SUPABASE_URL และ SUPABASE_SERVICE_KEY (คีย์ฝั่งเซิร์ฟเวอร์ ห้ามใส่ในหน้าเกม) ถ้าไม่มี = ทำงานแบบเดิม
import fs from 'node:fs';
import path from 'node:path';

export function createPersist(ENV, dataDir, files) {
  const url = String(process.env.SUPABASE_URL || ENV['supabase_url'] || '').trim().replace(/\/$/, '');
  const key = String(process.env.SUPABASE_SERVICE_KEY || ENV['supabase_service_key'] || '').trim();
  const enabled = !!(url && key);
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const timers = new Map();
  const MAX = 4_000_000;   // ตัดไฟล์ผลที่ใหญ่เกิน ~4MB ทางฝั่งเก็บ (เก็บท้ายไฟล์)

  async function hydrate() {
    if (!enabled) return { enabled: false };
    let restored = [];
    for (const f of files) {
      const p = path.join(dataDir, f);
      if (fs.existsSync(p) && fs.statSync(p).size > 2) continue;       // มีไฟล์ในเครื่องแล้ว
      try {
        const r = await fetch(`${url}/rest/v1/kv?key=eq.${encodeURIComponent(f)}&select=value`, { headers, signal: AbortSignal.timeout(8000) });
        const rows = await r.json();
        if (Array.isArray(rows) && rows[0]?.value) { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(p, rows[0].value); restored.push(f); }
      } catch (e) { console.error('persist hydrate', f, e.message); }
    }
    if (restored.length) console.log('กู้ข้อมูลจาก Supabase:', restored.join(', '));
    return { enabled: true, restored };
  }

  function touch(file) {
    if (!enabled) return;
    clearTimeout(timers.get(file));
    timers.set(file, setTimeout(async () => {
      try {
        let v = fs.readFileSync(path.join(dataDir, file), 'utf8');
        if (v.length > MAX) v = v.slice(v.indexOf('\n', v.length - MAX) + 1);
        const r = await fetch(`${url}/rest/v1/kv?on_conflict=key`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify({ key: file, value: v, updated_at: new Date().toISOString() }), signal: AbortSignal.timeout(10000) });
        if (!r.ok) console.error('persist upsert', file, r.status, (await r.text()).slice(0, 120));
      } catch (e) { console.error('persist upsert', file, e.message); }
    }, 2000));
  }
  return { enabled, hydrate, touch };
}
