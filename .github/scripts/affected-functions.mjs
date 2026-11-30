// Lists the Supabase edge functions whose bundle includes any of the changed files given on stdin
// (one repo-relative path per line). Used by supabase-functions-deploy.yml.
import { readdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";

// esbuild is installed outside the repo (ESBUILD_DIR = the npm --prefix folder).
const { build } = createRequire(join(process.env.ESBUILD_DIR ?? process.cwd(), "noop.js"))("esbuild");

const root = resolve("Solo-Code/supabase/functions");
const changed = new Set(
  readFileSync(0, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("Solo-Code/supabase/functions/"))
    .map((l) => resolve(l)),
);
const out = [];
for (const name of readdirSync(root, { withFileTypes: true })) {
  if (!name.isDirectory() || name.name.startsWith("_")) continue;
  const entry = join(root, name.name, "index.ts");
  if (!existsSync(entry)) continue;
  try {
    const r = await build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      metafile: true,
      format: "esm",
      platform: "neutral",
      external: ["npm:*", "jsr:*", "https:*", "node:*"],
      logLevel: "silent",
    });
    const inputs = Object.keys(r.metafile.inputs).map((p) => resolve(p));
    if (inputs.some((p) => changed.has(p))) out.push(name.name);
  } catch {
    // A function esbuild cannot read: deploy it when its own folder changed.
    if ([...changed].some((p) => p.startsWith(join(root, name.name) + "/"))) out.push(name.name);
  }
}
console.log(out.join(" "));
