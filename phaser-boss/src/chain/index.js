// โมดูลออนเชน (แยกจากตัวเกม) — เกมเรียกแค่ chain.recordResult(...)
// KUB Chain: relayer บันทึกแมตช์ + สุ่มการ์ดจาก blockhash; ผู้เล่นเชื่อมกระเป๋ามินต์การ์ดเองที่ src/chain/wallet.js
//
// โหมด 'kub': เซิร์ฟเวอร์ (relayer) เป็นผู้จ่าย gas และส่งธุรกรรมขึ้น KUB Testnet ผู้เล่นไม่ต้องมีกระเป๋า/ไม่ต้องจ่ายอะไร
//   - บันทึกผลทุกแมตช์ + อัปเดต LV/สถิติบอสบนเชน (ตรวจสอบได้ว่าเป็นบอสตัวเดียวกันที่เรียนจากทุกคน)
//   - 
// โหมด 'local': สตับ (ไม่มีคีย์/สัญญา) เก็บในเครื่องเท่านั้น
import { api } from '../core/api.js';

let cfg = { adapter: 'local' };
let explorer = 'https://testnet.kubscan.com';

export const chain = {
  configure(c = {}) { cfg = c; explorer = c.explorer || explorer; },
  get mode() { return cfg.adapter; },
  get enabled() { return cfg.adapter === 'kub'; },
  explorerUrl: (kind, id) => `${explorer}/${kind}/${id}`,

  /** serverChain = ผล chain จาก /api/result */
  recordResult(result, serverChain) {
    if (cfg.adapter !== 'kub') {
      try {
        const k = 'bossmind-receipts', arr = JSON.parse(localStorage.getItem(k) || '[]');
        arr.push({ ...result, t: Date.now() }); localStorage.setItem(k, JSON.stringify(arr.slice(-50)));
      } catch { /* ไม่เป็นไร */ }
      return { ok: true, mode: 'local', message: 'โหมดทดสอบ: บันทึกผลในเครื่อง (ยังไม่ได้เขียนลง KUB Chain)' };
    }
    if (serverChain?.ok) return { ok: true, mode: 'kub', txHash: serverChain.txHash, url: serverChain.url, message: 'บันทึกผลลง KUB Chain แล้ว' };
    return { ok: false, mode: 'kub', message: 'เขียนลงเชนไม่สำเร็จ (' + (serverChain?.reason || 'ไม่ทราบสาเหตุ') + ') เกมยังเล่นต่อได้' };
  },

  /** รอจนธุรกรรมถูกยืนยัน (สูงสุด ~25 วินาที) → 'confirmed' | 'failed' | 'pending' */
  async waitConfirm(hash, onTick) {
    for (let i = 0; i < 12; i++) {
      const s = (await api.tx(hash)).status;
      if (s === 'confirmed' || s === 'failed') return s;
      onTick?.(s); await new Promise(r => setTimeout(r, 2000));
    }
    return 'pending';
  },

};
