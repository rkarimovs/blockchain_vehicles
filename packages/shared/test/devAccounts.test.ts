import { describe, expect, it } from "vitest";
import { devAccount } from "../src/devAccounts.ts";

describe("devAccount", () => {
  it("returns Anvil's well-known account 0 on the local chain", () => {
    const account = devAccount(0, { networkMode: "local", chainId: 31337 });
    expect(account.address).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
  });

  it("refuses when NETWORK_MODE is not local", () => {
    expect(() => devAccount(0, { networkMode: "testnet", chainId: 31337 })).toThrow(/local/);
  });

  it("refuses on any chain other than 31337", () => {
    expect(() => devAccount(0, { networkMode: "local", chainId: 421614 })).toThrow(/31337/);
  });
});
