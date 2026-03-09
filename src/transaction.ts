import { Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { issuedBlockhashes } from "./state";
import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, ATA_PROGRAM_ID } from "./constants";
import { processSystemInstruction } from "./programs/system";
import { processTokenInstruction } from "./programs/token";
import { processAtaInstruction } from "./programs/ata";

function isZeroSignature(sig: Uint8Array): boolean {
  return sig.every((byte) => byte === 0);
}

export function verifyAndDecodeTransaction(encodedTx: string): {
  tx: Transaction;
  signers: Set<string>;
  signature: string;
} {
  let raw: Buffer;
  try {
    raw = Buffer.from(encodedTx, "base64");
  } catch {
    throw new Error("Invalid base64 transaction");
  }

  const tx = Transaction.from(raw);
  const recentBlockhash = tx.recentBlockhash;
  if (!recentBlockhash || !issuedBlockhashes.has(recentBlockhash)) {
    throw new Error("Unknown recent blockhash");
  }

  const messageBytes = tx.serializeMessage();
  const signers = new Set<string>();

  for (const sigPair of tx.signatures) {
    if (!sigPair.signature) {
      throw new Error("Missing signature");
    }
    if (isZeroSignature(sigPair.signature)) {
      throw new Error("Missing signature");
    }
    const verified = nacl.sign.detached.verify(
      messageBytes,
      sigPair.signature,
      sigPair.publicKey.toBytes()
    );
    if (!verified) {
      throw new Error("Signature verification failed");
    }
    signers.add(sigPair.publicKey.toBase58());
  }

  const firstSig = tx.signatures[0]?.signature;
  if (!firstSig) throw new Error("Missing fee payer signature");
  return { tx, signers, signature: bs58.encode(firstSig) };
}

export function executeTransactionInstructions(
  tx: Transaction,
  signers: Set<string>
): void {
  for (const ix of tx.instructions) {
    const programId = ix.programId.toBase58();
    if (programId === SYSTEM_PROGRAM_ID) {
      processSystemInstruction(ix, signers);
      continue;
    }
    if (programId === TOKEN_PROGRAM_ID) {
      processTokenInstruction(ix, signers);
      continue;
    }
    if (programId === ATA_PROGRAM_ID) {
      processAtaInstruction(ix, signers);
      continue;
    }
    throw new Error(`Unsupported program: ${programId}`);
  }
}
