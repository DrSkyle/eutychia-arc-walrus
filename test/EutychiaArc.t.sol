// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {EutychiaArc} from "../src/EutychiaArc.sol";

contract EutychiaArcTest is Test {
    EutychiaArc internal jackpot;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant DURATION = 300; // 5 minutes
    string internal constant PUB_ID = "0x1234morsepub";

    function setUp() public {
        vm.warp(1_760_000_000);
        jackpot = new EutychiaArc(DURATION, PUB_ID);
        vm.deal(alice, 1_000 ether);
        vm.deal(bob, 1_000 ether);
        vm.deal(carol, 1_000 ether);
    }

    function test_InitialState() public view {
        assertEq(jackpot.MIN_BID(), 1 ether);
        assertEq(jackpot.ROUND_DURATION(), DURATION);
        assertEq(jackpot.WINNER_SHARE_BPS(), 8000);
        assertEq(jackpot.morsePublicationId(), PUB_ID);
        assertEq(jackpot.roundId(), 1);
        assertEq(jackpot.potBalance(), 0);
        assertEq(jackpot.deadline(), 0);
        assertEq(jackpot.lastBidder(), address(0));
    }

    function test_RejectsZeroDuration() public {
        vm.expectRevert(EutychiaArc.InvalidDuration.selector);
        new EutychiaArc(0, PUB_ID);
    }

    function test_RejectsDirectTransfer() public {
        vm.prank(alice);
        (bool ok, ) = address(jackpot).call{value: 1 ether}("");
        assertFalse(ok);
    }

    function test_RejectsBidBelowOneUsdc() public {
        vm.prank(alice);
        vm.expectRevert(EutychiaArc.BidTooSmall.selector);
        jackpot.placeBid{value: 0.99 ether}("too small", "0", "blob0");
    }

    function test_RejectsOverlongNote() public {
        bytes memory longBytes = new bytes(161);
        for (uint256 i = 0; i < 161; i++) {
            longBytes[i] = "a";
        }
        vm.prank(alice);
        vm.expectRevert(EutychiaArc.NoteTooLong.selector);
        jackpot.placeBid{value: 1 ether}(string(longBytes), "0", "blob0");
    }

    function test_QualifyingBidResetsClockAndAnchorsWalrusProof() public {
        uint256 expectedDeadline = block.timestamp + DURATION;

        vm.expectEmit(true, true, false, true);
        emit EutychiaArc.BidPlaced(
            1,
            alice,
            2 ether,
            expectedDeadline,
            2 ether,
            "First on Arc",
            "entry-0",
            "walrus-blob-abc"
        );

        vm.prank(alice);
        jackpot.placeBid{value: 2 ether}("First on Arc", "entry-0", "walrus-blob-abc");

        assertEq(jackpot.potBalance(), 2 ether);
        assertEq(address(jackpot).balance, 2 ether);
        assertEq(jackpot.lastBidder(), alice);
        assertEq(jackpot.deadline(), expectedDeadline);
        assertEq(jackpot.lastNote(), "First on Arc");
        assertEq(jackpot.lastMorseEntryId(), "entry-0");
        assertEq(jackpot.lastWalrusBlobId(), "walrus-blob-abc");
        assertEq(jackpot.totalBids(), 1);
    }

    function test_SecondBidOutbidsAndResetsClock() public {
        vm.prank(alice);
        jackpot.placeBid{value: 1 ether}("Alice leads", "0", "blobA");

        vm.warp(block.timestamp + 200);
        uint256 expectedDeadline = block.timestamp + DURATION;

        vm.prank(bob);
        jackpot.placeBid{value: 5 ether}("Bob snipes", "1", "blobB");

        assertEq(jackpot.lastBidder(), bob);
        assertEq(jackpot.potBalance(), 6 ether);
        assertEq(jackpot.deadline(), expectedDeadline);
        assertEq(jackpot.lastWalrusBlobId(), "blobB");
    }

    function test_CannotBidAfterRoundExpired() public {
        vm.prank(alice);
        jackpot.placeBid{value: 1 ether}("Alice", "0", "blobA");

        vm.warp(jackpot.deadline());
        vm.prank(bob);
        vm.expectRevert(EutychiaArc.RoundExpired.selector);
        jackpot.placeBid{value: 2 ether}("Late bid", "1", "blobB");
    }

    function test_ClaimRevertsBeforeDeadline() public {
        vm.expectRevert(EutychiaArc.NoActiveRound.selector);
        jackpot.claimJackpot();

        vm.prank(alice);
        jackpot.placeBid{value: 1 ether}("Alice", "0", "blobA");

        vm.warp(jackpot.deadline() - 1);
        vm.expectRevert(EutychiaArc.RoundNotEnded.selector);
        jackpot.claimJackpot();
    }

    function test_PermissionlessClaimPaysEightyPercentAndRollsTwentyPercent() public {
        vm.prank(alice);
        jackpot.placeBid{value: 5 ether}("Alice", "0", "blobA");

        vm.warp(block.timestamp + 60);
        vm.prank(bob);
        jackpot.placeBid{value: 5 ether}("Bob victory on Walrus", "1", "blobBob");

        uint256 bobBefore = bob.balance;
        vm.warp(jackpot.deadline());

        (
            uint256 currentRound,
            uint256 currentPot,
            address currentLeader,
            ,
            uint256 secondsRemaining,
            bool claimable,
            string memory leaderNote,
            string memory leaderEntryId,
            string memory leaderBlobId,
            uint256 bidCount
        ) = jackpot.getRoundState();

        assertEq(currentRound, 1);
        assertEq(currentPot, 10 ether);
        assertEq(currentLeader, bob);
        assertEq(secondsRemaining, 0);
        assertTrue(claimable);
        assertEq(leaderNote, "Bob victory on Walrus");
        assertEq(leaderEntryId, "1");
        assertEq(leaderBlobId, "blobBob");
        assertEq(bidCount, 2);

        vm.expectEmit(true, true, false, true);
        emit EutychiaArc.RoundWon(1, bob, 8 ether, 2 ether, "Bob victory on Walrus", "1", "blobBob");

        // Carol triggers permissionless settlement; payout still goes to Bob
        vm.prank(carol);
        jackpot.claimJackpot();

        assertEq(bob.balance, bobBefore + 8 ether);
        assertEq(jackpot.potBalance(), 2 ether);
        assertEq(address(jackpot).balance, 2 ether);
        assertEq(jackpot.roundId(), 2);
        assertEq(jackpot.lastBidder(), address(0));
        assertEq(jackpot.deadline(), 0);
    }

    function testFuzz_PotAccountingInvariant(uint256 bid1, uint256 bid2, uint256 waitSec) public {
        bid1 = bound(bid1, 1 ether, 200 ether);
        bid2 = bound(bid2, 1 ether, 200 ether);
        waitSec = bound(waitSec, 0, DURATION - 1);

        vm.prank(alice);
        jackpot.placeBid{value: bid1}("A", "0", "blobA");
        assertEq(address(jackpot).balance, jackpot.potBalance());

        vm.warp(block.timestamp + waitSec);
        vm.prank(bob);
        jackpot.placeBid{value: bid2}("B", "1", "blobB");
        assertEq(address(jackpot).balance, jackpot.potBalance());

        vm.warp(jackpot.deadline());
        uint256 potBefore = jackpot.potBalance();
        uint256 expectedRollover = potBefore - ((potBefore * 8000) / 10_000);

        jackpot.claimJackpot();
        assertEq(jackpot.potBalance(), expectedRollover);
        assertEq(address(jackpot).balance, jackpot.potBalance());
    }
}
