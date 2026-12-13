# Architecture

This document describes how the prototype is built: the components, what lives on-chain and off-chain, how a record moves through the system, and where the trust boundaries are. The rules themselves are in [SPEC.md](../SPEC.md) §5; the decisions behind them are in [docs/adr](adr/).

## 1. Overview

Organisations (manufacturers, garages, inspection centres, insurers, national registers) report events about a vehicle. Each report is a **record** on the `VehicleHistory` contract, signed by the organisation that reported it. Records are never edited or deleted; a mistake is fixed by a **correction** that references the original. A **flag** marks a suspicious record. The contract raises one itself when mileage falls (rule M2); the off-chain **checker** raises the others (rules C1–C4). A **review desk** resolves flags with a reason. The details of each record (work items, inspection results, documents) stay in an off-chain, content-addressed **store**. The chain holds only their hashes, so anyone holding a copy can check it.

The same features are built a second time as a **baseline**: one Fastify service with a SQLite database. The comparison runner measures both (see [docs/comparison.md](comparison.md)).

## 2. Components

```mermaid
flowchart LR
  subgraph Users
    Org["Organisation staff<br/>(garage, insurer, register, ...)"]
    Reviewer["Review desk"]
    Admin["Consortium admin"]
    Buyer["Buyer or owner"]
  end

  subgraph Web["web (Next.js)"]
    Pages["Pages<br/>/vehicle, /submit, /review,<br/>/verify, /admin, /login"]
    Routes["API routes<br/>/api/records, /api/flags/resolve,<br/>/api/admin, /api/verify, /api/store,<br/>/api/login, /api/logout"]
  end

  subgraph Shared["packages/shared"]
    Reader["ledgerReader"]
    Writer["ledgerWriter"]
    Rules["checkerRules<br/>(C1-C4, pure)"]
    Ids["vehicleId, hashing,<br/>details schemas"]
    StoreLib["store"]
  end

  Checker["services/checker<br/>(polling loop)"]
  Chain[("Local chain: Anvil node,<br/>or four Besu validators<br/>VehicleHistory contract")]
  Store[("data/store<br/>content-addressed files")]
  Baseline["services/baseline<br/>(Fastify + SQLite)"]
  DB[("data/baseline.sqlite")]

  Org --> Pages
  Reviewer --> Pages
  Admin --> Pages
  Buyer --> Pages
  Pages --> Reader
  Routes --> Writer
  Routes --> Ids
  Routes --> StoreLib
  Reader --> Chain
  Writer --> Chain
  StoreLib --> Store
  Checker --> Reader
  Checker --> Rules
  Checker --> StoreLib
  Checker -- raiseFlag --> Chain
  Baseline --> Rules
  Baseline --> StoreLib
  Baseline --> DB
```

| Component      | Path                                                      | Responsibility                                                                                                                                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract       | `contracts/src/VehicleHistory.sol`, `IVehicleHistory.sol` | Registry of organisations and roles, record storage, corrections, odometer replacements, the on-chain decrease flag (M2), flags and resolutions, pause. Not upgradeable, holds no funds (ADR-0002).                                                                                                                                                |
| Shared library | `packages/shared`                                         | Vehicle ID (HMAC-SHA256 of the VIN), canonical JSON hashing (RFC 8785), zod schemas for record details, contract mirrors (enums, roles), the ledger reader and writer, the content store, reading derivation and the checker rules as pure functions. Used by every other TypeScript component, so all of them encode and check data the same way. |
| Checker        | `services/checker`                                        | Reads new `RecordSubmitted` events, evaluates the vehicle's history as it stood when each record arrived, stores evidence in the store and raises flags with its own registered account. It only flags; people decide.                                                                                                                             |
| Web app        | `web`                                                     | Vehicle history timeline, submission portal, review queue, document verification, admin page and demo login. Pages read the chain on the server; forms post to API routes that sign transactions (local mode only, see §6).                                                                                                                        |
| Store          | `data/store` via `packages/shared/src/store.ts`           | Files named by their keccak256 hash: canonical details JSON, documents (PDF, PNG, JPEG, text), flag evidence and reviewer notes. 10 MB limit per object.                                                                                                                                                                                           |
| Scripts        | `scripts`                                                 | Deploy, seed, generated test fleet, scenario runner, tamper demo, comparison runner.                                                                                                                                                                                                                                                               |
| Baseline       | `services/baseline`                                       | The same entities and rules on one server with SQLite and per-organisation API keys; runs the shared checker rules inside each write.                                                                                                                                                                                                              |

## 3. On-chain and off-chain data

