// Server-side access to the VehicleHistory deployment and the content store.
import "server-only";
import {
  createLedgerReader,
  openContentStore,
  vehicleHistoryDeployment,
  vehicleIdFromVin,
  type ContentStore,
  type LedgerReader,
} from "@vlh/shared";
import {
  createPublicClient,
  defineChain,
  http,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import {
  chainSettings,
  consortiumIdKey,
  demoVehicles,
  isLocalMode,
  storeDirectory,
} from "./serverConfig.ts";

/** A connection to the deployment named in packages/shared for the configured chain. */
export interface Ledger {
  publicClient: PublicClient;
  contractAddress: Address;
  reader: LedgerReader;
}

/** Connects to the configured chain's deployment. */
export function connectLedger(): Ledger {
  const { rpcUrl, chainId } = chainSettings();
  const chain = defineChain({
    id: chainId,
    name: `chain ${chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });
  const deployment = vehicleHistoryDeployment(chainId);
  const reader = createLedgerReader(
    publicClient,
    deployment.vehicleHistory,
    BigInt(deployment.deploymentBlock),
  );
  return { publicClient, contractAddress: deployment.vehicleHistory, reader };
}

/** The content store shared with the checker. */
export function contentStore(): ContentStore {
  return openContentStore(storeDirectory());
}

/** The keyed vehicle ID for a VIN; throws if the VIN is malformed. */
export function vehicleIdOf(vin: string): Hex {
  return vehicleIdFromVin(vin, consortiumIdKey());
}

/** Demo VIN for each vehicle ID, so local pages can link flags to vehicle pages. */
export function demoVinsByVehicleId(): Map<Hex, string> {
  if (!isLocalMode()) return new Map();
  return new Map(demoVehicles().map((vehicle) => [vehicleIdOf(vehicle.vin), vehicle.vin]));
}
