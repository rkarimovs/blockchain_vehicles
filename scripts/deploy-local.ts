// Deploys VehicleHistory to the local Anvil chain with dev account 0 as admin, then writes the
// ABI and the deployed address to packages/shared. Refuses to run on any other network.
// Usage: pnpm contracts:deploy:local
import { devAccount } from "@vlh/shared";
import { createPublicClient, createWalletClient, http } from "viem";
import { foundry } from "viem/chains";
import { readChainConfig } from "./config.ts";
import { readVehicleHistoryArtifact, writeAbiModule, writeDeployment } from "./contractArtifact.ts";

const ADMIN_ACCOUNT_INDEX = 0;

const chainConfig = readChainConfig();
const admin = devAccount(ADMIN_ACCOUNT_INDEX, chainConfig);
const transport = http(chainConfig.rpcUrl);
const publicClient = createPublicClient({ chain: foundry, transport });
const walletClient = createWalletClient({ account: admin, chain: foundry, transport });

const reportedChainId = await publicClient.getChainId();
if (reportedChainId !== chainConfig.chainId) {
  throw new Error(`RPC reports chain ${reportedChainId}, but CHAIN_ID is ${chainConfig.chainId}.`);
}

const { abi, bytecode } = readVehicleHistoryArtifact();
const hash = await walletClient.deployContract({ abi, bytecode, args: [admin.address] });
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success" || receipt.contractAddress == null) {
  throw new Error(`Deployment transaction ${hash} failed.`);
}

writeAbiModule(abi);
writeDeployment(chainConfig.chainId, receipt.contractAddress, Number(receipt.blockNumber));
console.log(`VehicleHistory deployed at ${receipt.contractAddress} (block ${receipt.blockNumber})`);
console.log(`Admin: ${admin.address}; gas used: ${receipt.gasUsed}`);
