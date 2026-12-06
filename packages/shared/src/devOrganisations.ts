import { z } from "zod";
import { ORGANISATION_ROLES } from "./contract.ts";

/** Schema of config/orgs.dev.json: the demo organisations and their Anvil dev account indices. */
export const devOrganisationsSchema = z.strictObject({
  /** Account index of the consortium secretariat (admin); not registered as an organisation. */
  adminAccountIndex: z.number().int().nonnegative(),
  /** An account that is never registered, for unauthorised-submission scenarios. */
  outsiderAccountIndex: z.number().int().nonnegative(),
  organisations: z.array(
    z.strictObject({
      /** Short identifier used by scenario steps, e.g. "garageLv". */
      key: z.string().regex(/^[a-z][A-Za-z]*$/),
      accountIndex: z.number().int().positive(),
      name: z.string().min(1).max(64),
      role: z.enum(ORGANISATION_ROLES),
      countryCode: z.string().regex(/^[A-Z]{2}$/),
    }),
  ),
});
/** Validated contents of config/orgs.dev.json. */
export type DevOrganisations = z.infer<typeof devOrganisationsSchema>;
/** One demo organisation. */
export type DevOrganisation = DevOrganisations["organisations"][number];
