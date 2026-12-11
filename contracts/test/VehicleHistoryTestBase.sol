// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {VehicleHistory} from "../src/VehicleHistory.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Shared fixture: a fresh contract with one registered organisation per role, at a fixed
/// timestamp. Each test gets its own copy (Foundry runs setUp per test), so no state is shared.
abstract contract VehicleHistoryTestBase is Test {
    uint64 internal constant START_TIME = 1_750_000_000;
    uint64 internal constant ONE_DAY = 1 days;
    uint64 internal constant ONE_MONTH = 30 days;

    bytes32 internal constant VEHICLE = keccak256("synthetic-vehicle-1");
    bytes32 internal constant OTHER_VEHICLE = keccak256("synthetic-vehicle-2");
    bytes32 internal constant DETAILS = keccak256("details");
    bytes32 internal constant DOCUMENT = keccak256("document");
    bytes32 internal constant EVIDENCE = keccak256("evidence");
    bytes32 internal constant NOTE = keccak256("note");

    VehicleHistory internal history;

    address internal admin = makeAddr("admin");
    address internal manufacturer = makeAddr("manufacturer");
    address internal garage = makeAddr("garage");
    address internal otherGarage = makeAddr("otherGarage");
    address internal inspector = makeAddr("inspector");
    address internal insurer = makeAddr("insurer");
    address internal registry = makeAddr("registry");
    address internal checker = makeAddr("checker");
    address internal reviewer = makeAddr("reviewer");
    address internal outsider = makeAddr("outsider");

    function setUp() public virtual {
        vm.warp(START_TIME);
        history = new VehicleHistory(admin);

        vm.startPrank(admin);
        history.registerOrganisation(
            manufacturer, history.MANUFACTURER_ROLE(), "Nordic Demo Motors", "DE"
        );
        history.registerOrganisation(garage, history.GARAGE_ROLE(), "Garage Alfa Riga", "LV");
        history.registerOrganisation(otherGarage, history.GARAGE_ROLE(), "Garage Beta Berlin", "DE");
        history.registerOrganisation(
            inspector, history.INSPECTOR_ROLE(), "Inspection Centre LV-Demo", "LV"
        );
        history.registerOrganisation(insurer, history.INSURER_ROLE(), "Insurer Gamma", "LV");
        history.registerOrganisation(registry, history.REGISTRY_ROLE(), "Vehicle Register LV", "LV");
        history.registerOrganisation(checker, history.CHECKER_ROLE(), "Consistency Checker", "LV");
        history.registerOrganisation(reviewer, history.REVIEWER_ROLE(), "Review Desk", "LV");
        vm.stopPrank();
    }

    /// @dev Submits a new record with a mileage as `submitter`.
    function _submit(
        address submitter,
        IVehicleHistory.RecordType recordType,
        uint32 mileage,
        uint64 eventTime
    ) internal returns (uint64) {
        vm.prank(submitter);
        return history.submitRecord(VEHICLE, recordType, true, mileage, eventTime, DETAILS, 0, 0);
    }

    /// @dev A manufacturer reading on VEHICLE.
    function _reading(uint32 mileage, uint64 eventTime) internal returns (uint64) {
        return _submit(manufacturer, IVehicleHistory.RecordType.VehicleReading, mileage, eventTime);
    }

    /// @dev A garage service record on VEHICLE.
    function _service(uint32 mileage, uint64 eventTime) internal returns (uint64) {
        return _submit(garage, IVehicleHistory.RecordType.Service, mileage, eventTime);
    }

    /// @dev A garage correction of `originalId`, a service record on VEHICLE.
    function _correctService(uint64 originalId, uint32 mileage, uint64 eventTime)
        internal
        returns (uint64)
    {
        vm.prank(garage);
        return history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            mileage,
            eventTime,
            DETAILS,
            0,
            originalId
        );
    }

    /// @dev A garage odometer replacement on VEHICLE.
    function _replace(uint32 oldReading, uint32 newReading, uint64 eventTime)
        internal
        returns (uint64)
    {
        vm.prank(garage);
        return history.recordOdometerReplacement(
            VEHICLE, eventTime, oldReading, newReading, DETAILS, DOCUMENT
        );
    }

    /// @dev The checker raises a flag on `recordId`.
    function _raise(uint64 recordId, IVehicleHistory.FlagReason reason) internal returns (uint64) {
        vm.prank(checker);
        return history.raiseFlag(recordId, reason, EVIDENCE);
    }

    /// @dev Number of flags attached to `recordId`.
    function _flagCountOn(uint64 recordId) internal view returns (uint256) {
        return history.getRecordFlagIds(recordId).length;
    }
}
