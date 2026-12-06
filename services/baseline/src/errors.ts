// Errors carry the contract's custom error names, so scenarios expect the same failure on both
// systems (SPEC.md §9, S7).

const STATUS_BY_ERROR: Readonly<Record<string, number>> = {
  Unauthenticated: 401,
  NotRegisteredOrganisation: 403,
  OrganisationInactive: 403,
  MissingRole: 403,
  AccessControlUnauthorizedAccount: 403,
  NotOriginalSubmitter: 403,
  RecordNotFound: 404,
  FlagNotFound: 404,
  EnforcedPause: 409,
  ExpectedPause: 409,
  AlreadyRegistered: 409,
  DuplicateOpenFlag: 409,
  FlagAlreadyResolved: 409,
};

/** A rejected request; `name` matches the contract's custom error where one exists. */
export class BaselineError extends Error {
  readonly errorName: string;
  readonly status: number;

  constructor(errorName: string, message: string) {
    super(message);
    this.errorName = errorName;
    this.status = STATUS_BY_ERROR[errorName] ?? 400;
  }
}
