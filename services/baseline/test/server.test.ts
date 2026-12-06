import { describe, expect, it } from "vitest";
import { hashSecret, newApiKey, parseApiKey, secretMatches } from "../src/apiKeys.ts";
import { buildBaselineServer } from "../src/server.ts";
import { freshBaseline, GARAGE, submission, VEHICLE } from "./helpers.ts";

describe("API keys", () => {
  it("stores only a hash of the secret, never the key", () => {
    const { apiKey, secretHash } = newApiKey(GARAGE);
    const parsed = parseApiKey(apiKey);
    expect(parsed?.account).toBe(GARAGE);
    expect(secretHash.equals(hashSecret(parsed?.secret ?? ""))).toBe(true);
    expect(secretHash.toString("utf8")).not.toContain(parsed?.secret ?? "");
  });

  it("accepts the right secret and rejects any other", () => {
    const { apiKey, secretHash } = newApiKey(GARAGE);
    const secret = parseApiKey(apiKey)?.secret ?? "";
    expect(secretMatches(secret, secretHash)).toBe(true);
    expect(secretMatches(`${secret}x`, secretHash)).toBe(false);
  });

  it("keeps no key in the database, only hashes", () => {
    const { database, keys } = freshBaseline();
    const rows = database.prepare("SELECT secret_hash FROM api_keys").all() as {
      secret_hash: Buffer;
    }[];
    const secret = parseApiKey(keys[GARAGE] ?? "")?.secret ?? "";
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((row) => row.secret_hash.toString("utf8").includes(secret))).toBe(false);
  });
});

describe("HTTP API", () => {
  function server() {
    const baseline = freshBaseline();
    return { ...baseline, app: buildBaselineServer(baseline.service) };
  }

  it("stores a record for a valid key and lets anyone read the history", async () => {
    const { app, keys } = server();
    const created = await app.inject({
      method: "POST",
      url: "/records",
      headers: { authorization: `Bearer ${keys[GARAGE]}` },
      payload: submission(),
    });
    expect([created.statusCode, created.json()]).toEqual([201, { recordId: 1 }]);
    const history = await app.inject({ method: "GET", url: `/vehicles/${VEHICLE}/history` });
    expect(history.json().records[0]).toMatchObject({
      recordId: 1,
      submitter: GARAGE,
      mileage: 50_000,
    });
  });

  it("answers 401 without a valid key", async () => {
    const { app, keys } = server();
    for (const authorization of [undefined, "Bearer nonsense", `Bearer ${keys[GARAGE]}x`]) {
      const response = await app.inject({
        method: "POST",
        url: "/records",
        headers: authorization === undefined ? {} : { authorization },
        payload: submission(),
      });
      expect([response.statusCode, response.json().error]).toEqual([401, "Unauthenticated"]);
    }
  });

  it("answers a rule violation with the contract's error name", async () => {
    const { app, keys } = server();
    const response = await app.inject({
      method: "POST",
      url: "/records",
      headers: { authorization: `Bearer ${keys[GARAGE]}` },
      payload: submission({ mileage: null }),
    });
    expect([response.statusCode, response.json().error]).toEqual([400, "MileageRequired"]);
  });

  it("rejects malformed input and extra fields before the rules run", async () => {
    const { app, keys } = server();
    const response = await app.inject({
      method: "POST",
      url: "/records",
      headers: { authorization: `Bearer ${keys[GARAGE]}` },
      payload: { ...submission(), owner: "someone" },
    });
    expect([response.statusCode, response.json().error]).toEqual([400, "InvalidInput"]);
  });
});
