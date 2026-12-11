// Contract calls used by the scenario executor: send and wait, or simulate and expect a revert.
import { vehicleHistoryAbi } from "@vlh/shared";
import {
  BaseError,
  ContractFunctionRevertedError,
  parseEventLogs,
  type Address,
  type ContractFunctionArgs,
  type ContractFunctionName,
  type PublicClient,
  type TransactionReceipt,
} from "viem";
import type { DevWallet } from "../chain.ts";

type Abi = typeof vehicleHistoryAbi;
type WriteName = ContractFunctionName<Abi, "nonpayable">;

/** A call to one of the contract's state-changing functions. */
export interface ContractCall<Name extends WriteName = WriteName> {
  functionName: Name;
  args: ContractFunctionArgs<Abi, "nonpayable", Name>;
}

/** Sends the call from `wallet`, waits for the receipt and fails if the transaction reverted. */
export async function send(
  publicClient: PublicClient,
  wallet: DevWallet,
  contractAddress: Address,
  call: ContractCall,
): Promise<TransactionReceipt> {
  const hash = await wallet.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: call.functionName,
    args: call.args,
  } as Parameters<DevWallet["writeContract"]>[0]);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error(`${call.functionName} transaction ${hash} reverted.`);
  }
  return receipt;
}

/** Simulates the call from `wallet` and returns the custom error name it reverts with. */
export async function revertReason(
  publicClient: PublicClient,
  wallet: DevWallet,
  contractAddress: Address,
  call: ContractCall,
): Promise<string> {
  try {
    await publicClient.simulateContract({
      account: wallet.account,
      address: contractAddress,
      abi: vehicleHistoryAbi,
      functionName: call.functionName,
      args: call.args,
    } as Parameters<PublicClient["simulateContract"]>[0]);
  } catch (error) {
    const reverted =
      error instanceof BaseError
        ? error.walk((cause) => cause instanceof ContractFunctionRevertedError)
        : null;
    if (reverted instanceof ContractFunctionRevertedError && reverted.data !== undefined) {
      return reverted.data.errorName;
    }
    throw error;
  }
  throw new Error(`${call.functionName} was expected to revert but would succeed.`);
}

/** The record ID from a receipt's RecordSubmitted event. */
export function submittedRecordId(receipt: TransactionReceipt): number {
  const [event] = parseEventLogs({
    abi: vehicleHistoryAbi,
    eventName: "RecordSubmitted",
    logs: receipt.logs,
  });
  if (event === undefined) throw new Error("No RecordSubmitted event in the receipt.");
  return Number(event.args.recordId);
}
