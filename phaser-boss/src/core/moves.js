// ระบบท่าต่อสู้ (กฎล้วนๆ ไม่ผูกกับ Phaser) — แก้สมดุลเกมที่นี่ที่เดียว
export const MOVES = ['PUNCH', 'KICK', 'GUARD', 'THROW'];
export const TH = { PUNCH: 'หมัด', KICK: 'เตะ', GUARD: 'การ์ด', THROW: 'ทุ่ม' };
export const ICON = { PUNCH: '👊', KICK: '🦵', GUARD: '🛡️', THROW: '🤼' };
export const COLOR = { PUNCH: 0xff5a3d, KICK: 0xffd23f, GUARD: 0x38e8ff, THROW: 0xb46bff };
export const DMG = { PUNCH: 10, KICK: 14, THROW: 20, GUARD: 0 };
export const GUARD_COUNTER = 6;
// BEATS[a] = ท่าที่ a ชนะ
export const BEATS = { KICK: ['PUNCH'], PUNCH: ['THROW'], THROW: ['KICK', 'GUARD'], GUARD: ['PUNCH', 'KICK'] };
export const losesTo = m => MOVES.filter(x => BEATS[x].includes(m));

/**
 * ตัดสินผลหนึ่งยก
 * @returns {{pd:number, bd:number, text:string, winner:'player'|'boss'|'clash'|'none'}}
 *   pd = ดาเมจที่ผู้เล่นโดน, bd = ดาเมจที่บอสโดน
 */
export function resolve(p, b) {
  if (p === b) {
    return p === 'GUARD'
      ? { pd: 0, bd: 0, text: 'ต่างคนต่างการ์ด... เงียบกริบ', winner: 'none' }
      : { pd: DMG[b] / 2, bd: DMG[p] / 2, text: 'ปะทะกันกลางอากาศ! เจ็บทั้งคู่', winner: 'clash' };
  }
  if (BEATS[p].includes(b)) {
$0

    return { pd: 0, bd: p === 'GUARD' ? GUARD_COUNTER : DMG[p], winner: 'player',
      text: p === 'GUARD' ? 'การ์ดสวย! สวนกลับ' : `${TH[p]} ชนะ ${TH[b]}!` };
  }
  return { pd: b === 'GUARD' ? GUARD_COUNTER : DMG[b], bd: 0, winner: 'boss',
    text: b === 'GUARD' ? 'บอสการ์ดทัน แล้วสวนคุณ!' : `บอสใช้${TH[b]} ชนะ${TH[p]}ของคุณ` };
}

/** ผลตอบแทนของบอส (ดาเมจที่ทำ - ดาเมจที่โดน) */
export const payoff = (p, b) => { const r = resolve(p, b); return r.pd - r.bd; };
