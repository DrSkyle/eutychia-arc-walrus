import http from "node:http";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import {
  DefaultWalrusWriteAdapter,
  HttpAggregatorReadAdapter,
  KeypairAdapter,
  RpcPublicationReader,
  addEntryFromBytes,
  morseConfig,
  type PublicationId,
  type PublisherCapId,
} from "@arcadiasystems/morse-sdk";

const PORT = Number(process.env.PORT || "8787");
const PRIVATE_KEY = process.env.MORSE_PRIVATE_KEY || "";
const PUBLICATION_ID = (process.env.MORSE_PUBLICATION_ID || "") as PublicationId;
const PUBLISHER_CAP_ID = (process.env.MORSE_PUBLISHER_CAP_ID || "") as PublisherCapId;
const COLLECTION_NAME = process.env.MORSE_COLLECTION_NAME || "inscriptions";
const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";

const config = morseConfig({ network: "testnet" });
const suiClient = new SuiGrpcClient({
  network: "testnet",
  baseUrl: config.rpcUrl,
});
const reader = RpcPublicationReader.fromMorseConfig(config, suiClient);
const walrusReader = HttpAggregatorReadAdapter.fromMorseConfig(config, suiClient);

const isConfigured = Boolean(PRIVATE_KEY && PUBLICATION_ID && PUBLISHER_CAP_ID);

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      configured: isConfigured,
      network: "testnet",
      publicationId: PUBLICATION_ID || null,
      collectionName: COLLECTION_NAME,
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/inscriptions") {
    if (!isConfigured) {
      sendJson(res, 503, {
        error:
          "Morse service is not configured. Set MORSE_PRIVATE_KEY, MORSE_PUBLICATION_ID, and MORSE_PUBLISHER_CAP_ID in morse-service/.env.",
      });
      return;
    }

    try {
      const raw = await readBody(req);
      const body = JSON.parse(raw) as {
        roundId?: string | number;
        bidder?: string;
        amountUsdc?: string;
        note?: string;
      };

      const note = String(body.note || "").trim().slice(0, 160);
      const bidder = String(body.bidder || "").trim();
      const roundId = String(body.roundId || "1");
      const amountUsdc = String(body.amountUsdc || "1");

      if (!bidder) {
        sendJson(res, 400, { error: "Missing bidder address." });
        return;
      }

      const payload = {
        protocol: "eutychia-arc-walrus",
        network: "arc-testnet",
        chainId: 5042002,
        roundId,
        bidder,
        amountUsdc,
        note: note || "Claiming the clock on Arc.",
        timestamp: new Date().toISOString(),
      };

      const keypair = Ed25519Keypair.fromSecretKey(PRIVATE_KEY);
      const adapter = KeypairAdapter.fromSecretKey(PRIVATE_KEY, suiClient);
      const walrusWriter = DefaultWalrusWriteAdapter.fromConfig(
        { network: "testnet", suiClient },
        keypair
      );

      const entryName = `round-${roundId}-${Date.now()}`;
      const result = await addEntryFromBytes(adapter, config, {
        walrus: walrusWriter,
        publicationId: PUBLICATION_ID,
        publisherCapId: PUBLISHER_CAP_ID,
        collectionName: COLLECTION_NAME,
        name: entryName,
        bytes: new TextEncoder().encode(JSON.stringify(payload, null, 2)),
        contentType: "application/json",
        upload: { epochs: 5, deletable: false },
      });

      const fetched = await reader.getEntry(
        PUBLICATION_ID,
        COLLECTION_NAME,
        result.entryId
      );
      const latestRev = fetched.revisions[fetched.revisions.length - 1];
      const blobId =
        latestRev && "blobId" in latestRev.blobRef
          ? String(latestRev.blobRef.blobId)
          : String(result.entryId);

      sendJson(res, 200, {
        entryId: String(result.entryId),
        blobId,
        publicationId: PUBLICATION_ID,
        collectionName: COLLECTION_NAME,
        walrusUrl: `${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`,
        suiExplorerUrl: `https://suiscan.xyz/testnet/object/${PUBLICATION_ID}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to write to Walrus via Morse.";
      sendJson(res, 500, { error: message });
    }
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/inscriptions/")) {
    const entryId = decodeURIComponent(url.pathname.slice("/api/inscriptions/".length));
    if (!PUBLICATION_ID) {
      sendJson(res, 503, { error: "MORSE_PUBLICATION_ID not configured." });
      return;
    }

    try {
      const fetched = await reader.getEntry(
        PUBLICATION_ID,
        COLLECTION_NAME,
        Number(entryId)
      );
      const latestRev = fetched.revisions[fetched.revisions.length - 1];
      const bytes = await walrusReader.readBlobRef(latestRev.blobRef);
      const decoded = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
      sendJson(res, 200, {
        entryId,
        name: fetched.name,
        revisions: fetched.revisions.length,
        payload: decoded,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to read entry from Walrus.";
      sendJson(res, 404, { error: message });
    }
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `Eutychia Morse + Walrus relay listening on http://127.0.0.1:${PORT} (configured=${isConfigured})`
  );
});
