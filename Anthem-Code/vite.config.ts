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

/** Marketplace preview (VITE_MARKET_PREVIEW): a trial app of its own, not the SAMECOR one, and nothing for search engines. */
function marketTrialApp(): Plugin {
  let on = false;
  return {
    name: "market-trial-app",
    configResolved(config) {
      on = config.env.VITE_MARKET_PREVIEW === "true";
    },
    transformIndexHtml(html) {
      if (!on) return html;
      return html
        .replace('href="/manifest.webmanifest"', 'href="/api/market?app="')
        .replace("/icons/apple-touch-icon.png", "/icons/market-180.png")
        .replace(/<meta name="apple-itunes-app"[^>]*>/, "")
        .replace(/(name="apple-mobile-web-app-title" content=)"[^"]*"/, '$1"SAMECOR trial"')
        .replace(/(name="robots" content=)"[^"]*"/, '$1"noindex, nofollow"');
    },
  };
}

/**
 * New design (VITE_REDESIGN): the frame (RedesignShell) and the home page (Main) are lazy routes, so the browser
 * would only learn about them after the entry has downloaded and run (one more round trip on a phone). List them,
 * with the chunks they import, as <link rel="modulepreload"> so they download alongside the entry, and their CSS as
 * rel="preload" (fetched only: Vite still applies it when the route loads, so no style reaches other pages early).
 * (Vite already preloads the entry's own static imports, and each lazy chunk's imports when it is requested.)
 */
function preloadRedesignRoutes(): Plugin {
  let on = false;
  return {
    name: "preload-redesign-routes",
    apply: "build",
    configResolved(config) {
      on = config.env.VITE_REDESIGN === "true";
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        const entry = ctx.chunk;
        if (!on || !bundle || !entry || path.basename(ctx.filename) !== "index.html") return [];
        const chunks = Object.values(bundle).filter((c) => c.type === "chunk");
        const byFile = new Map(chunks.map((c) => [c.fileName, c]));
        const loaded = new Set<string>();
        const walk = (file: string) => {
          if (loaded.has(file)) return;
          loaded.add(file);
          for (const dep of byFile.get(file)?.imports ?? []) walk(dep);
        };
        walk(entry.fileName);
        const already = new Set(loaded);
        for (const route of ["/src/redesign/shell/RedesignShell.tsx", "/src/redesign/pages/Main.tsx"]) {
          const chunk = chunks.find((c) => c.facadeModuleId?.replace(/\\/g, "/").endsWith(route));
          if (chunk) walk(chunk.fileName);
        }
        const added = [...loaded].filter((file) => !already.has(file));
        const css = new Set<string>();
        for (const file of added) {
          const meta = (byFile.get(file) as { viteMetadata?: { importedCss?: Set<string> } } | undefined)?.viteMetadata;
          meta?.importedCss?.forEach((f) => css.add(f));
        }
        return [
          ...[...css].map((file) => ({
            tag: "link",
            // crossorigin like the <link rel="stylesheet"> Vite adds later, so that one reuses this download.
            attrs: { rel: "preload", as: "style", crossorigin: true, href: `/${file}` },
            injectTo: "head" as const,
          })),
          ...added.map((file) => ({
            tag: "link",
            attrs: { rel: "modulepreload", crossorigin: true, href: `/${file}` },
            injectTo: "head" as const,
          })),
        ];
      },
    },
  };
}

type ModuleInfoLike = { importedIds: readonly string[]; code: string | null } | null;

/**
 * Small app modules the new design's frame and home page need on every visit (query helpers, stores, tiny hooks)
 * go in one "shell-common" chunk instead of ~50 chunks of 1-3 kB (each one more request on a phone / in the
 * store app's WebView). Only modules that are:
 *  - statically reachable from the frame (RedesignShell) or the home page (Main), outside the entry's own graph,
 *  - small (< 4 kB of code), without their own CSS (so no style moves to pages that did not load it),
 *  - and import nothing outside the entry graph, node_modules or this group (no chunk cycles).
 */
