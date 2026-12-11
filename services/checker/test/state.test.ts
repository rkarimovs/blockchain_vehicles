import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readLastProcessedBlock, writeLastProcessedBlock } from "../src/state.ts";

const ADDRESS = "0x5fbdb2315678afecb367f032d93f642f64180aa3";
const ANVIL = { chainId: 31337, contractAddress: ADDRESS } as const;
const BESU = { chainId: 1337, contractAddress: ADDRESS } as const;
const DEPLOYMENT_BLOCK = 30n;

describe("checker cursor", () => {
  let directory: string;
  let statePath: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "checker-state-"));
    statePath = join(directory, "checker-state.json");
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("starts just before the deployment block when there is no cursor", () => {
    expect(readLastProcessedBlock(statePath, BESU, DEPLOYMENT_BLOCK)).toBe(29n);
  });

  it("resumes from the saved block for the same deployment", () => {
    writeLastProcessedBlock(statePath, BESU, 120n);
    expect(readLastProcessedBlock(statePath, BESU, DEPLOYMENT_BLOCK)).toBe(120n);
  });

  it("ignores a cursor for the same address on another chain", () => {
    writeLastProcessedBlock(statePath, ANVIL, 1150n);
    expect(readLastProcessedBlock(statePath, BESU, DEPLOYMENT_BLOCK)).toBe(29n);
  });

  it("ignores a cursor saved without a chain ID", () => {
    writeFileSync(
      statePath,
      JSON.stringify({ contractAddress: ADDRESS, lastProcessedBlock: "1150" }),
    );
    expect(readLastProcessedBlock(statePath, BESU, DEPLOYMENT_BLOCK)).toBe(29n);
  });
});
