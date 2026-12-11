# PROGRESS

Last updated: 6 December 2026.

## Status

| Phase        | State                             |
| ------------ | --------------------------------- |
| 1 Foundation | Done, branch `phase-1-foundation` |
| 2 Contract   | Next                              |
| Gate A       | Not reached                       |

## Done

- Repository: initial commit on `main`; spec resolutions from the pre-build review applied to SPEC.md 1.1 and CLAUDE.md.
- ADRs 0001–0006 in `docs/adr/`.
- pnpm workspace (`packages/shared`, `scripts`), strict TypeScript 6.0.3, ESLint, Prettier.
- `packages/shared`: VIN normalisation, vehicle ID (HMAC-SHA256), canonical JSON hashing, detail schemas and code lists, with vitest tests using fixed vectors computed independently (Python `hmac`, `cast keccak`).
- `scripts/vehicle-id.ts` runs with plain `node` and imports `@vlh/shared`, proving type stripping works across workspace packages.
- Foundry project in `contracts/` with forge-std v1.17.0 and OpenZeppelin Contracts v5.6.1 as submodules; fuzz runs set to 1,000 with a fixed seed.
- Docker Compose `anvil` service, `.env.example`, GitHub Actions CI.

## In progress

- Nothing.

## Next

- Phase 2: `VehicleHistory.sol`, Foundry tests including fuzz tests, gas report, deploy script, ABI export.

## Open questions for the humans (SPEC.md §13)

1. Deployment network: private Besu or Arbitrum Sepolia, and whether to deploy at all before the deadline.
2. Who acts as the reviewer in reality, and who is liable for a wrong record or a wrong resolution.
3. Who holds the consortium ID key in a real deployment.
4. Whether the course expects the stack document in a particular format.

## Issues

- `gh` (GitHub CLI) is not installed, so pull requests cannot be opened from here. Phase branches are pushed; the humans open the PRs.
- CI does not run `pnpm scenarios` yet; the scenario runner arrives in Phase 5.

## Deviations from the spec

- CLAUDE.md and SPEC.md are excluded from Prettier, which would pad every table and bury real changes in the diff.
