import { z } from "zod";
import deploymentsJson from "./generated/deployments.json" with { type: "json" };

export { vehicleHistoryAbi } from "./generated/vehicleHistoryAbi.ts";

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/** Schema of one recorded VehicleHistory deployment. */
export const deploymentSchema = z.strictObject({
  vehicleHistory: z
    .string()
    .regex(ADDRESS_PATTERN)
    .transform((value) => value as `0x${string}`),
  deploymentBlock: z.number().int().nonnegative(),
});
/** A recorded VehicleHistory deployment: address and the block it was deployed in. */
export type Deployment = z.infer<typeof deploymentSchema>;

const deploymentsSchema = z.record(z.string(), deploymentSchema);

/** Returns the VehicleHistory deployment recorded for `chainId`, or undefined if there is none. */
export function findVehicleHistoryDeployment(chainId: number): Deployment | undefined {
  return deploymentsSchema.parse(deploymentsJson)[String(chainId)];
}

/** Returns the VehicleHistory deployment recorded for `chainId`, or throws if there is none. */
export function vehicleHistoryDeployment(chainId: number): Deployment {
  const deployment = findVehicleHistoryDeployment(chainId);
  if (deployment === undefined) {
    throw new Error(
      `No VehicleHistory deployment recorded for chain ${chainId}; run the deploy script.`,
    );
  }
  return deployment;
}
