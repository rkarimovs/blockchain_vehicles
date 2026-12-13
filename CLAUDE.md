# CLAUDE.md

Project: **Verifiable vehicle lifecycle history**, a permissioned blockchain prototype.
Course DatZM029 "Blockchain for Business", University of Latvia. Group 1, five students.
Deadline: working prototype by **Sunday 13 December 2026** at the latest.

**Read `SPEC.md` before doing any work.** It is the source of truth for scope, data model, contract rules, scenarios and the phase plan. `PROGRESS.md` records what is done, what is next and open issues; create it in Phase 1 and keep it current.

## What we are building

Authorised organisations record events in a vehicle's life on a shared ledger:

- **Manufacturers** submit readings from connected cars.
- **Garages** submit service records and odometer replacements.
- **Inspection centres** submit inspection readings.
- **Insurers** submit accident records.
- **Vehicle registers** (one per country) submit ownership transfers.

Each record is signed by its source. Mileage that goes backwards is flagged on-chain; an off-chain checker applies further rules and flags conflicts. Owners and buyers see the full history with every record's source and any flags. We also build the same features on a plain shared database, to compare the two honestly.

## Design rules (do not break these)

1. **Provenance, not truth.** The ledger proves who reported what and when. It cannot prove a reading is correct. Never claim otherwise in code comments, UI text or docs. Say "reported by", never "verified".
2. **Accept and flag.** Never reject a record because its mileage looks wrong; store it and raise a flag. Reject only unauthorised or malformed submissions. A suspicious record is evidence and must stay visible.
3. **Append-only.** No contract function edits or deletes a record or a flag. A correction is a new record that references the original; resolving a flag adds a resolution, it does not remove the flag.
4. **Not upgradeable.** No proxy pattern. An upgradeable contract would let the admin change the rules after the fact, which undermines the tamper-evidence claim. A new version is a new deployment.
5. **No personal data on-chain.**
   - Never put a VIN, plate number, name, address or owner on-chain.
   - Vehicles are identified by a keyed hash derived server-side (SPEC.md §4.1).
   - Details and documents live off-chain; only their hashes go on-chain.
6. **No tokens, no coins, no value transfers.** Contracts are not payable. Payments, if any, are settled off-chain. This keeps the EU crypto-asset rules (MiCA) out of scope.
7. **EVM-portable.** Standard Solidity only, no chain-specific features. The deployment network (private Besu or Arbitrum Sepolia) is decided later; everything runs on a local Anvil chain first.
8. **Data Act basics.** Role-based access control, an admin pause (safe interruption) and an event for every state change (auditability).
9. **Machines detect, people decide.** Automate rule-based detection. Resolving a flag (fraud, replaced odometer, typo, unit mix-up) is a human reviewer's action.
10. **One hashing implementation.** Canonical JSON, hashing and the vehicle ID live in `packages/shared`, and every component uses that package.
11. **Synthetic data only.** No real VINs, companies or people.

## Stack

| Area | Tools |
| --- | --- |
| Contracts | Solidity, Foundry (forge, anvil, cast), OpenZeppelin Contracts (AccessControl, Pausable) |
| TypeScript | Node LTS, pnpm workspaces, TypeScript strict mode, viem, zod, canonicalize (RFC 8785), vitest |
| Web | Next.js (App Router), viem, Tailwind CSS; wagmi only if a browser wallet is added later |
| Baseline | Fastify, SQLite (better-sqlite3) |
| Infrastructure | Docker Compose, GitHub Actions |
| Quality | ESLint (typescript-eslint), Prettier, forge fmt, Slither (if it installs cleanly) |

Supporting packages (approved 6 December 2026):

| Package | Reason |
| --- | --- |
| typescript, @types/node | Compiler for typechecking; Node API types |
| @eslint/js | ESLint's base recommended rules, used by the typescript-eslint flat config |
| react, react-dom | Required peers of Next.js |
| @tailwindcss/postcss, postcss | Tailwind CSS 4 integration with Next.js; both are required by Tailwind's Next.js setup guide |
| vite | Required peer dependency of vitest 5 |
| server-only | Makes a Next.js build fail if a server module (secrets, file store) is imported from client code |
| @types/react, @types/react-dom | Type definitions for React, used by the Next.js app |
| forge-std, OpenZeppelin Contracts | Installed with `forge install` as git submodules pinned to tags |
| @types/better-sqlite3 | Type definitions for better-sqlite3, used by the baseline service |
| flag-icons | Country flags (SVG, MIT) next to organisations in the web app; pinned to 7.6.0, added on 11 December 2026 with the group's approval |

TypeScript scripts run with Node's built-in type stripping (`node script.ts`), so no `tsx`. TypeScript is pinned to 6.0.x because typescript-eslint 8.74 supports only versions below 6.1.

