// Helpers for the form-handling API routes: same-origin check, redirects back to the page with a
// result, and plain error messages (details go to the server log only).
import "server-only";
import { contractErrorName } from "@vlh/shared";
import { NextResponse } from "next/server";
import { SigningDisabledError } from "./devSigning.ts";
import { contractErrorMessage } from "./messages.ts";

/** True when the form was posted from this app, so other sites cannot trigger signing. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || origin === new URL(request.url).origin;
}

/** A 303 redirect to `path` with `params` in the query string. */
export function redirectBack(
  request: Request,
  path: string,
  params: Record<string, string | number>,
): NextResponse {
  const url = new URL(path, request.url);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  return NextResponse.redirect(url, 303);
}

/** A plain message for a failed signing request; logs the detail without user data. */
export function failureMessage(action: string, error: unknown): string {
  if (error instanceof SigningDisabledError) return error.message;
  const errorName = contractErrorName(error);
  console.error(
    `${action} failed: ${errorName ?? (error instanceof Error ? error.name : "unknown")}`,
  );
  return contractErrorMessage(errorName);
}
