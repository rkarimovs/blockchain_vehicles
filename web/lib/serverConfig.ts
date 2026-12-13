// The one place the web app reads server-side configuration. Never import from client code.
import "server-only";
import {
  demoVehiclesSchema,
  devOrganisationsSchema,
  isLocalNetwork,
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
  // Demo login (ADR-0009); without both, nobody can log in and the signing pages say why.
  DEMO_PASSWORD: z.string().min(8).optional(),
  SESSION_SECRET: z.string().min(32).optional(),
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

/** True only on a local chain (Anvil or local Besu), where the server may sign with dev keys. */
export function isLocalMode(): boolean {
  return isLocalNetwork(chainSettings());
}

/** The secret key for vehicle IDs (SPEC.md §4.1). */
export function consortiumIdKey(): string {
  return environment().CONSORTIUM_ID_KEY;
}

/** The demo password and the key that signs session cookies, or undefined if either is unset. */
export function loginSettings(): { demoPassword: string; sessionSecret: string } | undefined {
  const { DEMO_PASSWORD, SESSION_SECRET } = environment();
  if (DEMO_PASSWORD === undefined || SESSION_SECRET === undefined) return undefined;
  return { demoPassword: DEMO_PASSWORD, sessionSecret: SESSION_SECRET };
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

/** config/demo-fleet.json: the generated test vehicles (pnpm seed:fleet), same format. */
export function demoFleet(): z.infer<typeof demoVehiclesSchema> {
  return loadJsonConfig(join(REPOSITORY_ROOT, "config/demo-fleet.json"), demoVehiclesSchema);
}
