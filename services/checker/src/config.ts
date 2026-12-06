// The one place the checker service reads its configuration: environment, config files, paths.
import {
  checkerConfigSchema,
  devOrganisationsSchema,
  loadJsonConfig,
  type CheckerConfig,
} from "@vlh/shared";
import { join } from "node:path";
import { z } from "zod";

const REPOSITORY_ROOT = join(import.meta.dirname, "../../..");

const environmentSchema = z.object({
  RPC_URL: z.url(),
  CHAIN_ID: z.coerce.number().int().positive(),
  NETWORK_MODE: z.string().min(1),
});

/** Validated settings for the checker CLI. */
export interface CheckerServiceConfig {
  rpcUrl: string;
  chainId: number;
  networkMode: string;
  checker: CheckerConfig;
  /** Anvil dev account index of the checker organisation (local mode only). */
  checkerAccountIndex: number;
  storeDirectory: string;
  statePath: string;
}

/** Reads the environment and config files; throws with a message naming what is wrong. */
export function readCheckerServiceConfig(): CheckerServiceConfig {
  const environment = environmentSchema.parse(process.env);
  const organisations = loadJsonConfig(
    join(REPOSITORY_ROOT, "config/orgs.dev.json"),
    devOrganisationsSchema,
  );
  const checkerOrganisation = organisations.organisations.find((o) => o.role === "CHECKER_ROLE");
  if (checkerOrganisation === undefined) {
    throw new Error("config/orgs.dev.json has no organisation with CHECKER_ROLE.");
  }
  return {
    rpcUrl: environment.RPC_URL,
    chainId: environment.CHAIN_ID,
    networkMode: environment.NETWORK_MODE,
    checker: loadJsonConfig(join(REPOSITORY_ROOT, "config/checker.json"), checkerConfigSchema),
    checkerAccountIndex: checkerOrganisation.accountIndex,
    storeDirectory: join(REPOSITORY_ROOT, "data/store"),
    statePath: join(REPOSITORY_ROOT, "data/checker-state.json"),
  };
}
