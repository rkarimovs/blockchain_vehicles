import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashDocument, hashJson, MAX_STORE_OBJECT_BYTES } from "@vlh/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "../app/api/store/[hash]/route.ts";
import { POST } from "../app/api/store/route.ts";

const URL_BASE = "http://localhost/api/store";
const PDF_BYTES = new TextEncoder().encode("%PDF-1.7 synthetic invoice");

beforeEach(() => {
  process.env["STORE_DIRECTORY"] = mkdtempSync(join(tmpdir(), "vlh-web-store-"));
});

function postJson(body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request(URL_BASE, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function postFile(bytes: Uint8Array<ArrayBuffer>, type: string): Promise<Response> {
  const form = new FormData();
  form.set("file", new File([bytes], "upload", { type }));
  return POST(new Request(URL_BASE, { method: "POST", body: form }));
}

function get(hash: string): Promise<Response> {
  return GET(new Request(`${URL_BASE}/${hash}`), { params: Promise.resolve({ hash }) });
}

describe("POST /api/store", () => {
  it("stores JSON under its canonical hash", async () => {
    const response = await postJson({ result: "pass", defects: [] });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ hash: hashJson({ defects: [], result: "pass" }) });
  });

  it("stores an accepted file under keccak256 of its bytes", async () => {
    const response = await postFile(PDF_BYTES, "application/pdf");
    expect(await response.json()).toEqual({ hash: hashDocument(PDF_BYTES) });
  });

  it("rejects a mismatch with the client-supplied hash", async () => {
    const response = await postJson({ a: 1 }, { "x-expected-hash": `0x${"00".repeat(32)}` });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "The uploaded content does not match the expected hash.",
    });
  });

  it("accepts a matching client-supplied hash", async () => {
    const response = await postJson({ a: 1 }, { "x-expected-hash": hashJson({ a: 1 }) });
    expect(response.status).toBe(201);
  });

  it("rejects a file type that is not accepted", async () => {
    const response = await postFile(new TextEncoder().encode("<html></html>"), "text/html");
    expect(response.status).toBe(415);
  });

  it("rejects a file whose content does not match its declared type", async () => {
    const response = await postFile(new TextEncoder().encode("not a pdf"), "application/pdf");
    expect(response.status).toBe(400);
  });

  it("rejects a file larger than 10 MB", async () => {
    const response = await postFile(new Uint8Array(MAX_STORE_OBJECT_BYTES + 1), "text/plain");
    expect(response.status).toBe(413);
  });
});

describe("GET /api/store/<hash>", () => {
  it("returns stored JSON with a JSON content type", async () => {
    const { hash } = (await (await postJson({ a: 1 })).json()) as { hash: string };
    const response = await get(hash);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ a: 1 });
  });

  it("returns 404 for a well-formed hash with nothing stored", async () => {
    expect((await get(`0x${"ab".repeat(32)}`)).status).toBe(404);
  });

  it.each(["..%2F..%2Fetc%2Fpasswd", "../secret", `0x${"AB".repeat(32)}`])(
    "returns 400 for the malformed hash %s",
    async (badHash) => {
      expect((await get(badHash)).status).toBe(400);
    },
  );
});
