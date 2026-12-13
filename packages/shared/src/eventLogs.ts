// Event logs are read with eth_getLogs, and RPC nodes cap how many blocks one request may span.
// Besu refuses more than 5,000 by default (rpc-max-logs-range), and its QBFT network makes a block
// every second, so a query from the deployment block fails once the chain is older than about 83
// minutes. Public endpoints such as Arbitrum's set similar caps. Reading in fixed ranges works on
// every network.

/** Most blocks one log query spans: Besu's default rpc-max-logs-range. */
export const MAX_LOG_BLOCK_RANGE = 5_000n;

/** An inclusive range of block numbers for one log query. */
export interface BlockRange {
  fromBlock: bigint;
  toBlock: bigint;
}

/**
 * Runs `read` on consecutive ranges of at most MAX_LOG_BLOCK_RANGE blocks covering `fromBlock` to
 * `toBlock` (inclusive) and returns the results in chain order. Empty if `toBlock < fromBlock`.
 */
export async function readLogsInRanges<T>(
  fromBlock: bigint,
  toBlock: bigint,
  read: (range: BlockRange) => Promise<readonly T[]>,
): Promise<T[]> {
  const logs: T[] = [];
  // One range at a time, not in parallel, so a long chain does not flood the node with requests.
  for (let start = fromBlock; start <= toBlock; start += MAX_LOG_BLOCK_RANGE) {
    const end = start + MAX_LOG_BLOCK_RANGE - 1n;
    logs.push(...(await read({ fromBlock: start, toBlock: end < toBlock ? end : toBlock })));
  }
  return logs;
}
