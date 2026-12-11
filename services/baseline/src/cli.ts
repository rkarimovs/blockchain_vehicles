// Starts the shared-database baseline on 127.0.0.1. On first start it registers the demo
// organisations and writes their API keys to data/baseline-keys.json (git-ignored, owner-only).
// Usage: pnpm baseline
import { openContentStore } from "@vlh/shared";
import { writeFileSync } from "node:fs";
import { bootstrapBaseline } from "./bootstrap.ts";
import { readBaselineCliConfig } from "./config.ts";
import { createRepository, openDatabase } from "./repository.ts";
import { buildBaselineServer } from "./server.ts";
import { createBaselineService } from "./service.ts";

const config = readBaselineCliConfig();
const repository = createRepository(openDatabase(config.databasePath));
const service = createBaselineService({
  repository,
  store: openContentStore(config.storeDirectory),
  checkerConfig: config.checker,
});

if (repository.setting("admin_account") === undefined) {
  const keys = bootstrapBaseline(service, config.organisations, config.network);
  writeFileSync(config.keysPath, `${JSON.stringify(keys, null, 2)}\n`, { mode: 0o600 });
  console.log(`Registered the demo organisations; API keys written to ${config.keysPath}.`);
}

const server = buildBaselineServer(service);
await server.listen({ host: "127.0.0.1", port: config.port });
console.log(`Baseline listening on http://127.0.0.1:${config.port}`);
