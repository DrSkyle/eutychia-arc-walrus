// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {EutychiaArc} from "../src/EutychiaArc.sol";

/// @notice Deploys EutychiaArc to Arc Testnet (Chain ID 5042002) or Arc Mainnet (5042).
contract DeployEutychiaArc is Script {
    function run() external returns (EutychiaArc jackpot) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        uint256 roundDuration = vm.envOr("ROUND_DURATION", uint256(300));
        string memory pubId = vm.envOr("MORSE_PUBLICATION_ID", string(""));
        address deployer = vm.addr(deployerKey);

        console2.log("Deploying EutychiaArc from:", deployer);
        console2.log("Chain ID:", block.chainid);
        console2.log("Round duration (seconds):", roundDuration);
        console2.log("Morse Publication ID:", pubId);

        vm.startBroadcast(deployerKey);
        jackpot = new EutychiaArc(roundDuration, pubId);
        vm.stopBroadcast();

        console2.log("EutychiaArc deployed at:", address(jackpot));
    }
}
