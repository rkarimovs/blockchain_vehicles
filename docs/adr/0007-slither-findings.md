# ADR-0007: Slither findings on VehicleHistory

Status: accepted (6 December 2026)

## Context

CLAUDE.md asks us to run Slither and fix each finding or record why it does not apply. Slither 0.11.6 (102 detectors, dependencies excluded) reported five results on `VehicleHistory.sol`, all from two detectors.

## Decision

No code change. Each result is a false positive or the intended rule V2:

| Detector             | Location                                                                   | Why it does not apply                                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `incorrect-equality` | `_submitCorrection`: `state.lastMileageRecordId == originalId`             | Compares two record IDs. The detector targets balances that an attacker can nudge; an ID cannot be nudged.                                                           |
| `timestamp`          | `_submitCorrection`: vehicle, type and record ID comparisons               | Slither taints the whole `Record` struct because one field, `submittedAt`, holds `block.timestamp`. None of these comparisons reads that field.                      |
| `timestamp`          | `_applyMileageRules`: `eventTime < lastEventTime`, `mileage < lastMileage` | `eventTime` is supplied by the submitter, not `block.timestamp`; the taint comes from the same struct.                                                               |
| `timestamp`          | `_validateRecordInput`: `eventTime > latestAllowed`                        | This is rule V2, the one intended logic use of `block.timestamp`. A validator can shift the timestamp by seconds, which does not matter against a one-day allowance. |
| `timestamp`          | `_recordExists`: `recordId <= recordCount`                                 | Compares IDs; no timestamp is involved.                                                                                                                              |

## Alternatives

- Suppress the detectors with inline comments: hides the reasoning from the reader of the contract, so we keep it here instead.

## Consequences

- Re-run Slither after any contract change; a new finding needs a fix or a new row here.
- Slither is not in CI: it is installed with pip, outside the pinned Node and Foundry toolchain.
