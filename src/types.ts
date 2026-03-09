export type RpcId = string | number | null;

export type AccountState = {
  pubkey: string;
  lamports: bigint;
  owner: string;
  data: Buffer;
  executable: boolean;
  rentEpoch: number;
};

export type SignatureStatus = {
  slot: number;
  confirmations: null;
  err: null;
  confirmationStatus: "confirmed";
};

export type MintState = {
  mintAuthorityOption: number;
  mintAuthority: string;
  supply: bigint;
  decimals: number;
  isInitialized: number;
  freezeAuthorityOption: number;
  freezeAuthority: string;
};

export type TokenAccountState = {
  mint: string;
  owner: string;
  amount: bigint;
  state: number;
};