| Data                                                                      | Where                | Why                                                                                                                          |
| ------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Vehicle ID                                                                | On-chain (`bytes32`) | Keyed hash of the VIN. Only holders of `CONSORTIUM_ID_KEY` can compute it, so the chain does not reveal VINs (SPEC.md §4.1). |
| Record core: type, submitter, event time, mileage, epoch, correction link | On-chain             | Needed by the rules and for attribution.                                                                                     |
| Record details (work items, results, damage areas, transfer kind)         | Store; hash on-chain | Too large, and may change format; the hash proves the copy has not been altered.                                             |
| Supporting documents (invoices, workshop reports)                         | Store; hash on-chain | Same. `/verify` hashes an uploaded copy and compares it with the record.                                                     |
| Flag evidence (compared readings, thresholds)                             | Store; hash on-chain | Lets a reviewer see exactly why the checker raised the flag.                                                                 |
| Reviewer notes (why a flag was resolved as it was)                        | Store; hash on-chain | Free text; the hash proves the note shown is the one the reviewer signed for.                                                |
| Organisation registry (name, role, country)                               | On-chain             | Readers see who reported each record.                                                                                        |
| Personal data (owners, drivers)                                           | Nowhere              | Out of scope by design; free-text fields warn against it.                                                                    |

All mileage is in kilometres (`uint32`). Event time is supplied by the submitter; the contract also stores `submittedAt` (block time).

## 4. Submitting a record

```mermaid
sequenceDiagram
  autonumber
  actor Staff as Garage staff
  participant Web as Web app (/submit)
  participant Route as /api/records
  participant Store as Store
  participant Contract as VehicleHistory
  participant Checker as Checker
  Staff->>Web: Fill in the form (VIN, mileage, work items, optional document)
  Web->>Route: POST form
  Route->>Route: Check origin and that the login is a submitting organisation (ADR-0009)
  Route->>Route: Parse form with zod, check upload type and size
  Route->>Route: vehicleId = HMAC(CONSORTIUM_ID_KEY, VIN)
  Route->>Store: putJson(details), putBytes(document)
  Store-->>Route: detailsHash, documentHash
  Route->>Contract: submitRecord(...) signed with the garage's key
  Contract->>Contract: Access check (AC1, AC2), validation (V1-V4)
  Contract->>Contract: Mileage rules (M2, M3): store, and flag a decrease
  Contract-->>Route: RecordSubmitted (and FlagRaised if mileage fell)
  Route-->>Web: Redirect with result message
  loop every 2 seconds
    Checker->>Contract: Read new RecordSubmitted events
    Checker->>Contract: Read vehicle history up to that record
    Checker->>Checker: proposeFlags(history, config): rules C1-C4
    Checker->>Store: putJson(evidence)
    Checker->>Contract: raiseFlag(recordId, reason, evidenceHash)
  end
```

Rejections (missing role, deactivated organisation, invalid input, pause) revert with a custom error; the web app turns the error name into a plain message. Mileage problems never reject a record: the contract stores it and flags it ("accept and flag", rule M1).

## 5. Reviewing a flag

```mermaid
sequenceDiagram
  autonumber
  actor Desk as Review desk
  participant Web as Web app (/review)
  participant Store as Store
  participant Route as /api/flags/resolve
  participant Contract as VehicleHistory
  Web->>Web: Check the login is the review desk (ADR-0009)
  Web->>Contract: Read open flags and the affected histories
  Web->>Store: Read checker evidence by hash
  Web-->>Desk: Flag with the compared readings and the evidence
  Desk->>Route: POST resolution (ConfirmedFraud, OdometerReplaced, DataEntryError, UnitError or Dismissed) and a note
  Route->>Store: putJson(note)
  Route->>Contract: resolveFlag(flagId, resolution, noteHash) signed with the reviewer's key
  Contract-->>Route: FlagResolved
  Route-->>Web: Redirect with the resolved flag's ID
  Web->>Store: Read the note by hash
  Web-->>Desk: The flag, who resolved it, the note and a link to the vehicle by ID
```

A resolved flag stays attached to its record with the resolution, the reviewer and the time (rule F1). The vehicle page shows open and resolved flags, names the organisation and account that resolved each one, opens the reviewer's note in a pop-up, and marks a decrease that crosses a border with a badge.

## 6. Signing, keys and secrets

**Local signing (prototype only).** In local mode (`NETWORK_MODE=local` on a local chain: 31337 for Anvil, 1337 for the local Besu network) the API routes sign transactions with the logged-in account's Anvil dev key. The keys are derived from Anvil's public default mnemonic (`packages/shared/src/devAccounts.ts`); `config/orgs.dev.json` holds only account indices, names and roles. Users log in at `/login` as the admin or a demo organisation with one shared demo password; a signed, `HttpOnly` session cookie names the account, and each route checks it before signing ([ADR-0009](adr/0009-demo-login.md)). `/review` is only for the review desk and `/admin` only for the admin. Login exists only in this mode. Links from flags open the vehicle page by vehicle ID, because the server never stores a VIN to link with. **In a real deployment each organisation signs with its own wallet or HSM, and the web app never holds anyone's key.** On any other network the signing routes refuse to run and login is not offered.

