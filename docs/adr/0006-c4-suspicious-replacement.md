# ADR-0006: Rule C4 for suspicious odometer replacements

Status: accepted (6 December 2026)

## Context

An odometer replacement legitimately resets the mileage, so the contract never runs M2 on it. That makes a replacement record the obvious way to launder a rollback: claim the old odometer read 90,000 km when the last reading was 150,000 km.

## Decision

Add `SuspiciousReplacement` to `FlagReason`. Checker rule C4: when a replacement's stated old reading (from the `OdometerReplaced` event) is lower than the previous reading in the old epoch, raise `SuspiciousReplacement` on the replacement record. Scenario S13 demonstrates it; S4 (old reading 150,200 after 150,000) must raise nothing.

## Alternatives

- On-chain check in `recordOdometerReplacement`: possible, but backfilled readings could change the "previous reading" later, which only the checker sees. Keeping the contract simple matches the other ordering-dependent rules (C1–C3).
- No rule: leaves the replacement path as an unmonitored loophole.

## Consequences

- One more enum value in the contract and its TypeScript mirror.
- A human reviewer decides whether the replacement was genuine (design rule 9).
