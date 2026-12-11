// POST /api/store: stores a JSON body or an uploaded file and returns its hash (SPEC.md §6.2).
// An optional X-Expected-Hash header is checked against the recomputed hash.
import { canonicalJson, hashDocument, openContentStore } from "@vlh/shared";
import { NextResponse } from "next/server";
import { storeDirectory } from "../../../lib/serverConfig.ts";
import { checkUpload, isDeclaredTooLarge } from "../../../lib/uploadPolicy.ts";

function reject(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

async function readUpload(
  request: Request,
): Promise<{ mimeType: string; bytes: Uint8Array } | string> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.startsWith("application/json")) {
    let value: unknown;
    try {
      value = await request.json();
    } catch {
      return "The request body is not valid JSON.";
    }
    return { mimeType: "application/json", bytes: new TextEncoder().encode(canonicalJson(value)) };
  }
  if (contentType.startsWith("multipart/form-data")) {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) return 'Send the document in a form field named "file".';
    return { mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  return "Send JSON or a multipart form upload.";
}

/** Stores the upload and answers `{ hash }`, or `{ error }` with a plain message. */
export async function POST(request: Request): Promise<NextResponse> {
  if (isDeclaredTooLarge(request.headers.get("content-length"))) {
    return reject(413, "The upload is larger than 10 MB. Upload a smaller file.");
  }
  const upload = await readUpload(request);
  if (typeof upload === "string") return reject(400, upload);

  const rejection = checkUpload(upload.mimeType, upload.bytes);
  if (rejection !== undefined) return reject(rejection.status, rejection.message);

  const expectedHash = request.headers.get("x-expected-hash");
  if (expectedHash !== null && expectedHash.toLowerCase() !== hashDocument(upload.bytes)) {
    return reject(400, "The uploaded content does not match the expected hash.");
  }
  const hash = openContentStore(storeDirectory()).putBytes(upload.bytes);
  return NextResponse.json({ hash }, { status: 201 });
}
