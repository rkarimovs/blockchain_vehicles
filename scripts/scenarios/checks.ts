// Check steps: read the system under test and throw if it does not match what the scenario states.
import { deriveReadings, hashDocument } from "@vlh/shared";
import type { Hex } from "viem";
import type { ScenarioBackend } from "./backend.ts";
import type { CheckStep } from "./types.ts";

/** What a check needs: the backend, the vehicle, and how to resolve record labels. */
export interface CheckContext {
  backend: ScenarioBackend;
  vehicleId: Hex;
  recordIdOf(label: string): number;
}

function expectEqual(what: string, actual: unknown, expected: unknown): void {
  if (actual !== expected)
    throw new Error(`${what} is ${String(actual)}, expected ${String(expected)}.`);
}

/** Runs one check step and describes what it confirmed. */
export async function runCheck(step: CheckStep, context: CheckContext): Promise<string> {
  const { backend } = context;
  switch (step.kind) {
    case "read": {
      const record = await backend.readRecord(context.recordIdOf(step.record));
      return `anyone can read "${step.record}" (record ${record.recordId})`;
    }
    case "verifyDocument": {
      const record = await backend.readRecord(context.recordIdOf(step.record));
      const matches = record.documentHash === hashDocument(new TextEncoder().encode(step.content));
      expectEqual("Document match", matches, step.expectMatch);
      return `the ${matches ? "original" : "altered"} document ${matches ? "matches" : "does not match"} "${step.record}"`;
    }
    case "expectRecord": {
      const recordId = context.recordIdOf(step.record);
      const record = await backend.readRecord(recordId);
      const history = await backend.readHistory(context.vehicleId);
      const reading = deriveReadings(history).find(
        (candidate) => candidate.recordId === recordId || candidate.originalRecordId === recordId,
      );
      const confirmed: string[] = [];
      if (step.submitter !== undefined) {
        expectEqual(
          "Submitter",
          record.submitter.toLowerCase(),
          backend.addressOf(step.submitter).toLowerCase(),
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
      const { records } = await backend.readHistory(context.vehicleId);
      expectEqual("Record count", records.length, step.count);
      return `the vehicle has exactly ${step.count} records`;
    }
    case "expectVehicleState": {
      const state = await backend.vehicleState(context.vehicleId);
      expectEqual(
        "lastMileageRecordId",
        state.lastMileageRecordId,
        context.recordIdOf(step.lastMileageRecord),
      );
      expectEqual("lastMileage", state.lastMileage, step.lastMileage);
      return `the stored vehicle state still points at "${step.lastMileageRecord}" (${step.lastMileage.toLocaleString("en-GB")} km)`;
    }
  }
}
