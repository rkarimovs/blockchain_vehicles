import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { isLocalMode } from "../lib/serverConfig.ts";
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

const NAVIGATION = [
  { href: "/", label: "Search" },
  { href: "/submit", label: "Submit a record" },
  { href: "/review", label: "Review flags" },
  { href: "/verify", label: "Check a document" },
  { href: "/admin", label: "Admin" },
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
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
              {NAVIGATION.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-blue-700 hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {isLocalMode() && (
            <p className="bg-amber-50 px-4 py-1 text-center text-xs text-amber-900">
              Local demo chain with synthetic data. The server signs transactions with Anvil dev
              keys; in a real deployment each organisation signs with its own wallet.
            </p>
          )}
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
