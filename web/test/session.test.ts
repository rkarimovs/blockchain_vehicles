import { describe, expect, it } from "vitest";
import { openSession, passwordMatches, sealSession } from "../lib/session.ts";

const SECRET = "test-secret-with-at-least-32-characters";
const NOW = 1_800_000_000;

describe("sessions", () => {
  it("opens a token it sealed and returns the account", () => {
    const token = sealSession("garageLv", NOW + 60, SECRET);
    expect(openSession(token, SECRET, NOW)).toBe("garageLv");
  });

  it("refuses a token whose account was changed", () => {
    const token = sealSession("garageLv", NOW + 60, SECRET);
    const [, signed] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ account: "admin", expiresAt: NOW + 60 }));
    expect(openSession(`${forged.toString("base64url")}.${signed}`, SECRET, NOW)).toBeUndefined();
  });

  it("refuses a token signed with another secret", () => {
    const token = sealSession("admin", NOW + 60, "another-secret-with-32-characters-xx");
    expect(openSession(token, SECRET, NOW)).toBeUndefined();
  });

  it("refuses an expired token", () => {
    const token = sealSession("admin", NOW, SECRET);
    expect(openSession(token, SECRET, NOW)).toBeUndefined();
  });

  it("refuses malformed tokens", () => {
    for (const token of ["", "abc", "a.b.c", "not-base64.!!"]) {
      expect(openSession(token, SECRET, NOW)).toBeUndefined();
    }
  });
});

describe("passwordMatches", () => {
  it("accepts the same password and refuses any other", () => {
    expect(passwordMatches("correct horse", "correct horse")).toBe(true);
    expect(passwordMatches("correct hors", "correct horse")).toBe(false);
    expect(passwordMatches("", "correct horse")).toBe(false);
  });
});
