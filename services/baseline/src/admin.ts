// Admin and authentication operations of the baseline: the contract's admin functions (AC4) and
// per-organisation API keys standing in for signatures.
import { MAX_NAME_BYTES, type OrganisationRoleName } from "@vlh/shared";
import { getAddress, isAddress, type Address } from "viem";
import { newApiKey, parseApiKey, secretMatches } from "./apiKeys.ts";
import { BaselineError } from "./errors.ts";
import type { Repository } from "./repository.ts";

const COUNTRY_CODE = /^[A-Z]{2}$/;
const ZERO_ACCOUNT: Address = `0x${"0".repeat(40)}`;

/** A new organisation's registry entry. */
export interface OrganisationRegistration {
  account: Address;
  role: OrganisationRoleName;
  name: string;
  countryCode: string;
}

/** Admin operations over one database. */
export function createAdminOperations(repository: Repository, now: () => number) {
  function requireAdmin(caller: Address): void {
    const admin = repository.setting("admin_account");
    if (admin === undefined || admin.toLowerCase() !== caller.toLowerCase()) {
      throw new BaselineError(
        "AccessControlUnauthorizedAccount",
        "Only the consortium admin can do this.",
      );
    }
  }

  function issueKey(account: Address): string {
    const { apiKey, secretHash } = newApiKey(account);
    repository.putKeyHash(account, secretHash);
    return apiKey;
  }

  return {
    /** Sets the admin account (first run only) and returns a new admin API key. */
    initialise(adminAccount: Address): string {
      if (repository.setting("admin_account") !== undefined)
        throw new Error("The baseline is already initialised.");
      repository.setSetting("admin_account", adminAccount);
      return issueKey(adminAccount);
    },

    /** The account an API key belongs to; throws Unauthenticated otherwise. */
    authenticate(apiKey: string): Address {
      const parsed = parseApiKey(apiKey);
      if (parsed === undefined || !isAddress(parsed.account)) {
        throw new BaselineError("Unauthenticated", "Send a valid API key.");
      }
      const account = getAddress(parsed.account);
      const storedHash = repository.keyHash(account);
      if (storedHash === undefined || !secretMatches(parsed.secret, storedHash)) {
        throw new BaselineError("Unauthenticated", "Send a valid API key.");
      }
      return account;
    },

    /** Registers an organisation and returns its new API key, or null if the account has one. */
    registerOrganisation(caller: Address, entry: OrganisationRegistration): string | null {
      requireAdmin(caller);
      if (entry.account === ZERO_ACCOUNT)
        throw new BaselineError("ZeroAccount", "The account is zero.");
      if (repository.organisation(entry.account) !== undefined) {
        throw new BaselineError("AlreadyRegistered", "This account is already registered.");
      }
      if (!COUNTRY_CODE.test(entry.countryCode)) {
        throw new BaselineError("InvalidCountryCode", "Use two capital letters, for example LV.");
      }
      const nameBytes = Buffer.byteLength(entry.name, "utf8");
      if (nameBytes === 0 || nameBytes > MAX_NAME_BYTES) {
        throw new BaselineError(
          "InvalidNameLength",
          `The name must be 1 to ${MAX_NAME_BYTES} bytes.`,
        );
      }
      return repository.transaction(() => {
        repository.insertOrganisation(
          entry.account,
          entry.role,
          entry.name,
          entry.countryCode,
          now(),
        );
        repository.audit(now(), caller, "registerOrganisation", { ...entry });
        return repository.keyHash(entry.account) === undefined ? issueKey(entry.account) : null;
      });
    },

    deactivateOrganisation(caller: Address, account: Address): void {
      requireAdmin(caller);
      const organisation = repository.organisation(account);
      if (organisation === undefined)
        throw new BaselineError("NotRegisteredOrganisation", "Not registered.");
      if (!organisation.active)
        throw new BaselineError("OrganisationInactive", "Already deactivated.");
      repository.transaction(() => {
        repository.deactivateOrganisation(account);
        repository.audit(now(), caller, "deactivateOrganisation", { account });
      });
    },

    setPaused(caller: Address, paused: boolean): void {
      requireAdmin(caller);
      const isPaused = repository.setting("paused") === "true";
      if (paused && isPaused) throw new BaselineError("EnforcedPause", "Already paused.");
      if (!paused && !isPaused) throw new BaselineError("ExpectedPause", "Not paused.");
      repository.transaction(() => {
        repository.setSetting("paused", String(paused));
        repository.audit(now(), caller, paused ? "pause" : "unpause", {});
      });
    },
  };
}
