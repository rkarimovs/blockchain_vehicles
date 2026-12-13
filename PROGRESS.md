# PROGRESS

Last updated: 13 December 2026.

## Status

| Phase                          | State                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| 1 Foundation                   | Done, PR #1 (merged 11 December 2026)                                                     |
| 2 Contract                     | Done, PR #2 (merged 11 December 2026)                                                     |
| Gate A                         | Confirmed 6 December 2026                                                                 |
| 3 Off-chain                    | Done, PR #3 (merged 11 December 2026)                                                     |
| 4 Web                          | Done, PR #4 (merged 11 December 2026)                                                     |
| 5 Scenarios                    | Done, PR #5 (merged 11 December 2026)                                                     |
| Gate B                         | Confirmed 6 December 2026                                                                 |
| 6 Baseline                     | Done, PR #6 (merged 11 December 2026)                                                     |
| 7 Docs                         | Done, PR #7 (merged 11 December 2026)                                                     |
| Gate C                         | Waiting for the humans' review of docs and comparison                                     |
| Stretch: mileage chart, extras | Done, PR #8 (merged 11 December 2026)                                                     |
| Besu network                   | Merged, PR #9 (11 December 2026); ADR-0008 is still a proposal for the team to accept     |
| Finishing work                 | PRs #10–#16 (13 December 2026): log ranges, baseline seed, login, restricted pages, fleet |

## Done

