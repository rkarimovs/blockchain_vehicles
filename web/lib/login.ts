// Who is logged in, and what they may do (ADR-0009). Local mode only: the accounts are the consortium
// admin and the demo organisations from config/orgs.dev.json, and the server signs for them with
// their dev keys. Reading pages needs no login; submitting, resolving and admin actions do. These
// checks only mirror the contract's access rules (AC1-AC4), which the contract still enforces.
import "server-only";
import { REQUIRED_ROLE, type DevOrganisation } from "@vlh/shared";
import { cookies } from "next/headers";
import { devOrganisations, isLocalMode, loginSettings } from "./serverConfig.ts";
import { openSession } from "./session.ts";

/** Name of the session cookie. */
export const SESSION_COOKIE = "vlh_session";

/** Shown when DEMO_PASSWORD or SESSION_SECRET is missing; only developers run local mode. */
export const LOGIN_NOT_SET_UP =
  "Logging in is not set up: set DEMO_PASSWORD and SESSION_SECRET in .env (see .env.example) and restart the web app.";

/** Account key of the consortium admin; organisations use their orgs.dev.json keys. */
const ADMIN_ACCOUNT = "admin";

/** Someone who can log in: the consortium admin or a demo organisation. */
export type LoginAccount =
  | { kind: "admin"; key: string; name: string }
  | { kind: "organisation"; key: string; name: string; organisation: DevOrganisation };

const SUBMITTING_ROLES = new Set<string>(Object.values(REQUIRED_ROLE));

/**
 * Accounts that can log in, admin first; empty outside local mode. The consistency checker is a
 * service, not a person, so it has no login.
 */
export function loginAccounts(): LoginAccount[] {
  if (!isLocalMode()) return [];
  const organisations = devOrganisations().organisations.filter(
    (organisation) => organisation.role !== "CHECKER_ROLE",
  );
  return [
    { kind: "admin", key: ADMIN_ACCOUNT, name: "Consortium admin" },
    ...organisations.map((organisation) => ({
      kind: "organisation" as const,
      key: organisation.key,
      name: organisation.name,
      organisation,
    })),
  ];
}

/** The logged-in account, or undefined if nobody is logged in or login is not set up. */
export async function currentLogin(): Promise<LoginAccount | undefined> {
  const settings = loginSettings();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (settings === undefined || token === undefined) return undefined;
  const key = openSession(token, settings.sessionSecret, Math.floor(Date.now() / 1000));
  return loginAccounts().find((account) => account.key === key);
}

/** The organisation, if `login` is one whose role submits records (AC2). */
export function submittingOrganisation(
  login: LoginAccount | undefined,
): DevOrganisation | undefined {
  if (login?.kind !== "organisation") return undefined;
  return SUBMITTING_ROLES.has(login.organisation.role) ? login.organisation : undefined;
}

/** True if `login` is a reviewer, the only role that resolves flags (AC3). */
export function canResolveFlags(login: LoginAccount | undefined): boolean {
  return login?.kind === "organisation" && login.organisation.role === "REVIEWER_ROLE";
}

/** True if `login` is the consortium admin (AC4). */
export function isAdmin(login: LoginAccount | undefined): boolean {
  return login?.kind === "admin";
}

/** The page an account starts on after logging in. */
export function startPage(login: LoginAccount): string {
  if (isAdmin(login)) return "/admin";
  return canResolveFlags(login) ? "/review" : "/submit";
}
