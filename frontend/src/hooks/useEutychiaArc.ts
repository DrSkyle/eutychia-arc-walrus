import { useCallback, useEffect, useState } from "react";
import { createWalletClient, custom, parseAbiItem, parseEther, type Address } from "viem";
import {
  ARC_RPC_URL,
  CONTRACT_ADDRESS,
  EUTYCHIA_ARC_ABI,
  EXPLORER_BASE_URL,
  FALLBACK_MORSE_PUB_ID,
  IS_CONTRACT_CONFIGURED,
  MORSE_API_URL,
  ZERO_ADDRESS,
  arcTestnet,
  publicClient,
  type ArcRoundState,
  type ArcWinnerRecord,
} from "../lib/arc";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const DEFAULT_ROUND: ArcRoundState = {
  currentRound: 1n,
  currentPot: 0n,
  currentLeader: ZERO_ADDRESS,
  roundDeadline: 0n,
  secondsRemaining: 0n,
  claimable: false,
  leaderNote: "",
  leaderMorseEntryId: "",
  leaderWalrusBlobId: "",
  bidCount: 0n,
};

const ROUND_WON_EVENT = parseAbiItem(
  "event RoundWon(uint256 indexed roundId, address indexed winner, uint256 winnerPayout, uint256 rollover, string winningNote, string morseEntryId, string walrusBlobId)"
);

