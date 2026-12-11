# ADR-0008: Run the prototype on a local four-validator Besu network

Status: proposed (11 December 2026), for the team to accept or reject

## Context

Until now the prototype ran only on Anvil, a single development node. Whoever runs that node can rewrite its state (`pnpm tamper` shows it), so the prototype showed provenance but not the property the paper rests on: no single member can change the history. Feedback said the blockchain was "still local". ADR-0001 left the network open between a private Besu network and Arbitrum Sepolia, and SPEC.md §2 lists a four-validator Besu network as a stretch goal.

## Decision

Add a local Hyperledger Besu network next to Anvil, not instead of it:

- Four Besu 26.11.3 validators in Docker Compose (profile `besu`), agreeing on blocks with QBFT, one block per second, zero base fee, chain ID 1337. Peers come only from a static list; there is no public discovery.
- Genesis file and validator keys are generated on first start, inside Docker, so no node key is in git.
- Anvil's 20 dev accounts are funded in genesis, and the dev keys may sign on chain 1337 as well as 31337. This changes the CLAUDE.md rule on dev keys (see Consequences).
- `pnpm besu:status` shows each node's height and peers, and whether all running nodes have the same block hash and state root.
- Anvil stays the default for tests, CI and the tamper demo, because it starts in a second and lets the tamper demo rewrite storage.

## Alternatives

- **Arbitrum Sepolia.** Public and verifiable on a block explorer. Needs testnet ETH from faucets for up to 12 accounts, private keys in `.env`, and hundreds of public transactions for the scenarios; it also fits a permissioned consortium less well. Too risky before the deadline; possible later for a single public deployment.
- **Keep Anvil only and explain the limitation.** Cheapest, but leaves the central claim undemonstrated.
- **Commit pre-generated node keys.** Simpler Compose file, but puts private keys in git, which CLAUDE.md forbids.

## Consequences

- The demo can show what Anvil cannot: four copies of the same state, a network that keeps producing blocks with one validator stopped (QBFT tolerates one fault out of four), and a stopped node catching up when restarted.
- All twelve scenarios and the seed data run unchanged on Besu. `pnpm compare` writes `docs/comparison-besu.md`, with write latency that includes a consensus round.
- All four validators still run on one computer, operated by one person. The network shows the mechanism, not real independence between organisations; the paper must say so.
- CLAUDE.md now allows dev keys on chain 1337. The guard still refuses every other chain and any NETWORK_MODE other than `local`.
- The tamper demo's ledger half stays Anvil-only: Besu has no storage-rewrite call.
- CI still runs on Anvil only. Adding the Besu network would add about four minutes per run.
