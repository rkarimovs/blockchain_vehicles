// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Rules AC1–AC5 (SPEC.md §5).
contract AccessControlTest is VehicleHistoryTestBase {
    uint8 internal constant SUBMITTABLE_TYPE_COUNT = 5; // all types except OdometerReplacement

    // ---------------------------------------------------------------- AC1

    function test_AC1_unregisteredAccountCannotSubmit() public {
        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
        assertEq(history.recordCount(), 0);
    }

    function test_AC1_grantRoleAloneIsNotEnough() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.prank(admin);
        history.grantRole(garageRole, outsider);

        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
    }

    function test_AC1_registeredOrganisationWithRevokedRoleCannotSubmit() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.prank(admin);
        history.revokeRole(garageRole, garage);

        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, garage, garageRole)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
    }

    /// @dev Scenario S8: the admin's grantRole-only submission reverts; after registering its own
    /// account, its record is stored and attributed to the admin's address and registry entry.
    function test_AC1_adminSubmissionNeedsRegistryEntryAndIsAttributable() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.startPrank(admin);
        history.grantRole(garageRole, admin);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, admin)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );

        history.registerOrganisation(admin, garageRole, "Consortium Secretariat", "LV");
        uint64 recordId = history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
        vm.stopPrank();

        assertEq(history.getRecord(recordId).submitter, admin);
        assertEq(history.getOrganisation(admin).name, "Consortium Secretariat");
    }

    function test_AC1_unregisteredAccountCannotRecordReplacement() public {
        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.recordOdometerReplacement(VEHICLE, START_TIME, 1000, 0, DETAILS, DOCUMENT);
    }

    function testFuzz_AC1_unregisteredAccountCannotSubmitAnyType(address caller, uint8 typeIndex)
        public
    {
        vm.assume(history.getOrganisation(caller).registeredAt == 0);
        IVehicleHistory.RecordType recordType =
            IVehicleHistory.RecordType(bound(typeIndex, 0, SUBMITTABLE_TYPE_COUNT - 1));

        vm.prank(caller);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, caller)
        );
        history.submitRecord(VEHICLE, recordType, true, 1000, START_TIME, DETAILS, 0, 0);
    }

    // ---------------------------------------------------------------- AC2

    function test_AC2_inspectorCannotSubmitAccident() public {
        bytes32 insurerRole = history.INSURER_ROLE();
        vm.prank(inspector);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, inspector, insurerRole)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Accident, false, 0, START_TIME, DETAILS, 0, 0
        );
        assertEq(history.recordCount(), 0);
    }

    function test_AC2_requiredRoleMatchesSpecTable() public view {
        assertEq(
            history.requiredRole(IVehicleHistory.RecordType.VehicleReading),
            history.MANUFACTURER_ROLE()
        );
        assertEq(history.requiredRole(IVehicleHistory.RecordType.Service), history.GARAGE_ROLE());
        assertEq(
            history.requiredRole(IVehicleHistory.RecordType.Inspection), history.INSPECTOR_ROLE()
        );
        assertEq(history.requiredRole(IVehicleHistory.RecordType.Accident), history.INSURER_ROLE());
        assertEq(
            history.requiredRole(IVehicleHistory.RecordType.OwnershipTransfer),
            history.REGISTRY_ROLE()
        );
        assertEq(
            history.requiredRole(IVehicleHistory.RecordType.OdometerReplacement),
            history.GARAGE_ROLE()
        );
    }

    function test_AC2_eachRoleSubmitsItsOwnType() public {
        _submit(manufacturer, IVehicleHistory.RecordType.VehicleReading, 1000, START_TIME);
        _submit(garage, IVehicleHistory.RecordType.Service, 2000, START_TIME);
        _submit(inspector, IVehicleHistory.RecordType.Inspection, 3000, START_TIME);
        _submit(insurer, IVehicleHistory.RecordType.Accident, 4000, START_TIME);
        _submit(registry, IVehicleHistory.RecordType.OwnershipTransfer, 5000, START_TIME);
        assertEq(history.recordCount(), 5);
    }

    function test_AC2_onlyGarageRecordsOdometerReplacement() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.prank(inspector);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, inspector, garageRole)
        );
        history.recordOdometerReplacement(VEHICLE, START_TIME, 1000, 0, DETAILS, DOCUMENT);
    }

    function testFuzz_AC2_onlyMatchingRoleMaySubmit(uint8 submitterIndex, uint8 typeIndex) public {
        address[5] memory submitters = [manufacturer, garage, inspector, insurer, registry];
        address submitter = submitters[bound(submitterIndex, 0, submitters.length - 1)];
        IVehicleHistory.RecordType recordType =
            IVehicleHistory.RecordType(bound(typeIndex, 0, SUBMITTABLE_TYPE_COUNT - 1));
        bytes32 needed = history.requiredRole(recordType);
        bool allowed = history.getOrganisation(submitter).role == needed;

        if (!allowed) {
            vm.expectRevert(
                abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, submitter, needed)
            );
        }
        vm.prank(submitter);
        history.submitRecord(VEHICLE, recordType, true, 1000, START_TIME, DETAILS, 0, 0);
        assertEq(history.recordCount(), allowed ? 1 : 0);
    }

    // ---------------------------------------------------------------- AC3

    function test_AC3_onlyCheckerRaisesFlags() public {
        uint64 recordId = _reading(1000, START_TIME);
        bytes32 checkerRole = history.CHECKER_ROLE();
        vm.prank(reviewer);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, reviewer, checkerRole)
        );
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.Other, EVIDENCE);
    }

    function test_AC3_onlyReviewerResolvesFlags() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        bytes32 reviewerRole = history.REVIEWER_ROLE();
        vm.prank(checker);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.MissingRole.selector, checker, reviewerRole)
        );
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);
    }

    function test_AC3_grantRoleAloneCannotRaiseFlags() public {
        uint64 recordId = _reading(1000, START_TIME);
        bytes32 checkerRole = history.CHECKER_ROLE();
        vm.prank(admin);
        history.grantRole(checkerRole, outsider);

        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.Other, EVIDENCE);
    }

    function test_AC3_grantRoleAloneCannotResolveFlags() public {
        uint64 flagId = _raise(_reading(1000, START_TIME), IVehicleHistory.FlagReason.Other);
        bytes32 reviewerRole = history.REVIEWER_ROLE();
        vm.prank(admin);
        history.grantRole(reviewerRole, outsider);

        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.resolveFlag(flagId, IVehicleHistory.Resolution.Dismissed, NOTE);
    }

    function test_AC3_deactivatedCheckerCannotRaiseFlags() public {
        uint64 recordId = _reading(1000, START_TIME);
        vm.prank(admin);
        history.deactivateOrganisation(checker);

        vm.prank(checker);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.OrganisationInactive.selector, checker)
        );
        history.raiseFlag(recordId, IVehicleHistory.FlagReason.Other, EVIDENCE);
    }

    // ---------------------------------------------------------------- AC4

    function test_AC4_onlyAdminRegistersOrganisations() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        bytes32 adminRole = history.DEFAULT_ADMIN_ROLE();
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, garage, adminRole
            )
        );
        history.registerOrganisation(outsider, garageRole, "Fake Garage", "LV");
    }

    function test_AC4_onlyAdminDeactivatesOrganisations() public {
        bytes32 adminRole = history.DEFAULT_ADMIN_ROLE();
        vm.prank(reviewer);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, reviewer, adminRole
            )
        );
        history.deactivateOrganisation(garage);
    }

    function test_AC4_onlyAdminPauses() public {
        bytes32 adminRole = history.DEFAULT_ADMIN_ROLE();
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, garage, adminRole
            )
        );
        history.pause();
    }

    function test_AC4_onlyAdminUnpauses() public {
        vm.prank(admin);
        history.pause();
        bytes32 adminRole = history.DEFAULT_ADMIN_ROLE();
        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, garage, adminRole
            )
        );
        history.unpause();
    }

    // ---------------------------------------------------------------- AC5

    function test_AC5_deactivatedOrganisationCannotSubmit() public {
        vm.prank(admin);
        history.deactivateOrganisation(garage);

        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.OrganisationInactive.selector, garage)
        );
        history.submitRecord(
            VEHICLE, IVehicleHistory.RecordType.Service, true, 1000, START_TIME, DETAILS, 0, 0
        );
    }

    function test_AC5_deactivatedOrganisationRecordsStayReadableAndUnchanged() public {
        uint64 recordId = _service(1000, START_TIME);
        IVehicleHistory.Record memory before = history.getRecord(recordId);

        vm.prank(admin);
        history.deactivateOrganisation(garage);

        IVehicleHistory.Record memory afterDeactivation = history.getRecord(recordId);
        assertEq(abi.encode(afterDeactivation), abi.encode(before));
        assertEq(history.getVehicleRecordIds(VEHICLE).length, 1);
        assertFalse(history.getOrganisation(garage).active);
        assertFalse(history.hasRole(history.GARAGE_ROLE(), garage));
    }

    function test_AC5_deactivatedOrganisationCannotCorrectItsRecords() public {
        uint64 recordId = _service(1000, START_TIME);
        vm.prank(admin);
        history.deactivateOrganisation(garage);

        vm.prank(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.OrganisationInactive.selector, garage)
        );
        history.submitRecord(
            VEHICLE,
            IVehicleHistory.RecordType.Service,
            true,
            1100,
            START_TIME,
            DETAILS,
            0,
            recordId
        );
    }
}
