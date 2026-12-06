import { formatUnits } from "viem";
import { ZERO_ADDRESS } from "./arc";

export function formatUsdc(wei: bigint): string {
  const num = Number(formatUnits(wei, 18));
  if (!Number.isFinite(num)) return "0";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: num > 0 && num < 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function formatDurationLabel(seconds: number): string {
  if (seconds >= 3600) {
    const hrs = Math.round(seconds / 3600);
    return `${hrs} ${hrs === 1 ? "hour" : "hours"}`;
  }
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} ${mins === 1 ? "minute" : "minutes"}`;
}

export function shortenAddress(address: string): string {
  if (!address || address.toLowerCase() === ZERO_ADDRESS) {
    return "None yet";
  }
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function calculateSplit(pot: bigint): { payout: bigint; rollover: bigint } {
  const payout = (pot * 8000n) / 10000n;
  const rollover = pot - payout;
  return { payout, rollover };
}
