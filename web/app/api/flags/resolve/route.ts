// POST /api/flags/resolve: a reviewer resolves a flag with a resolution and a short note. The note
// is stored off-chain; only its hash goes on-chain. Local mode signs as the logged-in reviewer.
import { RESOLUTIONS, resolveFlagCall, sendContractCall, type ResolutionNote } from "@vlh/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginWallet } from "../../../../lib/devSigning.ts";
import { connectLedger, contentStore } from "../../../../lib/ledger.ts";
import { canResolveFlags, currentLogin } from "../../../../lib/login.ts";
import { failureMessage, isSameOrigin, redirectBack } from "../../../../lib/routeResults.ts";

/** Longest resolution note accepted; matches the detail schemas' note limit. */
const MAX_NOTE_LENGTH = 200;

const resolutionFormSchema = z.object({
  flagId: z.coerce.number().int().positive("Choose a flag to resolve."),
  resolution: z
    .enum(RESOLUTIONS, "Choose a resolution.")
    .refine((name) => name !== "None", "Choose a resolution."),
  note: z
    .string()
    .trim()
    .min(1, "Write a short note explaining the resolution.")
    .max(MAX_NOTE_LENGTH, `Keep the note under ${MAX_NOTE_LENGTH} characters.`),
});

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request))
    return new NextResponse("Cross-site form posts are not accepted.", { status: 403 });
  const login = await currentLogin();
  if (login === undefined || !canResolveFlags(login)) {
    return redirectBack(request, "/review", { error: "Log in as a reviewer to resolve flags." });
  }
  const form = await request.formData();
  const parsed = resolutionFormSchema.safeParse({
    flagId: form.get("flagId"),
    resolution: form.get("resolution"),
    note: form.get("note") ?? "",
  });
  if (!parsed.success) {
    return redirectBack(request, "/review", {
      error: parsed.error.issues[0]?.message ?? "The form is incomplete.",
    });
  }
  const { flagId, resolution, note } = parsed.data;
  try {
    const ledger = connectLedger();
    const noteHash = contentStore().putJson({ note } satisfies ResolutionNote);
    const call = resolveFlagCall(flagId, resolution, noteHash);
    await sendContractCall(
      ledger.publicClient,
      loginWallet(ledger, login),
      ledger.contractAddress,
      call,
    );
    return redirectBack(request, "/review", { resolved: flagId });
  } catch (error) {
    return redirectBack(request, "/review", { error: failureMessage("Flag resolution", error) });
  }
}
