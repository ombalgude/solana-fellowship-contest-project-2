import bs58 from "bs58";
import { PublicKey } from "@solana/web3.js";

export function readU32LE(data: Buffer, offset: number): number {
  if (data.length < offset + 4) throw new Error("Instruction data too short");
  return data.readUInt32LE(offset);
}

export function readU64LE(data: Buffer, offset: number): bigint {
  if (data.length < offset + 8) throw new Error("Instruction data too short");
  return data.readBigUInt64LE(offset);
}

export function readPubkeyFromBuffer(data: Buffer, offset: number): string {
  if (data.length < offset + 32) throw new Error("Instruction data too short");
  return bs58.encode(data.subarray(offset, offset + 32));
}

export function normalizePubkey(pubkey: string): string {
  try {
    return new PublicKey(pubkey).toBase58();
  } catch {
    throw new Error("Invalid pubkey");
  }
}

export function toLamportsNumber(lamports: bigint): number {
  return Number(lamports);
}

export function getRentExemption(size: number): bigint {
  return BigInt((size + 128) * 2);
}
