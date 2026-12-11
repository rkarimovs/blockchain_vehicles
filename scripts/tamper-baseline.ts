// Shows what an operator can do to each system's stored history (SPEC.md §10): a rolled-back
// reading is rewritten and its flag hidden. Prints what readers see before and after, and which
// independent traces survive. Uses a throwaway database and a fresh deployment.
// The ledger half needs Anvil (anvil_setStorageAt); on the local Besu network only the baseline
// half runs (see compare/network.ts).
// Usage: pnpm tamper (SPEC.md §6.5; needs a local chain and pnpm contracts:build)
import { openContentStore } from "@vlh/shared";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectLocalChain } from "./chain.ts";
import { ledgerNetwork } from "./compare/network.ts";
import {
  DATA_PATHS,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
} from "./config.ts";
import { tamperWithBaseline } from "./tamper/baselineTamper.ts";
import type { TamperResult } from "./tamper/common.ts";
import { tamperWithLedger } from "./tamper/ledgerTamper.ts";

/** Runs the demonstrations the network allows (both on Anvil) in a temporary directory. */
export async function runTamperDemonstrations(): Promise<TamperResult[]> {
  const chainConfig = readChainConfig();
  const chain = await connectLocalChain(chainConfig);
  const shared = {
    organisations: readDevOrganisations(),
    store: openContentStore(DATA_PATHS.storeDirectory),
    checkerConfig: readCheckerConfig(),
    consortiumIdKey: readConsortiumIdKey(),
  };
  const directory = mkdtempSync(join(tmpdir(), "vlh-tamper-"));
  try {
    const baseline = await tamperWithBaseline({
      ...shared,
      network: chainConfig,
      databasePath: join(directory, "baseline.sqlite"),
    });
    if (!ledgerNetwork(chainConfig.chainId).canRewriteStorage) return [baseline];
    const ledger = await tamperWithLedger({
      rpcUrl: chainConfig.rpcUrl,
      shared: { ...shared, chain },
      checkerStatePath: join(directory, "checker-state.json"),
    });
    return [baseline, ledger];
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function describe(view: TamperResult["before"]): string {
  const flags = view.flags.length === 0 ? "no flags" : view.flags.join(", ");
  return `${view.mileage?.toLocaleString("en-GB") ?? "no"} km, ${flags}`;
}

if (import.meta.main) {
  const results = await runTamperDemonstrations();
  if (!results.some((result) => result.system === "ledger")) {
    console.log(
      "Ledger half skipped: this node cannot rewrite contract storage (run it on Anvil).",
    );
  }
  for (const result of results) {
    console.log(`\n${result.system}`);
    console.log(`  before: ${describe(result.before)}`);
    for (const step of result.operatorSteps) console.log(`  operator: ${step}`);
    console.log(`  after:  ${describe(result.after)}`);
    console.log(
      result.detected
        ? `  detectable: ${result.evidence.join("; ")}`
        : "  detectable: no trace left inside the system",
    );
  }
}
