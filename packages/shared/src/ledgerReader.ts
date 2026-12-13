import type { Address, Hex, PublicClient } from "viem";
import { z } from "zod";
import {
  FLAG_REASONS,
  ORGANISATION_ROLES,
  RECORD_TYPES,
  RESOLUTIONS,
  roleId,
  type OrganisationRoleName,
} from "./contract.ts";
import { vehicleHistoryAbi } from "./deployment.ts";
import { readLogsInRanges, type BlockRange } from "./eventLogs.ts";
import type { LedgerFlag, LedgerRecord, OrganisationInfo, VehicleHistory } from "./ledgerTypes.ts";

// Reads a vehicle's history from the VehicleHistory contract and validates it with zod: the chain
// boundary. Everything past this module works with the domain types in ledgerTypes.ts.

const ZERO_HASH = `0x${"0".repeat(64)}`;
const ZERO_ADDRESS = `0x${"0".repeat(40)}`;
const hex32 = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/)
  .transform((v) => v.toLowerCase() as Hex);
const address = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((v) => v as Address);
const uint64 = z.bigint().nonnegative().transform(Number);

const recordSchema = z.object({
  vehicleId: hex32,
  detailsHash: hex32,
  documentHash: hex32,
  submitter: address,
  eventTime: uint64,
  submittedAt: uint64,
  correctsRecordId: uint64,
  mileage: z.number().int().nonnegative(),
  odometerEpoch: z.number().int().nonnegative(),
  recordType: z
    .number()
    .int()
    .min(0)
    .max(RECORD_TYPES.length - 1),
  hasMileage: z.boolean(),
});

const flagSchema = z.object({
  recordId: uint64,
  reason: z
    .number()
    .int()
    .min(0)
    .max(FLAG_REASONS.length - 1),
  raisedBy: address,
  evidenceHash: hex32,
  raisedAt: uint64,
  resolution: z
    .number()
    .int()
    .min(0)
    .max(RESOLUTIONS.length - 1),
  resolvedBy: address,
  resolutionNoteHash: hex32,
  resolvedAt: uint64,
});

const organisationSchema = z.object({
  name: z.string(),
  countryCode: z.string(),
  role: hex32,
  active: z.boolean(),
  registeredAt: uint64,
});

/** Reads histories from one VehicleHistory deployment. */
export interface LedgerReader {
  /**
   * Returns the vehicle's records, flags and organisations. With `upToRecordId`, only records up
   * to that ID are included: the history as it stood when that record arrived (resolution 3.11).
   */
  readVehicleHistory(vehicleId: Hex, upToRecordId?: number): Promise<VehicleHistory>;
  /** Returns a registry entry, or undefined if the account was never registered. */
  readOrganisation(account: Address): Promise<OrganisationInfo | undefined>;
  /** Every organisation ever registered, active or not, in registration order. */
  readOrganisations(): Promise<OrganisationInfo[]>;
  /** Every flag in the deployment, in flag ID order. */
  readAllFlags(): Promise<LedgerFlag[]>;
  /** Number of records in the deployment, corrections included. */
  readRecordCount(): Promise<number>;
  /** Every vehicle with at least one record, once each, in the order of its first record. */
  readVehicleIds(): Promise<Hex[]>;
  /** One record by ID; throws if it does not exist. */
  readRecord(recordId: number): Promise<LedgerRecord>;
  /** Transaction hash of each of the vehicle's records, by record ID. */
  readRecordTransactions(vehicleId: Hex): Promise<Map<number, Hex>>;
  /** Whether the admin has paused submissions and flag changes. */
  isPaused(): Promise<boolean>;
}

