import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";

type JsonRpcSuccess<T> = {
  jsonrpc: "2.0";
  id: number;
  result: T;
};

type JsonRpcError = {
  jsonrpc: "2.0";
  id: number;
  error: { code: number; message: string };
};

type JsonRpcResponse<T> = JsonRpcSuccess<T> | JsonRpcError;

const RPC_URL =
  process.env.RPC_URL ?? `http://127.0.0.1:${process.env.PORT ?? "3000"}`;
let nextId = 1;

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const id = nextId++;
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const json = (await response.json()) as JsonRpcResponse<T>;
  if ("error" in json) {
    throw new Error(`${method} failed (${json.error.code}): ${json.error.message}`);
  }
  return json.result;
}

async function main(): Promise<void> {
  const payer = Keypair.generate();
  const recipient = Keypair.generate();

  const payerAirdropSig = await rpc<string>("requestAirdrop", [
    payer.publicKey.toBase58(),
    1_000_000,
  ]);
  await rpc<string>("requestAirdrop", [recipient.publicKey.toBase58(), 1]);
  console.log(`Airdrop signature: ${payerAirdropSig}`);

  const blockhashResult = await rpc<{
    context: { slot: number };
    value: { blockhash: string; lastValidBlockHeight: number };
  }>("getLatestBlockhash", [{ commitment: "confirmed" }]);

  const tx = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: blockhashResult.value.blockhash,
  }).add(
    SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: recipient.publicKey,
      lamports: 12345,
    })
  );
  tx.sign(payer);

  const encodedTx = tx.serialize().toString("base64");
  const txSig = await rpc<string>("sendTransaction", [
    encodedTx,
    { encoding: "base64", skipPreflight: true },
  ]);
  console.log(`sendTransaction signature: ${txSig}`);

  const statuses = await rpc<{
    context: { slot: number };
    value: Array<
      | {
          slot: number;
          confirmations: null;
          err: null;
          confirmationStatus: string;
        }
      | null
    >;
  }>("getSignatureStatuses", [[txSig]]);

  const status = statuses.value[0];
  if (!status || status.err !== null || status.confirmationStatus !== "confirmed") {
    throw new Error(`Unexpected signature status: ${JSON.stringify(status)}`);
  }

  console.log(`Signature status OK at slot ${status.slot}`);
  console.log("Smoke test passed.");
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Smoke test failed: ${message}`);
  process.exit(1);
});
