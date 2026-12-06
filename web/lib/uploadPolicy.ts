// What the store accepts over HTTP (CLAUDE.md "File store"): small documents of a few types.
import { MAX_STORE_OBJECT_BYTES } from "@vlh/shared";

/** Accepted document types and the leading bytes each must start with (null: no fixed prefix). */
const ACCEPTED_TYPES: Readonly<Record<string, readonly number[] | null>> = {
  "application/pdf": [0x25, 0x50, 0x44, 0x46], // %PDF
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/jpeg": [0xff, 0xd8, 0xff],
  "text/plain": null,
  "application/json": null,
};

/** Why an upload was refused, with the HTTP status to answer. */
export interface UploadRejection {
  status: 400 | 413 | 415;
  message: string;
}

/** Returns a rejection if the file is too large, of an unaccepted type, or not what it claims. */
export function checkUpload(mimeType: string, bytes: Uint8Array): UploadRejection | undefined {
  if (bytes.length > MAX_STORE_OBJECT_BYTES) {
    return { status: 413, message: "The file is larger than 10 MB. Upload a smaller file." };
  }
  if (!(mimeType in ACCEPTED_TYPES)) {
    return { status: 415, message: "Upload a PDF, PNG, JPEG, plain text or JSON file." };
  }
  const prefix = ACCEPTED_TYPES[mimeType];
  if (prefix != null && !prefix.every((byte, index) => bytes[index] === byte)) {
    return { status: 400, message: "The file content does not match its declared type." };
  }
  return undefined;
}

/** True when a declared Content-Length already exceeds the store limit. */
export function isDeclaredTooLarge(contentLength: string | null): boolean {
  return contentLength !== null && Number(contentLength) > MAX_STORE_OBJECT_BYTES;
}
