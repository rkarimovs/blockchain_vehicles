import { describe, expect, it } from "vitest";
import { contractErrorMessage } from "../lib/messages.ts";
import { isSameOrigin, redirectBack } from "../lib/routeResults.ts";

describe("contractErrorMessage", () => {
  it("explains a known contract error in plain words", () => {
    expect(contractErrorMessage("EnforcedPause")).toBe(
      "The ledger is paused by the admin. Try again after it is unpaused.",
    );
  });

  it("falls back to a general message instead of showing an unknown revert", () => {
    expect(contractErrorMessage("SomethingNew")).toBe(
      "The transaction could not be completed. Check the input and try again.",
    );
    expect(contractErrorMessage(undefined)).toContain("could not be completed");
  });
});

describe("isSameOrigin", () => {
  const post = (headers: Record<string, string>) =>
    new Request("http://localhost:3000/api/records", { method: "POST", headers });

  it("accepts a form posted from this app", () => {
    expect(isSameOrigin(post({ origin: "http://localhost:3000" }))).toBe(true);
  });

  it("accepts a request without an Origin header, such as a command-line client", () => {
    expect(isSameOrigin(post({}))).toBe(true);
  });

  it("rejects a form posted from another site", () => {
    expect(isSameOrigin(post({ origin: "http://evil.test" }))).toBe(false);
  });
});

describe("redirectBack", () => {
  it("answers 303 to the page with the result in the query string", () => {
    const response = redirectBack(new Request("http://localhost:3000/api/admin"), "/admin", {
      error: "Choose a role.",
      flag: 3,
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/admin?error=Choose+a+role.&flag=3",
    );
  });
});
