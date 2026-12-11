// Checker loop: polls the chain and raises flags until stopped (Ctrl+C).
// Usage: pnpm checker
import { connectChain, devAccount, openContentStore, vehicleHistoryDeployment } from "@vlh/shared";
import { setTimeout as sleep } from "node:timers/promises";
import { createWalletClient } from "viem";
import { createChecker } from "./checker.ts";
import { readCheckerServiceConfig } from "./config.ts";

const config = readCheckerServiceConfig();
const deployment = vehicleHistoryDeployment(config.chainId);
const { chain, transport, publicClient } = connectChain(config);
const checker = createChecker({
  publicClient,
  walletClient: createWalletClient({
    account: devAccount(config.checkerAccountIndex, config),
    chain,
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
