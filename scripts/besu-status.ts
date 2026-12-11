// Shows whether the validators of the local Besu network agree (ADR-0008): each node's height,
// peers and validator set, then the block hash, state root and VehicleHistory record count at the
// highest block every running node has. Stop a node (`docker compose stop besu-3`) and run it
// again: the others keep producing blocks. Start it again and it catches up.
// Usage: pnpm besu:status
import { findVehicleHistoryDeployment, vehicleHistoryAbi, type Deployment } from "@vlh/shared";
import { createPublicClient, http, rpcSchema } from "viem";
import { z } from "zod";

/** RPC endpoints of the four validators, as published in docker-compose.yml. */
const BESU_NODES = [
  { name: "besu-1", rpcUrl: "http://127.0.0.1:8546" },
  { name: "besu-2", rpcUrl: "http://127.0.0.1:8547" },
  { name: "besu-3", rpcUrl: "http://127.0.0.1:8548" },
  { name: "besu-4", rpcUrl: "http://127.0.0.1:8549" },
] as const;
const LOCAL_BESU_CHAIN_ID = 1337;

type BesuRpcSchema = [
  { Method: "qbft_getValidatorsByBlockNumber"; Parameters: ["latest"]; ReturnType: unknown },
];
const validatorsSchema = z.array(z.string().regex(/^0x[0-9a-fA-F]{40}$/));

function clientFor(rpcUrl: string) {
  return createPublicClient({ transport: http(rpcUrl), rpcSchema: rpcSchema<BesuRpcSchema>() });
}

type Client = ReturnType<typeof clientFor>;

interface RunningNode {
  name: string;
  client: Client;
  height: bigint;
  peers: number;
  validators: string[];
}

/** Reads a node's height, peer count and validators; returns the reason if it cannot be reached. */
async function readNode(
  name: string,
  rpcUrl: string,
): Promise<RunningNode | { name: string; down: string }> {
  const client = clientFor(rpcUrl);
  try {
    const [height, peers, validators] = await Promise.all([
      client.getBlockNumber({ cacheTime: 0 }),
      client.request({ method: "net_peerCount" }),
      client.request({ method: "qbft_getValidatorsByBlockNumber", params: ["latest"] }),
    ]);
    return {
      name,
      client,
      height,
      peers: Number(peers),
      validators: validatorsSchema.parse(validators),
    };
  } catch (error) {
    return {
      name,
      down: error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error),
    };
  }
}

/** Block hash, state root and record count at `blockNumber`, as one node sees them. */
async function snapshot(
  node: RunningNode,
  blockNumber: bigint,
  deployment: Deployment | undefined,
) {
  const block = await node.client.getBlock({ blockNumber });
  const records =
    deployment === undefined
      ? "not deployed"
      : String(
          await node.client.readContract({
            address: deployment.vehicleHistory,
            abi: vehicleHistoryAbi,
            functionName: "recordCount",
            blockNumber,
          }),
        );
  return { hash: block.hash, stateRoot: block.stateRoot, records };
}

const nodes = await Promise.all(BESU_NODES.map((node) => readNode(node.name, node.rpcUrl)));
const running = nodes.filter((node): node is RunningNode => !("down" in node));
for (const node of nodes) {
  console.log(
    "down" in node
      ? `${node.name}  not reachable (stopped?): ${node.down}`
      : `${node.name}  block ${node.height}, ${node.peers} peers, ${node.validators.length} validators`,
  );
}
if (running.length === 0) {
  console.log("No Besu node is running. Start them with: docker compose --profile besu up -d");
  process.exit(1);
}

const commonBlock = running.reduce(
  (lowest, node) => (node.height < lowest ? node.height : lowest),
  running[0]?.height ?? 0n,
);
const deployment = findVehicleHistoryDeployment(LOCAL_BESU_CHAIN_ID);
const views = await Promise.all(
  running.map(async (node) => ({ node, view: await snapshot(node, commonBlock, deployment) })),
);
console.log(`\nAt block ${commonBlock}, the highest block every running node has:`);
for (const { node, view } of views) {
  console.log(
    `${node.name}  hash ${view.hash}  state root ${view.stateRoot}  records ${view.records}`,
  );
}

const agree = views.every(
  ({ view }) => view.hash === views[0]?.view.hash && view.stateRoot === views[0]?.view.stateRoot,
);
console.log(
  agree
    ? `\nAll ${running.length} running nodes agree on block ${commonBlock} and the state after it.`
    : `\nThe running nodes DISAGREE at block ${commonBlock}.`,
);
process.exit(agree ? 0 : 1);
