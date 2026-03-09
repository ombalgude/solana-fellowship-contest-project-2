import { TransactionInstruction } from "@solana/web3.js";
import { accounts } from "../state";
import { requireAccount, getOrCreateSystemAccount, ensureSufficientBalance, assertSigner } from "../accounts";
import { readU32LE, readU64LE, readPubkeyFromBuffer } from "../utils";

export function processSystemInstruction(
  ix: TransactionInstruction,
  signers: Set<string>
): void {
  const discriminator = readU32LE(ix.data, 0);

  if (discriminator === 0) {
    if (ix.keys.length < 2) throw new Error("Invalid CreateAccount accounts");
    const payerKey = ix.keys[0].pubkey.toBase58();
    const newKey = ix.keys[1].pubkey.toBase58();
    assertSigner(signers, payerKey);
    assertSigner(signers, newKey);

    const lamports = readU64LE(ix.data, 4);
    const space = Number(readU64LE(ix.data, 12));
    const owner = readPubkeyFromBuffer(ix.data, 20);
    const payer = requireAccount(payerKey);
    ensureSufficientBalance(payer, lamports);

    const existing = accounts.get(newKey);
    if (existing && (existing.lamports > 0n || existing.data.length > 0)) {
      throw new Error("Account already exists");
    }

    payer.lamports -= lamports;
    accounts.set(newKey, {
      pubkey: newKey,
      lamports,
      owner,
      data: Buffer.alloc(space),
      executable: false,
      rentEpoch: 0,
    });
    return;
  }

  if (discriminator === 2) {
    if (ix.keys.length < 2) throw new Error("Invalid Transfer accounts");
    const fromKey = ix.keys[0].pubkey.toBase58();
    const toKey = ix.keys[1].pubkey.toBase58();
    assertSigner(signers, fromKey);
    const lamports = readU64LE(ix.data, 4);

    const from = requireAccount(fromKey);
    const to = getOrCreateSystemAccount(toKey);
    ensureSufficientBalance(from, lamports);
    from.lamports -= lamports;
    to.lamports += lamports;
    return;
  }

  throw new Error("Unsupported System Program instruction");
}
