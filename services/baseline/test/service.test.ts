import { describe, expect, it } from "vitest";
import { SYSTEM_ACCOUNT } from "../src/service.ts";
import {
  ADMIN,
  CHECKER,
  DAY,
  DOCUMENT,
  errorNameOf,
  freshBaseline,
  GARAGE,
  INSURER,
  MANUFACTURER,
  NOTE,
  NOW,
  OTHER_GARAGE,
  OUTSIDER,
  REVIEWER,
  submission,
  VEHICLE,
} from "./helpers.ts";

// The contract's rules (SPEC.md §5) as the baseline applies them; names match the contract tests.

describe("access control", () => {
  it("AC1: an unregistered account cannot submit", () => {
    const { service } = freshBaseline();
    expect(errorNameOf(() => service.submitRecord(OUTSIDER, submission()))).toBe(
      "NotRegisteredOrganisation",
    );
  });

  it("AC2: a record type needs its role", () => {
    const { service } = freshBaseline();
    expect(errorNameOf(() => service.submitRecord(INSURER, submission()))).toBe("MissingRole");
  });

  it("AC3: only a reviewer resolves flags", () => {
    const { service } = freshBaseline();
    service.submitRecord(GARAGE, submission({ mileage: 60_000, eventTime: NOW - 60 * DAY }));
    service.submitRecord(GARAGE, submission({ mileage: 50_000 }));
    expect(errorNameOf(() => service.resolveFlag(CHECKER, 1, "Dismissed", NOTE))).toBe(
      "MissingRole",
    );
  });

  it("AC4: only the admin registers, deactivates and pauses", () => {
    const { service } = freshBaseline();
    const entry = { account: OUTSIDER, role: "GARAGE_ROLE" as const, name: "X", countryCode: "LV" };
    expect(errorNameOf(() => service.registerOrganisation(GARAGE, entry))).toBe(
      "AccessControlUnauthorizedAccount",
    );
    expect(errorNameOf(() => service.deactivateOrganisation(GARAGE, OTHER_GARAGE))).toBe(
      "AccessControlUnauthorizedAccount",
    );
    expect(errorNameOf(() => service.setPaused(GARAGE, true))).toBe(
      "AccessControlUnauthorizedAccount",
    );
  });

  it("AC5: a deactivated organisation cannot submit, and its records stay", () => {
    const { service } = freshBaseline();
    const recordId = service.submitRecord(GARAGE, submission());
    service.deactivateOrganisation(ADMIN, GARAGE);
    expect(errorNameOf(() => service.submitRecord(GARAGE, submission()))).toBe(
      "OrganisationInactive",
    );
    expect(service.record(recordId).submitter).toBe(GARAGE);
  });
});

describe("validation", () => {
  it("V1: zero vehicle ID and zero details hash are rejected", () => {
    const { service } = freshBaseline();
    expect(
      errorNameOf(() =>
        service.submitRecord(GARAGE, submission({ vehicleId: `0x${"0".repeat(64)}` })),
      ),
    ).toBe("ZeroVehicleId");
    expect(
      errorNameOf(() =>
        service.submitRecord(GARAGE, submission({ detailsHash: `0x${"0".repeat(64)}` })),
      ),
    ).toBe("ZeroDetailsHash");
  });

  it("V2: event time zero or more than a day ahead is rejected; exactly a day ahead is accepted", () => {
    const { service } = freshBaseline();
    expect(errorNameOf(() => service.submitRecord(GARAGE, submission({ eventTime: 0 })))).toBe(
      "InvalidEventTime",
    );
    expect(
      errorNameOf(() => service.submitRecord(GARAGE, submission({ eventTime: NOW + DAY + 1 }))),
    ).toBe("InvalidEventTime");
    expect(service.submitRecord(GARAGE, submission({ eventTime: NOW + DAY }))).toBe(1);
  });

  it("V3: a required mileage cannot be missing; an optional one can", () => {
    const { service } = freshBaseline();
    expect(errorNameOf(() => service.submitRecord(GARAGE, submission({ mileage: null })))).toBe(
      "MileageRequired",
    );
    expect(
      service.submitRecord(INSURER, submission({ recordType: "Accident", mileage: null })),
    ).toBe(1);
  });

  it("V4: replacements need their own operation and a document", () => {
    const { service } = freshBaseline();
    expect(
      errorNameOf(() =>
        service.submitRecord(GARAGE, {
          ...submission(),
          recordType: "OdometerReplacement" as never,
        }),
      ),
    ).toBe("UseRecordOdometerReplacement");
    const replacement = {
      vehicleId: VEHICLE,
      eventTime: NOW,
      oldReading: 150_200,
      newReading: 0,
      detailsHash: DOCUMENT,
    };
    expect(
      errorNameOf(() =>
        service.recordOdometerReplacement(GARAGE, {
          ...replacement,
          documentHash: `0x${"0".repeat(64)}`,
        }),
      ),
    ).toBe("ZeroDocumentHash");
  });
});

