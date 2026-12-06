# Eutychia on Arc + Walrus

Immutable native-USDC last-bidder-wins jackpot built for the **Arc + Walrus Challenge**.

- **Money layer (Arc Testnet, Chain ID `5042002`):** Players bid native **USDC** directly into [`EutychiaArc.sol`](src/EutychiaArc.sol) (`>= 1 USDC`), resetting the countdown clock. When time expires, anyone calls `claimJackpot()` to pay `80%` of the USDC pot straight to the winning bidder and roll `20%` into the next round. Zero admin keys.
- **Storage layer (Walrus Testnet via Morse):** Each bid's victory note and structured JSON receipt is published to **Walrus Testnet** through **Morse** (`@arcadiasystems/morse-sdk`), and its verifiable Morse Entry ID + Walrus Blob ID is anchored on-chain on Arc Testnet.

## Quick Start (5 Minutes)

### 1. Get Free Testnet Tokens
- **Arc Testnet USDC:** [Circle Faucet](https://faucet.circle.com/) → select **Arc Testnet** (`Chain ID 5042002`, RPC `https://rpc.testnet.arc.io`).
- **Sui Testnet SUI + WAL:** [Sui Faucet](https://faucet.sui.io/) → swap a small amount of SUI to WAL at [stake-wal.wal.app/?network=testnet](https://stake-wal.wal.app/?network=testnet).

### 2. Initialize Morse Publication on Walrus Testnet
```bash
cd morse-service
cp .env.example .env
# Set MORSE_PRIVATE_KEY=suiprivkey1... in morse-service/.env
npm install
npm run init-publication
```
Copy the printed `MORSE_PUBLICATION_ID` and `MORSE_PUBLISHER_CAP_ID` into `morse-service/.env`, then start the relay:
```bash
npm run dev
```

### 3. Deploy `EutychiaArc` to Arc Testnet
```bash
cp .env.example .env
# Set PRIVATE_KEY (your MetaMask deployer key) and MORSE_PUBLICATION_ID in .env
source .env
forge test --fork-url https://rpc.testnet.arc.io -vvv
forge script script/DeployEutychiaArc.s.sol:DeployEutychiaArc \
  --rpc-url arc_testnet \
  --broadcast
```

### 4. Launch the Frontend
```bash
cd frontend
cp .env.example .env
# Set VITE_CONTRACT_ADDRESS=<deployed EutychiaArc address>
npm install
npm run dev
```
