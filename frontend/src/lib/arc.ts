import { createPublicClient, defineChain, http, parseAbi, zeroAddress, type Address } from "viem";

export const ZERO_ADDRESS: Address = zeroAddress;

export const ARC_RPC_URL =
  import.meta.env.VITE_ARC_RPC_URL || "https://rpc.testnet.arc.io";

export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: {
    name: "USDC",
    symbol: "USDC",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [ARC_RPC_URL] },
  },
  blockExplorers: {
    default: {
      name: "Arc Testnet Explorer",
      url: "https://explorer.testnet.arc.io",
    },
  },
  testnet: true,
});

export const EXPLORER_BASE_URL = "https://explorer.testnet.arc.io";
export const CIRCLE_FAUCET_URL = "https://faucet.circle.com/";
export const WALRUS_AGGREGATOR_URL = "https://aggregator.walrus-testnet.walrus.space";

export const CONTRACT_ADDRESS = (
  import.meta.env.VITE_CONTRACT_ADDRESS || ZERO_ADDRESS
) as Address;

export const IS_CONTRACT_CONFIGURED =
  CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS.toLowerCase() &&
  /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);

export const MORSE_API_URL =
  import.meta.env.VITE_MORSE_API_URL || "http://127.0.0.1:8787";

export const FALLBACK_MORSE_PUB_ID =
  import.meta.env.VITE_MORSE_PUBLICATION_ID || "";

export const ARC_CONTRACT_URL = IS_CONTRACT_CONFIGURED
  ? `${EXPLORER_BASE_URL}/address/${CONTRACT_ADDRESS}`
  : EXPLORER_BASE_URL;

export const EUTYCHIA_ARC_ABI = parseAbi([
  "function getRoundState() view returns (uint256 currentRound, uint256 currentPot, address currentLeader, uint256 roundDeadline, uint256 secondsRemaining, bool claimable, string leaderNote, string leaderMorseEntryId, string leaderWalrusBlobId, uint256 bidCount)",
  "function ROUND_DURATION() view returns (uint256)",
  "function morsePublicationId() view returns (string)",
  "function placeBid(string note, string morseEntryId, string walrusBlobId) payable",
  "function claimJackpot()",
  "event RoundWon(uint256 indexed roundId, address indexed winner, uint256 winnerPayout, uint256 rollover, string winningNote, string morseEntryId, string walrusBlobId)",
]);

export const publicClient = createPublicClient({
  chain: arcTestnet,
  transport: http(ARC_RPC_URL),
});

export interface ArcRoundState {
  currentRound: bigint;
  currentPot: bigint;
  currentLeader: Address;
  roundDeadline: bigint;
  secondsRemaining: bigint;
  claimable: boolean;
  leaderNote: string;
  leaderMorseEntryId: string;
  leaderWalrusBlobId: string;
  bidCount: bigint;
}

export interface ArcWinnerRecord {
  roundId: bigint;
  winner: Address;
  winnerPayout: bigint;
  rollover: bigint;
  winningNote: string;
  morseEntryId: string;
  walrusBlobId: string;
  transactionHash: `0x${string}`;
}
