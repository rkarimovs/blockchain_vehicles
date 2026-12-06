// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules M1–M4 (SPEC.md §5): accept and flag, never reject on mileage.
contract MileageTest is VehicleHistoryTestBase {
    /// @dev Earliest event time used in fuzz tests, so "earlier" times stay non-zero (V2).
    uint64 internal constant FUZZ_BASE_TIME = START_TIME - 365 days;

    // ---------------------------------------------------------------- M1

    function test_M1_extremeMileageValuesAreStored() public {
        uint64 highId = _reading(type(uint32).max, START_TIME - ONE_DAY);
        uint64 zeroId = _reading(0, START_TIME);
        assertEq(history.getRecord(highId).mileage, type(uint32).max);
        assertEq(history.getRecord(zeroId).mileage, 0);
    }

    function testFuzz_M1_anyMileageIsStored(uint32 firstMileage, uint32 secondMileage) public {
        uint64 firstId = _reading(firstMileage, START_TIME - ONE_DAY);
        uint64 secondId = _service(secondMileage, START_TIME);
        assertEq(history.getRecord(firstId).mileage, firstMileage);
        assertEq(history.getRecord(secondId).mileage, secondMileage);
        assertEq(history.recordCount(), 2);
    }

    // ---------------------------------------------------------------- M2

    function test_M2_decreaseIsStoredAndFlaggedByContract() public {
        _reading(120_000, START_TIME - ONE_MONTH);
        uint64 rollbackId = _service(80_000, START_TIME);

        assertEq(history.getRecord(rollbackId).mileage, 80_000);
        uint64[] memory flagIds = history.getRecordFlagIds(rollbackId);
        assertEq(flagIds.length, 1);
        IVehicleHistory.Flag memory flag = history.getFlag(flagIds[0]);
        assertEq(uint8(flag.reason), uint8(IVehicleHistory.FlagReason.MileageDecrease));
        assertEq(flag.raisedBy, address(history));
        assertEq(flag.evidenceHash, bytes32(0));
        assertEq(flag.raisedAt, START_TIME);
        assertEq(uint8(flag.resolution), uint8(IVehicleHistory.Resolution.None));
    }

    function test_M2_equalMileageIsNotFlagged() public {
        _reading(50_000, START_TIME - ONE_DAY);
        uint64 recordId = _service(50_000, START_TIME);
        assertEq(_flagCountOn(recordId), 0);
    }

    function test_M2_lowerMileageAtSameEventTimeIsFlagged() public {
        _reading(50_000, START_TIME);
        uint64 recordId = _service(49_999, START_TIME);
        assertEq(_flagCountOn(recordId), 1);
    }

    function test_M2_firstReadingOfVehicleIsNotFlagged() public {
        uint64 recordId = _reading(0, START_TIME);
        assertEq(_flagCountOn(recordId), 0);
    }

    function test_M2_vehiclesAreCheckedIndependently() public {
        _reading(120_000, START_TIME - ONE_DAY);
        vm.prank(garage);
        uint64 otherId = history.submitRecord(
            OTHER_VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
        assertEq(_flagCountOn(otherId), 0);
    }

    function testFuzz_M2_flagRaisedExactlyWhenMileageDecreases(
        uint32 firstMileage,
        uint32 secondMileage,
        uint32 gapSeconds
    ) public {
        uint64 firstTime = FUZZ_BASE_TIME;
        uint64 secondTime = firstTime + uint64(bound(gapSeconds, 0, 365 days));
        _reading(firstMileage, firstTime);
        uint64 secondId = _service(secondMileage, secondTime);

        uint256 expectedFlags = secondMileage < firstMileage ? 1 : 0;
        assertEq(_flagCountOn(secondId), expectedFlags);
        assertEq(history.getVehicleState(VEHICLE).lastMileage, secondMileage);
    }

    // ---------------------------------------------------------------- M3

    function test_M3_backfilledRecordSkipsCheckAndLeavesStateUnchanged() public {
        _reading(50_000, START_TIME - 60 days);
        uint64 latestId = _reading(70_000, START_TIME);
        uint64 backfilledId = _service(45_000, START_TIME - 30 days);

        assertEq(history.getRecord(backfilledId).mileage, 45_000);
        assertEq(_flagCountOn(backfilledId), 0);
        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.lastMileage, 70_000);
        assertEq(state.lastEventTime, START_TIME);
        assertEq(state.lastMileageRecordId, latestId);
    }

    function test_M3_stateFollowsInOrderDecrease() public {
        _reading(120_000, START_TIME - 60 days);
        uint64 rollbackId = _service(80_000, START_TIME - 30 days);
        uint64 laterId = _reading(85_000, START_TIME);

        assertEq(_flagCountOn(rollbackId), 1);
        assertEq(_flagCountOn(laterId), 0);
        assertEq(history.getVehicleState(VEHICLE).lastMileage, 85_000);
    }

    function test_M3_recordsWithoutMileageDoNotChangeState() public {
        uint64 readingId = _reading(50_000, START_TIME - ONE_DAY);
        vm.prank(insurer);
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, false, 0, START_TIME, DETAILS, 0, 0
        );
        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.lastMileageRecordId, readingId);
        assertEq(state.lastEventTime, START_TIME - ONE_DAY);
    }

    function testFuzz_M3_backfilledRecordsNeverChangeStateOrRaiseFlags(
        uint32 latestMileage,
        uint32 backfilledMileage,
        uint32 secondsEarlier
    ) public {
        uint64 latestId = _reading(latestMileage, START_TIME);
        uint64 backfilledTime = START_TIME - uint64(bound(secondsEarlier, 1, START_TIME - 1));
        uint64 backfilledId = _service(backfilledMileage, backfilledTime);

        assertEq(_flagCountOn(backfilledId), 0);
        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.lastMileage, latestMileage);
        assertEq(state.lastEventTime, START_TIME);
        assertEq(state.lastMileageRecordId, latestId);
    }

    // ---------------------------------------------------------------- M4

    function test_M4_replacementStartsNewEpochAndResetsState() public {
        _reading(150_000, START_TIME - 60 days);
        uint64 replacementId = _replace(150_200, 0, START_TIME - 30 days);

        IVehicleHistory.Record memory replacement = history.getRecord(replacementId);
        assertEq(replacement.mileage, 0);
        assertEq(replacement.odometerEpoch, 1);
        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.odometerEpoch, 1);
        assertEq(state.lastMileage, 0);
        assertEq(state.lastEventTime, START_TIME - 30 days);
        assertEq(state.lastMileageRecordId, replacementId);
    }

    function test_M4_replacementEmitsOldAndNewReadings() public {
        _reading(150_000, START_TIME - 60 days);
        vm.expectEmit(address(history));
        emit IVehicleHistory.OdometerReplaced(2, VEHICLE, 150_200, 0, 1);
        _replace(150_200, 0, START_TIME - 30 days);
    }

    function test_M4_replacementItselfIsNeverFlagged() public {
        _reading(150_000, START_TIME - 60 days);
        uint64 replacementId = _replace(150_200, 0, START_TIME - 30 days);
        assertEq(_flagCountOn(replacementId), 0);
        assertEq(history.flagCount(), 0);
    }

    function test_M4_readingsAfterReplacementAreComparedWithinNewEpoch() public {
        _reading(150_000, START_TIME - 90 days);
        _replace(150_200, 0, START_TIME - 60 days);
        uint64 firstId = _reading(4000, START_TIME - 30 days);
        uint64 secondId = _service(9000, START_TIME);

        assertEq(history.flagCount(), 0);
        assertEq(history.getRecord(firstId).odometerEpoch, 1);
        assertEq(history.getRecord(secondId).odometerEpoch, 1);
    }

    function test_M4_decreaseWithinNewEpochIsFlagged() public {
        _replace(150_200, 0, START_TIME - 60 days);
        _reading(9000, START_TIME - 30 days);
        uint64 rollbackId = _service(4000, START_TIME);
        assertEq(_flagCountOn(rollbackId), 1);
    }

    function test_M4_backfilledReadingFromBeforeReplacementIsNotChecked() public {
        _reading(140_000, START_TIME - 90 days);
        _replace(150_200, 0, START_TIME - 30 days);
        uint64 lateId = _service(145_000, START_TIME - 60 days);

        assertEq(_flagCountOn(lateId), 0);
        // The stored epoch is the epoch at submission time (SPEC.md §4.3); the checker derives
        // the real epoch from event times.
        assertEq(history.getRecord(lateId).odometerEpoch, 1);
        assertEq(history.getVehicleState(VEHICLE).lastMileage, 0);
    }

    function testFuzz_M4_newEpochComparesOnlyWithNewReading(
        uint32 oldEpochMileage,
        uint32 newReading,
        uint32 nextMileage
    ) public {
        _reading(oldEpochMileage, START_TIME - 60 days);
        _replace(oldEpochMileage, newReading, START_TIME - 30 days);
        uint64 nextId = _service(nextMileage, START_TIME);

        uint256 expectedFlags = nextMileage < newReading ? 1 : 0;
        assertEq(_flagCountOn(nextId), expectedFlags);
        assertEq(history.getRecord(nextId).odometerEpoch, 1);
    }
}
