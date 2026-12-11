// The baseline's operations: the contract's rules (SPEC.md §5) applied in the same order, with
// the same error names, plus the shared checker run synchronously on each submission (§6.5).
import {
  MAX_FUTURE_EVENT_SECONDS,
  MILEAGE_REQUIRED,
  proposeFlags,
  REQUIRED_ROLE,
  type CheckerConfig,
  type ContentStore,
  type LedgerRecord,
  type OdometerReplacement,
  type OrganisationRoleName,
  type RecordTypeName,
  type RecordSubmission,
  type ResolutionName,
  type VehicleHistory,
} from "@vlh/shared";
import type { Address, Hex } from "viem";
import { createAdminOperations } from "./admin.ts";
import { BaselineError } from "./errors.ts";
import type { NewRecord, Repository, VehicleState } from "./repository.ts";

/** Marks flags raised by the built-in decrease rule, like the contract's own address on-chain. */
export const SYSTEM_ACCOUNT: Address = `0x${"0".repeat(40)}`;
const ZERO_HASH: Hex = `0x${"0".repeat(64)}`;

/** What the service needs. */
export interface BaselineServiceOptions {
  repository: Repository;
  store: ContentStore;
  checkerConfig: CheckerConfig;
  /** Unix seconds; injectable for tests. */
  now?: () => number;
}

