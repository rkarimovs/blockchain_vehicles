// Local-mode signing (SPEC.md §6.4): the server signs with an organisation's Anvil dev key. In a
// real deployment each organisation signs with its own wallet or HSM; on any other chain these
// functions refuse to run.
import "server-only";
import { devAccount, type DevOrganisation, type SigningWallet } from "@vlh/shared";
import { createWalletClient, http } from "viem";
import type { Ledger } from "./ledger.ts";
import { chainSettings, devOrganisations, isLocalMode } from "./serverConfig.ts";

/** Thrown when a signing route is called outside local mode. */
export class SigningDisabledError extends Error {
  constructor() {
    super("Server-side signing is only available on the local demo chain.");
  }
}

/** The demo organisations the "act as" selector lists; empty outside local mode. */
export function actAsOrganisations(): DevOrganisation[] {
  return isLocalMode() ? devOrganisations().organisations : [];
}

function walletForIndex(ledger: Ledger, accountIndex: number): SigningWallet {
  if (!isLocalMode()) throw new SigningDisabledError();
  // devAccount checks the network again and refuses unless it is local Anvil.
  const account = devAccount(accountIndex, chainSettings());
  const chain = ledger.publicClient.chain;
  if (chain === undefined) throw new Error("The ledger client has no chain configured.");
  return createWalletClient({ account, chain, transport: http(chainSettings().rpcUrl) });
}

/** Wallet of the demo organisation with `key`, or undefined if there is none. */
export function organisationWallet(ledger: Ledger, key: string): SigningWallet | undefined {
  const organisation = actAsOrganisations().find((entry) => entry.key === key);
  return organisation === undefined ? undefined : walletForIndex(ledger, organisation.accountIndex);
}

/** Wallet of the first demo organisation holding `role`, e.g. the review desk. */
export function walletForRole(ledger: Ledger, role: DevOrganisation["role"]): SigningWallet {
  const organisation = actAsOrganisations().find((entry) => entry.role === role);
  if (organisation === undefined) throw new SigningDisabledError();
  return walletForIndex(ledger, organisation.accountIndex);
}

/** Wallet of the consortium admin. */
export function adminWallet(ledger: Ledger): SigningWallet {
  return walletForIndex(ledger, devOrganisations().adminAccountIndex);
}
