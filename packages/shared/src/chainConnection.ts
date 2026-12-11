import {
  createPublicClient,
  defineChain,
  http,
  type Chain,
  type HttpTransport,
  type PublicClient,
} from "viem";

/**
 * How often clients poll for new blocks and transaction receipts. viem's default of 4 s would
 * leave every transaction waiting long after the local Besu network's one-second block.
 */
export const CLIENT_POLLING_INTERVAL_MS = 200;

/** Chain, transport and a public client for one RPC endpoint; wallets reuse chain and transport. */
export interface ChainConnection {
  chain: Chain;
  transport: HttpTransport;
  publicClient: PublicClient;
}

/** Connects to the chain at `rpcUrl`, defined from the configured chain ID (Anvil or Besu alike). */
export function connectChain(settings: { rpcUrl: string; chainId: number }): ChainConnection {
  const chain = defineChain({
    id: settings.chainId,
    name: `chain ${settings.chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [settings.rpcUrl] } },
  });
  const transport = http(settings.rpcUrl);
  const publicClient = createPublicClient({
    chain,
    transport,
    pollingInterval: CLIENT_POLLING_INTERVAL_MS,
  });
  return { chain, transport, publicClient };
}
