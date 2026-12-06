import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // packages/shared is TypeScript source, so Next compiles it like app code.
  transpilePackages: ["@vlh/shared"],
};

export default nextConfig;