- Repository: initial commit on `main`; spec resolutions from the pre-build review applied to SPEC.md 1.1 and CLAUDE.md.
- ADRs 0001–0007 in `docs/adr/`.
- pnpm workspace (`packages/shared`, `scripts`), strict TypeScript 6.0.3, ESLint, Prettier.
- `packages/shared`: VIN normalisation, vehicle ID (HMAC-SHA256), canonical JSON hashing, detail schemas and code lists, contract mirrors (enums, roles, record type → role), guarded dev accounts, generated ABI and deployment address. Unit tests use fixed vectors computed independently (Python `hmac`, `cast keccak`); mirror tests compare with the Foundry AST and ABI; an integration test compares with a contract deployed on Anvil.
- `scripts/`: `vehicle-id.ts`, `deploy-local.ts`, `export-abi.ts`; all run with plain `node` (type stripping).
- Foundry project in `contracts/` with forge-std v1.17.0 and OpenZeppelin Contracts v5.6.1 as submodules; fuzz runs 1,000 with a fixed seed.
- `VehicleHistory.sol` and `IVehicleHistory.sol`: all §5 rules. 114 Foundry tests (6 fuzz tests × 1,000 runs), 100% line, statement, branch and function coverage.
- Slither 0.11.6: 5 results, all explained in ADR-0007.
- Phase 3, `packages/shared`: content-addressed store (`store.ts`), reading derivation with effective values and derived epochs (`readings.ts`), checker rules C1–C4 as pure functions over a whole history (`checkerRules.ts`, 21 tests), evidence schema, ledger reader that decodes chain data with zod (`ledgerReader.ts`), detail schemas by record type, config loaders.
- Phase 3, `services/checker`: library (`createChecker`) and polling CLI (`pnpm checker`). Processes `RecordSubmitted` events one at a time against the history as of that record (resolution 3.11), stores evidence before raising, keeps a block cursor tied to the contract address. 5 integration tests on Anvil.
- Phase 3, `web`: Next.js app with only the store API routes so far (`POST /api/store`, `GET /api/store/[hash]`): hash format check, 10 MB limit, PDF/PNG/JPEG checked by magic bytes, plus text and JSON. 12 tests.
- Phase 3, `config/`: `orgs.dev.json` (account indices, names, roles, countries; no keys), `checker.json`, `demo-vehicles.json` (synthetic VINs).
- Phase 3, `scripts/scenarios/`: step definitions for S1–S11 and S13, a step executor shared by the seed and the Phase 5 runner, and an exact flag-set comparison (resolution 3.16).
- Phase 3, `pnpm seed`: on a fresh deployment, registers 10 organisations, loads 10 demo vehicles (S1–S6, S8–S10, S13) with the checker running after every step, and checks every vehicle has exactly its expected flags. CI runs it after the deploy step.
- Phase 4, `web`: pages `/` (VIN search, demo list in local mode), `/vehicle/[vin]` (timeline in event-time order, reporting organisation, epoch markers, corrections linked and originals marked superseded, flags with status, reason, resolution and cross-border badge, ledger details panel, document links), `/submit` (act-as selector, one form per allowed record type, optional upload, result with any contract flag), `/review` (open flags with the compared readings and checker evidence; resolve with a resolution and a note), `/verify` (hash an uploaded copy and compare with a record), `/admin` (organisations from the chain, register, deactivate, pause, unpause). Forms post to API routes that sign with dev keys only in local mode, check the request origin, and redirect back with a plain message. 31 web tests; `next build` runs in CI.
- Phase 4, `packages/shared`: contract call building and sending moved here from the scenario executor (`ledgerWriter.ts`), so the web routes and scenarios encode records the same way; reader gained deployment-wide reads (organisations, all flags, single record, transactions, pause state); `MILEAGE_REQUIRED` mirror of rule V3 with an on-chain test.
- Phase 5, `pnpm scenarios`: runs S1–S11 and S13 each on a fresh `VehicleHistory` deployment with the demo organisations and the checker after every step; checks reverts, document matches, epochs, effective values, submitters, record counts and on-chain state where SPEC.md §9 names them, and the exact flag set; writes `docs/scenarios.md`. 12 of 12 pass. CI runs it. The demo deployment is not touched.
- Phase 6, `services/baseline`: Fastify and SQLite service with the same entities and rules as the contract (access control by per-organisation API keys stored as SHA-256 hashes and compared with `timingSafeEqual`; V1–V4, M1–M4, C-1 to C-3, F1–F4, pause), the shared checker rules run synchronously inside each write, and an `audit_log` table. Errors use the contract's error names. 26 tests (service rules, API keys, HTTP). `pnpm baseline` starts it on 127.0.0.1:4000 and writes the demo API keys to `data/baseline-keys.json` (mode 0600, git-ignored).
- Phase 6, scenarios on both systems: the executor runs steps against a `ScenarioBackend` (ledger or baseline HTTP client). All scenarios except S8 pass on the baseline; S8 (contract mechanics) is skipped and its counterpart is the tamper demo.
- Phase 6, `pnpm tamper` (`scripts/tamper-baseline.ts`): an operator rewrites a rolled-back reading and hides its flag. Baseline: SQL `UPDATE`/`DELETE` including the audit log; no trace remains. Ledger: impossible through the contract; rewriting the single Anvil node's storage with `anvil_setStorageAt` changes what reads return, but the submitting transaction's input and the `FlagRaised` log still contradict it.
- Phase 6, `pnpm compare`: writes `docs/comparison.md` with scenario results on both systems, write latency (mean, p95; 100 writes per record type), gas per record type and per flag operation, storage per record (on-chain sizes from the forge storage layout, measured SQLite growth, log and store bytes), lines of code, setup steps, the tamper outcome and a draft trust and governance table. CI runs it.
- Phase 7, docs: `README.md` (prerequisites, demo setup, commands), `docs/architecture.md` (components, on-chain and off-chain data, Mermaid component and sequence diagrams, signing and secrets, trust boundaries, baseline API), `docs/stack.md` (tools per layer with reasons), `docs/demo.md` (10-minute script, rehearsed in the browser on 6 December 2026, including the live submission, checker flag and review), PlantUML use case, sequence and class diagrams in `docs/diagrams/`, and invoice files for the S9 document check. The README steps were followed in a fresh clone (submodules, install, build, deploy, seed, web app) and work.
- Stretch, mileage chart on `/vehicle/[vin]`: effective readings over event time as plain SVG (no chart library, no client-side JavaScript), one line per odometer with a dashed marker at each replacement, readings with an open flag as red diamonds and with only resolved flags as grey diamonds (shape as well as colour), a tooltip per reading, and a "Readings as a table" section with the same data as text and links to each record. Flags raised on an original stay on its corrected reading. Layout maths in `web/lib/mileageChart.ts` with 10 unit tests; the timeline and chart tests share `web/test/historyFixtures.ts`.
- Web extras on the same branch: country flags from `flag-icons` 7.6.0 next to organisations (vehicle timeline, summary card, admin table, home statistics; the country code stays as text); the chart line draws itself and open flags pulse, only with the `motion-safe:` variant so reduced-motion users see the finished chart; the latest reported reading as rolling odometer wheels (`OdometerDisplay`, screen readers get the reading as text); a "Who reported this vehicle" card with records, organisations, countries, open flags, the reported period and records per organisation (`web/lib/reportingSummary.ts`); and "On the ledger now" statistics on the home page (vehicles, records, open flags, active organisations, countries), which show a note instead if the chain cannot be reached. `packages/shared` ledger reader gained `readRecordCount` and `readVehicleIds` for those statistics.
- Docker Compose `anvil` service, `.env.example`, GitHub Actions CI (format, lint, typecheck, contract build and tests, unit tests, Anvil deploy, integration tests, audit).