describe("mileage rules", () => {
  it("M1, M2: a decrease is stored and flagged by the built-in rule", () => {
    const { service } = freshBaseline();
    service.submitRecord(
      MANUFACTURER,
      submission({ recordType: "VehicleReading", mileage: 120_000, eventTime: NOW - 60 * DAY }),
    );
    const recordId = service.submitRecord(GARAGE, submission({ mileage: 80_000 }));
    const decrease = service
      .vehicleHistory(VEHICLE)
      .flags.find((flag) => flag.reason === "MileageDecrease");
    expect(service.record(recordId).mileage).toBe(80_000);
    expect(decrease).toMatchObject({ recordId, raisedByContract: true, raisedBy: SYSTEM_ACCOUNT });
  });

  it("M3: a backfilled reading skips the built-in check and leaves the state unchanged", () => {
    const { service } = freshBaseline();
    service.submitRecord(GARAGE, submission({ mileage: 50_000, eventTime: NOW - 60 * DAY }));
    const latest = service.submitRecord(
      GARAGE,
      submission({ mileage: 70_000, eventTime: NOW - 10 * DAY }),
    );
    service.submitRecord(GARAGE, submission({ mileage: 45_000, eventTime: NOW - 30 * DAY }));
    const history = service.vehicleHistory(VEHICLE);
    expect(history.flags.filter((flag) => flag.raisedByContract)).toEqual([]);
    expect(service.vehicleState(VEHICLE)).toMatchObject({
      last_mileage: 70_000,
      last_mileage_record_id: latest,
    });
  });

  it("M4: a replacement starts a new epoch, resets the state and keeps the old reading", () => {
    const { service } = freshBaseline();
    service.submitRecord(GARAGE, submission({ mileage: 150_000, eventTime: NOW - 60 * DAY }));
    const recordId = service.recordOdometerReplacement(GARAGE, {
      vehicleId: VEHICLE,
      eventTime: NOW - 30 * DAY,
      oldReading: 150_200,
      newReading: 0,
      detailsHash: DOCUMENT,
      documentHash: DOCUMENT,
    });
    expect(service.record(recordId)).toMatchObject({
      odometerEpochAtSubmission: 1,
      mileage: 0,
      oldOdometerReading: 150_200,
    });
    expect(service.vehicleState(VEHICLE)).toMatchObject({ odometer_epoch: 1, last_mileage: 0 });
    expect(service.vehicleHistory(VEHICLE).flags).toEqual([]);
  });
});

