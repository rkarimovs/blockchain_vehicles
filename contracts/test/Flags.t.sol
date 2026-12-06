// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules F1–F4 (SPEC.md §5).
contract FlagsTest is VehicleHistoryTestBase {
    // ---------------------------------------------------------------- F1

    function test_F1_resolvingSetsResolutionFields() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        vm.warp(START_TIME + ONE_DAY);
        vm.prank(reviewer);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);

        IVehicleHistory.Flag memory flag = history.getFlag(flagId);
        assertEq(uint8(flag.resolution), uint8(IVehicleHistory.Resolution.Dismissed));
        assertEq(flag.resolvedBy, reviewer);
        assertEq(flag.resolutionNoteHash, NOTE);
        assertEq(flag.resolvedAt, START_TIME + ONE_DAY);
        assertEq(flag.raisedBy, checker);
        assertEq(flag.evidenceHash, EVIDENCE);
    }

    function test_F1_resolvingAgainReverts() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        vm.startPrank(reviewer);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.FlagAlreadyResolved.selector, flagId)
        );
        history.resolveFlag(flagId, IVehicleHistory.Resolution.ConfirmedFraud, NOTE);
        vm.stopPrank();
    }

    function test_F1_resolvedFlagStaysAttachedToRecord() public {
        uint64 recordId = _reading(1000, START_TIME);
        uint64 flagId = _raise(recordId, IVehicleHistory.FlagReason.Other);
        vm.prank(reviewer);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);

        uint64[] memory flagIds = history.getRecordFlagIds(recordId);
        assertEq(flagIds.length, 1);
        assertEq(flagIds[0], flagId);
        assertEq(history.flagCount(), 1);
    }

    // ---------------------------------------------------------------- F2

    function test_F2_resolutionNoneReverts() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        vm.prank(reviewer);
        vm.expectRevert(IVehicleHistory.InvalidResolution.selector);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.None, NOTE);
    }

    // ---------------------------------------------------------------- F3

    function test_F3_secondOpenFlagWithSameReasonReverts() public {
        uint64 recordId = _reading(1000, START_TIME);
        _raise(recordId, IVehicleHistory.FlagReason.ImplausibleRate);
        vm.prank(checker);
        vm.expectRevert(
            abi.encodeWithSelector(
                IVehicleHistory.DuplicateOpenFlag.selector,
                recordId,
                IVehicleHistory.FlagReason.ImplausibleRate
            )
        );
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.ImplausibleRate, EVIDENCE);
    }

    function test_F3_checkerCannotDuplicateOpenContractFlag() public {
        _reading(120_000, START_TIME - ONE_MONTH);
        uint64 rollbackId = _service(80_000, START_TIME);
        vm.prank(checker);
        vm.expectRevert(
            abi.encodeWithSelector(
                IVehicleHistory.DuplicateOpenFlag.selector,
                rollbackId,
                IVehicleHistory.FlagReason.MileageDecrease
            )
        );
        history.raiseFlag(rollbackId, IVehicleHistory.FlagReason.MileageDecrease, EVIDENCE);
    }

    function test_F3_differentReasonOnSameRecordIsAllowed() public {
        _reading(52_000, START_TIME - 365 days);
        uint64 recordId = _service(34_800, START_TIME);
        _raise(recordId, IVehicleHistory.FlagReason.PossibleUnitError);
        assertEq(_flagCountOn(recordId), 2);
    }

    function test_F3_sameReasonAllowedAgainAfterResolution() public {
        uint64 recordId = _reading(1000, START_TIME);
        uint64 firstFlagId = _raise(recordId, IVehicleHistory.FlagReason.Other);
        vm.prank(reviewer);
        history.resolveFlag(firstFlagId, IVehicleHistory.Resolution.Dismissed, NOTE);

        _raise(recordId, IVehicleHistory.FlagReason.Other);
        assertEq(_flagCountOn(recordId), 2);
    }

    // ---------------------------------------------------------------- F4

    function test_F4_zeroEvidenceHashReverts() public {
        uint64 recordId = _reading(1000, START_TIME);
        vm.prank(checker);
        vm.expectRevert(IVehicleHistory.ZeroEvidenceHash.selector);
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.Other, bytes32(0));
    }

    function test_F4_flagOnNonExistentRecordReverts() public {
        vm.startPrank(checker);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.RecordNotFound.selector, 0));
        history.raiseFlag(0, IVehicleHistory.FlagReason.Other, EVIDENCE);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.RecordNotFound.selector, 1));
        history.raiseFlag(1, IVehicleHistory.FlagReason.Other, EVIDENCE);
        vm.stopPrank();
    }

    function test_F4_zeroNoteHashReverts() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        vm.prank(reviewer);
        vm.expectRevert(IVehicleHistory.ZeroNoteHash.selector);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, bytes32(0));
    }

    function test_F4_resolvingNonExistentFlagReverts() public {
        vm.prank(reviewer);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.FlagNotFound.selector, 7));
        history.resolveFlag(7, IVehicleHistory.Resolution.Dismissed, NOTE);
    }

    function test_F4_readingNonExistentFlagOrRecordReverts() public {
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.FlagNotFound.selector, 1));
        history.getFlag(1);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.RecordNotFound.selector, 1));
        history.getRecord(1);
    }
}
