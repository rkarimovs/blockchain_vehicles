// POST /api/logout: ends the session by deleting its cookie (ADR-0009).
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../lib/login.ts";
import { isSameOrigin, redirectBack } from "../../../lib/routeResults.ts";

export function POST(request: Request): NextResponse {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  const response = redirectBack(request, "/", {});
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
