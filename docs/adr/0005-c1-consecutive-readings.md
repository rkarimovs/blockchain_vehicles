# ADR-0005: Checker rule C1 compares consecutive readings only

Status: accepted (6 December 2026)

## Context

C1 as first written flagged "any reading lower than an earlier reading". After one rollback from 120,000 to 80,000 km, every later honest reading below 120,000 (85,000, 90,000, …) would be flagged, burying the real evidence under noise and loading the review queue.

## Decision

C1 compares each mileage reading with the previous mileage reading in `eventTime` order, within the same derived epoch, using effective values, and flags only that record. The cross-border badge uses the same pair of readings. A backfilled higher reading may flag an existing later record, which is intended.

## Alternatives

- Compare with the maximum earlier reading: catches every reading below the peak, which is the noise problem above.
- Compare with the on-chain `VehicleState` only: misses backfilled records (M3).

## Consequences

- One flag per decrease, on the record where the drop happened, which matches what the contract does on-chain (M2).
- C1 and M2 agree for in-order readings, so the checker's "do not re-raise" rule avoids duplicates.
