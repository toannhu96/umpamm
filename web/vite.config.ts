import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  root: __dirname,
  plugins: [react(), nodePolyfills({ include: ["buffer"], globals: { Buffer: true } })],
  server: { port: 5173, fs: { allow: [".."] } },
  build: { outDir: "dist", target: "es2022" },
});
