// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules G1–G4 (SPEC.md §5).
contract GeneralTest is VehicleHistoryTestBase {
    string internal constant ARTIFACT = "out/VehicleHistory.sol/VehicleHistory.json";
    /// @dev Allowed gas difference between an early and a late submission (G4).
    uint256 internal constant GAS_TOLERANCE = 500;
    uint256 internal constant LONG_HISTORY_LENGTH = 200;

    // ---------------------------------------------------------------- G1

    function test_G1_registrationEmitsOrganisationRegisteredAndRoleGranted() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.expectEmit(address(history));
        emit IAccessControl.RoleGranted(garageRole, outsider, admin);
        vm.expectEmit(address(history));
        emit IVehicleHistory.OrganisationRegistered(outsider, garageRole, "Garage Gamma", "LV");
        vm.prank(admin);
        history.registerOrganisation(outsider, garageRole, "Garage Gamma", "LV");
    }

    function test_G1_deactivationEmitsOrganisationDeactivatedAndRoleRevoked() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.expectEmit(address(history));
        emit IAccessControl.RoleRevoked(garageRole, garage, admin);
        vm.expectEmit(address(history));
        emit IVehicleHistory.OrganisationDeactivated(garage);
        vm.prank(admin);
        history.deactivateOrganisation(garage);
    }

    function test_G1_submissionEmitsRecordSubmitted() public {
        vm.expectEmit(address(history));
        emit IVehicleHistory.RecordSubmitted(
            1, VEHICLE, garage, IVehicleHistory.RecordType.Service, 0
        );
        _service(1000, START_TIME);
    }

    function test_G1_correctionEmitsRecordSubmittedWithOriginalId() public {
        uint64 originalId = _service(412_000, START_TIME);
        vm.expectEmit(address(history));
        emit IVehicleHistory.RecordSubmitted(
            2, VEHICLE, garage, IVehicleHistory.RecordType.Service, originalId
        );
        _correctService(originalId, 41_200, START_TIME);
    }

    function test_G1_onChainDecreaseEmitsFlagRaisedFromContract() public {
        _reading(120_000, START_TIME - ONE_MONTH);
        vm.expectEmit(address(history));
        emit IVehicleHistory.RecordSubmitted(
            2, VEHICLE, garage, IVehicleHistory.RecordType.Service, 0
        );
        vm.expectEmit(address(history));
        emit IVehicleHistory.FlagRaised(
            1, 2, address(history), IVehicleHistory.FlagReason.MileageDecrease, bytes32(0)
        );
        _service(80_000, START_TIME);
    }

    function test_G1_replacementEmitsRecordSubmittedAndOdometerReplaced() public {
        vm.expectEmit(address(history));
        emit IVehicleHistory.RecordSubmitted(
            1, VEHICLE, garage, IVehicleHistory.RecordType.OdometerReplacement, 0
        );
        vm.expectEmit(address(history));
        emit IVehicleHistory.OdometerReplaced(1, VEHICLE, 150_200, 0, 1);
        _replace(150_200, 0, START_TIME);
    }

    function test_G1_raisingAndResolvingEmitEvents() public {
        uint64 recordId = _reading(1000, START_TIME);
        vm.expectEmit(address(history));
        emit IVehicleHistory.FlagRaised(
            1, recordId, checker, IVehicleHistory.FlagReason.Other, EVIDENCE
        );
        _raise(recordId, IVehicleHistory.FlagReason.Other);

        vm.expectEmit(address(history));
        emit IVehicleHistory.FlagResolved(1, reviewer, IVehicleHistory.Resolution.Dismissed, NOTE);
        vm.prank(reviewer);
        history.resolveFlag(1, IVehicleHistory.Resolution.Dismissed, NOTE);
    }

    function test_G1_pauseAndUnpauseEmitEvents() public {
        vm.startPrank(admin);
        vm.expectEmit(address(history));
        emit Pausable.Paused(admin);
        history.pause();
        vm.expectEmit(address(history));
        emit Pausable.Unpaused(admin);
        history.unpause();
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- G2

    function test_G2_pausedContractRejectsSubmissions() public {
        vm.prank(admin);
        history.pause();
        vm.prank(garage);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
    }

    function test_G2_pausedContractRejectsReplacements() public {
        vm.prank(admin);
        history.pause();
        vm.prank(garage);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        history.recordOdometerReplacement(VEHICLE, START_TIME, 150_200, 0, DETAILS, DOCUMENT);
    }

    function test_G2_pausedContractRejectsRaisingAndResolvingFlags() public {
        uint64 recordId = _reading(1000, START_TIME);
        uint64 flagId = _raise(recordId, IVehicleHistory.FlagReason.Other);
        vm.prank(admin);
        history.pause();

        vm.prank(checker);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.ImplausibleRate, EVIDENCE);
        vm.prank(reviewer);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);
    }

    function test_G2_readsWorkWhilePaused() public {
        uint64 recordId = _reading(1000, START_TIME);
        uint64 flagId = _raise(recordId, IVehicleHistory.FlagReason.Other);
        vm.prank(admin);
        history.pause();

        assertEq(history.getRecord(recordId).mileage, 1000);
        assertEq(history.getVehicleRecordIds(VEHICLE).length, 1);
        assertEq(history.getRecordFlagIds(recordId).length, 1);
        assertEq(history.getFlag(flagId).recordId, recordId);
        assertEq(history.getVehicleState(VEHICLE).lastMileage, 1000);
        assertEq(history.getOrganisation(garage).name, "Garage Alfa Riga");
        assertEq(history.recordCount(), 1);
        assertEq(history.flagCount(), 1);
    }

    function test_G2_submissionSucceedsAfterUnpause() public {
        vm.startPrank(admin);
        history.pause();
        history.unpause();
        vm.stopPrank();
        uint64 recordId = _service(1000, START_TIME);
        assertEq(recordId, 1);
    }

    // ---------------------------------------------------------------- G3

    function test_G3_noFunctionEditsOrDeletesRecords() public view {
        string[35] memory expected = [
            "COUNTRY_CODE_BYTES()",
            "CHECKER_ROLE()",
            "DEFAULT_ADMIN_ROLE()",
            "GARAGE_ROLE()",
            "INSPECTOR_ROLE()",
            "INSURER_ROLE()",
            "MANUFACTURER_ROLE()",
            "MAX_FUTURE_EVENT_SECONDS()",
            "MAX_NAME_BYTES()",
            "REGISTRY_ROLE()",
            "REVIEWER_ROLE()",
            "deactivateOrganisation(address)",
            "flagCount()",
            "getFlag(uint64)",
            "getOrganisation(address)",
            "getRecord(uint64)",
            "getRecordFlagIds(uint64)",
            "getRoleAdmin(bytes32)",
            "getVehicleRecordIds(bytes32)",
            "getVehicleState(bytes32)",
            "grantRole(bytes32,address)",
            "hasRole(bytes32,address)",
            "pause()",
            "paused()",
            "raiseFlag(uint64,uint8,bytes32)",
            "recordCount()",
            "recordOdometerReplacement(bytes32,uint64,uint32,uint32,bytes32,bytes32)",
            "registerOrganisation(address,bytes32,string,string)",
            "renounceRole(bytes32,address)",
            "requiredRole(uint8)",
            "resolveFlag(uint64,uint8,bytes32)",
            "revokeRole(bytes32,address)",
            "submitRecord(bytes32,uint8,bool,uint32,uint64,bytes32,bytes32,uint64)",
            "supportsInterface(bytes4)",
            "unpause()"
        ];
        string[] memory actual = vm.parseJsonKeys(vm.readFile(ARTIFACT), ".methodIdentifiers");

        assertEq(actual.length, expected.length, "unexpected number of external functions");
        for (uint256 i = 0; i < actual.length; i++) {
            assertTrue(_contains(expected, actual[i]), string.concat("unexpected: ", actual[i]));
        }
    }

    function test_G3_contractRejectsEther() public {
        vm.deal(outsider, 1 ether);
        vm.prank(outsider);
        (bool sent,) = address(history).call{value: 1 wei}("");
        assertFalse(sent);

        vm.deal(garage, 1 ether);
        vm.prank(garage);
        (bool submitted,) = address(history).call{value: 1 wei}(
            abi.encodeCall(
                history.submitRecord,
                (VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0)
            )
        );
        assertFalse(submitted);
        assertEq(address(history).balance, 0);
    }

    // ---------------------------------------------------------------- G4

    /// @dev Compares the 2nd and the 202nd record of one vehicle. Both IDs land mid-slot in the
    /// packed uint64[] index (4 IDs per slot), so only history length differs between them.
    function test_G4_submissionGasDoesNotGrowWithHistoryLength() public {
        _service(1000, START_TIME - 1000);
        uint256 earlyGas = _measureServiceGas(1001, START_TIME - 999);
        for (uint256 i = 0; i < LONG_HISTORY_LENGTH; i++) {
            _service(uint32(2000 + i), START_TIME - 998 + uint64(i));
        }
        uint256 lateGas = _measureServiceGas(5000, START_TIME);

        assertApproxEqAbs(lateGas, earlyGas, GAS_TOLERANCE);
    }

    /// @dev Compares the first flag on a fresh record, early and after many flags elsewhere, so
    /// the storage pattern is the same and only the total flag count differs.
    function test_G4_flagGasDoesNotGrowWithFlagCount() public {
        _raise(_reading(1000, START_TIME - 1000), IVehicleHistory.FlagReason.Other);
        uint256 earlyGas =
            _measureRaiseGas(_reading(1001, START_TIME - 999), IVehicleHistory.FlagReason.Other);
        for (uint256 i = 0; i < LONG_HISTORY_LENGTH; i++) {
            uint64 recordId = _reading(uint32(2000 + i), START_TIME - 998 + uint64(i));
            _raise(recordId, IVehicleHistory.FlagReason.Other);
        }
        uint256 lateGas =
            _measureRaiseGas(_reading(5000, START_TIME), IVehicleHistory.FlagReason.Other);

        assertApproxEqAbs(lateGas, earlyGas, GAS_TOLERANCE);
    }

    function _measureServiceGas(uint32 mileage, uint64 eventTime) private returns (uint256) {
        vm.prank(garage);
        uint256 gasBefore = gasleft();
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, mileage, eventTime, DETAILS, 0, 0
        );
        return gasBefore - gasleft();
    }

    function _measureRaiseGas(uint64 recordId, IVehicleHistory.FlagReason reason)
        private
        returns (uint256)
    {
        vm.prank(checker);
        uint256 gasBefore = gasleft();
        history.raiseFlag(recordId, reason, EVIDENCE);
        return gasBefore - gasleft();
    }

    function _contains(string[35] memory list, string memory item) private pure returns (bool) {
        for (uint256 i = 0; i < list.length; i++) {
            if (keccak256(bytes(list[i])) == keccak256(bytes(item))) return true;
        }
        return false;
    }
}