Check the current stable versions when you set up the project, then pin them. Do not rely on remembered version numbers.

## Repository layout

```
contracts/          Foundry project: src/, test/, script/
packages/shared/    types, zod schemas, canonical JSON + hashing, vehicle ID, checker rules, ABI + addresses
services/checker/   consistency checker (library + CLI loop)
services/baseline/  shared-database version of the same features
scripts/            deploy helpers, seed, scenarios, comparison, tamper demo
web/                Next.js app, incl. API routes for the document store and local signing
config/             orgs.dev.json (dev accounts), checker.json (thresholds)
data/               runtime data (git-ignored): store/, checker-state.json, baseline.sqlite
docs/               architecture.md, adr/, scenarios.md, comparison.md, stack.md, demo.md, diagrams/
```

## Commands

Phase 1 creates these. Update this section whenever a command changes.

Commands marked (later) do not exist yet. To run a command on the Besu network instead of Anvil, set `RPC_URL=http://127.0.0.1:8546 CHAIN_ID=1337` (in `.env` or before the command).

```
git submodule update --init         # contracts/lib (forge-std, OpenZeppelin)
pnpm install
cp .env.example .env                # local defaults
docker compose up -d anvil          # local chain, 20 accounts
docker compose --profile besu up -d # optional: four local Besu validators, RPC on 127.0.0.1:8546-8549 (ADR-0008)
pnpm besu:status                    # do the running Besu validators agree? (height, peers, block hash, state root)
pnpm contracts:build                # forge build
pnpm contracts:test                 # forge test (incl. fuzz)
pnpm contracts:deploy:local         # deploy + write ABI and addresses to packages/shared
pnpm contracts:export-abi           # regenerate the ABI module from the build, without deploying
pnpm vehicle-id <VIN>               # print the keyed vehicle ID (reads CONSORTIUM_ID_KEY from .env)
pnpm format:check                   # Prettier + forge fmt --check (pnpm format to fix)
pnpm seed                           # on a fresh deploy: register orgs, load demo vehicles, check flags
pnpm checker                        # run the consistency checker loop
pnpm web                            # Next.js dev server on http://localhost:3000 (needs a seeded deploy)
pnpm baseline                       # shared-database service on 127.0.0.1:4000 (first start writes data/baseline-keys.json)
pnpm seed:baseline                  # with the baseline running: load the demo vehicles into it, check flags
pnpm seed:fleet                     # after seed, with the checker stopped: load 30 generated test vehicles (--baseline: into the baseline)
pnpm scenarios                      # run all scenarios on fresh deployments, write docs/scenarios.md
pnpm tamper                         # operator tampering demo on the baseline and the ledger (ledger half needs Anvil)
pnpm compare                        # ledger vs database: docs/comparison.md on Anvil, docs/comparison-besu.md on Besu (needs forge)
pnpm test && pnpm lint && pnpm typecheck    # unit tests need pnpm contracts:build first
pnpm test:integration               # needs Anvil running
```

## Working agreement

- **Work through the phases in order** as SPEC.md §8 lays out, without pausing between them. At the end of each phase:
  1. Run all tests.
  2. Commit, and open a pull request if a GitHub remote exists.
  3. Update PROGRESS.md.
- **Stop at the three review gates** in SPEC.md §8 (after the contract, after the scenarios, at the end). Summarise what was built, list deviations from the spec and any exceptions to the coding standards, say what the humans should check, and wait for confirmation.
- **Ask first** before you:
  - add a dependency not listed above;
  - change the data model, a contract function's meaning or a record type;
  - choose or deploy to any network other than local Anvil or the local Besu network (ADR-0008);
  - touch anything involving real private keys.
- **Tests.** Write contract tests with the contract code. Every rule in SPEC.md §5 needs at least one test that names the rule ID. Use Foundry fuzz tests for the mileage rules and access control. Use vitest for checker rules, hashing and schemas.
- **Commits.** Small commits with conventional messages (`feat(contracts): …`, `test(checker): …`). The course grades the GitHub history, so keep commits meaningful.
- **Decisions.** Record decisions in `docs/adr/NNNN-title.md`: context, decision, alternatives, consequences. Half a page or less each.
- **When the spec is unclear,** ask rather than guess. If the spec is wrong, say so and propose a fix.
- **When the deadline is at risk,** say so early and propose what to cut. SPEC.md §2 says what is must-have and what is stretch.

## Coding standards

Five students must present and defend every part of this code, so it has to be simple enough to explain line by line. When rules below pull against each other, readability wins.

### Simplicity and readability

