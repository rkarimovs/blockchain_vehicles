import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkerConfigSchema } from "../src/checkerConfig.ts";
import { devOrganisationsSchema } from "../src/devOrganisations.ts";
import { loadJsonConfig } from "../src/jsonConfig.ts";

const CONFIG_DIRECTORY = join(import.meta.dirname, "../../../config");

describe("config files", () => {
  it("config/checker.json is valid", () => {
    const config = loadJsonConfig(join(CONFIG_DIRECTORY, "checker.json"), checkerConfigSchema);
    expect(config.maxKmPerDay).toBe(1500);
  });

  it("config/orgs.dev.json is valid and gives each organisation its own account", () => {
    const orgs = loadJsonConfig(join(CONFIG_DIRECTORY, "orgs.dev.json"), devOrganisationsSchema);
    const indices = [orgs.adminAccountIndex, orgs.outsiderAccountIndex];
    indices.push(...orgs.organisations.map((organisation) => organisation.accountIndex));
    expect(new Set(indices).size).toBe(indices.length);
  });

  it("loadJsonConfig names the file when it is missing", () => {
    expect(() => loadJsonConfig("/nonexistent/checker.json", checkerConfigSchema)).toThrow(
      /nonexistent\/checker.json/,
    );
  });
});
