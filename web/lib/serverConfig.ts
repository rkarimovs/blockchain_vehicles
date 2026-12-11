// The one place the web app reads server-side configuration. Never import from client code.
import "server-only";
import {
  demoVehiclesSchema,
  devOrganisationsSchema,
  LOCAL_CHAIN_ID,
  loadJsonConfig,
  type DevOrganisations,
} from "@vlh/shared";
import { join } from "node:path";
import { z } from "zod";

// `next dev` and `next build` run with web/ as the working directory.
const REPOSITORY_ROOT = join(process.cwd(), "..");

const environmentSchema = z.object({
  RPC_URL: z.url(),
  CHAIN_ID: z.coerce.number().int().positive(),
  NETWORK_MODE: z.string().min(1),
  CONSORTIUM_ID_KEY: z.string().min(1),
  STORE_DIRECTORY: z.string().min(1).optional(),
});

function environment(): z.infer<typeof environmentSchema> {
  const parsed = environmentSchema.safeParse(process.env);
  if (!parsed.success) {
    // Names the variables only; never their values.
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${names}. See .env.example.`);
  }
  return parsed.data;
}

/** Chain settings: RPC URL, chain ID and network mode. */
export function chainSettings(): { rpcUrl: string; chainId: number; networkMode: string } {
  const { RPC_URL, CHAIN_ID, NETWORK_MODE } = environment();
  return { rpcUrl: RPC_URL, chainId: CHAIN_ID, networkMode: NETWORK_MODE };
}

/** True only on the local Anvil chain, where the server may sign with dev keys (CLAUDE.md). */
export function isLocalMode(): boolean {
  const { networkMode, chainId } = chainSettings();
  return networkMode === "local" && chainId === LOCAL_CHAIN_ID;
}

/** The secret key for vehicle IDs (SPEC.md §4.1). */
export function consortiumIdKey(): string {
  return environment().CONSORTIUM_ID_KEY;
}

/** Directory of the content-addressed store; defaults to data/store at the repository root. */
export function storeDirectory(): string {
  return process.env["STORE_DIRECTORY"] ?? join(REPOSITORY_ROOT, "data/store");
}

/** config/orgs.dev.json; only meaningful in local mode. */
export function devOrganisations(): DevOrganisations {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/orgs.dev.json"), devOrganisationsSchema);
}

/** config/demo-vehicles.json: synthetic VINs with a one-line description each. */
export function demoVehicles(): z.infer<typeof demoVehiclesSchema> {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/demo-vehicles.json"), demoVehiclesSchema);
}
