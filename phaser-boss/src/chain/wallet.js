// เชื่อมกระเป๋า + มินต์การ์ดบน KUB (ใช้เฉพาะ eth_sendTransaction เพราะ KUB Wallet เซ็นข้อความแบบ ERC-1271)
// ลำดับ: EIP-6963 (KUB Wallet in-app / MetaMask ฯลฯ) → window.ethereum → WalletConnect (ต้องตั้ง VITE_WC_PROJECT_ID)
import { BrowserProvider, Contract } from 'ethers';

const ABI = [
  'function mintCard(bytes32 digest) returns (uint256)',
  'function cardOf(bytes32) view returns (uint8)',
  'function cardMinted(bytes32) view returns (bool)',
  'function totalSupply() view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
];
let session = null;   // { raw, signer, address }

function discover(ms = 800) {
  return new Promise(resolve => {
    const found = [];
    const h = e => found.push(e.detail);
    window.addEventListener('eip6963:announceProvider', h);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    setTimeout(() => { window.removeEventListener('eip6963:announceProvider', h); resolve(found); }, ms);
  });
}

async function pickProvider() {
  const list = await discover();
  const kub = list.find(d => d.info?.rdns === 'com.kubwallet');
  if (kub) return kub.provider;
  if (list.length) return list[0].provider;
  if (window.ethereum) return window.ethereum;
  const pid = import.meta.env.VITE_WC_PROJECT_ID;
  if (!pid) throw new Error('ไม่พบกระเป๋าในเบราว์เซอร์ — เปิดเกมในแอป KUB Wallet หรือใช้เบราว์เซอร์ที่ติดตั้งกระเป๋า');
  const { EthereumProvider } = await import('@walletconnect/ethereum-provider');
  const wc = await EthereumProvider.init({
    projectId: pid, chains: [96], showQrModal: true, customStoragePrefix: 'bossmind-wc',
    rpcMap: { 96: 'https://rpc.bitkubchain.io' },
    metadata: { name: 'Boss Mind', description: 'Boss Mind on KUB Chain', url: location.origin, icons: [location.origin + '/favicon.ico'] },
  });
  if (!wc.session) await wc.connect();
  return wc;
}

async function ensureChain(raw, net) {
  const hex = '0x' + net.chainId.toString(16);
  const cur = await raw.request({ method: 'eth_chainId' });
  if (parseInt(cur, 16) === net.chainId) return;
  try { await raw.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] }); }
  catch (e) {
    if (e?.code !== 4902) throw e;
    await raw.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hex, chainName: net.chainName,
      nativeCurrency: { name: 'KUB', symbol: net.chainId === 96 ? 'KUB' : 'tKUB', decimals: 18 }, rpcUrls: [net.rpc], blockExplorerUrls: [net.explorer] }] });
  }
}

export const wallet = {
  get address() { return session?.address || null; },
  /** net = { chainId, chainName, rpc, explorer } จาก /api/config */
  async connect(net) {
    if (session) return session.address;
    const raw = await pickProvider();
    const [address] = await raw.request({ method: 'eth_requestAccounts' });
    await ensureChain(raw, net);
    const signer = await new BrowserProvider(raw).getSigner();
    session = { raw, signer, address };
    raw.on?.('accountsChanged', () => { session = null; });
    raw.on?.('chainChanged', () => { session = null; });
    return address;
  },
  /** มินต์การ์ดของแมตช์ที่ชนะ (ผู้เล่นจ่าย gas เอง, legacy tx) */
  async mintCard(contractAddr, digest, net) {
    if (!session) await this.connect(net);
    const c = new Contract(contractAddr, ABI, session.signer);
    const gasPrice = BigInt(await session.raw.request({ method: 'eth_gasPrice' }));
    const tx = await c.mintCard(digest, { type: 0, gasPrice });
    const rc = await tx.wait();
    let tokenId = null;
    for (const l of rc.logs) { try { const p = c.interface.parseLog(l); if (p?.name === 'Transfer') tokenId = p.args.tokenId.toString(); } catch { /* log อื่น */ } }
    return { txHash: tx.hash, tokenId, url: `${net.explorer}/tx/${tx.hash}` };
  },
};
export const walletError = e => e?.code === 4001 || e?.code === 'ACTION_REJECTED' ? 'คุณกดยกเลิกในกระเป๋า' : String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 120);
