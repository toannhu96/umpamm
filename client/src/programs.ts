import { AnchorProvider, Program, Wallet, type Idl } from "@anchor-lang/core";
import { Connection, Keypair } from "@solana/web3.js";

import pmAmmIdl from "../../idl/pm_amm.json";
import resolverIdl from "../../idl/resolver.json";

export interface Programs {
  connection: Connection;
  resolver: Program;
  pmAmm: Program;
}

/**
 * Both programs bound to one connection. The wallet is only used by Anchor to
 * build instructions; every transaction here is signed explicitly.
 */
export function loadPrograms(connection: Connection, payer: Keypair): Programs {
  const provider = new AnchorProvider(connection, new Wallet(payer), {
    commitment: "confirmed",
  });
  return {
    connection,
    resolver: new Program(resolverIdl as Idl, provider),
    pmAmm: new Program(pmAmmIdl as Idl, provider),
  };
}
