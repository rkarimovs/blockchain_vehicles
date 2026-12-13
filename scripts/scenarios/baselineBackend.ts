// Scenario backend for the centralised baseline, driven over HTTP with each organisation's API
// key. The scenario runner and the comparison start a fresh in-memory baseline per scenario; the
// baseline seed drives the running baseline service instead.
import {
  bootstrapBaseline,
  BaselineRequestError,
  buildBaselineServer,
  createBaselineClient,
  createBaselineService,
  createRepository,
  openDatabase,
  type BaselineKeys,
} from "@vlh/baseline";
import {
  devAccount,
  type CheckerConfig,
  type ContentStore,
  type DevOrganisations,
  type NetworkSettings,
} from "@vlh/shared";
import type { AddressInfo } from "node:net";
import { accountIndexOf, type ScenarioBackend } from "./backend.ts";
import type { ActorKey } from "./types.ts";

/** What a baseline instance needs. */
export interface BaselineOptions {
  organisations: DevOrganisations;
  network: NetworkSettings;
  store: ContentStore;
  checkerConfig: CheckerConfig;
  /** SQLite path; ":memory:" (the default) for a throwaway instance. */
  databasePath?: string;
}

/** A running baseline and its backend; call close() when done. */
export interface RunningBaseline {
  backend: ScenarioBackend;
  baseUrl: string;
  /** Bytes in use by the SQLite database (page count × page size). */
  databaseBytes(): number;
  close(): Promise<void>;
}

/** What a backend needs to drive one baseline server. */
export interface BaselineConnection {
  baseUrl: string;
  /** API keys by actor key; a register step adds the new organisation's key. */
  keys: BaselineKeys;
  organisations: DevOrganisations;
  network: NetworkSettings;
}

/** A scenario backend for the baseline server at `connection.baseUrl`. */
export function createBaselineBackend(connection: BaselineConnection): ScenarioBackend {
  const { keys, organisations, network } = connection;
  const client = createBaselineClient(connection.baseUrl);
  const addressOf = (actor: ActorKey) =>
    devAccount(accountIndexOf(organisations, actor), network).address;
  // An unregistered actor has no API key, so its requests are unauthenticated.
  const keyOf = (actor: ActorKey) => keys[actor] ?? null;

  return {
    name: "baseline",
    submit: (actor, submission) => client.submitRecord(keyOf(actor), submission),
    replace: (actor, replacement) => client.recordOdometerReplacement(keyOf(actor), replacement),
    resolve: (actor, flagId, resolution, noteHash) =>
      client.resolveFlag(keyOf(actor), flagId, resolution, noteHash),
    attempt: async (actor, write) => {
      try {
        if (write.kind === "submit") await client.submitRecord(keyOf(actor), write.submission);
        else await client.resolveFlag(keyOf(actor), write.flagId, write.resolution, write.noteHash);
      } catch (error) {
        if (error instanceof BaselineRequestError) return error.errorName;
        throw error;
      }
      return undefined;
    },
    admin: async (step) => {
      const adminKey = keyOf("admin");
      switch (step.kind) {
        case "pause":
        case "unpause":
          return client.setPaused(adminKey, step.kind === "pause");
        case "deactivate":
          return client.deactivateOrganisation(adminKey, addressOf(step.organisation));
        case "grantRole":
          throw new Error("The baseline has no grantRole: roles come only from registration.");
        case "register": {
          const apiKey = await client.registerOrganisation(adminKey, {
            account: addressOf(step.account),
            role: step.role,
            name: step.name,
            countryCode: step.countryCode,
          });
          if (apiKey !== null) keys[step.account] = apiKey;
        }
      }
    },
    addressOf,
    readHistory: (vehicleId) => client.vehicleHistory(vehicleId),
    readRecord: (recordId) => client.record(recordId),
    vehicleState: async (vehicleId) => {
      const state = await client.vehicleState(vehicleId);
      return { lastMileageRecordId: state.last_mileage_record_id, lastMileage: state.last_mileage };
    },
    afterStep: async () => {}, // The baseline runs the checker inside each write.
  };
}

/** Starts a fresh baseline with the demo organisations registered. */
export async function startBaseline(options: BaselineOptions): Promise<RunningBaseline> {
  const database = openDatabase(options.databasePath ?? ":memory:");
  const service = createBaselineService({
    repository: createRepository(database),
    store: options.store,
    checkerConfig: options.checkerConfig,
  });
  const keys = bootstrapBaseline(service, options.organisations, options.network);
  const server = buildBaselineServer(service);
  await server.listen({ host: "127.0.0.1", port: 0 });
  const { port } = server.server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    backend: createBaselineBackend({
      baseUrl,
      keys,
      organisations: options.organisations,
      network: options.network,
    }),
    baseUrl,
    databaseBytes: () =>
      Number(database.pragma("page_count", { simple: true })) *
      Number(database.pragma("page_size", { simple: true })),
    close: async () => {
      await server.close();
      database.close();
    },
  };
}
