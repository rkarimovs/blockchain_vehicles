import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { vehicleHistoryAbi } from "../src/deployment.ts";
import {
  FLAG_REASONS,
  ORGANISATION_ROLES,
  RECORD_TYPES,
  REQUIRED_ROLE,
  RESOLUTIONS,
} from "../src/contract.ts";

// These tests compare the TypeScript mirrors with the Foundry build (run `pnpm contracts:build`).
const OUT_DIRECTORY = join(import.meta.dirname, "../../../contracts/out");

interface AstNode {
  nodeType?: string;
  name?: string;
  members?: { name: string }[];
  nodes?: AstNode[];
}

function readArtifact(file: string): { abi: unknown[]; ast: AstNode } {
  return JSON.parse(readFileSync(join(OUT_DIRECTORY, file), "utf8"));
}

function enumMembers(enumName: string): string[] {
  const contractNode = readArtifact("IVehicleHistory.sol/IVehicleHistory.json").ast.nodes?.find(
    (node) => node.nodeType === "ContractDefinition",
  );
  const enumNode = contractNode?.nodes?.find(
    (node) => node.nodeType === "EnumDefinition" && node.name === enumName,
  );
  if (enumNode?.members === undefined) {
    throw new Error(`Enum ${enumName} not found in the build output.`);
  }
  return enumNode.members.map((member) => member.name);
}

describe("contract mirrors", () => {
  it("RECORD_TYPES matches the Solidity RecordType enum", () => {
    expect([...RECORD_TYPES]).toEqual(enumMembers("RecordType"));
  });

  it("FLAG_REASONS matches the Solidity FlagReason enum", () => {
    expect([...FLAG_REASONS]).toEqual(enumMembers("FlagReason"));
  });

  it("RESOLUTIONS matches the Solidity Resolution enum", () => {
    expect([...RESOLUTIONS]).toEqual(enumMembers("Resolution"));
  });

  it("ORGANISATION_ROLES matches the contract's role constants", () => {
    const roleFunctions = vehicleHistoryAbi
      .filter((item) => item.type === "function" && item.name.endsWith("_ROLE"))
      .map((item) => ("name" in item ? item.name : ""))
      .filter((name) => name !== "DEFAULT_ADMIN_ROLE");
    expect(roleFunctions.sort()).toEqual([...ORGANISATION_ROLES].sort());
  });

  it("REQUIRED_ROLE names a role for every record type", () => {
    expect(Object.keys(REQUIRED_ROLE).sort()).toEqual([...RECORD_TYPES].sort());
  });

  it("the generated ABI matches the current build", () => {
    const built = readArtifact("VehicleHistory.sol/VehicleHistory.json").abi;
    expect(vehicleHistoryAbi).toEqual(built);
  });
});
