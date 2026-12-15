// คอมไพล์สัญญา: node scripts/compile.js → server/BossMindChain.json (abi + bytecode)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const solc = require('solc');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['BossMindChain', 'BountyPool']) {
  const src = fs.readFileSync(path.join(ROOT, 'contracts', name + '.sol'), 'utf8');
  const out = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity', sources: { [name + '.sol']: { content: src } },
    settings: { evmVersion: 'istanbul', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } },
  })));
  const errs = (out.errors || []).filter(e => e.severity === 'error');
  (out.errors || []).forEach(e => console.log(e.formattedMessage));
  if (errs.length) process.exit(1);
  const c = out.contracts[name + '.sol'][name];
  fs.writeFileSync(path.join(ROOT, 'server', name + '.json'), JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }));
  console.log(name, 'compiled ok, bytecode bytes:', c.evm.bytecode.object.length / 2);
}
