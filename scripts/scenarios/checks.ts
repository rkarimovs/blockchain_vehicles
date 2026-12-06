// Check steps: read the ledger and throw if it does not match what the scenario states.
import { deriveReadings, hashDocument, vehicleHistoryAbi, type LedgerReader } from "@vlh/shared";
import type { Address, Hex, PublicClient } from "viem";
import type { ActorKey, CheckStep } from "./types.ts";

/** What a check needs: the ledger, the vehicle, and how to resolve labels and actors. */
export interface CheckContext {
  publicClient: PublicClient;
  contractAddress: Address;
  reader: LedgerReader;
  vehicleId: Hex;
  recordIdOf(label: string): number;
  addressOf(actor: ActorKey): Address;
}

function expectEqual(what: string, actual: unknown, expected: unknown): void {
  if (actual !== expected)
    throw new Error(`${what} is ${String(actual)}, expected ${String(expected)}.`);
}

/** Runs one check step and describes what it confirmed. */
export async function runCheck(step: CheckStep, context: CheckContext): Promise<string> {
  const { publicClient, contractAddress, reader } = context;
  const contract = { address: contractAddress, abi: vehicleHistoryAbi } as const;
  switch (step.kind) {
    case "read": {
      const record = await reader.readRecord(context.recordIdOf(step.record));
      return `anyone can read "${step.record}" (record ${record.recordId})`;
    }
    case "verifyDocument": {
      const record = await reader.readRecord(context.recordIdOf(step.record));
      const matches = record.documentHash === hashDocument(new TextEncoder().encode(step.content));
      expectEqual("Document match", matches, step.expectMatch);
      return `the ${matches ? "original" : "altered"} document ${matches ? "matches" : "does not match"} "${step.record}"`;
    }
    case "expectRecord": {
      const recordId = context.recordIdOf(step.record);
      const record = await reader.readRecord(recordId);
      const history = await reader.readVehicleHistory(context.vehicleId);
      const reading = deriveReadings(history).find(
        (candidate) => candidate.recordId === recordId || candidate.originalRecordId === recordId,
      );
      const confirmed: string[] = [];
      if (step.submitter !== undefined) {
        expectEqual(
          "Submitter",
          record.submitter.toLowerCase(),
          context.addressOf(step.submitter).toLowerCase(),
        );
        confirmed.push(`submitted by ${step.submitter}`);
      }
      if (step.epoch !== undefined) {
        expectEqual("Epoch", reading?.epoch, step.epoch);
        confirmed.push(`odometer epoch ${step.epoch}`);
      }
      if (step.effectiveMileage !== undefined) {
        expectEqual("Effective mileage", reading?.mileage, step.effectiveMileage);
        confirmed.push(`effective mileage ${step.effectiveMileage.toLocaleString("en-GB")} km`);
      }
      if (step.oldOdometerReading !== undefined) {
        expectEqual("Old odometer reading", record.oldOdometerReading, step.oldOdometerReading);
        confirmed.push(
          `OdometerReplaced old reading ${step.oldOdometerReading.toLocaleString("en-GB")} km`,
        );
      }
      return `"${step.record}": ${confirmed.join(", ")}`;
    }
    case "expectRecordCount": {
      const recordIds = await publicClient.readContract({
        ...contract,
        functionName: "getVehicleRecordIds",
        args: [context.vehicleId],
      });
      expectEqual("Record count", recordIds.length, step.count);
      return `the vehicle has exactly ${step.count} records`;
    }
    case "expectVehicleState": {
      const state = await publicClient.readContract({
        ...contract,
        functionName: "getVehicleState",
        args: [context.vehicleId],
      });
      expectEqual(
        "lastMileageRecordId",
        Number(state.lastMileageRecordId),
        context.recordIdOf(step.lastMileageRecord),
      );
      expectEqual("lastMileage", state.lastMileage, step.lastMileage);
      return `on-chain state still points at "${step.lastMileageRecord}" (${step.lastMileage.toLocaleString("en-GB")} km)`;
    }
  }
}
