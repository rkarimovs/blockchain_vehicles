import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// The repository keeps one .env at its root (shared with scripts and the checker); Next looks only
// in web/, so load the root file here. Variables already set in the environment win.
const rootEnvFile = join(import.meta.dirname, "..", ".env");
if (existsSync(rootEnvFile)) process.loadEnvFile(rootEnvFile);

const nextConfig: NextConfig = {
  // packages/shared is TypeScript source, so Next compiles it like app code.
  transpilePackages: ["@vlh/shared"],
};

export default nextConfig;
