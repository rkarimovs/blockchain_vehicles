import { z } from "zod";

/** Version written into every evidence document, so a flag can be traced to the rules that raised it. */
export const CHECKER_VERSION = "1.0.0";

/** Evidence stored off-chain for a checker flag (SPEC.md §4.4); its hash goes on-chain. */
export const flagEvidenceSchema = z.strictObject({
  rule: z.enum(["C1", "C2", "C3", "C4"]),
  /** Records compared, in event-time order. */
  recordIds: z.array(z.number().int().positive()).min(1),
  /** Mileage values compared, in the same order as recordIds. */
  values: z.array(z.number().int().nonnegative()),
  /** The rule's computed quantity: km difference (C1, C4), km per day or km (C2), km after
   * converting from miles (C3). */
  computed: z.number(),
  /** True when the two compared readings came from organisations in different countries. */
  crossBorder: z.boolean(),
  checkerVersion: z.string(),
});
/** Evidence for one checker flag. */
export type FlagEvidence = z.infer<typeof flagEvidenceSchema>;
