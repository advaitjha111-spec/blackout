import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  server: { proxy: { "/api": { target: "http://127.0.0.1:8000", ws: true } } },
  build: { target: "es2022", chunkSizeWarningLimit: 780 },
});
