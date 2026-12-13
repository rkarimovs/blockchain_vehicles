// Demo login sessions (ADR-0009): a cookie holding the logged-in account key and an expiry time,
// signed with HMAC-SHA256 so a browser cannot change it. Node's crypto only, no session store.
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** How long a login lasts. */
export const SESSION_LIFETIME_SECONDS = 8 * 60 * 60;

const sessionSchema = z.object({ account: z.string().min(1), expiresAt: z.number().int() });

function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

/** A signed token naming `account`, valid until `expiresAt` (Unix seconds). */
export function sealSession(account: string, expiresAt: number, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ account, expiresAt })).toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

/**
 * The account key in `token`, or undefined if the token is malformed, signed with another
 * secret, changed in any way, or expired at `now` (Unix seconds).
 */
export function openSession(token: string, secret: string, now: number): string | undefined {
  const [payload, signed, ...rest] = token.split(".");
  if (payload === undefined || signed === undefined || rest.length > 0) return undefined;
  const expected = signature(payload, secret);
  const given = Buffer.from(signed, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    // Unreachable with a valid signature unless the secret leaked; treat it as no session.
    return undefined;
  }
  const session = sessionSchema.safeParse(decoded);
  if (!session.success || session.data.expiresAt <= now) return undefined;
  return session.data.account;
}

/** Compares a typed password with the demo password in constant time. */
export function passwordMatches(typed: string, expected: string): boolean {
  // Hashing first gives both sides the same length, which timingSafeEqual needs.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(typed), digest(expected));
}
