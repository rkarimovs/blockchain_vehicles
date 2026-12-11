// The parts of the comparison that are judgement, not measurement (SPEC.md §10): setup steps and
// the trust and governance table. Written as data so the report and the paper stay in step.

/** One setup step and the command (or "not needed") on each system. */
export interface SetupStep {
  step: string;
  ledger: string;
  baseline: string;
}

/** Steps from a fresh checkout with dependencies installed and .env copied. */
export const SETUP_STEPS: readonly SetupStep[] = [
  { step: "Start the network", ledger: "`docker compose up -d anvil`", baseline: "not needed" },
  { step: "Compile", ledger: "`pnpm contracts:build`", baseline: "not needed" },
  { step: "Deploy", ledger: "`pnpm contracts:deploy:local`", baseline: "not needed" },
  {
    step: "Register organisations",
    ledger: "`pnpm seed` (one transaction per organisation)",
    baseline: "`pnpm baseline` (first start registers them and writes API keys)",
  },
  {
    step: "Start the checker",
    ledger: "`pnpm checker`",
    baseline: "not needed (runs inside each write)",
  },
  {
    step: "Start the web app",
    ledger: "`pnpm web`",
    baseline: "not needed (no web app for the baseline)",
  },
];

/** One row of the qualitative table. */
export interface QualitativeRow {
  aspect: string;
  ledger: string;
  baseline: string;
}

/** Trust assumptions and governance effort. */
export const QUALITATIVE_ROWS: readonly QualitativeRow[] = [
  {
    aspect: "Who must be trusted not to alter or delete records",
    ledger:
      "No single party once several organisations run nodes: the contract has no edit or delete function, and changing a node's state leaves the transaction history contradicting it. In this prototype one Anvil node runs everything, so its operator could rewrite its state (see section 6).",
    baseline:
      "The database operator, and anyone with the server's credentials or backups. The audit log is in the same database and can be edited too.",
  },
  {
    aspect: "Who must be trusted for what a record says",
    ledger:
      "The submitting organisation: records are reported by it. Flags point out inconsistencies; they do not establish the truth.",
    baseline: "The same.",
  },
  {
    aspect: "Attribution",
    ledger: "Every write is signed with the organisation's own key and is publicly attributable.",
    baseline:
      "An API key identifies the organisation, but the operator can insert rows under any name.",
  },
  {
    aspect: "Onboarding and removal",
    ledger:
      "Admin registers or deactivates an organisation with a transaction; the change is a public event. A real consortium would put the admin role behind a multisig.",
    baseline:
      "Admin call issues or stops honouring an API key; the operator can also change the tables directly, without a trace.",
  },
  {
    aspect: "Key management",
    ledger:
      "Each organisation keeps a private key (wallet or HSM). A lost key means registering a new account.",
    baseline: "API keys; the server stores only their hashes. Rotation is an operator task.",
  },
  {
    aspect: "Operations",
    ledger:
      "Each member (or each validator) runs a node, plus the checker and the web app. Contract code cannot be changed after deployment.",
    baseline:
      "One server and database, plus backups. Code and data can be changed at any time by the operator.",
  },
  {
    aspect: "Running cost",
    ledger:
      "Zero gas price on a private network; the gas figures in section 3 are the proxy if a public network is chosen. Storage is replicated on every node.",
    baseline: "One server; storage held once.",
  },
  {
    aspect: "Privacy",
    ledger:
      "No personal data on-chain; vehicles appear as keyed hashes. All ledger data is visible to every member.",
    baseline: "The same data model; visibility is whatever the operator allows.",
  },
];