describe("corrections", () => {
  it("C-1: only the original submitter may correct, and only originals", () => {
    const { service } = freshBaseline();
    const originalId = service.submitRecord(GARAGE, submission({ mileage: 412_000 }));
    expect(
      errorNameOf(() =>
        service.submitRecord(OTHER_GARAGE, submission({ correctsRecordId: originalId })),
      ),
    ).toBe("NotOriginalSubmitter");
    const correctionId = service.submitRecord(
      GARAGE,
      submission({ mileage: 41_200, correctsRecordId: originalId }),
    );
    expect(
      errorNameOf(() =>
        service.submitRecord(GARAGE, submission({ correctsRecordId: correctionId })),
      ),
    ).toBe("CannotCorrectCorrection");
    expect(
      errorNameOf(() => service.submitRecord(GARAGE, submission({ correctsRecordId: 99 }))),
    ).toBe("RecordNotFound");
  });

  it("C-2, C-3: the original stays and the latest reading's state takes the corrected value", () => {
    const { service } = freshBaseline();
    const originalId = service.submitRecord(GARAGE, submission({ mileage: 412_000 }));
    service.submitRecord(GARAGE, submission({ mileage: 41_200, correctsRecordId: originalId }));
    expect(service.record(originalId).mileage).toBe(412_000);
    expect(service.vehicleState(VEHICLE)).toMatchObject({
      last_mileage: 41_200,
      last_mileage_record_id: originalId,
    });
  });
});

describe("flags", () => {
  function withDecreaseFlag() {
    const baseline = freshBaseline();
    baseline.service.submitRecord(
      GARAGE,
      submission({ mileage: 60_000, eventTime: NOW - 60 * DAY }),
    );
    baseline.service.submitRecord(GARAGE, submission({ mileage: 59_000 }));
    return baseline;
  }

  it("F1: resolving records the decision once and keeps the flag", () => {
    const { service } = withDecreaseFlag();
    service.resolveFlag(REVIEWER, 1, "Dismissed", NOTE);
    expect(errorNameOf(() => service.resolveFlag(REVIEWER, 1, "ConfirmedFraud", NOTE))).toBe(
      "FlagAlreadyResolved",
    );
    expect(service.vehicleHistory(VEHICLE).flags[0]).toMatchObject({
      resolution: "Dismissed",
      resolvedBy: REVIEWER,
      resolvedAt: NOW,
    });
  });

  it("F2, F4: resolution None, a zero note and an unknown flag are rejected", () => {
    const { service } = withDecreaseFlag();
    expect(errorNameOf(() => service.resolveFlag(REVIEWER, 1, "None", NOTE))).toBe(
      "InvalidResolution",
    );
    expect(
      errorNameOf(() => service.resolveFlag(REVIEWER, 1, "Dismissed", `0x${"0".repeat(64)}`)),
    ).toBe("ZeroNoteHash");
    expect(errorNameOf(() => service.resolveFlag(REVIEWER, 7, "Dismissed", NOTE))).toBe(
      "FlagNotFound",
    );
  });

  it("runs the shared checker synchronously: S2 gets the C3 unit-error hint", () => {
    const { service } = freshBaseline();
    service.submitRecord(
      MANUFACTURER,
      submission({ recordType: "VehicleReading", mileage: 120_000, eventTime: NOW - 60 * DAY }),
    );
    service.submitRecord(GARAGE, submission({ mileage: 80_000, eventTime: NOW - 30 * DAY }));
    const reasons = service
      .vehicleHistory(VEHICLE)
      .flags.map((flag) => [flag.reason, flag.raisedBy]);
    expect(reasons).toEqual([
      ["MileageDecrease", SYSTEM_ACCOUNT],
      ["PossibleUnitError", CHECKER],
    ]);
  });
});

describe("general", () => {
  it("G2: while paused, writes are refused and reads work", () => {
    const { service } = freshBaseline();
    const recordId = service.submitRecord(GARAGE, submission());
    service.setPaused(ADMIN, true);
    expect(errorNameOf(() => service.submitRecord(GARAGE, submission()))).toBe("EnforcedPause");
    expect(service.record(recordId).mileage).toBe(50_000);
    service.setPaused(ADMIN, false);
    expect(service.submitRecord(GARAGE, submission())).toBe(recordId + 1);
  });

  it("G1: the API writes an audit log entry for every change", () => {
    const { service, database } = freshBaseline();
    service.submitRecord(GARAGE, submission());
    const actions = database.prepare("SELECT action FROM audit_log ORDER BY entry_id").all();
    expect(actions.map((row) => (row as { action: string }).action).slice(-1)).toEqual([
      "submitRecord",
    ]);
    expect(actions).toHaveLength(7); // six registrations, then the submission
  });
});