## Besu network (proposal, 11 December 2026)

Feedback said the blockchain was "still local": Anvil is one node its operator can rewrite. Branch `besu-network` (from `phase-7-docs`) adds a local four-validator Besu network next to Anvil. It was merged as PR #9 so everyone can run it; ADR-0008 stays a proposal until the team accepts it.

- Verified first on a fresh machine (11 December), before any change: 114 contract tests, 139 unit tests, 30 integration tests, seed, 12/12 scenarios and the comparison all pass on Anvil.
- `docker compose --profile besu up -d`: four Besu 26.11.3 validators, QBFT, one-second blocks, zero base fee, chain ID 1337, static peers on a private Docker network, RPC on 127.0.0.1:8546–8549. Genesis and validator keys are generated at first start (`config/besu/init.sh`), so no node key is in git. Anvil is unchanged and still the default.
- Scripts, the checker CLI and the web app build their chain from `CHAIN_ID` (`packages/shared/src/chainConnection.ts`) and poll every 200 ms.
- Dev keys are allowed on chain 1337 as well as 31337 (`isLocalNetwork`). This changes a CLAUDE.md rule; the team must approve it.
- Fixed: the checker's block cursor now records the chain ID. A fresh Anvil chain and a fresh Besu network give the same contract address, so the old cursor could make the checker skip records after switching chains.
- `pnpm besu:status` shows each node's height, peers and validators, and whether all running nodes have the same block hash and state root. Checked by hand: with besu-3 stopped the other three keep producing blocks; after a restart besu-3 catches up and all four agree.
- On Besu: deploy, seed (about 1 minute), 12/12 scenarios (about 3 minutes), the checker loop and the web app (history, cross-border badge, act-as list) work.
- `pnpm compare` on Besu writes `docs/comparison-besu.md`. The tamper demo's ledger half needs Anvil's `anvil_setStorageAt`, so on Besu only the baseline half runs and the report says why.
- Measured on 11 December: a ledger write takes about 1 s on Besu (mean 998 ms, p95 about 1,055 ms; one consensus round per write), against about 12 ms on Anvil and 0.4 ms on the baseline. Gas is identical on both chains. `docs/comparison.md` was regenerated on Anvil the same day (new wording, code size).
- With besu-3 stopped, all 12 scenarios still pass (7.5 minutes instead of 3.3, because the others wait out besu-3's turn to propose). After a restart, besu-3 catches up and all four agree.
- Fixed (13 December): Besu rejects an event-log query over more than 5,000 blocks (`rpc-max-logs-range`), and with one-second blocks the chain passes that about 83 minutes after it starts. Vehicle pages, the document check and the home page statistics then failed with `LimitExceededRpcError`. The ledger reader and the checker now read logs in ranges of at most 5,000 blocks (`packages/shared/src/eventLogs.ts`), which also suits public RPC endpoints with similar caps. Checked on the running Besu network at block 5,365. A long chain now takes one request per 5,000 blocks for each query; an event indexer would remove that cost if it ever matters.
- Docs: ADR-0008 (proposed), CLAUDE.md (dev-key rule, ask-first rule, commands), README (Besu section), `docs/demo.md` (optional step 9), `docs/architecture.md` (deployment section with a Mermaid diagram), `docs/stack.md`, `.env.example`.

For the team to decide:

1. Accept or reject ADR-0008, and with it the CLAUDE.md change that lets dev keys sign on chain 1337.
2. Whether to run the presentation demo on Besu or on Anvil.
3. Whether CI should also run the scenarios on Besu (about 4 minutes more per run).
4. How to merge: `besu-network` sits on top of `phase-7-docs`, so it can be merged after the phase branches.

## Baseline demo data (13 December 2026)

- `pnpm seed:baseline` loads the demo vehicles into the running baseline service through its API, with the keys from `data/baseline-keys.json`, and checks each vehicle's flags, like `pnpm seed` does on the ledger. It uses the same scenarios and the same vehicle IDs, so both systems hold the same histories: 9 vehicles, 44 records, 8 flags. S8 is skipped: it tests contract mechanics (grantRole versus registration) the baseline does not have. A second run is refused, so vehicles are not loaded twice.
- The scenario backend for the baseline can now drive any baseline server (`createBaselineBackend`), not only the throwaway one `startBaseline` creates; the loop that loads and checks the demo vehicles is shared by both seeds.
- The web app still reads only the ledger; the baseline is read through its API.

## Web finishing touches (13 December 2026)

- The local demo banner is gone; `docs/demo.md` has the presenter say what it said.
- The mileage chart shows a reading's exact mileage, date, record type and flags as soon as the pointer is on it (plain CSS, no client JavaScript), instead of the slow native SVG tooltip. The label positions have a unit test and the rendered page has the right labels in the right places, but the hover itself has not been tried in a browser here: check it once by hand.
- After a submission, each open flag on the new record has an "Open flag N in review" button that jumps to that flag on `/review`.

## Demo login (13 December 2026, ADR-0009)

- `/login`: log in as the consortium admin or a demo organisation with the demo password (`DEMO_PASSWORD`); a signed, `HttpOnly` cookie (HMAC-SHA256 with `SESSION_SECRET`, 8 hours) names the account. Node's `crypto` only, no new dependency. The checker service has no login.
- Replaces the "act as" list: `/submit` shows the logged-in organisation's forms, `/review` lets a logged-in reviewer resolve, `/admin` lets the logged-in admin act. The API routes check the login on the server before signing; reading pages stay public. Only on local chains.
- SPEC.md §6.4, `docs/architecture.md`, CLAUDE.md (dev-key rule), README, `docs/demo.md` and `.env.example` updated. The team should confirm the change to SPEC.md §6.4.
- Tests: session signing (forged, expired, wrong secret, malformed) and the permission rules. Checked end to end on Anvil with curl (26 checks): refused while logged out or with the wrong role or password, a forged cookie ignored, cross-site login refused, then a garage's rollback stored and flagged, the reviewer resolving it, the admin pausing and unpausing, and logging out.
- Known limits (ADR-0009): one password for every account, no lockout after wrong passwords.

## Restricted pages and flag links (13 December 2026)

- `/review` is only for the logged-in review desk and `/admin` only for the logged-in admin; anyone else gets a note to log in, and the header shows those links only to them. The admin page explains what pausing is for (the emergency stop, rule G2).
- After resolving, the review page shows the flag with its decision, who resolved it and the vehicle ID linking to the vehicle page. The vehicle page now also opens by vehicle ID (`/vehicle/0x…`): the server never stores a VIN, so links from flags use the ID, and a page opened that way shows no VIN. The route folder is now `web/app/vehicle/[vehicle]`.
- Resolved flags name the organisation and account that resolved them, everywhere a flag is shown.
- The submission result's "Open flag" button now opens the flag on the vehicle page, since organisations cannot see `/review`.
- The reviewer's note opens in a pop-up (the browser's `popover` attribute, no client JavaScript) instead of as the raw stored JSON. The note's format is now one zod schema in `packages/shared` (`resolutionNoteSchema`), used by both writers (web app, scenario runner) and checked when read. The pop-up was checked in the rendered HTML, not clicked in a browser here.
- Checked end to end on Anvil (20 checks: page access per account, header links, flag links and anchors, resolution message, vehicle page by ID); the earlier 26 login checks still pass.

