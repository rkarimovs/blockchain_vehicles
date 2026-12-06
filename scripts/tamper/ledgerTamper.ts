// Tampering with the ledger. No contract function can change or delete a record (G3), so the only
// way is to bypass the contract: whoever runs the (single, local) Anvil node rewrites storage with
// anvil_setStorageAt. Reads then return the edited values, but the transaction that submitted the
// record and the FlagRaised event stay in the chain's history and contradict them. With several
// independent consortium nodes, the edit would also exist on one node only (not shown here).
import { createLedgerReader, vehicleHistoryAbi, type ContentStore } from "@vlh/shared";
import { deployVehicleHistory } from "@vlh/shared/artifact";
import {
  createTestClient,
  decodeFunctionData,
  encodeAbiParameters,
  hexToBigInt,
  http,
  keccak256,
  numberToHex,
  type Address,
  type Hex,
} from "viem";
import { foundry } from "viem/chains";
import type { LocalChain } from "../chain.ts";
import {
  ledgerContext,
  registerDemoOrganisations,
  type DeploymentSetup,
} from "../scenarios/environment.ts";
import { runScenario } from "../scenarios/executor.ts";
import { summarise, TAMPER_SCENARIO, TAMPERED_MILEAGE, type TamperResult } from "./common.ts";

// Storage layout of VehicleHistory (forge inspect VehicleHistory storageLayout).
const RECORDS_SLOT = 2n;
const RECORD_FLAG_IDS_SLOT = 5n;
const VEHICLE_STATES_SLOT = 6n;
/** Record.mileage: 5th slot of the struct, bytes 16–19 from the low end. */
const MILEAGE_SLOT_OFFSET = 4n;
const MILEAGE_SHIFT = 128n;
const UINT32_MASK = 0xffff_ffffn;

function mappingSlot(keyType: "uint64" | "bytes32", key: bigint | Hex, slot: bigint): bigint {
  const encoded =
    keyType === "uint64"
      ? encodeAbiParameters([{ type: "uint64" }, { type: "uint256" }], [key as bigint, slot])
      : encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [key as Hex, slot]);
  return hexToBigInt(keccak256(encoded));
}

function withUint32(word: bigint, shift: bigint, value: number): bigint {
  return (word & ~(UINT32_MASK << shift)) | (BigInt(value) << shift);
}

/** What the ledger demonstration needs. */
export interface LedgerTamperOptions {
  chain: LocalChain;
  rpcUrl: string;
  setup: Omit<DeploymentSetup, "contractAddress" | "deploymentBlock">;
  store: ContentStore;
}

/** Runs the tamper demonstration on a fresh deployment. */
export async function tamperWithLedger(options: LedgerTamperOptions): Promise<TamperResult> {
  const { chain } = options;
  const admin = chain.walletFor(options.setup.organisations.adminAccountIndex);
  const deployed = await deployVehicleHistory(admin, chain.publicClient, admin.account.address);
  const setup: DeploymentSetup = {
    ...options.setup,
    contractAddress: deployed.address,
    deploymentBlock: deployed.deploymentBlock,
  };
  await registerDemoOrganisations(setup);
  const context = ledgerContext(setup);
  const run = await runScenario(TAMPER_SCENARIO, context);
  await context.backend.afterStep();
  const recordId = run.recordIds.get("rollback") ?? 0;
  const before = summarise(await context.backend.readHistory(run.vehicleId), recordId);

  await rewriteStorage(options.rpcUrl, setup.contractAddress, chain, run.vehicleId, recordId);
  const after = summarise(await context.backend.readHistory(run.vehicleId), recordId);
  const evidence = await findEvidence(setup, chain, run.vehicleId, recordId, after);
  return {
    system: "ledger",
    before,
    after,
    operatorSteps: [
      `anvil_setStorageAt: Record.mileage = ${TAMPERED_MILEAGE}`,
      "anvil_setStorageAt: recordFlagIds[record] length = 0 (hides the flag)",
      "anvil_setStorageAt: VehicleState.lastMileage, so later readings are not flagged",
    ],
    evidence,
    detected: evidence.length > 0,
  };
}

async function rewriteStorage(
  rpcUrl: string,
  address: Address,
  chain: LocalChain,
  vehicleId: Hex,
  recordId: number,
): Promise<void> {
  const operator = createTestClient({ chain: foundry, mode: "anvil", transport: http(rpcUrl) });
  const read = async (slot: bigint) =>
    hexToBigInt(
      (await chain.publicClient.getStorageAt({ address, slot: numberToHex(slot) })) ?? "0x0",
    );
  const write = (slot: bigint, value: bigint) =>
    operator.setStorageAt({
      address,
      index: numberToHex(slot),
      value: numberToHex(value, { size: 32 }),
    });

  const mileageSlot = mappingSlot("uint64", BigInt(recordId), RECORDS_SLOT) + MILEAGE_SLOT_OFFSET;
  await write(mileageSlot, withUint32(await read(mileageSlot), MILEAGE_SHIFT, TAMPERED_MILEAGE));
  await write(mappingSlot("uint64", BigInt(recordId), RECORD_FLAG_IDS_SLOT), 0n);
  const stateSlot = mappingSlot("bytes32", vehicleId, VEHICLE_STATES_SLOT);
  await write(stateSlot, withUint32(await read(stateSlot), 0n, TAMPERED_MILEAGE));
}

async function findEvidence(
  setup: DeploymentSetup,
  chain: LocalChain,
  vehicleId: Hex,
  recordId: number,
  after: { mileage: number | null; flags: string[] },
): Promise<string[]> {
  const evidence: string[] = [];
  const reader = createLedgerReader(
    chain.publicClient,
    setup.contractAddress,
    setup.deploymentBlock,
  );
  const transactionHash = (await reader.readRecordTransactions(vehicleId)).get(recordId);
  if (transactionHash !== undefined) {
    const transaction = await chain.publicClient.getTransaction({ hash: transactionHash });
    const decoded = decodeFunctionData({ abi: vehicleHistoryAbi, data: transaction.input });
    // submitRecord(vehicleId, recordType, hasMileage, mileage, ...): mileage is argument 3.
    const submitted = decoded.functionName === "submitRecord" ? Number(decoded.args[3]) : undefined;
    if (submitted !== undefined && submitted !== after.mileage)
      evidence.push(
        `the submitting transaction's input still says ${submitted?.toLocaleString("en-GB")} km`,
      );
  }
  const flagEvents = await chain.publicClient.getContractEvents({
    address: setup.contractAddress,
    abi: vehicleHistoryAbi,
    eventName: "FlagRaised",
    args: { recordId: BigInt(recordId) },
    fromBlock: setup.deploymentBlock,
  });
  if (flagEvents.length > after.flags.length)
    evidence.push(`${flagEvents.length} FlagRaised event(s) remain in the logs for the record`);
  return evidence;
}
