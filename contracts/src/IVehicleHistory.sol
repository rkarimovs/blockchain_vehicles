// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title Vehicle history ledger interface
/// @notice Types, events, errors and functions of the vehicle history ledger (SPEC.md §4–§6.1).
/// @dev The ledger records who reported what and when. It cannot show that a reading is correct.
interface IVehicleHistory {
    // ---------------------------------------------------------------- types

    /// @notice Kinds of event in a vehicle's life (SPEC.md §4.2).
    enum RecordType {
        VehicleReading,
        Service,
        Inspection,
        Accident,
        OwnershipTransfer,
        OdometerReplacement
    }

    /// @notice Why a flag was raised.
    enum FlagReason {
        MileageDecrease,
        ImplausibleRate,
        PossibleUnitError,
        SuspiciousReplacement,
        Other
    }

    /// @notice A reviewer's decision on a flag. `None` means the flag is open.
    enum Resolution {
        None,
        ConfirmedFraud,
        OdometerReplaced,
        DataEntryError,
        UnitError,
        Dismissed
    }

    /// @notice One reported event. Written once, never changed.
    struct Record {
        bytes32 vehicleId;
        bytes32 detailsHash;
        bytes32 documentHash;
        address submitter;
        uint64 eventTime;
        uint64 submittedAt;
        uint64 correctsRecordId;
        uint32 mileage;
        uint16 odometerEpoch; // epoch at submission time; a correction copies the original's
        RecordType recordType;
        bool hasMileage;
    }

    /// @notice Per-vehicle state used by the on-chain mileage rule (M2–M4, C-3).
    struct VehicleState {
        uint32 lastMileage;
        uint64 lastEventTime;
        uint64 lastMileageRecordId;
        uint16 odometerEpoch;
    }

    /// @notice A warning attached to a record. Never deleted; resolved at most once.
    struct Flag {
        uint64 recordId;
        FlagReason reason;
        address raisedBy;
        bytes32 evidenceHash;
        uint64 raisedAt;
        Resolution resolution;
        address resolvedBy;
        bytes32 resolutionNoteHash;
        uint64 resolvedAt;
    }

    /// @notice A registry entry. `registeredAt == 0` means the account was never registered.
    struct Organisation {
        string name;
        string countryCode;
        bytes32 role;
        bool active;
        uint64 registeredAt;
    }

    // ---------------------------------------------------------------- events

    /// @notice An organisation was added to the registry and granted its role.
    event OrganisationRegistered(
        address indexed account, bytes32 indexed role, string name, string countryCode
    );

    /// @notice An organisation was deactivated and its role revoked. Its records are unchanged.
    event OrganisationDeactivated(address indexed account);

    /// @notice A record was stored. `correctsRecordId` is 0 unless the record is a correction.
    event RecordSubmitted(
        uint64 indexed recordId,
        bytes32 indexed vehicleId,
        address indexed submitter,
        RecordType recordType,
        uint64 correctsRecordId
    );

    /// @notice An odometer replacement started a new epoch for the vehicle.
    event OdometerReplaced(
        uint64 indexed recordId,
        bytes32 indexed vehicleId,
        uint32 oldOdometerReading,
        uint32 newOdometerReading,
        uint16 newEpoch
    );

    /// @notice A flag was raised, by the checker or by the contract itself (rule M2).
    event FlagRaised(
        uint64 indexed flagId,
        uint64 indexed recordId,
        address indexed raisedBy,
        FlagReason reason,
        bytes32 evidenceHash
    );

    /// @notice A reviewer resolved a flag. The flag itself stays.
    event FlagResolved(
        uint64 indexed flagId, address indexed resolvedBy, Resolution resolution, bytes32 noteHash
    );

    // ---------------------------------------------------------------- errors

    /// @notice The caller has never been registered as an organisation.
    error NotRegisteredOrganisation(address account);
    /// @notice The caller's organisation has been deactivated.
    error OrganisationInactive(address account);
    /// @notice The caller's organisation does not hold the role this action needs.
    error MissingRole(address account, bytes32 requiredRole);

    /// @notice The zero address cannot be registered.
    error ZeroAccount();
    /// @notice The role is not one of the organisation roles (SPEC.md §3).
    error InvalidOrganisationRole(bytes32 role);
    /// @notice The account was registered before; a returning organisation uses a new account.
    error AlreadyRegistered(address account);
    /// @notice A country code must be exactly two letters A–Z.
    error InvalidCountryCode(string countryCode);
    /// @notice A name must be 1–64 bytes long.
    error InvalidNameLength(uint256 length);

    /// @notice The vehicle ID must not be zero (V1).
    error ZeroVehicleId();
    /// @notice The details hash must not be zero (V1).
    error ZeroDetailsHash();
    /// @notice The event time is zero or more than one day in the future (V2).
    error InvalidEventTime(uint64 eventTime, uint64 latestAllowed);
    /// @notice This record type requires a mileage (V3).
    error MileageRequired(RecordType recordType);
    /// @notice A mileage was given while `hasMileage` is false, so the input is ambiguous.
    error MileageWithoutHasMileage(uint32 mileage);
    /// @notice Odometer replacements go through `recordOdometerReplacement` (V4).
    error UseRecordOdometerReplacement();
    /// @notice An odometer replacement needs a supporting document (V4).
    error ZeroDocumentHash();

    /// @notice No record has this ID.
    error RecordNotFound(uint64 recordId);
    /// @notice A correction must reference the original record, not another correction.
    error CannotCorrectCorrection(uint64 recordId);
    /// @notice A correction must have the same vehicle and record type as the original (C-1).
    error CorrectionTargetMismatch(uint64 recordId);
    /// @notice Only the original submitter may correct a record (C-1).
    error NotOriginalSubmitter(uint64 recordId, address submitter);

