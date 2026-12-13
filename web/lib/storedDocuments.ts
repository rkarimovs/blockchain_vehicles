// Reads the documents a flag points to from the off-chain store, for display: the checker's
// evidence and the reviewer's note. The ledger holds only their hashes.
import "server-only";
import { flagEvidenceSchema, resolutionNoteSchema, type FlagEvidence } from "@vlh/shared";
import { contentStore } from "./ledger.ts";

/** The note's text, or undefined if the document is missing or not a resolution note. */
export function readResolutionNote(noteHash: string): string | undefined {
  const parsed = resolutionNoteSchema.safeParse(contentStore().getJson(noteHash));
  return parsed.success ? parsed.data.note : undefined;
}

/** The checker's evidence, or undefined if the document is missing or not flag evidence. */
export function readFlagEvidence(evidenceHash: string): FlagEvidence | undefined {
  const parsed = flagEvidenceSchema.safeParse(contentStore().getJson(evidenceHash));
  return parsed.success ? parsed.data : undefined;
}
