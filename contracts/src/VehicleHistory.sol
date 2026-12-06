// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IVehicleHistory} from "./IVehicleHistory.sol";

/// @title Vehicle history ledger
/// @notice Authorised organisations record events in a vehicle's life. Records and flags are
/// append-only; the contract is not upgradeable (ADR-0002) and holds no value.
/// @dev Every state-changing function follows: access check, input validation, state changes,
/// events. No loops in state-changing functions (G4).
contract VehicleHistory is IVehicleHistory, AccessControl, Pausable {
    /// @notice Role of a manufacturer backend that reports connected-car readings.
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    /// @notice Role of a certified garage (service records, odometer replacements).
    bytes32 public constant GARAGE_ROLE = keccak256("GARAGE_ROLE");
    /// @notice Role of a roadworthiness inspection centre.
    bytes32 public constant INSPECTOR_ROLE = keccak256("INSPECTOR_ROLE");
    /// @notice Role of an insurer (accident records).
    bytes32 public constant INSURER_ROLE = keccak256("INSURER_ROLE");
    /// @notice Role of a national vehicle register (ownership transfers).
    bytes32 public constant REGISTRY_ROLE = keccak256("REGISTRY_ROLE");
    /// @notice Role of the consistency checker service (raises flags).
    bytes32 public constant CHECKER_ROLE = keccak256("CHECKER_ROLE");
    /// @notice Role of the consortium review desk (resolves flags).
    bytes32 public constant REVIEWER_ROLE = keccak256("REVIEWER_ROLE");

    /// @notice How far in the future an event time may lie, to allow for clock skew (V2).
    uint64 public constant MAX_FUTURE_EVENT_SECONDS = 1 days;
    /// @notice Longest organisation name, in bytes.
    uint256 public constant MAX_NAME_BYTES = 64;
    /// @notice Length of an ISO 3166-1 alpha-2 country code.
    uint256 public constant COUNTRY_CODE_BYTES = 2;

    /// @inheritdoc IVehicleHistory
    uint64 public recordCount;
    /// @inheritdoc IVehicleHistory
    uint64 public flagCount;

    mapping(uint64 recordId => Record) private records;
    mapping(uint64 flagId => Flag) private flags;
    mapping(bytes32 vehicleId => uint64[]) private vehicleRecordIds;
    mapping(uint64 recordId => uint64[]) private recordFlagIds;
    mapping(bytes32 vehicleId => VehicleState) private vehicleStates;
    mapping(address account => Organisation) private organisations;
    mapping(uint64 recordId => mapping(FlagReason => bool)) private openFlagExists;

    /// @notice Allows the caller only if it is registered, active and holds `role` (AC1, AC3).
    /// @dev A role granted with `grantRole` alone is not enough: the registry must agree.
    modifier onlyActiveOrganisation(bytes32 role) {
        _checkActiveOrganisation(msg.sender, role);
        _;
    }

    /// @param admin The consortium secretariat account; receives `DEFAULT_ADMIN_ROLE`.
    constructor(address admin) {
        if (admin == address(0)) revert ZeroAccount();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // ---------------------------------------------------------------- admin

    /// @inheritdoc IVehicleHistory
    function registerOrganisation(
        address account,
        bytes32 role,
        string calldata name,
        string calldata countryCode
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (account == address(0)) revert ZeroAccount();
        if (!_isOrganisationRole(role)) revert InvalidOrganisationRole(role);
        if (organisations[account].registeredAt != 0) revert AlreadyRegistered(account);
        if (!_isValidCountryCode(countryCode)) revert InvalidCountryCode(countryCode);
        uint256 nameLength = bytes(name).length;
        if (nameLength == 0 || nameLength > MAX_NAME_BYTES) revert InvalidNameLength(nameLength);

        organisations[account] = Organisation({
            name: name,
            countryCode: countryCode,
            role: role,
            active: true,
            registeredAt: _currentTime()
        });
        _grantRole(role, account);

        emit OrganisationRegistered(account, role, name, countryCode);
    }

    /// @inheritdoc IVehicleHistory
    function deactivateOrganisation(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        Organisation storage organisation = organisations[account];
        if (organisation.registeredAt == 0) revert NotRegisteredOrganisation(account);
        if (!organisation.active) revert OrganisationInactive(account);

        organisation.active = false;
        _revokeRole(organisation.role, account);

        emit OrganisationDeactivated(account);
    }

    /// @inheritdoc IVehicleHistory
    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    /// @inheritdoc IVehicleHistory
    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    // ---------------------------------------------------------------- records

    /// @inheritdoc IVehicleHistory
    function submitRecord(
        bytes32 vehicleId,
        RecordType recordType,
        bool hasMileage,
        uint32 mileage,
        uint64 eventTime,
        bytes32 detailsHash,
        bytes32 documentHash,
        uint64 correctsRecordId
    ) external whenNotPaused onlyActiveOrganisation(requiredRole(recordType)) returns (uint64) {
        if (recordType == RecordType.OdometerReplacement) revert UseRecordOdometerReplacement();
        _validateRecordInput(vehicleId, eventTime, detailsHash);
        if (_isMileageRequired(recordType) && !hasMileage) revert MileageRequired(recordType);
        if (!hasMileage && mileage != 0) revert MileageWithoutHasMileage(mileage);

        Record memory record = Record({
            vehicleId: vehicleId,
            detailsHash: detailsHash,
            documentHash: documentHash,
            submitter: msg.sender,
            eventTime: eventTime,
            submittedAt: _currentTime(),
            correctsRecordId: correctsRecordId,
            mileage: mileage,
            odometerEpoch: vehicleStates[vehicleId].odometerEpoch,
            recordType: recordType,
            hasMileage: hasMileage
        });
        if (correctsRecordId != 0) {
            return _submitCorrection(record);
        }
        return _submitNewRecord(record);
    }

    /// @inheritdoc IVehicleHistory
    function recordOdometerReplacement(
        bytes32 vehicleId,
        uint64 eventTime,
        uint32 oldOdometerReading,
        uint32 newOdometerReading,
        bytes32 detailsHash,
        bytes32 documentHash
    )
        external
        whenNotPaused
        onlyActiveOrganisation(requiredRole(RecordType.OdometerReplacement))
        returns (uint64 recordId)
    {
        _validateRecordInput(vehicleId, eventTime, detailsHash);
        if (documentHash == bytes32(0)) revert ZeroDocumentHash();

        VehicleState storage state = vehicleStates[vehicleId];
        uint16 newEpoch = state.odometerEpoch + 1;
        recordId = _storeRecord(
            Record({
                vehicleId: vehicleId,
                detailsHash: detailsHash,
                documentHash: documentHash,
                submitter: msg.sender,
                eventTime: eventTime,
                submittedAt: _currentTime(),
                correctsRecordId: 0,
                mileage: newOdometerReading,
                odometerEpoch: newEpoch,
                recordType: RecordType.OdometerReplacement,
                hasMileage: true
            })
        );
        // M4: the new epoch starts from the new reading. M2 is not run, because a low new
        // reading is expected here; the checker reviews the stated old reading (C4).
        state.odometerEpoch = newEpoch;
        state.lastMileage = newOdometerReading;
        state.lastEventTime = eventTime;
        state.lastMileageRecordId = recordId;

        emit RecordSubmitted(recordId, vehicleId, msg.sender, RecordType.OdometerReplacement, 0);
        emit OdometerReplaced(recordId, vehicleId, oldOdometerReading, newOdometerReading, newEpoch);
    }

    // ---------------------------------------------------------------- flags

    /// @inheritdoc IVehicleHistory
    function raiseFlag(uint64 recordId, FlagReason reason, bytes32 evidenceHash)
        external
        whenNotPaused
        onlyActiveOrganisation(CHECKER_ROLE)
        returns (uint64 flagId)
    {
        if (!_recordExists(recordId)) revert RecordNotFound(recordId);
        if (evidenceHash == bytes32(0)) revert ZeroEvidenceHash();
        if (openFlagExists[recordId][reason]) revert DuplicateOpenFlag(recordId, reason);

        flagId = _storeFlag(recordId, reason, msg.sender, evidenceHash);

        emit FlagRaised(flagId, recordId, msg.sender, reason, evidenceHash);
    }

    /// @inheritdoc IVehicleHistory
    function resolveFlag(uint64 flagId, Resolution resolution, bytes32 noteHash)
        external
        whenNotPaused
        onlyActiveOrganisation(REVIEWER_ROLE)
    {
        if (!_flagExists(flagId)) revert FlagNotFound(flagId);
        if (resolution == Resolution.None) revert InvalidResolution();
        if (noteHash == bytes32(0)) revert ZeroNoteHash();
        Flag storage flag = flags[flagId];
        if (flag.resolution != Resolution.None) revert FlagAlreadyResolved(flagId);

        flag.resolution = resolution;
        flag.resolvedBy = msg.sender;
        flag.resolutionNoteHash = noteHash;
        flag.resolvedAt = _currentTime();
        openFlagExists[flag.recordId][flag.reason] = false;

        emit FlagResolved(flagId, msg.sender, resolution, noteHash);
    }

    // ---------------------------------------------------------------- views

    /// @inheritdoc IVehicleHistory
    function requiredRole(RecordType recordType) public pure returns (bytes32) {
        if (recordType == RecordType.VehicleReading) return MANUFACTURER_ROLE;
        if (recordType == RecordType.Inspection) return INSPECTOR_ROLE;
        if (recordType == RecordType.Accident) return INSURER_ROLE;
        if (recordType == RecordType.OwnershipTransfer) return REGISTRY_ROLE;
        // Service and OdometerReplacement are both garage work.
        return GARAGE_ROLE;
    }

    /// @inheritdoc IVehicleHistory
    function getRecord(uint64 recordId) external view returns (Record memory) {
        if (!_recordExists(recordId)) revert RecordNotFound(recordId);
        return records[recordId];
    }

    /// @inheritdoc IVehicleHistory
    function getVehicleRecordIds(bytes32 vehicleId) external view returns (uint64[] memory) {
        return vehicleRecordIds[vehicleId];
    }

    /// @inheritdoc IVehicleHistory
    function getRecordFlagIds(uint64 recordId) external view returns (uint64[] memory) {
        return recordFlagIds[recordId];
    }

    /// @inheritdoc IVehicleHistory
    function getFlag(uint64 flagId) external view returns (Flag memory) {
        if (!_flagExists(flagId)) revert FlagNotFound(flagId);
        return flags[flagId];
    }

    /// @inheritdoc IVehicleHistory
    function getVehicleState(bytes32 vehicleId) external view returns (VehicleState memory) {
        return vehicleStates[vehicleId];
    }

    /// @inheritdoc IVehicleHistory
    function getOrganisation(address account) external view returns (Organisation memory) {
        return organisations[account];
    }

    // ---------------------------------------------------------------- internal

    /// @dev Stores a new (non-correction) record and applies the on-chain mileage rule.
    function _submitNewRecord(Record memory record) private returns (uint64 recordId) {
        recordId = _storeRecord(record);
        uint64 flagId = 0;
        if (record.hasMileage) {
            flagId =
                _applyMileageRules(record.vehicleId, recordId, record.mileage, record.eventTime);
        }

        emit RecordSubmitted(recordId, record.vehicleId, msg.sender, record.recordType, 0);
        if (flagId != 0) {
            emit FlagRaised(flagId, recordId, address(this), FlagReason.MileageDecrease, 0);
        }
    }

    /// @dev C-1 to C-4: validates the target, stores the correction, and updates `lastMileage`
    /// only when the original is the vehicle's latest in-order reading. Never runs M2 (C-4).
    function _submitCorrection(Record memory correction) private returns (uint64 recordId) {
        uint64 originalId = correction.correctsRecordId;
        if (!_recordExists(originalId)) revert RecordNotFound(originalId);
        Record storage original = records[originalId];
        if (original.correctsRecordId != 0) revert CannotCorrectCorrection(originalId);
        if (
            original.vehicleId != correction.vehicleId
                || original.recordType != correction.recordType
        ) {
            revert CorrectionTargetMismatch(originalId);
        }
        if (original.submitter != msg.sender) revert NotOriginalSubmitter(originalId, msg.sender);

        correction.odometerEpoch = original.odometerEpoch;
        recordId = _storeRecord(correction);
        VehicleState storage state = vehicleStates[correction.vehicleId];
        if (correction.hasMileage && state.lastMileageRecordId == originalId) {
            state.lastMileage = correction.mileage;
        }

        emit RecordSubmitted(
            recordId, correction.vehicleId, msg.sender, correction.recordType, originalId
        );
    }

    /// @dev M2 and M3. Only in-order readings (eventTime >= lastEventTime) update the state,
    /// including a decrease; a decrease also raises a flag from the contract itself.
    /// Backfilled readings are left to the checker (C1). Returns the flag ID, or 0.
    function _applyMileageRules(
        bytes32 vehicleId,
        uint64 recordId,
        uint32 mileage,
        uint64 eventTime
    ) private returns (uint64 flagId) {
        VehicleState storage state = vehicleStates[vehicleId];
        if (eventTime < state.lastEventTime) return 0;

        bool isDecrease = mileage < state.lastMileage;
        state.lastMileage = mileage;
        state.lastEventTime = eventTime;
        state.lastMileageRecordId = recordId;
        if (isDecrease) {
            flagId = _storeFlag(recordId, FlagReason.MileageDecrease, address(this), bytes32(0));
        }
    }

    /// @dev Assigns the next record ID and indexes the record by vehicle.
    function _storeRecord(Record memory record) private returns (uint64 recordId) {
        recordId = ++recordCount;
        records[recordId] = record;
        vehicleRecordIds[record.vehicleId].push(recordId);
    }

    /// @dev Assigns the next flag ID, indexes it by record and marks the reason as open (F3).
    function _storeFlag(uint64 recordId, FlagReason reason, address raisedBy, bytes32 evidenceHash)
        private
        returns (uint64 flagId)
    {
        flagId = ++flagCount;
        flags[flagId] = Flag({
            recordId: recordId,
            reason: reason,
            raisedBy: raisedBy,
            evidenceHash: evidenceHash,
            raisedAt: _currentTime(),
            resolution: Resolution.None,
            resolvedBy: address(0),
            resolutionNoteHash: bytes32(0),
            resolvedAt: 0
        });
        recordFlagIds[recordId].push(flagId);
        openFlagExists[recordId][reason] = true;
    }

    /// @dev V1 and V2, shared by both submission functions.
    function _validateRecordInput(bytes32 vehicleId, uint64 eventTime, bytes32 detailsHash)
        private
        view
    {
        if (vehicleId == bytes32(0)) revert ZeroVehicleId();
        if (detailsHash == bytes32(0)) revert ZeroDetailsHash();
        uint64 latestAllowed = _currentTime() + MAX_FUTURE_EVENT_SECONDS;
        // Rule V2 is the one logic use of block.timestamp; validator drift of seconds is
        // irrelevant against a one-day allowance.
        // forge-lint: disable-next-line(block-timestamp)
        if (eventTime == 0 || eventTime > latestAllowed) {
            revert InvalidEventTime(eventTime, latestAllowed);
        }
    }

    /// @dev Reverts unless `account` is registered, active and holds `role` (AC1, AC3, AC5).
    function _checkActiveOrganisation(address account, bytes32 role) private view {
        Organisation storage organisation = organisations[account];
        if (organisation.registeredAt == 0) revert NotRegisteredOrganisation(account);
        if (!organisation.active) revert OrganisationInactive(account);
        if (organisation.role != role || !hasRole(role, account)) {
            revert MissingRole(account, role);
        }
    }

    /// @dev block.timestamp as uint64. Used only for `*At` fields and rule V2.
    function _currentTime() private view returns (uint64) {
        // casting to 'uint64' is safe because unix seconds fit in uint64 for ~584 billion years
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint64(block.timestamp);
    }

    function _recordExists(uint64 recordId) private view returns (bool) {
        return recordId != 0 && recordId <= recordCount;
    }

    function _flagExists(uint64 flagId) private view returns (bool) {
        return flagId != 0 && flagId <= flagCount;
    }

    function _isMileageRequired(RecordType recordType) private pure returns (bool) {
        return recordType == RecordType.VehicleReading || recordType == RecordType.Service
            || recordType == RecordType.Inspection || recordType == RecordType.OdometerReplacement;
    }

    function _isOrganisationRole(bytes32 role) private pure returns (bool) {
        return role == MANUFACTURER_ROLE || role == GARAGE_ROLE || role == INSPECTOR_ROLE
            || role == INSURER_ROLE || role == REGISTRY_ROLE || role == CHECKER_ROLE
            || role == REVIEWER_ROLE;
    }

    /// @dev Exactly two ASCII capital letters. Two fixed checks, so no loop is needed.
    function _isValidCountryCode(string calldata countryCode) private pure returns (bool) {
        bytes calldata code = bytes(countryCode);
        return
            code.length == COUNTRY_CODE_BYTES && _isCapitalLetter(code[0])
                && _isCapitalLetter(code[1]);
    }

    function _isCapitalLetter(bytes1 character) private pure returns (bool) {
        return character >= "A" && character <= "Z";
    }
}
