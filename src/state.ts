import type { AccountState, SignatureStatus } from "./types";

export const accounts = new Map<string, AccountState>();
export const issuedBlockhashes = new Map<string, number>();
export const signatureStatuses = new Map<string, SignatureStatus>();

export let currentSlot = 0;
export let currentBlockHeight = 0;

export function incrementSlotAndHeight(): void {
  currentSlot += 1;
  currentBlockHeight += 1;
}
