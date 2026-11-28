import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	copyFileSync,
	mkdirSync,
	mkdtempDisposableSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const release = "8.30.0";
const archives = {
	win32: [
		"windows_x64.zip",
		"54fe94f644b832dd08e8c3a5915efb3bfa862386d59fb27ca0792cb687a83573",
	],
	linux: [
		"linux_x64.tar.gz",
		"79a3ab579b53f71efd634f3aaf7e04a0fa0cf206b7ed434638d1547a2470a66e",
	],
};
if (process.arch !== "x64" || !archives[process.platform])
	throw new Error("Unsupported scanner platform");
const [suffix, expected] = archives[process.platform];
const url = `https://github.com/gitleaks/gitleaks/releases/download/v${release}/gitleaks_${release}_${suffix}`;
const temp = mkdtempDisposableSync(join(tmpdir(), "studio-scanner-"));
try {
	const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
	if (!response.ok)
		throw new Error(`Gitleaks release download: ${response.status}`);
	const bytes = Buffer.from(await response.arrayBuffer());
	if (createHash("sha256").update(bytes).digest("hex") !== expected)
		throw new Error("Scanner archive integrity mismatch");
	const archive = join(temp.path, suffix);
	writeFileSync(archive, bytes);
	const binary = process.platform === "win32" ? "gitleaks.exe" : "gitleaks";
	execFileSync("tar", ["-xf", archive, "-C", temp.path, binary]);
	const dest = resolve(process.argv[2] ?? ".tools/scanner");
	mkdirSync(dest, { recursive: true });
	copyFileSync(join(temp.path, binary), join(dest, binary));
	chmodSync(join(dest, binary), 0o755);
	console.log(`Gitleaks ${release} verified archive SHA256 ${expected}`);
} finally {
	temp.remove();
}
