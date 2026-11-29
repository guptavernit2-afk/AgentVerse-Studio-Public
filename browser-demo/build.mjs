import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { applyPatch } from "diff";
import { build } from "esbuild";
// Bundle the SDK's mixed CommonJS/ESM modules for Vercel's function loader.
await build({entryPoints:["@vercel/sandbox"],outfile:"server/sandbox-sdk.mjs",
  platform:"node",target:"node24",format:"esm",bundle:true,
  external:["@vercel/oidc","@vercel/detect-agent","@vercel/cli-config","async-retry","jose","jsonlines","lru-cache","ms","picocolors","tar-stream","undici","xdg-app-paths","zod"],
  banner:{js:'import { createRequire as makeRequire } from "node:module"; const require = makeRequire(import.meta.url);'}});
mkdirSync("dist", { recursive: true });
for (const path of ["assets", "studio.css", "studio.mjs", "builder.css", "builder.mjs"])
  cpSync(path, "dist/" + path, { recursive: true });
cpSync("index.html", "dist/replay.html");
cpSync("builder.html", "dist/index.html");
// Publish the actual new-file patch returned by the hosted flashcard build.
const flashcard = applyPatch("", readFileSync("assets/flashcard.patch", "utf8"));
if (flashcard === false) throw new Error("The flashcard example patch could not be applied.");
writeFileSync("dist/flashcard.html", flashcard);