/** Creates the service over one database. */
export function createBaselineService(options: BaselineServiceOptions) {
  const { repository, store, checkerConfig } = options;
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));

  function requireNotPaused(): void {
    if (repository.setting("paused") === "true")
      throw new BaselineError("EnforcedPause", "The service is paused.");
  }

  /** Mirror of the contract's onlyActiveOrganisation (AC1-AC3, AC5). */
  function requireActiveOrganisation(caller: Address, role: OrganisationRoleName): void {
    const organisation = repository.organisation(caller);
    if (organisation === undefined)
      throw new BaselineError("NotRegisteredOrganisation", "Not a registered organisation.");
    if (!organisation.active)
      throw new BaselineError("OrganisationInactive", "The organisation is deactivated.");
    if (organisation.role !== role)
      throw new BaselineError("MissingRole", `This action needs ${role}.`);
  }

  /** Rules V1 and V2. */
  function validateRecordInput(vehicleId: Hex, eventTime: number, detailsHash: Hex): void {
    if (vehicleId === ZERO_HASH)
      throw new BaselineError("ZeroVehicleId", "The vehicle ID is zero.");
    if (detailsHash === ZERO_HASH)
      throw new BaselineError("ZeroDetailsHash", "The details hash is zero.");
    const latestAllowed = now() + MAX_FUTURE_EVENT_SECONDS;
    if (eventTime === 0 || eventTime > latestAllowed) {
      throw new BaselineError(
        "InvalidEventTime",
        "The event time is zero or more than a day ahead.",
      );
    }
  }

  function stateOf(vehicleId: Hex): VehicleState {
    return (
      repository.vehicleState(vehicleId) ?? {
        last_mileage: 0,
        last_event_time: 0,
        last_mileage_record_id: 0,
        odometer_epoch: 0,
      }
    );
  }

  /** Rules M2 and M3: in-order readings update the state; a decrease raises a system flag. */
  function applyMileageRules(record: LedgerRecord): void {
    const state = stateOf(record.vehicleId);
    if (record.mileage === null || record.eventTime < state.last_event_time) return;
    repository.putVehicleState(record.vehicleId, {
      ...state,
      last_mileage: record.mileage,
      last_event_time: record.eventTime,
      last_mileage_record_id: record.recordId,
    });
    if (record.mileage < state.last_mileage) {
      repository.insertFlag(record.recordId, "MileageDecrease", SYSTEM_ACCOUNT, true, null, now());
    }
  }

  /** Rules C-1 to C-4. */
  function storeCorrection(correction: NewRecord): number {
    const originalId = correction.correctsRecordId;
    const original = repository.record(originalId);
    if (original === undefined)
      throw new BaselineError("RecordNotFound", `No record ${originalId}.`);
    if (original.correctsRecordId !== 0)
      throw new BaselineError("CannotCorrectCorrection", "Correct the original record.");
    if (
      original.vehicleId !== correction.vehicleId ||
      original.recordType !== correction.recordType
    ) {
      throw new BaselineError(
        "CorrectionTargetMismatch",
        "The correction must match vehicle and record type.",
      );
    }
    if (original.submitter.toLowerCase() !== correction.submitter.toLowerCase()) {
      throw new BaselineError(
        "NotOriginalSubmitter",
        "Only the original submitter may correct a record.",
      );
    }
    const recordId = repository.insertRecord({
      ...correction,
      odometerEpochAtSubmission: original.odometerEpochAtSubmission,
    });
    const state = stateOf(correction.vehicleId);
    if (correction.mileage !== null && state.last_mileage_record_id === originalId) {
      repository.putVehicleState(correction.vehicleId, {
        ...state,
        last_mileage: correction.mileage,
      });
    }
    return recordId;
  }

  function vehicleHistory(vehicleId: Hex, upToRecordId?: number): VehicleHistory {
    const records = repository
      .vehicleRecords(vehicleId)
      .filter((record) => upToRecordId === undefined || record.recordId <= upToRecordId);
    const recordIds = new Set(records.map((record) => record.recordId));
    const flags = repository.vehicleFlags(vehicleId).filter((flag) => recordIds.has(flag.recordId));
    const organisations: VehicleHistory["organisations"] = Object.fromEntries(
      [
        ...records.map((r) => r.submitter),
        ...flags.flatMap((f) => [f.raisedBy, f.resolvedBy ?? f.raisedBy]),
      ]
        .map((account) => repository.organisation(account))
        .filter((entry) => entry !== undefined)
        .map((entry) => [entry.account.toLowerCase(), entry]),
    );
    return { vehicleId, records, flags, organisations };
  }

  /** The shared checker, run synchronously as the registered checker organisation. */
  function runChecker(vehicleId: Hex, recordId: number): void {
    const checker = repository
      .organisations()
      .find((entry) => entry.role === "CHECKER_ROLE" && entry.active);
    if (checker === undefined) return;
    for (const proposed of proposeFlags(vehicleHistory(vehicleId, recordId), checkerConfig)) {
      if (repository.openFlagExists(proposed.recordId, proposed.reason)) continue;
      const evidenceHash = store.putJson(proposed.evidence);
      const flagId = repository.insertFlag(
        proposed.recordId,
        proposed.reason,
        checker.account,
        false,
        evidenceHash,
        now(),
      );
      repository.audit(now(), checker.account, "raiseFlag", {
        flagId,
        recordId: proposed.recordId,
        reason: proposed.reason,
      });
    }
  }

  function storeAndCheck(record: NewRecord, isReplacement: boolean): number {
    return repository.transaction(() => {
      let recordId: number;
      if (record.correctsRecordId !== 0) {
        recordId = storeCorrection(record);
      } else {
        recordId = repository.insertRecord(record);
        const stored = { ...record, recordId };
        if (isReplacement) {
          repository.putVehicleState(record.vehicleId, {
            last_mileage: record.mileage ?? 0,
            last_event_time: record.eventTime,
            last_mileage_record_id: recordId,
            odometer_epoch: record.odometerEpochAtSubmission,
          });
        } else {
          applyMileageRules(stored);
        }
      }
      repository.audit(
        now(),
        record.submitter,
        isReplacement ? "recordOdometerReplacement" : "submitRecord",
        {
          recordId,
          vehicleId: record.vehicleId,
          recordType: record.recordType,
          mileage: record.mileage,
        },
      );
      runChecker(record.vehicleId, recordId);
      return recordId;
    });
  }

  return {
    ...createAdminOperations(repository, now),

    /** Mirror of submitRecord. */
    submitRecord(
      caller: Address,
      input: Omit<RecordSubmission, "recordType"> & { recordType: RecordTypeName },
    ): number {
      requireNotPaused();
      const { recordType } = input;
      requireActiveOrganisation(caller, REQUIRED_ROLE[recordType]);
      if (recordType === "OdometerReplacement") {
        throw new BaselineError(
          "UseRecordOdometerReplacement",
          "Use the odometer replacement endpoint.",
        );
      }
      validateRecordInput(input.vehicleId, input.eventTime, input.detailsHash);
      if (MILEAGE_REQUIRED[recordType] && input.mileage === null) {
        throw new BaselineError("MileageRequired", `${recordType} needs a mileage reading.`);
      }
      return storeAndCheck(
        {
          vehicleId: input.vehicleId,
          recordType,
          submitter: caller,
          eventTime: input.eventTime,
          submittedAt: now(),
          correctsRecordId: input.correctsRecordId,
          mileage: input.mileage,
          odometerEpochAtSubmission: stateOf(input.vehicleId).odometer_epoch,
          detailsHash: input.detailsHash,
          documentHash: input.documentHash === ZERO_HASH ? null : input.documentHash,
          oldOdometerReading: null,
        },
        false,
      );
    },

    /** Mirror of recordOdometerReplacement (M4). */
    recordOdometerReplacement(caller: Address, input: OdometerReplacement): number {
      requireNotPaused();
      requireActiveOrganisation(caller, REQUIRED_ROLE.OdometerReplacement);
      validateRecordInput(input.vehicleId, input.eventTime, input.detailsHash);
      if (input.documentHash === ZERO_HASH)
        throw new BaselineError("ZeroDocumentHash", "A replacement needs a document.");
      return storeAndCheck(
        {
          vehicleId: input.vehicleId,
          recordType: "OdometerReplacement",
          submitter: caller,
          eventTime: input.eventTime,
          submittedAt: now(),
          correctsRecordId: 0,
          mileage: input.newReading,
          odometerEpochAtSubmission: stateOf(input.vehicleId).odometer_epoch + 1,
          detailsHash: input.detailsHash,
          documentHash: input.documentHash,
          oldOdometerReading: input.oldReading,
        },
        true,
      );
    },

    /** Mirror of resolveFlag (F1, F2, F4). */
    resolveFlag(caller: Address, flagId: number, resolution: ResolutionName, noteHash: Hex): void {
      requireNotPaused();
      requireActiveOrganisation(caller, "REVIEWER_ROLE");
      const flag = repository.flag(flagId);
      if (flag === undefined) throw new BaselineError("FlagNotFound", `No flag ${flagId}.`);
      if (resolution === "None")
        throw new BaselineError("InvalidResolution", "Choose a resolution.");
      if (noteHash === ZERO_HASH) throw new BaselineError("ZeroNoteHash", "The note hash is zero.");
      if (flag.resolution !== "None")
        throw new BaselineError("FlagAlreadyResolved", "Already resolved.");
      repository.transaction(() => {
        repository.resolveFlag(flagId, resolution, caller, noteHash, now());
        repository.audit(now(), caller, "resolveFlag", { flagId, resolution });
      });
    },

    vehicleHistory: (vehicleId: Hex) => vehicleHistory(vehicleId),
    vehicleState: stateOf,
    organisations: () => repository.organisations(),
    record(recordId: number): LedgerRecord {
      const record = repository.record(recordId);
      if (record === undefined) throw new BaselineError("RecordNotFound", `No record ${recordId}.`);
      return record;
    },
  };
}

/** The service's interface. */
export type BaselineService = ReturnType<typeof createBaselineService>;
