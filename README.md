# Verifiable vehicle lifecycle history

A permissioned-blockchain prototype for the course DatZM029 "Blockchain for Business" (University of Latvia, Group 1).

Manufacturers, garages, inspection centres, insurers and national registers report events about a car to one shared ledger. Each record is signed by the organisation that reported it and can never be edited or deleted. Rolled-back or conflicting mileage is flagged, also across borders. A person resolves each flag; a replaced odometer or a typo can be recorded and explained. The same features are also built on a plain shared database, and the two are compared.

All data is synthetic. The ledger records who reported what; it cannot show that a report is true.

## What is in the repository

| Path                   | What it is                                                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts/`           | The `VehicleHistory` Solidity contract and its Foundry tests                                                                                                                                                      |
| `packages/shared/`     | Shared TypeScript: vehicle ID, hashing, schemas, ledger reader and writer, content store, checker rules                                                                                                           |
| `services/checker/`    | The consistency checker that raises flags                                                                                                                                                                         |
| `services/baseline/`   | The same features on Fastify and SQLite, for the comparison                                                                                                                                                       |
| `web/`                 | The Next.js web app: vehicle history, submission, review, document check, admin                                                                                                                                   |
| `scripts/`             | Deploy, seed, scenarios, tamper demo and comparison                                                                                                                                                               |
| `docs/`                | [Architecture](docs/architecture.md), [stack](docs/stack.md), [demo script](docs/demo.md), [scenario results](docs/scenarios.md), [comparison](docs/comparison.md), [ADRs](docs/adr/), [diagrams](docs/diagrams/) |
| `SPEC.md`, `CLAUDE.md` | The build specification and the standing rules                                                                                                                                                                    |
| `PROGRESS.md`          | What is done, what is next, open questions and deviations                                                                                                                                                         |

## Prerequisites

- **Git**
- **Node.js 26.14.0.** For example with [fnm](https://github.com/Schniz/fnm): `fnm install 26.14.0 && fnm use 26.14.0`.
- **pnpm 12.26.0:** `npm install -g pnpm@12.26.0`
- **Docker**, for the local Anvil chain.
- **Foundry 1.10.1** (forge, anvil, cast): `curl -L https://foundry.paradigm.xyz | bash`, then `foundryup --install v1.10.1`.

Developed on macOS; the CI workflow runs on Ubuntu. On Windows, use WSL.

## Run the demo

From a fresh clone, in the repository root:

```bash
git submodule update --init
```

```bash
pnpm install
```

```bash
cp .env.example .env
```

```bash
docker compose up -d anvil
```

```bash
pnpm contracts:build
```

```bash
pnpm contracts:deploy:local
```

```bash
pnpm seed
```

The seed registers ten demo organisations and loads ten demo vehicles. It ends with "All demo vehicles loaded with their expected flags."

Then start the checker and the web app, each in its own terminal:

```bash
pnpm checker
```

```bash
pnpm web
```

Open http://localhost:3000 and pick a demo vehicle. [docs/demo.md](docs/demo.md) is a 10-minute walk-through.

To start over with a clean chain:

```bash
docker compose restart anvil
```

Then run `pnpm contracts:deploy:local` and `pnpm seed` again.

## Other commands

| Command                                            | What it does                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm scenarios`                                   | Runs every scenario from SPEC.md §9 on fresh deployments and writes `docs/scenarios.md`                                        |
| `pnpm baseline`                                    | Starts the shared-database service on http://127.0.0.1:4000; the first start writes demo API keys to `data/baseline-keys.json` |
| `pnpm tamper`                                      | Shows what an operator can change in each system, and what traces remain                                                       |
| `pnpm compare`                                     | Runs the comparison (scenarios on both systems, latency, gas, storage, code size, tamper test) and writes `docs/comparison.md` |
| `pnpm vehicle-id <VIN>`                            | Prints the keyed vehicle ID for a VIN                                                                                          |
| `pnpm contracts:test`                              | Contract tests, including fuzz tests                                                                                           |
| `pnpm test`                                        | Unit tests (run `pnpm contracts:build` first)                                                                                  |
| `pnpm test:integration`                            | Integration tests against Anvil                                                                                                |
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Code checks; CI runs these on every pull request                                                                               |

## Security notes

- The web app signs transactions with Anvil's public dev keys, and only when `NETWORK_MODE=local` and the chain ID is 31337. In a real deployment each organisation signs with its own wallet or HSM.
- `CONSORTIUM_ID_KEY` in `.env.example` is a placeholder. Real deployments use a secret held by the consortium's servers. Never commit `.env`.
- No personal data is stored anywhere. Vehicles appear on-chain only as keyed hashes of their VINs.

## Status

- Working prototype on a local chain.
- The deployment network (private Hyperledger Besu or Arbitrum Sepolia) is still open; see [PROGRESS.md](PROGRESS.md) for the open questions.
