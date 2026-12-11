// Lines of code per component (SPEC.md §10): non-blank lines in source and test files, counted from
// the repository so the numbers follow the code.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { REPOSITORY_ROOT } from "../config.ts";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".sol", ".css"]);
const SKIPPED_DIRECTORIES = new Set(["node_modules", ".next", "generated", "out", "cache", "lib"]);

/** Source and test line counts for one component. */
export interface ComponentSize {
  component: string;
  system: "ledger" | "baseline" | "shared";
  sourceLines: number;
  testLines: number;
}

const COMPONENTS: {
  component: string;
  system: ComponentSize["system"];
  source: string[];
  test: string[];
}[] = [
  { component: "Contract", system: "ledger", source: ["contracts/src"], test: ["contracts/test"] },
  {
    component: "Checker service",
    system: "ledger",
    source: ["services/checker/src"],
    test: ["services/checker/test"],
  },
  { component: "Web app", system: "ledger", source: ["web/app", "web/lib"], test: ["web/test"] },
  {
    component: "Baseline service",
    system: "baseline",
    source: ["services/baseline/src"],
    test: ["services/baseline/test"],
  },
  {
    component: "Shared library (rules, store, reader, writer)",
    system: "shared",
    source: ["packages/shared/src"],
    test: ["packages/shared/test"],
  },
  {
    component: "Scripts (scenarios, seed, compare)",
    system: "shared",
    source: ["scripts"],
    test: [],
  },
];

function countLines(path: string): number {
  const absolute = join(REPOSITORY_ROOT, path);
  if (statSync(absolute, { throwIfNoEntry: false }) === undefined) return 0;
  if (statSync(absolute).isFile()) {
    return readFileSync(absolute, "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "").length;
  }
  let total = 0;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIPPED_DIRECTORIES.has(entry.name)) continue;
    if (entry.isFile() && !SOURCE_EXTENSIONS.has(extname(entry.name))) continue;
    total += countLines(join(path, entry.name));
  }
  return total;
}

/** Counts lines for every component. */
export function measureCodeSize(): ComponentSize[] {
  return COMPONENTS.map(({ component, system, source, test }) => ({
    component,
    system,
    sourceLines: source.reduce((sum, path) => sum + countLines(path), 0),
    testLines: test.reduce((sum, path) => sum + countLines(path), 0),
  }));
}
