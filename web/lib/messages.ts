// Plain messages for the contract's custom errors. Users see these; the raw revert goes to logs.

const CONTRACT_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  NotRegisteredOrganisation: "This account is not a registered organisation.",
  OrganisationInactive: "This organisation has been deactivated and can no longer submit.",
  MissingRole: "This organisation's role does not allow this action.",
  AccessControlUnauthorizedAccount: "Only the consortium admin can do this.",
  EnforcedPause: "The ledger is paused by the admin. Try again after it is unpaused.",
  ExpectedPause: "The ledger is not paused.",
  ZeroAccount: "Enter an account address.",
  InvalidOrganisationRole: "Choose one of the organisation roles.",
  AlreadyRegistered: "This account is already registered. An account can be registered once.",
  InvalidCountryCode: "Enter a two-letter country code in capitals, for example LV.",
  InvalidNameLength: "Enter a name of 1 to 64 bytes.",
  InvalidEventTime: "The event time must be set and no more than one day in the future.",
  MileageRequired: "This record type needs a mileage reading.",
  MileageWithoutHasMileage: "Leave mileage empty or enter a reading.",
  UseRecordOdometerReplacement: "Record odometer replacements with the replacement form.",
  ZeroDocumentHash: "An odometer replacement needs a supporting document.",
  RecordNotFound: "No record with that ID exists.",
  CannotCorrectCorrection: "Correct the original record, not a correction.",
  CorrectionTargetMismatch: "A correction must be for the same vehicle and record type.",
  NotOriginalSubmitter: "Only the organisation that submitted a record can correct it.",
  FlagNotFound: "No flag with that ID exists.",
  DuplicateOpenFlag: "This record already has an open flag for that reason.",
  InvalidResolution: "Choose a resolution.",
  ZeroNoteHash: "Write a short note explaining the resolution.",
  FlagAlreadyResolved: "This flag has already been resolved.",
};

/** A message for a contract error name, or a general one if the name is unknown. */
export function contractErrorMessage(errorName: string | undefined): string {
  return (
    (errorName === undefined ? undefined : CONTRACT_ERROR_MESSAGES[errorName]) ??
    "The transaction could not be completed. Check the input and try again."
  );
}
