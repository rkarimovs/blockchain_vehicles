import { ORGANISATION_ROLES } from "@vlh/shared";
import Link from "next/link";
import { CountryFlag } from "../components/CountryFlag.tsx";
import { Notice } from "../components/Notice.tsx";
import { formatTime, ROLE_LABELS } from "../../lib/labels.ts";
import { connectLedger } from "../../lib/ledger.ts";
import { currentLogin, isAdmin, loginAccounts } from "../../lib/login.ts";

export const dynamic = "force-dynamic";

const DONE_MESSAGES: Readonly<Record<string, string>> = {
  register: "Organisation registered.",
  deactivate: "Organisation deactivated. Its records stay on the ledger.",
  pause: "Ledger paused: submissions and flag changes are stopped; reading still works.",
  unpause: "Ledger unpaused.",
};

const INPUT = "mt-1 rounded border border-slate-400 px-2 py-1";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; done?: string }>;
}) {
  const params = await searchParams;
  const { reader } = connectLedger();
  const [organisations, paused] = await Promise.all([
    reader.readOrganisations(),
    reader.isPaused(),
  ]);
  const canSign = isAdmin(await currentLogin());
  return (
    <>
      <h1 className="text-2xl font-semibold">Consortium admin</h1>
      {params.error !== undefined && <Notice kind="error">{params.error}</Notice>}
      {params.done !== undefined && DONE_MESSAGES[params.done] !== undefined && (
        <Notice kind="success">{DONE_MESSAGES[params.done]}</Notice>
      )}
      {!canSign && (
        <Notice kind="info">
          {loginAccounts().length === 0 ? (
            "Admin actions from the browser are only available on the local demo chain."
          ) : (
            <>
              <Link className="text-blue-700 underline" href="/login">
                Log in
              </Link>{" "}
              as the consortium admin to register or deactivate organisations and pause the ledger.
            </>
          )}
        </Notice>
      )}

      <section aria-labelledby="status" className="mt-6">
        <h2 id="status" className="text-lg font-semibold">
          Ledger status
        </h2>
        <p className="mt-1">
          {paused
            ? "Paused: no submissions or flag changes are accepted."
            : "Running: submissions are accepted."}
        </p>
        {canSign && (
          <form action="/api/admin" method="post" className="mt-2">
            <input type="hidden" name="action" value={paused ? "unpause" : "pause"} />
            <button type="submit" className="rounded border border-slate-500 px-3 py-1">
              {paused ? "Unpause the ledger" : "Pause the ledger"}
            </button>
          </form>
        )}
      </section>

      <section aria-labelledby="organisations" className="mt-8">
        <h2 id="organisations" className="text-lg font-semibold">
          Registered organisations (read from the chain)
        </h2>
        <table className="mt-3 w-full border-collapse bg-white text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th scope="col" className="p-2">
                Name
              </th>
              <th scope="col" className="p-2">
                Country
              </th>
              <th scope="col" className="p-2">
                Role
              </th>
              <th scope="col" className="p-2">
                Account
              </th>
              <th scope="col" className="p-2">
                Registered
              </th>
              <th scope="col" className="p-2">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {organisations.map((organisation) => (
              <tr key={organisation.account} className="border-b border-slate-200">
                <td className="p-2">{organisation.name}</td>
                <td className="p-2">
                  <CountryFlag countryCode={organisation.countryCode} />
                </td>
                <td className="p-2">{ROLE_LABELS[organisation.role]}</td>
                <td className="p-2 font-mono text-xs break-all">{organisation.account}</td>
                <td className="p-2">{formatTime(organisation.registeredAt)}</td>
                <td className="p-2">
                  {organisation.active ? "Active" : "Deactivated"}
                  {organisation.active && canSign && (
                    <form action="/api/admin" method="post" className="inline">
                      <input type="hidden" name="action" value="deactivate" />
                      <input type="hidden" name="account" value={organisation.account} />
                      <button
                        type="submit"
                        className="ml-2 text-red-700 underline"
                        aria-label={`Deactivate ${organisation.name}`}
                      >
                        Deactivate
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {canSign && (
        <section aria-labelledby="register" className="mt-8">
          <h2 id="register" className="text-lg font-semibold">
            Register an organisation
          </h2>
          <form
            action="/api/admin"
            method="post"
            className="mt-3 flex flex-wrap items-end gap-4 rounded border border-slate-300 bg-white p-4"
          >
            <input type="hidden" name="action" value="register" />
            <div>
              <label htmlFor="account" className="block text-sm font-medium">
                Account address
              </label>
              <input
                id="account"
                name="account"
                required
                pattern="0x[0-9a-fA-F]{40}"
                className={`${INPUT} w-96 font-mono text-xs`}
              />
            </div>
            <div>
              <label htmlFor="role" className="block text-sm font-medium">
                Role
              </label>
              <select id="role" name="role" required className={INPUT}>
                {ORGANISATION_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="name" className="block text-sm font-medium">
                Name
              </label>
              <input id="name" name="name" required maxLength={64} className={INPUT} />
            </div>
            <div>
              <label htmlFor="countryCode" className="block text-sm font-medium">
                Country code
              </label>
              <input
                id="countryCode"
                name="countryCode"
                required
                maxLength={2}
                pattern="[A-Za-z]{2}"
                className={`${INPUT} w-16 uppercase`}
              />
            </div>
            <button
              type="submit"
              className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
            >
              Register
            </button>
          </form>
        </section>
      )}
    </>
  );
}
