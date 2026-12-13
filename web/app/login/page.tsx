import { Notice } from "../components/Notice.tsx";
import { ROLE_LABELS } from "../../lib/labels.ts";
import { currentLogin, LOGIN_NOT_SET_UP, loginAccounts } from "../../lib/login.ts";
import { loginSettings } from "../../lib/serverConfig.ts";

export const dynamic = "force-dynamic";

const INPUT = "mt-1 w-full rounded border border-slate-400 px-2 py-1";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string; error?: string }>;
}) {
  const params = await searchParams;
  const accounts = loginAccounts();
  if (accounts.length === 0) {
    return (
      <Notice kind="info">
        Logging in is only available on the local demo chain. In a real deployment each organisation
        signs with its own wallet and never logs in to this server.
      </Notice>
    );
  }
  const login = await currentLogin();
  return (
    <>
      <h1 className="text-2xl font-semibold">Log in</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        Log in as an organisation to submit records or resolve flags, or as the consortium admin to
        manage organisations. Reading histories needs no login. On this demo every account uses the
        same demo password, and the server signs with the account&apos;s demo key.
      </p>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {loginSettings() === undefined && <Notice kind="info">{LOGIN_NOT_SET_UP}</Notice>}
      {login !== undefined && <Notice kind="info">You are logged in as {login.name}.</Notice>}
      <form action="/api/login" method="post" className="mt-6 max-w-md space-y-4">
        <div>
          <label htmlFor="account" className="block text-sm font-medium">
            Account
          </label>
          <select
            id="account"
            name="account"
            required
            defaultValue={params.account ?? ""}
            className={INPUT}
          >
            <option value="" disabled>
              Choose an account
            </option>
            {accounts.map((account) => (
              <option key={account.key} value={account.key}>
                {account.kind === "admin"
                  ? account.name
                  : `${account.name} (${account.organisation.countryCode}, ${ROLE_LABELS[account.organisation.role]})`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className={INPUT}
          />
        </div>
        <button
          type="submit"
          className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Log in
        </button>
      </form>
    </>
  );
}
