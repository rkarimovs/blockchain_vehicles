// The one place scripts read their configuration: environment variables, config files and paths.
import {
  checkerConfigSchema,
  demoVehiclesSchema,
  devOrganisationsSchema,
  loadJsonConfig,
  type CheckerConfig,
  type DevOrganisations,
} from "@vlh/shared";
import { join } from "node:path";
import { z } from "zod";

/** Repository root, resolved from this file's location. */
export const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** The generated test fleet's VINs and descriptions, written by pnpm seed:fleet. */
export const DEMO_FLEET_PATH = join(REPOSITORY_ROOT, "config/demo-fleet.json");

/** Runtime data locations (git-ignored), shared with the checker service and the web app. */
export const DATA_PATHS = {
  storeDirectory: join(REPOSITORY_ROOT, "data/store"),
  checkerStatePath: join(REPOSITORY_ROOT, "data/checker-state.json"),
} as const;

const consortiumKeySchema = z.object({
  CONSORTIUM_ID_KEY: z.string().min(1, "Set CONSORTIUM_ID_KEY in .env (see .env.example)."),
});

const chainSchema = z.object({
  RPC_URL: z.url(),
  CHAIN_ID: z.coerce.number().int().positive(),
  NETWORK_MODE: z.string().min(1),
});

/** Returns the consortium ID key, or throws with a message naming the missing variable. */
export function readConsortiumIdKey(): string {
  return consortiumKeySchema.parse(process.env).CONSORTIUM_ID_KEY;
}

/** Chain settings for scripts that talk to a node. */
export interface ChainConfig {
  rpcUrl: string;
  chainId: number;
  networkMode: string;
}

/** Returns the validated chain settings from RPC_URL, CHAIN_ID and NETWORK_MODE. */
export function readChainConfig(): ChainConfig {
  const environment = chainSchema.parse(process.env);
  return {
    rpcUrl: environment.RPC_URL,
    chainId: environment.CHAIN_ID,
    networkMode: environment.NETWORK_MODE,
  };
}

/** config/orgs.dev.json: demo organisations and their Anvil account indices. */
export function readDevOrganisations(): DevOrganisations {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/orgs.dev.json"), devOrganisationsSchema);
}

/** config/checker.json: checker thresholds. */
export function readCheckerConfig(): CheckerConfig {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/checker.json"), checkerConfigSchema);
}

/** The synthetic VIN of a demo scenario, from config/demo-vehicles.json. */
export function demoVin(scenarioId: string): string {
  const vehicles = loadJsonConfig(
    join(REPOSITORY_ROOT, "config/demo-vehicles.json"),
    demoVehiclesSchema,
  );
  const vehicle = vehicles.find((candidate) => candidate.scenarioId === scenarioId);
  if (vehicle === undefined) {
    throw new Error(`config/demo-vehicles.json has no vehicle for ${scenarioId}.`);
  }
  return vehicle.vin;
}

/** Scenario IDs listed in config/demo-vehicles.json, which the seed script loads. */
export function demoScenarioIds(): string[] {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/demo-vehicles.json"), demoVehiclesSchema).map(
    (vehicle) => vehicle.scenarioId,
  );
}
