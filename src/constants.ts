import { SystemProgram } from "@solana/web3.js";

export const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
export const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ATA_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

export const VERSION_INFO = { "solana-core": "1.18.0-mini", "feature-set": 1 };
export const BLOCKHASH_VALIDITY_WINDOW = 150;
