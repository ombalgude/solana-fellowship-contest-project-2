import type { AccountState } from "./types";
import { accounts } from "./state";
import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID } from "./constants";
import { toLamportsNumber } from "./utils";

export function getOrCreateSystemAccount(pubkey: string): AccountState {
  const existing = accounts.get(pubkey);
  if (existing) return existing;
  const created: AccountState = {
    pubkey,
    lamports: 0n,
    owner: SYSTEM_PROGRAM_ID,
    data: Buffer.alloc(0),
    executable: false,
    rentEpoch: 0,
  };
  accounts.set(pubkey, created);
  return created;
}

export function getAccount(pubkey: string): AccountState | undefined {
  return accounts.get(pubkey);
}

export function requireAccount(pubkey: string): AccountState {
  const account = accounts.get(pubkey);
  if (!account) throw new Error(`Account not found: ${pubkey}`);
  return account;
}

export function ensureSufficientBalance(account: AccountState, lamports: bigint): void {
  if (account.lamports < lamports) {
    throw new Error("Insufficient funds");
  }
}

export function assertSigner(signers: Set<string>, pubkey: string): void {
  if (!signers.has(pubkey)) {
    throw new Error(`Missing required signature for ${pubkey}`);
  }
}

export function encodeAccountInfo(account: AccountState) {
  return {
    data: [account.data.toString("base64"), "base64"],
    executable: account.executable,
    lamports: toLamportsNumber(account.lamports),
    owner: account.owner,
    rentEpoch: account.rentEpoch,
  };
}

export function cloneAccountState(account: AccountState): AccountState {
  return {
    pubkey: account.pubkey,
    lamports: account.lamports,
    owner: account.owner,
    data: Buffer.from(account.data),
    executable: account.executable,
    rentEpoch: account.rentEpoch,
  };
}

export function snapshotAccounts(): Map<string, AccountState> {
  const snapshot = new Map<string, AccountState>();
  for (const [pubkey, account] of accounts.entries()) {
    snapshot.set(pubkey, cloneAccountState(account));
  }
  return snapshot;
}

export function restoreAccounts(snapshot: Map<string, AccountState>): void {
  accounts.clear();
  for (const [pubkey, account] of snapshot.entries()) {
    accounts.set(pubkey, cloneAccountState(account));
  }
}

export function isTokenAccount(account: AccountState): boolean {
  return account.owner === TOKEN_PROGRAM_ID && account.data.length >= 165;
}
