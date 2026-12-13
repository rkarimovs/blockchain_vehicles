import { describe, expect, it } from "vitest";
import { MAX_LOG_BLOCK_RANGE, readLogsInRanges, type BlockRange } from "../src/eventLogs.ts";

/** A fake log query that records each range it is asked for and returns the range's start. */
function recordingRead() {
  const ranges: BlockRange[] = [];
  const read = (range: BlockRange) => {
    ranges.push(range);
    return Promise.resolve([range.fromBlock]);
  };
  return { ranges, read };
}

describe("readLogsInRanges", () => {
  it("reads a short span in one query", async () => {
    const { ranges, read } = recordingRead();
    await readLogsInRanges(5n, 100n, read);
    expect(ranges).toEqual([{ fromBlock: 5n, toBlock: 100n }]);
  });

  it("splits a long span into consecutive ranges of at most the limit, with no gaps", async () => {
    const { ranges, read } = recordingRead();
    await readLogsInRanges(5n, 12_000n, read);
    expect(ranges).toEqual([
      { fromBlock: 5n, toBlock: 5_004n },
      { fromBlock: 5_005n, toBlock: 10_004n },
      { fromBlock: 10_005n, toBlock: 12_000n },
    ]);
    for (const range of ranges) {
      expect(range.toBlock - range.fromBlock + 1n).toBeLessThanOrEqual(MAX_LOG_BLOCK_RANGE);
    }
  });

  it("returns the logs of every range in chain order", async () => {
    const { read } = recordingRead();
    const logs = await readLogsInRanges(0n, 2n * MAX_LOG_BLOCK_RANGE, read);
    expect(logs).toEqual([0n, MAX_LOG_BLOCK_RANGE, 2n * MAX_LOG_BLOCK_RANGE]);
  });

  it("reads nothing when the span is empty", async () => {
    const { ranges, read } = recordingRead();
    expect(await readLogsInRanges(10n, 9n, read)).toEqual([]);
    expect(ranges).toEqual([]);
  });
});
