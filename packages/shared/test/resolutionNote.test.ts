import { describe, expect, it } from "vitest";
import { resolutionNoteSchema } from "../src/evidence.ts";

describe("resolutionNoteSchema", () => {
  it("accepts a document with the note text", () => {
    expect(resolutionNoteSchema.parse({ note: "Miles entered as km." })).toEqual({
      note: "Miles entered as km.",
    });
  });

  it("refuses a document without a note or with extra fields", () => {
    expect(resolutionNoteSchema.safeParse({}).success).toBe(false);
    expect(resolutionNoteSchema.safeParse({ note: "x", reviewer: "y" }).success).toBe(false);
  });
});
