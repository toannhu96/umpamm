import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "./styles/tokens.css";
import "./styles/global.css";

import type { Adapter } from "@solana/wallet-adapter-base";
import { WalletProvider } from "@solana/wallet-adapter-react";
import { UnsafeBurnerWalletAdapter } from "@solana/wallet-adapter-unsafe-burner";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import { WALLET_ERROR_EVENT } from "./components/masthead/WalletControl";
import { errorMessage } from "./lib/format";

// Installed wallets register themselves. The throwaway in-memory wallet is for
// local development only and is never offered in a production build.
const wallets: Adapter[] = import.meta.env.DEV ? [new UnsafeBurnerWalletAdapter()] : [];

const onWalletError = (error: unknown): void => {
  window.dispatchEvent(new CustomEvent(WALLET_ERROR_EVENT, { detail: errorMessage(error) }));
};

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <WalletProvider wallets={wallets} autoConnect onError={onWalletError}>
      <App />
    </WalletProvider>
  </StrictMode>,
);
