import type { AccountState } from "../types";
import type { MintState, TokenAccountState } from "../types";
import { TOKEN_PROGRAM_ID } from "../constants";
import bs58 from "bs58";

export function readMintState(account: AccountState): MintState {
  if (account.owner !== TOKEN_PROGRAM_ID || account.data.length < 82) {
    throw new Error("Invalid mint account");
  }
  const d = account.data;
  return {
    mintAuthorityOption: d.readUInt32LE(0),
    mintAuthority: bs58.encode(d.subarray(4, 36)),
    supply: d.readBigUInt64LE(36),
    decimals: d.readUInt8(44),
    isInitialized: d.readUInt8(45),
    freezeAuthorityOption: d.readUInt32LE(46),
    freezeAuthority: bs58.encode(d.subarray(50, 82)),
  };
}

export function writeMintState(account: AccountState, state: MintState): void {
  if (account.data.length < 82) account.data = Buffer.alloc(82);
  account.owner = TOKEN_PROGRAM_ID;
  account.data.writeUInt32LE(state.mintAuthorityOption, 0);
  Buffer.from(bs58.decode(state.mintAuthority)).copy(account.data, 4);
  account.data.writeBigUInt64LE(state.supply, 36);
  account.data.writeUInt8(state.decimals, 44);
  account.data.writeUInt8(state.isInitialized, 45);
  account.data.writeUInt32LE(state.freezeAuthorityOption, 46);
  Buffer.from(bs58.decode(state.freezeAuthority)).copy(account.data, 50);
}

export function readTokenAccountState(account: AccountState): TokenAccountState {
  if (account.owner !== TOKEN_PROGRAM_ID || account.data.length < 165) {
    throw new Error("Invalid token account");
  }
  const d = account.data;
  return {
    mint: bs58.encode(d.subarray(0, 32)),
    owner: bs58.encode(d.subarray(32, 64)),
    amount: d.readBigUInt64LE(64),
    state: d.readUInt8(108),
  };
}

export function writeTokenAccountState(
  account: AccountState,
  state: TokenAccountState
): void {
  if (account.data.length < 165) account.data = Buffer.alloc(165);
  account.owner = TOKEN_PROGRAM_ID;
  account.data.fill(0);
  Buffer.from(bs58.decode(state.mint)).copy(account.data, 0);
  Buffer.from(bs58.decode(state.owner)).copy(account.data, 32);
  account.data.writeBigUInt64LE(state.amount, 64);
  account.data.writeUInt8(state.state, 108);
}
