import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Route handlers import "server-only", which throws outside Next's server build. Tests run on
    // the server side, so they use an empty stand-in.
    alias: { "server-only": fileURLToPath(new URL("./test/serverOnlyStub.ts", import.meta.url)) },
  },
});
