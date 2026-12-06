// Shows what an operator can do to each system's stored history (SPEC.md §10): a rolled-back
// reading is rewritten and its flag hidden. Prints what readers see before and after, and which
// independent traces survive. Uses a throwaway database and a fresh deployment.
// Usage: pnpm tamper (SPEC.md §6.5; needs Anvil and pnpm contracts:build)
import { openContentStore } from "@vlh/shared";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectLocalChain } from "./chain.ts";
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

/** Runs both demonstrations in a temporary directory. */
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
    const ledger = await tamperWithLedger({
      chain,
      rpcUrl: chainConfig.rpcUrl,
      store: shared.store,
      setup: { ...shared, chain, checkerStatePath: join(directory, "checker-state.json") },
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
  for (const result of await runTamperDemonstrations()) {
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
