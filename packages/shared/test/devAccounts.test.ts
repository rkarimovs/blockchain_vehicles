import { describe, expect, it } from "vitest";
import { devAccount, isLocalNetwork } from "../src/devAccounts.ts";

describe("devAccount", () => {
  it("returns Anvil's well-known account 0 on the local chain", () => {
    const account = devAccount(0, { networkMode: "local", chainId: 31337 });
    expect(account.address).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
  });

  it("returns the same account on the local Besu network", () => {
    const account = devAccount(0, { networkMode: "local", chainId: 1337 });
    expect(account.address).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
  });

  it("refuses when NETWORK_MODE is not local", () => {
    expect(() => devAccount(0, { networkMode: "testnet", chainId: 31337 })).toThrow(/local/);
  });

  it("refuses on any chain other than the local ones", () => {
    expect(() => devAccount(0, { networkMode: "local", chainId: 421614 })).toThrow(/31337 or 1337/);
  });
});

describe("isLocalNetwork", () => {
  it("accepts local mode on Anvil and on the local Besu network", () => {
    expect(isLocalNetwork({ networkMode: "local", chainId: 31337 })).toBe(true);
    expect(isLocalNetwork({ networkMode: "local", chainId: 1337 })).toBe(true);
  });

  it("refuses a public chain even in local mode", () => {
    expect(isLocalNetwork({ networkMode: "local", chainId: 421614 })).toBe(false);
  });

  it("refuses a local chain ID outside local mode", () => {
    expect(isLocalNetwork({ networkMode: "testnet", chainId: 1337 })).toBe(false);
  });
});