## Generated test fleet (13 December 2026)

- `pnpm seed:fleet` loads 30 generated vehicles (F01 to F30, VINs `ZZZFLT00F…`) on the deployment, or with `--baseline` into the running baseline, and checks each vehicle's flags like `pnpm seed`. Vehicles already loaded are skipped, so it can run again.
- `scripts/fleet` builds them from a fixed seed: each vehicle drives at a normal rate and goes through one or two episodes based on the SPEC.md §9 scenarios (rollback at home or on import, a rollback that fits as miles, honest and suspicious replacements, typing errors, miles entered as km, late records, implausible jumps, quiet corrections) with random dates, mileages and organisations. The fleet carries 26 flags of four reasons; 10 are resolved with a note and 16 stay open for the review queue.
- The generator writes `config/demo-fleet.json` (VIN and description per vehicle, the same format as `config/demo-vehicles.json`, whose ID pattern now also accepts `F`). The home page lists the fleet in a collapsed section, and flag links reach those vehicles by VIN too. CI loads the fleet after the seed and fails if the committed file differs from the generator's.
- `scripts/seedTargets.ts` now holds the setup the three seed scripts share (the local deployment, the running baseline).
- Loaded on Anvil, on the local Besu network and into the baseline: all 30 vehicles with exactly their expected flags.

