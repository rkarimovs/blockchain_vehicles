// The one place the web app reads server-side configuration. Never import from client code.
import "server-only";
import { join } from "node:path";

/** Directory of the content-addressed store; defaults to data/store at the repository root. */
export function storeDirectory(): string {
  // `next dev` and `next build` run with web/ as the working directory.
  return process.env["STORE_DIRECTORY"] ?? join(process.cwd(), "..", "data/store");
}
