// POST /api/admin: the admin page's forms (register, deactivate, pause, unpause). Local mode signs
// as the logged-in consortium admin; anywhere else the request is refused.
import { ORGANISATION_ROLES, roleId, sendContractCall, type ContractCall } from "@vlh/shared";
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { z } from "zod";
import { loginWallet } from "../../../lib/devSigning.ts";
import { connectLedger } from "../../../lib/ledger.ts";
import { currentLogin, isAdmin } from "../../../lib/login.ts";
import { failureMessage, isSameOrigin, redirectBack } from "../../../lib/routeResults.ts";

const account = z
  .string()
  .trim()
  .refine((value) => isAddress(value), "Enter an account address (0x followed by 40 hex digits).")
  .transform((value) => getAddress(value));

const adminFormSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    account,
    role: z.enum(ORGANISATION_ROLES, "Choose a role."),
    name: z
      .string()
      .trim()
      .min(1, "Enter the organisation's name.")
      .max(64, "Keep the name to 64 characters."),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Enter a two-letter country code, for example LV."),
  }),
  z.object({ action: z.literal("deactivate"), account }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("unpause") }),
]);

type AdminForm = z.infer<typeof adminFormSchema>;

function contractCall(form: AdminForm): ContractCall {
  switch (form.action) {
    case "register":
      return {
        functionName: "registerOrganisation",
        args: [form.account, roleId(form.role), form.name, form.countryCode],
      };
    case "deactivate":
      return { functionName: "deactivateOrganisation", args: [form.account] };
    case "pause":
    case "unpause":
      return { functionName: form.action, args: [] };
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  const login = await currentLogin();
  if (login === undefined || !isAdmin(login)) {
    return redirectBack(request, "/admin", { error: "Log in as the consortium admin." });
  }
  const parsed = adminFormSchema.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) {
    return redirectBack(request, "/admin", {
      error: parsed.error.issues[0]?.message ?? "The form is incomplete.",
    });
  }
  try {
    const ledger = connectLedger();
    await sendContractCall(
      ledger.publicClient,
      loginWallet(ledger, login),
      ledger.contractAddress,
      contractCall(parsed.data),
    );
    return redirectBack(request, "/admin", { done: parsed.data.action });
  } catch (error) {
    return redirectBack(request, "/admin", {
      error: failureMessage(`Admin ${parsed.data.action}`, error),
    });
  }
}
