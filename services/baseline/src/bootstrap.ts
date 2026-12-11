// Sets up a fresh baseline with the demo organisations from orgs.dev.json (same accounts as the
// ledger demo) and returns the API keys. Keys exist only in memory and, for the CLI, in a
// git-ignored file under data/.
import { devAccount, type DevOrganisations, type NetworkSettings } from "@vlh/shared";
import type { BaselineService } from "./service.ts";

/** API keys by actor key ("admin" and each organisation key). */
export type BaselineKeys = Record<string, string>;

/** Initialises the admin and registers every demo organisation; returns their API keys. */
export function bootstrapBaseline(
  service: BaselineService,
  organisations: DevOrganisations,
  network: NetworkSettings,
): BaselineKeys {
  // devAccount refuses unless the network is local Anvil; only the public address is used here.
  const addressOf = (index: number) => devAccount(index, network).address;
  const adminAccount = addressOf(organisations.adminAccountIndex);
  const keys: BaselineKeys = { admin: service.initialise(adminAccount) };
  for (const organisation of organisations.organisations) {
    const apiKey = service.registerOrganisation(adminAccount, {
      account: addressOf(organisation.accountIndex),
      role: organisation.role,
      name: organisation.name,
      countryCode: organisation.countryCode,
    });
    if (apiKey !== null) keys[organisation.key] = apiKey;
  }
  return keys;
}
