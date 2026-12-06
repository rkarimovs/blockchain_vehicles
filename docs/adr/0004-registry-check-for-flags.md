# ADR-0004: Raising and resolving flags require the registry check

Status: accepted (6 December 2026)

## Context

AC1 requires submitters to be registered and active in the organisation registry as well as hold the role, so that a bare `grantRole` is not enough. As first written, AC3 checked only the role for `raiseFlag` and `resolveFlag`, leaving the same hole for the checker and reviewer.

## Decision

`raiseFlag` and `resolveFlag` apply the same check as AC1: the caller must be registered, active and hold `CHECKER_ROLE` or `REVIEWER_ROLE` respectively. AC3 in SPEC.md says so.

## Alternatives

- Role-only check (original AC3): simpler, but an admin could hand out flag powers without a registry entry, so the history page could not name who raised or resolved a flag.

## Consequences

- Every actor that changes state appears in the registry with a name and country.
- The checker and reviewer accounts must be registered in the seed script, like every other organisation.
