import { Request, Response } from "express";
import bs58 from "bs58";
import nacl from "tweetnacl";
import type { RpcId } from "../types";
import {
  accounts,
  issuedBlockhashes,
  signatureStatuses,
  currentSlot,
  currentBlockHeight,
  incrementSlotAndHeight,
} from "../state";
import {
  getAccount,
  getOrCreateSystemAccount,
  requireAccount,
  encodeAccountInfo,
  snapshotAccounts,
  restoreAccounts,
} from "../accounts";
import {
  normalizePubkey,
  toLamportsNumber,
  getRentExemption,
} from "../utils";
import { readMintState, readTokenAccountState } from "../programs/tokenState";
import { verifyAndDecodeTransaction, executeTransactionInstructions } from "../transaction";
import { VERSION_INFO, BLOCKHASH_VALIDITY_WINDOW, TOKEN_PROGRAM_ID } from "../constants";

export function rpcResult(res: Response, id: RpcId, result: unknown): void {
  res.json({ jsonrpc: "2.0", id, result });
}

export function rpcError(
  res: Response,
  id: RpcId,
  code: number,
  message: string,
  httpStatus = 200
): void {
  res.status(httpStatus).json({ jsonrpc: "2.0", id, error: { code, message } });
}

function issueBlockhash(): { blockhash: string; lastValidBlockHeight: number } {
  const randomBytes = nacl.randomBytes(32);
  const blockhash = bs58.encode(Buffer.from(randomBytes));
  const lastValidBlockHeight = currentBlockHeight + BLOCKHASH_VALIDITY_WINDOW;
  issuedBlockhashes.set(blockhash, lastValidBlockHeight);
  return { blockhash, lastValidBlockHeight };
}

export function handleGetVersion(res: Response, id: RpcId): void {
  rpcResult(res, id, VERSION_INFO);
}

export function handleGetSlot(res: Response, id: RpcId): void {
  rpcResult(res, id, currentSlot);
}

export function handleGetBlockHeight(res: Response, id: RpcId): void {
  rpcResult(res, id, currentBlockHeight);
}

export function handleGetHealth(res: Response, id: RpcId): void {
  rpcResult(res, id, "ok");
}

export function handleGetLatestBlockhash(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const config = params?.[0];
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  if (
    "commitment" in config &&
    (config as { commitment?: unknown }).commitment !== undefined &&
    typeof (config as { commitment?: unknown }).commitment !== "string"
  ) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const { blockhash, lastValidBlockHeight } = issueBlockhash();
  rpcResult(res, id, {
    context: { slot: currentSlot },
    value: { blockhash, lastValidBlockHeight },
  });
}

