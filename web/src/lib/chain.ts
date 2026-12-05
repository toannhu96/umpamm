import { Program, type Idl } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";

import type { Programs } from "../../../client/src/programs";
import { COLLATERAL_DECIMALS, COLLATERAL_MINT_ADDRESS, COLLATERAL_SYMBOL } from "./collateral";
import pmAmmIdl from "../../../idl/pm_amm.json";
import resolverIdl from "../../../idl/resolver.json";

const DEFAULT_RPC_URL = "https://api.devnet.solana.com";
const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export const RPC_URL: string = import.meta.env.VITE_RPC_URL ?? DEFAULT_RPC_URL;
export const COLLATERAL_MINT = new PublicKey(COLLATERAL_MINT_ADDRESS);
export { COLLATERAL_DECIMALS, COLLATERAL_SYMBOL };

export const connection = new Connection(RPC_URL, "confirmed");

/** Read-only programs: instructions are built here and signed by the wallet. */
export const programs: Programs = {
  connection,
  resolver: new Program(resolverIdl as Idl, { connection }),
  pmAmm: new Program(pmAmmIdl as Idl, { connection }),
};

let genesisCheck: Promise<void> | null = null;

/** The page is devnet only; refuse to build transactions for anything else. */
export function assertDevnet(): Promise<void> {
  genesisCheck ??= connection
    .getGenesisHash()
    .catch((cause: unknown) => {
      // A network blip must not block every later transaction until reload.
      genesisCheck = null;
      throw cause;
    })
    .then((hash) => {
      if (hash !== DEVNET_GENESIS_HASH) {
        throw new Error("This page only works on Solana devnet.");
      }
    });
  return genesisCheck;
}

export const explorerUrl = (kind: "address" | "tx", value: string): string =>
  `https://explorer.solana.com/${kind}/${value}?cluster=devnet`;