/** Creates a reader for the contract at `contractAddress`, deployed in `deploymentBlock`. */
export function createLedgerReader(
  client: PublicClient,
  contractAddress: Address,
  deploymentBlock: bigint,
): LedgerReader {
  const contract = { address: contractAddress, abi: vehicleHistoryAbi } as const;

  /** Runs a log query from the deployment block to the latest block, in ranges the node accepts. */
  async function readLogsSinceDeployment<T>(
    read: (range: BlockRange) => Promise<readonly T[]>,
  ): Promise<T[]> {
    // cacheTime 0: viem caches the block number by default, which would hide a record just added.
    const latestBlock = await client.getBlockNumber({ cacheTime: 0 });
    return readLogsInRanges(deploymentBlock, latestBlock, read);
  }

  async function readRecord(
    recordId: number,
    oldReadings: Map<number, number>,
  ): Promise<LedgerRecord> {
    const raw = recordSchema.parse(
      await client.readContract({
        ...contract,
        functionName: "getRecord",
        args: [BigInt(recordId)],
      }),
    );
    return {
      recordId,
      vehicleId: raw.vehicleId,
      recordType: RECORD_TYPES[raw.recordType] ?? "VehicleReading",
      submitter: raw.submitter,
      eventTime: raw.eventTime,
      submittedAt: raw.submittedAt,
      correctsRecordId: raw.correctsRecordId,
      mileage: raw.hasMileage ? raw.mileage : null,
      odometerEpochAtSubmission: raw.odometerEpoch,
      detailsHash: raw.detailsHash,
      documentHash: raw.documentHash === ZERO_HASH ? null : raw.documentHash,
      oldOdometerReading: oldReadings.get(recordId) ?? null,
    };
  }

  async function readFlag(flagId: number): Promise<LedgerFlag> {
    const raw = flagSchema.parse(
      await client.readContract({ ...contract, functionName: "getFlag", args: [BigInt(flagId)] }),
    );
    const resolved = raw.resolvedBy !== ZERO_ADDRESS;
    return {
      flagId,
      recordId: raw.recordId,
      reason: FLAG_REASONS[raw.reason] ?? "Other",
      raisedBy: raw.raisedBy,
      raisedByContract: raw.raisedBy.toLowerCase() === contractAddress.toLowerCase(),
      evidenceHash: raw.evidenceHash === ZERO_HASH ? null : raw.evidenceHash,
      raisedAt: raw.raisedAt,
      resolution: RESOLUTIONS[raw.resolution] ?? "None",
      resolvedBy: resolved ? raw.resolvedBy : null,
      resolutionNoteHash: resolved ? raw.resolutionNoteHash : null,
      resolvedAt: resolved ? raw.resolvedAt : null,
    };
  }

  async function readOrganisation(account: Address): Promise<OrganisationInfo | undefined> {
    const raw = organisationSchema.parse(
      await client.readContract({ ...contract, functionName: "getOrganisation", args: [account] }),
    );
    if (raw.registeredAt === 0) return undefined;
    const role = ORGANISATION_ROLES.find((name) => roleId(name) === raw.role);
    if (role === undefined) throw new Error(`Unknown role ${raw.role} for ${account}.`);
    return { account, ...raw, role: role satisfies OrganisationRoleName };
  }

  /** Old readings of odometer replacements come only from OdometerReplaced events. */
  async function readOldOdometerReadings(vehicleId: Hex): Promise<Map<number, number>> {
    const events = await readLogsSinceDeployment((range) =>
      client.getContractEvents({
        ...contract,
        eventName: "OdometerReplaced",
        args: { vehicleId },
        ...range,
      }),
    );
    return new Map(
      events.map((event) => [
        z.bigint().transform(Number).parse(event.args.recordId),
        z.number().int().parse(event.args.oldOdometerReading),
      ]),
    );
  }

  async function readVehicleHistory(
    vehicleId: Hex,
    upToRecordId?: number,
  ): Promise<VehicleHistory> {
    const allIds = await client.readContract({
      ...contract,
      functionName: "getVehicleRecordIds",
      args: [vehicleId],
    });
    const recordIds = allIds
      .map(Number)
      .filter((id) => upToRecordId === undefined || id <= upToRecordId);
    const oldReadings = await readOldOdometerReadings(vehicleId);
    const records = await Promise.all(recordIds.map((id) => readRecord(id, oldReadings)));
    const flagIds = await Promise.all(
      recordIds.map((id) =>
        client.readContract({ ...contract, functionName: "getRecordFlagIds", args: [BigInt(id)] }),
      ),
    );
    const flags = await Promise.all(flagIds.flat().map((id) => readFlag(Number(id))));
    const accounts = new Set<Address>([
      ...records.map((record) => record.submitter),
      ...flags.flatMap((f) => [f.raisedBy, f.resolvedBy].filter((a): a is Address => a !== null)),
    ]);
    const organisations: Record<string, OrganisationInfo> = {};
    for (const account of accounts) {
      const organisation = await readOrganisation(account);
      if (organisation !== undefined) organisations[account.toLowerCase()] = organisation;
    }
    return { vehicleId, records, flags, organisations };
  }

  async function readOrganisations(): Promise<OrganisationInfo[]> {
    const events = await readLogsSinceDeployment((range) =>
      client.getContractEvents({
        ...contract,
        eventName: "OrganisationRegistered",
        ...range,
      }),
    );
    const organisations = await Promise.all(
      events.map((event) => readOrganisation(address.parse(event.args.account))),
    );
    return organisations.filter((entry): entry is OrganisationInfo => entry !== undefined);
  }

  async function readAllFlags(): Promise<LedgerFlag[]> {
    const count = uint64.parse(
      await client.readContract({ ...contract, functionName: "flagCount" }),
    );
    return Promise.all(Array.from({ length: count }, (_, index) => readFlag(index + 1)));
  }

  async function readRecordCount(): Promise<number> {
    return uint64.parse(await client.readContract({ ...contract, functionName: "recordCount" }));
  }

  async function readVehicleIds(): Promise<Hex[]> {
    const events = await readLogsSinceDeployment((range) =>
      client.getContractEvents({
        ...contract,
        eventName: "RecordSubmitted",
        ...range,
      }),
    );
    return [...new Set(events.map((event) => hex32.parse(event.args.vehicleId)))];
  }

  async function readSingleRecord(recordId: number): Promise<LedgerRecord> {
    const vehicleId = recordSchema.parse(
      await client.readContract({
        ...contract,
        functionName: "getRecord",
        args: [BigInt(recordId)],
      }),
    ).vehicleId;
    return readRecord(recordId, await readOldOdometerReadings(vehicleId));
  }

  async function readRecordTransactions(vehicleId: Hex): Promise<Map<number, Hex>> {
    const events = await readLogsSinceDeployment((range) =>
      client.getContractEvents({
        ...contract,
        eventName: "RecordSubmitted",
        args: { vehicleId },
        ...range,
      }),
    );
    return new Map(
      events.map((event) => [
        uint64.parse(event.args.recordId),
        hex32.parse(event.transactionHash),
      ]),
    );
  }

  async function isPaused(): Promise<boolean> {
    return z.boolean().parse(await client.readContract({ ...contract, functionName: "paused" }));
  }

  return {
    readVehicleHistory,
    readOrganisation,
    readOrganisations,
    readAllFlags,
    readRecordCount,
    readVehicleIds,
    readRecord: readSingleRecord,
    readRecordTransactions,
    isPaused,
  };
}
