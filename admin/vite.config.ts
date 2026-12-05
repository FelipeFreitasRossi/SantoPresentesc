import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Painel administrativo — roda separado da loja, em http://localhost:5173
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173 },
});
