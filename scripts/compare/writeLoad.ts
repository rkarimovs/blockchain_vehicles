// Write load for the comparison (SPEC.md §10): 100 submissions of each record type, on one vehicle
// per type, with increasing readings. Times each write as the client sees it and, on the ledger,
// collects gas used and event-log bytes from the receipts.
import { RECORD_TYPES, type ContentStore, type RecordTypeName } from "@vlh/shared";
import type { TransactionReceipt } from "viem";
import type { ScenarioBackend } from "../scenarios/backend.ts";
import {
  accident,
  connectedCarReading,
  inspection,
  replacement,
  service,
  transfer,
} from "../scenarios/builders.ts";
import { runScenario } from "../scenarios/executor.ts";
import type { Scenario, Step } from "../scenarios/types.ts";

/** Writes per record type (SPEC.md §10). */
export const LOAD_SIZE = 100;

/** Measurements for one record type on one system. */
export interface TypeLoad {
  /** Milliseconds per write, in submission order. */
  latencies: number[];
  /** Gas used per write (ledger only). */
  gas: bigint[];
  /** Event-log bytes per write: 32 per topic plus the data (ledger only). */
  logBytes: number[];
  /** Off-chain store bytes per write: details JSON plus any document. */
  storeBytes: number[];
}

/** Measurements per record type. */
export type LoadResult = Record<RecordTypeName, TypeLoad>;

const START = Date.UTC(2020, 0, 1);
const DAY_MS = 86_400_000;
const at = (index: number) => new Date(START + index * DAY_MS).toISOString().slice(0, 10);
const DOCUMENT = "Workshop report: instrument cluster replaced. Synthetic document.";

function stepFor(recordType: RecordTypeName, index: number): Step {
  const label = `${recordType}-${index}`;
  const mileage = 10_000 + index * 500;
  switch (recordType) {
    case "VehicleReading":
      return connectedCarReading(label, at(index), mileage);
    case "Service":
      return service(label, "garageLv", at(index), mileage);
    case "Inspection":
      return inspection(label, "inspectorLv", at(index), mileage);
    case "Accident":
      return accident(label, at(index), null, "minor", ["front"]);
    case "OwnershipTransfer":
      return transfer(label, "registryLv", at(index), "LV", "domestic");
    case "OdometerReplacement":
      return replacement(label, "garageLv", at(index), mileage, 0, DOCUMENT);
  }
}

function loadScenario(recordType: RecordTypeName, typeIndex: number): Scenario {
  return {
    id: `L${typeIndex}`,
    title: `${LOAD_SIZE} × ${recordType}`,
    // Synthetic VIN, one vehicle per record type.
    vin: `ZZZDEMLD${typeIndex}00000000`,
    steps: Array.from({ length: LOAD_SIZE }, (_, index) => stepFor(recordType, index)),
    expectedFlags: [],
  };
}

/** Receipt hook for the ledger backend; route receipts here while the load runs. */
export interface ReceiptSink {
  onReceipt(label: string, receipt: TransactionReceipt): void;
}

/** Runs the load on `backend`. For the ledger, pass the sink its backend reports receipts to. */
export async function runWriteLoad(
  backend: ScenarioBackend,
  options: { store: ContentStore; consortiumIdKey: string; sink?: ReceiptSink },
): Promise<LoadResult> {
  const empty = (): TypeLoad => ({ latencies: [], gas: [], logBytes: [], storeBytes: [] });
  const result: LoadResult = {
    VehicleReading: empty(),
    Service: empty(),
    Inspection: empty(),
    Accident: empty(),
    OwnershipTransfer: empty(),
    OdometerReplacement: empty(),
  };
  let current: TypeLoad | undefined;
  if (options.sink !== undefined) {
    options.sink.onReceipt = (_label, receipt) => {
      current?.gas.push(receipt.gasUsed);
      current?.logBytes.push(
        receipt.logs.reduce(
          (sum, log) => sum + log.topics.length * 32 + (log.data.length - 2) / 2,
          0,
        ),
      );
    };
  }
  const storeSize = (hash: string | null) =>
    hash === null ? 0 : (options.store.getBytes(hash)?.length ?? 0);

  async function timed<T>(load: TypeLoad, write: () => Promise<T>): Promise<T> {
    current = load;
    const started = performance.now();
    const value = await write();
    load.latencies.push(performance.now() - started);
    current = undefined;
    return value;
  }

  const measured: ScenarioBackend = {
    ...backend,
    submit: (actor, submission) => {
      const load = result[submission.recordType];
      load.storeBytes.push(storeSize(submission.detailsHash) + storeSize(submission.documentHash));
      return timed(load, () => backend.submit(actor, submission));
    },
    replace: (actor, replacementInput) => {
      const load = result.OdometerReplacement;
      load.storeBytes.push(
        storeSize(replacementInput.detailsHash) + storeSize(replacementInput.documentHash),
      );
      return timed(load, () => backend.replace(actor, replacementInput));
    },
    // The checker is left out of the ledger timings; the baseline runs it inside each write.
    afterStep: async () => {},
  };

  for (const [typeIndex, recordType] of RECORD_TYPES.entries()) {
    await runScenario(loadScenario(recordType, typeIndex), {
      backend: measured,
      store: options.store,
      consortiumIdKey: options.consortiumIdKey,
    });
  }
  return result;
}
