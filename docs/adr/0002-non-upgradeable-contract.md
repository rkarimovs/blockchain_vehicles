# ADR-0002: Non-upgradeable contract

Status: accepted (6 December 2026)

## Context

The project's claim is that nobody, not even the admin, can quietly change or delete a record. An upgradeable proxy lets whoever controls the upgrade key replace the contract's logic, including the rules that protect records.

## Decision

Deploy `VehicleHistory` directly, with no proxy pattern, no `delegatecall` and no `selfdestruct`. A new version is a new deployment at a new address; the old contract and its records stay readable.

## Alternatives

- UUPS or transparent proxy (OpenZeppelin): easier bug fixes, but the admin could change the rules after the fact, which undermines the tamper-evidence claim.
- Proxy with a timelock or multisig upgrade: reduces the risk but adds governance machinery that a one-week prototype cannot justify.

## Consequences

- A bug in the deployed contract cannot be patched in place. Migrating to a new version means pointing the off-chain components at the new address; history from the old contract can be read alongside it.
- The tamper-evidence argument in the paper is simple to state and to verify from the source.