function shellCommonGroup(getModuleInfo: (id: string) => ModuleInfoLike, ids: Iterable<string>) {
  const norm = (id: string) => id.replace(/\\/g, "/");
  const all = [...ids];
  const find = (suffix: string) => all.find((id) => norm(id).endsWith(suffix));
  const closure = (roots: (string | undefined)[], stop: Set<string> = new Set()) => {
    const seen = new Set<string>();
    const stack = roots.filter((r): r is string => !!r);
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id) || stop.has(id)) continue;
      seen.add(id);
      for (const dep of getModuleInfo(id)?.importedIds ?? []) stack.push(dep);
    }
    return seen;
  };
  const entry = closure([find("/src/main.tsx")]);
  const isApp = (id: string) => !id.includes("node_modules") && !id.startsWith("\0") && norm(id).includes("/src/");
  const group = new Set(
    [...closure([find("/src/redesign/shell/RedesignShell.tsx"), find("/src/redesign/pages/Main.tsx")], entry)].filter((id) => {
      const info = getModuleInfo(id);
      return (
        isApp(id) &&
        !id.includes("?") &&
        !/\.css$/.test(id) &&
        (info?.code?.length ?? Infinity) < 4000 &&
        !info?.importedIds.some((dep) => /\.css($|\?)/.test(dep) || dep.includes("lucide-react"))
      );
    }),
  );
  // Drop modules that import an app module left outside the group (until nothing changes).
  for (let changed = true; changed; ) {
    changed = false;
    for (const id of group) {
      const deps = getModuleInfo(id)?.importedIds ?? [];
      if (deps.some((dep) => isApp(dep) && !entry.has(dep) && !group.has(dep))) {
        group.delete(id);
        changed = true;
      }
    }
  }
  // The entry's modules this group imports (supabase client, i18n, utils …) and what they import go in a "core"
  // chunk of their own: left unassigned, Rollup would pull them into the group and the entry would then load the
  // group on every page. (Not the whole entry: its icon barrel would pull every icon of the app.) Modules the /go
  // page uses stay unassigned.
  const go = closure([find("/src/go/main.ts")]);
  const inEntryApp = (id: string) => entry.has(id) && !go.has(id) && !id.includes("lucide-react") && !id.startsWith("\0");
  const core = new Set<string>();
  const stack = [...group].flatMap((id) => getModuleInfo(id)?.importedIds ?? []).filter(inEntryApp);
  while (stack.length) {
    const id = stack.pop()!;
    if (core.has(id)) continue;
    core.add(id);
    for (const dep of getModuleInfo(id)?.importedIds ?? []) if (inEntryApp(dep)) stack.push(dep);
  }
  return { group, core };
}
let shellCommon: ReturnType<typeof shellCommonGroup> | null = null;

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
  plugins: [react(), preconnectSupabase(), redesignLightTheme(),
    marketTrialApp(), preloadRedesignRoutes()],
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
        // /survey — the community survey (owner 2026-12-31), also its own tiny entry.
        survey: path.join(projectRoot, "survey.html"),
        // /survey/results — the owner's own results page, admins only (owner 2027-01-01).
        surveyresults: path.join(projectRoot, "survey-results.html"),
      },
      output: {
        manualChunks(id, { getModuleInfo, getModuleIds }) {
          shellCommon ??= shellCommonGroup(getModuleInfo, getModuleIds());
          if (!id.includes("node_modules")) {
            if (shellCommon.core.has(id)) return "core";
            return shellCommon.group.has(id) ? "shell-common" : undefined;
          }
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
          if (shellCommon.core.has(id)) return "core";
          // No "radix" or "lucide" chunk: one chunk of every radix component / every icon of the app made the
          // first page load all of them for the few its frame uses (tooltip, a dozen icons). Rollup now splits them
          // by the pages that use them. (experimentalMinChunkSize to merge the small ones pulled a 700 kB journal
          // chunk into the entry: do not.)
        },
      },
    },
  },
});
