// Builds and sends VehicleHistory transactions. The web app's signing routes and the scenario
// executor both use these, so a record is always encoded the same way.
import {
  BaseError,
  ContractFunctionRevertedError,
  parseEventLogs,
  type Account,
  type Address,
  type Chain,
  type ContractFunctionArgs,
  type ContractFunctionName,
  type Hex,
  type PublicClient,
  type TransactionReceipt,
  type Transport,
  type WalletClient,
} from "viem";
import { RECORD_TYPES, RESOLUTIONS, type RecordTypeName, type ResolutionName } from "./contract.ts";
import { vehicleHistoryAbi } from "./deployment.ts";

type Abi = typeof vehicleHistoryAbi;
type WriteName = ContractFunctionName<Abi, "nonpayable">;

const ZERO_HASH: Hex = `0x${"0".repeat(64)}`;

/** A wallet client bound to one account, able to sign VehicleHistory transactions. */
export type SigningWallet = WalletClient<Transport, Chain, Account>;

/** A call to one of the contract's state-changing functions. */
export interface ContractCall<Name extends WriteName = WriteName> {
  functionName: Name;
  args: ContractFunctionArgs<Abi, "nonpayable", Name>;
}

/** Input for `submitRecord`; odometer replacements use `odometerReplacementCall`. */
export interface RecordSubmission {
  vehicleId: Hex;
  recordType: Exclude<RecordTypeName, "OdometerReplacement">;
  /** Kilometres, or null when the record type allows no reading and none is given. */
  mileage: number | null;
  /** Unix seconds. */
  eventTime: number;
  detailsHash: Hex;
  documentHash: Hex | null;
  /** ID of the record this one corrects, or 0. */
  correctsRecordId: number;
}

/** Input for `recordOdometerReplacement`. */
export interface OdometerReplacement {
  vehicleId: Hex;
  eventTime: number;
  oldReading: number;
  newReading: number;
  detailsHash: Hex;
  documentHash: Hex;
}

/** The `submitRecord` call for a record. */
export function submitRecordCall(input: RecordSubmission): ContractCall {
  return {
    functionName: "submitRecord",
    args: [
      input.vehicleId,
      RECORD_TYPES.indexOf(input.recordType),
      input.mileage !== null,
      input.mileage ?? 0,
      BigInt(input.eventTime),
      input.detailsHash,
      input.documentHash ?? ZERO_HASH,
      BigInt(input.correctsRecordId),
    ],
  };
}

/** The `recordOdometerReplacement` call for a replacement. */
export function odometerReplacementCall(input: OdometerReplacement): ContractCall {
  return {
    functionName: "recordOdometerReplacement",
    args: [
      input.vehicleId,
      BigInt(input.eventTime),
      input.oldReading,
      input.newReading,
      input.detailsHash,
      input.documentHash,
    ],
  };
}

/** The `resolveFlag` call; the note's hash comes from the content store. */
export function resolveFlagCall(
  flagId: number,
  resolution: ResolutionName,
  noteHash: Hex,
): ContractCall {
  return {
    functionName: "resolveFlag",
    args: [BigInt(flagId), RESOLUTIONS.indexOf(resolution), noteHash],
  };
}

/** Sends the call from `wallet`, waits for the receipt and throws if the transaction reverted. */
export async function sendContractCall(
  publicClient: PublicClient,
  wallet: SigningWallet,
  contractAddress: Address,
  call: ContractCall,
): Promise<TransactionReceipt> {
  const hash = await wallet.writeContract({
    address: contractAddress,
    abi: vehicleHistoryAbi,
    functionName: call.functionName,
    args: call.args,
  } as Parameters<SigningWallet["writeContract"]>[0]);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error(`${call.functionName} transaction ${hash} reverted.`);
  }
  return receipt;
}

/** The contract's custom error name in `error`, or undefined if it is not a contract revert. */
export function contractErrorName(error: unknown): string | undefined {
  if (!(error instanceof BaseError)) return undefined;
  const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  return reverted instanceof ContractFunctionRevertedError ? reverted.data?.errorName : undefined;
}

/** Simulates the call from `wallet` and returns the custom error name it reverts with. */
export async function simulateRevert(
  publicClient: PublicClient,
  wallet: SigningWallet,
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
    const name = contractErrorName(error);
    if (name !== undefined) return name;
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

/** ISO date or date-time (UTC) to unix seconds. */
export function eventTimeFromIso(at: string): number {
  const milliseconds = Date.parse(at.includes("T") ? at : `${at}T00:00:00Z`);
  if (Number.isNaN(milliseconds)) throw new Error(`Invalid event time "${at}".`);
  return Math.floor(milliseconds / 1000);
}
