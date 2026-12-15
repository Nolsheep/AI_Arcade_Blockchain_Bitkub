// ส่งธุรกรรมขึ้น KUB Chain ฝั่งเซิร์ฟเวอร์ด้วยกระเป๋า relayer (ผู้เล่นไม่ต้องจ่าย gas, ไม่มีการจ่ายเงินในเกม)
// คีย์ส่วนตัวอ่านจาก .env เท่านั้น (KUB_PRIVATE_KEY) — ห้าม commit/แสดง
import fs from 'node:fs';
import path from 'node:path';
import { ethers } from 'ethers';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.BOSSMIND_DATA || path.resolve(HERE, '..', '..', 'data');
const CHAIN_LOG = path.join(DATA, 'chain.jsonl');

export function createChain(ENV) {
  // KUB_NETWORK=mainnet (chain 96) หรือ testnet (25925, ค่าเริ่มต้น) — ส่งเป็น legacy tx พร้อม gasPrice จากเชนเสมอ (KUB ไม่มี EIP-1559)
  const main = String(process.env.KUB_NETWORK || ENV['kub_network'] || '').trim().toLowerCase() === 'mainnet';
  const rpc = process.env.KUB_RPC || (main ? 'https://rpc.bitkubchain.io' : 'https://rpc-testnet.bitkubchain.io');
  const explorer = process.env.KUB_EXPLORER || (main ? 'https://www.kubscan.com' : 'https://testnet.kubscan.com');
  const chainId = main ? 96 : 25925;
  const key = String(process.env.KUB_PRIVATE_KEY || ENV['kub_private_key'] || '').trim();   // ตัด \n/ช่องว่างที่ติดมาตอนวางค่าใน dashboard
  const address = String(process.env.KUB_RESULT_ADDRESS || ENV['kub_result_address'] || '').trim();
  let artifact = null;
  try { artifact = JSON.parse(fs.readFileSync(path.join(HERE, 'BossMindChain.json'), 'utf8')); } catch { /* ยังไม่ได้คอมไพล์ */ }

  const poolAddr = String(process.env.BOUNTY_POOL_ADDRESS || ENV['bounty_pool_address'] || '').trim();
  let poolArt = null;
  try { poolArt = JSON.parse(fs.readFileSync(path.join(HERE, 'BountyPool.json'), 'utf8')); } catch { /* ยังไม่ได้คอมไพล์ */ }
  const BOUNTY_UNITS = 10000n;   // 0.01 USDT (6 decimals) ต่อแมตช์

  const keyOk = /^(0x)?[0-9a-fA-F]{64}$/.test(key);
  if (key && !keyOk) console.error('KUB_PRIVATE_KEY รูปแบบไม่ถูกต้อง (ต้องเป็นเลขฐานสิบหก 64 ตัว) → ปิดโหมดเชน เกมยังเล่นได้');
  const enabled = !!(key && keyOk && address && artifact && ethers.isAddress(address));
  let contract = null, wallet = null, provider = null;
  if (enabled) {
    provider = new ethers.JsonRpcProvider(rpc, { chainId, name: main ? 'kub-mainnet' : 'kub-testnet' }, { staticNetwork: true });
    wallet = new ethers.NonceManager(new ethers.Wallet(key.startsWith('0x') ? key : '0x' + key, provider));
    contract = new ethers.Contract(address, artifact.abi, wallet);
  }
  const pool = enabled && poolArt && ethers.isAddress(poolAddr) ? new ethers.Contract(poolAddr, poolArt.abi, wallet) : null;

  // คิวส่งธุรกรรมทีละรายการ (กัน nonce ชนกัน)
  let queue = Promise.resolve();
  const enqueue = fn => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };
  const recordTx = new Map();   // digest -> Promise ของการยืนยัน recordMatch
  const status = new Map();     // txHash -> 'pending' | 'confirmed' | 'failed'

  const log = o => { try { fs.mkdirSync(DATA, { recursive: true }); fs.appendFileSync(CHAIN_LOG, JSON.stringify({ t: Date.now(), ...o }) + '\n'); } catch { /* ไม่เป็นไร */ } };
  const url = h => `${explorer}/tx/${h}`;
  const track = (hash, tx) => {
    status.set(hash, 'pending');
    return tx.wait().then(r => { status.set(hash, r?.status === 1 ? 'confirmed' : 'failed'); return r; })
      .catch(e => { status.set(hash, 'failed'); console.error('tx failed', hash, e.shortMessage || e.message); throw e; });
  };
  const ov = async () => ({ type: 0, gasPrice: BigInt(await provider.send('eth_gasPrice', [])) });
  const errMsg = e => String(e.shortMessage || e.reason || e.message || e).slice(0, 160);

  return {
    enabled, explorer, address, chainId, rpc,
    relayer: process.env.KUB_RELAYER_ADDRESS || ENV['kub_relayer_address'] || '',
    status: h => status.get(h) || 'unknown',

    /** บันทึกผลแมตช์ (ส่งแล้วคืน hash ทันที ไม่รอบล็อก) */
    recordMatch(rec, level, learned) {
      if (!enabled) return Promise.resolve({ ok: false, reason: 'chain-disabled' });
      return enqueue(async () => {
        try {
          const tx = await contract.recordMatch(rec.digest, String(rec.player).slice(0, 24), !!rec.won, Math.min(rec.score, 4e9), level, learned, await ov());
          recordTx.set(rec.digest, track(tx.hash, tx));
          log({ kind: 'match', digest: rec.digest, txHash: tx.hash });
          return { ok: true, txHash: tx.hash, url: url(tx.hash), status: 'pending' };
        } catch (e) { console.error('recordMatch failed:', errMsg(e)); return { ok: false, reason: errMsg(e) }; }
      });
    },

    /** การ์ดที่สุ่มได้ของแมตช์ชนะ: รอแมตช์ถูกบันทึก → สั่ง revealCard (blockhash ของบล็อกถัดไป) → คืนหมายเลขการ์ด 0-7 */
    card(digest) {
      if (!enabled) return Promise.resolve({ ok: false, reason: 'chain-disabled' });
      return enqueue(async () => {
        try {
          await recordTx.get(digest);
          let c = Number(await contract.cardOf(digest));
          if (!c) {
            const mb = Number(await contract.matchBlock(digest));
            for (let i = 0; i < 20 && (await provider.getBlockNumber()) <= mb + 1; i++) await new Promise(r => setTimeout(r, 3000));   // ต้องรอบล็อก mb+2 ก่อน
            const tx = await contract.revealCard(digest, await ov()); track(tx.hash, tx).catch(() => {}); await tx.wait(); log({ kind: 'reveal', digest, txHash: tx.hash });
            c = Number(await contract.cardOf(digest));
          }
          if (!c) return { ok: false, reason: 'reveal-pending' };
          return { ok: true, card: c - 1, matchBlock: Number(await contract.matchBlock(digest)) };
        } catch (e) { console.error('card failed:', errMsg(e)); return { ok: false, reason: errMsg(e) }; }
      });
    },

    async isWin(digest) { try { return enabled && await contract.matchWon(digest); } catch { return false; } },
    bountyPool: pool ? poolAddr : '',
    /** รางวัล USDT: ผู้เล่นต้องเป็นเจ้าของ NFT การ์ดของแมตช์นั้นจริง (ตรวจบนเชน) แมตช์ละครั้ง */
    claimBounty(tokenId, digest, to) {
      if (!pool) return Promise.resolve({ ok: false, reason: 'bounty-disabled' });
      return enqueue(async () => {
        try {
          if (!ethers.isAddress(to)) return { ok: false, reason: 'ที่อยู่กระเป๋าไม่ถูกต้อง' };
          const info = await contract.cards(BigInt(tokenId));
          if (String(info.digest).toLowerCase() !== String(digest).toLowerCase()) return { ok: false, reason: 'การ์ดไม่ตรงกับแมตช์' };
          if ((await contract.ownerOf(BigInt(tokenId))).toLowerCase() !== to.toLowerCase()) return { ok: false, reason: 'คุณไม่ใช่เจ้าของการ์ดนี้' };
          if (await pool.paid(digest)) return { ok: false, reason: 'รับรางวัลของแมตช์นี้ไปแล้ว' };
          if ((await pool.balance()) < BOUNTY_UNITS) return { ok: false, reason: 'กองรางวัลหมดแล้ว' };
          const tx = await pool.payout(to, digest, BOUNTY_UNITS, await ov());
          track(tx.hash, tx).catch(() => {}); await tx.wait(); log({ kind: 'bounty', digest, to, txHash: tx.hash });
          return { ok: true, txHash: tx.hash, url: url(tx.hash), amount: '0.01' };
        } catch (e) { console.error('bounty failed:', errMsg(e)); return { ok: false, reason: errMsg(e) }; }
      });
    },
    async poolBalance() { try { return pool ? ethers.formatUnits(await pool.balance(), 6) : null; } catch { return null; } },

    async balance() { if (!enabled) return null; try { return ethers.formatEther(await provider.getBalance(await wallet.getAddress())); } catch { return null; } },
    async onchainBoss() {
      if (!enabled) return null;
      try { const b = await contract.boss(); return { level: Number(b.level), matches: Number(b.matches), playerWins: Number(b.playerWins), bossWins: Number(b.bossWins), learnedMoves: Number(b.learnedMoves) }; }
      catch { return null; }
    },
  };
}
