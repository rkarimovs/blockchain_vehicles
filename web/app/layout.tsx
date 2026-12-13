import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  canResolveFlags,
  currentLogin,
  isAdmin,
  loginAccounts,
  type LoginAccount,
} from "../lib/login.ts";
import "flag-icons/css/flag-icons.min.css";
import "./globals.css";

// Network mode decides what every page shows (signing forms, demo list), so read it per request
// rather than freezing the build machine's settings into static pages.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vehicle lifecycle history",
  description:
    "Who reported what about a vehicle, and when. A course prototype with synthetic data.",
};

/** Header links; review and admin appear only to the one account that may use them. */
const NAVIGATION: { href: string; label: string; shownTo?: (login: LoginAccount) => boolean }[] = [
  { href: "/", label: "Search" },
  { href: "/submit", label: "Submit a record" },
  { href: "/review", label: "Review flags", shownTo: canResolveFlags },
  { href: "/verify", label: "Check a document" },
  { href: "/admin", label: "Admin", shownTo: isAdmin },
];

export default async function RootLayout({ children }: { children: ReactNode }) {
  const login = await currentLogin();
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <nav
            aria-label="Main"
            className="mx-auto flex max-w-5xl flex-wrap items-center gap-6 px-4 py-3"
          >
            <Link href="/" className="font-semibold">
              Vehicle lifecycle history
            </Link>
            <ul className="flex flex-wrap gap-4 text-sm">
              {NAVIGATION.filter(
                (item) =>
                  item.shownTo === undefined || (login !== undefined && item.shownTo(login)),
              ).map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-blue-700 hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <LoginStatus login={login} />
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}

/** Who is logged in, with a log-out button; a log-in link otherwise. Nothing outside local mode. */
function LoginStatus({ login }: { login: LoginAccount | undefined }) {
  if (login !== undefined) {
    return (
      <form action="/api/logout" method="post" className="ml-auto flex items-center gap-3 text-sm">
        <span className="text-slate-700">Logged in as {login.name}</span>
        <button type="submit" className="rounded border border-slate-400 px-2 py-0.5">
          Log out
        </button>
      </form>
    );
  }
  if (loginAccounts().length === 0) return null;
  return (
    <Link href="/login" className="ml-auto text-sm text-blue-700 hover:underline">
      Log in
    </Link>
  );
}
