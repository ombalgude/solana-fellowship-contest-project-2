import { Request, Response } from "express";
import type { RpcId } from "../types";
import { rpcError } from "./handlers";
import {
  handleGetVersion,
  handleGetSlot,
  handleGetBlockHeight,
  handleGetHealth,
  handleGetLatestBlockhash,
  handleGetBalance,
  handleGetAccountInfo,
  handleGetMinimumBalanceForRentExemption,
  handleGetTokenAccountBalance,
  handleGetTokenAccountsByOwner,
  handleRequestAirdrop,
  handleSendTransaction,
  handleGetSignatureStatuses,
} from "./handlers";

export function rpcRouter(req: Request, res: Response): void {
  const body = req.body;
  const id: RpcId = body?.id ?? null;

  if (
    !body ||
    typeof body !== "object" ||
    body.jsonrpc !== "2.0" ||
    typeof body.method !== "string"
  ) {
    rpcError(res, id, -32600, "Invalid request");
    return;
  }

  const { method, params = [] } = body as { method: string; params?: unknown[] };

  try {
    switch (method) {
      case "getVersion":
        return handleGetVersion(res, id);
      case "getSlot":
        return handleGetSlot(res, id);
      case "getBlockHeight":
        return handleGetBlockHeight(res, id);
      case "getHealth":
        return handleGetHealth(res, id);
      case "getLatestBlockhash":
        return handleGetLatestBlockhash(res, id, params);
      case "getBalance":
        return handleGetBalance(res, id, params);
      case "getAccountInfo":
        return handleGetAccountInfo(res, id, params);
      case "getMinimumBalanceForRentExemption":
        return handleGetMinimumBalanceForRentExemption(res, id, params);
      case "getTokenAccountBalance":
        return handleGetTokenAccountBalance(res, id, params);
      case "getTokenAccountsByOwner":
        return handleGetTokenAccountsByOwner(res, id, params);
      case "requestAirdrop":
        return handleRequestAirdrop(res, id, params);
      case "sendTransaction":
        return handleSendTransaction(res, id, params);
      case "getSignatureStatuses":
        return handleGetSignatureStatuses(res, id, params);
      default:
        rpcError(res, id, -32601, "Method not found");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid params";
    rpcError(res, id, -32602, message);
  }
}
