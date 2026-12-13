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

For more test data, `pnpm seed:fleet` then loads 30 generated vehicles (F01 to F30): clean histories, rollbacks at home and on import, honest and suspicious odometer replacements, typing and unit errors, late records and implausible jumps, some flags resolved and some open. It runs its own checker, so run it before starting `pnpm checker`. The home page lists them under "Generated test vehicles".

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

## Run on four Besu validators (proposal, ADR-0008)

Anvil is one node that whoever runs it can rewrite. The same demo also runs on a local network of four [Hyperledger Besu](https://besu.hyperledger.org) validators that must agree on every block (QBFT consensus, one block per second, no gas fees). This is a proposal for the team; see [ADR-0008](docs/adr/0008-local-besu-network.md).

Start the four validators. The first start generates the genesis file and the validator keys inside Docker:

```bash
docker compose --profile besu up -d
```

Point the commands at node 1 by changing two lines in `.env`:

```bash
RPC_URL=http://127.0.0.1:8546
CHAIN_ID=1337
```

Then deploy, seed and start the checker and web app as above. Each transaction now waits for a block, so the seed takes about a minute.

To show that the nodes agree, and that the network survives one stopped validator:

```bash
pnpm besu:status
docker compose stop besu-3
pnpm besu:status
docker compose start besu-3
pnpm besu:status
```

With besu-3 stopped, the other three keep producing blocks. After the restart, besu-3 catches up, and all four report the same block hash and state root again.

All four validators run on one computer, so this shows the mechanism, not independence between real organisations. To start the Besu network over, run `docker compose --profile besu down -v` and start it again. This removes the Besu volume, and also stops Anvil, whose chain then starts empty.

## Other commands

| Command                                            | What it does                                                                                                                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm scenarios`                                   | Runs every scenario from SPEC.md §9 on fresh deployments and writes `docs/scenarios.md`                                                                                                                                                       |
| `pnpm baseline`                                    | Starts the shared-database service on http://127.0.0.1:4000; the first start writes demo API keys to `data/baseline-keys.json`                                                                                                                |
| `pnpm seed:baseline`                               | With the baseline running, loads the demo vehicles into it (all but S8, which tests contract mechanics) and checks their flags. Read one with `curl http://127.0.0.1:4000/vehicles/<vehicle ID>/history`, the ID from `pnpm vehicle-id <VIN>` |
| `pnpm seed:fleet`                                  | Loads the 30 generated test vehicles (`scripts/fleet`) on the deployment, skipping any already loaded, and checks their flags; `--baseline` loads them into the running baseline instead                                                      |
| `pnpm tamper`                                      | Shows what an operator can change in each system, and what traces remain                                                                                                                                                                      |
| `pnpm compare`                                     | Runs the comparison (scenarios on both systems, latency, gas, storage, code size, tamper test) and writes `docs/comparison.md` (Anvil) or `docs/comparison-besu.md` (Besu)                                                                    |
| `pnpm besu:status`                                 | Shows whether the running Besu validators agree on the latest blocks                                                                                                                                                                          |
| `pnpm vehicle-id <VIN>`                            | Prints the keyed vehicle ID for a VIN                                                                                                                                                                                                         |
| `pnpm contracts:test`                              | Contract tests, including fuzz tests                                                                                                                                                                                                          |
| `pnpm test`                                        | Unit tests (run `pnpm contracts:build` first)                                                                                                                                                                                                 |
| `pnpm test:integration`                            | Integration tests against Anvil                                                                                                                                                                                                               |
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Code checks; CI runs these on every pull request                                                                                                                                                                                              |

## Security notes

- The web app signs transactions with Anvil's public dev keys, and only when `NETWORK_MODE=local` and the chain is a local one (31337 for Anvil, 1337 for the local Besu network). In a real deployment each organisation signs with its own wallet or HSM.
- To submit records, resolve flags or use the admin page, log in (top right) as an organisation, the Review Desk or the admin with `DEMO_PASSWORD` from `.env`; the review page is only for the Review Desk and the admin page only for the admin ([ADR-0009](docs/adr/0009-demo-login.md)). Every account shares that one password: it is a gate for the demo, not real authentication.
- `CONSORTIUM_ID_KEY`, `DEMO_PASSWORD` and `SESSION_SECRET` in `.env.example` are placeholders; change them in your `.env`. Real deployments use a secret held by the consortium's servers. Never commit `.env`.
- No personal data is stored anywhere. Vehicles appear on-chain only as keyed hashes of their VINs.

## Status

- Working prototype on a local Anvil chain, and on a local four-validator Besu network (proposal, ADR-0008).
- Whether to deploy beyond this computer (a Besu network run by several members, or Arbitrum Sepolia) is still open; see [PROGRESS.md](PROGRESS.md) for the open questions.
