// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {VehicleHistoryTestBase} from "./VehicleHistoryTestBase.sol";
import {VehicleHistory} from "../src/VehicleHistory.sol";
import {IVehicleHistory} from "../src/IVehicleHistory.sol";

/// @dev Organisation registry rules (SPEC.md §4.5).
contract RegistryTest is VehicleHistoryTestBase {
    function test_Registry_storesOrganisationAndGrantsRole() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.warp(START_TIME + ONE_DAY);
        vm.prank(admin);
        history.registerOrganisation(outsider, garageRole, "Garage Gamma Tallinn", "EE");

        IVehicleHistory.Organisation memory organisation = history.getOrganisation(outsider);
        assertEq(organisation.name, "Garage Gamma Tallinn");
        assertEq(organisation.countryCode, "EE");
        assertEq(organisation.role, garageRole);
        assertTrue(organisation.active);
        assertEq(organisation.registeredAt, START_TIME + ONE_DAY);
        assertTrue(history.hasRole(garageRole, outsider));
    }

    function test_Registry_rejectsAdminRole() public {
        bytes32 adminRole = history.DEFAULT_ADMIN_ROLE();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.InvalidOrganisationRole.selector, adminRole)
        );
        history.registerOrganisation(outsider, adminRole, "Second Admin", "LV");
    }

    function test_Registry_rejectsUnknownRole() public {
        bytes32 unknownRole = keccak256("PAYER_ROLE");
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.InvalidOrganisationRole.selector, unknownRole)
        );
        history.registerOrganisation(outsider, unknownRole, "Leasing Delta", "LV");
    }

    function test_Registry_rejectsAccountRegisteredBefore() public {
        bytes32 insurerRole = history.INSURER_ROLE();
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.AlreadyRegistered.selector, garage));
        history.registerOrganisation(garage, insurerRole, "Garage Alfa Riga", "LV");
    }

    function test_Registry_rejectsReactivationAfterDeactivation() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.startPrank(admin);
        history.deactivateOrganisation(garage);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.AlreadyRegistered.selector, garage));
        history.registerOrganisation(garage, garageRole, "Garage Alfa Riga", "LV");
        vm.stopPrank();
    }

    function test_Registry_rejectsInvalidCountryCodes() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        string[5] memory invalidCodes = ["lv", "LVA", "L", "", "L1"];
        vm.startPrank(admin);
        for (uint256 i = 0; i < invalidCodes.length; i++) {
            vm.expectRevert(
                abi.encodeWithSelector(IVehicleHistory.InvalidCountryCode.selector, invalidCodes[i])
            );
            history.registerOrganisation(outsider, garageRole, "Garage Gamma", invalidCodes[i]);
        }
        vm.stopPrank();
    }

    function test_Registry_rejectsEmptyName() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.InvalidNameLength.selector, 0));
        history.registerOrganisation(outsider, garageRole, "", "LV");
    }

    function test_Registry_rejectsNameLongerThan64Bytes() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        string memory name65 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(IVehicleHistory.InvalidNameLength.selector, 65));
        history.registerOrganisation(outsider, garageRole, name65, "LV");
    }

    function test_Registry_acceptsNameOfExactly64Bytes() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        string memory name64 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        vm.prank(admin);
        history.registerOrganisation(outsider, garageRole, name64, "LV");
        assertEq(history.getOrganisation(outsider).name, name64);
    }

    function test_Registry_rejectsZeroAccount() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.prank(admin);
        vm.expectRevert(IVehicleHistory.ZeroAccount.selector);
        history.registerOrganisation(address(0), garageRole, "Nobody", "LV");
    }

    function test_Registry_registeringWorksWhilePaused() public {
        bytes32 garageRole = history.GARAGE_ROLE();
        vm.startPrank(admin);
        history.pause();
        history.registerOrganisation(outsider, garageRole, "Garage Gamma", "LV");
        vm.stopPrank();
        assertTrue(history.getOrganisation(outsider).active);
    }

    function test_Registry_deactivatingUnregisteredAccountReverts() public {
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.NotRegisteredOrganisation.selector, outsider)
        );
        history.deactivateOrganisation(outsider);
    }

    function test_Registry_deactivatingTwiceReverts() public {
        vm.startPrank(admin);
        history.deactivateOrganisation(garage);
        vm.expectRevert(
            abi.encodeWithSelector(IVehicleHistory.OrganisationInactive.selector, garage)
        );
        history.deactivateOrganisation(garage);
        vm.stopPrank();
    }

    function test_Registry_constructorRejectsZeroAdmin() public {
        vm.expectRevert(IVehicleHistory.ZeroAccount.selector);
        new VehicleHistory(address(0));
    }

    function test_Registry_adminIsNotRegisteredAsOrganisation() public view {
        assertEq(history.getOrganisation(admin).registeredAt, 0);
        assertTrue(history.hasRole(history.DEFAULT_ADMIN_ROLE(), admin));
    }
}
