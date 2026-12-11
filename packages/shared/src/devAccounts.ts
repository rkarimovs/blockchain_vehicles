import { mnemonicToAccount, type HDAccount } from "viem/accounts";

/** Chain ID of a local Anvil chain. */
export const ANVIL_CHAIN_ID = 31337;
/** Chain ID of the local four-validator Besu network in docker-compose.yml (ADR-0008). */
export const LOCAL_BESU_CHAIN_ID = 1337;
/** The only chains dev accounts may sign on: throwaway networks that run on this machine. */
const LOCAL_CHAIN_IDS: readonly number[] = [ANVIL_CHAIN_ID, LOCAL_BESU_CHAIN_ID];

// Anvil's default mnemonic. It is public and gives the same 20 accounts on every local chain;
// it protects nothing and must never be used on any other network.
const ANVIL_DEFAULT_MNEMONIC = "test test test test test test test test test test test junk";

/** Network settings that decide whether dev accounts may be used. */
export interface NetworkSettings {
  networkMode: string;
  chainId: number;
}

/** True when NETWORK_MODE is "local" and the chain is one of the local chains (Anvil or Besu). */
export function isLocalNetwork(network: NetworkSettings): boolean {
  return network.networkMode === "local" && LOCAL_CHAIN_IDS.includes(network.chainId);
}

/**
 * Returns Anvil dev account `index`. Refuses unless the network is local (isLocalNetwork), so dev
 * keys can never sign on a real network.
 */
export function devAccount(index: number, network: NetworkSettings): HDAccount {
  if (!isLocalNetwork(network)) {
    throw new Error(
      `Dev accounts are only available with NETWORK_MODE=local on a local chain (CHAIN_ID ${LOCAL_CHAIN_IDS.join(" or ")}).`,
    );
  }
  return mnemonicToAccount(ANVIL_DEFAULT_MNEMONIC, { addressIndex: index });
}
