// รีเซ็ตข้อมูลเกมก่อนขึ้นเวที (บอสกลับเป็น LV.0, สกอร์บอร์ดว่าง) โดย "สำรองข้อมูลเดิมไว้ก่อนเสมอ"
//   node scripts/reset-demo.js          → แสดงว่าจะทำอะไร (ยังไม่แตะไฟล์)
//   node scripts/reset-demo.js --yes    → สำรองไว้ที่ data/backup-<เวลา>/ แล้วรีเซ็ตจริง
// กู้คืน: คัดลอกไฟล์ในโฟลเดอร์ backup กลับมาที่ data/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DATA = process.env.BOSSMIND_DATA || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const FILES = ['boss_stats.json', 'results.jsonl', 'players.json', 'sample_report.json'];
const EMPTY = { 'boss_stats.json': JSON.stringify({ version: 0, matches: 0, boss_wins: 0, player_wins: 0, freq: { PUNCH: 0, KICK: 0, GUARD: 0, THROW: 0 }, first: { PUNCH: 0, KICK: 0, GUARD: 0, THROW: 0 }, trans: Object.fromEntries(['PUNCH', 'KICK', 'GUARD', 'THROW'].map(p => [p, { PUNCH: 0, KICK: 0, GUARD: 0, THROW: 0 }])), trans2: {} }), 'results.jsonl': '', 'players.json': '{}' };
const yes = process.argv.includes('--yes');
const present = FILES.filter(f => fs.existsSync(path.join(DATA, f)));
console.log('โฟลเดอร์ข้อมูล:', DATA); console.log('ไฟล์ที่จะสำรองแล้วรีเซ็ต:', Object.keys(EMPTY).filter(f => present.includes(f)).join(', ') || '(ไม่มี)');
if (!yes) { console.log('\nนี่คือการจำลอง ยังไม่ได้เปลี่ยนอะไร — รันด้วย --yes เพื่อทำจริง'); process.exit(0); }
const dir = path.join(DATA, 'backup-' + new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(dir, { recursive: true });
present.forEach(f => fs.copyFileSync(path.join(DATA, f), path.join(dir, f)));
Object.entries(EMPTY).forEach(([f, c]) => fs.writeFileSync(path.join(DATA, f), c));
console.log('สำรองไว้ที่', dir, '\nรีเซ็ตแล้ว: บอส LV.0, สกอร์บอร์ดว่าง');
