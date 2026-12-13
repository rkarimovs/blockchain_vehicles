# SPEC.md: Verifiable vehicle lifecycle history (prototype)

Version 1.1 · 6 December 2026 (pre-build review resolutions applied) · Group 1, DatZM029 "Blockchain for Business", University of Latvia

This is the build specification. `CLAUDE.md` holds the standing rules; this file says what to build, in what order, and how we know it works.

## 1. Context

### 1.1 The problem

A used car's history is spread across organisations that do not share it: brand dealer portals, the national register (CSDD in Latvia), independent garages, insurers and foreign registers. Mileage readings are typically copied from the dashboard, so a rolled-back odometer is recorded as if it were true.

The European Parliament (2018) cites estimates that 5–12% of used cars in domestic sales and 30–50% in cross-border sales have a tampered odometer, causing EUR 5.6–9.6 billion of damage across the EU. The same resolution asked the Commission to assess a European blockchain network for odometer readings. The EU's 2025 roadworthiness package would make garages and manufacturers record odometer readings.

National registers such as Belgium's Car-Pass work well domestically. The remaining gap is cross-border: no single operator is trusted by every country and every competing business.

### 1.2 What the prototype must demonstrate

1. **Attribution.** Every record is signed by the organisation that reported it, and nobody (not even the admin) can quietly change or delete it.
2. **Detection.** Manipulated or conflicting mileage becomes visible, including across borders, while legitimate explanations (a replaced odometer, a typo) can be recorded and resolved by a person.
3. **Honest comparison.** The same features built on a plain shared database, compared on cost, trust assumptions, tamper resistance and governance effort.

### 1.3 How the work is assessed

The course grades the GitHub history, the diagrams (use case, sequence and class diagrams are named in the course guide), a "stack document" listing the tools per layer, and an academic paper. The paper's results section is built from `docs/scenarios.md` and `docs/comparison.md`, so those outputs matter as much as the code.

### 1.4 Decisions already made (6 December 2026)

| Decision | Detail |
| --- | --- |
| Platform | EVM and Solidity. Develop on local Anvil. The deployment network (private Hyperledger Besu or Arbitrum Sepolia) is decided later by the humans. |
| Record types | All five: vehicle reading, service, inspection, accident, ownership transfer. Plus odometer replacement, so legitimate resets can be explained. |
| Baseline | A shared-database version is in scope; the comparison was promised in the project presentation. |
| Revenue-share accounting | Stretch goal only. |
| Gasless transactions, public state anchoring | Out of scope this week. Local Anvil and a private Besu network both run without fees, so gasless only matters if Arbitrum Sepolia is chosen. |
| Deadline | Working prototype by Sunday 13 December 2026 at the latest; the time after the build is for review, demo rehearsal and the paper. |

## 2. Scope

**Must have**

- `VehicleHistory` contract with role-based submission of all six record types, on-chain mileage-decrease flag, corrections, odometer replacement, flags and resolutions, organisation registry, pause.
- Shared package: vehicle ID derivation, canonical JSON hashing, zod schemas for record details, checker rule engine.
- Content-addressed off-chain store for record details, documents and flag evidence.
- Consistency checker with rules C1–C4 (§6.3).
- Web app: vehicle history, submission portal, review queue, document verification, admin page.
- Seed script with demo organisations and vehicles.
- Scenario runner covering every scenario in §9.
- Shared-database baseline with the same features, a tamper demo, and a comparison runner.
- Docs: architecture, ADRs, stack document, demo script, PlantUML diagrams.

**Stretch (only once all must-haves pass)**

- `QueryLedger` contract and settlement script for revenue-share accounting (§6.7).
- Docker Compose file for a four-validator Hyperledger Besu network (QBFT, zero gas price). Ask the humans before starting this.
- Mileage chart on the vehicle page.

**Out of scope**

- Real integrations with registers, manufacturers or garages; real data.
- Production key management, browser wallets, mobile apps.
- Mainnet or any paid network.
- Verifiable credentials for workshop certification (future work in the paper).
- AI-based anomaly detection.

## 3. Actors and roles

Roles are OpenZeppelin `AccessControl` roles. In seed data each account holds exactly one role, so the demo stays easy to follow.

