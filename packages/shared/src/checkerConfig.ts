import { z } from "zod";

/** Schema of config/checker.json: rule thresholds and the polling interval of the checker loop. */
export const checkerConfigSchema = z.strictObject({
  /** C2: largest plausible average distance per day between readings at least a day apart. */
  maxKmPerDay: z.number().positive(),
  /** C2: largest plausible distance between two readings less than a day apart. */
  maxKmSameDay: z.number().positive(),
  /** How often the checker loop polls the chain for new events. */
  pollIntervalMs: z.number().int().positive(),
});
/** Validated checker configuration. */
export type CheckerConfig = z.infer<typeof checkerConfigSchema>;
