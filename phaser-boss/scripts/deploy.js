// ดีพลอยสัญญา BossMindChain บน KUB Testnet: node scripts/compile.js && node scripts/deploy.js
// ต้องมี KUB_PRIVATE_KEY ใน ../.env และ relayer มี tKUB (ขอจาก faucet) — สำเร็จแล้วเขียน KUB_RESULT_ADDRESS ลง .env ให้เอง
import fs from 'node:fs';
import path from 'node:path';
import { ethers } from 'ethers';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = path.join(ROOT, '..', '.env');
const env = Object.fromEntries(fs.readFileSync(ENV_PATH, 'utf8').split('\n').filter(l => l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
if (!env.KUB_PRIVATE_KEY) { console.error('ไม่พบ KUB_PRIVATE_KEY ใน .env'); process.exit(1); }
const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'BossMindChain.json'), 'utf8'));
const main = String(env.KUB_NETWORK || '').toLowerCase() === 'mainnet';
const provider = new ethers.JsonRpcProvider(main ? 'https://rpc.bitkubchain.io' : 'https://rpc-testnet.bitkubchain.io', { chainId: main ? 96 : 25925, name: main ? 'kub-mainnet' : 'kub-testnet' }, { staticNetwork: true });
const wallet = new ethers.Wallet(env.KUB_PRIVATE_KEY, provider);
const bal = await provider.getBalance(wallet.address);
console.log('relayer:', wallet.address, '| balance:', ethers.formatEther(bal), (main ? 'KUB' : 'tKUB'));
if (bal === 0n) { console.error('relayer ยังไม่มี tKUB — ขอจาก faucet ก่อน'); process.exit(2); }
const f = new ethers.ContractFactory(art.abi, art.bytecode, wallet);
const gasPrice = BigInt(await provider.send('eth_gasPrice', []));   // KUB ไม่มี EIP-1559: legacy tx เท่านั้น
const c = await f.deploy({ type: 0, gasPrice });
console.log('deploy tx:', c.deploymentTransaction().hash);
await c.waitForDeployment();
const addr = await c.getAddress();
let txt = fs.readFileSync(ENV_PATH, 'utf8');
txt = /^KUB_RESULT_ADDRESS=.*$/m.test(txt) ? txt.replace(/^KUB_RESULT_ADDRESS=.*$/m, 'KUB_RESULT_ADDRESS=' + addr) : txt.replace(/\n?$/, '\n') + 'KUB_RESULT_ADDRESS=' + addr + '\n';
fs.writeFileSync(ENV_PATH, txt);
console.log('deployed:', addr);
console.log('explorer: ' + (main ? 'https://www.kubscan.com' : 'https://testnet.kubscan.com') + '/address/' + addr);
