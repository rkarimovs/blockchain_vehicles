// Deploys VehicleHistory to the local Anvil chain with dev account 0 as admin, then writes the
// ABI and the deployed address to packages/shared. Refuses to run on any other network.
// Usage: pnpm contracts:deploy:local
import { deployVehicleHistory, readVehicleHistoryArtifact } from "@vlh/shared/artifact";
import { connectLocalChain } from "./chain.ts";
import { readChainConfig } from "./config.ts";
import { writeAbiModule, writeDeployment } from "./contractArtifact.ts";

const ADMIN_ACCOUNT_INDEX = 0;

const chain = await connectLocalChain(readChainConfig());
const admin = chain.walletFor(ADMIN_ACCOUNT_INDEX);
const deployed = await deployVehicleHistory(admin, chain.publicClient, admin.account.address);

writeAbiModule(readVehicleHistoryArtifact().abi);
writeDeployment(chain.chainId, deployed.address, Number(deployed.deploymentBlock));
console.log(`VehicleHistory deployed at ${deployed.address} (block ${deployed.deploymentBlock})`);
console.log(`Admin: ${admin.account.address}; gas used: ${deployed.gasUsed}`);
