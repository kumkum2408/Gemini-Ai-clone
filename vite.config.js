import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { DEV_CSP_NONCE } from "./server/csp.js";

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  envPrefix: "APP_",
  html:
    command === "serve"
      ? { cspNonce: DEV_CSP_NONCE }
      : undefined,
  plugins: [react(), tailwindcss()],
}));
