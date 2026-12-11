# ADR-0001: EVM and Solidity, deployment network decided later

Status: accepted (6 December 2026)

## Context

The consortium needs a shared ledger that no single member controls. The humans chose an EVM platform but have not decided between a private Hyperledger Besu network and Arbitrum Sepolia.

## Decision

Write standard Solidity with no chain-specific features. Develop and test on a local Anvil chain (chain ID 31337). Every component reads its RPC URL, chain ID and contract address from one configuration module, so switching networks is a configuration change.

## Alternatives

- Hyperledger Fabric: permissioned by design, but chaincode in Go or JavaScript is a separate skill set and the course tooling centres on EVM.
- Choosing Besu or Arbitrum now: blocks work on a decision that depends on governance and cost questions still open (SPEC.md §13).

## Consequences

- All tests and demos run without fees or external services.
- A single Anvil node can be rewritten by whoever runs it, so local results show provenance, not tamper resistance. The comparison report must say this.
- Deploying to a real network is a later, separate task that needs the humans' approval.
- ADR-0008 (proposed) adds a local four-validator Besu network next to Anvil.
