// Scenario backend for the ledger: signs transactions with Anvil dev accounts, simulates refused
// attempts, reads through the shared ledger reader and runs the checker after every step.
import {
  odometerReplacementCall,
  resolveFlagCall,
  roleId,
  sendContractCall,
  simulateRevert,
  submitRecordCall,
  submittedRecordId,
  vehicleHistoryAbi,
  type ContractCall,
  type DevOrganisations,
  type LedgerReader,
  type SigningWallet,
} from "@vlh/shared";
import type { Address, PublicClient, TransactionReceipt } from "viem";
import { accountIndexOf, type ScenarioBackend } from "./backend.ts";
import type { ActorKey, AdminStep } from "./types.ts";

/** What the ledger backend needs. */
export interface LedgerBackendOptions {
  publicClient: PublicClient;
  walletFor(accountIndex: number): SigningWallet;
  contractAddress: Address;
  organisations: DevOrganisations;
  reader: LedgerReader;
  afterStep(): Promise<void>;
  /** Called with every receipt, so the comparison can read gas used. */
  onReceipt?: ((label: string, receipt: TransactionReceipt) => void) | undefined;
}

/** Creates the ledger backend for one deployment. */
export function createLedgerBackend(options: LedgerBackendOptions): ScenarioBackend {
  const { publicClient, contractAddress, organisations, reader } = options;
  const walletOf = (actor: ActorKey) => options.walletFor(accountIndexOf(organisations, actor));
  const addressOf = (actor: ActorKey) => walletOf(actor).account.address;

  async function sendAs(actor: ActorKey, call: ContractCall): Promise<TransactionReceipt> {
    const receipt = await sendContractCall(publicClient, walletOf(actor), contractAddress, call);
    options.onReceipt?.(call.functionName, receipt);
    return receipt;
  }

  function adminCall(step: AdminStep): ContractCall {
    switch (step.kind) {
      case "pause":
      case "unpause":
        return { functionName: step.kind, args: [] };
      case "deactivate":
        return { functionName: "deactivateOrganisation", args: [addressOf(step.organisation)] };
      case "grantRole":
        return { functionName: "grantRole", args: [roleId(step.role), addressOf(step.account)] };
      case "register":
        return {
          functionName: "registerOrganisation",
          args: [addressOf(step.account), roleId(step.role), step.name, step.countryCode],
        };
    }
  }

  return {
    name: "ledger",
    submit: async (actor, submission) =>
      submittedRecordId(await sendAs(actor, submitRecordCall(submission))),
    replace: async (actor, replacement) =>
      submittedRecordId(await sendAs(actor, odometerReplacementCall(replacement))),
    resolve: async (actor, flagId, resolution, noteHash) =>
      void (await sendAs(actor, resolveFlagCall(flagId, resolution, noteHash))),
    attempt: async (actor, write) => {
      const call =
        write.kind === "submit"
          ? submitRecordCall(write.submission)
          : resolveFlagCall(write.flagId, write.resolution, write.noteHash);
      return simulateRevert(publicClient, walletOf(actor).account, contractAddress, call);
    },
    admin: async (step) => void (await sendAs("admin", adminCall(step))),
    addressOf,
    readHistory: (vehicleId) => reader.readVehicleHistory(vehicleId),
    readRecord: (recordId) => reader.readRecord(recordId),
    vehicleState: async (vehicleId) => {
      const state = await publicClient.readContract({
        address: contractAddress,
        abi: vehicleHistoryAbi,
        functionName: "getVehicleState",
        args: [vehicleId],
      });
      return {
        lastMileageRecordId: Number(state.lastMileageRecordId),
        lastMileage: state.lastMileage,
      };
    },
    afterStep: options.afterStep,
  };
}
