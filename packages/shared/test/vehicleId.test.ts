import { describe, expect, it } from "vitest";
import { vehicleIdFromVin } from "../src/vehicleId.ts";

// Test vector computed independently with Python:
// hmac.new(b"test-key", b"ZZZDEM00000000001", hashlib.sha256).hexdigest()
const EXPECTED_ID = "0x28d377a53c2d60af845a4f3f28bc215b6c89d81b94cc4ad570c4bfea746fb8a5";

describe("vehicleIdFromVin", () => {
  it("matches the fixed HMAC-SHA256 test vector", () => {
    expect(vehicleIdFromVin("ZZZDEM00000000001", "test-key")).toBe(EXPECTED_ID);
  });

  it("normalises the VIN before hashing", () => {
    expect(vehicleIdFromVin(" zzzdem00000000001", "test-key")).toBe(EXPECTED_ID);
  });

  it("gives a different ID under a different key", () => {
    expect(vehicleIdFromVin("ZZZDEM00000000001", "other-key")).not.toBe(EXPECTED_ID);
  });

  it("refuses an empty key", () => {
    expect(() => vehicleIdFromVin("ZZZDEM00000000001", "")).toThrow(/CONSORTIUM_ID_KEY/);
  });
});
