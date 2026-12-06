// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules V1–V4 (SPEC.md §5): malformed input reverts and nothing is stored.
contract ValidationTest is VehicleHistoryTestBase {
    // ---------------------------------------------------------------- V1

    function test_V1_zeroVehicleIdReverts() public {
        vm.prank(garage);
        vm.expectRevert(IVehicleHistory.ZeroVehicleId.selector);
        history.submitRecord(
            bytes32(0), IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
        assertEq(history.recordCount(), 0);
    }

    function test_V1_zeroDetailsHashReverts() public {
        vm.prank(garage);
        vm.expectRevert(IVehicleHistory.ZeroDetailsHash.selector);
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, bytes32(0), 0, 0
        );
    }

    function test_V1_replacementWithZeroVehicleIdReverts() public {
        vm.prank(garage);
        vm.expectRevert(IVehicleHistory.ZeroVehicleId.selector);
        history.recordOdometerReplacement(bytes32(0), START_TIME, 1000, 0, DETAILS, DOCUMENT);
    }

    // ---------------------------------------------------------------- V2

    function test_V2_zeroEventTimeReverts() public {
        uint64 latestAllowed = START_TIME + ONE_DAY;
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.InvalidEventTime.selector, 0, latestAllowed)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, 0, DETAILS, 0, 0
        );
    }

    function test_V2_eventTimeMoreThanOneDayAheadReverts() public {
        uint64 latestAllowed = START_TIME + ONE_DAY;
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IVehicleHistory.InvalidEventTime.selector, latestAllowed + 1, latestAllowed
            )
        );
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            1000,
            latestAllowed + 1,
            DETAILS,
            0,
            0
        );
    }

    function test_V2_eventTimeExactlyOneDayAheadIsAccepted() public {
        uint64 recordId = _service(1000, START_TIME + ONE_DAY);
        assertEq(history.getRecord(recordId).eventTime, START_TIME + ONE_DAY);
    }

    function test_V2_backdatedEventIsAccepted() public {
        uint64 recordId = _service(1000, 1);
        assertEq(history.getRecord(recordId).eventTime, 1);
    }

    function test_V2_replacementWithFutureEventTimeReverts() public {
        uint64 latestAllowed = START_TIME + ONE_DAY;
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IVehicleHistory.InvalidEventTime.selector, latestAllowed + 1, latestAllowed
            )
        );
        history.recordOdometerReplacement(VEHICLE, latestAllowed + 1, 1000, 0, DETAILS, DOCUMENT);
    }

    // ---------------------------------------------------------------- V3

    function test_V3_requiredMileageMissingReverts() public {
        address[3] memory submitters = [manufacturer, garage, inspector];
        IVehicleHistory.RecordType[3] memory types = [
            IVehicleHistory.RecordType.VehicleReading,
            IVehicleHistory.RecordType.Service,
            IVehicleHistory.RecordType.Inspection
        ];
        for (uint256 i = 0; i < types.length; i++) {
            vm.prank(submitters[i]);
            vm.expectRevert(
                abi.encodeWithSelector(IVehicleHistory.MileageRequired.selector, types[i])
            );
            history.submitRecord(VEHICLE, types[i], false, 0, START_TIME, DETAILS, 0, 0);
        }
        assertEq(history.recordCount(), 0);
    }

    function test_V3_optionalMileageMayBeOmitted() public {
        vm.prank(insurer);
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, false, 0, START_TIME, DETAILS, 0, 0
        );
        vm.prank(registry);
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.OwnershipTransfer,
            false,
            0,
            START_TIME,
            DETAILS,
            0,
            0
        );
        assertEq(history.recordCount(), 2);
    }

    function test_V3_mileageWithoutHasMileageReverts() public {
        vm.prank(insurer);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MileageWithoutHasMileage.selector, 5000)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, false, 5000, START_TIME, DETAILS, 0, 0
        );
    }

    // ---------------------------------------------------------------- V4

    function test_V4_odometerReplacementThroughSubmitRecordReverts() public {
        vm.prank(garage);
        vm.expectRevert(IVehicleHistory.UseRecordOdometerReplacement.selector);
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.OdometerReplacement,
            true,
            0,
            START_TIME,
            DETAILS,
            DOCUMENT,
            0
        );
        assertEq(history.recordCount(), 0);
    }

    function test_V4_replacementWithoutDocumentReverts() public {
        vm.prank(garage);
        vm.expectRevert(IVehicleHistory.ZeroDocumentHash.selector);
        history.recordOdometerReplacement(VEHICLE, START_TIME, 150_200, 0, DETAILS, bytes32(0));
        assertEq(history.recordCount(), 0);
    }

    function test_V4_replacementWithDocumentIsStored() public {
        uint64 recordId = _replace(150_200, 0, START_TIME);
        IVehicleHistory.Record memory record = history.getRecord(recordId);
        assertEq(uint8(record.recordType), uint8(IVehicleHistory.RecordType.OdometerReplacement));
        assertEq(record.documentHash, DOCUMENT);
        assertTrue(record.hasMileage);
    }
}
