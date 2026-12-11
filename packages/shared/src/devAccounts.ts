import { mnemonicToAccount, type HDAccount } from "viem/accounts";

/** Chain ID of a local Anvil chain. */
export const LOCAL_CHAIN_ID = 31337;

// Anvil's default mnemonic. It is public and gives the same 20 accounts on every local chain;
// it protects nothing and must never be used on any other network.
const ANVIL_DEFAULT_MNEMONIC = "test test test test test test test test test test test junk";

/** Network settings that decide whether dev accounts may be used. */
export interface NetworkSettings {
  networkMode: string;
  chainId: number;
}

/**
 * Returns Anvil dev account `index`. Refuses unless NETWORK_MODE is "local" and the chain ID is
 * 31337, so dev keys can never sign on a real network.
 */
export function devAccount(index: number, network: NetworkSettings): HDAccount {
  if (network.networkMode !== "local" || network.chainId !== LOCAL_CHAIN_ID) {
    throw new Error("Dev accounts are only available with NETWORK_MODE=local and CHAIN_ID=31337.");
  }
  return mnemonicToAccount(ANVIL_DEFAULT_MNEMONIC, { addressIndex: index });
}