| Role | Real-world actor | Can submit | Other permissions |
| --- | --- | --- | --- |
| `DEFAULT_ADMIN_ROLE` | Consortium secretariat | Nothing | Register and deactivate organisations; pause and unpause |
| `MANUFACTURER_ROLE` | Manufacturer backend (on behalf of connected cars) | Vehicle reading | |
| `GARAGE_ROLE` | Certified repair shop | Service, odometer replacement | |
| `INSPECTOR_ROLE` | Roadworthiness inspection centre | Inspection | |
| `INSURER_ROLE` | Insurance company | Accident | |
| `REGISTRY_ROLE` | National vehicle register (one per country) | Ownership transfer | |
| `CHECKER_ROLE` | Consistency checker service | Nothing | Raise flags |
| `REVIEWER_ROLE` | Consortium review desk | Nothing | Resolve flags |
| `PAYER_ROLE` (stretch) | Dealer, leasing company or insurer API client | Nothing | Log paid queries |
| Anyone | Owners, buyers | Nothing | Read everything on-chain |

The admin can grant itself a submitting role. That is acceptable: any record it then submits carries the admin's address as submitter, so it is attributable. The scenarios show this (S8).

## 4. Data model

### 4.1 Vehicle identifier

- Normalise the VIN: trim, uppercase, require 17 characters from `[A-HJ-NPR-Z0-9]`.
- `vehicleId = HMAC-SHA256(CONSORTIUM_ID_KEY, normalisedVin)` as `bytes32`.
- The key is held by the consortium's servers only (env var `CONSORTIUM_ID_KEY`; a placeholder in `.env.example`).
- Why: a plain hash of a VIN can be reversed by brute force because VINs are structured, so it would still be personal data under GDPR. A keyed hash can only be computed by key holders.
- The web app computes the ID server-side when a user types a VIN.

### 4.2 Record types

