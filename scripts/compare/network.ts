// The two local networks the comparison can run on, and what the report says about each. Anvil
// is one node that mines each transaction at once; the Besu network is four validators that agree
// on a block every second (ADR-0008). Each gets its own report, so both can be cited.
import { ANVIL_CHAIN_ID, LOCAL_BESU_CHAIN_ID } from "@vlh/shared";
import { join } from "node:path";
import { REPOSITORY_ROOT } from "../config.ts";

/** How the ledger ran, for the report's wording and file name. */
export interface LedgerNetwork {
  /** Completes "the VehicleHistory contract on …". */
  description: string;
  /** What the ledger's latency figures mean on this network. */
  latencyNote: string;
  reportPath: string;
  /** Whether the node lets an operator rewrite contract storage (Anvil's anvil_setStorageAt). */
  canRewriteStorage: boolean;
}

const ANVIL: LedgerNetwork = {
  description: "a single local Anvil node with instant mining",
  latencyNote:
    "The ledger runs on one local Anvil node that mines each transaction at once; a real network adds block time and consensus, so these ledger numbers understate it.",
  reportPath: join(REPOSITORY_ROOT, "docs/comparison.md"),
  canRewriteStorage: true,
};

const BESU: LedgerNetwork = {
  description: "a local network of four Besu validators (QBFT consensus, one block per second)",
  latencyNote:
    "The ledger runs on four Besu validators that agree on a block every second, so each write waits for the next block; the numbers include that consensus round. All four run on one computer, so network delay between members is not included.",
  reportPath: join(REPOSITORY_ROOT, "docs/comparison-besu.md"),
  canRewriteStorage: false,
};

/** The network for `chainId`; throws on any chain the comparison does not know. */
export function ledgerNetwork(chainId: number): LedgerNetwork {
  if (chainId === ANVIL_CHAIN_ID) return ANVIL;
  if (chainId === LOCAL_BESU_CHAIN_ID) return BESU;
  throw new Error(
    `The comparison runs on Anvil (${ANVIL_CHAIN_ID}) or the local Besu network (${LOCAL_BESU_CHAIN_ID}), not chain ${chainId}.`,
  );
}
