# Stack document

The tools used per layer, as the course asks (SPEC.md §1.3 and §8), with the reason each was chosen. Versions are the ones pinned in the repository (`package.json` files, `pnpm-lock.yaml`, `docker-compose.yml`, `contracts/foundry.toml`).

## Layer 1: ledger

| Tool                                  | Version    | Role                                                                                        | Why                                                                                                                                                                                                     |
| ------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anvil (Foundry)                       | 1.10.1     | Local EVM node for development, tests, the demo and the comparison                          | Starts in a second, mines instantly, has deterministic dev accounts, and costs nothing. Runs in Docker so everyone gets the same node.                                                                  |
| Hyperledger Besu                      | 26.11.3    | Local four-validator network (QBFT, one-second blocks, zero base fee), proposed in ADR-0008 | Fits a consortium: members run the validators, no fees, no public exposure. Shows what one Anvil node cannot: four copies that must agree. Whether to run it beyond one computer is open (SPEC.md §13). |
| Ethereum (candidate, through layer 2) | not chosen | Public settlement layer                                                                     | Strongest tamper resistance, but fees and public visibility; only reached through Arbitrum if chosen.                                                                                                   |

The contract is plain EVM bytecode with no network-specific features, so it runs unchanged on any of these (ADR-0001).

## Layer 2: scaling (only if chosen)

| Tool                         | Version    | Role                | Why                                                                                                                                                          |
| ---------------------------- | ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Arbitrum Sepolia (candidate) | not chosen | Public test layer 2 | Low fees and Ethereum security if the consortium wants public verifiability. Not used this week; gasless transactions would matter only here (SPEC.md §1.4). |

## Layer 3: application

| Area               | Tool                                                     | Version         | Why                                                                                                                           |
| ------------------ | -------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Contract language  | Solidity                                                 | 0.8.39          | The EVM standard; checked arithmetic, custom errors.                                                                          |
| Contract framework | Foundry (forge, cast)                                    | 1.10.1          | Tests in Solidity with fuzzing, gas reports, coverage, fast builds.                                                           |
| Contract libraries | OpenZeppelin Contracts                                   | 5.6.1           | Audited `AccessControl` (roles) and `Pausable`; no need to write our own.                                                     |
| Contract analysis  | Slither                                                  | 0.11.6          | Static analysis; findings explained in ADR-0007.                                                                              |
| Runtime            | Node.js                                                  | 26.14.0         | Runs TypeScript directly with type stripping, so no build step for scripts and services.                                      |
| Language           | TypeScript (strict)                                      | 6.0.3           | Types shared by the web app, checker, scripts and baseline.                                                                   |
| Package manager    | pnpm workspaces                                          | 12.26.0         | One lockfile for all packages; fast installs.                                                                                 |
| Chain client       | viem                                                     | 2.58.10         | Typed contract calls generated from the ABI; small and modern.                                                                |
| Validation         | zod                                                      | 4.6.7           | One schema language for every boundary: forms, API bodies, chain data, config, store contents.                                |
| Canonical JSON     | canonicalize (RFC 8785)                                  | 5.1.0           | The same details always produce the same hash, whoever serialises them.                                                       |
| Web                | Next.js (App Router), React                              | 16.5.0, 19.3.1  | Server-rendered pages read the chain on the server; API routes keep secrets and dev keys off the client.                      |
| Styling            | Tailwind CSS                                             | 4.3.5           | Plain, consistent styling without a design system.                                                                            |
| Country flags      | flag-icons                                               | 7.6.0           | SVG flags next to each organisation's country code; the code stays as text, so the flag is decoration.                        |
| Checker            | Node service (`services/checker`)                        | —               | A small polling loop over the shared rule engine.                                                                             |
| Off-chain store    | Content-addressed files (`packages/shared/src/store.ts`) | —               | Files named by their hash; anyone can check a copy against the chain. IPFS would work the same way but is not needed locally. |
| Baseline           | Fastify, SQLite (better-sqlite3)                         | 5.12.8, 13.2.0  | The simplest credible central database: one process, one file, prepared statements.                                           |
| Tests              | vitest; forge test                                       | 5.1.2; 1.10.1   | Unit and integration tests for TypeScript; unit and fuzz tests for the contract.                                              |
| Quality            | ESLint (typescript-eslint), Prettier, forge fmt          | 10.16.0, 3.10.2 | Same style everywhere; checked in CI.                                                                                         |
| Infrastructure     | Docker Compose, GitHub Actions                           | —               | One command for the local chain; CI runs every check on each pull request.                                                    |

## Not used, and why

| Tool                           | Reason                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| wagmi / browser wallets        | Out of scope this week; organisations sign server-side in local mode (see [architecture.md](architecture.md) §6). |
| Proxy or upgradeable contracts | Append-only history must not be changeable by an upgrade (ADR-0002).                                              |
| Tokens                         | Not needed: no payments, and credits in the stretch goal are counters, not tokens.                                |
| IPFS                           | A local content-addressed store gives the same guarantees for the prototype.                                      |