export function handleGetBalance(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const pubkeyRaw = params?.[0];
  if (typeof pubkeyRaw !== "string") {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const pubkey = normalizePubkey(pubkeyRaw);
  const account = getAccount(pubkey);
  rpcResult(res, id, {
    context: { slot: currentSlot },
    value: toLamportsNumber(account?.lamports ?? 0n),
  });
}

export function handleGetAccountInfo(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const pubkeyRaw = params?.[0];
  const config = params?.[1] as { encoding?: string } | undefined;
  if (
    typeof pubkeyRaw !== "string" ||
    typeof config !== "object" ||
    config === null ||
    config.encoding !== "base64"
  ) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const pubkey = normalizePubkey(pubkeyRaw);
  const account = getAccount(pubkey);
  rpcResult(res, id, {
    context: { slot: currentSlot },
    value: account ? encodeAccountInfo(account) : null,
  });
}

export function handleGetMinimumBalanceForRentExemption(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const dataSize = params?.[0];
  if (typeof dataSize !== "number" || dataSize < 0) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  rpcResult(res, id, Number(getRentExemption(dataSize)));
}

export function handleGetTokenAccountBalance(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const pubkeyRaw = params?.[0];
  if (typeof pubkeyRaw !== "string") {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const pubkey = normalizePubkey(pubkeyRaw);
  const account = getAccount(pubkey);
  if (!account) return rpcError(res, id, -32602, "Invalid params");
  const token = readTokenAccountState(account);
  const mint = requireAccount(token.mint);
  const mintState = readMintState(mint);
  const uiAmount = Number(token.amount) / 10 ** mintState.decimals;
  rpcResult(res, id, {
    context: { slot: currentSlot },
    value: {
      amount: token.amount.toString(),
      decimals: mintState.decimals,
      uiAmount,
    },
  });
}

export function handleGetTokenAccountsByOwner(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const ownerRaw = params?.[0];
  const filter = params?.[1] as { mint?: string; programId?: string } | undefined;
  const config = params?.[2] as { encoding?: string } | undefined;
  if (
    typeof ownerRaw !== "string" ||
    typeof filter !== "object" ||
    filter === null ||
    Array.isArray(filter) ||
    typeof config !== "object" ||
    config === null ||
    config.encoding !== "base64"
  ) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const owner = normalizePubkey(ownerRaw);
  const hasMint = typeof filter.mint === "string";
  const hasProgramId = typeof filter.programId === "string";
  if (hasMint === hasProgramId) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const mintFilter = hasMint ? normalizePubkey(filter.mint as string) : undefined;
  const programIdFilter = hasProgramId
    ? normalizePubkey(filter.programId as string)
    : undefined;

  const entries: Array<{ pubkey: string; account: ReturnType<typeof encodeAccountInfo> }> = [];
  for (const account of accounts.values()) {
    if (account.owner !== TOKEN_PROGRAM_ID || account.data.length < 165) continue;
    const token = readTokenAccountState(account);
    if (token.owner !== owner) continue;
    if (mintFilter && token.mint !== mintFilter) continue;
    if (programIdFilter && account.owner !== programIdFilter) continue;
    entries.push({ pubkey: account.pubkey, account: encodeAccountInfo(account) });
  }
  rpcResult(res, id, { context: { slot: currentSlot }, value: entries });
}

export function handleRequestAirdrop(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const pubkeyRaw = params?.[0];
  const lamports = params?.[1];
  if (
    typeof pubkeyRaw !== "string" ||
    typeof lamports !== "number" ||
    !Number.isFinite(lamports) ||
    lamports < 0
  ) {
    return rpcError(res, id, -32602, "Invalid params");
  }
  const pubkey = normalizePubkey(pubkeyRaw);
  const account = getOrCreateSystemAccount(pubkey);
  account.lamports += BigInt(Math.floor(lamports));
  const sig = bs58.encode(Buffer.from(nacl.randomBytes(64)));
  signatureStatuses.set(sig, {
    slot: currentSlot,
    confirmations: null,
    err: null,
    confirmationStatus: "confirmed",
  });
  rpcResult(res, id, sig);
}

export function handleSendTransaction(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const encodedTx = params?.[0];
  const config = params?.[1] as { encoding?: string; skipPreflight?: boolean } | undefined;
  if (typeof encodedTx !== "string") {
    return rpcError(res, id, -32602, "Invalid params");
  }
  if (
    typeof config !== "object" ||
    config === null ||
    config.encoding !== "base64" ||
    (config.skipPreflight !== undefined && typeof config.skipPreflight !== "boolean")
  ) {
    return rpcError(res, id, -32602, "Invalid params");
  }

  const accountSnapshot = snapshotAccounts();
  try {
    const { tx, signers, signature } = verifyAndDecodeTransaction(encodedTx);
    executeTransactionInstructions(tx, signers);
    incrementSlotAndHeight();
    signatureStatuses.set(signature, {
      slot: currentSlot,
      confirmations: null,
      err: null,
      confirmationStatus: "confirmed",
    });
    rpcResult(res, id, signature);
  } catch (error) {
    restoreAccounts(accountSnapshot);
    incrementSlotAndHeight();
    const message = error instanceof Error ? error.message : "Transaction failed";
    rpcError(res, id, -32003, message);
  }
}

export function handleGetSignatureStatuses(
  res: Response,
  id: RpcId,
  params: unknown[]
): void {
  const sigs = params?.[0];
  if (!Array.isArray(sigs)) return rpcError(res, id, -32602, "Invalid params");
  const value = sigs.map((sig) =>
    typeof sig === "string" ? signatureStatuses.get(sig) ?? null : null
  );
  rpcResult(res, id, { context: { slot: currentSlot }, value });
}
