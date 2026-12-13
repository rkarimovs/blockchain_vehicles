import { z } from "zod";
import { VIN_PATTERN } from "./vin.ts";

const MAX_DESCRIPTION_LENGTH = 120;

/**
 * Schema of config/demo-vehicles.json (one synthetic vehicle per demo scenario, S1 to S13) and
 * config/demo-fleet.json (the generated test vehicles, F01 to F30).
 */
export const demoVehiclesSchema = z.array(
  z.strictObject({
    scenarioId: z.string().regex(/^[SF]\d+$/),
    vin: z.string().regex(VIN_PATTERN),
    description: z.string().min(1).max(MAX_DESCRIPTION_LENGTH),
  }),
);
/** Validated contents of config/demo-vehicles.json or config/demo-fleet.json. */
export type DemoVehicles = z.infer<typeof demoVehiclesSchema>;
