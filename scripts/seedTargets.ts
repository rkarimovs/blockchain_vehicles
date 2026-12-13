// Where the seed scripts load vehicles: the deployment the web app uses on the configured chain,
// or the running baseline service. Shared by seed, seed:baseline and seed:fleet.
import { BaselineRequestError, createBaselineClient, readBaselineCliConfig } from "@vlh/baseline";
import { loadJsonConfig, openContentStore, vehicleHistoryDeployment } from "@vlh/shared";
import { z } from "zod";
import { connectLocalChain } from "./chain.ts";
import {
  DATA_PATHS,
  readChainConfig,
  readCheckerConfig,
  readConsortiumIdKey,
  readDevOrganisations,
} from "./config.ts";
import { createBaselineBackend } from "./scenarios/baselineBackend.ts";
import type { DeploymentSetup } from "./scenarios/environment.ts";
import type { ExecutionContext } from "./scenarios/executor.ts";

/** The deployment written by pnpm contracts:deploy:local for the chain in RPC_URL and CHAIN_ID. */
export async function localDeployment(): Promise<DeploymentSetup> {
  const chain = await connectLocalChain(readChainConfig());
  const deployment = vehicleHistoryDeployment(chain.chainId);
  return {
    chain,
    contractAddress: deployment.vehicleHistory,
    deploymentBlock: BigInt(deployment.deploymentBlock),
    organisations: readDevOrganisations(),
    store: openContentStore(DATA_PATHS.storeDirectory),
    consortiumIdKey: readConsortiumIdKey(),
    checkerConfig: readCheckerConfig(),
    checkerStatePath: DATA_PATHS.checkerStatePath,
  };
}

/** The running baseline service, its address and a context that writes to it with its API keys. */
export function runningBaseline(): { baseUrl: string; context: ExecutionContext } {
  const config = readBaselineCliConfig();
  const baseUrl = `http://127.0.0.1:${config.port}`;
  const backend = createBaselineBackend({
    baseUrl,
    keys: loadJsonConfig(config.keysPath, z.record(z.string(), z.string())),
    organisations: config.organisations,
    network: config.network,
  });
  const context = {
    backend,
    store: openContentStore(config.storeDirectory),
    consortiumIdKey: readConsortiumIdKey(),
  };
  return { baseUrl, context };
}

/** True if the baseline holds any record; throws a plain message if it is not running. */
export async function baselineHasRecords(baseUrl: string): Promise<boolean> {
  try {
    await createBaselineClient(baseUrl).record(1);
    return true;
  } catch (error) {
    if (error instanceof BaselineRequestError) {
      if (error.errorName === "RecordNotFound") return false;
      throw error;
    }
    throw new Error(`Could not reach the baseline at ${baseUrl}; start it with pnpm baseline.`, {
      cause: error,
    });
  }
}
