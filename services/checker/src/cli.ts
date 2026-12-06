// Checker loop: polls the chain and raises flags until stopped (Ctrl+C).
// Usage: pnpm checker
import { devAccount, openContentStore, vehicleHistoryDeployment } from "@vlh/shared";
import { setTimeout as sleep } from "node:timers/promises";
import { createPublicClient, createWalletClient, http } from "viem";
import { foundry } from "viem/chains";
import { createChecker } from "./checker.ts";
import { readCheckerServiceConfig } from "./config.ts";

const config = readCheckerServiceConfig();
const deployment = vehicleHistoryDeployment(config.chainId);
const transport = http(config.rpcUrl);
const checker = createChecker({
  publicClient: createPublicClient({ chain: foundry, transport }),
  walletClient: createWalletClient({
    account: devAccount(config.checkerAccountIndex, config),
    chain: foundry,
    transport,
  }),
  contractAddress: deployment.vehicleHistory,
  deploymentBlock: BigInt(deployment.deploymentBlock),
  store: openContentStore(config.storeDirectory),
  config: config.checker,
  statePath: config.statePath,
});

console.log(
  `Checker watching ${deployment.vehicleHistory}; polling every ${config.checker.pollIntervalMs} ms.`,
);
for (;;) {
  const raised = await checker.processNewEvents();
  for (const flag of raised) {
    console.log(`Raised ${flag.reason} on record ${flag.recordId} (flag ${flag.flagId}).`);
  }
  await sleep(config.checker.pollIntervalMs);
}
