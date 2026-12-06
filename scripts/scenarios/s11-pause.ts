import { service } from "./builders.ts";
import type { Scenario } from "./types.ts";

/** S11: while paused, a submission reverts and reads still work; after unpausing it succeeds. */
export const s11Pause: Scenario = {
  id: "S11",
  title: "Pause",
  vin: "ZZZDEM0S110000011",
  steps: [
    service("beforePause", "garageLv", "2024-01-10", 30_000),
    { kind: "pause" },
    {
      kind: "expectRevert",
      error: "EnforcedPause",
      attempt: service("whilePaused", "garageLv", "2024-02-10", 32_000),
    },
    { kind: "read", record: "beforePause" },
    { kind: "unpause" },
    service("afterUnpause", "garageLv", "2024-02-10", 32_000),
    { kind: "expectRecordCount", count: 2 },
  ],
  expectedFlags: [],
};
