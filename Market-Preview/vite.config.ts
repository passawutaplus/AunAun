import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // PGlite finds its own wasm files; bundling it first breaks that.
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
});
