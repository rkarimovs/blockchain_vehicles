// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules C-1 to C-4 (SPEC.md §5).
contract CorrectionsTest is VehicleHistoryTestBase {
    // ---------------------------------------------------------------- C-1

    function test_C_1_correctionMustReferenceExistingRecord() public {
        vm.prank(garage);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.RecordNotFound.selector, 99));
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 99
        );
    }

    function test_C_1_correctionMustMatchVehicle() public {
        uint64 originalId = _service(41_200, START_TIME);
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.CorrectionTargetMismatch.selector, originalId)
        );
        history.submitRecord(
            OTHER_VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            41_200,
            START_TIME,
            DETAILS,
            0,
            originalId
        );
    }

    function test_C_1_correctionMustMatchRecordType() public {
        vm.prank(insurer);
        uint64 accidentId = history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, true, 1000, START_TIME, DETAILS, 0, 0
        );
        // A garage service record cannot correct the insurer's accident record.
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.CorrectionTargetMismatch.selector, accidentId)
        );
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            1000,
            START_TIME,
            DETAILS,
            0,
            accidentId
        );
    }

    function test_C_1_onlyOriginalSubmitterMayCorrect() public {
        uint64 originalId = _service(412_000, START_TIME);
        vm.prank(otherGarage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IVehicleHistory.NotOriginalSubmitter.selector, originalId, otherGarage
            )
        );
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            41_200,
            START_TIME,
            DETAILS,
            0,
            originalId
        );
    }

    function test_C_1_correctionCannotReferenceAnotherCorrection() public {
        uint64 originalId = _service(412_000, START_TIME);
        uint64 correctionId = _correctService(originalId, 41_200, START_TIME);
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.CannotCorrectCorrection.selector, correctionId)
        );
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            41_300,
            START_TIME,
            DETAILS,
            0,
            correctionId
        );
    }

    // ---------------------------------------------------------------- C-2

    function test_C_2_originalRecordStaysUnchanged() public {
        uint64 originalId = _service(412_000, START_TIME);
        IVehicleHistory.Record memory before = history.getRecord(originalId);
        uint64 correctionId = _correctService(originalId, 41_200, START_TIME);

        assertEq(abi.encode(history.getRecord(originalId)), abi.encode(before));
        IVehicleHistory.Record memory correction = history.getRecord(correctionId);
        assertEq(correction.correctsRecordId, originalId);
        assertEq(correction.mileage, 41_200);
        assertEq(correction.submitter, garage);
    }

    function test_C_2_laterCorrectionsAlsoReferenceTheOriginal() public {
        uint64 originalId = _service(412_000, START_TIME);
        uint64 firstId = _correctService(originalId, 41_000, START_TIME);
        uint64 secondId = _correctService(originalId, 41_200, START_TIME);

        assertGt(secondId, firstId);
        assertEq(history.getRecord(secondId).correctsRecordId, originalId);
        assertEq(history.getVehicleState(VEHICLE).lastMileage, 41_200);
    }

    function test_C_2_correctionCopiesOriginalEpoch() public {
        uint64 originalId = _service(150_000, START_TIME - 60 days);
        _replace(150_200, 0, START_TIME - 30 days);
        uint64 correctionId = _correctService(originalId, 149_000, START_TIME - 60 days);
        assertEq(history.getRecord(correctionId).odometerEpoch, 0);
    }

    // ---------------------------------------------------------------- C-3

    function test_C_3_correctingLatestReadingUpdatesLastMileageOnly() public {
        _reading(39_000, START_TIME - 180 days);
        uint64 typoId = _service(412_000, START_TIME - 90 days);
        _correctService(typoId, 41_200, START_TIME - 90 days);

        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.lastMileage, 41_200);
        assertEq(state.lastEventTime, START_TIME - 90 days);
        assertEq(state.lastMileageRecordId, typoId);

        uint64 nextId = _reading(43_000, START_TIME);
        assertEq(_flagCountOn(nextId), 0);
    }

    function test_C_3_correctingOlderReadingLeavesStateUnchanged() public {
        uint64 olderId = _service(30_000, START_TIME - 90 days);
        uint64 latestId = _reading(40_000, START_TIME);
        _correctService(olderId, 31_000, START_TIME - 90 days);

        IVehicleHistory.VehicleState memory state = history.getVehicleState(VEHICLE);
        assertEq(state.lastMileage, 40_000);
        assertEq(state.lastMileageRecordId, latestId);
    }

    function test_C_3_correctionWithoutMileageLeavesStateUnchanged() public {
        vm.prank(insurer);
        uint64 accidentId = history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, true, 60_000, START_TIME, DETAILS, 0, 0
        );
        vm.prank(insurer);
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Accident,
            false,
            0,
            START_TIME,
            DETAILS,
            0,
            accidentId
        );
        assertEq(history.getVehicleState(VEHICLE).lastMileage, 60_000);
    }

    // ---------------------------------------------------------------- C-4

    function test_C_4_correctionIsNeverCheckedOnChain() public {
        _reading(50_000, START_TIME - 60 days);
        uint64 latestId = _service(60_000, START_TIME - 30 days);
        uint64 correctionId = _correctService(latestId, 10_000, START_TIME - 30 days);

        assertEq(_flagCountOn(correctionId), 0);
        assertEq(history.flagCount(), 0);
    }

    function test_C_4_correctionWithLaterEventTimeDoesNotMoveLastEventTime() public {
        uint64 latestId = _service(60_000, START_TIME - 30 days);
        _correctService(latestId, 61_000, START_TIME);
        assertEq(history.getVehicleState(VEHICLE).lastEventTime, START_TIME - 30 days);
    }
}
