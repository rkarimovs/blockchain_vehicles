# ADR-0003: Record type → role mapping lives in Solidity

Status: accepted (6 December 2026)

## Context

CLAUDE.md originally placed the record type → role mapping only in `packages/shared`. Rules AC1 and AC2 require the contract itself to enforce which role may submit which record type, so the contract needs the mapping too.

## Decision

The contract is the source of truth. It exposes `requiredRole(RecordType) view returns (bytes32)`. `packages/shared` holds a TypeScript mirror for the UI and the baseline, and a vitest test calls the ABI-derived mapping against a deployed contract (or compares against the exported ABI constants) so the two cannot drift.

## Alternatives

- Mapping only in TypeScript: the contract could not enforce AC2.
- Mapping duplicated without a test: drift would go unnoticed.

## Consequences

- One rule, one source, one test. Adding a record type means changing the contract first, then the mirror; the test fails until both match.