## Finishing touches (13 December 2026)

- The home page search takes a VIN or a vehicle ID (`0x…`), so a vehicle met only by its ID (in a flag link, the review queue or a baseline read) can be looked up again. Both go through `parseVehiclePath`, like the vehicle page itself.
- The checker's evidence opens in a pop-up in words (rule, records and values compared, result, whether the organisations are in different countries, checker version) instead of as raw JSON. It shares one pop-up component with the reviewer note; both readers of stored flag documents live in `web/lib/storedDocuments.ts`. The review page no longer repeats the evidence in its own line, since each review item's flag has the same Evidence button.
- This file: the status table now names the merged pull requests, and the stale notes about `gh` and CI not running are gone.

## In progress

- Nothing; stopped at Gate C. The Besu proposal waits for the team.

## Next

- Gate C: the humans review the documentation, the diagrams and `docs/comparison.md`.
- The humans review the draft trust and governance table in `docs/comparison.md` (it lives in `scripts/compare/qualitative.ts`).

## Open questions for the humans (SPEC.md §13)

1. Deployment network: private Besu or Arbitrum Sepolia, and whether to deploy at all before the deadline.
2. Who acts as the reviewer in reality, and who is liable for a wrong record or a wrong resolution.
3. Who holds the consortium ID key in a real deployment.
4. Whether the course expects the stack document in a particular format.

## Issues

- The web signing routes (`/api/records`, `/api/flags/resolve`, `/api/admin`, `/api/verify`) have no automated tests against a chain; they use the demo deployment address from `packages/shared`, and a test would change the demo data. They were checked by hand on 6 December 2026 (browser and curl: submission with an on-chain flag, resolution, pause and paused submission, correction by another garage, original and altered S9 invoice, cross-site post refused with 403). The logic they call (form parsing, call encoding, reader) has unit and integration tests.
- CI generates a throwaway `CONSORTIUM_ID_KEY` per run for the seed step, so no key is stored in git or in repository secrets.
- The PlantUML diagrams and the Mermaid diagrams in `docs/architecture.md` have not been rendered here: PlantUML is not installed, and rendering through an online service would send the files out. They were written against the code and should be rendered once (see `docs/diagrams/README.md`) before they go into the paper.
- Slither is not in CI; it is installed with pip, outside the pinned toolchain (ADR-0007).
- The mileage chart, its hover labels and the pop-ups (reviewer note, checker evidence) were checked in the HTML the web app serves on the seeded Besu chain, not clicked in a browser. Click through one vehicle page before the demo.

