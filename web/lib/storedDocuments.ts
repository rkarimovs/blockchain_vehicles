// Reads the documents a flag points to from the off-chain store, for display: the checker's
// evidence and the reviewer's note. The ledger holds only their hashes.
import "server-only";
import { flagEvidenceSchema, resolutionNoteSchema, type FlagEvidence } from "@vlh/shared";
import { contentStore } from "./ledger.ts";

/**
 * The stored document parsed as JSON, or undefined if it is missing or not JSON. The contract
 * accepts any hash, so a reviewer calling it directly can point a note at an uploaded PDF; that
 * must show as "not in the expected format", not break the vehicle page for every reader.
 */
function readStoredJson(hash: string): unknown {
  try {
    return contentStore().getJson(hash);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

/** The note's text, or undefined if the document is missing or not a resolution note. */
export function readResolutionNote(noteHash: string): string | undefined {
  const parsed = resolutionNoteSchema.safeParse(readStoredJson(noteHash));
  return parsed.success ? parsed.data.note : undefined;
}

/** The checker's evidence, or undefined if the document is missing or not flag evidence. */
export function readFlagEvidence(evidenceHash: string): FlagEvidence | undefined {
  const parsed = flagEvidenceSchema.safeParse(readStoredJson(evidenceHash));
  return parsed.success ? parsed.data : undefined;
}