    /// @notice No flag has this ID.
    error FlagNotFound(uint64 flagId);
    /// @notice A checker flag needs an evidence hash (F4).
    error ZeroEvidenceHash();
    /// @notice The record already has an open flag with this reason (F3).
    error DuplicateOpenFlag(uint64 recordId, FlagReason reason);
    /// @notice `Resolution.None` is not a valid resolution (F2).
    error InvalidResolution();
    /// @notice A resolution needs a note hash (F4).
    error ZeroNoteHash();
    /// @notice The flag has already been resolved (F1).
    error FlagAlreadyResolved(uint64 flagId);

    // ---------------------------------------------------------------- admin

    /// @notice Registers an organisation and grants its role. Admin only; works while paused.
    /// @param account The organisation's signing account.
    /// @param role One of the organisation roles (not the admin role).
    /// @param name Display name, 1–64 bytes. A company name, never a person's.
    /// @param countryCode ISO 3166-1 alpha-2 code, two letters A–Z.
    function registerOrganisation(
        address account,
        bytes32 role,
        string calldata name,
        string calldata countryCode
    ) external;

    /// @notice Deactivates an organisation and revokes its role. Its records stay unchanged.
    /// @param account The organisation's signing account.
    function deactivateOrganisation(address account) external;

    /// @notice Pauses submissions and flag changes (safe interruption). Admin only.
    function pause() external;

    /// @notice Ends a pause. Admin only.
    function unpause() external;

    // ---------------------------------------------------------------- records

    /// @notice Stores a record reported by the caller's organisation, or a correction of one.
    /// @dev Never rejects a record for its mileage value; a decrease is stored and flagged (M1, M2).
    /// @param vehicleId Keyed hash of the VIN (SPEC.md §4.1), never the VIN itself.
    /// @param recordType Must be a type the caller's role may submit (AC2).
    /// @param hasMileage Whether `mileage` carries a reading.
    /// @param mileage Odometer reading in km; must be 0 when `hasMileage` is false.
    /// @param eventTime When the event happened (unix seconds); may be in the past.
    /// @param detailsHash keccak256 of the canonical details JSON.
    /// @param documentHash keccak256 of a supporting document, or 0.
    /// @param correctsRecordId ID of the original record this corrects, or 0.
    /// @return recordId The new record's ID.
    function submitRecord(
        bytes32 vehicleId,
        RecordType recordType,
        bool hasMileage,
        uint32 mileage,
        uint64 eventTime,
        bytes32 detailsHash,
        bytes32 documentHash,
        uint64 correctsRecordId
    ) external returns (uint64 recordId);

    /// @notice Records an odometer replacement and starts a new epoch for the vehicle (M4).
    /// @param vehicleId Keyed hash of the VIN.
    /// @param eventTime When the replacement happened.
    /// @param oldOdometerReading The old odometer's final reading, as stated by the garage.
    /// @param newOdometerReading The new odometer's reading; becomes the record's mileage.
    /// @param detailsHash keccak256 of the canonical details JSON.
    /// @param documentHash keccak256 of the supporting document; required.
    /// @return recordId The new record's ID.
    function recordOdometerReplacement(
        bytes32 vehicleId,
        uint64 eventTime,
        uint32 oldOdometerReading,
        uint32 newOdometerReading,
        bytes32 detailsHash,
        bytes32 documentHash
    ) external returns (uint64 recordId);

    // ---------------------------------------------------------------- flags

    /// @notice Raises a flag on a record. Checker only.
    /// @param recordId The record the flag is attached to.
    /// @param reason Why the flag is raised.
    /// @param evidenceHash keccak256 of the canonical evidence JSON; required.
    /// @return flagId The new flag's ID.
    function raiseFlag(uint64 recordId, FlagReason reason, bytes32 evidenceHash)
        external
        returns (uint64 flagId);

    /// @notice Resolves an open flag. Reviewer only; the flag itself is kept.
    /// @param flagId The flag to resolve.
    /// @param resolution The reviewer's decision; not `None`.
    /// @param noteHash keccak256 of the reviewer's note; required.
    function resolveFlag(uint64 flagId, Resolution resolution, bytes32 noteHash) external;

    // ---------------------------------------------------------------- views

    /// @notice The role allowed to submit a record type (source of truth for the TS mirror).
    function requiredRole(RecordType recordType) external pure returns (bytes32);

    /// @notice A record by ID; reverts if it does not exist.
    function getRecord(uint64 recordId) external view returns (Record memory);

    /// @notice All record IDs of a vehicle, in submission order.
    function getVehicleRecordIds(bytes32 vehicleId) external view returns (uint64[] memory);

    /// @notice All flag IDs attached to a record, in the order raised.
    function getRecordFlagIds(uint64 recordId) external view returns (uint64[] memory);

    /// @notice A flag by ID; reverts if it does not exist.
    function getFlag(uint64 flagId) external view returns (Flag memory);

    /// @notice The on-chain mileage state of a vehicle.
    function getVehicleState(bytes32 vehicleId) external view returns (VehicleState memory);

    /// @notice A registry entry; all fields are zero if the account was never registered.
    function getOrganisation(address account) external view returns (Organisation memory);

    /// @notice Number of records stored; also the highest record ID.
    function recordCount() external view returns (uint64);

    /// @notice Number of flags raised; also the highest flag ID.
    function flagCount() external view returns (uint64);
}
