// Local-mode signing (SPEC.md §6.4): the server signs with the logged-in account's dev key
// (ADR-0009). In a real deployment each organisation signs with its own wallet or HSM; on any
// other chain this refuses to run.
import "server-only";
import { devAccount, type SigningWallet } from "@vlh/shared";
import { createWalletClient, http } from "viem";
import type { Ledger } from "./ledger.ts";
import type { LoginAccount } from "./login.ts";
import { chainSettings, devOrganisations, isLocalMode } from "./serverConfig.ts";

/** Thrown when a signing route is called outside local mode. */
export class SigningDisabledError extends Error {
  constructor() {
    super("Server-side signing is only available on the local demo chain.");
  }
}

/** Wallet of the logged-in account: the admin's or its organisation's dev key. */
export function loginWallet(ledger: Ledger, login: LoginAccount): SigningWallet {
  if (!isLocalMode()) throw new SigningDisabledError();
  const accountIndex =
    login.kind === "admin" ? devOrganisations().adminAccountIndex : login.organisation.accountIndex;
  // devAccount checks the network again and refuses unless it is a local chain.
  const account = devAccount(accountIndex, chainSettings());
  const chain = ledger.publicClient.chain;
  if (chain === undefined) throw new Error("The ledger client has no chain configured.");
  return createWalletClient({ account, chain, transport: http(chainSettings().rpcUrl) });
}
