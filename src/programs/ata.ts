import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { accounts } from "../state";
import { requireAccount, assertSigner, ensureSufficientBalance } from "../accounts";
import { getRentExemption } from "../utils";
import { writeTokenAccountState } from "./tokenState";
import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, ATA_PROGRAM_ID } from "../constants";
import type { AccountState } from "../types";

export function processAtaInstruction(
  ix: TransactionInstruction,
  signers: Set<string>
): void {
  if (ix.keys.length < 6) throw new Error("Invalid ATA Create accounts");
  if (ix.data.length !== 0 && ix.data.readUInt8(0) !== 0) {
    throw new Error("Unsupported ATA instruction");
  }

  const payerKey = ix.keys[0].pubkey.toBase58();
  const ataKey = ix.keys[1].pubkey.toBase58();
  const ownerKey = ix.keys[2].pubkey.toBase58();
  const mintKey = ix.keys[3].pubkey.toBase58();
  const systemProgramKey = ix.keys[4].pubkey.toBase58();
  const tokenProgramKey = ix.keys[5].pubkey.toBase58();

  if (systemProgramKey !== SYSTEM_PROGRAM_ID) throw new Error("Invalid system program");
  if (tokenProgramKey !== TOKEN_PROGRAM_ID) throw new Error("Invalid token program");
  assertSigner(signers, payerKey);

  const [derivedAta] = PublicKey.findProgramAddressSync(
    [
      new PublicKey(ownerKey).toBuffer(),
      new PublicKey(TOKEN_PROGRAM_ID).toBuffer(),
      new PublicKey(mintKey).toBuffer(),
    ],
    new PublicKey(ATA_PROGRAM_ID)
  );
  if (derivedAta.toBase58() !== ataKey) throw new Error("ATA derivation mismatch");
  if (accounts.has(ataKey)) throw new Error("ATA already exists");

  const payer = requireAccount(payerKey);
  const rentLamports = getRentExemption(165);
  ensureSufficientBalance(payer, rentLamports);
  payer.lamports -= rentLamports;

  const ata: AccountState = {
    pubkey: ataKey,
    lamports: rentLamports,
    owner: TOKEN_PROGRAM_ID,
    data: Buffer.alloc(165),
    executable: false,
    rentEpoch: 0,
  };
  writeTokenAccountState(ata, {
    mint: mintKey,
    owner: ownerKey,
    amount: 0n,
    state: 1,
  });
  accounts.set(ataKey, ata);
}
