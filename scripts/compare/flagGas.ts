// Gas for flags on the ledger (SPEC.md §10): raising and resolving a flag, and the extra cost of
// a submission that triggers the on-chain decrease rule (M2) over one that does not.
import { FLAG_REASONS, resolveFlagCall, sendContractCall, type ContractCall } from "@vlh/shared";
import type { TransactionReceipt } from "viem";
import { accountIndexOf } from "../scenarios/backend.ts";
import { connectedCarReading, service } from "../scenarios/builders.ts";
import { ledgerContext, type DeploymentSetup } from "../scenarios/environment.ts";
import { runScenario } from "../scenarios/executor.ts";
import type { Scenario } from "../scenarios/types.ts";

/** Gas used by each flag operation. */
export interface FlagGas {
  /** A service record whose reading rises: no flag. */
  plainSubmission: bigint;
  /** The same submission with a lower reading: the contract raises MileageDecrease (M2). */
  decreaseSubmission: bigint;
  /** raiseFlag by the checker. */
  raiseFlag: bigint;
  /** resolveFlag by the review desk. */
  resolveFlag: bigint;
}

function pair(id: string, vin: string, secondMileage: number): Scenario {
  return {
    id,
    title: id,
    vin,
    steps: [
      connectedCarReading("reading", "2021-01-01", 120_000),
      service("second", "garageLv", "2021-02-01", secondMileage),
    ],
    expectedFlags: [],
  };
}

/** Measures flag gas on the fresh deployment in `setup`. */
export async function measureFlagGas(setup: DeploymentSetup): Promise<FlagGas> {
  const receipts: { label: string; receipt: TransactionReceipt }[] = [];
  const context = ledgerContext(setup, (label, receipt) => receipts.push({ label, receipt }));
  // Both second submissions are the second record of their vehicle, so only M2 differs.
  const lastGas = () => receipts.at(-1)?.receipt.gasUsed ?? 0n;
  const plain = await runScenario(pair("G1", "ZZZDEMGAS10000001", 130_000), context);
  const plainSubmission = lastGas();
  await runScenario(pair("G2", "ZZZDEMGAS20000002", 60_000), context);
  const decreaseSubmission = lastGas();

  const { chain, organisations, contractAddress, store } = setup;
  const send = (actor: string, call: ContractCall) =>
    sendContractCall(
      chain.publicClient,
      chain.walletFor(accountIndexOf(organisations, actor)),
      contractAddress,
      call,
    );
  const recordId = plain.recordIds.get("second") ?? 0;
  const raised = await send("checker", {
    functionName: "raiseFlag",
    args: [BigInt(recordId), FLAG_REASONS.indexOf("Other"), store.putJson({ evidence: "gas" })],
  });
  const flagId = (await context.backend.readHistory(plain.vehicleId)).flags.at(-1)?.flagId ?? 0;
  const resolved = await send(
    "reviewer",
    resolveFlagCall(flagId, "Dismissed", store.putJson({ note: "Gas measurement." })),
  );
  return {
    plainSubmission,
    decreaseSubmission,
    raiseFlag: raised.gasUsed,
    resolveFlag: resolved.gasUsed,
  };
}
