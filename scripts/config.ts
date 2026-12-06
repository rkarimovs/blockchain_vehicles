// The one place scripts read their configuration from the environment (validated with zod).
import { z } from "zod";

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