## Deviations from the spec and assumptions

- CLAUDE.md and SPEC.md are excluded from Prettier, which would pad every table and bury real changes in the diff.
- Added rule F4 to SPEC.md §5 to give the agreed "smaller defaults" (resolution 3.17) a rule ID.
- `submitRecord` reverts with `MileageWithoutHasMileage` when `hasMileage` is false but `mileage` is not 0. Not in the spec; treated as malformed input (design rule 2). Needs the humans' confirmation.
- Organisation roles accepted by `registerOrganisation` exclude `PAYER_ROLE`; it belongs to the stretch `QueryLedger` contract.
- Dev accounts are derived from Anvil's public default mnemonic (`packages/shared/src/devAccounts.ts`) instead of storing private keys in `config/orgs.dev.json`. Phase 3 will list account indices, names and roles there, not keys.
- `deactivateOrganisation` works while paused, like `registerOrganisation`; the spec only lists submissions and flag changes as paused.
- The checker's entry point is `proposeFlags(history, config)` over the whole history, not `(vehicleHistory, newRecord, config)`. The checker reads the history up to the new record (resolution 3.11), so the newest record is the last one; rules that need neighbours (C3) see the full history this way.
- The Next.js app was scaffolded in Phase 3, earlier than planned, only to host the store API routes.
- `pnpm seed` refuses to run unless the deployment has no records; to reseed, redeploy. This keeps the expected flag sets exact.
- S7 rolls back to 60,000 km so the scenario shows only the unauthorised attempts and the on-chain decrease, not a C3 unit-error hint as well.
- A scenario's expected flags may say whether the cross-border badge must show (`crossBorder`), so S2, S3 and S10 test the badge too.
- SPEC.md S2 now expects the C3 `PossibleUnitError` hint alongside the decrease (humans' decision, 6 December 2026).
- Scenario runner uses a fresh deployment per scenario rather than Anvil snapshots, so a crash never leaves the demo chain in a scenario's state.
- S9's "modified copy uploaded to `/verify`" is checked in the runner by hashing the copy the same way `/api/verify` does; the route itself was checked by hand.
- `docs/scenarios.md` leaves out dates, vehicle IDs and transaction hashes so it changes only when behaviour changes; it is excluded from Prettier as generated output.
- Web forms post to API route handlers that redirect back (no client-side JavaScript, no Server Actions), following SPEC.md §6.4's "API routes sign transactions".
- Event times in the portal are entered as date and time in UTC.
- `web/AGENTS.md`, which `next dev` writes on every start, is git-ignored rather than committed.
- Baseline: an unregistered account has no API key, so the baseline answers `Unauthenticated` where the contract says `NotRegisteredOrganisation` (S7 records this as `baselineError`).
- Baseline: `MileageWithoutHasMileage` cannot occur, because the REST body carries `mileage: null` instead of a separate `hasMileage` flag.
- Baseline: system flags from the decrease rule are stored with `raisedBy` = the zero address and marked `raised_by_system`; the shared domain type reports them as `raisedByContract` so scenarios compare flag sets the same way on both systems.
- Baseline accounts are stored in checksummed form so lookups do not depend on letter case.
- Comparison latency: the baseline's time includes the synchronous checker; the ledger's time is transaction to receipt on an instant-mining Anvil node, without the checker. The report says so.
- The tamper script also demonstrates the ledger side (storage rewrite on the single local node), so the comparison shows what is and is not detectable on each system.
- Correction tests are named `test_C_1_…` because Solidity names cannot contain the hyphen in "C-1", and `C1` is the checker rule.

## Exceptions to the coding standards

- `contracts/src/VehicleHistory.sol` is about 440 lines, above the ~300-line guideline. About a third is NatSpec and blank lines; splitting the rule logic across files would make it harder to read against §5.

## Contract design note (Phase 2)

`contracts/src/IVehicleHistory.sol` holds the enums, structs, events, errors and function declarations with NatSpec; `contracts/src/VehicleHistory.sol` implements them on OpenZeppelin `AccessControl` and `Pausable`. No proxy, no payable function, no external calls.

### Storage

| Variable                   | Type                                             | Purpose                                                         |
| -------------------------- | ------------------------------------------------ | --------------------------------------------------------------- |
| `recordCount`, `flagCount` | `uint64` (public)                                | Last assigned IDs; IDs start at 1, so 0 means "none"            |
| `records`                  | `mapping(uint64 => Record)`                      | Records by ID, written once                                     |
| `flags`                    | `mapping(uint64 => Flag)`                        | Flags by ID; only the resolution fields are written later, once |
| `vehicleRecordIds`         | `mapping(bytes32 => uint64[])`                   | Record IDs per vehicle, in submission order                     |
| `recordFlagIds`            | `mapping(uint64 => uint64[])`                    | Flag IDs per record                                             |
| `vehicleStates`            | `mapping(bytes32 => VehicleState)`               | On-chain mileage state per vehicle (M2–M4, C-3)                 |
| `organisations`            | `mapping(address => Organisation)`               | Registry; `registeredAt != 0` means "ever registered"           |
| `openFlagExists`           | `mapping(uint64 => mapping(FlagReason => bool))` | F3 duplicate check without a loop                               |

Roles are `bytes32` constants (`keccak256("MANUFACTURER_ROLE")`, …). Constants: `MAX_FUTURE_EVENT_SECONDS = 1 days`, `MAX_NAME_BYTES = 64`, `COUNTRY_CODE_BYTES = 2`.

### Functions

| Function                                                                        | Access (modifier)                                                   | Validation                                                                         | State change                                    | Events                                   |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| `registerOrganisation`                                                          | `onlyRole(DEFAULT_ADMIN_ROLE)`                                      | account ≠ 0; organisation role; never registered; country A–Z × 2; name 1–64 bytes | store organisation, grant role                  | `OrganisationRegistered`, `RoleGranted`  |
| `deactivateOrganisation`                                                        | `onlyRole(DEFAULT_ADMIN_ROLE)`                                      | registered and active                                                              | `active = false`, revoke role                   | `OrganisationDeactivated`, `RoleRevoked` |
| `submitRecord`                                                                  | `whenNotPaused`, `onlyActiveOrganisation(requiredRole(recordType))` | V1–V4, mileage 0 when `hasMileage` is false; for a correction C-1                  | store record; M2/M3 or C-3                      | `RecordSubmitted`, maybe `FlagRaised`    |
| `recordOdometerReplacement`                                                     | `whenNotPaused`, `onlyActiveOrganisation(GARAGE_ROLE)`              | V1, V2, document hash ≠ 0                                                          | store record in the new epoch; reset state (M4) | `RecordSubmitted`, `OdometerReplaced`    |
| `raiseFlag`                                                                     | `whenNotPaused`, `onlyActiveOrganisation(CHECKER_ROLE)`             | record exists; evidence ≠ 0; no open flag with that reason (F3)                    | store flag                                      | `FlagRaised`                             |
| `resolveFlag`                                                                   | `whenNotPaused`, `onlyActiveOrganisation(REVIEWER_ROLE)`            | flag exists; resolution ≠ None; note ≠ 0; not yet resolved                         | set resolution fields; clear open marker        | `FlagResolved`                           |
| `pause` / `unpause`                                                             | `onlyRole(DEFAULT_ADMIN_ROLE)`                                      | OpenZeppelin                                                                       | OpenZeppelin                                    | `Paused` / `Unpaused`                    |
| `requiredRole(RecordType)`                                                      | view (pure)                                                         | —                                                                                  | —                                               | —                                        |
| `getRecord`, `getFlag`                                                          | view                                                                | revert if the ID does not exist                                                    | —                                               | —                                        |
| `getVehicleRecordIds`, `getRecordFlagIds`, `getVehicleState`, `getOrganisation` | view                                                                | —                                                                                  | —                                               | —                                        |

`onlyActiveOrganisation(role)` reverts with `NotRegisteredOrganisation` (never registered), `OrganisationInactive` (deactivated) or `MissingRole` (registered with another role, or the role was revoked).

### Custom errors

Access: `NotRegisteredOrganisation(account)`, `OrganisationInactive(account)`, `MissingRole(account, requiredRole)`. Registry: `ZeroAccount()`, `InvalidOrganisationRole(role)`, `AlreadyRegistered(account)`, `InvalidCountryCode(countryCode)`, `InvalidNameLength(length)`. Validation: `ZeroVehicleId()`, `ZeroDetailsHash()`, `InvalidEventTime(eventTime, latestAllowed)`, `MileageRequired(recordType)`, `MileageWithoutHasMileage(mileage)`, `UseRecordOdometerReplacement()`, `ZeroDocumentHash()`. Records and corrections: `RecordNotFound(recordId)`, `CannotCorrectCorrection(recordId)`, `CorrectionTargetMismatch(recordId)`, `NotOriginalSubmitter(recordId, submitter)`. Flags: `FlagNotFound(flagId)`, `ZeroEvidenceHash()`, `DuplicateOpenFlag(recordId, reason)`, `InvalidResolution()`, `ZeroNoteHash()`, `FlagAlreadyResolved(flagId)`. Admin checks and pausing use OpenZeppelin's `AccessControlUnauthorizedAccount` and `EnforcedPause`.

### How each rule is enforced

| Rule      | Enforcement                                                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1       | `onlyActiveOrganisation`: registry entry active, `organisation.role == requiredRole`, and `hasRole`                                                              |
| AC2       | `requiredRole(recordType)` passed to the modifier                                                                                                                |
| AC3       | `onlyActiveOrganisation(CHECKER_ROLE / REVIEWER_ROLE)` on `raiseFlag` / `resolveFlag`                                                                            |
| AC4       | `onlyRole(DEFAULT_ADMIN_ROLE)` on register, deactivate, pause, unpause                                                                                           |
| AC5       | Deactivation sets `active = false` and revokes the role; records are never touched                                                                               |
| V1–V3     | Checks in `_validateRecordInput`                                                                                                                                 |
| V4        | `submitRecord` reverts for `OdometerReplacement`; `recordOdometerReplacement` requires a document hash                                                           |
| M1        | No mileage check ever reverts                                                                                                                                    |
| M2 / M3   | `_applyMileageRules`: if `eventTime >= lastEventTime`, update state, and if mileage < `lastMileage` raise a flag with `raisedBy = address(this)`; otherwise skip |
| M4        | `recordOdometerReplacement` increments the epoch, stores the new reading, resets state, emits `OdometerReplaced`; never runs M2                                  |
| C-1       | Correction target exists, is not a correction, matches vehicle and type, and was submitted by the caller                                                         |
| C-2       | Correction is a new record; it copies the original's epoch                                                                                                       |
| C-3 / C-4 | If the original is `lastMileageRecordId`, only `lastMileage` changes; corrections never run M2                                                                   |
| F1        | Resolution fields written once; a second resolve reverts; no delete function                                                                                     |
| F2        | `Resolution.None` reverts                                                                                                                                        |
| F3        | `openFlagExists[recordId][reason]`                                                                                                                               |
| F4        | Non-zero evidence and note hashes; record must exist                                                                                                             |
| G1        | Every state change emits its event; OpenZeppelin emits role and pause events                                                                                     |
| G2        | `whenNotPaused` on submit, replace, raise, resolve; views unaffected                                                                                             |
| G3        | No such functions; tests check the full list of external functions and that ETH transfers revert                                                                 |
| G4        | No loops in state-changing functions; a test checks gas does not grow with history length                                                                        |