- Build the simplest design that meets the spec. Add an abstraction, a generic helper or a configuration option only when a second real use exists.
- A function does one thing. Split it when it grows past about 40 lines or needs comments to separate its parts. Keep files under about 300 lines.
- Name things in the domain terms SPEC.md uses (record, flag, epoch, effective value, submitter). No abbreviations except VIN and ID.
- No magic numbers or strings: checker thresholds go in `config/checker.json`, protocol limits become named constants.
- Comments explain *why*, not *what*. Every external or public contract function and event has NatSpec; every export from `packages/shared` has a TSDoc line.
- No dead code, commented-out code or unused exports. A TODO needs a matching entry in PROGRESS.md.

### No repetition

- Each fact has one source of truth:
  - Record types, roles, flag reasons, resolutions and the record type → role mapping (the contract's `requiredRole(RecordType)` view) are defined in Solidity. Their TypeScript mirrors live only in `packages/shared`, with a test that checks they match the ABI.
  - Detail schemas, hashing, vehicle ID, epoch derivation and checker rules live only in `packages/shared`.
  - Each app reads its configuration (RPC URL, chain ID, contract address) in one module.
- Before writing a helper, look for an existing one. When a second copy of some logic would appear in web, checker, baseline or scripts, move it to `packages/shared` instead.
- Do not merge code that only looks alike. Two pieces that change for different reasons stay separate.

### Types and errors

- TypeScript strict mode. No `any`, no non-null `!`, no `@ts-ignore` or `@ts-expect-error` without a comment saying why.
- Validate with zod at every boundary: HTTP input, config files, store reads, and chain data decoded into domain types. Inside the boundary, trust the types.
- Never swallow an error. Handle it or rethrow it with context.
- Users see a plain message saying what went wrong and what to do; logs get the detail. Never send a stack trace or a raw revert string to the client.
- Solidity reverts use custom errors with useful parameters, not strings.

### Secure coding: contracts

- Pin the compiler version (no floating `^`) and declare visibility on every function and state variable.
- Every state-changing function follows the same order: access check (modifier), input validation, state changes, events.
- Use OpenZeppelin for access control and pausing; do not hand-roll either.
- No `tx.origin`, `delegatecall`, `selfdestruct`, inline assembly, external calls or payable functions. No `unchecked` block unless a comment justifies it and a test covers it.
- No unbounded loops in state-changing functions.
- Record `block.timestamp` in every `*At` field (`submittedAt`, `raisedAt`, `resolvedAt`, `registeredAt`); use it in logic only for the future-time check (rule V2).
- Run Slither if it installs cleanly. Fix each finding, or record in an ADR why it does not apply.

### Secure coding: TypeScript, web and services

- **Secrets.**
  - Read secrets only from environment variables, in server-only modules (`import "server-only"` in Next.js).
  - Never put a secret in a `NEXT_PUBLIC_*` variable, the client bundle, a log, an error message or git. Commit only `.env.example`.
- **Dev keys.** Load Anvil's dev keys only when `NETWORK_MODE=local` and the chain is a local one: 31337 (Anvil) or 1337 (the local Besu network, ADR-0008). On any other network the signing routes refuse to run and login is not offered (ADR-0009).
- **SQL.** Prepared statements with parameters only. Never build SQL by string concatenation.
- **File store.**
  - Check that a hash matches `^0x[0-9a-f]{64}$` before turning it into a path, and never use any other user input in a path.
  - Limit upload size (10 MB) and accepted file types.
- **API keys (baseline).** Store only their hashes and compare with `crypto.timingSafeEqual`.
- **Dangerous constructs.** No `eval`, `new Function`, dynamic `require` or `dangerouslySetInnerHTML`.
- **Logs.** No VINs, personal data, keys or document contents. Log vehicle IDs (keyed hashes) instead.
- **Dependencies.** Only those in the Stack table, with the lockfile committed. `pnpm audit` runs in CI; fix high-severity findings or record why not in PROGRESS.md.

### Formatting and checks

- Format with `forge fmt` and Prettier; lint with ESLint (typescript-eslint recommended rules).
- CI runs, and must pass: format check, lint, typecheck, unit tests, contract tests, `pnpm audit`, the scenarios and the comparison.

### Tests

- Test behaviour, not implementation. One behaviour per test, named after it, with the rule ID where there is one.
- Arrange, act, assert. No shared mutable state between tests. Keep tests deterministic: fixed timestamps, and a recorded seed for any fuzz failure.
- Use Anvil for integration tests rather than mocking the chain.

## Definition of done (whole project)

- `docker compose up -d anvil` plus the documented commands give a working local demo.
- All scenarios in SPEC.md §9 pass, and `docs/scenarios.md` shows the results.
- `docs/comparison.md` compares the ledger and the database with measured numbers.
- `docs/architecture.md`, `docs/stack.md`, `docs/demo.md`, the ADRs and the diagrams in `docs/diagrams/` match the code.
- CI is green.
