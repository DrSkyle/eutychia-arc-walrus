import { useState, type FormEvent } from "react";
import {
  ARC_CONTRACT_URL,
  CIRCLE_FAUCET_URL,
  CONTRACT_ADDRESS,
  EXPLORER_BASE_URL,
  IS_CONTRACT_CONFIGURED,
  WALRUS_AGGREGATOR_URL,
  ZERO_ADDRESS,
  arcTestnet,
} from "./lib/arc";
import {
  calculateSplit,
  formatCountdown,
  formatDurationLabel,
  formatUsdc,
  shortenAddress,
} from "./lib/format";
import { useEutychiaArc } from "./hooks/useEutychiaArc";

export function App() {
  const {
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
  } = useEutychiaArc();

  const [bidAmount, setBidAmount] = useState("1");
  const [bidNote, setBidNote] = useState("");

  const { payout, rollover } = calculateSplit(round.currentPot);
  const leaderSet =
    round.currentLeader.toLowerCase() !== ZERO_ADDRESS.toLowerCase();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void placeBid(bidAmount, bidNote);
  };

  const clockCaption = !IS_CONTRACT_CONFIGURED
    ? "Set VITE_CONTRACT_ADDRESS in frontend/.env to read live Arc Testnet state."
    : !hasActiveRound
      ? "Waiting for the first 1 USDC bid of this round."
      : isClaimable
        ? "Clock expired. Anyone can settle the USDC payout on Arc."
        : `Resets to ${formatDurationLabel(roundDurationSec)} on every qualifying USDC bid.`;

  return (
    <>
      <header className="site-header">
        <div className="container site-nav">
          <a href="#top" className="wordmark" aria-label="Eutychia home">
            Eutychia
          </a>
          <nav aria-label="Primary">
            <ul className="nav-links">
              <li>
                <a href="#clock">The Clock</a>
              </li>
              <li>
                <a href="#rules">The Rules</a>
              </li>
              <li>
                <a href="#winners">Walrus Archive</a>
              </li>
            </ul>
          </nav>
          <span className="nav-network">{arcTestnet.name}</span>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-heading">
          <div className="container hero-grid">
            <div className="hero-lead">
              <h1 id="hero-heading" className="hero-title">
                Eutychia.
              </h1>
              <p className="hero-subline">
                Last USDC bidder on Arc wins, archived forever on Walrus.
              </p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void connectWallet()}
                >
                  {account ? shortenAddress(account) : "Connect Wallet"}
                </button>
                <a
                  className="btn btn-secondary"
                  href={ARC_CONTRACT_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Arc Explorer
                </a>
                <a
                  className="btn btn-quiet"
                  href={CIRCLE_FAUCET_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Circle Faucet
                </a>
              </div>
            </div>

            <div className="hero-ledger" aria-label="Live round summary">
              <div className="ledger-block">
                <span className="ledger-label">Current round</span>
                <span className="ledger-round">
                  Round {round.currentRound.toString()}
                </span>
              </div>
              <div className="ledger-block">
                <span className="ledger-label">USDC jackpot pot</span>
                <span className="ledger-pot">
                  {formatUsdc(round.currentPot)}{" "}
                  <span className="ledger-unit">USDC</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section
          id="clock"
          className="clock-section"
          aria-labelledby="clock-heading"
        >
          <div className="container">
            <h2 id="clock-heading" className="section-heading">
              The Clock
            </h2>
            <div className="clock-grid">
              <div className="clock-readout">
                <time className="clock-time" aria-live="off">
                  {formatCountdown(liveSecondsRemaining)}
                </time>
                <p className="clock-note">{clockCaption}</p>

                <div className="leader-meta">
                  <span className="ledger-label">Current leader</span>
                  <div className="leader-address-line">
                    <span className="mono-value">
                      {leaderSet
                        ? shortenAddress(round.currentLeader)
                        : "None yet"}
                    </span>
                    {isUserLeading && (
                      <span className="you-lead" role="status">
                        You lead
                      </span>
                    )}
                  </div>
                  {round.leaderNote && (
                    <p className="leader-quote">“{round.leaderNote}”</p>
                  )}
                  {round.leaderWalrusBlobId && (
                    <a
                      className="walrus-link"
                      href={`${WALRUS_AGGREGATOR_URL}/v1/blobs/${round.leaderWalrusBlobId}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Verify Walrus blob
                    </a>
                  )}
                </div>
              </div>

              <div className="clock-controls">
                <form className="bid-form" onSubmit={handleSubmit}>
                  <div className="bid-fields">
                    <div className="field-group">
                      <label htmlFor="bid-amount" className="field-label">
                        Bid (USDC)
                      </label>
                      <input
                        id="bid-amount"
                        name="bidAmount"
                        type="number"
                        min="1"
                        step="0.5"
                        inputMode="decimal"
                        className="field-input"
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        disabled={isSubmitting || isClaimable}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="bid-note" className="field-label">
                        Victory note (archived on Walrus)
                      </label>
                      <input
                        id="bid-note"
                        name="bidNote"
                        type="text"
                        maxLength={160}
                        placeholder="Leave a permanent line for the archive"
                        className="field-input"
                        value={bidNote}
                        onChange={(e) => setBidNote(e.target.value)}
                        disabled={isSubmitting || isClaimable}
                      />
                    </div>
                  </div>

                  <div className="bid-actions">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={isSubmitting || isClaimable}
                    >
                      {isSubmitting ? "Archiving & bidding…" : "Bid & Archive"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={!isClaimable || isClaiming}
                      onClick={() => void claimJackpot()}
                    >
                      {isClaiming ? "Settling…" : "Claim Jackpot"}
                    </button>
                  </div>
                </form>

                <p
                  className="tx-feedback"
                  data-tone={txMessage.tone}
                  role="status"
                  aria-live="polite"
                >
                  {txMessage.text}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="rules"
          className="rules-section"
          aria-labelledby="rules-heading"
        >
          <div className="container">
            <h2 id="rules-heading" className="section-heading">
              The Rules
            </h2>
            <dl className="rules-list">
              <div className="rule-item">
                <dt className="rule-term">Minimum qualifying bid</dt>
                <dd className="rule-figure">1 USDC</dd>
                <dd className="rule-detail">
                  Native Arc USDC bid required to reset the{" "}
                  {formatDurationLabel(roundDurationSec)} clock.
                </dd>
              </div>

              <div className="rule-item">
                <dt className="rule-term">Storage layer</dt>
                <dd className="rule-figure">Walrus + Morse</dd>
                <dd className="rule-detail">
                  Bid notes and proofs publish to Walrus Testnet through Morse.
                </dd>
              </div>

              <div className="rule-item">
                <dt className="rule-term">Winner payout (80%)</dt>
                <dd className="rule-figure">{formatUsdc(payout)} USDC</dd>
                <dd className="rule-detail">
                  Sent directly to the last bidder when the clock hits zero.
                </dd>
              </div>

              <div className="rule-item">
                <dt className="rule-term">Next-round rollover (20%)</dt>
                <dd className="rule-figure">{formatUsdc(rollover)} USDC</dd>
                <dd className="rule-detail">
                  Stays in the Arc contract to seed the next round.
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section
          id="winners"
          className="winners-section"
          aria-labelledby="winners-heading"
        >
          <div className="container">
            <h2 id="winners-heading" className="section-heading">
              Walrus Archive
            </h2>

            {winners.length > 0 ? (
              <div className="winners-table-wrap">
                <table className="winners-table">
                  <thead>
                    <tr>
                      <th scope="col">Round</th>
                      <th scope="col">Winner</th>
                      <th scope="col">Payout</th>
                      <th scope="col">Inscription</th>
                      <th scope="col">Proofs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {winners.map((item) => (
                      <tr key={item.transactionHash}>
                        <td className="mono-cell" data-label="Round">
                          #{item.roundId.toString()}
                        </td>
                        <td className="mono-cell" data-label="Winner">
                          <a
                            href={`${EXPLORER_BASE_URL}/address/${item.winner}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {shortenAddress(item.winner)}
                          </a>
                        </td>
                        <td className="mono-cell" data-label="Payout">
                          {formatUsdc(item.winnerPayout)} USDC
                        </td>
                        <td data-label="Inscription">
                          {item.winningNote || "No note"}
                        </td>
                        <td className="mono-cell" data-label="Proofs">
                          <a
                            href={`${EXPLORER_BASE_URL}/tx/${item.transactionHash}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Arc Tx
                          </a>
                          {item.walrusBlobId && (
                            <>
                              {" / "}
                              <a
                                href={`${WALRUS_AGGREGATOR_URL}/v1/blobs/${item.walrusBlobId}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Walrus
                              </a>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty-winners">
                No completed rounds recorded yet. Settled Arc payouts and their
                Walrus proofs appear here automatically.
              </p>
            )}

            <div className="proof-bar" aria-label="On-chain and Walrus verification">
              <div className="proof-item">
                <span className="proof-label">Arc Testnet contract</span>
                <span className="mono-value">
                  {IS_CONTRACT_CONFIGURED
                    ? shortenAddress(CONTRACT_ADDRESS)
                    : "Pending deployment"}
                </span>
              </div>
              <div className="proof-item">
                <span className="proof-label">Morse publication (Sui Testnet)</span>
                <span className="proof-status">
                  {morsePubId
                    ? shortenAddress(morsePubId)
                    : morseReady
                      ? "Connected"
                      : "Run morse-service"}
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-explainer">
            <p className="footer-explainer-title">What is Eutychia?</p>
            <p className="footer-explainer-copy">
              Send at least 1 native USDC on Arc Testnet to become the leader
              and reset the countdown clock. Your victory note is published to
              Walrus Testnet through Morse and anchored on Arc. If nobody
              outbids you before time runs out, 80% of the USDC pot goes
              straight to your wallet and 20% seeds the next round.
            </p>
          </div>
          <div className="footer-row">
            <span className="wordmark">Eutychia</span>
            <span className="footer-meta">
              Native USDC on Arc Testnet + Walrus storage via Morse
            </span>
            <div className="footer-links">
              <a href={ARC_CONTRACT_URL} target="_blank" rel="noreferrer">
                Arc Explorer
              </a>
              <a href={CIRCLE_FAUCET_URL} target="_blank" rel="noreferrer">
                Circle Faucet
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

export default App;
