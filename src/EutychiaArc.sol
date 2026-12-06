// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title EutychiaArc
/// @notice Immutable native-USDC last-bidder-wins jackpot on Arc with verifiable
///         Walrus/Morse content references anchored on-chain.
/// @dev On Arc, the native gas and value currency (`msg.value`) is USDC (18 decimals).
///      Each qualifying bid (>= 1 USDC) grows the pot, resets the countdown clock,
///      and anchors the bidder's Morse Entry ID & Walrus Blob ID on-chain.
///      Once the timer expires, anyone can call claimJackpot() to pay 80% of the
///      USDC pot directly to `lastBidder` and roll 20% over to seed the next round.
contract EutychiaArc is ReentrancyGuard {
    uint256 public constant MIN_BID = 1 ether; // 1 native USDC on Arc (18 decimals)
    uint256 public constant WINNER_SHARE_BPS = 8000;
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_NOTE_BYTES = 160;

    uint256 public immutable ROUND_DURATION;
    string public morsePublicationId;

    uint256 public roundId = 1;
    uint256 public potBalance;
    uint256 public deadline;
    address public lastBidder;
    string public lastNote;
    string public lastMorseEntryId;
    string public lastWalrusBlobId;
    uint256 public totalBids;

    event BidPlaced(
        uint256 indexed roundId,
        address indexed bidder,
        uint256 amount,
        uint256 deadline,
        uint256 potBalance,
        string note,
        string morseEntryId,
        string walrusBlobId
    );

    event RoundWon(
        uint256 indexed roundId,
        address indexed winner,
        uint256 winnerPayout,
        uint256 rollover,
        string winningNote,
        string morseEntryId,
        string walrusBlobId
    );

    error InvalidDuration();
    error BidTooSmall();
    error RoundExpired();
    error NoteTooLong();
    error NoActiveRound();
    error RoundNotEnded();
    error EmptyPot();
    error TransferFailed();
    error UsePlaceBid();

    /// @param roundDurationSeconds Countdown duration per qualifying bid (e.g. 300s on testnet).
    /// @param _morsePublicationId Sui/Morse Publication ID anchoring this app's Walrus archive.
    constructor(uint256 roundDurationSeconds, string memory _morsePublicationId) {
        if (roundDurationSeconds == 0) revert InvalidDuration();
        ROUND_DURATION = roundDurationSeconds;
        morsePublicationId = _morsePublicationId;
    }

    /// @notice Place a native USDC bid on Arc, reset the clock, and anchor Walrus/Morse proof IDs.
    function placeBid(
        string calldata note,
        string calldata morseEntryId,
        string calldata walrusBlobId
    ) external payable nonReentrant {
        if (msg.value < MIN_BID) revert BidTooSmall();
        if (bytes(note).length > MAX_NOTE_BYTES) revert NoteTooLong();
        if (deadline != 0 && block.timestamp >= deadline) revert RoundExpired();

        potBalance += msg.value;
        lastBidder = msg.sender;
        deadline = block.timestamp + ROUND_DURATION;
        lastNote = note;
        lastMorseEntryId = morseEntryId;
        lastWalrusBlobId = walrusBlobId;
        totalBids += 1;

        emit BidPlaced(
            roundId,
            msg.sender,
            msg.value,
            deadline,
            potBalance,
            note,
            morseEntryId,
            walrusBlobId
        );
    }

    /// @notice Permissionlessly settle an expired round: 80% native USDC to winner, 20% rollover.
    function claimJackpot() external nonReentrant {
        if (lastBidder == address(0) || deadline == 0) revert NoActiveRound();
        if (block.timestamp < deadline) revert RoundNotEnded();
        if (potBalance == 0) revert EmptyPot();

        uint256 winnerPayout = (potBalance * WINNER_SHARE_BPS) / BPS_DENOMINATOR;
        uint256 rollover = potBalance - winnerPayout;
        address winner = lastBidder;
        uint256 wonRound = roundId;
        string memory winningNote = lastNote;
        string memory winningEntryId = lastMorseEntryId;
        string memory winningBlobId = lastWalrusBlobId;

        potBalance = rollover;
        lastBidder = address(0);
        deadline = 0;
        lastNote = "";
        lastMorseEntryId = "";
        lastWalrusBlobId = "";
        roundId = wonRound + 1;

        (bool ok, ) = winner.call{value: winnerPayout}("");
        if (!ok) revert TransferFailed();

        emit RoundWon(
            wonRound,
            winner,
            winnerPayout,
            rollover,
            winningNote,
            winningEntryId,
            winningBlobId
        );
    }

    /// @notice Return full live round state in a single RPC call.
    function getRoundState()
        external
        view
        returns (
            uint256 currentRound,
            uint256 currentPot,
            address currentLeader,
            uint256 roundDeadline,
            uint256 secondsRemaining,
            bool claimable,
            string memory leaderNote,
            string memory leaderMorseEntryId,
            string memory leaderWalrusBlobId,
            uint256 bidCount
        )
    {
        currentRound = roundId;
        currentPot = potBalance;
        currentLeader = lastBidder;
        roundDeadline = deadline;
        leaderNote = lastNote;
        leaderMorseEntryId = lastMorseEntryId;
        leaderWalrusBlobId = lastWalrusBlobId;
        bidCount = totalBids;

        if (deadline == 0 || lastBidder == address(0)) {
            secondsRemaining = 0;
            claimable = false;
        } else if (block.timestamp < deadline) {
            secondsRemaining = deadline - block.timestamp;
            claimable = false;
        } else {
            secondsRemaining = 0;
            claimable = potBalance > 0;
        }
    }

    receive() external payable {
        revert UsePlaceBid();
    }
}
