# PROGRESS

Last updated: 6 December 2026.

## Status

| Phase        | State                                                 |
| ------------ | ----------------------------------------------------- |
| 1 Foundation | Done, branch `phase-1-foundation` (pushed, no PR yet) |
| 2 Contract   | Done, branch `phase-2-contract` (pushed, no PR yet)   |
| Gate A       | Waiting for the humans' contract review               |
| 3 Off-chain  | Not started; waits for Gate A                         |

## Done

- Repository: initial commit on `main`; spec resolutions from the pre-build review applied to SPEC.md 1.1 and CLAUDE.md.
- ADRs 0001–0007 in `docs/adr/`.
- pnpm workspace (`packages/shared`, `scripts`), strict TypeScript 6.0.3, ESLint, Prettier.
- `packages/shared`: VIN normalisation, vehicle ID (HMAC-SHA256), canonical JSON hashing, detail schemas and code lists, contract mirrors (enums, roles, record type → role), guarded dev accounts, generated ABI and deployment address. Unit tests use fixed vectors computed independently (Python `hmac`, `cast keccak`); mirror tests compare with the Foundry AST and ABI; an integration test compares with a contract deployed on Anvil.
- `scripts/`: `vehicle-id.ts`, `deploy-local.ts`, `export-abi.ts`; all run with plain `node` (type stripping).
- Foundry project in `contracts/` with forge-std v1.17.0 and OpenZeppelin Contracts v5.6.1 as submodules; fuzz runs 1,000 with a fixed seed.
- `VehicleHistory.sol` and `IVehicleHistory.sol`: all §5 rules. 114 Foundry tests (6 fuzz tests × 1,000 runs), 100% line, statement, branch and function coverage.
- Slither 0.11.6: 5 results, all explained in ADR-0007.
- Docker Compose `anvil` service, `.env.example`, GitHub Actions CI (format, lint, typecheck, contract build and tests, unit tests, Anvil deploy, integration tests, audit).

## In progress

- Nothing.

## Next

- Gate A: the humans review the contract and its tests against SPEC.md §5.
- Then Phase 3: store module and API routes, checker rules C1–C4, checker library and loop, `orgs.dev.json`, scenario step definitions, seed script.

## Open questions for the humans (SPEC.md §13)

1. Deployment network: private Besu or Arbitrum Sepolia, and whether to deploy at all before the deadline.
2. Who acts as the reviewer in reality, and who is liable for a wrong record or a wrong resolution.
3. Who holds the consortium ID key in a real deployment.
4. Whether the course expects the stack document in a particular format.

## Issues

- `gh` (GitHub CLI) is not installed, so pull requests cannot be opened and CI results cannot be read from here. Phase branches are pushed; the humans open the PRs. CI has not yet run on GitHub.
- The workflow triggers on pull requests and pushes to `main`, so pushing a phase branch alone does not run CI.
- CI does not run `pnpm scenarios` yet; the scenario runner arrives in Phase 5.
- Slither is not in CI; it is installed with pip, outside the pinned toolchain (ADR-0007).

## Deviations from the spec and assumptions

- CLAUDE.md and SPEC.md are excluded from Prettier, which would pad every table and bury real changes in the diff.
- Added rule F4 to SPEC.md §5 to give the agreed "smaller defaults" (resolution 3.17) a rule ID.
- `submitRecord` reverts with `MileageWithoutHasMileage` when `hasMileage` is false but `mileage` is not 0. Not in the spec; treated as malformed input (design rule 2). Needs the humans' confirmation.
- Organisation roles accepted by `registerOrganisation` exclude `PAYER_ROLE`; it belongs to the stretch `QueryLedger` contract.
- Dev accounts are derived from Anvil's public default mnemonic (`packages/shared/src/devAccounts.ts`) instead of storing private keys in `config/orgs.dev.json`. Phase 3 will list account indices, names and roles there, not keys.
- `deactivateOrganisation` works while paused, like `registerOrganisation`; the spec only lists submissions and flag changes as paused.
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
