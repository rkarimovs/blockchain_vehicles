import {
  createLedgerReader,
  FLAG_REASONS,
  proposeFlags,
  readLogsInRanges,
  vehicleHistoryAbi,
  type CheckerConfig,
  type ContentStore,
  type FlagReasonName,
  type ProposedFlag,
} from "@vlh/shared";
import {
  parseEventLogs,
  type Account,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";
import { readLastProcessedBlock, writeLastProcessedBlock } from "./state.ts";

// Consistency checker (SPEC.md §6.3): processes RecordSubmitted events one at a time in chain
// order, evaluates the vehicle's history as it stood at that record, and raises the flags the
// rules propose. It only flags; reviewers decide.

/** Everything the checker needs; the CLI and the scenario runner build this differently. */
export interface CheckerOptions {
  publicClient: PublicClient;
  /** Signs raiseFlag transactions; its account must be a registered, active checker. */
  walletClient: WalletClient<Transport, Chain, Account>;
  contractAddress: Address;
  deploymentBlock: bigint;
  store: ContentStore;
  config: CheckerConfig;
  /** Path of the block cursor file. */
  statePath: string;
}

/** A flag the checker raised on-chain. */
export interface RaisedFlag {
  flagId: number;
  recordId: number;
  reason: FlagReasonName;
  transactionHash: Hex;
}

/** The checker's public interface. */
export interface Checker {
  /** Processes all events since the cursor and returns the flags raised. Safe to call repeatedly. */
  processNewEvents(): Promise<RaisedFlag[]>;
}

/** Creates a checker for one deployment. */
export function createChecker(options: CheckerOptions): Checker {
  const { publicClient, walletClient, contractAddress, store, config } = options;
  const reader = createLedgerReader(publicClient, contractAddress, options.deploymentBlock);
  const chainId = publicClient.chain?.id;
  if (chainId === undefined)
    throw new Error("The checker's public client has no chain configured.");
  const cursor = { chainId, contractAddress };

  async function raise(proposed: ProposedFlag): Promise<RaisedFlag> {
    // Store the evidence first, so the on-chain hash always points at an existing document.
    const evidenceHash = store.putJson(proposed.evidence);
    const transactionHash = await walletClient.writeContract({
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: "raiseFlag",
      args: [BigInt(proposed.recordId), FLAG_REASONS.indexOf(proposed.reason), evidenceHash],
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: transactionHash });
    const [event] = parseEventLogs({
      abi: vehicleHistoryAbi,
      eventName: "FlagRaised",
      logs: receipt.logs,
    });
    if (receipt.status !== "success" || event === undefined) {
      throw new Error(`raiseFlag on record ${proposed.recordId} failed (${transactionHash}).`);
    }
    return {
      flagId: Number(event.args.flagId),
      recordId: proposed.recordId,
      reason: proposed.reason,
      transactionHash,
    };
  }

  async function processRecord(vehicleId: Hex, recordId: number): Promise<RaisedFlag[]> {
    const history = await reader.readVehicleHistory(vehicleId, recordId);
    const raised: RaisedFlag[] = [];
    for (const proposed of proposeFlags(history, config)) {
      raised.push(await raise(proposed));
    }
    return raised;
  }

  async function processNewEvents(): Promise<RaisedFlag[]> {
    const fromBlock =
      readLastProcessedBlock(options.statePath, cursor, options.deploymentBlock) + 1n;
    // cacheTime 0: viem caches the block number by default, which would hide fresh blocks.
    const toBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
    if (toBlock < fromBlock) return [];

    const events = await readLogsInRanges(fromBlock, toBlock, (range) =>
      publicClient.getContractEvents({
        address: contractAddress,
        abi: vehicleHistoryAbi,
        eventName: "RecordSubmitted",
        ...range,
      }),
    );
    const raised: RaisedFlag[] = [];
    for (const event of events) {
      const { vehicleId, recordId } = event.args;
      if (vehicleId === undefined || recordId === undefined) {
        throw new Error(`Malformed RecordSubmitted event in block ${event.blockNumber}.`);
      }
      raised.push(...(await processRecord(vehicleId, Number(recordId))));
    }
    writeLastProcessedBlock(options.statePath, cursor, toBlock);
    return raised;
  }

  return { processNewEvents };
}
