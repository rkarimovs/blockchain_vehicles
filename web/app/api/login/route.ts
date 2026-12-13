// POST /api/login: the login form (ADR-0009). Checks the demo password, then sets a signed session
// cookie naming the chosen account and opens that account's start page.
import { NextResponse } from "next/server";
import { z } from "zod";
import { LOGIN_NOT_SET_UP, loginAccounts, SESSION_COOKIE, startPage } from "../../../lib/login.ts";
import { isSameOrigin, redirectBack } from "../../../lib/routeResults.ts";
import { loginSettings } from "../../../lib/serverConfig.ts";
import { passwordMatches, sealSession, SESSION_LIFETIME_SECONDS } from "../../../lib/session.ts";

const loginFormSchema = z.object({
  account: z.string().min(1, "Choose an account."),
  password: z.string().min(1, "Enter the password."),
});

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  const form = await request.formData();
  const parsed = loginFormSchema.safeParse({
    account: form.get("account") ?? "",
    password: form.get("password") ?? "",
  });
  if (!parsed.success) {
    return redirectBack(request, "/login", {
      error: parsed.error.issues[0]?.message ?? "The form is incomplete.",
    });
  }
  const settings = loginSettings();
  if (settings === undefined) return redirectBack(request, "/login", { error: LOGIN_NOT_SET_UP });
  const account = loginAccounts().find((entry) => entry.key === parsed.data.account);
  if (account === undefined || !passwordMatches(parsed.data.password, settings.demoPassword)) {
    return redirectBack(request, "/login", {
      error: "The account or password is not right. Try again.",
      account: parsed.data.account,
    });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS;
  const response = redirectBack(request, startPage(account), {});
  response.cookies.set(
    SESSION_COOKIE,
    sealSession(account.key, expiresAt, settings.sessionSecret),
    {
      // Not readable by page scripts, not sent with cross-site posts, HTTPS-only when served on HTTPS.
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(request.url).protocol === "https:",
      path: "/",
      maxAge: SESSION_LIFETIME_SECONDS,
    },
  );
  return response;
}
