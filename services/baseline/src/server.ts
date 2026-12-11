// HTTP API of the baseline (Fastify). Writes need "Authorization: Bearer <API key>"; reads are
// open to anyone, like the ledger. Errors answer { error, message } with the contract's error name.
import { ORGANISATION_ROLES, RECORD_TYPES, RESOLUTIONS } from "@vlh/shared";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { getAddress, isAddress, type Address, type Hex } from "viem";
import { z } from "zod";
import { BaselineError } from "./errors.ts";
import type { BaselineService } from "./service.ts";

const hash = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "Expected a 32-byte hex hash.")
  .transform((value) => value.toLowerCase() as Hex);
const account = z
  .string()
  .refine((value) => isAddress(value), "Expected an account address.")
  .transform((value) => getAddress(value));
const uint = z.number().int().nonnegative();
const id = z.coerce.number().int().positive();

const recordBody = z.strictObject({
  vehicleId: hash,
  recordType: z.enum(RECORD_TYPES),
  mileage: uint.max(2 ** 32 - 1).nullable(),
  eventTime: uint,
  detailsHash: hash,
  documentHash: hash.nullable(),
  correctsRecordId: uint,
});
const replacementBody = z.strictObject({
  vehicleId: hash,
  eventTime: uint,
  oldReading: uint,
  newReading: uint,
  detailsHash: hash,
  documentHash: hash,
});
const resolutionBody = z.strictObject({ resolution: z.enum(RESOLUTIONS), noteHash: hash });
const organisationBody = z.strictObject({
  account,
  role: z.enum(ORGANISATION_ROLES),
  name: z.string(),
  countryCode: z.string(),
});

/** Builds the Fastify app around a service; the CLI and the comparison runner listen on it. */
export function buildBaselineServer(service: BaselineService): FastifyInstance {
  const app = Fastify({ logger: false });

  function caller(request: FastifyRequest): Address {
    const header = request.headers.authorization ?? "";
    return service.authenticate(header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "");
  }

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof BaselineError) {
      return reply.status(error.status).send({ error: error.errorName, message: error.message });
    }
    if (error instanceof z.ZodError) {
      return reply
        .status(400)
        .send({ error: "InvalidInput", message: error.issues[0]?.message ?? "Invalid input." });
    }
    // Detail stays on the server; never echo internals to the client.
    console.error(`baseline: unexpected ${error instanceof Error ? error.name : "error"}`);
    return reply
      .status(500)
      .send({ error: "Internal", message: "Something went wrong. Try again." });
  });

  app.post("/records", async (request, reply) => {
    const recordId = service.submitRecord(caller(request), recordBody.parse(request.body));
    return reply.status(201).send({ recordId });
  });
  app.post("/odometer-replacements", async (request, reply) => {
    const recordId = service.recordOdometerReplacement(
      caller(request),
      replacementBody.parse(request.body),
    );
    return reply.status(201).send({ recordId });
  });
  app.post("/flags/:flagId/resolution", async (request) => {
    const { flagId } = z.object({ flagId: id }).parse(request.params);
    const body = resolutionBody.parse(request.body);
    service.resolveFlag(caller(request), flagId, body.resolution, body.noteHash);
    return { flagId };
  });
  app.post("/organisations", async (request, reply) => {
    const apiKey = service.registerOrganisation(
      caller(request),
      organisationBody.parse(request.body),
    );
    return reply.status(201).send({ apiKey });
  });
  app.post("/organisations/:account/deactivation", async (request) => {
    const target = z.object({ account }).parse(request.params).account;
    service.deactivateOrganisation(caller(request), target);
    return { account: target };
  });
  app.post(
    "/pause",
    async (request) => (service.setPaused(caller(request), true), { paused: true }),
  );
  app.post(
    "/unpause",
    async (request) => (service.setPaused(caller(request), false), { paused: false }),
  );

  app.get("/vehicles/:vehicleId/history", async (request) =>
    service.vehicleHistory(z.object({ vehicleId: hash }).parse(request.params).vehicleId),
  );
  app.get("/vehicles/:vehicleId/state", async (request) =>
    service.vehicleState(z.object({ vehicleId: hash }).parse(request.params).vehicleId),
  );
  app.get("/records/:recordId", async (request) =>
    service.record(z.object({ recordId: id }).parse(request.params).recordId),
  );
  app.get("/organisations", async () => service.organisations());

  return app;
}
