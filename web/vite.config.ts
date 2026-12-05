import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

const DEFAULT_RPC_URL = "https://api.devnet.solana.com";

/** Hosts the page talks to: the RPC (http and websocket), ESPN scores, the mUSDC faucet. */
function connectSources(rpcUrl: string): string[] {
  const rpc = new URL(rpcUrl);
  const socket = `${rpc.protocol === "http:" ? "ws" : "wss"}://${rpc.host}`;
  return [rpc.origin, socket, "https://site.api.espn.com", "https://pm-amm-devnet.vercel.app"];
}

/**
 * Content Security Policy for the built page, as a meta tag so it applies on
 * any static host. Left out in dev, where Vite needs inline scripts.
 * `frame-ancestors` cannot be set from a meta tag; see vercel.json.
 */
function contentSecurityPolicy(rpcUrl: string): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src 'self' ${connectSources(rpcUrl).join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "umpamm-csp",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: policy },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig({
  root: __dirname,
  // Relative asset paths, so the build also works when served from a sub-folder.
  base: "./",
  plugins: [
    react(),
    nodePolyfills({ include: ["buffer"], globals: { Buffer: true } }),
    contentSecurityPolicy(process.env.VITE_RPC_URL ?? DEFAULT_RPC_URL),
  ],
  server: { port: 5173, fs: { allow: [".."] } },
  preview: { port: 4173 },
  build: { outDir: "dist", target: "es2022" },
});
