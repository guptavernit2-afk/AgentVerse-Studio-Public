import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
const dir = "dist/town";
mkdirSync(dir, { recursive: true });
await build({
	entryPoints: ["web/town.tsx"],
	outfile: dir + "/town.js",
	bundle: true,
	minify: true,
	jsx: "automatic",
	target: "es2022",
	define: { "process.env.NODE_ENV": '"production"' },
});
for (const file of ["index.html", "town.css", "mark.svg"])
	copyFileSync("web/" + file, dir + "/" + file);
copyFileSync(
	"node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
	dir + "/space.woff2",
);
copyFileSync(
	"node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
	dir + "/mono.woff2",
);
