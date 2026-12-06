import { SuiGrpcClient } from "@mysten/sui/grpc";
import {
  KeypairAdapter,
  createCollection,
  createPublication,
  morseConfig,
} from "@arcadiasystems/morse-sdk";

const privateKey = process.env.MORSE_PRIVATE_KEY;
if (!privateKey) {
  console.error("Set MORSE_PRIVATE_KEY to a Sui testnet Bech32 key (suiprivkey1...).");
  process.exit(1);
}

const collectionName = process.env.MORSE_COLLECTION_NAME || "inscriptions";
const config = morseConfig({ network: "testnet" });
const client = new SuiGrpcClient({
  network: "testnet",
  baseUrl: config.rpcUrl,
});
const adapter = KeypairAdapter.fromSecretKey(privateKey, client);

const slug = `eutychia-arc-${Date.now()}`;
console.log(`Creating Morse publication "${slug}" on Sui Testnet...`);

const pub = await createPublication(adapter, config, {
  name: "Eutychia Arc Archive",
  slug,
});

await createCollection(adapter, config, {
  publicationId: pub.publicationId,
  publisherCapId: pub.publisherCapId,
  name: collectionName,
  storageMode: "blob",
});

console.log("\nMorse publication ready on Sui Testnet + Walrus Testnet:");
console.log(`MORSE_PUBLICATION_ID=${pub.publicationId}`);
console.log(`MORSE_PUBLISHER_CAP_ID=${pub.publisherCapId}`);
console.log(`MORSE_COLLECTION_NAME=${collectionName}`);
