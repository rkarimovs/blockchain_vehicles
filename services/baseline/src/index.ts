// Public interface of the baseline service, used by the CLI and the comparison runner.
export { createBaselineService, SYSTEM_ACCOUNT, type BaselineService } from "./service.ts";
export { createRepository, openDatabase } from "./repository.ts";
export { buildBaselineServer } from "./server.ts";
export { bootstrapBaseline } from "./bootstrap.ts";
export {
  BaselineRequestError,
  createBaselineClient,
  type BaselineClient,
  type BaselineVehicleState,
} from "./client.ts";
export type { BaselineKeys } from "./bootstrap.ts";
