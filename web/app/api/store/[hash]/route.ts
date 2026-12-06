// GET /api/store/<hash>: returns stored content. The hash is validated before any file access.
import { isStoreHash, openContentStore } from "@vlh/shared";
import { NextResponse } from "next/server";
import { storeDirectory } from "../../../../lib/serverConfig.ts";

function contentTypeOf(bytes: Uint8Array): string {
  try {
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return "application/json";
  } catch {
    return "application/octet-stream";
  }
}

/** Answers the stored bytes, 400 for a malformed hash, or 404 if nothing is stored under it. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ hash: string }> },
): Promise<Response> {
  const { hash } = await params;
  if (!isStoreHash(hash)) {
    return NextResponse.json({ error: "That is not a valid document hash." }, { status: 400 });
  }
  const bytes = openContentStore(storeDirectory()).getBytes(hash);
  if (bytes === undefined) {
    return NextResponse.json({ error: "No document is stored under that hash." }, { status: 404 });
  }
  return new Response(new Blob([bytes]), {
    headers: { "content-type": contentTypeOf(bytes), "x-content-type-options": "nosniff" },
  });
}
