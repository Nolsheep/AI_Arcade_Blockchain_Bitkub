# Boss Mind — AI Arcade submission (copy/paste)

**Game name:** Boss Mind

**One-line pitch:** A mind-reading boss that learns how every player fights — beat it to win a move card that changes your gameplay, then keep it as an NFT on KUB Chain.

**About the game / how to play:** Pick a fighter and play rock-paper-scissors-style combat (Punch / Kick / Guard / Throw, 5 s per turn). The boss (MIND) predicts your next move with 10 weighted "expert" models and learns from every player; its level goes up as it learns. Win and you receive one of 8 move cards (Iron Fist, Razor Kick, Bulwark, Grappler, Vampire, Second Wind, Mind Veil, Tie Breaker) that really change combat. Play instantly as a guest — no wallet needed. Connect KUB Wallet only when you want to keep the card: it mints as an ERC-721 NFT and pays a 0.01 USDT reward.

**Genre:** Fighting / strategy

**Links**
- Playable game: https://boss-mind.onrender.com (mirror: https://phaser-boss.vercel.app)
- Source code: https://github.com/Nolsheep/AI_Arcade_Blockchain_Bitkub

**On KUB Mainnet (chain 96)**
- Game contract (verified on KubScan): `0x4a007f11dadC8170219b6a6D99aC6b69F8d75687` — https://www.kubscan.com/address/0x4a007f11dadC8170219b6a6D99aC6b69F8d75687
- Game transaction (player mints the card): `0x7b9e79ec0d2d6f50d407e2ba333df514a315834d5cda3181874a2f7fc93ffcbf`
- Other game txs: record match `0x46e76b55eb45c24f98e08b93b9f25d028f39ea3ef132bab824b901f760509fc0`, deploy `0x1c2566d68f4b136d7635d1f674d6497bf117dc21d556a264fdd33e46c0c5d485`

**What's on-chain, and why**
- Every match result is recorded on-chain (digest + boss state: level, matches, player/boss wins, moves learned). Anyone can verify that one shared boss learned from all players and that results were not edited afterwards.
- The move card is picked by on-chain randomness: the contract uses `blockhash` of the block after the match was recorded (commit-reveal, `revealCard` callable by anyone within 256 blocks), so neither the server nor the player can choose the card.
- The player keeps the card as an ERC-721 NFT (`mintCard`), transferable, with on-chain metadata (card, boss level, score).
- Guests play with no wallet; the game server pays gas for recording; the player pays gas only when minting.

**Built with AI — tools:** Claude Code, Claude

**What AI helped build:** Game code (Phaser + Three.js), the boss AI (10-expert predictor, no LLM at runtime), the Solidity contracts (compiled for istanbul), the server/relayer, deployment, testing and debugging, and the pitch material.

**USDT bonus:** Reward pool contract `0xedCB5e7f14b3aa1D0267Faaad26BA773DC06dcE3` (verified). After a player mints their NFT card the server checks on-chain ownership and pays 0.01 USDT, once per match.
- USDT transaction on KUB: `0x30773e2a33fb2d911e7c485d2d329150d99b117d5b62f35d5ddca09876995173`

**Solana bonus:** not built.
