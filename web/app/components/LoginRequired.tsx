import Link from "next/link";
import { loginAccounts } from "../../lib/login.ts";
import { Notice } from "./Notice.tsx";

/** Shown instead of a page that only one account may use (ADR-0009). */
export function LoginRequired({ account }: { account: string }) {
  if (loginAccounts().length === 0) {
    return <Notice kind="info">This page is only available on the local demo chain.</Notice>;
  }
  return (
    <Notice kind="info">
      This page is only for {account}.{" "}
      <Link className="text-blue-700 underline" href="/login">
        Log in
      </Link>{" "}
      as {account} to use it.
    </Notice>
  );
}
