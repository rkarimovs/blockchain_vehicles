// POST /api/records: the submission portal's form. In local mode the server signs as the logged-in
// organisation (SPEC.md §6.4, ADR-0009); anywhere else the request is refused.
import {
  odometerReplacementCall,
  sendContractCall,
  submitRecordCall,
  submittedRecordId,
  type ContractCall,
  type ContentStore,
} from "@vlh/shared";
import { NextResponse } from "next/server";
import { loginWallet } from "../../../lib/devSigning.ts";
import { connectLedger, contentStore, vehicleIdOf } from "../../../lib/ledger.ts";
import { currentLogin, submittingOrganisation } from "../../../lib/login.ts";
import { parseRecordForm, type RecordForm } from "../../../lib/recordForm.ts";
import { failureMessage, isSameOrigin, redirectBack } from "../../../lib/routeResults.ts";
import { checkUpload, isDeclaredTooLarge } from "../../../lib/uploadPolicy.ts";

/** Reads the optional document upload; returns its bytes, null if none, or a plain error. */
async function readDocument(form: FormData): Promise<Uint8Array | null | { error: string }> {
  const file = form.get("document");
  if (!(file instanceof File) || file.size === 0) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const rejection = checkUpload(file.type, bytes);
  return rejection === undefined ? bytes : { error: rejection.message };
}

function contractCall(
  record: RecordForm,
  store: ContentStore,
  document: Uint8Array | null,
): ContractCall {
  const vehicleId = vehicleIdOf(record.vin);
  const detailsHash = store.putJson(record.details);
  const documentHash = document === null ? null : store.putBytes(document);
  if (record.kind === "record") {
    return submitRecordCall({ ...record, vehicleId, detailsHash, documentHash });
  }
  if (documentHash === null)
    throw new Error("A replacement reached the contract call without a document.");
  return odometerReplacementCall({ ...record, vehicleId, detailsHash, documentHash });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  if (isDeclaredTooLarge(request.headers.get("content-length"))) {
    return redirectBack(request, "/submit", { error: "The upload is larger than 10 MB." });
  }
  const back = (params: Record<string, string | number>) =>
    redirectBack(request, "/submit", params);
  const login = await currentLogin();
  if (login === undefined || submittingOrganisation(login) === undefined) {
    return back({ error: "Log in as an organisation that submits records." });
  }
  const form = await request.formData();

  const record = parseRecordForm(form);
  if ("error" in record) return back({ error: record.error });
  const document = await readDocument(form);
  if (document !== null && "error" in document) return back({ error: document.error });
  if (record.kind === "replacement" && document === null) {
    return back({ error: "An odometer replacement needs a supporting document." });
  }

  try {
    const ledger = connectLedger();
    const wallet = loginWallet(ledger, login);
    const call = contractCall(record, contentStore(), document);
    const receipt = await sendContractCall(
      ledger.publicClient,
      wallet,
      ledger.contractAddress,
      call,
    );
    return back({ record: submittedRecordId(receipt), vin: record.vin });
  } catch (error) {
    return back({ error: failureMessage("Record submission", error) });
  }
}
