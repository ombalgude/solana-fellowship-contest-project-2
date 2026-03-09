import { TransactionInstruction } from "@solana/web3.js";
import { requireAccount, assertSigner } from "../accounts";
import { readU64LE } from "../utils";
import {
  readMintState,
  writeMintState,
  readTokenAccountState,
  writeTokenAccountState,
} from "./tokenState";
import bs58 from "bs58";
import { accounts } from "../state";

export function processTokenInstruction(
  ix: TransactionInstruction,
  signers: Set<string>
): void {
  if (ix.data.length < 1) throw new Error("Invalid token instruction data");
  const discriminator = ix.data.readUInt8(0);

  if (discriminator === 20) {
    if (ix.keys.length < 1 || ix.data.length < 67) {
      throw new Error("Invalid InitializeMint2");
    }
    const mint = requireAccount(ix.keys[0].pubkey.toBase58());
    if (mint.data.length < 82) mint.data = Buffer.alloc(82);
    const current = readMintState(mint);
    if (current.isInitialized === 1) throw new Error("Mint already initialized");

    const decimals = ix.data.readUInt8(1);
    const mintAuthority = bs58.encode(ix.data.subarray(2, 34));
    const hasFreezeAuth = ix.data.readUInt8(34);
    const freezeAuthority = bs58.encode(ix.data.subarray(35, 67));

    writeMintState(mint, {
      mintAuthorityOption: 1,
      mintAuthority,
      supply: 0n,
      decimals,
      isInitialized: 1,
      freezeAuthorityOption: hasFreezeAuth ? 1 : 0,
      freezeAuthority,
    });
    return;
  }

  if (discriminator === 18) {
    if (ix.keys.length < 2 || ix.data.length < 33) {
      throw new Error("Invalid InitializeAccount3");
    }
    const tokenAccount = requireAccount(ix.keys[0].pubkey.toBase58());
    const mint = requireAccount(ix.keys[1].pubkey.toBase58());
    const owner = bs58.encode(ix.data.subarray(1, 33));
    readMintState(mint);
    writeTokenAccountState(tokenAccount, {
      mint: mint.pubkey,
      owner,
      amount: 0n,
      state: 1,
    });
    return;
  }

  if (discriminator === 7) {
    if (ix.keys.length < 3 || ix.data.length < 9) throw new Error("Invalid MintTo");
    const mintAcc = requireAccount(ix.keys[0].pubkey.toBase58());
    const destAcc = requireAccount(ix.keys[1].pubkey.toBase58());
    const authority = ix.keys[2].pubkey.toBase58();
    assertSigner(signers, authority);

    const amount = readU64LE(ix.data, 1);
    const mintState = readMintState(mintAcc);
    if (mintState.mintAuthorityOption !== 1 || mintState.mintAuthority !== authority) {
      throw new Error("Invalid mint authority");
    }
    const destState = readTokenAccountState(destAcc);
    if (destState.mint !== mintAcc.pubkey) throw new Error("Destination mint mismatch");
    destState.amount += amount;
    mintState.supply += amount;
    writeTokenAccountState(destAcc, destState);
    writeMintState(mintAcc, mintState);
    return;
  }

  if (discriminator === 3) {
    if (ix.keys.length < 3 || ix.data.length < 9) throw new Error("Invalid Transfer");
    const srcAcc = requireAccount(ix.keys[0].pubkey.toBase58());
    const dstAcc = requireAccount(ix.keys[1].pubkey.toBase58());
    const owner = ix.keys[2].pubkey.toBase58();
    assertSigner(signers, owner);
    const amount = readU64LE(ix.data, 1);

    const srcState = readTokenAccountState(srcAcc);
    const dstState = readTokenAccountState(dstAcc);
    if (srcState.owner !== owner) throw new Error("Token owner mismatch");
    if (srcState.mint !== dstState.mint) throw new Error("Mint mismatch");
    if (srcState.amount < amount) throw new Error("Insufficient token balance");

    srcState.amount -= amount;
    dstState.amount += amount;
    writeTokenAccountState(srcAcc, srcState);
    writeTokenAccountState(dstAcc, dstState);
    return;
  }

  if (discriminator === 12) {
    if (ix.keys.length < 4 || ix.data.length < 10) {
      throw new Error("Invalid TransferChecked");
    }
    const srcAcc = requireAccount(ix.keys[0].pubkey.toBase58());
    const mintAcc = requireAccount(ix.keys[1].pubkey.toBase58());
    const dstAcc = requireAccount(ix.keys[2].pubkey.toBase58());
    const owner = ix.keys[3].pubkey.toBase58();
    assertSigner(signers, owner);

    const amount = readU64LE(ix.data, 1);
    const decimals = ix.data.readUInt8(9);
    const mintState = readMintState(mintAcc);
    if (mintState.decimals !== decimals) throw new Error("Decimals mismatch");

    const srcState = readTokenAccountState(srcAcc);
    const dstState = readTokenAccountState(dstAcc);
    if (srcState.owner !== owner) throw new Error("Token owner mismatch");
    if (srcState.mint !== mintAcc.pubkey || dstState.mint !== mintAcc.pubkey) {
      throw new Error("Mint mismatch");
    }
    if (srcState.amount < amount) throw new Error("Insufficient token balance");
    srcState.amount -= amount;
    dstState.amount += amount;
    writeTokenAccountState(srcAcc, srcState);
    writeTokenAccountState(dstAcc, dstState);
    return;
  }

  if (discriminator === 8) {
    if (ix.keys.length < 3 || ix.data.length < 9) throw new Error("Invalid Burn");
    const tokenAcc = requireAccount(ix.keys[0].pubkey.toBase58());
    const mintAcc = requireAccount(ix.keys[1].pubkey.toBase58());
    const owner = ix.keys[2].pubkey.toBase58();
    assertSigner(signers, owner);
    const amount = readU64LE(ix.data, 1);

    const tokenState = readTokenAccountState(tokenAcc);
    const mintState = readMintState(mintAcc);
    if (tokenState.owner !== owner) throw new Error("Token owner mismatch");
    if (tokenState.mint !== mintAcc.pubkey) throw new Error("Mint mismatch");
    if (tokenState.amount < amount) throw new Error("Insufficient token balance");

    tokenState.amount -= amount;
    mintState.supply -= amount;
    writeTokenAccountState(tokenAcc, tokenState);
    writeMintState(mintAcc, mintState);
    return;
  }

  if (discriminator === 9) {
    if (ix.keys.length < 3) throw new Error("Invalid CloseAccount");
    const closeKey = ix.keys[0].pubkey.toBase58();
    const destinationKey = ix.keys[1].pubkey.toBase58();
    const owner = ix.keys[2].pubkey.toBase58();
    assertSigner(signers, owner);

    const closeAcc = requireAccount(closeKey);
    const destAcc = requireAccount(destinationKey);
    const tokenState = readTokenAccountState(closeAcc);
    if (tokenState.owner !== owner) throw new Error("Token owner mismatch");
    if (tokenState.amount !== 0n) throw new Error("Token account has non-zero balance");

    destAcc.lamports += closeAcc.lamports;
    accounts.delete(closeKey);
    return;
  }

  throw new Error("Unsupported SPL Token instruction");
}
