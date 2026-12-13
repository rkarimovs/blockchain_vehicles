import type { DevOrganisation } from "@vlh/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canResolveFlags,
  isAdmin,
  loginAccounts,
  startPage,
  submittingOrganisation,
  type LoginAccount,
} from "../lib/login.ts";

const ADMIN: LoginAccount = { kind: "admin", key: "admin", name: "Consortium admin" };

function organisationLogin(role: DevOrganisation["role"]): LoginAccount {
  const organisation: DevOrganisation = {
    key: "someOrganisation",
    accountIndex: 2,
    name: "Some organisation",
    role,
    countryCode: "LV",
  };
  return { kind: "organisation", key: organisation.key, name: organisation.name, organisation };
}

function useChain(chainId: string): void {
  vi.stubEnv("RPC_URL", "http://127.0.0.1:8545");
  vi.stubEnv("CHAIN_ID", chainId);
  vi.stubEnv("NETWORK_MODE", "local");
  vi.stubEnv("CONSORTIUM_ID_KEY", "test-key");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("loginAccounts", () => {
  it("lists the admin first and every demo organisation except the checker service", () => {
    useChain("31337");
    const accounts = loginAccounts();
    expect(accounts[0]).toEqual(ADMIN);
    const roles = accounts.flatMap((account) =>
      account.kind === "organisation" ? [account.organisation.role] : [],
    );
    expect(roles).toContain("GARAGE_ROLE");
    expect(roles).toContain("REVIEWER_ROLE");
    expect(roles).not.toContain("CHECKER_ROLE");
  });

  it("offers no logins outside a local chain, so nobody can sign with dev keys there", () => {
    useChain("421614");
    expect(loginAccounts()).toEqual([]);
  });
});

describe("permissions", () => {
  it("lets organisations with a submitting role submit records (AC2)", () => {
    expect(submittingOrganisation(organisationLogin("GARAGE_ROLE"))?.role).toBe("GARAGE_ROLE");
    expect(submittingOrganisation(organisationLogin("REVIEWER_ROLE"))).toBeUndefined();
    expect(submittingOrganisation(ADMIN)).toBeUndefined();
    expect(submittingOrganisation(undefined)).toBeUndefined();
  });

  it("lets only reviewers resolve flags (AC3)", () => {
    expect(canResolveFlags(organisationLogin("REVIEWER_ROLE"))).toBe(true);
    expect(canResolveFlags(organisationLogin("GARAGE_ROLE"))).toBe(false);
    expect(canResolveFlags(ADMIN)).toBe(false);
    expect(canResolveFlags(undefined)).toBe(false);
  });

  it("lets only the admin manage the consortium (AC4)", () => {
    expect(isAdmin(ADMIN)).toBe(true);
    expect(isAdmin(organisationLogin("REVIEWER_ROLE"))).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it("starts each account on the page where it can act", () => {
    expect(startPage(ADMIN)).toBe("/admin");
    expect(startPage(organisationLogin("REVIEWER_ROLE"))).toBe("/review");
    expect(startPage(organisationLogin("INSURER_ROLE"))).toBe("/submit");
  });
});
