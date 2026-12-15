// เสียงพูดของบอส (ตัวเลือก) — ตอนนี้ใช้ speechSynthesis ของเบราว์เซอร์ (ฟรี)
// วันงาน: สลับเป็น ElevenLabs TTS ได้โดยแก้ฟังก์ชัน speak() ที่เดียว (ให้เซิร์ฟเวอร์เป็นตัวกลางเก็บคีย์)
let on = true;   // เปิดเป็นค่าเริ่มต้น: บอสพูดไทย (ถ้าเบราว์เซอร์มีเสียงไทย)
try { const v = localStorage.getItem('bossmind-voice'); if (v !== null) on = v === '1'; } catch {}
const thVoice = () => speechSynthesis.getVoices().find(v => v.lang?.toLowerCase().startsWith('th'));
if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();   // โหลดรายการเสียงล่วงหน้า
export const voice = {
  get available() { return typeof speechSynthesis !== 'undefined' && !!thVoice(); },
  get on() { return on; },
  toggle() { on = !on; try { localStorage.setItem('bossmind-voice', on ? '1' : '0'); } catch {} if (!on) speechSynthesis?.cancel(); return on; },
  speak(text) {
    if (!on || !text || typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'th-TH'; u.pitch = 0.5; u.rate = 1.0;
    const v = thVoice(); if (v) u.voice = v;
    speechSynthesis.speak(u);
  },
};
