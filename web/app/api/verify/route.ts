// POST /api/verify: hashes an uploaded document and compares it with a record's documentHash. No
// transaction and no storage: the file is only hashed, then discarded.
import { hashDocument } from "@vlh/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectLedger } from "../../../lib/ledger.ts";
import { failureMessage, isSameOrigin, redirectBack } from "../../../lib/routeResults.ts";
import { checkUpload, isDeclaredTooLarge } from "../../../lib/uploadPolicy.ts";

const recordIdSchema = z.coerce.number().int().positive();

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  if (isDeclaredTooLarge(request.headers.get("content-length"))) {
    return redirectBack(request, "/verify", { error: "The file is larger than 10 MB." });
  }
  const form = await request.formData();
  const recordId = recordIdSchema.safeParse(form.get("record"));
  if (!recordId.success) return redirectBack(request, "/verify", { error: "Enter a record ID." });
  const back = (params: Record<string, string | number>) =>
    redirectBack(request, "/verify", { record: recordId.data, ...params });

  const file = form.get("document");
  if (!(file instanceof File) || file.size === 0) return back({ error: "Choose a file to check." });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const rejection = checkUpload(file.type, bytes);
  if (rejection !== undefined) return back({ error: rejection.message });

  try {
    const record = await connectLedger().reader.readRecord(recordId.data);
    if (record.documentHash === null) return back({ result: "no-document" });
    const hash = hashDocument(bytes);
    return back({ result: hash === record.documentHash ? "match" : "mismatch", hash });
  } catch (error) {
    return back({ error: failureMessage("Document check", error) });
  }
}