| Type | Submitted by | Mileage | Off-chain details (zod schema in `packages/shared`) |
| --- | --- | --- | --- |
| `VehicleReading` | Manufacturer | Required | `source: "connected-car"`, optional `faultCodes: string[]` (OBD codes, e.g. `P0301`) |
| `Service` | Garage | Required | `workItems: {code, description}[]` from a fixed list (oil change, brakes, timing belt, …), optional `note` (max 200 chars) |
| `Inspection` | Inspector | Required | `result: "pass" \| "fail"`, `defects: string[]` from a fixed list |
| `Accident` | Insurer | Optional | `severity: "minor" \| "major" \| "total-loss"`, `damageAreas: string[]` from a fixed list |
| `OwnershipTransfer` | Registry | Optional | `transferDate`, `countryCode` (ISO 3166-1 alpha-2), `transferKind: "domestic" \| "export" \| "import"`. Never owner identities. |
| `OdometerReplacement` | Garage | Required (new odometer's reading) | `oldOdometerReading`, `reason` from a fixed list (instrument cluster failure, accident repair, …). Supporting document hash required. |

Free-text fields are short and the UI warns "Do not enter personal data". Fixed code lists live in `packages/shared`.

All mileage is in kilometres, stored as `uint32`.

### 4.3 On-chain record

```solidity
struct Record {
    bytes32 vehicleId;
    bytes32 detailsHash;      // hash of canonical details JSON (required)
    bytes32 documentHash;     // hash of supporting document, or 0
    address submitter;
    uint64  eventTime;        // when the event happened (unix seconds), supplied by submitter
    uint64  submittedAt;      // block.timestamp
    uint64  correctsRecordId; // 0 = not a correction; record IDs start at 1
    uint32  mileage;          // km, valid only if hasMileage
    uint16  odometerEpoch;    // epoch at submission time (see below)
    RecordType recordType;
    bool    hasMileage;
}
```

`odometerEpoch` is the vehicle's epoch **at submission time**. A correction copies the original's epoch. A backfilled reading from before a replacement that arrives after it carries the newer epoch, so off-chain components never compare on this field. A shared helper in `packages/shared` derives each record's epoch from the event times of the vehicle's replacement records, and the checker and the UI use that derived epoch.

All `*At` fields (`submittedAt`, `raisedAt`, `resolvedAt`, `registeredAt`) record `block.timestamp`. Contract logic uses `block.timestamp` only for rule V2.

Per-vehicle state used by the on-chain mileage rule:

```solidity
struct VehicleState {
    uint32 lastMileage;
    uint64 lastEventTime;
    uint64 lastMileageRecordId;
    uint16 odometerEpoch;
}
```

`VehicleState` follows the latest in-order reading, **including a decrease** (rule M3). After a rollback from 120,000 to 80,000 km the state holds 80,000, so later honest readings are compared with 80,000 and are not flagged again on-chain. The 80,000 record carries the flag.

### 4.4 Off-chain data and hashing

- Details, documents and flag evidence are stored off-chain in a content-addressed store (§6.2). The chain holds only their hashes.
- `detailsHash = keccak256(utf8(canonicalize(detailsJson)))`, with canonical JSON per RFC 8785. Use one implementation in `packages/shared` for every component.
- `documentHash = keccak256(fileBytes)`.
- Evidence JSON for a flag: `{ rule, recordIds, values, computed, crossBorder, checkerVersion }`.

### 4.5 Organisation registry (on-chain)

`registerOrganisation(account, role, name, countryCode)` grants the role and stores `{name, countryCode, role, active, registeredAt}`. It reverts if:

- `role` is `DEFAULT_ADMIN_ROLE` or not one of the organisation roles in §3;
- the account was ever registered before (there is no re-activation; a returning organisation uses a new account);
- `countryCode` is not exactly two letters A–Z;
- `name` is shorter than 1 or longer than 64 bytes.

Registering works while the contract is paused. The admin account is not registered in seed data. The web app reads organisation names and countries from the chain, so the history page never depends on an off-chain mapping. `deactivateOrganisation(account)` revokes the role and sets `active = false`; the organisation's existing records stay unchanged and visible.

### 4.6 Flags

```solidity
enum FlagReason { MileageDecrease, ImplausibleRate, PossibleUnitError, SuspiciousReplacement, Other }
enum Resolution { None, ConfirmedFraud, OdometerReplaced, DataEntryError, UnitError, Dismissed }

struct Flag {
    uint64 recordId;
    FlagReason reason;
    address raisedBy;          // CHECKER account, or the contract itself for on-chain rules
    bytes32 evidenceHash;      // 0 for on-chain rule flags
    uint64 raisedAt;
    Resolution resolution;     // None while open
    address resolvedBy;
    bytes32 resolutionNoteHash;
    uint64 resolvedAt;
}
```

## 5. Contract rules

Each rule needs at least one test whose name includes the rule ID (e.g. `test_AC2_inspectorCannotSubmitAccident`). Use custom errors for reverts.

**Access control**

- **AC1** Only an account that is registered and active in the organisation registry (§4.5) **and** holds the matching role can submit (table in §3); everyone else reverts. A role granted with OpenZeppelin's `grantRole` alone is not enough.
- **AC2** Each role may submit only its own record types.
- **AC3** Only `CHECKER_ROLE` raises flags; only `REVIEWER_ROLE` resolves them. As in AC1, the caller must also be registered and active in the organisation registry; a role granted with `grantRole` alone is not enough.
- **AC4** Only the admin registers or deactivates organisations and pauses the contract.
- **AC5** A deactivated organisation cannot submit, but its past records remain readable and unchanged.

**Validation (malformed input reverts)**

- **V1** `vehicleId` and `detailsHash` must be non-zero.
- **V2** `eventTime` must be non-zero and at most `block.timestamp + 1 day`. Backdated events are allowed, so history can be loaded late.
- **V3** Types with required mileage (§4.2) must have `hasMileage = true`.
- **V4** `OdometerReplacement` can only be submitted through `recordOdometerReplacement`, and requires a non-zero `documentHash`.

**Mileage (accept and flag)**

- **M1** A record is never rejected because of its mileage value.
- **M2** If a mileage record's `eventTime ≥ lastEventTime` in the current epoch and its mileage is lower than `lastMileage`, the contract stores it **and** raises a `MileageDecrease` flag with `raisedBy = address(this)`.
- **M3** `VehicleState` is updated only by mileage records whose `eventTime ≥ lastEventTime`. Backfilled records (earlier `eventTime`) are stored but skip the on-chain check; the checker covers them (C1).
- **M4** `recordOdometerReplacement` increments `odometerEpoch`, stores the record with `mileage = newOdometerReading`, emits `OdometerReplaced` with both the old and new readings, and resets `VehicleState` to the new reading (`lastEventTime` becomes the replacement's `eventTime`). Readings in the new epoch are compared only with readings in that epoch. The contract never runs M2 on a replacement itself, because its new reading is expected to be low; the checker covers suspicious replacements (C4).

**Corrections**

- **C-1** A correction references an existing record of the same vehicle and type, and only the original submitter may correct it. It must reference the original record, never another correction. Odometer replacements cannot be corrected (V4 keeps them out of `submitRecord`); a wrong replacement is handled by a flag and the reviewer. A deactivated organisation cannot correct its own records (AC5).
- **C-2** The original record stays unchanged. Readers treat the correction with the highest record ID as the effective value. A correction copies the original's `odometerEpoch`.
- **C-3** If the corrected record is the current `lastMileageRecordId`, `VehicleState.lastMileage` takes the corrected value (`lastEventTime` and `lastMileageRecordId` are unchanged); otherwise `VehicleState` is unchanged. This keeps a typo from flagging every later reading.
- **C-4** Corrections skip the on-chain check (M2), because the contract does not keep the state from before the corrected record. The checker evaluates a correction's value against earlier readings (C1, C2).

**Flags**

- **F1** Flags are never deleted. Resolving sets the resolution fields once; resolving again reverts.
- **F2** `Resolution.None` is not a valid resolution.
- **F3** The checker cannot raise a second open flag with the same reason on the same record.
- **F4** `raiseFlag` requires a non-zero `evidenceHash` and an existing record; `resolveFlag` requires a non-zero `noteHash`.

**General**

- **G1** Every state change emits an event: `OrganisationRegistered`, `OrganisationDeactivated`, `RecordSubmitted`, `OdometerReplaced`, `FlagRaised`, `FlagResolved`, plus OpenZeppelin's role and pause events.
- **G2** When paused, submissions, flag raising and resolving revert; all reads still work.
- **G3** No function edits or deletes a record. No `selfdestruct`, no `delegatecall`, no proxy, no payable function.
- **G4** No unbounded loops in state-changing functions.

## 6. Components

### 6.1 Contract interface (sketch)

Claude Code may refine names and types, but must ask before changing what a function means.

```solidity
enum RecordType { VehicleReading, Service, Inspection, Accident, OwnershipTransfer, OdometerReplacement }

function registerOrganisation(address account, bytes32 role, string calldata name, string calldata countryCode) external;
function deactivateOrganisation(address account) external;

function submitRecord(
    bytes32 vehicleId, RecordType recordType, bool hasMileage, uint32 mileage,
    uint64 eventTime, bytes32 detailsHash, bytes32 documentHash, uint64 correctsRecordId
) external returns (uint64 recordId);

function recordOdometerReplacement(
    bytes32 vehicleId, uint64 eventTime, uint32 oldOdometerReading, uint32 newOdometerReading,
    bytes32 detailsHash, bytes32 documentHash
) external returns (uint64 recordId);

function raiseFlag(uint64 recordId, FlagReason reason, bytes32 evidenceHash) external returns (uint64 flagId);
function resolveFlag(uint64 flagId, Resolution resolution, bytes32 noteHash) external;
function pause() external;
function unpause() external;

// views
function getRecord(uint64 recordId) external view returns (Record memory);
function getVehicleRecordIds(bytes32 vehicleId) external view returns (uint64[] memory);
function getRecordFlagIds(uint64 recordId) external view returns (uint64[] memory);
function getFlag(uint64 flagId) external view returns (Flag memory);
function getVehicleState(bytes32 vehicleId) external view returns (VehicleState memory);
function getOrganisation(address account) external view returns (Organisation memory);
function recordCount() external view returns (uint64);
function flagCount() external view returns (uint64);
```

The deploy script writes the ABI and the deployed address to `packages/shared` so every TypeScript component imports them from one place.

### 6.2 Off-chain store

- Content-addressed: files under `data/store/<hash>`, JSON or binary.
- API routes in the web app: `POST /api/store` (JSON body or file upload) returns the hash; `GET /api/store/<hash>` returns the content.
- The server recomputes the hash on upload and rejects a mismatch with a client-supplied hash.
- The checker and the baseline use the same store module from `packages/shared` (file system access), not HTTP.

### 6.3 Consistency checker

- The rule engine lives in `packages/shared` as pure functions: `(vehicleHistory, newRecord, config) → proposedFlags[]`. The baseline reuses the same engine.
- `services/checker` is a library with `processNewEvents()` plus a CLI loop that polls the chain. The scenario runner calls `processNewEvents()` directly, so tests are deterministic.
- It keeps a block cursor in `data/checker-state.json`, and checks existing flags before raising (idempotent).
- It processes events one at a time in chain order, evaluating the history as it stood at that event. The seed script and the scenario runner call `processNewEvents()` after every step.
- It always uses effective values (the correction with the highest ID) and compares readings within the same derived epoch (§4.3), sorted by `eventTime`.
- It never raises a reason on a record that already has a flag with that reason, whether open or resolved, and whether raised by the contract or the checker.
- Thresholds live in `config/checker.json`.

Rules:

- **C1 Decrease between consecutive readings.** Compare each mileage reading with the previous mileage reading in `eventTime` order, in the same derived epoch, using effective values. If it is lower, raise `MileageDecrease` on that record only. Do not compare with every earlier reading: after a rollback from 120,000 to 80,000 km, later honest readings of 85,000 and 90,000 are not flagged; the 80,000 record carries the flag. A backfilled higher reading may flag an existing later record; that is intended. Evidence records whether the two readings came from organisations in different countries (`crossBorder: true`).
- **Cross-border badge.** A shared helper compares the flagged reading with the same previous reading as C1. The decrease is cross-border when the two submitters' countries differ. The UI therefore shows the badge on flags raised on-chain (M2) too, which carry no evidence.
- **C2 Implausible rate.** Between consecutive readings: if they are less than 86,400 seconds apart, a kilometre difference above `maxKmSameDay` (default 1,500) raises `ImplausibleRate` on the later record; otherwise kilometres per day above `maxKmPerDay` (default 1,500) does.
- **C3 Possible unit error.** When a record has been flagged by M2, C1 or C2, convert its reading from miles to kilometres (× 1.609344, rounded down) and check whether that value would satisfy C1 and C2 against the previous and next readings in the same epoch. If so, raise `PossibleUnitError` as a hint for the reviewer.
- **C4 Suspicious odometer replacement.** When a replacement's stated old reading (from the `OdometerReplaced` event) is lower than the previous reading in the old epoch, raise `SuspiciousReplacement` on the replacement record.

### 6.4 Web app

Next.js App Router, server components where possible, Tailwind CSS. Plain, factual wording. The app never says a reading is "verified" or "true".

| Page | Purpose |
| --- | --- |
| `/` | Search by VIN or vehicle ID. In local mode, list the demo vehicles with a one-line description each. |
| `/vehicle/[vehicle]` | Opens by VIN (search, submission result) or by vehicle ID (links from flags; then no VIN is shown, since none is stored). History timeline in `eventTime` order: date, type, reporting organisation (name, country, role), mileage, epoch markers at odometer replacements, corrections linked to originals (original shown as superseded), flags with status, reason and resolution, and for a resolved flag the organisation and account that resolved it. A "ledger details" panel per record shows record ID, transaction hash and submitter address. Each record with a document has a "verify document" action. |
| `/login` | In local mode, log in as the consortium admin or a demo organisation with the demo password (ADR-0009). Search, vehicle histories and document checks need no login. |
| `/submit` | Organisation portal for the logged-in organisation. One form per allowed record type; optional file upload; shows the resulting record and any flag, with a link to each flag on the vehicle page. |
| `/review` | Only for the logged-in review desk. Open flags with evidence, the records involved and the vehicle ID linking to the vehicle page; resolve with a resolution and a short note. After resolving, shows the flag with its decision, who resolved it, and a link to the vehicle. |
| `/verify` | Upload a document and check it against a record's `documentHash`. |
| `/admin` | Only for the logged-in consortium admin. Organisations read from the chain; register or deactivate them; pause or unpause (the emergency stop, G2). |
| `/business` (stretch) | Run a paid query and show the credited contributors. |

**Local signing:** in local mode, API routes sign transactions with the logged-in account's Anvil dev key (the organisations' indices come from `config/orgs.dev.json`; ADR-0009). Document in `docs/architecture.md` that in a real deployment each organisation signs with its own wallet or HSM. On any non-local chain login and server-side signing are disabled.

### 6.5 Shared-database baseline

- `services/baseline`: Fastify and SQLite, the same entities (organisations, records, flags) and the same validation rules, roles enforced by per-organisation API keys.
- Runs the shared checker rule engine synchronously on each submission.
- Append-only through its API, but the database operator can run any SQL. That is the honest model of a central database.
- `scripts/tamper-baseline.ts` plays the operator: it changes a stored mileage with a direct SQL `UPDATE`. The API then serves the altered value, with no trace.
- Include an `audit_log` table written by the API, and show that the operator can alter it too.

### 6.6 Scripts

- `scripts/deploy-local.ts` (or a Foundry script): deploy, write ABI and address to `packages/shared`.
- `scripts/scenarios/`: one file per scenario. Each declares its steps as data (who submits what, when) and its expected outcome. Phase 3 writes the step definitions; Phase 5 adds the runner and assertions.
- `scripts/seed.ts`: register organisations (§11), then load the demo vehicles by replaying the scenario step definitions against the current deployment.
- `pnpm scenarios` runs each scenario against a fresh deployment (or an Anvil snapshot), calls `processNewEvents()` after each step, asserts the expected outcome, and writes `docs/scenarios.md`.
- `scripts/compare.ts`: runs the comparison (§10) and writes `docs/comparison.md`.

### 6.7 Revenue-share accounting (stretch)

- `QueryLedger` contract: `logPaidQuery(bytes32 queryRef, bytes32 vehicleId, uint64[] recordIds)` by `PAYER_ROLE`.
- For each record used, it credits the record's submitter with one credit unit and emits `PaidQueryLogged`. Credits are counters, not tokens: not transferable, no value.
- `scripts/settle.ts` reads the credits for a period and writes a CSV of euro amounts per contributor, given a price per query and a contributor share from config. Settlement itself happens off-chain.

## 7. Infrastructure

- `docker-compose.yml` service `anvil`: official Foundry image, `anvil --host 0.0.0.0 --accounts 20 --chain-id 31337`. Use the default mnemonic so dev keys are deterministic.
- `.env.example`: `RPC_URL`, `CHAIN_ID`, `CONSORTIUM_ID_KEY`, `NETWORK_MODE=local`.
- GitHub Actions: install Foundry and pnpm, then run `forge build`, `forge test`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm scenarios` against an Anvil started in the job.
- Work on a branch per phase; merge into `main` through a pull request once CI passes.

## 8. Phase plan

The phases set the build order: each one depends on the one before it (the checker, web app and scenarios all use the contract's ABI). They are not time boxes. Work through them continuously, committing at the end of each phase with all tests green and PROGRESS.md updated.

Stop for the humans only at the three **review gates**. At a gate, summarise what was built, list any deviations from the spec, and say what the humans should check.

| Phase | Deliverable | Done when |
| --- | --- | --- |
| 1 Foundation | pnpm monorepo, Foundry project, Docker Compose with Anvil, CI, lint and format, `packages/shared` with VIN normalisation, vehicle ID, canonical hashing and detail schemas, PROGRESS.md, ADR-0001 (EVM, network decided later), ADR-0002 (non-upgradeable contract) | `pnpm test` passes; hashing and vehicle ID have unit tests with fixed test vectors; CI green |
| 2 Contract | `VehicleHistory.sol` with all §5 rules, Foundry tests incl. fuzz, gas report, deploy script, ABI export | Every rule ID has a passing test; coverage ≥ 90% of lines; local deploy works |
| **Gate A** | **Contract review** | The humans read the contract and its tests against §5 before anything is built on the ABI |
| 3 Off-chain core | Store module and API routes, checker rules C1–C4 with vitest tests, checker library and loop, `orgs.dev.json`, scenario step definitions, seed script | Seed loads the demo vehicles; checker raises the expected flags on seeded data |
| 4 Web app | Pages in §6.4 except stretch | A person can search a demo VIN, read its history, submit a record as an organisation, resolve a flag and verify a document |
| 5 Scenarios | Scenario runner and all §9 scenarios | `pnpm scenarios` passes and writes `docs/scenarios.md` |
| **Gate B** | **Working prototype review** | The humans run the demo locally and walk through the scenarios |
| 6 Baseline and comparison | Baseline service, tamper script, comparison runner | `pnpm compare` writes `docs/comparison.md` with measured numbers |
| 7 Documentation | `docs/architecture.md` (Mermaid component and sequence diagrams), `docs/stack.md`, `docs/demo.md` (a 10-minute demo script), PlantUML use case, sequence and class diagrams in `docs/diagrams/` matching the real code, README | A team member who has not seen the code can run the demo from the README |
| **Gate C** | **Final review** | Definition of done in CLAUDE.md met; stretch goals only if the humans ask for them |

`docs/stack.md` lists the tools per layer, as the course asks: layer 1 (ledger: Anvil locally, Besu or Ethereum as candidates), layer 2 (Arbitrum, if chosen), layer 3 (application: contracts, checker, web, store, baseline), each with the reason it was chosen.

## 9. Scenarios

Each runs on a fresh deployment and is also loaded by the seed script as a demo vehicle. "Flag" means the reason expected; "no flag" means none at all on that vehicle.

Each scenario lists every flag it expects as `{record step, reason, raisedBy: contract | checker, resolution?}`, and the runner requires exactly that set of flags for the vehicle.

| ID | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| S1 | Clean history | Five years of consistent records from a manufacturer, LV garage, LV inspector, insurer (minor accident) and LV register | No flags; history shows every source |
| S2 | Rollback in one country | Manufacturer reports 120,000 km; a month later a garage reports 80,000 km | Record stored; `MileageDecrease` raised on-chain (M2); `PossibleUnitError` hint from the checker (C3), because 80,000 × 1.609344 = 128,747 km would fit after 120,000 km. The numbers alone cannot tell a rollback from a miles mix-up; the reviewer decides |
| S3 | Cross-border import rollback | DE manufacturer and DE inspector readings up to 180,000 km; DE register transfer with `transferKind: "export"`; LV register transfer with `transferKind: "import"`; LV inspector reports 92,000 km | `MileageDecrease` raised on-chain; the UI shows the cross-border badge |
| S4 | Legitimate odometer replacement | Readings to 150,000 km; garage records replacement (old 150,200, new 0, document attached); later readings of 4,000 and 9,000 km | No `MileageDecrease` or `SuspiciousReplacement` flag; later records in epoch 1; `OdometerReplaced` emitted; dates chosen so C2 stays quiet; history shows the epoch marker. Contrast: the same drop without a replacement record (S2) is flagged |
| S5 | Typo and correction | Garage enters 412,000 instead of 41,200; garage submits a correction with 41,200; reviewer resolves `DataEntryError`; next reading 43,000 km | `ImplausibleRate` on the typo; original still readable and shown as superseded; the correction holds the effective value; no flag on the 43,000 reading (C-3) |
| S6 | Miles entered as km | Inspector reads 52,000 km; a year later a garage enters 34,800 (miles) | On-chain `MileageDecrease` plus `PossibleUnitError` hint (34,800 × 1.609344 = 56,005); reviewer resolves both as `UnitError` |
| S7 | Unauthorised submissions | Inspector tries to submit an accident; an unregistered account tries to submit; a deactivated garage tries to submit; the checker tries to resolve a flag | All revert with the right custom error; nothing stored |
| S8 | Tampering attempt | The admin looks for a way to change a record (no such function exists); grants itself `GARAGE_ROLE` with `grantRole` and submits; then registers its own account as a garage and submits a fake reading | Original unchanged; the `grantRole`-only submission reverts (AC1); the fake record from the registered account is stored with the admin's address and registry entry as submitter, visible in the history |
| S9 | Altered document | A garage invoice is stored and hashed; a modified copy is uploaded to `/verify` | Original matches; modified copy reported as not matching |
| S10 | Backfilled history | A record with an earlier `eventTime` than existing records arrives late and is lower than a reading before it | Stored; on-chain check skipped (M3), so no contract-raised flag and `VehicleState` unchanged; checker raises `MileageDecrease` (C1) |
| S11 | Pause | Admin pauses; a garage submits; anyone reads; admin unpauses; the garage submits again | Submission reverts while paused; reads work; succeeds after unpause |
| S13 | Suspicious replacement | Readings up to 150,000 km; a garage records a replacement stating an old reading of 90,000 and a new reading of 0 | A `SuspiciousReplacement` flag raised by the checker (C4), and nothing else |
| S12 (stretch) | Paid query | An insurer logs a paid query using four records from three organisations | Credits increase for exactly those organisations; settlement CSV matches |

The same scenarios (except those that depend on contract mechanics, S7 partly and S8) run against the baseline for the comparison. S8's baseline counterpart is the tamper script, which succeeds.

## 10. Comparison method

`pnpm compare` writes `docs/comparison.md` with measured numbers and a qualitative table for the team to review.

**Measured**

- Scenario results on both systems (pass/fail per scenario).
- Write latency: mean and 95th percentile over 100 submissions of each record type. Local Anvil timings understate a real network; say so in the report.
- Gas used per record type and per flag (ledger), as a cost proxy for a future network.
- Storage per record: database bytes versus on-chain data plus off-chain store bytes.
- Lines of code per component and number of setup steps.
- Tamper test outcome: baseline `UPDATE` succeeds undetected; ledger attempt impossible, or attributable.

**Qualitative (table for the paper)**

- Trust assumptions: who must be trusted not to alter or delete records in each system.
- Governance effort: who operates nodes, how organisations are onboarded and removed, key management.
- Honesty note: a single local Anvil node can itself be rewritten by whoever runs it. Tamper resistance depends on several independent validators, which is why the network decision matters. State this plainly in the report.

## 11. Seed and demo data

Fictional organisations only, each on its own Anvil account. Account 0 is the admin.

| Account | Organisation | Role | Country |
| --- | --- | --- | --- |
| 0 | Consortium Secretariat | Admin | LV |
| 1 | Nordic Demo Motors (backend) | Manufacturer | DE |
| 2 | Garage Alfa Riga | Garage | LV |
| 3 | Garage Beta Berlin | Garage | DE |
| 4 | Inspection Centre LV-Demo | Inspector | LV |
| 5 | Prüfstelle DE-Demo | Inspector | DE |
| 6 | Insurer Gamma | Insurer | LV |
| 7 | Vehicle Register LV (demo) | Registry | LV |
| 8 | Vehicle Register DE (demo) | Registry | DE |
| 9 | Consistency Checker | Checker | LV |
| 10 | Review Desk | Reviewer | LV |
| 11 | Leasing Delta (stretch) | Payer | LV |

Demo vehicles: one per scenario S1–S6, S8–S10, S13, with synthetic VINs that pass the format check (generate them; never use a real VIN). Store each VIN with a one-line description in `config/demo-vehicles.json` for the home page.

## 12. Quality bar

Coding practices are in CLAUDE.md under "Coding standards". The measurable targets are:

- Contract line coverage of at least 90%, with fuzz tests for rules M2–M4 and AC1–AC2. Each fuzz test runs 1,000 times.
- No `any` in `packages/shared`; zod validation at every boundary.
- Slither run, if it installs cleanly, with findings fixed or explained in an ADR.
- Web pages use semantic HTML and labelled form fields, and flags carry text as well as colour.

## 13. Open questions for the humans

Do not decide these; list them in PROGRESS.md and ask when they block work.

1. Deployment network: private Besu or Arbitrum Sepolia, and whether to deploy at all before the deadline.
2. Who acts as the reviewer in reality, and who is liable for a wrong record or a wrong resolution.
3. Who holds the consortium ID key in a real deployment.
4. Whether the course expects the stack document in a particular format.

## 14. Deadline fallback

If Gate A slips past Tuesday 8 December 2026, cut the Phase 6 baseline to scenarios S1–S6 plus the tamper demo, and tell the humans.

## 15. Glossary

- **Record:** one event in a vehicle's life, signed by the organisation that reported it.
- **Flag:** a warning attached to a record by a rule. It does not change or hide the record.
- **Epoch:** the period between odometer replacements. Mileage is compared only within one epoch.
- **Effective value:** a record's value after its latest correction.
- **Backfilled record:** a record whose `eventTime` is earlier than records already on the ledger.
- **Consortium:** the group of organisations that run the network together; no single member controls it.