| Secret                            | Where it is read                                                                              | Rule                                                                                                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONSORTIUM_ID_KEY`               | Server-only modules (web `lib/serverConfig.ts` with `import "server-only"`, scripts, checker) | Never in `NEXT_PUBLIC_*`, logs, errors or git. `.env.example` holds a placeholder; CI generates a throwaway key per run.                                                                    |
| Dev keys                          | Derived at run time, local mode only                                                          | Never stored.                                                                                                                                                                               |
| `DEMO_PASSWORD`, `SESSION_SECRET` | Web `lib/serverConfig.ts` (server-only)                                                       | Never in `NEXT_PUBLIC_*`, logs, errors or git. `.env.example` holds placeholders. Passwords are compared through SHA-256 digests with `crypto.timingSafeEqual`; cookie signatures likewise. |
| Baseline API keys                 | Issued at bootstrap; `data/baseline-keys.json` (mode 0600, git-ignored)                       | The database stores only SHA-256 hashes, compared with `crypto.timingSafeEqual`.                                                                                                            |

Other boundaries:

- Every input is validated with zod: forms, API bodies, chain data, config files, store contents.
- The store turns a hash into a path only after checking it against `^0x[0-9a-f]{64}$`.
- SQL uses prepared statements only.
- Logs contain record and flag IDs, never VINs, keys or document contents.

## 7. Trust boundaries

| Party                   | Trusted for                                         | Not trusted for                                                                                                                                                                                                                                                                     |
| ----------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submitting organisation | What its records say (records are _reported by_ it) | Anything about other organisations' records                                                                                                                                                                                                                                         |
| Checker                 | Pointing out inconsistencies                        | Deciding anything; it only flags                                                                                                                                                                                                                                                    |
| Review desk             | Resolving flags with a reason                       | Changing or hiding records                                                                                                                                                                                                                                                          |
| Admin                   | Registering, deactivating, pausing                  | Editing records: there is no such function (rule G3). If it grants itself a role, its records carry its own address (S8).                                                                                                                                                           |
| Node operators          | Running the network                                 | Rewriting history. With several independent nodes, one node's changed state disagrees with the others. On Anvil a single node runs everything (see the tamper test in [comparison.md](comparison.md)); the local Besu network has four validators, but one person runs all of them. |

## 8. The baseline

`services/baseline` has the same entities (organisations, records, flags, vehicle state) and rules as the contract:

- Each organisation authenticates with its API key (`Authorization: Bearer <account>.<secret>`).
- Errors carry the contract's error names, so the same scenarios run against both systems through one `ScenarioBackend` interface (`scripts/scenarios/backend.ts`).
- The shared checker rules run inside each write.
- An `audit_log` table records every change.

The API is append-only, but whoever operates the server can run any SQL, the audit log included: `pnpm tamper` shows this.

| Method and path                                                                                                      | Purpose                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `POST /records`, `POST /odometer-replacements`                                                                       | Submit (API key of an organisation with the required role) |
| `POST /flags/:flagId/resolution`                                                                                     | Resolve a flag (review desk)                               |
| `POST /organisations`, `POST /organisations/:account/deactivation`, `POST /pause`, `POST /unpause`                   | Admin                                                      |
| `GET /vehicles/:vehicleId/history`, `GET /vehicles/:vehicleId/state`, `GET /records/:recordId`, `GET /organisations` | Reads, open to anyone                                      |

## 9. Deployment

Everything runs locally:

- a chain in Docker: Anvil (`docker compose up -d anvil`), or four Besu validators (`docker compose --profile besu up -d`, see below)
- the contract deployed by `pnpm contracts:deploy:local`
- the checker and the web app as Node processes
- the baseline on 127.0.0.1:4000.

**The local Besu network (proposal, [ADR-0008](adr/0008-local-besu-network.md)).**

- **Validators.** Four Hyperledger Besu validators agree on each block with QBFT: one block per second, zero base fee, chain ID 1337. A block needs three of the four, so the network keeps running with one validator down.
- **Network.** The validators find each other only through a static peer list on a private Docker network. Each publishes its RPC endpoint on 127.0.0.1, ports 8546 to 8549.
- **Keys.** A one-off container generates the genesis file and the validator keys at first start, so no node key is in git. Anvil's 20 dev accounts are funded in the genesis file, so the same demo organisations sign on both chains.
- **Status.** `pnpm besu:status` compares the nodes' block hashes and state roots.

```mermaid
flowchart LR
  Scripts["Scripts, checker, web app"] -- "RPC :8546" --> B1
  subgraph Besu["Docker network 172.29.0.0/24"]
    B1["besu-1"] <--> B2["besu-2"]
    B1 <--> B3["besu-3"]
    B1 <--> B4["besu-4"]
    B2 <--> B3
    B2 <--> B4
    B3 <--> B4
  end
  Status["pnpm besu:status"] -. "RPC :8546-8549" .-> Besu
```

Whether to deploy beyond this computer is still open (ADR-0001, SPEC.md §13): a Besu network with one validator per member organisation, or Arbitrum Sepolia. Every component takes the RPC URL and chain ID from the environment; a real deployment would also need real key management instead of dev keys.
