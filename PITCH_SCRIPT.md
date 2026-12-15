# Boss Mind — Pitch script (English, ~3 min, 12 slides) + Q&A

Before stage: open the game (wake Render) and KubScan, wallet has KUB, backup video ready. If the demo is slow: "Waiting for real blocks on KUB Mainnet."

| # | Slide | Say |
|---|---|---|
| 1 | Cover | "Hi, we're Boss Mind — a fighting game where the boss reads your mind." |
| 2 | Hook | "It predicts your next move and learns from every player. Beat it, win a move card, keep it on KUB Chain. Ten models, eight cards, zero wallets to start." |
| 3 | The idea | "Most Web3 games ask for a wallet and a fee first. We flip it: play first, own what you win. We use the chain only where it adds trust — fairness, ownership, rewards." |
| 4 | Boss brain | "Ten experts: your favourite move, sequences, repeated patterns, habits after a win or loss, every player's stats, your own history. Every 60 moves learned, it levels up." |
| 5 | How it thinks | "Every turn: predict, weigh the experts that were right this match, choose the best expected payoff, adapt — spam a move and it blocks it. No LLM at runtime." |
| 6 | Live demo | [Play 2–3 rounds, win] "The result is on KUB Mainnet; the card is drawn from a block hash — about 20 seconds of real blocks." [Card, Connect wallet, confirm] "One tap, it's my NFT." |
| 7 | Where we use KUB | "Result saved, card drawn from the next block hash, card minted as NFT, 0.01 USDT paid to the owner. Guests pay nothing; you pay gas only to keep your card." |
| 8 | Contract 1 | "BossMindChain: recordMatch saves results; revealCard draws from a block that didn't exist when the match was saved, so nobody can pick the card; mintCard creates the ERC-721." |
| 9 | Contract 2 | "BountyPool holds USDT, pays once per match with a cap, only after the chain shows you own that NFT. Both verified on KubScan." [Show KubScan] |
| 10 | Rewards | "You win three things: a card that changes your next fight, an NFT you own, and USDT." |
| 11 | Built with AI | "Built with Claude Code: game, boss brain, both contracts, server, deployment. USDT bonus is live; Solana we didn't build." |
| 12 | Thank you | "Scan the QR to play right now. Thank you!" |

## Q&A (1–2 sentences each)

- **Why on-chain, not a database?** The card draw must be fair, the boss record tamper-proof, and the reward must reach the real owner. We could edit a database; we can't edit the chain.
- **Is block-hash randomness fair?** The block didn't exist when the match was saved, so neither we nor the player can choose the card; a block producer could bias one block in theory, which is acceptable for items without big money value. For high-value prizes we'd move to Durian Entropy or a VRF.
- **How limited is the USDT pool?** Each payout is 0.01 USDT with a hard cap of 0.02 per payout in the contract, once per match; the demo pool holds only a few cents, so it runs out after a few wins and the owner tops it up.
- **Can players cheat?** Results need 3+ moves and the server rate-limits chain writes; each match mints once and pays once, and USDT goes only to the on-chain NFT owner. Win results are reported by our server, so a determined cheater could fake a win, but the prize is a low-value card and a capped reward.
- **Security / audits?** Both contracts are source-verified on KubScan and tested on a local EVM and on the real chain; they are not audited yet, and we'd audit before handling real money.
- **Who pays gas?** Our relayer pays for recording and drawing; the player pays only to mint, about one cent.
- **Does it scale?** Chain writes are one small tx per match from a single relayer, queued in order; for more players we'd batch results, add more relayers, and keep stats in a database (Supabase today).
- **Where is the AI?** The boss uses ten lightweight predictors weighted by accuracy — no LLM at runtime, so it's fast and explainable. Claude Code wrote almost all the code: game, boss AI, contracts, server, deployment.
- **Why no Solana?** We chose to make one chain complete and verifiable first.
- **What's next?** More cards and seasons, boss tournaments with on-chain rankings, an audited contract, and a prize pool funded by players and sponsors.