export function useEutychiaArc() {
  const [round, setRound] = useState<ArcRoundState>(DEFAULT_ROUND);
  const [roundDurationSec, setRoundDurationSec] = useState<number>(300);
  const [morsePubId, setMorsePubId] = useState<string>(FALLBACK_MORSE_PUB_ID);
  const [morseReady, setMorseReady] = useState<boolean>(false);
  const [winners, setWinners] = useState<ArcWinnerRecord[]>([]);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [account, setAccount] = useState<Address | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [txMessage, setTxMessage] = useState<{
    text: string;
    tone: "neutral" | "error" | "success";
  }>({ text: "", tone: "neutral" });

  const fetchOnChainState = useCallback(async () => {
    try {
      const healthRes = await fetch(`${MORSE_API_URL}/api/health`);
      if (healthRes.ok) {
        const health = (await healthRes.json()) as {
          configured?: boolean;
          publicationId?: string | null;
        };
        setMorseReady(Boolean(health.configured));
        if (health.publicationId) setMorsePubId(health.publicationId);
      }
    } catch {
      setMorseReady(false);
    }

    if (!IS_CONTRACT_CONFIGURED) return;
    try {
      const [stateResult, durationResult, pubIdResult] = await Promise.all([
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: EUTYCHIA_ARC_ABI,
          functionName: "getRoundState",
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: EUTYCHIA_ARC_ABI,
          functionName: "ROUND_DURATION",
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: EUTYCHIA_ARC_ABI,
          functionName: "morsePublicationId",
        }),
      ]);

      const [
        currentRound,
        currentPot,
        currentLeader,
        roundDeadline,
        secondsRemaining,
        claimable,
        leaderNote,
        leaderMorseEntryId,
        leaderWalrusBlobId,
        bidCount,
      ] = stateResult;

      setRound({
        currentRound,
        currentPot,
        currentLeader,
        roundDeadline,
        secondsRemaining,
        claimable,
        leaderNote,
        leaderMorseEntryId,
        leaderWalrusBlobId,
        bidCount,
      });
      setRoundDurationSec(Number(durationResult));
      if (pubIdResult) setMorsePubId(pubIdResult);

      const latestBlock = await publicClient.getBlockNumber();
      const fromBlock = latestBlock > 50_000n ? latestBlock - 50_000n : 0n;
      const logs = await publicClient.getLogs({
        address: CONTRACT_ADDRESS,
        event: ROUND_WON_EVENT,
        fromBlock,
        toBlock: latestBlock,
      });

      const parsed: ArcWinnerRecord[] = logs
        .map((log) => ({
          roundId: log.args.roundId ?? 0n,
          winner: (log.args.winner ?? ZERO_ADDRESS) as Address,
          winnerPayout: log.args.winnerPayout ?? 0n,
          rollover: log.args.rollover ?? 0n,
          winningNote: log.args.winningNote ?? "",
          morseEntryId: log.args.morseEntryId ?? "",
          walrusBlobId: log.args.walrusBlobId ?? "",
          transactionHash: log.transactionHash,
        }))
        .reverse()
        .slice(0, 10);

      setWinners(parsed);
    } catch {
      // Retain last known on-chain state on transient RPC error
    }
  }, []);

  useEffect(() => {
    void fetchOnChainState();
    const poll = window.setInterval(() => {
      void fetchOnChainState();
    }, 10_000);
    return () => window.clearInterval(poll);
  }, [fetchOnChainState]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const eth = window.ethereum;
    if (!eth?.on) return;
    const handleAccountsChanged = (accounts: unknown) => {
      if (Array.isArray(accounts) && typeof accounts[0] === "string") {
        setAccount(accounts[0] as Address);
      } else {
        setAccount(null);
      }
    };
    eth.on("accountsChanged", handleAccountsChanged);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
    };
  }, []);

  const ensureArcNetwork = useCallback(async (eth: EthereumProvider) => {
    const chainHex = `0x${arcTestnet.id.toString(16)}`;
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: chainHex }],
      });
    } catch {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: chainHex,
            chainName: arcTestnet.name,
            nativeCurrency: arcTestnet.nativeCurrency,
            rpcUrls: [ARC_RPC_URL],
            blockExplorerUrls: [EXPLORER_BASE_URL],
          },
        ],
      });
    }
  }, []);

  const connectWallet = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) {
      setTxMessage({
        text: "No injected wallet detected. Install MetaMask or another EVM wallet.",
        tone: "error",
      });
      return;
    }

    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
      if (accounts[0]) setAccount(accounts[0]);
      await ensureArcNetwork(eth);
      setTxMessage({ text: "", tone: "neutral" });
    } catch {
      setTxMessage({
        text: "Wallet connection or Arc Testnet switch was cancelled.",
        tone: "error",
      });
    }
  }, [ensureArcNetwork]);

  const placeBid = useCallback(
    async (amountUsdc: string, note: string) => {
      if (!IS_CONTRACT_CONFIGURED) {
        setTxMessage({
          text: "Deploy EutychiaArc to Arc Testnet and set VITE_CONTRACT_ADDRESS in frontend/.env first.",
          tone: "error",
        });
        return;
      }

      const eth = window.ethereum;
      if (!eth) {
        setTxMessage({
          text: "Connect a wallet on Arc Testnet to place a USDC bid.",
          tone: "error",
        });
        return;
      }

      const parsedAmount = Number(amountUsdc);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
        setTxMessage({
          text: "Minimum qualifying bid is 1 USDC.",
          tone: "error",
        });
        return;
      }

      setIsSubmitting(true);
      try {
        let sender = account;
        if (!sender) {
          const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
          sender = accounts[0] ?? null;
          if (sender) setAccount(sender);
        }
        if (!sender) {
          setTxMessage({ text: "No wallet account selected.", tone: "error" });
          return;
        }

        await ensureArcNetwork(eth);

        let morseEntryId = "";
        let walrusBlobId = "";
        const cleanNote = note.trim().slice(0, 160);

        if (morseReady) {
          setTxMessage({
            text: "Archiving victory inscription to Walrus via Morse…",
            tone: "neutral",
          });
          const res = await fetch(`${MORSE_API_URL}/api/inscriptions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roundId: round.currentRound.toString(),
              bidder: sender,
              amountUsdc: amountUsdc.trim(),
              note: cleanNote,
            }),
          });
          if (res.ok) {
            const stored = (await res.json()) as {
              entryId: string;
              blobId: string;
            };
            morseEntryId = stored.entryId;
            walrusBlobId = stored.blobId;
          }
        }

        setTxMessage({
          text: "Confirm native USDC bid on Arc Testnet…",
          tone: "neutral",
        });

        const walletClient = createWalletClient({
          account: sender,
          chain: arcTestnet,
          transport: custom(eth),
        });

        const hash = await walletClient.writeContract({
          address: CONTRACT_ADDRESS,
          abi: EUTYCHIA_ARC_ABI,
          functionName: "placeBid",
          args: [cleanNote, morseEntryId, walrusBlobId],
          value: parseEther(amountUsdc.trim()),
          account: sender,
          chain: arcTestnet,
        });

        setTxMessage({ text: "Settling USDC bid on Arc Testnet…", tone: "neutral" });
        await publicClient.waitForTransactionReceipt({ hash });
        setTxMessage({
          text: walrusBlobId
            ? "Bid confirmed on Arc and archived on Walrus."
            : "Bid confirmed on Arc Testnet.",
          tone: "success",
        });
        await fetchOnChainState();
      } catch {
        setTxMessage({
          text: "Bid transaction failed or was rejected.",
          tone: "error",
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [account, ensureArcNetwork, fetchOnChainState, morseReady, round.currentRound]
  );

  const hasActiveRound =
    round.roundDeadline > 0n &&
    round.currentLeader.toLowerCase() !== ZERO_ADDRESS.toLowerCase();

  const liveSecondsRemaining = hasActiveRound
    ? Math.max(0, Number(round.roundDeadline) - nowSec)
    : 0;

  const isClaimable =
    IS_CONTRACT_CONFIGURED &&
    hasActiveRound &&
    round.currentPot > 0n &&
    (round.claimable || liveSecondsRemaining === 0);

  const claimJackpot = useCallback(async () => {
    if (!isClaimable) return;
    const eth = window.ethereum;
    if (!eth) {
      setTxMessage({ text: "Connect a wallet to settle the round.", tone: "error" });
      return;
    }

    setIsClaiming(true);
    setTxMessage({ text: "Confirm claimJackpot() on Arc Testnet…", tone: "neutral" });
    try {
      let sender = account;
      if (!sender) {
        const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
        sender = accounts[0] ?? null;
        if (sender) setAccount(sender);
      }
      if (!sender) return;

      await ensureArcNetwork(eth);

      const walletClient = createWalletClient({
        account: sender,
        chain: arcTestnet,
        transport: custom(eth),
      });

      const hash = await walletClient.writeContract({
        address: CONTRACT_ADDRESS,
        abi: EUTYCHIA_ARC_ABI,
        functionName: "claimJackpot",
        account: sender,
        chain: arcTestnet,
      });

      await publicClient.waitForTransactionReceipt({ hash });
      setTxMessage({ text: "USDC jackpot settled on Arc Testnet.", tone: "success" });
      await fetchOnChainState();
    } catch {
      setTxMessage({
        text: "Claim transaction failed or was rejected.",
        tone: "error",
      });
    } finally {
      setIsClaiming(false);
    }
  }, [account, ensureArcNetwork, fetchOnChainState, isClaimable]);

  const isUserLeading =
    Boolean(account) &&
    round.currentLeader.toLowerCase() !== ZERO_ADDRESS.toLowerCase() &&
    account?.toLowerCase() === round.currentLeader.toLowerCase();

  return {
    round,
    roundDurationSec,
    morsePubId,
    morseReady,
    winners,
    account,
    hasActiveRound,
    liveSecondsRemaining,
    isClaimable,
    isSubmitting,
    isClaiming,
    isUserLeading,
    txMessage,
    connectWallet,
    placeBid,
    claimJackpot,
  };
}
