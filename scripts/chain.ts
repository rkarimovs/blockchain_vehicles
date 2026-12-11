// Connects scripts to a local chain (Anvil, or the local Besu network): one public client plus a
// wallet per dev account.
import { connectChain, devAccount, type SigningWallet } from "@vlh/shared";
import { createWalletClient, type PublicClient } from "viem";
import type { ChainConfig } from "./config.ts";

/** A connection to the local chain. */
export interface LocalChain {
  chainId: number;
  publicClient: PublicClient;
  /** Wallet for Anvil dev account `index`; refuses unless the network is local (devAccount). */
  walletFor(index: number): SigningWallet;
}

/** Connects and checks that the node reports the configured chain ID. */
export async function connectLocalChain(config: ChainConfig): Promise<LocalChain> {
  const { chain, transport, publicClient } = connectChain(config);
  const reportedChainId = await publicClient.getChainId();
  if (reportedChainId !== config.chainId) {
    throw new Error(`RPC reports chain ${reportedChainId}, but CHAIN_ID is ${config.chainId}.`);
  }
  return {
    chainId: config.chainId,
    publicClient,
    walletFor: (index) =>
      createWalletClient({ account: devAccount(index, config), chain, transport }),
  };
}
