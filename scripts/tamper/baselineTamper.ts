// Tampering with the baseline: whoever operates the server opens its SQLite file and rewrites a
// rolled-back reading, deletes the flag and edits the audit log to match. The API then serves the
// edited history, and nothing left in the system shows that anything changed.
import { openDatabase } from "@vlh/baseline";
import type { ContentStore } from "@vlh/shared";
import { z } from "zod";
import { startBaseline, type BaselineOptions } from "../scenarios/baselineBackend.ts";
import { runScenario } from "../scenarios/executor.ts";
import { TAMPER_SCENARIO, TAMPERED_MILEAGE, type TamperResult, summarise } from "./common.ts";

/** Runs the tamper demonstration on a fresh baseline stored in `databasePath`. */
export async function tamperWithBaseline(
  options: Omit<BaselineOptions, "databasePath"> & {
    databasePath: string;
    consortiumIdKey: string;
    store: ContentStore;
  },
): Promise<TamperResult> {
  const baseline = await startBaseline(options);
  try {
    const { backend } = baseline;
    const run = await runScenario(TAMPER_SCENARIO, {
      backend,
      store: options.store,
      consortiumIdKey: options.consortiumIdKey,
    });
    const recordId = run.recordIds.get("rollback") ?? 0;
    const before = summarise(await backend.readHistory(run.vehicleId), recordId);

    // The operator's edit: a separate connection to the same file, as any admin or DBA has.
    const database = openDatabase(options.databasePath);
    const flagIds = database
      .prepare("SELECT flag_id FROM flags WHERE record_id = ?")
      .all(recordId)
      .map((row) => z.object({ flag_id: z.number() }).parse(row).flag_id);
    const edit = database.transaction(() => {
      database
        .prepare("UPDATE records SET mileage = ? WHERE record_id = ?")
        .run(TAMPERED_MILEAGE, recordId);
      database.prepare("DELETE FROM flags WHERE record_id = ?").run(recordId);
      database
        .prepare("UPDATE vehicle_states SET last_mileage = ? WHERE last_mileage_record_id = ?")
        .run(TAMPERED_MILEAGE, recordId);
      database
        .prepare(
          "UPDATE audit_log SET detail = json_set(detail, '$.mileage', ?) WHERE action = 'submitRecord' AND json_extract(detail, '$.recordId') = ?",
        )
        .run(TAMPERED_MILEAGE, recordId);
      const deleteFlagAudit = database.prepare(
        "DELETE FROM audit_log WHERE action = 'raiseFlag' AND json_extract(detail, '$.flagId') = ?",
      );
      for (const flagId of flagIds) deleteFlagAudit.run(flagId);
    });
    edit();

    // Look for any trace inside the system: the audit log must still agree with the records.
    const auditRow = database
      .prepare(
        "SELECT json_extract(detail, '$.mileage') AS mileage FROM audit_log WHERE action = 'submitRecord' AND json_extract(detail, '$.recordId') = ?",
      )
      .get(recordId);
    const auditMileage = z.object({ mileage: z.number().nullable() }).optional().parse(auditRow);
    database.close();

    const after = summarise(await backend.readHistory(run.vehicleId), recordId);
    const evidence: string[] = [];
    if (auditMileage?.mileage !== after.mileage)
      evidence.push(`audit log still says ${auditMileage?.mileage} km`);
    return {
      system: "baseline",
      before,
      after,
      operatorSteps: [
        `UPDATE records SET mileage = ${TAMPERED_MILEAGE}`,
        "DELETE FROM flags (the MileageDecrease flag)",
        "UPDATE vehicle_states, so later readings are not flagged",
        "UPDATE audit_log to the new mileage; DELETE the raiseFlag audit entry",
      ],
      evidence,
      detected: evidence.length > 0,
    };
  } finally {
    await baseline.close();
  }
}
