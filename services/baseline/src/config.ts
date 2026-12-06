// The one place the baseline CLI reads its configuration: environment, config files, paths.
import {
  checkerConfigSchema,
  devOrganisationsSchema,
  loadJsonConfig,
  type CheckerConfig,
  type DevOrganisations,
} from "@vlh/shared";
import { join } from "node:path";
import { z } from "zod";

const REPOSITORY_ROOT = join(import.meta.dirname, "../../..");
const DEFAULT_PORT = 4000;

const environmentSchema = z.object({
  CHAIN_ID: z.coerce.number().int().positive(),
  NETWORK_MODE: z.string().min(1),
  BASELINE_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
  STORE_DIRECTORY: z.string().min(1).optional(),
});

/** Validated settings for the baseline CLI. */
export interface BaselineCliConfig {
  network: { networkMode: string; chainId: number };
  port: number;
  databasePath: string;
  /** Where the CLI writes the demo API keys on first start (git-ignored data/). */
  keysPath: string;
  storeDirectory: string;
  checker: CheckerConfig;
  organisations: DevOrganisations;
}

/** Reads the environment and config files; throws with a message naming what is wrong. */
export function readBaselineCliConfig(): BaselineCliConfig {
  const environment = environmentSchema.parse(process.env);
  return {
    network: { networkMode: environment.NETWORK_MODE, chainId: environment.CHAIN_ID },
    port: environment.BASELINE_PORT,
    databasePath: join(REPOSITORY_ROOT, "data/baseline.sqlite"),
    keysPath: join(REPOSITORY_ROOT, "data/baseline-keys.json"),
    storeDirectory: environment.STORE_DIRECTORY ?? join(REPOSITORY_ROOT, "data/store"),
    checker: loadJsonConfig(join(REPOSITORY_ROOT, "config/checker.json"), checkerConfigSchema),
    organisations: loadJsonConfig(
      join(REPOSITORY_ROOT, "config/orgs.dev.json"),
      devOrganisationsSchema,
    ),
  };
}
