// ตั้งกองรางวัล USDT บน KUB Mainnet: node scripts/usdt-setup.js quote|swap <KUB>|deploy|fund <USDT>|status
// ใช้คีย์ KUB_PRIVATE_KEY จาก ../.env (ห้ามแสดงคีย์) ส่ง legacy tx เสมอ
import fs from 'node:fs';
import path from 'node:path';
import { ethers } from 'ethers';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = path.join(ROOT, '..', '.env');
const env = Object.fromEntries(fs.readFileSync(ENV_PATH, 'utf8').split('\n').filter(l => l.includes('=') && !l.startsWith('#')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const KKUB = '0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5', USDT = '0x21CdC3706B8C7B1836Df0E533Dd884069521350B';
const ROUTER = '0x6A37687F06780ee8B1b8634b7f7c053cCc58672a', QUOTER = '0x63661462C66f13eD121f394Dc57726c1c33672de';
const provider = new ethers.JsonRpcProvider('https://rpc.bitkubchain.io', { chainId: 96, name: 'kub-mainnet' }, { staticNetwork: true });
const wallet = new ethers.Wallet(env.KUB_PRIVATE_KEY, provider);
const legacy = async () => ({ type: 0, gasPrice: BigInt(await provider.send('eth_gasPrice', [])) });
const erc20 = new ethers.Contract(USDT, ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)', 'function transfer(address,uint256)'], wallet);
const quoter = new ethers.Contract(QUOTER, ['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)'], provider);
const router = new ethers.Contract(ROUTER, ['function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)'], wallet);
const [cmd, arg] = process.argv.slice(2);
const dec = Number(await erc20.decimals());
const quote = async amountIn => (await quoter.quoteExactInputSingle.staticCall({ tokenIn: KKUB, tokenOut: USDT, amountIn, fee: 500, sqrtPriceLimitX96: 0 }))[0];
const poolAddr = () => { try { return fs.readFileSync(ENV_PATH, 'utf8').match(/^BOUNTY_POOL_ADDRESS=(.*)$/m)?.[1]?.trim(); } catch { return ''; } };

if (cmd === 'quote' || cmd === 'swap') {
  const amountIn = ethers.parseEther(arg || '0.1'), out = await quote(amountIn);
  console.log(`${ethers.formatEther(amountIn)} KUB → ${ethers.formatUnits(out, dec)} USDT (decimals ${dec})`);
  if (cmd === 'swap') {
    const p = { tokenIn: KKUB, tokenOut: USDT, fee: 500, recipient: wallet.address, deadline: Math.floor(Date.now() / 1000) + 600, amountIn, amountOutMinimum: out * 990n / 1000n, sqrtPriceLimitX96: 0 };
    await router.exactInputSingle.staticCall(p, { value: amountIn });
    const tx = await router.exactInputSingle(p, { value: amountIn, ...(await legacy()) }); await tx.wait();
    console.log('swap tx', tx.hash);
  }
} else if (cmd === 'deploy') {
  const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'BountyPool.json'), 'utf8'));
  const c = await new ethers.ContractFactory(art.abi, art.bytecode, wallet).deploy(USDT, ethers.parseUnits(arg || '0.02', dec), await legacy());
  await c.waitForDeployment(); const a = await c.getAddress();
  let t = fs.readFileSync(ENV_PATH, 'utf8');
  t = /^BOUNTY_POOL_ADDRESS=/m.test(t) ? t.replace(/^BOUNTY_POOL_ADDRESS=.*$/m, 'BOUNTY_POOL_ADDRESS=' + a) : t.replace(/\n?$/, '\n') + 'BOUNTY_POOL_ADDRESS=' + a + '\n';
  fs.writeFileSync(ENV_PATH, t); console.log('BountyPool', a, 'tx', c.deploymentTransaction().hash);
} else if (cmd === 'fund') {
  const to = poolAddr(); if (!to) throw new Error('ยังไม่ได้ deploy pool');
  const tx = await erc20.transfer(to, ethers.parseUnits(arg, dec), await legacy()); await tx.wait(); console.log('fund tx', tx.hash);
} else {
  console.log('wallet USDT', ethers.formatUnits(await erc20.balanceOf(wallet.address), dec), '| KUB', ethers.formatEther(await provider.getBalance(wallet.address)));
  const pa = poolAddr(); if (pa) console.log('pool', pa, 'USDT', ethers.formatUnits(await erc20.balanceOf(pa), dec));
}
