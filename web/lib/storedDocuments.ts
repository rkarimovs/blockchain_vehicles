// Reads a reviewer's note from the off-chain store for display; the ledger holds only its hash.
import "server-only";
import { resolutionNoteSchema } from "@vlh/shared";
import { contentStore } from "./ledger.ts";

/** The note's text, or undefined if the document is missing or not a resolution note. */
export function readResolutionNote(noteHash: string): string | undefined {
  const parsed = resolutionNoteSchema.safeParse(contentStore().getJson(noteHash));
  return parsed.success ? parsed.data.note : undefined;
}
