import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import fs from "fs";
import path from "path";

// Anthem-Code in AunAun is a junction → F:\So1o\AnthemCode (formerly "Anthem Code").
function resolveProjectRoot() {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "src", "main.tsx"))) {
    return fs.realpathSync.native(cwd);
  }
  return fs.realpathSync.native(__dirname);
}

const projectRoot = resolveProjectRoot();
const viteCacheDir = path.resolve(projectRoot, "..", ".vite-cache", "anthem-code");

/**
 * Open the connection to the API / storage host while the JS bundle is still downloading.
 * The first API calls otherwise wait for DNS + TLS (about 1s on a phone) after the app has booted.
 */
function preconnectSupabase(): Plugin {
  let origin = "";
  return {
    name: "preconnect-supabase",
    configResolved(config) {
      try {
        origin = new URL(String(config.env.VITE_SUPABASE_URL ?? "")).origin;
      } catch {
        origin = "";
      }
    },
    transformIndexHtml() {
      if (!origin) return [];
      return [
        // fetch() (REST, auth) uses the CORS connection; <img> uses the plain one.
        { tag: "link", attrs: { rel: "preconnect", href: origin, crossorigin: true }, injectTo: "head-prepend" },
        { tag: "link", attrs: { rel: "preconnect", href: origin }, injectTo: "head-prepend" },
      ];
    },
  };
}

/**
 * New design (VITE_REDESIGN): light only. Marks <html> at build time so public/theme-boot.js,
 * which runs before the bundle, never adds `.dark`. Without the flag the page is left as it is.
 */
function redesignLightTheme(): Plugin {
  let on = false;
  return {
    name: "redesign-light-theme",
    configResolved(config) {
      on = config.env.VITE_REDESIGN === "true";
    },
    transformIndexHtml(html) {
      return on ? html.replace(/<html\b/i, '<html data-theme-lock="light"') : html;
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  root: projectRoot,
  cacheDir: viteCacheDir,
  define: {
    __APP_BUILD__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7)),
  },
  server: {
    host: "::",
    port: Number(process.env.PORT ?? 8080),
    fs: {
      allow: [projectRoot, path.resolve(projectRoot, "..")],
    },
    hmr: {
      overlay: false,
    },
    watch: {
      ignored: ["**/*.mp4"],
    },
    // Local Omise APIs: run `npm run dev:api` (port 8787) alongside `npm run dev`
    proxy: {
      "/api/hire-charge": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
      "/api/omise-webhook": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), preconnectSupabase(), redesignLightTheme()],
  resolve: {
    preserveSymlinks: true,
    alias: {
      "@": path.join(projectRoot, "src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      // /go — NFC card / QR landing page, a separate tiny entry (see go.html).
      input: {
        main: path.join(projectRoot, "index.html"),
        go: path.join(projectRoot, "go.html"),
      },
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // React in its own chunk. Unassigned, Rollup folded react-dom into "radix" (radix depends on it), so
          // every page loaded all of radix just to get react-dom.
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          // Class helpers used by the app shell. Unassigned, Rollup folds them into "recharts" (a dependency
          // of it), and every page then preloads the whole chart library just for cn().
          if (/node_modules\/(clsx|tailwind-merge|class-variance-authority)\//.test(id)) return "ui-utils";
          if (id.includes("recharts")) return "recharts";
          if (id.includes("@supabase")) return "supabase";
          if (id.includes("@tanstack")) return "tanstack";
          if (id.includes("framer-motion")) return "framer-motion";
          // No "radix" or "lucide" chunk: one chunk of every radix component / every icon of the app made the
          // first page load all of them for the few its frame uses (tooltip, a dozen icons). Rollup now splits them
          // by the pages that use them. (experimentalMinChunkSize to merge the small ones pulled a 700 kB journal
          // chunk into the entry: do not.)
        },
      },
    },
  },
});
